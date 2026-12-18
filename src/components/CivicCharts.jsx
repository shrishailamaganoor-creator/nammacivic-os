import { useState } from 'react';
import { Star } from 'lucide-react';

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
 * Chart 1: Ward Responsiveness & Closure Bar Chart (computed 100% from live reports).
 */
export function WardSeriousnessChart({ wards = [], onSelectWard }) {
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
  const barW = Math.max(4, Math.min(16, Math.floor((groupW - 12) / 2)));
  const activeWard = hoveredIdx !== null ? wards[hoveredIdx] : null;

  return (
    <div className="max-w-full overflow-hidden">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex flex-wrap items-center gap-2.5 text-[#5F6368]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-[#1A73E8]" />
            Score
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-[#188038]" />
            Cleared %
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
        aria-label="Live Ward Score and Closure Rate Chart"
      >
        {[0, 50, 100].map((tick) => {
          const y = padT + plotH - (tick / 100) * plotH;
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke={tick === 0 ? '#DADCE0' : '#F1F3F4'}
              />
              <text x={padL - 4} y={y + 3} textAnchor="end" fontSize="9" fill="#70757A">
                {tick}
              </text>
            </g>
          );
        })}

        {wards.map((w, i) => {
          const gx = padL + i * groupW + (groupW - barW * 2 - 4) / 2;
          const series = [
            { val: w.score, fill: w.score < 55 ? '#D93025' : '#1A73E8' },
            { val: w.closureRatePct, fill: '#188038' },
          ];
          return (
            <g
              key={`${w.wardName}-${w.wardNumber}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredIdx(i)}
              onMouseLeave={() => setHoveredIdx(null)}
              onClick={() => onSelectWard && onSelectWard(w.wardName)}
            >
              {series.map((s, si) => {
                const bh = Math.max(2, (s.val / 100) * plotH);
                return (
                  <rect
                    key={si}
                    x={gx + si * (barW + 4)}
                    y={padT + plotH - bh}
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
                fontSize="9"
                fontWeight="600"
                fill="#202124"
              >
                {w.wardName.length > 8 ? `${w.wardName.slice(0, 7)}.` : w.wardName}
              </text>
              <text
                x={padL + i * groupW + groupW / 2}
                y={height - 5}
                textAnchor="middle"
                fontSize="8"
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
 * Chart 2: Waste Generation & Diversion Donut Ring (100% live from reports + BWG logs).
 */
export function WasteDiversionDonutChart({ ledger }) {
  const total = Math.max(1, ledger?.totalGeneratedKg || 0);
  const segments = [
    {
      label: 'Cleared & Diverted',
      value: ledger?.collectedDivertedKg || 0,
      color: '#188038',
    },
    {
      label: 'Open Active Load',
      value: ledger?.openUncollectedKg || 0,
      color: '#F9AB00',
    },
    {
      label: 'Rejected Mixed',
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
          {(ledger?.totalGeneratedKg || 0) > 0 &&
            segments.map((seg) => {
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
 * Chart 3: Real 7-Day Reported vs Resolved Daily Activity Chart (zero hardcoded offsets).
 */
export function DailyActivityChart({ dailySeries = [] }) {
  if (!dailySeries.length) return null;

  const maxCount = Math.max(
    2,
    ...dailySeries.map((d) => Math.max(d.reported, d.resolved)),
  );
  const width = 340;
  const height = 136;
  const padL = 24;
  const padR = 10;
  const padT = 14;
  const padB = 24;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const groupW = plotW / dailySeries.length;
  const barW = Math.min(12, Math.floor((groupW - 8) / 2));

  return (
    <div className="max-w-full overflow-hidden">
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-3 text-[#5F6368]">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-[#D93025]" />
            Reported
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-xs bg-[#188038]" />
            Resolved
          </span>
        </div>
        <span className="font-mono-data text-[10px] text-[#5F6368]">
          Last 7 Local Days
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full select-none"
        role="img"
        aria-label="7-Day Reported vs Resolved Counts"
      >
        {[0, Math.ceil(maxCount / 2), maxCount].map((tick, idx) => {
          const y = padT + plotH - (tick / maxCount) * plotH;
          return (
            <g key={`${tick}-${idx}`}>
              <line
                x1={padL}
                y1={y}
                x2={width - padR}
                y2={y}
                stroke={tick === 0 ? '#DADCE0' : '#F1F3F4'}
              />
              <text x={padL - 4} y={y + 3} textAnchor="end" fontSize="8.5" fill="#70757A">
                {tick}
              </text>
            </g>
          );
        })}

        {dailySeries.map((d, i) => {
          const gx = padL + i * groupW + (groupW - barW * 2 - 3) / 2;
          const rH = d.reported > 0 ? Math.max(3, (d.reported / maxCount) * plotH) : 1;
          const cH = d.resolved > 0 ? Math.max(3, (d.resolved / maxCount) * plotH) : 1;
          return (
            <g key={d.key}>
              <rect
                x={gx}
                y={padT + plotH - rH}
                width={barW}
                height={rH}
                rx="2"
                fill={d.reported > 0 ? '#D93025' : '#E8EAED'}
              />
              <rect
                x={gx + barW + 3}
                y={padT + plotH - cH}
                width={barW}
                height={cH}
                rx="2"
                fill={d.resolved > 0 ? '#188038' : '#E8EAED'}
              />
              <text
                x={padL + i * groupW + groupW / 2}
                y={height - 6}
                textAnchor="middle"
                fontSize="9"
                fill="#70757A"
              >
                {d.day}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
