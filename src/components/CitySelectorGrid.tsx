import type { AqiStandard, CityId, CityObservation } from '../types/airQuality';
import { getActiveAqiValue, getAqiCategory, POLLUTANT_DEFINITIONS } from '../utils/aqiEngine';

interface CitySelectorGridProps {
  observations: CityObservation[];
  selectedCityId: CityId;
  standard: AqiStandard;
  onSelectCity: (cityId: CityId) => void;
}

export function CitySelectorGrid({
  observations,
  selectedCityId,
  standard,
  onSelectCity,
}: CitySelectorGridProps) {
  return (
    <section id="overview" aria-labelledby="overview-heading" className="scroll-mt-24">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <h2 id="overview-heading" className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Regional Air Quality Index
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Select a city to inspect pollutant composition and dispersion dynamics
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {observations.map((obs) => {
          const isSelected = obs.city.id === selectedCityId;
          const aqiValue = getActiveAqiValue(obs, standard);
          const category = getAqiCategory(aqiValue, standard);
          const dominantDef = POLLUTANT_DEFINITIONS.find((p) => p.key === obs.naqi.dominantPollutant);

          return (
            <button
              key={obs.city.id}
              type="button"
              onClick={() => onSelectCity(obs.city.id)}
              aria-pressed={isSelected}
              className={`group text-left w-full p-5 rounded-xl border transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                isSelected
                  ? 'bg-white dark:bg-[#1E293B] border-sky-500 dark:border-sky-400 ring-1 ring-sky-500 dark:ring-sky-400'
                  : 'bg-white dark:bg-[#1E293B] border-slate-200 dark:border-slate-700/50 hover:border-sky-400/60 dark:hover:border-sky-400/50'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {obs.city.regionLabel}
                  </div>
                  <h3 className="mt-0.5 text-xl font-bold tracking-tight text-sky-700 dark:text-sky-400">
                    {obs.city.name}
                  </h3>
                </div>
                <span
                  className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                    isSelected ? 'text-sky-600 dark:text-sky-400' : 'text-slate-400 dark:text-slate-500'
                  }`}
                >
                  {isSelected ? 'Active' : 'Inspect'}
                </span>
              </div>

              <div className="mt-4 flex items-baseline justify-between gap-3">
                <div className="flex items-baseline gap-2">
                  <span className="font-mono text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                    {aqiValue}
                  </span>
                  <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                    {standard === 'naqi' ? 'NAQI' : 'US AQI'}
                  </span>
                </div>
                <span className={`text-xs font-semibold whitespace-nowrap ${category.textClass}`}>
                  <span aria-hidden="true" className="mr-1">
                    {category.glyph}
                  </span>
                  {category.label}
                </span>
              </div>

              {/* Calibrated AQI Scale Bar (0 - 500) */}
              <div
                className="mt-3 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden"
                aria-hidden="true"
              >
                <div
                  className={`h-full rounded-full transition-transform duration-200 ${category.barClass}`}
                  style={{ width: `${Math.min(100, Math.max(4, (aqiValue / 400) * 100))}%` }}
                />
              </div>

              <dl className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">PM₂.₅</dt>
                  <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                    {obs.pollutants.pm2_5} <span className="text-[10px] text-slate-400">µg/m³</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Primary</dt>
                  <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                    {dominantDef?.symbol ?? 'PM₂.₅'}
                  </dd>
                </div>
                <div>
                  <dt className="text-slate-500 dark:text-slate-400">Wind</dt>
                  <dd className="mt-0.5 font-mono font-medium text-slate-900 dark:text-slate-100">
                    {obs.meteorology.windSpeedKmh} <span className="text-[10px] text-slate-400">km/h</span>
                  </dd>
                </div>
              </dl>
            </button>
          );
        })}
      </div>
    </section>
  );
}
