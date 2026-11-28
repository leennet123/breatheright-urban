import { useState } from 'react';
import type { HourlyPoint, PeakExposure, SafeWindow } from '../shared/airTypes.ts';

interface HourlyChartProps {
  hourly: HourlyPoint[];
  bestWindow: SafeWindow | null;
  peakHour?: PeakExposure | null;
}

function getBarColor(aqi: number): string {
  if (aqi <= 50) return '#059669';
  if (aqi <= 100) return '#d97706';
  if (aqi <= 150) return '#ea580c';
  if (aqi <= 200) return '#dc2626';
  if (aqi <= 300) return '#7e22ce';
  return '#881337';
}

export function HourlyChart({ hourly, bestWindow, peakHour }: HourlyChartProps) {
  const [viewMode, setViewMode] = useState<'chart' | 'table'>('chart');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null);

  if (!hourly.length) {
    return (
      <p className="text-sm text-slate-500 py-6">
        Hourly forecast data is currently unavailable for this location.
      </p>
    );
  }

  const maxAqi = Math.max(120, ...hourly.map((h) => h.us_aqi));
  const chartHeight = 160;
  const baselineY = 182;
  const slotWidth = 720 / hourly.length;

  const activeIndex = pinnedIndex ?? hoveredIndex;
  const activePoint = activeIndex !== null ? hourly[activeIndex] ?? null : null;

  const yForValue = (val: number) => {
    const clamped = Math.min(maxAqi, Math.max(0, val));
    return baselineY - (clamped / maxAqi) * chartHeight;
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs font-mono tabular-nums text-slate-600 min-h-[1.25rem]">
          {activePoint ? (
            <span>
              <strong className="text-slate-900">{activePoint.time.slice(11, 16)}</strong>
              {' · '}
              <strong className="text-slate-900">{activePoint.us_aqi} US AQI</strong>
              {` (${activePoint.category})`}
              {activePoint.pm2_5 !== null ? ` · PM2.5 ${activePoint.pm2_5.toFixed(1)} µg/m³` : ''}
              {activePoint.pm10 !== null ? ` · PM10 ${activePoint.pm10.toFixed(1)}` : ''}
              {activePoint.nitrogen_dioxide !== null
                ? ` · NO₂ ${activePoint.nitrogen_dioxide.toFixed(1)}`
                : ''}
              {activePoint.ozone !== null ? ` · O₃ ${activePoint.ozone.toFixed(1)} µg/m³` : ''}
              {pinnedIndex !== null && (
                <button
                  type="button"
                  onClick={() => setPinnedIndex(null)}
                  className="ml-2 text-blue-700 underline hover:text-blue-900 cursor-pointer"
                >
                  Unpin
                </button>
              )}
            </span>
          ) : bestWindow ? (
            <span>
              Shaded green band marks the lowest-exposure 3h block:{' '}
              <strong className="text-slate-900">
                {bestWindow.start_time.slice(11, 16)}–{bestWindow.end_time.slice(11, 16)}
              </strong>{' '}
              (avg {bestWindow.avg_aqi} AQI). Click or hover any bar to inspect.
            </span>
          ) : (
            <span>Click, hover, or focus any hourly bar to inspect concentrations.</span>
          )}
        </div>

        <div
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0"
          role="group"
          aria-label="Forecast display mode"
        >
          <button
            type="button"
            onClick={() => setViewMode('chart')}
            aria-pressed={viewMode === 'chart'}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'chart'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Chart
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            aria-pressed={viewMode === 'table'}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'table'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hourly Table
          </button>
        </div>
      </div>

      {viewMode === 'chart' ? (
        <div className="space-y-3">
          <div className="w-full overflow-x-auto">
            <svg
              viewBox="0 0 760 212"
              className="w-full min-w-[540px] h-auto block select-none"
              role="img"
              aria-label="24-hour US AQI forecast bar chart with lowest-exposure window highlighted"
            >
              {[50, 100, 150, 200].map((threshold) => {
                if (threshold > maxAqi) return null;
                const y = yForValue(threshold);
                return (
                  <g key={threshold}>
                    <line
                      x1="34"
                      x2="754"
                      y1={y}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                      strokeWidth="1"
                    />
                    <text
                      x="28"
                      y={y + 3}
                      textAnchor="end"
                      fontSize="10"
                      fontFamily="JetBrains Mono, monospace"
                      fill="#64748b"
                    >
                      {threshold}
                    </text>
                  </g>
                );
              })}

              <line x1="34" x2="754" y1={baselineY} y2={baselineY} stroke="#cbd5e1" strokeWidth="1" />

              {hourly.map((pt, idx) => {
                const xBase = 36 + idx * slotWidth;
                const barW = Math.max(8, slotWidth - 6);
                const barX = xBase + 3;
                const barH = Math.max(6, (pt.us_aqi / maxAqi) * chartHeight);
                const barY = baselineY - barH;

                const inSafeWindow =
                  bestWindow !== null &&
                  pt.time >= bestWindow.start_time &&
                  pt.time <= bestWindow.end_time;
                const isPeak = peakHour !== null && peakHour !== undefined && pt.time === peakHour.time;
                const isSelected = activeIndex === idx;

                return (
                  <g
                    key={pt.time}
                    tabIndex={0}
                    role="button"
                    aria-pressed={pinnedIndex === idx}
                    aria-label={`${pt.time.slice(11, 16)}: ${pt.us_aqi} US AQI, ${pt.category}`}
                    onMouseEnter={() => setHoveredIndex(idx)}
                    onMouseLeave={() => setHoveredIndex(null)}
                    onFocus={() => setHoveredIndex(idx)}
                    onBlur={() => setHoveredIndex(null)}
                    onClick={() => setPinnedIndex((prev) => (prev === idx ? null : idx))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setPinnedIndex((prev) => (prev === idx ? null : idx));
                      }
                    }}
                    className="cursor-pointer outline-none"
                  >
                    {inSafeWindow && (
                      <rect
                        x={xBase}
                        y={16}
                        width={slotWidth}
                        height={baselineY - 16}
                        fill="#ecfdf5"
                      />
                    )}
                    <rect
                      x={barX}
                      y={barY}
                      width={barW}
                      height={barH}
                      rx="3"
                      fill={getBarColor(pt.us_aqi)}
                      stroke={isSelected ? '#0f172a' : 'none'}
                      strokeWidth={isSelected ? '1.5' : '0'}
                      opacity={activeIndex !== null && !isSelected ? 0.45 : 1}
                    />
                    {isPeak && (
                      <circle
                        cx={barX + barW / 2}
                        cy={Math.max(10, barY - 6)}
                        r="3"
                        fill="#0f172a"
                      />
                    )}
                    {idx % 3 === 0 && (
                      <text
                        x={barX + barW / 2}
                        y={200}
                        textAnchor="middle"
                        fontSize="10"
                        fontFamily="JetBrains Mono, monospace"
                        fill="#475569"
                      >
                        {pt.time.slice(11, 16)}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-xs bg-emerald-50 border border-emerald-300 inline-block" />
              Best 3h window
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-900 inline-block" />
              Peak forecast hour
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-emerald-600 inline-block" />
              Good (0–50)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-amber-600 inline-block" />
              Moderate (51–100)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-orange-600 inline-block" />
              Sensitive (101–150)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-xs bg-red-600 inline-block" />
              Unhealthy (151+)
            </span>
          </div>
        </div>
      ) : (
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                <th className="py-2.5 px-3">Local Time</th>
                <th className="py-2.5 px-3 text-right">US AQI</th>
                <th className="py-2.5 px-3">Category</th>
                <th className="py-2.5 px-3 text-right">PM2.5 (µg/m³)</th>
                <th className="py-2.5 px-3 text-right">NO₂ (µg/m³)</th>
                <th className="py-2.5 px-3 text-right">O₃ (µg/m³)</th>
                <th className="py-2.5 px-3">Window</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {hourly.map((pt) => {
                const inSafeWindow =
                  bestWindow !== null &&
                  pt.time >= bestWindow.start_time &&
                  pt.time <= bestWindow.end_time;
                const isPeak = peakHour !== null && peakHour !== undefined && pt.time === peakHour.time;
                return (
                  <tr
                    key={pt.time}
                    className={inSafeWindow ? 'bg-emerald-50/60' : 'hover:bg-slate-50'}
                  >
                    <td className="py-2 px-3 font-mono tabular-nums text-slate-900">
                      {pt.time.slice(11, 16)}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right font-semibold text-slate-900">
                      {pt.us_aqi}
                    </td>
                    <td className="py-2 px-3 text-slate-700">{pt.category}</td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-700">
                      {pt.pm2_5 !== null ? pt.pm2_5.toFixed(1) : '—'}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-700">
                      {pt.nitrogen_dioxide !== null ? pt.nitrogen_dioxide.toFixed(1) : '—'}
                    </td>
                    <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-700">
                      {pt.ozone !== null ? pt.ozone.toFixed(1) : '—'}
                    </td>
                    <td className="py-2 px-3 text-xs font-medium">
                      {inSafeWindow ? (
                        <span className="text-emerald-800">Best 3h window</span>
                      ) : isPeak ? (
                        <span className="text-amber-800">Peak hour</span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
