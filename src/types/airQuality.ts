export type CityId = 'delhi' | 'mumbai' | 'chennai' | 'kerala';

export type AqiStandard = 'naqi' | 'us_aqi';

export type PollutantKey = 'pm2_5' | 'pm10' | 'no2' | 'so2' | 'o3' | 'co';

export type HourlyMetricKey = 'us_aqi' | 'pm2_5' | 'pm10' | 'no2' | 'o3';

export interface CityMetadata {
  id: CityId;
  name: string;
  regionLabel: string;
  stationName: string;
  climateZone: string;
  latitude: number;
  longitude: number;
  elevationMeters: number;
  typicalDrivers: string;
}

export interface PollutantConcentrations {
  pm2_5: number; // µg/m³
  pm10: number; // µg/m³
  no2: number; // µg/m³
  so2: number; // µg/m³
  o3: number; // µg/m³
  co: number; // mg/m³ (converted from µg/m³)
  dust: number; // µg/m³
  aod: number; // Aerosol Optical Depth (dimensionless)
  uvIndex: number; // UV Index
}

export interface MeteorologyData {
  temperatureC: number;
  apparentTempC: number;
  humidityPct: number;
  pressureHpa: number;
  windSpeedKmh: number;
  windDirectionDeg: number;
  windGustsKmh: number;
  precipitationMm: number;
  cloudCoverPct: number;
  boundaryLayerHeightM: number;
}

export interface HourlyPoint {
  isoTime: string;
  label: string;
  usAqi: number;
  pm2_5: number;
  pm10: number;
  no2: number;
  o3: number;
  boundaryLayerHeightM: number;
  windSpeedKmh: number;
  humidityPct: number;
}

export interface NaqiResult {
  overallNaqi: number;
  dominantPollutant: PollutantKey;
  subIndices: Record<PollutantKey, number>;
}

export interface AqiCategoryInfo {
  label: string;
  glyph: '●' | '◐' | '▲' | '◆' | '✖';
  textClass: string;
  surfaceClass: string;
  borderClass: string;
  barClass: string;
  strokeHex: string;
  healthAdvisory: string;
  sensitiveGroups: string;
}

export interface CityObservation {
  city: CityMetadata;
  usAqi: number;
  europeanAqi: number;
  naqi: NaqiResult;
  pollutants: PollutantConcentrations;
  meteorology: MeteorologyData;
  hourly: HourlyPoint[];
  observedAtIso: string;
  sourceMode: 'live' | 'cached';
}

export interface PollutantDefinition {
  key: PollutantKey;
  symbol: string;
  name: string;
  unit: string;
  whoGuideline: number;
  cpcbLimit: number;
  sources: string;
  healthImpact: string;
}

export interface DispersionDiagnostics {
  ventilationCoefficient: number; // m²/s (wind m/s * BLH m)
  ventilationRating: 'Stagnant' | 'Restricted' | 'Moderate' | 'Well-Ventilated';
  hazeRisk: 'Low' | 'Moderate' | 'High';
  photochemicalRisk: 'Low' | 'Moderate' | 'High';
  washoutActive: boolean;
  summary: string;
}
