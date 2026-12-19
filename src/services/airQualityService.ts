import type { CityId, CityMetadata, CityObservation, HourlyPoint, PollutantConcentrations } from '../types/airQuality';
import { calculateIndiaNaqi, CITIES } from '../utils/aqiEngine';

const CACHE_KEY = 'vayuscope_observations_v1';

interface OpenMeteoAirQualityResponse {
  current?: Record<string, unknown>;
  hourly?: {
    time?: unknown[];
    us_aqi?: unknown[];
    pm2_5?: unknown[];
    pm10?: unknown[];
    nitrogen_dioxide?: unknown[];
    ozone?: unknown[];
  };
}

interface OpenMeteoWeatherResponse {
  current?: Record<string, unknown>;
  hourly?: {
    time?: unknown[];
    boundary_layer_height?: unknown[];
    wind_speed_10m?: unknown[];
    relative_humidity_2m?: unknown[];
  };
}

function safeNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function formatHourLabel(isoTime: string): string {
  const parts = isoTime.split('T');
  if (parts.length !== 2) return isoTime;
  return parts[1].slice(0, 5);
}

function findNearestHourIndex(times: unknown[], targetIso: string | undefined): number {
  if (!Array.isArray(times) || times.length === 0) return 0;
  if (!targetIso) return 0;
  const prefix = targetIso.slice(0, 13); // YYYY-MM-DDTHH
  const exact = times.findIndex((t) => typeof t === 'string' && t.startsWith(prefix));
  return exact >= 0 ? exact : 0;
}

async function fetchWithTimeout(url: string, signal?: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  const onParentAbort = () => controller.abort();
  signal?.addEventListener('abort', onParentAbort);

  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${new URL(url).hostname}`);
    }
    return response;
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onParentAbort);
  }
}

async function fetchCityObservation(city: CityMetadata, signal?: AbortSignal): Promise<CityObservation> {
  const aqParams = new URLSearchParams({
    latitude: city.latitude.toString(),
    longitude: city.longitude.toString(),
    current:
      'us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,dust,uv_index,aerosol_optical_depth',
    hourly: 'us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone',
    timezone: 'Asia/Kolkata',
    forecast_days: '2',
  });

  const wxParams = new URLSearchParams({
    latitude: city.latitude.toString(),
    longitude: city.longitude.toString(),
    current:
      'temperature_2m,relative_humidity_2m,apparent_temperature,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m,precipitation,cloud_cover',
    hourly: 'boundary_layer_height,wind_speed_10m,relative_humidity_2m',
    timezone: 'Asia/Kolkata',
    forecast_days: '2',
  });

  const [aqRes, wxRes] = await Promise.all([
    fetchWithTimeout(`https://air-quality-api.open-meteo.com/v1/air-quality?${aqParams.toString()}`, signal),
    fetchWithTimeout(`https://api.open-meteo.com/v1/forecast?${wxParams.toString()}`, signal),
  ]);

  const aqJson = (await aqRes.json()) as OpenMeteoAirQualityResponse;
  const wxJson = (await wxRes.json()) as OpenMeteoWeatherResponse;

  const aqCurrent = aqJson.current ?? {};
  const wxCurrent = wxJson.current ?? {};

  const currentIso =
    typeof aqCurrent.time === 'string'
      ? aqCurrent.time
      : typeof wxCurrent.time === 'string'
        ? wxCurrent.time
        : new Date().toISOString();

  const pollutants: PollutantConcentrations = {
    pm2_5: Number(safeNumber(aqCurrent.pm2_5, 0).toFixed(1)),
    pm10: Number(safeNumber(aqCurrent.pm10, 0).toFixed(1)),
    no2: Number(safeNumber(aqCurrent.nitrogen_dioxide, 0).toFixed(1)),
    so2: Number(safeNumber(aqCurrent.sulphur_dioxide, 0).toFixed(1)),
    o3: Number(safeNumber(aqCurrent.ozone, 0).toFixed(1)),
    // Open-Meteo returns carbon_monoxide in µg/m³; convert to mg/m³ for standard CPCB/WHO comparison
    co: Number((safeNumber(aqCurrent.carbon_monoxide, 0) / 1000).toFixed(2)),
    dust: Number(safeNumber(aqCurrent.dust, 0).toFixed(1)),
    aod: Number(safeNumber(aqCurrent.aerosol_optical_depth, 0).toFixed(2)),
    uvIndex: Number(safeNumber(aqCurrent.uv_index, 0).toFixed(1)),
  };

  const wxHourlyTimes = wxJson.hourly?.time ?? [];
  const currentWxHourIdx = findNearestHourIndex(wxHourlyTimes, currentIso);
  const currentBlh = safeNumber(wxJson.hourly?.boundary_layer_height?.[currentWxHourIdx], 650);

  const meteorology = {
    temperatureC: Number(safeNumber(wxCurrent.temperature_2m, 27).toFixed(1)),
    apparentTempC: Number(safeNumber(wxCurrent.apparent_temperature, 28).toFixed(1)),
    humidityPct: Math.round(safeNumber(wxCurrent.relative_humidity_2m, 60)),
    pressureHpa: Math.round(safeNumber(wxCurrent.surface_pressure, 1012)),
    windSpeedKmh: Number(safeNumber(wxCurrent.wind_speed_10m, 10).toFixed(1)),
    windDirectionDeg: Math.round(safeNumber(wxCurrent.wind_direction_10m, 180)),
    windGustsKmh: Number(safeNumber(wxCurrent.wind_gusts_10m, 16).toFixed(1)),
    precipitationMm: Number(safeNumber(wxCurrent.precipitation, 0).toFixed(1)),
    cloudCoverPct: Math.round(safeNumber(wxCurrent.cloud_cover, 20)),
    boundaryLayerHeightM: Math.round(currentBlh),
  };

  const aqTimes = aqJson.hourly?.time ?? [];
  const startIdx = findNearestHourIndex(aqTimes, currentIso);
  const sliceStart = Math.max(0, startIdx - 6);
  const sliceEnd = Math.min(aqTimes.length, sliceStart + 24);

  const hourly: HourlyPoint[] = [];
  for (let i = sliceStart; i < sliceEnd; i++) {
    const rawTime = aqTimes[i];
    if (typeof rawTime !== 'string') continue;
    hourly.push({
      isoTime: rawTime,
      label: formatHourLabel(rawTime),
      usAqi: Math.round(safeNumber(aqJson.hourly?.us_aqi?.[i], 0)),
      pm2_5: Number(safeNumber(aqJson.hourly?.pm2_5?.[i], 0).toFixed(1)),
      pm10: Number(safeNumber(aqJson.hourly?.pm10?.[i], 0).toFixed(1)),
      no2: Number(safeNumber(aqJson.hourly?.nitrogen_dioxide?.[i], 0).toFixed(1)),
      o3: Number(safeNumber(aqJson.hourly?.ozone?.[i], 0).toFixed(1)),
      boundaryLayerHeightM: Math.round(safeNumber(wxJson.hourly?.boundary_layer_height?.[i], currentBlh)),
      windSpeedKmh: Number(safeNumber(wxJson.hourly?.wind_speed_10m?.[i], meteorology.windSpeedKmh).toFixed(1)),
      humidityPct: Math.round(safeNumber(wxJson.hourly?.relative_humidity_2m?.[i], meteorology.humidityPct)),
    });
  }

  return {
    city,
    usAqi: Math.round(safeNumber(aqCurrent.us_aqi, 0)),
    europeanAqi: Math.round(safeNumber(aqCurrent.european_aqi, 0)),
    naqi: calculateIndiaNaqi(pollutants),
    pollutants,
    meteorology,
    hourly,
    observedAtIso: currentIso,
    sourceMode: 'live',
  };
}

export async function fetchAllCitiesObservations(
  signal?: AbortSignal
): Promise<{ data: Record<CityId, CityObservation>; isCachedFallback: boolean }> {
  try {
    const results = await Promise.all(CITIES.map((city) => fetchCityObservation(city, signal)));
    const record = {} as Record<CityId, CityObservation>;
    for (const obs of results) {
      record[obs.city.id] = obs;
    }

    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), data: record }));
    } catch {
      // Ignore storage quota restrictions
    }

    return { data: record, isCachedFallback: false };
  } catch (err) {
    if (signal?.aborted) {
      throw err;
    }

    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { data?: Record<CityId, CityObservation> };
        if (parsed.data && parsed.data.delhi && parsed.data.mumbai && parsed.data.chennai && parsed.data.kerala) {
          const cachedRecord = {} as Record<CityId, CityObservation>;
          for (const key of Object.keys(parsed.data) as CityId[]) {
            cachedRecord[key] = { ...parsed.data[key], sourceMode: 'cached' };
          }
          return { data: cachedRecord, isCachedFallback: true };
        }
      }
    } catch {
      // Fall through to error
    }

    throw err instanceof Error ? err : new Error('Unable to retrieve atmospheric telemetry.');
  }
}

export function exportObservationsToCsv(observations: CityObservation[]): void {
  const headers = [
    'City',
    'Region',
    'Observed_IST',
    'Source',
    'India_NAQI',
    'US_AQI',
    'Dominant_Pollutant',
    'PM2.5_ug_m3',
    'PM10_ug_m3',
    'NO2_ug_m3',
    'SO2_ug_m3',
    'O3_ug_m3',
    'CO_mg_m3',
    'Dust_ug_m3',
    'UV_Index',
    'Temp_C',
    'Humidity_Pct',
    'Wind_kmh',
    'Wind_Dir_Deg',
    'Pressure_hPa',
    'Boundary_Layer_m',
  ];

  const rows = observations.map((obs) => [
    obs.city.name,
    `"${obs.city.regionLabel}"`,
    obs.observedAtIso,
    obs.sourceMode,
    obs.naqi.overallNaqi,
    obs.usAqi,
    obs.naqi.dominantPollutant.toUpperCase(),
    obs.pollutants.pm2_5,
    obs.pollutants.pm10,
    obs.pollutants.no2,
    obs.pollutants.so2,
    obs.pollutants.o3,
    obs.pollutants.co,
    obs.pollutants.dust,
    obs.pollutants.uvIndex,
    obs.meteorology.temperatureC,
    obs.meteorology.humidityPct,
    obs.meteorology.windSpeedKmh,
    obs.meteorology.windDirectionDeg,
    obs.meteorology.pressureHpa,
    obs.meteorology.boundaryLayerHeightM,
  ]);

  const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `vayuscope-india-aqi-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
