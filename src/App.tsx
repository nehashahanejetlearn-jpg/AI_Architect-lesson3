import { useCallback, useEffect, useState } from 'react';
import { Download, Moon, RefreshCw, Sun } from 'lucide-react';
import { AtmosphericFactorsSection } from './components/AtmosphericFactorsSection';
import { CityComparisonTable } from './components/CityComparisonTable';
import { CitySelectorGrid } from './components/CitySelectorGrid';
import { DiurnalTrendChart } from './components/DiurnalTrendChart';
import { NewsBotSection } from './components/NewsBotSection';
import { PollutantBreakdownGrid } from './components/PollutantBreakdownGrid';
import { PollutantRadarChart } from './components/PollutantRadarChart';
import { exportObservationsToCsv, fetchAllCitiesObservations } from './services/airQualityService';
import type { AqiStandard, CityId, CityObservation } from './types/airQuality';
import { CITIES, getActiveAqiValue, getAqiCategory } from './utils/aqiEngine';

export default function App() {
  const [observations, setObservations] = useState<Record<CityId, CityObservation> | null>(null);
  const [selectedCityId, setSelectedCityId] = useState<CityId>('delhi');
  const [standard, setStandard] = useState<AqiStandard>('naqi');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isCachedFallback, setIsCachedFallback] = useState<boolean>(false);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vayuscope_theme') !== 'light';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('vayuscope_theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [isDark]);

  const loadTelemetry = useCallback(async (signal?: AbortSignal, silent = false) => {
    if (silent) {
      setIsRefreshing(true);
    } else {
      setIsLoading(true);
    }
    setErrorMessage(null);

    try {
      const result = await fetchAllCitiesObservations(signal);
      if (!signal?.aborted) {
        setObservations(result.data);
        setIsCachedFallback(result.isCachedFallback);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setErrorMessage(err instanceof Error ? err.message : 'Failed to load atmospheric telemetry.');
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadTelemetry(controller.signal, false);
    return () => controller.abort();
  }, [loadTelemetry]);

  const orderedObservations: CityObservation[] = observations
    ? CITIES.map((c) => observations[c.id]).filter(Boolean)
    : [];

  const activeObservation = observations ? observations[selectedCityId] : null;
  const activeAqi = activeObservation ? getActiveAqiValue(activeObservation, standard) : 0;
  const activeCategory = activeObservation ? getAqiCategory(activeAqi, standard) : null;

  const handleExportCsv = () => {
    if (orderedObservations.length > 0) {
      exportObservationsToCsv(orderedObservations);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900 dark:bg-[#0F172A] dark:text-slate-100">
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800/80">
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#news"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-sky-400 rounded"
          >
            VayuScope India
          </a>

          <nav aria-label="Primary sections" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#news"
              className="hover:text-sky-600 dark:hover:text-sky-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              News
            </a>
            <a
              href="#overview"
              className="hover:text-sky-600 dark:hover:text-sky-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Overview
            </a>
            <a
              href="#pollutants"
              className="hover:text-sky-600 dark:hover:text-sky-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Pollutants
            </a>
            <a
              href="#meteorology"
              className="hover:text-sky-600 dark:hover:text-sky-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Atmosphere
            </a>
            <a
              href="#compare"
              className="hover:text-sky-600 dark:hover:text-sky-400 hover:underline underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
            >
              Comparison
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={orderedObservations.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 text-white hover:bg-slate-800 dark:bg-sky-400 dark:text-slate-950 dark:hover:bg-sky-300 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="main-content" className="flex-1 max-w-[1140px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        {/* Featured 3-Column Dark Navy News Bot Card Grid (matches reference design) */}
        <NewsBotSection />

        {/* Air Quality Observatory Header & Workspace Toolbar */}
        <div className="mt-14 pt-10 pb-6 mb-8 border-t border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Delhi</span>
              <span aria-hidden="true">·</span>
              <span>Mumbai</span>
              <span aria-hidden="true">·</span>
              <span>Chennai</span>
              <span aria-hidden="true">·</span>
              <span>Kerala</span>
              {activeObservation && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">
                    {isCachedFallback ? 'Cached snapshot' : 'Live telemetry'} ({activeObservation.observedAtIso.replace('T', ' ')} IST)
                  </span>
                </>
              )}
            </div>
            <h2 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white [text-wrap:balance]">
              Air Quality &amp; Atmospheric Observatory
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Monitor real-time particulate concentrations, trace gases, and the meteorological forces—wind advection,
              boundary-layer depth, and humidity—shaping air quality across India&apos;s four benchmark regions.
            </p>
          </div>

          {/* Workspace Toolbar Controls */}
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div
              role="group"
              aria-label="Select AQI calculation standard"
              className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/60"
            >
              <button
                type="button"
                onClick={() => setStandard('naqi')}
                aria-pressed={standard === 'naqi'}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  standard === 'naqi'
                    ? 'bg-white dark:bg-[#0F172A] text-slate-900 dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                India NAQI
              </button>
              <button
                type="button"
                onClick={() => setStandard('us_aqi')}
                aria-pressed={standard === 'us_aqi'}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  standard === 'us_aqi'
                    ? 'bg-white dark:bg-[#0F172A] text-slate-900 dark:text-sky-400 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                US EPA AQI
              </button>
            </div>

            <button
              type="button"
              onClick={() => void loadTelemetry(undefined, true)}
              disabled={isLoading || isRefreshing}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
              {isRefreshing ? 'Syncing' : 'Refresh'}
            </button>

            <button
              type="button"
              onClick={() => setIsDark((prev) => !prev)}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700/60 bg-white dark:bg-[#1E293B] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-sky-400"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" aria-hidden="true" /> : <Moon className="w-3.5 h-3.5" aria-hidden="true" />}
              {isDark ? 'Light' : 'Dark'}
            </button>
          </div>
        </div>

        {/* Cached Fallback Notice */}
        {isCachedFallback && !errorMessage && (
          <div
            role="status"
            className="mb-6 px-4 py-3 rounded-md border border-amber-200 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300 flex items-center justify-between gap-4"
          >
            <span>Live atmospheric feed temporarily unreachable. Displaying last verified cached observations.</span>
            <button
              type="button"
              onClick={() => void loadTelemetry(undefined, true)}
              className="font-semibold underline underline-offset-2 whitespace-nowrap shrink-0"
            >
              Retry Live Sync
            </button>
          </div>
        )}

        {/* Loading State Skeleton */}
        {isLoading && (
          <div aria-busy="true" aria-label="Loading atmospheric telemetry" className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[0, 1, 2, 3].map((slot) => (
                <div
                  key={slot}
                  className="h-44 rounded-xl border border-slate-200 dark:border-slate-700/50 bg-white dark:bg-[#1E293B] p-5 animate-pulse"
                >
                  <div className="h-3 w-24 bg-slate-200 dark:bg-slate-700 rounded" />
                  <div className="mt-3 h-6 w-28 bg-slate-200 dark:bg-slate-700 rounded" />
                  <div className="mt-6 h-8 w-20 bg-slate-200 dark:bg-slate-700 rounded" />
                </div>
              ))}
            </div>
            <div className="h-72 rounded-xl border border-slate-200 dark:border-slate-700/50 bg-white dark:bg-[#1E293B] animate-pulse" />
          </div>
        )}

        {/* Error State */}
        {!isLoading && errorMessage && !activeObservation && (
          <div
            role="alert"
            className="p-6 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-950/30 text-center"
          >
            <h2 className="text-base font-semibold text-rose-800 dark:text-rose-300">
              Unable to retrieve live air quality telemetry
            </h2>
            <p className="mt-1 text-sm text-rose-700 dark:text-rose-400">{errorMessage}</p>
            <button
              type="button"
              onClick={() => void loadTelemetry(undefined, false)}
              className="mt-4 px-4 py-2 text-xs font-semibold rounded-md bg-rose-700 text-white hover:bg-rose-800 transition-colors"
            >
              Retry Connection
            </button>
          </div>
        )}

        {/* Populated Observatory Workspace */}
        {!isLoading && activeObservation && activeCategory && (
          <>
            <CitySelectorGrid
              observations={orderedObservations}
              selectedCityId={selectedCityId}
              standard={standard}
              onSelectCity={setSelectedCityId}
            />

            {/* Selected City Focal Diagnostic Stage */}
            <section id="pollutants" aria-labelledby="active-city-heading" className="mt-10 scroll-mt-24">
              <div className="flex flex-wrap items-baseline justify-between gap-3 mb-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span>{activeObservation.city.stationName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">
                      {activeObservation.city.latitude.toFixed(4)}° N, {activeObservation.city.longitude.toFixed(4)}° E
                    </span>
                  </div>
                  <h2
                    id="active-city-heading"
                    className="mt-1 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100"
                  >
                    {activeObservation.city.name} Atmospheric Diagnostics
                  </h2>
                </div>

                <div className="flex items-baseline gap-3 text-sm">
                  <span className="text-slate-500 dark:text-slate-400">
                    {standard === 'naqi' ? 'CPCB NAQI' : 'US EPA AQI'}:
                  </span>
                  <span className="font-mono text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {activeAqi}
                  </span>
                  <span className={`font-semibold ${activeCategory.textClass}`}>
                    <span aria-hidden="true" className="mr-1">
                      {activeCategory.glyph}
                    </span>
                    {activeCategory.label}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                <div className="lg:col-span-7 flex">
                  <div className="w-full flex flex-col">
                    <DiurnalTrendChart observation={activeObservation} />
                  </div>
                </div>
                <div className="lg:col-span-5 flex">
                  <div className="w-full flex flex-col">
                    <PollutantRadarChart observation={activeObservation} standard={standard} />
                  </div>
                </div>
              </div>

              <PollutantBreakdownGrid observation={activeObservation} />
            </section>

            <AtmosphericFactorsSection observation={activeObservation} />

            <CityComparisonTable
              observations={orderedObservations}
              selectedCityId={selectedCityId}
              standard={standard}
              onSelectCity={setSelectedCityId}
            />
          </>
        )}

      </main>

      <footer className="mt-12 border-t border-slate-200 dark:border-slate-800/80 bg-white dark:bg-[#0F172A]">
        <div className="max-w-[1140px] mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <p>VayuScope India · Air Quality &amp; Atmospheric Observatory</p>
          <a
            href="#news"
            className="font-medium text-slate-700 dark:text-slate-300 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
          >
            Back to top
          </a>
        </div>
      </footer>
    </div>
  );
}
