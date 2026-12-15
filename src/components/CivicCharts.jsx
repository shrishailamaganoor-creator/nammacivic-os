import { useState } from 'react';
import { Star } from 'lucide-react';

/**
 * Shared Google Maps-style 5-star rating strip (gold filled stars + muted count).
 */
export function StarRatingBar({ score5, displayValue, countText, className = '' }) {
  const clamped = Math.max(0, Math.min(5, score5));
  const fullStars = Math.round(clamped * 2) / 2;

  return (
    <div className={`inline-flex items-center gap-1 text-xs ${className}`}>
      <span className="font-medium text-[#202124] tabular-nums">
        {displayValue ?? clamped.toFixed(1)}
      </span>
      <span className="inline-flex items-center" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((idx) => {
          const filled = fullStars >= idx;
          const half = !filled && fullStars >= idx - 0.5;
          return (
            <Star
              key={idx}
              className="h-3 w-3"
              fill={filled ? '#FABB05' : half ? '#FDE293' : '#E8EAED'}
              stroke={filled || half ? '#FABB05' : '#DADCE0'}
              strokeWidth={1.5}
            />
          );
        })}
      </span>
      {countText && <span className="text-[#70757A] tabular-nums">({countText})</span>}
    </div>
  );
}

/**
 * Chart 1: Ward Accountability Grouped Bar Chart (Seriousness, Collection %, Pickup %).
 */
export function WardSeriousnessChart({ wards = [], clearance = [], onSelectWard }) {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!wards.length) return null;

  const width = 340;
  const height = 166;
  const padL = 26;
  const padR = 8;
  const padT = 16;
  const padB = 34;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const groupW = plotW / wards.length;
  const barW = Math.min(12, Math.floor((groupW - 14) / 3));

  const clearanceMap = new Map(clearance.map((c) => [c.wardName, c.clearancePct]));
  const activeWard = hoveredIdx !== null ? wards[hoveredIdx] : null;

  return (
    <div className="max-w-full overflow-hidden">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2.5 text-[#5F6368]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-[#1A73E8]" />
            Seriousness
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-[#188038]" />
            Collected %
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-[#F9AB00]" />
            Pickup %
          </span>
        </div>
        {activeWard && (
          <span className="font-mono-data text-[10px] font-semibold text-[#1A73E8]">
            {activeWard.wardName}: {activeWard.score}/100
          </span>
        )}
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="Ward Seriousness, Collection Rate, and Pickup Reliability Bar Chart"
      >
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = padT + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke={tick === 0 ? '#DADCE0' : '#F1F3F4'}
                strokeWidth="1"
              />
              {tick % 50 === 0 && (
                <text
                  x={padL - 4}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="9"
                  fill="#70757A"
                >
                  {tick}
                </text>
              )}
            </g>
          );
        })}

        {wards.map((w, i) => {
          const gx = padL + i * groupW + (groupW - barW * 3 - 4) / 2;
          const collectVal = clearanceMap.get(w.wardName) ?? 0;
          const series = [
            { val: w.score, fill: w.score < 65 ? '#D93025' : '#1A73E8' },
            { val: collectVal, fill: '#188038' },
            { val: w.pickupScorePct, fill: '#F9AB00' },
          ];

          return (
            <g
              key={w.wardNumber}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelectWard && onSelectWard(w.wardName)}
            >
              {hoveredIdx === i && (
                <rect
                  x={padL + i * groupW + 2}
                  y={padT - 2}
                  width={groupW - 4}
                  height={plotH + 4}
                  rx="6"
                  fill="#F8F9FA"
                />
              )}
              {series.map((s, si) => {
                const bh = Math.max(2, (s.val / 100) * plotH);
                const x = gx + si * (barW + 2);
                const y = padT + plotH - bh;
                return (
                  <rect
                    key={si}
                    x={x}
                    y={y}
                    width={barW}
                    height={bh}
                    rx="3"
                    fill={s.fill}
                  />
                );
              })}
              <text
                x={padL + i * groupW + groupW / 2}
                y={height - 16}
                textAnchor="middle"
                fontSize="9.5"
                fontWeight="600"
                fill="#202124"
              >
                {w.wardName.length > 9
                  ? `${w.wardName.slice(0, 8)}.`
                  : w.wardName}
              </text>
              <text
                x={padL + i * groupW + groupW / 2}
                y={height - 5}
                textAnchor="middle"
                fontSize="8.5"
                fill="#70757A"
              >
                W{w.wardNumber}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Chart 2: Waste Generation & Diversion Donut Ring + Legend.
 */
export function WasteDiversionDonutChart({ ledger }) {
  const total = Math.max(1, ledger?.totalGeneratedKg || 1);
  const segments = [
    {
      label: 'Collected & Diverted',
      value: ledger?.collectedDivertedKg || 0,
      color: '#188038',
    },
    {
      label: 'Open Street Backlog',
      value: ledger?.openUncollectedKg || 0,
      color: '#F9AB00',
    },
    {
      label: 'Rejected Mixed Loads',
      value: ledger?.rejectedUncollectedKg || 0,
      color: '#D93025',
    },
  ];

  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let cumulative = 0;

  return (
    <div className="flex max-w-full items-center gap-4 overflow-hidden">
      <div className="relative h-24 w-24 shrink-0">
        <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90">
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="#F1F3F4"
            strokeWidth="12"
          />
          {segments.map((seg) => {
            const frac = seg.value / total;
            const dash = frac * circumference;
            const offset = -cumulative * circumference;
            cumulative += frac;
            if (seg.value <= 0) return null;
            return (
              <circle
                key={seg.label}
                cx="50"
                cy="50"
                r={radius}
                fill="none"
                stroke={seg.color}
                strokeWidth="12"
                strokeDasharray={`${dash} ${circumference}`}
                strokeDashoffset={offset}
              />
            );
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono-data text-sm font-bold text-[#202124]">
            {ledger?.collectionRatePct ?? 0}%
          </span>
          <span className="text-[9px] text-[#70757A]">Diverted</span>
        </div>
      </div>

      <div className="min-w-0 flex-1 space-y-1.5 text-[11px]">
        {segments.map((seg) => (
          <div key={seg.label} className="flex items-center justify-between gap-2">
            <span className="inline-flex min-w-0 items-center gap-1.5 text-[#5F6368]">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: seg.color }}
              />
              <span className="truncate">{seg.label}</span>
            </span>
            <span className="font-mono-data shrink-0 font-semibold text-[#202124]">
              {seg.value.toLocaleString('en-IN')} kg
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Chart 3: 7-Day Reliability & Closure Velocity Line/Area Chart.
 */
export function ReliabilityTrendChart({ avgPickupPct = 82, completionPct = 17, verifiedCount = 2 }) {
  const [hoverDay, setHoverDay] = useState(null);
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const baseOffsets = [-4, -1, -7, -2, -5, 1, 0];
  const points = days.map((day, idx) => {
    const pickup = Math.max(
      35,
      Math.min(100, Math.round(avgPickupPct + baseOffsets[idx])),
    );
    const slaHealth = Math.max(
      20,
      Math.min(100, Math.round(completionPct + 38 + idx * 4 + verifiedCount * 2)),
    );
    return { day, pickup, slaHealth };
  });

  const width = 340;
  const height = 142;
  const padL = 26;
  const padR = 12;
  const padT = 14;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const coord = (idx, val) => ({
    x: padL + (idx / (points.length - 1)) * plotW,
    y: padT + plotH - (val / 100) * plotH,
  });

  const pickupPath = points
    .map((p, idx) => {
      const c = coord(idx, p.pickup);
      return `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
    })
    .join(' ');

  const pickupArea = `${pickupPath} L ${coord(points.length - 1, 0).x.toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL} ${(padT + plotH).toFixed(1)} Z`;

  const slaPath = points
    .map((p, idx) => {
      const c = coord(idx, p.slaHealth);
      return `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`;
    })
    .join(' ');

  const hovered = hoverDay !== null ? points[hoverDay] : points[points.length - 1];

  return (
    <div className="max-w-full overflow-hidden">
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-3 text-[#5F6368]">
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-3 bg-[#1A73E8]" />
            Tipper Arrival %
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-0.5 w-3 bg-[#188038]" />
            SLA Health %
          </span>
        </div>
        <span className="font-mono-data text-[10px] font-semibold text-[#202124]">
          {hovered.day}: {hovered.pickup}% / {hovered.slaHealth}%
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="7-Day Pickup Reliability and SLA Health Trend"
      >
        <defs>
          <linearGradient id="civicBlueArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1A73E8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#1A73E8" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[0, 50, 85, 100].map((tick) => {
          const y = padT + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke={tick === 85 ? '#188038' : '#F1F3F4'}
                strokeDasharray={tick === 85 ? '3 3' : undefined}
                strokeOpacity={tick === 85 ? 0.55 : 1}
              />
              {tick !== 85 && (
                <text
                  x={padL - 4}
                  y={y + 3}
                  textAnchor="end"
                  fontSize="8.5"
                  fill="#70757A"
                >
                  {tick}
                </text>
              )}
            </g>
          );
        })}

        <path d={pickupArea} fill="url(#civicBlueArea)" />
        <path
          d={pickupPath}
          fill="none"
          stroke="#1A73E8"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d={slaPath}
          fill="none"
          stroke="#188038"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {points.map((p, idx) => {
          const cp = coord(idx, p.pickup);
          const cs = coord(idx, p.slaHealth);
          return (
            <g
              key={p.day}
              className="cursor-pointer"
              onMouseEnter={() => setHoverDay(idx)}
              onMouseLeave={() => setHoverDay(null)}
            >
              <circle cx={cp.x} cy={cp.y} r="3" fill="#FFFFFF" stroke="#1A73E8" strokeWidth="2" />
              <circle cx={cs.x} cy={cs.y} r="2.8" fill="#FFFFFF" stroke="#188038" strokeWidth="2" />
              <text
                x={cp.x}
                y={height - 6}
                textAnchor="middle"
                fontSize="9"
                fill="#70757A"
              >
                {p.day}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Chart 4: Repeat Road-Cut Waste (INR Lakhs) & Water/Drainage Status Horizontal Bars.
 */
export function BottleneckImpactChart({ roadCuts = [], waterDrainage }) {
  const maxWaste = Math.max(
    10,
    ...roadCuts.map((rc) => Math.round((rc.estimatedWasteInr || 0) / 100000)),
  );

  return (
    <div className="space-y-2.5 max-w-full overflow-hidden">
      <div className="space-y-2">
        {roadCuts.map((rc) => {
          const wasteLakhs = Number((rc.estimatedWasteInr / 100000).toFixed(1));
          const pct = Math.min(100, Math.round((wasteLakhs / maxWaste) * 100));
          const locked = Boolean(rc.moratoriumLocked);
          return (
            <div key={rc.id} className="text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-[#202124]">
                  {rc.corridorName}
                </span>
                <span
                  className={`font-mono-data shrink-0 font-semibold ${
                    locked ? 'text-[#188038]' : 'text-[#D93025]'
                  }`}
                >
                  ₹{wasteLakhs}L · {rc.digCount}x
                </span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-[#F1F3F4]">
                <div
                  className={`h-full rounded-full transition-all ${
                    locked ? 'bg-[#188038]' : 'bg-[#D93025]'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {waterDrainage && (
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5 text-[11px]">
          <div className="flex items-center justify-between">
            <span className="font-medium text-[#202124]">
              Water / Drainage &amp; Road-Cut Resolution
            </span>
            <span className="font-mono-data font-semibold text-[#1A73E8]">
              {waterDrainage.resolvedCount}/{waterDrainage.totalCount} (
              {waterDrainage.resolutionPct}%)
            </span>
          </div>
          <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-[#FCE8E6]">
            <div
              className="h-full bg-[#188038] transition-all"
              style={{ width: `${waterDrainage.resolutionPct}%` }}
            />
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-[#70757A]">
            <span>{waterDrainage.resolvedCount} Controlled / Clean</span>
            <span>{waterDrainage.pendingCount} Pending Intervention</span>
          </div>
        </div>
      )}
    </div>
  );
}
