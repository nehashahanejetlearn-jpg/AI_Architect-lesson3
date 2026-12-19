import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { CityObservation } from '../types/airQuality';
import {
  computeDispersionDiagnostics,
  formatWindCardinal,
  getAqiCategory,
  simulateDispersionBoxModel,
} from '../utils/aqiEngine';

interface AtmosphericFactorsSectionProps {
  observation: CityObservation;
}

export function AtmosphericFactorsSection({ observation }: AtmosphericFactorsSectionProps) {
  const { meteorology, city } = observation;
  const diagnostics = computeDispersionDiagnostics(observation);

  const [simWind, setSimWind] = useState<number>(meteorology.windSpeedKmh);
  const [simBlh, setSimBlh] = useState<number>(meteorology.boundaryLayerHeightM);
  const [simHumidity, setSimHumidity] = useState<number>(meteorology.humidityPct);
  const [emissionFactor, setEmissionFactor] = useState<number>(1);

  // Sync simulator baseline when user switches city or refreshes telemetry
  useEffect(() => {
    setSimWind(meteorology.windSpeedKmh);
    setSimBlh(meteorology.boundaryLayerHeightM);
    setSimHumidity(meteorology.humidityPct);
    setEmissionFactor(1);
  }, [observation.city.id, meteorology.windSpeedKmh, meteorology.boundaryLayerHeightM, meteorology.humidityPct]);

  const simResult = simulateDispersionBoxModel(observation, simWind, simBlh, simHumidity, emissionFactor);
  const simCategory = getAqiCategory(simResult.simulatedNaqi, 'naqi');

  const handleReset = () => {
    setSimWind(meteorology.windSpeedKmh);
    setSimBlh(meteorology.boundaryLayerHeightM);
    setSimHumidity(meteorology.humidityPct);
    setEmissionFactor(1);
  };

  const isModified =
    Math.abs(simWind - meteorology.windSpeedKmh) > 0.1 ||
    Math.abs(simBlh - meteorology.boundaryLayerHeightM) > 5 ||
    Math.abs(simHumidity - meteorology.humidityPct) > 0.5 ||
    Math.abs(emissionFactor - 1) > 0.01;

  const cardinal = formatWindCardinal(meteorology.windDirectionDeg);

  return (
    <section id="meteorology" aria-labelledby="meteorology-heading" className="mt-10 scroll-mt-24">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <h2 id="meteorology-heading" className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          Atmospheric Parameters Affecting Air — {city.name}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Meteorological boundary conditions governing dilution, haze growth, and wet washout
        </p>
      </div>

      {/* Diagnostic Mechanics Summary */}
      <div className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-5 mb-4">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-8">
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>{city.climateZone}</span>
              <span aria-hidden="true">·</span>
              <span>Elevation {city.elevationMeters} m</span>
              <span aria-hidden="true">·</span>
              <span>Ventilation {diagnostics.ventilationCoefficient.toLocaleString()} m²/s</span>
            </div>
            <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
              Dispersion Regime: {diagnostics.ventilationRating}
            </h3>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {diagnostics.summary}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              <strong className="font-medium text-slate-700 dark:text-slate-300">Regional emission profile:</strong>{' '}
              {city.typicalDrivers}
            </p>
          </div>

          <div className="lg:col-span-4 grid grid-cols-3 gap-3 border-t lg:border-t-0 lg:border-l border-slate-100 dark:border-slate-800 pt-4 lg:pt-0 lg:pl-6">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Ventilation</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                {diagnostics.ventilationRating}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Haze Risk</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                {diagnostics.hazeRisk}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Ozone Potential</div>
              <div className="mt-1 font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                {diagnostics.photochemicalRisk}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 2-Column Split: Live Meteorological Grid + Interactive Sensitivity Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Left: 6 Live Meteorological Parameters */}
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Wind Vector & Compass */}
          <article className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">Wind Speed &amp; Vector</div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  {meteorology.windSpeedKmh}
                </span>
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">km/h {cardinal}</span>
              </div>
              <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                Gusts <span className="font-mono">{meteorology.windGustsKmh}</span> km/h · Horizontal advection clears localized plumes
              </p>
            </div>

            <svg
              viewBox="0 0 80 80"
              className="w-16 h-16 shrink-0"
              role="img"
              aria-label={`Wind direction ${meteorology.windDirectionDeg} degrees (${cardinal})`}
            >
              <circle
                cx="40"
                cy="40"
                r="34"
                fill="none"
                className="stroke-slate-200 dark:stroke-slate-700"
                strokeWidth="1.5"
              />
              <text x="40" y="13" textAnchor="middle" className="fill-slate-400 font-mono text-[8px]">N</text>
              <text x="40" y="73" textAnchor="middle" className="fill-slate-400 font-mono text-[8px]">S</text>
              <text x="10" y="43" textAnchor="middle" className="fill-slate-400 font-mono text-[8px]">W</text>
              <text x="70" y="43" textAnchor="middle" className="fill-slate-400 font-mono text-[8px]">E</text>
              <g transform={`rotate(${meteorology.windDirectionDeg} 40 40)`}>
                <line
                  x1="40"
                  y1="58"
                  x2="40"
                  y2="18"
                  className="stroke-blue-600 dark:stroke-sky-400"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <polygon
                  points="40,14 35,24 45,24"
                  className="fill-blue-600 dark:fill-sky-400"
                />
              </g>
            </svg>
          </article>

          {/* Boundary Layer Mixing Height */}
          <article className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Planetary Boundary Layer (BLH)</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
                {meteorology.boundaryLayerHeightM}
              </span>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">meters</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              {meteorology.boundaryLayerHeightM < 450
                ? 'Shallow mixing lid traps emissions near breathing height.'
                : 'Elevated mixing volume allows vertical dilution of aerosols.'}
            </p>
          </article>

          {/* Relative Humidity */}
          <article className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Relative Humidity</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
                {meteorology.humidityPct}
              </span>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">% RH</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Moisture binds soluble nitrates and sulfates, increasing particulate mass and haze scatter.
            </p>
          </article>

          {/* Temperature */}
          <article className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Ambient Temperature</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
                {meteorology.temperatureC}
              </span>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">°C</span>
              <span className="ml-auto font-mono text-xs text-slate-500 dark:text-slate-400">
                Feels {meteorology.apparentTempC}°C
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Surface heating generates thermal convection; cool nights trigger inversion lids.
            </p>
          </article>

          {/* Barometric Pressure */}
          <article className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Surface Barometric Pressure</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
                {meteorology.pressureHpa}
              </span>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">hPa</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              High-pressure ridges suppress upward airflow; troughs foster unstable mixing.
            </p>
          </article>

          {/* Precipitation & Cloud Cover */}
          <article className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-4">
            <div className="text-xs text-slate-500 dark:text-slate-400">Precipitation &amp; Cloud Cover</div>
            <div className="mt-1 flex items-baseline gap-1.5">
              <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
                {meteorology.precipitationMm}
              </span>
              <span className="font-mono text-xs text-slate-500 dark:text-slate-400">mm</span>
              <span className="ml-auto font-mono text-xs text-slate-500 dark:text-slate-400">
                Cloud {meteorology.cloudCoverPct}%
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
              Rain scrubs suspended PM₁₀/PM₂.₅; cloud cover moderates UV-driven ozone formation.
            </p>
          </article>
        </div>

        {/* Right: Interactive Atmospheric Sensitivity Simulator */}
        <article className="lg:col-span-5 bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Dispersion Sensitivity Model
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Adjust weather &amp; emission drivers relative to {city.name}&apos;s live baseline
                </p>
              </div>
              <button
                type="button"
                onClick={handleReset}
                disabled={!isModified}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset
              </button>
            </div>

            {/* Projected Outcome Strip */}
            <div className={`mt-4 p-3.5 rounded-md border ${simCategory.surfaceClass} ${simCategory.borderClass}`}>
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">Projected PM₂.₅ &amp; NAQI</div>
                  <div className="mt-1 flex items-baseline gap-2.5">
                    <span className="font-mono text-2xl font-semibold text-slate-900 dark:text-slate-100">
                      {simResult.simulatedPm25}
                    </span>
                    <span className="font-mono text-xs text-slate-500 dark:text-slate-400">µg/m³</span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">|</span>
                    <span className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-100">
                      NAQI {simResult.simulatedNaqi}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <span className={`text-xs font-semibold ${simCategory.textClass}`}>
                    <span aria-hidden="true" className="mr-1">
                      {simCategory.glyph}
                    </span>
                    {simCategory.label}
                  </span>
                  <div className="mt-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                    {simResult.deltaPct > 0 ? `+${simResult.deltaPct}%` : `${simResult.deltaPct}%`} vs live
                  </div>
                </div>
              </div>
            </div>

            {/* Sliders */}
            <div className="mt-5 space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="sim-wind" className="font-medium text-slate-700 dark:text-slate-300">
                    Surface Wind Speed
                  </label>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{simWind.toFixed(1)} km/h</span>
                </div>
                <input
                  id="sim-wind"
                  type="range"
                  min={2}
                  max={40}
                  step={0.5}
                  value={simWind}
                  onChange={(e) => setSimWind(Number(e.target.value))}
                  className="telemetry-slider w-full bg-slate-200 dark:bg-slate-800"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="sim-blh" className="font-medium text-slate-700 dark:text-slate-300">
                    Boundary Layer Mixing Depth
                  </label>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{Math.round(simBlh)} m</span>
                </div>
                <input
                  id="sim-blh"
                  type="range"
                  min={150}
                  max={2400}
                  step={50}
                  value={simBlh}
                  onChange={(e) => setSimBlh(Number(e.target.value))}
                  className="telemetry-slider w-full bg-slate-200 dark:bg-slate-800"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="sim-rh" className="font-medium text-slate-700 dark:text-slate-300">
                    Relative Humidity (Hygroscopic Factor)
                  </label>
                  <span className="font-mono text-slate-900 dark:text-slate-100">{Math.round(simHumidity)}%</span>
                </div>
                <input
                  id="sim-rh"
                  type="range"
                  min={20}
                  max={98}
                  step={1}
                  value={simHumidity}
                  onChange={(e) => setSimHumidity(Number(e.target.value))}
                  className="telemetry-slider w-full bg-slate-200 dark:bg-slate-800"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <label htmlFor="sim-emissions" className="font-medium text-slate-700 dark:text-slate-300">
                    Urban Emission Load Multiplier
                  </label>
                  <span className="font-mono text-slate-900 dark:text-slate-100">
                    {Math.round(emissionFactor * 100)}%
                  </span>
                </div>
                <input
                  id="sim-emissions"
                  type="range"
                  min={0.4}
                  max={1.8}
                  step={0.05}
                  value={emissionFactor}
                  onChange={(e) => setEmissionFactor(Number(e.target.value))}
                  className="telemetry-slider w-full bg-slate-200 dark:bg-slate-800"
                />
              </div>
            </div>
          </div>

          <p className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            Box-model estimate: surface concentration scales inversely with wind advection and vertical mixing depth (<span className="font-mono">C ∝ Q / (u · H)</span>).
          </p>
        </article>
      </div>
    </section>
  );
}
