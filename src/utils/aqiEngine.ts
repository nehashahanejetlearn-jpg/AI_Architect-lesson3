import type {
  AqiCategoryInfo,
  AqiStandard,
  CityMetadata,
  CityObservation,
  DispersionDiagnostics,
  NaqiResult,
  PollutantConcentrations,
  PollutantDefinition,
  PollutantKey,
} from '../types/airQuality';

export const CITIES: CityMetadata[] = [
  {
    id: 'delhi',
    name: 'Delhi',
    regionLabel: 'National Capital Region',
    stationName: 'Central Delhi · ITO Grid',
    climateZone: 'Semi-Arid Continental Basin',
    latitude: 28.6139,
    longitude: 77.209,
    elevationMeters: 216,
    typicalDrivers: 'Boundary-layer inversion, vehicular NO₂, regional crop/dust transport',
  },
  {
    id: 'mumbai',
    name: 'Mumbai',
    regionLabel: 'Maharashtra · Konkan Coast',
    stationName: 'Bandra–Worli Coastal Corridor',
    climateZone: 'Tropical Wet & Dry Coastal',
    latitude: 19.076,
    longitude: 72.8777,
    elevationMeters: 14,
    typicalDrivers: 'Sea-land breeze recirculation, urban construction dust, marine humidity',
  },
  {
    id: 'chennai',
    name: 'Chennai',
    regionLabel: 'Tamil Nadu · Coromandel Coast',
    stationName: 'Adyar–Marina Bay Basin',
    climateZone: 'Tropical Wet & Dry Maritime',
    latitude: 13.0827,
    longitude: 80.2707,
    elevationMeters: 6,
    typicalDrivers: 'Bay of Bengal Easterlies, port & thermal corridor emissions, coastal humidity',
  },
  {
    id: 'kerala',
    name: 'Kerala',
    regionLabel: 'Kochi · Malabar Coast',
    stationName: 'Ernakulam–Kochi Coastal Station',
    climateZone: 'Tropical Monsoon Maritime',
    latitude: 9.9312,
    longitude: 76.2673,
    elevationMeters: 4,
    typicalDrivers: 'Arabian Sea ventilation, Western Ghats orographic rain washout, port traffic',
  },
];

export const POLLUTANT_DEFINITIONS: PollutantDefinition[] = [
  {
    key: 'pm2_5',
    symbol: 'PM₂.₅',
    name: 'Fine Particulate Matter',
    unit: 'µg/m³',
    whoGuideline: 15,
    cpcbLimit: 60,
    sources: 'Combustion engines, biomass burning, industrial aerosols, secondary sulfates',
    healthImpact: 'Penetrates deep alveolar tissue and enters systemic circulation.',
  },
  {
    key: 'pm10',
    symbol: 'PM₁₀',
    name: 'Coarse Inhalable Particles',
    unit: 'µg/m³',
    whoGuideline: 45,
    cpcbLimit: 100,
    sources: 'Road resuspension, construction dust, sea salt spray, mineral dust',
    healthImpact: 'Irritates upper airways, bronchi, and aggravates asthma.',
  },
  {
    key: 'no2',
    symbol: 'NO₂',
    name: 'Nitrogen Dioxide',
    unit: 'µg/m³',
    whoGuideline: 25,
    cpcbLimit: 80,
    sources: 'Diesel and petrol vehicle exhaust, thermal power plants, urban traffic corridors',
    healthImpact: 'Inflames airway lining and catalyzes tropospheric ozone formation.',
  },
  {
    key: 'so2',
    symbol: 'SO₂',
    name: 'Sulfur Dioxide',
    unit: 'µg/m³',
    whoGuideline: 40,
    cpcbLimit: 80,
    sources: 'High-sulfur maritime bunker fuel, coal power generation, refineries',
    healthImpact: 'Causes rapid bronchoconstriction and forms fine sulfate aerosols.',
  },
  {
    key: 'o3',
    symbol: 'O₃',
    name: 'Ground-Level Ozone',
    unit: 'µg/m³',
    whoGuideline: 100,
    cpcbLimit: 100,
    sources: 'Photochemical reaction of NOₓ and VOCs under strong sunlight',
    healthImpact: 'Reduces lung elasticity and triggers respiratory oxidative stress.',
  },
  {
    key: 'co',
    symbol: 'CO',
    name: 'Carbon Monoxide',
    unit: 'mg/m³',
    whoGuideline: 4,
    cpcbLimit: 2,
    sources: 'Incomplete fuel combustion in congested traffic and backup generators',
    healthImpact: 'Binds hemoglobin as carboxyhemoglobin, reducing oxygen delivery.',
  },
];

interface Breakpoint {
  cLow: number;
  cHigh: number;
  iLow: number;
  iHigh: number;
}

// Official India CPCB National Air Quality Index (NAQI) Breakpoints
const NAQI_BREAKPOINTS: Record<PollutantKey, Breakpoint[]> = {
  pm2_5: [
    { cLow: 0, cHigh: 30, iLow: 0, iHigh: 50 },
    { cLow: 30.01, cHigh: 60, iLow: 51, iHigh: 100 },
    { cLow: 60.01, cHigh: 90, iLow: 101, iHigh: 200 },
    { cLow: 90.01, cHigh: 120, iLow: 201, iHigh: 300 },
    { cLow: 120.01, cHigh: 250, iLow: 301, iHigh: 400 },
    { cLow: 250.01, cHigh: 500, iLow: 401, iHigh: 500 },
  ],
  pm10: [
    { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
    { cLow: 50.01, cHigh: 100, iLow: 51, iHigh: 100 },
    { cLow: 100.01, cHigh: 250, iLow: 101, iHigh: 200 },
    { cLow: 250.01, cHigh: 350, iLow: 201, iHigh: 300 },
    { cLow: 350.01, cHigh: 430, iLow: 301, iHigh: 400 },
    { cLow: 430.01, cHigh: 600, iLow: 401, iHigh: 500 },
  ],
  no2: [
    { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
    { cLow: 40.01, cHigh: 80, iLow: 51, iHigh: 100 },
    { cLow: 80.01, cHigh: 180, iLow: 101, iHigh: 200 },
    { cLow: 180.01, cHigh: 280, iLow: 201, iHigh: 300 },
    { cLow: 280.01, cHigh: 400, iLow: 301, iHigh: 400 },
    { cLow: 400.01, cHigh: 600, iLow: 401, iHigh: 500 },
  ],
  so2: [
    { cLow: 0, cHigh: 40, iLow: 0, iHigh: 50 },
    { cLow: 40.01, cHigh: 80, iLow: 51, iHigh: 100 },
    { cLow: 80.01, cHigh: 380, iLow: 101, iHigh: 200 },
    { cLow: 380.01, cHigh: 800, iLow: 201, iHigh: 300 },
    { cLow: 800.01, cHigh: 1600, iLow: 301, iHigh: 400 },
    { cLow: 1600.01, cHigh: 2100, iLow: 401, iHigh: 500 },
  ],
  o3: [
    { cLow: 0, cHigh: 50, iLow: 0, iHigh: 50 },
    { cLow: 50.01, cHigh: 100, iLow: 51, iHigh: 100 },
    { cLow: 100.01, cHigh: 168, iLow: 101, iHigh: 200 },
    { cLow: 168.01, cHigh: 208, iLow: 201, iHigh: 300 },
    { cLow: 208.01, cHigh: 748, iLow: 301, iHigh: 400 },
    { cLow: 748.01, cHigh: 1000, iLow: 401, iHigh: 500 },
  ],
  co: [
    { cLow: 0, cHigh: 1.0, iLow: 0, iHigh: 50 },
    { cLow: 1.01, cHigh: 2.0, iLow: 51, iHigh: 100 },
    { cLow: 2.01, cHigh: 10.0, iLow: 101, iHigh: 200 },
    { cLow: 10.01, cHigh: 17.0, iLow: 201, iHigh: 300 },
    { cLow: 17.01, cHigh: 34.0, iLow: 301, iHigh: 400 },
    { cLow: 34.01, cHigh: 50.0, iLow: 401, iHigh: 500 },
  ],
};

function computeSubIndex(concentration: number, table: Breakpoint[]): number {
  const safeVal = Math.max(0, Number.isFinite(concentration) ? concentration : 0);
  for (const bp of table) {
    if (safeVal <= bp.cHigh) {
      const ratio = (safeVal - bp.cLow) / Math.max(0.0001, bp.cHigh - bp.cLow);
      return Math.round(bp.iLow + Math.max(0, ratio) * (bp.iHigh - bp.iLow));
    }
  }
  return 500;
}

export function calculateIndiaNaqi(pollutants: PollutantConcentrations): NaqiResult {
  const keys: PollutantKey[] = ['pm2_5', 'pm10', 'no2', 'so2', 'o3', 'co'];
  const subIndices = {} as Record<PollutantKey, number>;

  let overallNaqi = 0;
  let dominantPollutant: PollutantKey = 'pm2_5';

  for (const key of keys) {
    const sub = computeSubIndex(pollutants[key], NAQI_BREAKPOINTS[key]);
    subIndices[key] = sub;
    if (sub >= overallNaqi) {
      overallNaqi = sub;
      dominantPollutant = key;
    }
  }

  return {
    overallNaqi,
    dominantPollutant,
    subIndices,
  };
}

export function getActiveAqiValue(obs: CityObservation, standard: AqiStandard): number {
  return standard === 'naqi' ? obs.naqi.overallNaqi : obs.usAqi;
}

export function getAqiCategory(value: number, standard: AqiStandard): AqiCategoryInfo {
  if (standard === 'naqi') {
    if (value <= 50) {
      return {
        label: 'Good',
        glyph: '●',
        textClass: 'text-emerald-700 dark:text-emerald-400',
        surfaceClass: 'bg-emerald-50/70 dark:bg-emerald-950/30',
        borderClass: 'border-emerald-200 dark:border-emerald-800/60',
        barClass: 'bg-emerald-600 dark:bg-emerald-400',
        strokeHex: '#059669',
        healthAdvisory: 'Minimal impact. Outdoor activities and ventilation are safe across all groups.',
        sensitiveGroups: 'No special precautions required.',
      };
    }
    if (value <= 100) {
      return {
        label: 'Satisfactory',
        glyph: '◐',
        textClass: 'text-teal-700 dark:text-teal-400',
        surfaceClass: 'bg-teal-50/70 dark:bg-teal-950/30',
        borderClass: 'border-teal-200 dark:border-teal-800/60',
        barClass: 'bg-teal-600 dark:bg-teal-400',
        strokeHex: '#0d9488',
        healthAdvisory: 'Acceptable air quality; minor breathing discomfort possible for highly sensitive individuals.',
        sensitiveGroups: 'Asthma patients should monitor sustained outdoor exertion.',
      };
    }
    if (value <= 200) {
      return {
        label: 'Moderate',
        glyph: '▲',
        textClass: 'text-amber-700 dark:text-amber-400',
        surfaceClass: 'bg-amber-50/70 dark:bg-amber-950/30',
        borderClass: 'border-amber-200 dark:border-amber-800/60',
        barClass: 'bg-amber-600 dark:bg-amber-400',
        strokeHex: '#d97706',
        healthAdvisory: 'Breathing discomfort likely for people with asthma, COPD, and cardiac conditions.',
        sensitiveGroups: 'Limit prolonged intense outdoor exercise near arterial roads.',
      };
    }
    if (value <= 300) {
      return {
        label: 'Poor',
        glyph: '◆',
        textClass: 'text-orange-700 dark:text-orange-400',
        surfaceClass: 'bg-orange-50/70 dark:bg-orange-950/30',
        borderClass: 'border-orange-200 dark:border-orange-800/60',
        barClass: 'bg-orange-600 dark:bg-orange-400',
        strokeHex: '#ea580c',
        healthAdvisory: 'Breathing discomfort to most people on prolonged exposure; consider N95 filtration outdoors.',
        sensitiveGroups: 'Children, seniors, and cardiopulmonary patients should remain indoors.',
      };
    }
    if (value <= 400) {
      return {
        label: 'Very Poor',
        glyph: '✖',
        textClass: 'text-rose-700 dark:text-rose-400',
        surfaceClass: 'bg-rose-50/70 dark:bg-rose-950/30',
        borderClass: 'border-rose-200 dark:border-rose-800/60',
        barClass: 'bg-rose-600 dark:bg-rose-400',
        strokeHex: '#e11d48',
        healthAdvisory: 'Respiratory illness risk on prolonged exposure. Run indoor HEPA filtration and seal drafts.',
        sensitiveGroups: 'Avoid all outdoor physical exertion; keep rescue medication accessible.',
      };
    }
    return {
      label: 'Severe',
      glyph: '✖',
      textClass: 'text-red-800 dark:text-red-400',
      surfaceClass: 'bg-red-50/80 dark:bg-red-950/40',
      borderClass: 'border-red-300 dark:border-red-800/70',
      barClass: 'bg-red-700 dark:bg-red-500',
      strokeHex: '#b91c1c',
      healthAdvisory: 'Affects healthy people and severely impacts individuals with existing respiratory or cardiac disease.',
      sensitiveGroups: 'Strict indoor sheltering with air purification strongly advised.',
    };
  }

  // US EPA AQI breakpoints
  if (value <= 50) {
    return {
      label: 'Good',
      glyph: '●',
      textClass: 'text-emerald-700 dark:text-emerald-400',
      surfaceClass: 'bg-emerald-50/70 dark:bg-emerald-950/30',
      borderClass: 'border-emerald-200 dark:border-emerald-800/60',
      barClass: 'bg-emerald-600 dark:bg-emerald-400',
      strokeHex: '#059669',
      healthAdvisory: 'Air quality poses little or no risk across the general population.',
      sensitiveGroups: 'No special precautions required.',
    };
  }
  if (value <= 100) {
    return {
      label: 'Moderate',
      glyph: '◐',
      textClass: 'text-amber-700 dark:text-amber-400',
      surfaceClass: 'bg-amber-50/70 dark:bg-amber-950/30',
      borderClass: 'border-amber-200 dark:border-amber-800/60',
      barClass: 'bg-amber-500 dark:bg-amber-400',
      strokeHex: '#d97706',
      healthAdvisory: 'Acceptable overall; unusually sensitive individuals may experience mild respiratory irritation.',
      sensitiveGroups: 'Unusually sensitive people should reduce heavy prolonged outdoor exertion.',
    };
  }
  if (value <= 150) {
    return {
      label: 'Sensitive Groups',
      glyph: '▲',
      textClass: 'text-orange-700 dark:text-orange-400',
      surfaceClass: 'bg-orange-50/70 dark:bg-orange-950/30',
      borderClass: 'border-orange-200 dark:border-orange-800/60',
      barClass: 'bg-orange-600 dark:bg-orange-400',
      strokeHex: '#ea580c',
      healthAdvisory: 'Sensitive groups may experience health effects; general public is less likely to be affected.',
      sensitiveGroups: 'People with heart or lung disease, older adults, and children should limit outdoor exertion.',
    };
  }
  if (value <= 200) {
    return {
      label: 'Unhealthy',
      glyph: '◆',
      textClass: 'text-rose-700 dark:text-rose-400',
      surfaceClass: 'bg-rose-50/70 dark:bg-rose-950/30',
      borderClass: 'border-rose-200 dark:border-rose-800/60',
      barClass: 'bg-rose-600 dark:bg-rose-400',
      strokeHex: '#e11d48',
      healthAdvisory: 'Everyone may begin to experience health effects; sensitive groups face more serious impacts.',
      sensitiveGroups: 'Wear N95 protection outdoors and limit vigorous physical activity.',
    };
  }
  if (value <= 300) {
    return {
      label: 'Very Unhealthy',
      glyph: '✖',
      textClass: 'text-purple-700 dark:text-purple-400',
      surfaceClass: 'bg-purple-50/70 dark:bg-purple-950/30',
      borderClass: 'border-purple-200 dark:border-purple-800/60',
      barClass: 'bg-purple-600 dark:bg-purple-400',
      strokeHex: '#9333ea',
      healthAdvisory: 'Health alert: the risk of respiratory and cardiovascular effects is elevated for everyone.',
      sensitiveGroups: 'Avoid all outdoor exertion and utilize indoor HEPA air purification.',
    };
  }
  return {
    label: 'Hazardous',
    glyph: '✖',
    textClass: 'text-red-800 dark:text-red-400',
    surfaceClass: 'bg-red-50/80 dark:bg-red-950/40',
    borderClass: 'border-red-300 dark:border-red-800/70',
    barClass: 'bg-red-700 dark:bg-red-500',
    strokeHex: '#b91c1c',
    healthAdvisory: 'Emergency conditions: the entire population is likely to be affected.',
    sensitiveGroups: 'Stay indoors with windows sealed and active filtration running.',
  };
}

export function formatWindCardinal(deg: number): string {
  const dirs = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const normalized = ((deg % 360) + 360) % 360;
  return dirs[Math.round(normalized / 22.5) % 16];
}

export function computeDispersionDiagnostics(obs: CityObservation): DispersionDiagnostics {
  const { meteorology, pollutants, city } = obs;
  const windMs = meteorology.windSpeedKmh / 3.6;
  const vc = Math.round(windMs * meteorology.boundaryLayerHeightM);

  let ventilationRating: DispersionDiagnostics['ventilationRating'];
  if (vc < 1500) ventilationRating = 'Stagnant';
  else if (vc < 3500) ventilationRating = 'Restricted';
  else if (vc < 7500) ventilationRating = 'Moderate';
  else ventilationRating = 'Well-Ventilated';

  const hazeRisk: DispersionDiagnostics['hazeRisk'] =
    meteorology.humidityPct >= 78 && pollutants.pm2_5 >= 25
      ? 'High'
      : meteorology.humidityPct >= 62
        ? 'Moderate'
        : 'Low';

  const photochemicalRisk: DispersionDiagnostics['photochemicalRisk'] =
    pollutants.uvIndex >= 6 && meteorology.temperatureC >= 29 && meteorology.cloudCoverPct < 45
      ? 'High'
      : pollutants.uvIndex >= 3.5 || meteorology.temperatureC >= 25
        ? 'Moderate'
        : 'Low';

  const washoutActive = meteorology.precipitationMm >= 0.2;

  const parts: string[] = [];
  if (ventilationRating === 'Stagnant' || ventilationRating === 'Restricted') {
    parts.push(
      `Low mixing depth (${Math.round(meteorology.boundaryLayerHeightM)} m) and light ${formatWindCardinal(meteorology.windDirectionDeg)} flow (${meteorology.windSpeedKmh.toFixed(1)} km/h) limit vertical dilution in ${city.name}.`
    );
  } else {
    parts.push(
      `${formatWindCardinal(meteorology.windDirectionDeg)} airflow at ${meteorology.windSpeedKmh.toFixed(1)} km/h combined with a ${Math.round(meteorology.boundaryLayerHeightM)} m boundary layer actively disperses surface plumes.`
    );
  }

  if (hazeRisk === 'High') {
    parts.push(`High relative humidity (${Math.round(meteorology.humidityPct)}%) promotes hygroscopic swelling of fine aerosols.`);
  } else if (photochemicalRisk === 'High') {
    parts.push(`Strong solar radiation (UV ${pollutants.uvIndex.toFixed(1)}) accelerates ground-level O₃ photochemistry from NO₂.`);
  } else if (washoutActive) {
    parts.push(`Active precipitation (${meteorology.precipitationMm.toFixed(1)} mm) is scrubbing coarse PM₁₀ via wet deposition.`);
  }

  return {
    ventilationCoefficient: vc,
    ventilationRating,
    hazeRisk,
    photochemicalRisk,
    washoutActive,
    summary: parts.join(' '),
  };
}

export function simulateDispersionBoxModel(
  baseline: CityObservation,
  simWindKmh: number,
  simBlhM: number,
  simHumidityPct: number,
  emissionMultiplier: number
): { simulatedPm25: number; simulatedNaqi: number; deltaPct: number } {
  const baseWind = Math.max(2, baseline.meteorology.windSpeedKmh);
  const baseBlh = Math.max(120, baseline.meteorology.boundaryLayerHeightM);
  const baseHumidity = baseline.meteorology.humidityPct;

  // Box model: Concentration ~ Q / (u * H), modulated by hygroscopic growth factor above 65% RH
  const dilutionRatio = (baseWind / Math.max(2, simWindKmh)) * (baseBlh / Math.max(120, simBlhM));
  const baseRhFactor = 1 + Math.max(0, baseHumidity - 60) * 0.006;
  const simRhFactor = 1 + Math.max(0, simHumidityPct - 60) * 0.006;

  const rawPm25 =
    baseline.pollutants.pm2_5 * emissionMultiplier * Math.pow(dilutionRatio, 0.72) * (simRhFactor / baseRhFactor);
  const simulatedPm25 = Math.max(3, Math.min(480, Number(rawPm25.toFixed(1))));

  // Re-evaluate NAQI holding non-PM2.5 species scaled gently by dilution & emission
  const ratio = simulatedPm25 / Math.max(1, baseline.pollutants.pm2_5);
  const simPollutants: PollutantConcentrations = {
    ...baseline.pollutants,
    pm2_5: simulatedPm25,
    pm10: Number((baseline.pollutants.pm10 * Math.pow(ratio, 0.85)).toFixed(1)),
    no2: Number((baseline.pollutants.no2 * Math.pow(ratio, 0.7)).toFixed(1)),
    co: Number((baseline.pollutants.co * Math.pow(ratio, 0.65)).toFixed(2)),
  };

  const simNaqi = calculateIndiaNaqi(simPollutants).overallNaqi;
  const deltaPct =
    baseline.pollutants.pm2_5 > 0
      ? Math.round(((simulatedPm25 - baseline.pollutants.pm2_5) / baseline.pollutants.pm2_5) * 100)
      : 0;

  return {
    simulatedPm25,
    simulatedNaqi: simNaqi,
    deltaPct,
  };
}
