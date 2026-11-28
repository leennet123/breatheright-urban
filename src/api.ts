import {
  ADVISOR_DISCLAIMER,
  buildDeterministicFallback,
} from './shared/advisorFallback.ts';
import {
  buildAirQualityReport,
  buildOpenMeteoAirUrl,
  buildOpenMeteoGeocodeUrl,
  mapGeocodeResults,
  type OpenMeteoGeocodePayload,
  type OpenMeteoRawResponse,
} from './shared/airTransform.ts';
import type {
  AirQualityReport,
  AssistantResponse,
  GeoLocation,
  SensitivityProfile,
} from './shared/airTypes.ts';

const CACHE_TTL_MS = 5 * 60 * 1000;
const GEMINI_STORAGE_KEY = 'breatheright_gemini_api_key';

const browserGeoCache = new Map<string, { timestamp: number; results: GeoLocation[] }>();
const browserAirCache = new Map<string, { timestamp: number; data: OpenMeteoRawResponse }>();

let backendMode: 'unknown' | 'server' | 'static' =
  import.meta.env.VITE_STATIC_ONLY === 'true' ? 'static' : 'unknown';

export function getRuntimeMode(): 'unknown' | 'server' | 'static' {
  return backendMode;
}

export function getSessionGeminiKey(): string {
  try {
    return window.sessionStorage.getItem(GEMINI_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setSessionGeminiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (!trimmed) {
      window.sessionStorage.removeItem(GEMINI_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(GEMINI_STORAGE_KEY, trimmed);
    }
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: string };
    return data.error || fallback;
  } catch {
    return fallback;
  }
}

function isJsonResponse(res: Response): boolean {
  const contentType = res.headers.get('content-type') ?? '';
  return contentType.includes('application/json');
}

async function tryBackendJson<T>(url: string, init?: RequestInit): Promise<T | null> {
  if (backendMode === 'static') return null;

  try {
    const res = await fetch(url, init);
    if (res.status === 404 || res.status === 405 || !isJsonResponse(res)) {
      backendMode = 'static';
      return null;
    }
    if (!res.ok) {
      throw new Error(await parseErrorMessage(res, `Request failed (${res.status})`));
    }
    backendMode = 'server';
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof TypeError) {
      // Network failure hitting relative /api on static/offline host
      backendMode = 'static';
      return null;
    }
    throw err;
  }
}

async function searchCitiesDirect(query: string): Promise<GeoLocation[]> {
  const clean = query.trim();
  if (clean.length < 2) return [];

  const cacheKey = clean.toLowerCase();
  const now = Date.now();
  const cached = browserGeoCache.get(cacheKey);
  if (cached && now - cached.timestamp < CACHE_TTL_MS) {
    return cached.results;
  }

  const res = await fetch(buildOpenMeteoGeocodeUrl(clean, 5));
  if (!res.ok) {
    throw new Error('Geocoding service is temporarily unavailable.');
  }
  const payload = (await res.json()) as OpenMeteoGeocodePayload;
  const results = mapGeocodeResults(payload);
  browserGeoCache.set(cacheKey, { timestamp: now, results });
  return results;
}

async function fetchAirQualityDirect(
  lat: number,
  lon: number,
  name: string,
  profile: SensitivityProfile,
  refresh = false,
): Promise<AirQualityReport> {
  const key = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  const now = Date.now();
  const cached = browserAirCache.get(key);

  if (!refresh && cached && now - cached.timestamp < CACHE_TTL_MS) {
    return buildAirQualityReport({
      raw: cached.data,
      locationName: name,
      fallbackLat: lat,
      fallbackLon: lon,
      profile,
      station: null,
      fromCache: true,
    });
  }

  const res = await fetch(buildOpenMeteoAirUrl(lat, lon));
  if (!res.ok) {
    if (cached) {
      return buildAirQualityReport({
        raw: cached.data,
        locationName: name,
        fallbackLat: lat,
        fallbackLon: lon,
        profile,
        station: null,
        fromCache: true,
      });
    }
    throw new Error('Air quality data feed is temporarily unavailable.');
  }

  const data = (await res.json()) as OpenMeteoRawResponse;
  browserAirCache.set(key, { timestamp: now, data });

  return buildAirQualityReport({
    raw: data,
    locationName: name,
    fallbackLat: lat,
    fallbackLon: lon,
    profile,
    station: null,
    fromCache: false,
  });
}

async function askGeminiDirect(
  report: AirQualityReport,
  question: string,
  apiKey: string,
): Promise<AssistantResponse> {
  const model = 'gemini-2.5-flash';
  const groundedContext = {
    location: report.location_name,
    observed_at_local: report.observed_at,
    timezone: report.timezone,
    profile: report.guidance.profile,
    current_us_aqi: report.us_aqi,
    category: report.category,
    dominant_pollutant: report.dominant_pollutant,
    pollutants_ug_m3: report.pollutants,
    best_3h_window_24h: report.best_window_24h,
    peak_hour_24h: report.peak_hour_24h,
    hourly_forecast_24h: report.hourly_24h.map((h) => ({
      time: h.time.slice(11, 16),
      us_aqi: h.us_aqi,
      category: h.category,
      pm2_5: h.pm2_5,
      ozone: h.ozone,
    })),
    deterministic_actions: report.guidance.actions,
  };

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: {
        parts: [
          {
            text: 'You are BreatheRight Urban, a grounded urban air-quality advisor. Base every number and time strictly on GROUNDED_REPORT_JSON. Return JSON with keys: answer (string, 2-4 sentences), recommended_actions (string[] 2-4 items), cited_metrics (string[] 2-5 items).',
          },
        ],
      },
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `GROUNDED_REPORT_JSON:\n${JSON.stringify(groundedContext)}\n\nUSER_QUESTION:\n${question}`,
            },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    throw new Error(`Gemini API returned ${res.status}`);
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
  if (!rawText) {
    throw new Error('Empty Gemini response');
  }

  const parsed = JSON.parse(rawText) as {
    answer?: string;
    recommended_actions?: string[];
    cited_metrics?: string[];
  };

  if (
    typeof parsed.answer !== 'string' ||
    !Array.isArray(parsed.recommended_actions) ||
    !Array.isArray(parsed.cited_metrics)
  ) {
    throw new Error('Invalid structured Gemini response');
  }

  return {
    answer: parsed.answer,
    recommended_actions: parsed.recommended_actions.slice(0, 4),
    cited_metrics: parsed.cited_metrics.slice(0, 5),
    mode: `Gemini AI (${model} · Browser)`,
    notice: null,
    disclaimer: ADVISOR_DISCLAIMER,
  };
}

export async function searchCities(query: string): Promise<GeoLocation[]> {
  const backendData = await tryBackendJson<GeoLocation[]>(
    `./api/geocode?q=${encodeURIComponent(query)}`,
  );
  if (backendData !== null) {
    return backendData;
  }
  return searchCitiesDirect(query);
}

export async function fetchAirQuality(
  lat: number,
  lon: number,
  name: string,
  profile: SensitivityProfile,
  refresh = false,
): Promise<AirQualityReport> {
  const params = new URLSearchParams({
    lat: String(lat),
    lon: String(lon),
    name,
    profile,
  });
  if (refresh) {
    params.set('refresh', '1');
  }

  const backendData = await tryBackendJson<AirQualityReport>(
    `./api/air-quality?${params.toString()}`,
  );
  if (backendData !== null) {
    return backendData;
  }
  return fetchAirQualityDirect(lat, lon, name, profile, refresh);
}

export async function askAssistant(payload: {
  latitude: number;
  longitude: number;
  location_name: string;
  profile: SensitivityProfile;
  question: string;
  report?: AirQualityReport;
}): Promise<AssistantResponse> {
  const { report, ...bodyPayload } = payload;

  const backendData = await tryBackendJson<AssistantResponse>('./api/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(bodyPayload),
  });
  if (backendData !== null) {
    return backendData;
  }

  const activeReport =
    report ??
    (await fetchAirQualityDirect(
      payload.latitude,
      payload.longitude,
      payload.location_name,
      payload.profile,
    ));

  const sessionKey = getSessionGeminiKey();
  if (sessionKey) {
    try {
      return await askGeminiDirect(activeReport, payload.question, sessionKey);
    } catch {
      return buildDeterministicFallback(
        activeReport,
        payload.question,
        'Browser Gemini API call failed (check your key). Showing deterministic rule-based guidance from live metrics.',
      );
    }
  }

  return buildDeterministicFallback(
    activeReport,
    payload.question,
    'Static hosting mode active: answering with the deterministic rule engine grounded in live Open-Meteo data.',
  );
}

export async function reverseGeocodeLabel(lat: number, lon: number): Promise<string> {
  const fallback = `Your Location (${lat.toFixed(2)}, ${lon.toFixed(2)})`;
  try {
    const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${encodeURIComponent(String(lat))}&longitude=${encodeURIComponent(String(lon))}&localityLanguage=en`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      city?: string;
      locality?: string;
      principalSubdivision?: string;
      countryName?: string;
    };
    const parts = [
      data.city || data.locality,
      data.principalSubdivision,
      data.countryName,
    ].filter(Boolean);
    return parts.length ? parts.join(', ') : fallback;
  } catch {
    return fallback;
  }
}
