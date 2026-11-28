import type {
  AirQualityReport,
  GeoLocation,
  GroundStationSummary,
  SensitivityProfile,
} from '../src/shared/airTypes.ts';
import {
  buildAirQualityReport,
  buildOpenMeteoAirUrl,
  buildOpenMeteoGeocodeUrl,
  mapGeocodeResults,
  type OpenMeteoGeocodePayload,
  type OpenMeteoRawResponse,
} from '../src/shared/airTransform.ts';

const OPENAQ_LOCATIONS_URL = 'https://api.openaq.org/v3/locations';
const CACHE_TTL_MS = 5 * 60 * 1000;
const HTTP_TIMEOUT_MS = 8000;

const airCache = new Map<string, { timestamp: number; data: OpenMeteoRawResponse }>();
const geoCache = new Map<string, { timestamp: number; results: GeoLocation[] }>();

function roundCoord(val: number): string {
  return val.toFixed(2);
}

export async function searchCities(query: string, count = 5): Promise<GeoLocation[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];

  const cacheKey = `${clean.toLowerCase()}:${count}`;
  const now = Date.now();
  const cached = geoCache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.results;
  }

  const response = await fetch(buildOpenMeteoGeocodeUrl(clean, count), {
    signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`Geocoding service responded with ${response.status}`);
  }

  const payload = (await response.json()) as OpenMeteoGeocodePayload;
  const results = mapGeocodeResults(payload);

  geoCache.set(cacheKey, { timestamp: now, results });
  return results;
}

async function fetchOpenAqNearest(
  lat: number,
  lon: number,
): Promise<GroundStationSummary | null> {
  const openAqKey = process.env.OPENAQ_API_KEY?.trim();
  if (!openAqKey) return null;

  try {
    const url = new URL(OPENAQ_LOCATIONS_URL);
    url.searchParams.set('coordinates', `${lat},${lon}`);
    url.searchParams.set('radius', '15000');
    url.searchParams.set('limit', '1');

    const response = await fetch(url.toString(), {
      headers: { 'X-API-Key': openAqKey },
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return null;

    const payload = (await response.json()) as {
      results?: Array<{ name?: string; distance?: number }>;
    };
    const station = payload.results?.[0];
    if (!station) return null;

    return {
      station_name: station.name ?? 'Nearby Ground Sensor',
      distance_km:
        typeof station.distance === 'number'
          ? Math.round((station.distance / 1000) * 10) / 10
          : null,
      provider: 'OpenAQ v3',
    };
  } catch {
    return null;
  }
}

async function fetchRawOpenMeteo(
  lat: number,
  lon: number,
  bypassCache = false,
): Promise<{ data: OpenMeteoRawResponse; fromCache: boolean }> {
  const key = `${roundCoord(lat)},${roundCoord(lon)}`;
  const now = Date.now();
  const cached = airCache.get(key);

  if (!bypassCache && cached && now - cached.timestamp < CACHE_TTL_MS) {
    return { data: cached.data, fromCache: true };
  }

  try {
    const response = await fetch(buildOpenMeteoAirUrl(lat, lon), {
      signal: AbortSignal.timeout(HTTP_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Open-Meteo Air Quality responded with ${response.status}`);
    }
    const data = (await response.json()) as OpenMeteoRawResponse;
    airCache.set(key, { timestamp: now, data });
    return { data, fromCache: false };
  } catch (err) {
    if (cached) {
      return { data: cached.data, fromCache: true };
    }
    throw err;
  }
}

export async function getAirQualityReport(
  lat: number,
  lon: number,
  locationName: string,
  profile: SensitivityProfile,
  bypassCache = false,
): Promise<AirQualityReport> {
  const [{ data: raw, fromCache }, station] = await Promise.all([
    fetchRawOpenMeteo(lat, lon, bypassCache),
    fetchOpenAqNearest(lat, lon),
  ]);

  return buildAirQualityReport({
    raw,
    locationName,
    fallbackLat: lat,
    fallbackLon: lon,
    profile,
    station,
    fromCache,
  });
}
