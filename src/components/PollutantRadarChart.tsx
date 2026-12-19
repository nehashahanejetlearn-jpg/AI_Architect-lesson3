import type { AqiStandard, CityObservation } from '../types/airQuality';
import { getActiveAqiValue, getAqiCategory, POLLUTANT_DEFINITIONS } from '../utils/aqiEngine';

interface PollutantRadarChartProps {
  observation: CityObservation;
  standard: AqiStandard;
}

export function PollutantRadarChart({ observation, standard }: PollutantRadarChartProps) {
  const cx = 150;
  const cy = 136;
  const maxRadius = 92;
  const axesCount = POLLUTANT_DEFINITIONS.length;

  // Normalize each pollutant against CPCB 24h limit (100% = 0.5 radius, 200% = 1.0 radius)
  const ratios = POLLUTANT_DEFINITIONS.map((def) => {
    const val = observation.pollutants[def.key];
    const ratioOfLimit = val / def.cpcbLimit;
    const clampedNorm = Math.min(1, ratioOfLimit / 2);
    return {
      def,
      val,
      pctOfLimit: Math.round(ratioOfLimit * 100),
      norm: Math.max(0.08, clampedNorm),
    };
  });

  const getPoint = (index: number, radiusFraction: number) => {
    const angle = (Math.PI * 2 * index) / axesCount - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * maxRadius * radiusFraction,
      y: cy + Math.sin(angle) * maxRadius * radiusFraction,
    };
  };

  const rings = [0.25, 0.5, 0.75, 1];
  const dataPolygonPoints = ratios
    .map((r, idx) => {
      const pt = getPoint(idx, r.norm);
      return `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`;
    })
    .join(' ');

  const aqiVal = getActiveAqiValue(observation, standard);
  const category = getAqiCategory(aqiVal, standard);

  return (
    <article className="h-full bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-5 flex flex-col justify-between">
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Pollutant Signature Profile
          </h3>
          <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
            100% ring = CPCB Limit
          </span>
        </div>

        <div className="mt-2 flex justify-center">
          <svg
            viewBox="0 0 300 272"
            className="w-full max-w-[300px] h-auto"
            role="img"
            aria-label={`6-axis pollutant radar profile for ${observation.city.name} relative to CPCB national standards.`}
          >
            {/* Polygonal Reference Rings */}
            {rings.map((ring) => {
              const pts = Array.from({ length: axesCount }, (_, idx) => {
                const p = getPoint(idx, ring);
                return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
              }).join(' ');
              const isCpcbRing = ring === 0.5;
              return (
                <polygon
                  key={ring}
                  points={pts}
                  fill="none"
                  className={
                    isCpcbRing
                      ? 'stroke-amber-500/60 dark:stroke-amber-400/60'
                      : 'stroke-slate-200 dark:stroke-slate-800'
                  }
                  strokeWidth={isCpcbRing ? '1.25' : '1'}
                  strokeDasharray={isCpcbRing ? '3 3' : undefined}
                />
              );
            })}

            {/* Radial Axis Spokes & Labels */}
            {ratios.map((item, idx) => {
              const outer = getPoint(idx, 1);
              const labelPos = getPoint(idx, 1.24);
              return (
                <g key={item.def.key}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={outer.x}
                    y2={outer.y}
                    className="stroke-slate-200 dark:stroke-slate-800"
                    strokeWidth="1"
                  />
                  <text
                    x={labelPos.x}
                    y={labelPos.y + 3}
                    textAnchor="middle"
                    className="fill-slate-700 dark:fill-slate-300 font-mono text-[10px] font-semibold"
                  >
                    {item.def.symbol} ({item.pctOfLimit}%)
                  </text>
                </g>
              );
            })}

            {/* Data Polygon */}
            <polygon
              points={dataPolygonPoints}
              className="fill-blue-600/15 dark:fill-sky-400/20 stroke-blue-600 dark:stroke-sky-400"
              strokeWidth="2"
              strokeLinejoin="round"
            />

            {/* Vertices */}
            {ratios.map((item, idx) => {
              const p = getPoint(idx, item.norm);
              return (
                <circle
                  key={`vertex-${item.def.key}`}
                  cx={p.x}
                  cy={p.y}
                  r="3.2"
                  className="fill-blue-600 dark:fill-sky-400 stroke-white dark:stroke-[#1E293B]"
                  strokeWidth="1.5"
                />
              );
            })}
          </svg>
        </div>
      </div>

      {/* Health & Exposure Guidance */}
      <div className={`mt-2 p-3.5 rounded-md border ${category.surfaceClass} ${category.borderClass}`}>
        <div className="flex items-center justify-between gap-2">
          <span className={`text-xs font-semibold ${category.textClass}`}>
            <span aria-hidden="true" className="mr-1.5">
              {category.glyph}
            </span>
            {category.label} Air Advisory
          </span>
          <span className="font-mono text-xs text-slate-600 dark:text-slate-300">
            {standard === 'naqi' ? `NAQI ${aqiVal}` : `US AQI ${aqiVal}`}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
          {category.healthAdvisory}
        </p>
        <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
          <strong className="font-medium text-slate-800 dark:text-slate-200">Sensitive groups:</strong>{' '}
          {category.sensitiveGroups}
        </p>
      </div>
    </article>
  );
}
