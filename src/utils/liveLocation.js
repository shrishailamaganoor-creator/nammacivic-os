import { distanceMeters } from './spatial';

const BENGALURU_CENTER_LAT = 12.9716;
const BENGALURU_CENTER_LNG = 77.6412;
const BENGALURU_RADIUS_METERS = 60000;

const geocodeCache = new Map();

export function formatCoordsDisplay(lat, lng, decimals = 5) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) {
    return '0.00000° N, 0.00000° E';
  }
  const latHem = numLat >= 0 ? 'N' : 'S';
  const lngHem = numLng >= 0 ? 'E' : 'W';
  return `${Math.abs(numLat).toFixed(decimals)}° ${latHem}, ${Math.abs(numLng).toFixed(decimals)}° ${lngHem}`;
}

export function isSecureOriginForDeviceSensors() {
  if (typeof window === 'undefined') return true;
  if (window.isSecureContext) return true;
  const host = window.location?.hostname || '';
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

function getCurrentPositionPromise(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, options);
  });
}

function formatGpsFix(pos, accuracyFallback = 15) {
  return {
    ok: true,
    lat: Number(pos.coords.latitude.toFixed(6)),
    lng: Number(pos.coords.longitude.toFixed(6)),
    accuracyMeters: Math.round(pos.coords.accuracy || accuracyFallback),
    source: 'LIVE_GPS',
    updatedAtMs: Date.now(),
  };
}

/**
 * Acquires a real device GPS fix with automatic high-accuracy -> network/Wi-Fi fallback.
 */
export async function requestLiveGpsFix({
  highAccuracyTimeoutMs = 7500,
  fallbackTimeoutMs = 6000,
} = {}) {
  if (typeof navigator === 'undefined' || !navigator.geolocation?.getCurrentPosition) {
    return {
      ok: false,
      reason: 'UNSUPPORTED',
      message: 'Browser geolocation is unavailable on this device.',
    };
  }

  if (!isSecureOriginForDeviceSensors()) {
    return {
      ok: false,
      reason: 'INSECURE_CONTEXT',
      message: 'Live mobile GPS requires HTTPS (or localhost).',
    };
  }

  try {
    const pos = await getCurrentPositionPromise({
      enableHighAccuracy: true,
      timeout: highAccuracyTimeoutMs,
      maximumAge: 10000,
    });
    return formatGpsFix(pos, 12);
  } catch (err) {
    if (err?.code === 1) {
      return {
        ok: false,
        reason: 'DENIED',
        message: 'Location permission denied. Allow location access in browser settings.',
      };
    }

    // Retry with Wi-Fi / cell triangulation if high-accuracy GPS timed out indoors
    try {
      const fallbackPos = await getCurrentPositionPromise({
        enableHighAccuracy: false,
        timeout: fallbackTimeoutMs,
        maximumAge: 30000,
      });
      return formatGpsFix(fallbackPos, 45);
    } catch (fallbackErr) {
      if (fallbackErr?.code === 1) {
        return {
          ok: false,
          reason: 'DENIED',
          message: 'Location permission denied. Allow location access in browser settings.',
        };
      }
      return {
        ok: false,
        reason: 'UNAVAILABLE',
        message: 'Could not lock GPS signal yet. Tap GPS Retry outdoors or check device location.',
      };
    }
  }
}

export function watchLiveGps(onFix, onError) {
  if (
    typeof navigator === 'undefined' ||
    !navigator.geolocation?.watchPosition ||
    !isSecureOriginForDeviceSensors()
  ) {
    return () => {};
  }

  let watchId = null;
  try {
    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        onFix?.(formatGpsFix(pos, 14));
      },
      (err) => {
        if (err?.code === 1) {
          onError?.({
            ok: false,
            reason: 'DENIED',
            message: 'Location permission denied.',
          });
        }
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 },
    );
  } catch {
    return () => {};
  }

  return () => {
    try {
      if (watchId !== null && navigator.geolocation?.clearWatch) {
        navigator.geolocation.clearWatch(watchId);
      }
    } catch {
      // Ignore clearWatch errors
    }
  };
}

/**
 * Reverse-geocodes coordinates using OpenStreetMap Nominatim with a fast timeout and memory cache.
 */
export async function reverseGeocodeCoords(lat, lng, timeoutMs = 2500) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  if (!Number.isFinite(numLat) || !Number.isFinite(numLng)) return null;

  const cacheKey = `${numLat.toFixed(3)},${numLng.toFixed(3)}`;
  if (geocodeCache.has(cacheKey)) {
    return geocodeCache.get(cacheKey);
  }

  if (typeof fetch !== 'function') return null;

  const controller =
    typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller
    ? window.setTimeout(() => controller.abort(), timeoutMs)
    : null;

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      numLat.toFixed(6),
    )}&lon=${encodeURIComponent(numLng.toFixed(6))}&zoom=18&addressdetails=1`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller?.signal,
    });
    if (!res.ok) return null;
    const data = await res.json();
    const addr = data?.address || {};

    const road =
      addr.road ||
      addr.pedestrian ||
      addr.footway ||
      addr.residential ||
      addr.neighbourhood ||
      addr.suburb ||
      '';
    const locality =
      addr.suburb ||
      addr.neighbourhood ||
      addr.city_district ||
      addr.town ||
      addr.village ||
      '';
    const city = addr.city || addr.town || addr.village || addr.state_district || '';

    const streetParts = [road, locality && locality !== road ? locality : '']
      .filter(Boolean)
      .slice(0, 2);
    const streetLabel =
      streetParts.join(', ') ||
      (data?.name && String(data.name)) ||
      (data?.display_name
        ? String(data.display_name).split(',').slice(0, 2).join(', ').trim()
        : '');

    if (!streetLabel && !city) return null;

    const result = {
      streetLabel: streetLabel || city,
      locality: locality || city || 'Live GPS',
      city: city || locality || 'Live GPS',
      displayLabel:
        streetLabel && city && !streetLabel.includes(city)
          ? `${streetLabel}, ${city}`
          : streetLabel || city,
    };
    geocodeCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  } finally {
    if (timer !== null) window.clearTimeout(timer);
  }
}

export function resolveLiveLocationMeta({
  lat,
  lng,
  wards = [],
  streetPresets = [],
  geocodeResult = null,
}) {
  const numLat = Number(lat);
  const numLng = Number(lng);
  const nearBengaluru =
    Number.isFinite(numLat) &&
    Number.isFinite(numLng) &&
    distanceMeters(numLat, numLng, BENGALURU_CENTER_LAT, BENGALURU_CENTER_LNG) <=
      BENGALURU_RADIUS_METERS;

  let nearestWard = wards[0] || {
    wardName: 'Mahadevapura',
    wardNumber: 82,
    center: [12.9856, 77.7289],
  };
  let bestWardDist = Infinity;
  for (const w of wards) {
    if (!Array.isArray(w.center)) continue;
    const d = distanceMeters(numLat, numLng, w.center[0], w.center[1]);
    if (d < bestWardDist) {
      bestWardDist = d;
      nearestWard = w;
    }
  }

  let nearestStreet = null;
  let bestStreetDist = Infinity;
  for (const preset of streetPresets) {
    const d = distanceMeters(numLat, numLng, preset.lat, preset.lng);
    if (d < bestStreetDist) {
      bestStreetDist = d;
      nearestStreet = preset;
    }
  }

  if (nearBengaluru) {
    const streetName =
      nearestStreet && bestStreetDist <= 900
        ? nearestStreet.streetName
        : geocodeResult?.streetLabel ||
          `${nearestWard.wardName} (${numLat.toFixed(4)}, ${numLng.toFixed(4)})`;

    return {
      ward: nearestWard.wardName,
      wardNumber: nearestWard.wardNumber,
      streetName,
      matchedPresetId:
        nearestStreet && bestStreetDist <= 1200 ? nearestStreet.id : null,
      nearBengaluru: true,
    };
  }

  const realPlace =
    geocodeResult?.city || geocodeResult?.locality || 'Live GPS Location';
  const realStreet =
    geocodeResult?.displayLabel ||
    `Live GPS (${numLat.toFixed(5)}, ${numLng.toFixed(5)})`;

  return {
    ward: realPlace,
    wardNumber: 'LIVE',
    streetName: realStreet,
    matchedPresetId: null,
    nearBengaluru: false,
  };
}
