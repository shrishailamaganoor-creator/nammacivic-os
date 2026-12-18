/**
 * Cross-platform browser guards for non-HTTPS LAN IPs, WebViews, iOS Safari,
 * and high-DPR Android viewports.
 */

export function safeId(prefix = 'id') {
  try {
    if (
      typeof globalThis !== 'undefined' &&
      globalThis.crypto &&
      typeof globalThis.crypto.randomUUID === 'function'
    ) {
      return globalThis.crypto.randomUUID();
    }
  } catch {
    // Fallback on non-HTTPS LAN IPs or restricted WebViews
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function safeRandomHex(len = 4) {
  try {
    if (
      typeof globalThis !== 'undefined' &&
      globalThis.crypto &&
      typeof globalThis.crypto.getRandomValues === 'function'
    ) {
      const bytes = new Uint8Array(Math.ceil(len / 2));
      globalThis.crypto.getRandomValues(bytes);
      return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, len)
        .toUpperCase();
    }
  } catch {
    // Fallback on restricted environments
  }
  return Math.floor(Math.random() * Math.pow(16, Math.min(8, len)))
    .toString(16)
    .toUpperCase()
    .padStart(len, '0')
    .slice(0, len);
}

export function safeStorageGet(key, fallback = null) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return fallback;
    }
    const val = window.localStorage.getItem(key);
    return val !== null ? val : fallback;
  } catch {
    return fallback;
  }
}

export function safeStorageSet(key, value) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function safeStorageRemove(key) {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

export function clearAllMobileStorage() {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
  } catch {
    // Ignore storage clear errors
  }
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.clear();
    }
  } catch {
    // Ignore sessionStorage clear errors
  }
}

export function safeCreateBroadcastChannel(channelName) {
  try {
    if (
      typeof window === 'undefined' ||
      typeof window.BroadcastChannel !== 'function'
    ) {
      return null;
    }
    return new window.BroadcastChannel(channelName);
  } catch {
    return null;
  }
}

export function getSafeDpr(maxCap = 1.5) {
  try {
    const raw =
      typeof window !== 'undefined' ? Number(window.devicePixelRatio) || 1 : 1;
    return Math.max(1, Math.min(raw, maxCap));
  } catch {
    return 1;
  }
}

export function isBenignBrowserWarning(message) {
  const msg = String(message || '').toLowerCase();
  return msg.includes('resizeobserver loop');
}

export function isValidCoordPair(lat, lng) {
  if (
    lat === null ||
    lat === '' ||
    lat === undefined ||
    lng === null ||
    lng === '' ||
    lng === undefined
  ) {
    return false;
  }
  const numLat = Number(lat);
  const numLng = Number(lng);
  return (
    Number.isFinite(numLat) &&
    Number.isFinite(numLng) &&
    Math.abs(numLat) <= 90 &&
    Math.abs(numLng) <= 180
  );
}

export function safeToFixed(val, decimals = 5, fallback = 0) {
  const num = Number(val);
  return (Number.isFinite(num) ? num : fallback).toFixed(decimals);
}

export function escapeHtmlText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
