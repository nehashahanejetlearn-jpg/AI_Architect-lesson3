import { useMemo, useState } from 'react';
import type { CityObservation, HourlyMetricKey } from '../types/airQuality';

interface DiurnalTrendChartProps {
  observation: CityObservation;
}

interface MetricOption {
  key: HourlyMetricKey;
  label: string;
  unit: string;
  guidelineValue: number | null;
  guidelineLabel: string | null;
}

const METRIC_OPTIONS: MetricOption[] = [
  { key: 'pm2_5', label: 'PM₂.₅', unit: 'µg/m³', guidelineValue: 15, guidelineLabel: 'WHO 24h (15)' },
  { key: 'pm10', label: 'PM₁₀', unit: 'µg/m³', guidelineValue: 45, guidelineLabel: 'WHO 24h (45)' },
  { key: 'us_aqi', label: 'US AQI', unit: 'index', guidelineValue: 100, guidelineLabel: 'Moderate (100)' },
  { key: 'no2', label: 'NO₂', unit: 'µg/m³', guidelineValue: 25, guidelineLabel: 'WHO 24h (25)' },
  { key: 'o3', label: 'O₃', unit: 'µg/m³', guidelineValue: 100, guidelineLabel: 'WHO 8h (100)' },
];

export function DiurnalTrendChart({ observation }: DiurnalTrendChartProps) {
  const [selectedMetric, setSelectedMetric] = useState<HourlyMetricKey>('pm2_5');
  const [activeIndex, setActiveIndex] = useState<number>(6);

  const metricConfig = METRIC_OPTIONS.find((m) => m.key === selectedMetric) ?? METRIC_OPTIONS[0];
  const points = observation.hourly;

  const chartGeometry = useMemo(() => {
    const width = 680;
    const height = 230;
    const padLeft = 44;
    const padRight = 18;
    const padTop = 18;
    const padBottom = 32;
    const innerWidth = width - padLeft - padRight;
    const innerHeight = height - padTop - padBottom;

    const values = points.map((pt) => (selectedMetric === 'us_aqi' ? pt.usAqi : pt[selectedMetric]));
    const rawMax = Math.max(...values, metricConfig.guidelineValue ?? 0, 10);
    const yMax = Math.ceil((rawMax * 1.15) / 10) * 10;

    const coords = points.map((pt, idx) => {
      const val = selectedMetric === 'us_aqi' ? pt.usAqi : pt[selectedMetric];
      const x = padLeft + (points.length > 1 ? (idx / (points.length - 1)) * innerWidth : innerWidth / 2);
      const y = padTop + innerHeight - (val / yMax) * innerHeight;
      return { x, y, val, pt };
    });

    const linePath = coords.map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaPath =
      coords.length > 0
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padTop + innerHeight).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padTop + innerHeight).toFixed(1)} Z`
        : '';

    const guidelineY =
      metricConfig.guidelineValue !== null && metricConfig.guidelineValue <= yMax
        ? padTop + innerHeight - (metricConfig.guidelineValue / yMax) * innerHeight
        : null;

    const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => ({
      value: Math.round(yMax * t),
      y: padTop + innerHeight - t * innerHeight,
    }));

    return { width, height, padLeft, padRight, padTop, padBottom, innerWidth, innerHeight, yMax, coords, linePath, areaPath, guidelineY, yTicks };
  }, [points, selectedMetric, metricConfig]);

  const safeActiveIndex = Math.min(Math.max(0, activeIndex), Math.max(0, chartGeometry.coords.length - 1));
  const activeCoord = chartGeometry.coords[safeActiveIndex];

  const handleKeyDown = (e: React.KeyboardEvent<SVGSVGElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      setActiveIndex((prev) => Math.min(points.length - 1, prev + 1));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveIndex((prev) => Math.max(0, prev - 1));
    }
  };

  return (
    <article className="h-full bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-5 flex flex-col justify-between">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            24-Hour Diurnal Curve — {observation.city.name}
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Hourly concentration trend with boundary-layer &amp; wind context (IST)
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Select hourly pollutant curve"
          className="inline-flex items-center gap-1 p-1 rounded-md bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/70"
        >
          {METRIC_OPTIONS.map((option) => {
            const active = option.key === selectedMetric;
            return (
              <button
                key={option.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedMetric(option.key)}
                className={`px-2.5 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  active
                    ? 'bg-white dark:bg-[#0F172A] text-slate-900 dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Crosshair Readout Strip */}
      {activeCoord && (
        <div className="mt-4 px-3 py-2 rounded-md bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {activeCoord.pt.label} IST
            </span>
            <span className="text-slate-400" aria-hidden="true">·</span>
            <span className="text-slate-600 dark:text-slate-300">
              {metricConfig.label}:{' '}
              <strong className="font-mono text-blue-600 dark:text-sky-400">
                {activeCoord.val} {metricConfig.unit}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-4 text-slate-500 dark:text-slate-400 font-mono">
            <span>Wind {activeCoord.pt.windSpeedKmh} km/h</span>
            <span>BLH {activeCoord.pt.boundaryLayerHeightM} m</span>
            <span>RH {activeCoord.pt.humidityPct}%</span>
          </div>
        </div>
      )}

      {/* Interactive SVG Plot */}
      <div className="mt-4 w-full">
        <svg
          viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
          className="w-full h-auto cursor-crosshair select-none focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
          role="img"
          tabIndex={0}
          onKeyDown={handleKeyDown}
          aria-label={`24-hour ${metricConfig.label} concentration chart for ${observation.city.name}. Use left and right arrow keys to inspect hourly readings.`}
        >
          <defs>
            <linearGradient id="vayuCurveFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#2563EB" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#2563EB" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal Grid Lines */}
          {chartGeometry.yTicks.map((tick) => (
            <g key={tick.value}>
              <line
                x1={chartGeometry.padLeft}
                x2={chartGeometry.width - chartGeometry.padRight}
                y1={tick.y}
                y2={tick.y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth="1"
              />
              <text
                x={chartGeometry.padLeft - 8}
                y={tick.y + 3.5}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 font-mono text-[10px]"
              >
                {tick.value}
              </text>
            </g>
          ))}

          {/* WHO / Threshold Reference Line */}
          {chartGeometry.guidelineY !== null && metricConfig.guidelineLabel && (
            <g>
              <line
                x1={chartGeometry.padLeft}
                x2={chartGeometry.width - chartGeometry.padRight}
                y1={chartGeometry.guidelineY}
                y2={chartGeometry.guidelineY}
                className="stroke-amber-500/80 dark:stroke-amber-400/80"
                strokeWidth="1.25"
                strokeDasharray="4 4"
              />
              <text
                x={chartGeometry.width - chartGeometry.padRight - 4}
                y={chartGeometry.guidelineY - 5}
                textAnchor="end"
                className="fill-amber-700 dark:fill-amber-400 font-mono text-[10px]"
              >
                {metricConfig.guidelineLabel}
              </text>
            </g>
          )}

          {/* Area & Line */}
          {chartGeometry.areaPath && <path d={chartGeometry.areaPath} fill="url(#vayuCurveFill)" />}
          {chartGeometry.linePath && (
            <path
              d={chartGeometry.linePath}
              fill="none"
              className="stroke-blue-600 dark:stroke-sky-400"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}

          {/* X-Axis Labels every 4 hours */}
          {chartGeometry.coords.map((c, idx) =>
            idx % 4 === 0 || idx === chartGeometry.coords.length - 1 ? (
              <text
                key={c.pt.isoTime}
                x={c.x}
                y={chartGeometry.height - 10}
                textAnchor="middle"
                className="fill-slate-500 dark:fill-slate-400 font-mono text-[10px]"
              >
                {c.pt.label}
              </text>
            ) : null
          )}

          {/* Active Crosshair */}
          {activeCoord && (
            <g>
              <line
                x1={activeCoord.x}
                x2={activeCoord.x}
                y1={chartGeometry.padTop}
                y2={chartGeometry.padTop + chartGeometry.innerHeight}
                className="stroke-slate-400/70 dark:stroke-slate-500/70"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r="4.5"
                className="fill-blue-600 dark:fill-sky-400 stroke-white dark:stroke-[#1E293B]"
                strokeWidth="2"
              />
            </g>
          )}

          {/* Invisible Hover Hit Targets */}
          {chartGeometry.coords.map((c, idx) => {
            const sliceWidth = chartGeometry.innerWidth / Math.max(1, chartGeometry.coords.length);
            return (
              <rect
                key={`hit-${c.pt.isoTime}`}
                x={c.x - sliceWidth / 2}
                y={chartGeometry.padTop}
                width={sliceWidth}
                height={chartGeometry.innerHeight}
                fill="transparent"
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => setActiveIndex(idx)}
              />
            );
          })}
        </svg>
      </div>
    </article>
  );
}
