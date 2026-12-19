import type { CityObservation } from '../types/airQuality';
import { POLLUTANT_DEFINITIONS } from '../utils/aqiEngine';

interface PollutantBreakdownGridProps {
  observation: CityObservation;
}

export function PollutantBreakdownGrid({ observation }: PollutantBreakdownGridProps) {
  const { pollutants, naqi, city } = observation;

  return (
    <section aria-labelledby="species-heading" className="mt-8">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <h2 id="species-heading" className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Criteria Pollutants &amp; Guideline Thresholds — {city.name}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Measured concentrations benchmarked against WHO 2021 &amp; India CPCB 24-hour standards
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {POLLUTANT_DEFINITIONS.map((def) => {
          const value = pollutants[def.key];
          const subIndex = naqi.subIndices[def.key];
          const isDominant = naqi.dominantPollutant === def.key;
          const pctOfCpcb = Math.round((value / def.cpcbLimit) * 100);
          const pctOfWho = Math.round((value / def.whoGuideline) * 100);

          let statusText = 'Within WHO';
          let statusGlyph = '●';
          let statusColor = 'text-emerald-700 dark:text-emerald-400';
          let barColor = 'bg-emerald-600 dark:bg-emerald-400';

          if (value > def.cpcbLimit) {
            statusText = 'Exceeds CPCB';
            statusGlyph = '✖';
            statusColor = 'text-rose-700 dark:text-rose-400';
            barColor = 'bg-rose-600 dark:bg-rose-400';
          } else if (value > def.whoGuideline) {
            statusText = 'Above WHO';
            statusGlyph = '▲';
            statusColor = 'text-amber-700 dark:text-amber-400';
            barColor = 'bg-amber-500 dark:bg-amber-400';
          }

          return (
            <article
              key={def.key}
              className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>{def.name}</span>
                      {isDominant && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-blue-600 dark:text-sky-400">Primary Driver</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1 font-mono text-base font-semibold text-slate-900 dark:text-slate-100">
                      {def.symbol}
                    </h3>
                  </div>

                  <span className={`text-xs font-semibold whitespace-nowrap ${statusColor}`}>
                    <span aria-hidden="true" className="mr-1">
                      {statusGlyph}
                    </span>
                    {statusText}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <div>
                    <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
                      {value}
                    </span>
                    <span className="ml-1.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                      {def.unit}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    Sub-index {subIndex}
                  </span>
                </div>

                {/* Progress bar relative to CPCB limit */}
                <div className="mt-3">
                  <div
                    className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                    aria-hidden="true"
                  >
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${Math.min(100, Math.max(3, pctOfCpcb))}%` }}
                    />
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    <span>WHO {def.whoGuideline} ({pctOfWho}%)</span>
                    <span>CPCB {def.cpcbLimit} ({pctOfCpcb}%)</span>
                  </div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs space-y-1">
                <p className="text-slate-600 dark:text-slate-300 leading-snug">
                  <span className="font-medium text-slate-800 dark:text-slate-200">Sources:</span> {def.sources}
                </p>
                <p className="text-slate-500 dark:text-slate-400 leading-snug">{def.healthImpact}</p>
              </div>
            </article>
          );
        })}
      </div>

      {/* Optical & Coarse Aerosol Strip */}
      <div className="mt-4 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100 dark:divide-slate-700/60">
        <div className="pt-1 sm:pt-0 sm:pr-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Mineral Dust Concentration</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold text-slate-900 dark:text-slate-100">
              {pollutants.dust}
            </span>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">µg/m³</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Resuspended soil, road silt, and long-range desert transport
          </p>
        </div>

        <div className="pt-3 sm:pt-0 sm:px-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Aerosol Optical Depth (550 nm)</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold text-slate-900 dark:text-slate-100">
              {pollutants.aod.toFixed(2)}
            </span>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">AOD</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Columnar haze attenuation (&gt;0.40 indicates dense regional aerosol loading)
          </p>
        </div>

        <div className="pt-3 sm:pt-0 sm:pl-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Surface Solar UV Index</div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-xl font-semibold text-slate-900 dark:text-slate-100">
              {pollutants.uvIndex.toFixed(1)}
            </span>
            <span className="font-mono text-xs text-slate-500 dark:text-slate-400">UV</span>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Drives photochemical conversion of NO₂ and VOCs into ground-level O₃
          </p>
        </div>
      </div>
    </section>
  );
}
