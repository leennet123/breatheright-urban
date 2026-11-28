import type {
  AirQualityReport,
  GeoLocation,
  GroundStationSummary,
  HourlyPoint,
  SensitivityProfile,
} from './airTypes.ts';
import {
  buildProfileGuidance,
  classifyUsAqi,
  findBestWindow,
  findDominantPollutant,
} from './riskEngine.ts';

export const OPEN_METEO_GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
export const OPEN_METEO_AIR_QUALITY_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';

export interface OpenMeteoRawResponse {
  latitude?: number;
  longitude?: number;
  timezone?: string;
  current?: {
    time?: string;
    us_aqi?: number | null;
    pm10?: number | null;
    pm2_5?: number | null;
    nitrogen_dioxide?: number | null;
    ozone?: number | null;
    us_aqi_pm2_5?: number | null;
    us_aqi_pm10?: number | null;
    us_aqi_nitrogen_dioxide?: number | null;
    us_aqi_ozone?: number | null;
  };
  hourly?: {
    time?: string[];
    us_aqi?: (number | null)[];
    pm10?: (number | null)[];
    pm2_5?: (number | null)[];
    nitrogen_dioxide?: (number | null)[];
    ozone?: (number | null)[];
  };
}

export interface OpenMeteoGeocodePayload {
  results?: Array<{
    name: string;
    country?: string;
    admin1?: string;
    latitude: number;
    longitude: number;
    timezone?: string;
  }>;
}

export function buildOpenMeteoGeocodeUrl(query: string, count = 5): string {
  const url = new URL(OPEN_METEO_GEOCODE_URL);
  url.searchParams.set('name', query.trim());
  url.searchParams.set('count', String(count));
  url.searchParams.set('language', 'en');
  url.searchParams.set('format', 'json');
  return url.toString();
}

export function buildOpenMeteoAirUrl(lat: number, lon: number): string {
  const url = new URL(OPEN_METEO_AIR_QUALITY_URL);
  url.searchParams.set('latitude', String(lat));
  url.searchParams.set('longitude', String(lon));
  url.searchParams.set('timezone', 'auto');
  url.searchParams.set('forecast_days', '2');
  url.searchParams.set(
    'current',
    [
      'us_aqi',
      'pm10',
      'pm2_5',
      'nitrogen_dioxide',
      'ozone',
      'us_aqi_pm2_5',
      'us_aqi_pm10',
      'us_aqi_nitrogen_dioxide',
      'us_aqi_ozone',
    ].join(','),
  );
  url.searchParams.set('hourly', 'us_aqi,pm10,pm2_5,nitrogen_dioxide,ozone');
  return url.toString();
}

export function mapGeocodeResults(payload: OpenMeteoGeocodePayload): GeoLocation[] {
  return (payload.results ?? []).map((item) => ({
    name: item.name,
    country: item.country ?? null,
    admin1: item.admin1 ?? null,
    latitude: item.latitude,
    longitude: item.longitude,
    timezone: item.timezone ?? null,
  }));
}

export function sliceNext24Hours(
  hourlyRaw: OpenMeteoRawResponse['hourly'],
  currentTime: string,
): HourlyPoint[] {
  const times = hourlyRaw?.time ?? [];
  const aqis = hourlyRaw?.us_aqi ?? [];
  const pm25s = hourlyRaw?.pm2_5 ?? [];
  const pm10s = hourlyRaw?.pm10 ?? [];
  const no2s = hourlyRaw?.nitrogen_dioxide ?? [];
  const o3s = hourlyRaw?.ozone ?? [];

  if (!times.length) return [];

  const currentHourPrefix = currentTime.slice(0, 13);
  let startIdx = times.findIndex((t) => t.slice(0, 13) >= currentHourPrefix);
  if (startIdx < 0) startIdx = 0;

  const endIdx = Math.min(startIdx + 24, times.length);
  const points: HourlyPoint[] = [];

  for (let idx = startIdx; idx < endIdx; idx++) {
    const rawAqi = aqis[idx];
    const aqiInt = typeof rawAqi === 'number' ? Math.max(0, Math.round(rawAqi)) : 0;
    const { category } = classifyUsAqi(aqiInt);
    points.push({
      time: times[idx],
      us_aqi: aqiInt,
      category,
      pm2_5: pm25s[idx] ?? null,
      pm10: pm10s[idx] ?? null,
      nitrogen_dioxide: no2s[idx] ?? null,
      ozone: o3s[idx] ?? null,
    });
  }

  return points;
}

export function buildAirQualityReport(params: {
  raw: OpenMeteoRawResponse;
  locationName: string;
  fallbackLat: number;
  fallbackLon: number;
  profile: SensitivityProfile;
  station: GroundStationSummary | null;
  fromCache: boolean;
}): AirQualityReport {
  const { raw, locationName, fallbackLat, fallbackLon, profile, station, fromCache } = params;
  const current = raw.current ?? {};
  const currentTime = current.time ?? new Date().toISOString().slice(0, 16);
  const currentAqi = typeof current.us_aqi === 'number' ? Math.max(0, Math.round(current.us_aqi)) : 0;
  const { category, tier } = classifyUsAqi(currentAqi);

  const dominant = findDominantPollutant({
    pm2_5: current.us_aqi_pm2_5,
    pm10: current.us_aqi_pm10,
    nitrogen_dioxide: current.us_aqi_nitrogen_dioxide,
    ozone: current.us_aqi_ozone,
  });

  const hourly24h = sliceNext24Hours(raw.hourly, currentTime);
  const { bestWindow, peakHour } = findBestWindow(hourly24h, 3);
  const guidance = buildProfileGuidance(currentAqi, dominant, profile);

  return {
    location_name: locationName,
    latitude: raw.latitude ?? fallbackLat,
    longitude: raw.longitude ?? fallbackLon,
    timezone: raw.timezone ?? 'UTC',
    observed_at: currentTime,
    us_aqi: currentAqi,
    category,
    severity_tier: tier,
    dominant_pollutant: dominant,
    pollutants: {
      pm2_5: current.pm2_5 ?? null,
      pm10: current.pm10 ?? null,
      nitrogen_dioxide: current.nitrogen_dioxide ?? null,
      ozone: current.ozone ?? null,
    },
    guidance,
    best_window_24h: bestWindow,
    peak_hour_24h: peakHour,
    hourly_24h: hourly24h,
    data_source: station
      ? 'Open-Meteo Air Quality (CAMS Modeled) + OpenAQ v3 Metadata'
      : 'Open-Meteo Air Quality (CAMS Modeled)',
    ground_station: station,
    from_cache: fromCache,
  };
}
