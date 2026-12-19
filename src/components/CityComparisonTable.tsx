import { useMemo, useState } from 'react';
import { ArrowDownUp } from 'lucide-react';
import type { AqiStandard, CityId, CityObservation } from '../types/airQuality';
import { getActiveAqiValue, getAqiCategory } from '../utils/aqiEngine';

interface CityComparisonTableProps {
  observations: CityObservation[];
  selectedCityId: CityId;
  standard: AqiStandard;
  onSelectCity: (cityId: CityId) => void;
}

type SortKey =
  | 'name'
  | 'aqi'
  | 'pm2_5'
  | 'pm10'
  | 'no2'
  | 'so2'
  | 'o3'
  | 'wind'
  | 'humidity'
  | 'blh';

export function CityComparisonTable({
  observations,
  selectedCityId,
  standard,
  onSelectCity,
}: CityComparisonTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('aqi');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const sortedObservations = useMemo(() => {
    const copy = [...observations];
    copy.sort((a, b) => {
      let valA: number | string = 0;
      let valB: number | string = 0;

      switch (sortKey) {
        case 'name':
          valA = a.city.name;
          valB = b.city.name;
          break;
        case 'aqi':
          valA = getActiveAqiValue(a, standard);
          valB = getActiveAqiValue(b, standard);
          break;
        case 'pm2_5':
          valA = a.pollutants.pm2_5;
          valB = b.pollutants.pm2_5;
          break;
        case 'pm10':
          valA = a.pollutants.pm10;
          valB = b.pollutants.pm10;
          break;
        case 'no2':
          valA = a.pollutants.no2;
          valB = b.pollutants.no2;
          break;
        case 'so2':
          valA = a.pollutants.so2;
          valB = b.pollutants.so2;
          break;
        case 'o3':
          valA = a.pollutants.o3;
          valB = b.pollutants.o3;
          break;
        case 'wind':
          valA = a.meteorology.windSpeedKmh;
          valB = b.meteorology.windSpeedKmh;
          break;
        case 'humidity':
          valA = a.meteorology.humidityPct;
          valB = b.meteorology.humidityPct;
          break;
        case 'blh':
          valA = a.meteorology.boundaryLayerHeightM;
          valB = b.meteorology.boundaryLayerHeightM;
          break;
      }

      if (typeof valA === 'string' && typeof valB === 'string') {
        return sortDir === 'asc' ? valA.localeCompare(valB) : valB.localeCompare(valA);
      }
      const numA = Number(valA);
      const numB = Number(valB);
      return sortDir === 'asc' ? numA - numB : numB - numA;
    });
    return copy;
  }, [observations, sortKey, sortDir, standard]);

  const columns: { key: SortKey; label: string; align: 'left' | 'right' }[] = [
    { key: 'name', label: 'City / Station', align: 'left' },
    { key: 'aqi', label: standard === 'naqi' ? 'NAQI' : 'US AQI', align: 'right' },
    { key: 'pm2_5', label: 'PM₂.₅ (µg/m³)', align: 'right' },
    { key: 'pm10', label: 'PM₁₀ (µg/m³)', align: 'right' },
    { key: 'no2', label: 'NO₂ (µg/m³)', align: 'right' },
    { key: 'so2', label: 'SO₂ (µg/m³)', align: 'right' },
    { key: 'o3', label: 'O₃ (µg/m³)', align: 'right' },
    { key: 'wind', label: 'Wind (km/h)', align: 'right' },
    { key: 'humidity', label: 'RH (%)', align: 'right' },
    { key: 'blh', label: 'BLH (m)', align: 'right' },
  ];

  return (
    <section id="compare" aria-labelledby="compare-heading" className="mt-10 scroll-mt-24">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
        <h2 id="compare-heading" className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-100">
          4-City Comparative Telemetry Matrix
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Click any column header to sort or select a row to inspect that city
        </p>
      </div>

      <div className="bg-white dark:bg-[#1E293B] border border-slate-200 dark:border-slate-700/50 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800">
              <tr>
                {columns.map((col) => {
                  const isSorted = sortKey === col.key;
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      aria-sort={isSorted ? (sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}
                      className={`px-4 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300 whitespace-nowrap ${
                        col.align === 'right' ? 'text-right' : 'text-left'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => handleSort(col.key)}
                        className={`inline-flex items-center gap-1 hover:text-slate-900 dark:hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-blue-600 rounded ${
                          col.align === 'right' ? 'flex-row-reverse' : ''
                        }`}
                      >
                        <span>{col.label}</span>
                        <ArrowDownUp
                          className={`w-3 h-3 ${
                            isSorted ? 'text-blue-600 dark:text-sky-400' : 'text-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
              {sortedObservations.map((obs) => {
                const isSelected = obs.city.id === selectedCityId;
                const aqiVal = getActiveAqiValue(obs, standard);
                const cat = getAqiCategory(aqiVal, standard);

                return (
                  <tr
                    key={obs.city.id}
                    onClick={() => onSelectCity(obs.city.id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-blue-50/60 dark:bg-sky-950/25'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                    }`}
                  >
                    <th scope="row" className="px-4 py-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectCity(obs.city.id);
                        }}
                        className="text-left focus-visible:outline-2 focus-visible:outline-blue-600 rounded"
                      >
                        <span className="font-semibold">{obs.city.name}</span>
                        <span className="block text-xs font-normal text-slate-500 dark:text-slate-400">
                          {obs.city.regionLabel}
                        </span>
                      </button>
                    </th>
                    <td className="px-4 py-3 text-right font-mono whitespace-nowrap">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">{aqiVal}</span>
                      <span className={`ml-2 text-xs font-sans font-medium ${cat.textClass}`}>
                        {cat.glyph} {cat.label}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {obs.pollutants.pm2_5}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {obs.pollutants.pm10}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {obs.pollutants.no2}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {obs.pollutants.so2}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {obs.pollutants.o3}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {obs.meteorology.windSpeedKmh}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {obs.meteorology.humidityPct}
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {obs.meteorology.boundaryLayerHeightM}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
