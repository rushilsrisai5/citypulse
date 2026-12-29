import {
  formatIstDateTime,
  formatIstShortTime,
} from '../../utils/formatters.ts';
import type {
  ApiFetchResult,
  AqiClassification,
  EnvironmentApiErrorCode,
  EnvironmentCoordinates,
  ExternalDataAttribution,
  HourlyAirQualityPoint,
  LiveEnvironmentResult,
  OpenMeteoAirQualitySnapshot,
  OpenMeteoWeatherSnapshot,
} from './types.ts';

export const VIJAYAWADA_ENVIRONMENT_COORDINATES: EnvironmentCoordinates = {
  latitude: 16.5062,
  longitude: 80.648,
};

export const OPEN_METEO_WEATHER_ENDPOINT =
  'https://api.open-meteo.com/v1/forecast';
export const OPEN_METEO_AIR_QUALITY_ENDPOINT =
  'https://air-quality-api.open-meteo.com/v1/air-quality';

export const DEFAULT_REQUEST_TIMEOUT_MS = 10_000;
export const ENVIRONMENT_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

export const OPEN_METEO_ATTRIBUTION: ExternalDataAttribution = {
  provider: 'Open-Meteo',
  modelType: 'external_gridded_model',
  sourceLabel: 'EXTERNAL API',
  notice:
    'External Open-Meteo weather & atmospheric model grid estimate for Vijayawada coordinates (16.5062° N, 80.6480° E) — not physical municipal ground sensor telemetry.',
};

const WEATHER_CURRENT_FIELDS = [
  'temperature_2m',
  'relative_humidity_2m',
  'apparent_temperature',
  'precipitation',
  'weather_code',
  'wind_speed_10m',
].join(',');

const AIR_QUALITY_CURRENT_FIELDS = [
  'us_aqi',
  'european_aqi',
  'pm2_5',
  'pm10',
  'nitrogen_dioxide',
  'ozone',
].join(',');

const AIR_QUALITY_HOURLY_FIELDS = ['us_aqi', 'european_aqi', 'pm2_5'].join(',');

const WMO_WEATHER_DESCRIPTIONS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  56: 'Light freezing drizzle',
  57: 'Dense freezing drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Light freezing rain',
  67: 'Heavy freezing rain',
  71: 'Slight snowfall',
  73: 'Moderate snowfall',
  75: 'Heavy snowfall',
  77: 'Snow grains',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Slight snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with slight hail',
  99: 'Thunderstorm with heavy hail',
};

export interface FetchEnvironmentOptions {
  coordinates?: EnvironmentCoordinates;
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  now?: () => Date;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * Normalizes Open-Meteo `timezone=Asia/Kolkata` local timestamps (`YYYY-MM-DDTHH:mm`)
 * by appending `+05:30` so IST parsing stays deterministic regardless of host timezone.
 */
export function normalizeOpenMeteoIstTimestamp(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const hasTimezone = /(Z|[+-]\d{2}:\d{2})$/.test(trimmed);
  const candidate = hasTimezone ? trimmed : `${trimmed}+05:30`;
  const parsedMs = Date.parse(candidate);
  if (!Number.isFinite(parsedMs)) {
    return null;
  }
  return candidate;
}

export function validateEnvironmentCoordinates(
  coordinates: EnvironmentCoordinates,
): { ok: true; coordinates: EnvironmentCoordinates } | { ok: false; error: string } {
  if (
    !coordinates ||
    typeof coordinates.latitude !== 'number' ||
    typeof coordinates.longitude !== 'number' ||
    !Number.isFinite(coordinates.latitude) ||
    !Number.isFinite(coordinates.longitude)
  ) {
    return {
      ok: false,
      error: 'Latitude and longitude must be finite numbers.',
    };
  }

  if (coordinates.latitude < -90 || coordinates.latitude > 90) {
    return {
      ok: false,
      error: `Invalid latitude ${coordinates.latitude}: expected range -90 to 90.`,
    };
  }

  if (coordinates.longitude < -180 || coordinates.longitude > 180) {
    return {
      ok: false,
      error: `Invalid longitude ${coordinates.longitude}: expected range -180 to 180.`,
    };
  }

  return {
    ok: true,
    coordinates: {
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
    },
  };
}

export function describeWmoWeatherCode(code: number): string {
  if (!Number.isFinite(code)) {
    return 'Unknown condition';
  }
  const rounded = Math.round(code);
  return WMO_WEATHER_DESCRIPTIONS[rounded] ?? `Weather code ${rounded}`;
}

export function classifyUsAqi(aqi: number): AqiClassification {
  if (typeof aqi !== 'number' || !Number.isFinite(aqi) || aqi < 0) {
    throw new Error(`Invalid US AQI value "${String(aqi)}".`);
  }

  const rounded = Math.round(aqi);
  if (rounded <= 50) {
    return { scale: 'US_AQI', value: rounded, categoryLabel: 'Good', severity: 'normal' };
  }
  if (rounded <= 100) {
    return {
      scale: 'US_AQI',
      value: rounded,
      categoryLabel: 'Moderate',
      severity: 'moderate',
    };
  }
  if (rounded <= 150) {
    return {
      scale: 'US_AQI',
      value: rounded,
      categoryLabel: 'Unhealthy for Sensitive Groups',
      severity: 'high',
    };
  }
  if (rounded <= 200) {
    return {
      scale: 'US_AQI',
      value: rounded,
      categoryLabel: 'Unhealthy',
      severity: 'high',
    };
  }
  if (rounded <= 300) {
    return {
      scale: 'US_AQI',
      value: rounded,
      categoryLabel: 'Very Unhealthy',
      severity: 'critical',
    };
  }
  return {
    scale: 'US_AQI',
    value: rounded,
    categoryLabel: 'Hazardous',
    severity: 'critical',
  };
}

export function classifyEuropeanAqi(aqi: number): AqiClassification {
  if (typeof aqi !== 'number' || !Number.isFinite(aqi) || aqi < 0) {
    throw new Error(`Invalid European AQI value "${String(aqi)}".`);
  }

  const rounded = Math.round(aqi);
  if (rounded <= 20) {
    return {
      scale: 'EUROPEAN_AQI',
      value: rounded,
      categoryLabel: 'Good',
      severity: 'normal',
    };
  }
  if (rounded <= 40) {
    return {
      scale: 'EUROPEAN_AQI',
      value: rounded,
      categoryLabel: 'Fair',
      severity: 'normal',
    };
  }
  if (rounded <= 60) {
    return {
      scale: 'EUROPEAN_AQI',
      value: rounded,
      categoryLabel: 'Moderate',
      severity: 'moderate',
    };
  }
  if (rounded <= 80) {
    return {
      scale: 'EUROPEAN_AQI',
      value: rounded,
      categoryLabel: 'Poor',
      severity: 'high',
    };
  }
  if (rounded <= 100) {
    return {
      scale: 'EUROPEAN_AQI',
      value: rounded,
      categoryLabel: 'Very Poor',
      severity: 'critical',
    };
  }
  return {
    scale: 'EUROPEAN_AQI',
    value: rounded,
    categoryLabel: 'Extremely Poor',
    severity: 'critical',
  };
}

export function buildOpenMeteoWeatherUrl(
  coordinates: EnvironmentCoordinates,
): string {
  const params = new URLSearchParams({
    latitude: String(coordinates.latitude),
    longitude: String(coordinates.longitude),
    current: WEATHER_CURRENT_FIELDS,
    timezone: 'Asia/Kolkata',
  });
  return `${OPEN_METEO_WEATHER_ENDPOINT}?${params.toString()}`;
}

export function buildOpenMeteoAirQualityUrl(
  coordinates: EnvironmentCoordinates,
): string {
  const params = new URLSearchParams({
    latitude: String(coordinates.latitude),
    longitude: String(coordinates.longitude),
    current: AIR_QUALITY_CURRENT_FIELDS,
    hourly: AIR_QUALITY_HOURLY_FIELDS,
    forecast_days: '1',
    timezone: 'Asia/Kolkata',
  });
  return `${OPEN_METEO_AIR_QUALITY_ENDPOINT}?${params.toString()}`;
}

export function parseOpenMeteoWeatherResponse(
  raw: unknown,
  coordinates: EnvironmentCoordinates,
  fetchedAtIso: string,
): ApiFetchResult<OpenMeteoWeatherSnapshot> {
  if (!isRecord(raw) || raw.error === true) {
    const reason =
      isRecord(raw) && typeof raw.reason === 'string' ? raw.reason : null;
    return {
      ok: false,
      code: 'malformed_response',
      error: reason
        ? `Open-Meteo Weather API error: ${reason}`
        : 'Malformed Open-Meteo Weather API response payload.',
    };
  }

  const current = raw.current;
  if (!isRecord(current)) {
    return {
      ok: false,
      code: 'malformed_response',
      error: 'Open-Meteo Weather response is missing the "current" object.',
    };
  }

  const observationTimeIso = normalizeOpenMeteoIstTimestamp(current.time);
  const temperatureC = asFiniteNumber(current.temperature_2m);
  const apparentTemperatureC = asFiniteNumber(current.apparent_temperature);
  const relativeHumidityPct = asFiniteNumber(current.relative_humidity_2m);
  const windSpeedKmh = asFiniteNumber(current.wind_speed_10m);
  const precipitationMm = asFiniteNumber(current.precipitation);
  const weatherCode = asFiniteNumber(current.weather_code);

  if (
    !observationTimeIso ||
    temperatureC === null ||
    apparentTemperatureC === null ||
    relativeHumidityPct === null ||
    windSpeedKmh === null ||
    precipitationMm === null ||
    weatherCode === null
  ) {
    return {
      ok: false,
      code: 'malformed_response',
      error:
        'Open-Meteo Weather "current" payload contains missing or non-numeric fields.',
    };
  }

  if (
    relativeHumidityPct < 0 ||
    relativeHumidityPct > 100 ||
    windSpeedKmh < 0 ||
    precipitationMm < 0
  ) {
    return {
      ok: false,
      code: 'malformed_response',
      error:
        'Open-Meteo Weather payload contains out-of-range meteorological measurements.',
    };
  }

  return {
    ok: true,
    data: {
      temperatureC: Number(temperatureC.toFixed(1)),
      apparentTemperatureC: Number(apparentTemperatureC.toFixed(1)),
      relativeHumidityPct: Math.round(relativeHumidityPct),
      windSpeedKmh: Number(windSpeedKmh.toFixed(1)),
      precipitationMm: Number(precipitationMm.toFixed(2)),
      weatherCode: Math.round(weatherCode),
      weatherLabel: describeWmoWeatherCode(weatherCode),
      observationTimeIso,
      observationTimeIst: formatIstDateTime(observationTimeIso),
      fetchedAtIso,
      fetchedAtIst: formatIstDateTime(fetchedAtIso),
      coordinates,
      attribution: OPEN_METEO_ATTRIBUTION,
    },
  };
}

export function parseOpenMeteoAirQualityResponse(
  raw: unknown,
  coordinates: EnvironmentCoordinates,
  fetchedAtIso: string,
): ApiFetchResult<OpenMeteoAirQualitySnapshot> {
  if (!isRecord(raw) || raw.error === true) {
    const reason =
      isRecord(raw) && typeof raw.reason === 'string' ? raw.reason : null;
    return {
      ok: false,
      code: 'malformed_response',
      error: reason
        ? `Open-Meteo Air Quality API error: ${reason}`
        : 'Malformed Open-Meteo Air Quality API response payload.',
    };
  }

  const current = raw.current;
  const hourly = raw.hourly;
  if (!isRecord(current) || !isRecord(hourly)) {
    return {
      ok: false,
      code: 'malformed_response',
      error:
        'Open-Meteo Air Quality response is missing "current" or "hourly" data.',
    };
  }

  const observationTimeIso = normalizeOpenMeteoIstTimestamp(current.time);
  const usAqi = asFiniteNumber(current.us_aqi);
  const europeanAqi = asFiniteNumber(current.european_aqi);
  const pm25 = asFiniteNumber(current.pm2_5);
  const pm10 = asFiniteNumber(current.pm10);
  const nitrogenDioxide = asFiniteNumber(current.nitrogen_dioxide);
  const ozone = asFiniteNumber(current.ozone);

  if (
    !observationTimeIso ||
    usAqi === null ||
    pm25 === null ||
    pm10 === null ||
    nitrogenDioxide === null ||
    ozone === null
  ) {
    return {
      ok: false,
      code: 'malformed_response',
      error:
        'Open-Meteo Air Quality "current" payload contains missing or non-numeric fields.',
    };
  }

  if (
    usAqi < 0 ||
    (europeanAqi !== null && europeanAqi < 0) ||
    pm25 < 0 ||
    pm10 < 0 ||
    nitrogenDioxide < 0 ||
    ozone < 0
  ) {
    return {
      ok: false,
      code: 'malformed_response',
      error:
        'Open-Meteo Air Quality payload contains negative pollutant or AQI values.',
    };
  }

  const rawTimes = hourly.time;
  const rawHourlyUsAqi = hourly.us_aqi;
  const rawHourlyEuropeanAqi = hourly.european_aqi;
  const rawHourlyPm25 = hourly.pm2_5;

  if (
    !Array.isArray(rawTimes) ||
    !Array.isArray(rawHourlyUsAqi) ||
    !Array.isArray(rawHourlyPm25) ||
    rawTimes.length !== rawHourlyUsAqi.length ||
    rawTimes.length !== rawHourlyPm25.length
  ) {
    return {
      ok: false,
      code: 'malformed_response',
      error:
        'Open-Meteo Air Quality "hourly" arrays are missing or have mismatched lengths.',
    };
  }

  if (
    rawHourlyEuropeanAqi !== undefined &&
    (!Array.isArray(rawHourlyEuropeanAqi) ||
      rawHourlyEuropeanAqi.length !== rawTimes.length)
  ) {
    return {
      ok: false,
      code: 'malformed_response',
      error:
        'Open-Meteo Air Quality hourly European AQI array length does not match hourly timestamps.',
    };
  }

  const hourlySeries: HourlyAirQualityPoint[] = [];
  for (let idx = 0; idx < rawTimes.length; idx += 1) {
    const pointTimeIso = normalizeOpenMeteoIstTimestamp(rawTimes[idx]);
    if (!pointTimeIso) {
      return {
        ok: false,
        code: 'malformed_response',
        error: `Open-Meteo Air Quality hourly timestamp at index ${idx} is invalid.`,
      };
    }

    const pointUsAqi = asFiniteNumber(rawHourlyUsAqi[idx]);
    const pointEurAqi = Array.isArray(rawHourlyEuropeanAqi)
      ? asFiniteNumber(rawHourlyEuropeanAqi[idx])
      : null;
    const pointPm25 = asFiniteNumber(rawHourlyPm25[idx]);

    if (
      (pointUsAqi !== null && pointUsAqi < 0) ||
      (pointEurAqi !== null && pointEurAqi < 0) ||
      (pointPm25 !== null && pointPm25 < 0)
    ) {
      return {
        ok: false,
        code: 'malformed_response',
        error: `Open-Meteo Air Quality hourly sample at index ${idx} contains negative values.`,
      };
    }

    if (pointUsAqi === null && pointPm25 === null) {
      continue;
    }

    hourlySeries.push({
      timeIso: pointTimeIso,
      timeLabelIst: formatIstShortTime(pointTimeIso),
      usAqi: pointUsAqi !== null ? Math.round(pointUsAqi) : null,
      europeanAqi: pointEurAqi !== null ? Math.round(pointEurAqi) : null,
      pm25: pointPm25 !== null ? Number(pointPm25.toFixed(1)) : null,
    });
  }

  if (hourlySeries.length === 0) {
    return {
      ok: false,
      code: 'malformed_response',
      error:
        'Open-Meteo Air Quality response returned zero valid hourly AQI/PM2.5 points.',
    };
  }

  return {
    ok: true,
    data: {
      usAqi: Math.round(usAqi),
      europeanAqi: europeanAqi !== null ? Math.round(europeanAqi) : null,
      pm25: Number(pm25.toFixed(1)),
      pm10: Number(pm10.toFixed(1)),
      nitrogenDioxide: Number(nitrogenDioxide.toFixed(1)),
      ozone: Number(ozone.toFixed(1)),
      primaryClassification: classifyUsAqi(usAqi),
      europeanClassification:
        europeanAqi !== null ? classifyEuropeanAqi(europeanAqi) : null,
      hourlySeries,
      observationTimeIso,
      observationTimeIst: formatIstDateTime(observationTimeIso),
      fetchedAtIso,
      fetchedAtIst: formatIstDateTime(fetchedAtIso),
      coordinates,
      attribution: OPEN_METEO_ATTRIBUTION,
    },
  };
}

function resolveFetchImpl(fetchImpl?: typeof fetch): typeof fetch {
  if (fetchImpl) {
    return fetchImpl;
  }
  return (...args) => globalThis.fetch(...args);
}

async function fetchJsonWithTimeout(
  url: string,
  serviceLabel: string,
  options: {
    signal?: AbortSignal;
    timeoutMs: number;
    fetchImpl: typeof fetch;
  },
): Promise<ApiFetchResult<unknown>> {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => {
    controller.abort();
  };

  if (options.signal) {
    if (options.signal.aborted) {
      return {
        ok: false,
        code: 'aborted',
        error: `${serviceLabel} request was cancelled.`,
      };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs);

  const { fetchImpl } = options;

  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        code: 'http_error',
        error: `${serviceLabel} returned HTTP ${response.status}${response.statusText ? ` (${response.statusText})` : ''}.`,
      };
    }

    try {
      const payload: unknown = await response.json();
      return { ok: true, data: payload };
    } catch {
      return {
        ok: false,
        code: 'malformed_response',
        error: `${serviceLabel} returned invalid JSON.`,
      };
    }
  } catch (err) {
    if (timedOut) {
      return {
        ok: false,
        code: 'timeout',
        error: `${serviceLabel} timed out after ${options.timeoutMs} ms.`,
      };
    }
    if (
      options.signal?.aborted ||
      (err instanceof Error && err.name === 'AbortError')
    ) {
      return {
        ok: false,
        code: 'aborted',
        error: `${serviceLabel} request was cancelled.`,
      };
    }
    const detail = err instanceof Error ? err.message : 'Network failure';
    return {
      ok: false,
      code: 'network_error',
      error: `${serviceLabel} network request failed: ${detail}`,
    };
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', onExternalAbort);
  }
}

export async function fetchOpenMeteoWeather(
  options: FetchEnvironmentOptions = {},
): Promise<ApiFetchResult<OpenMeteoWeatherSnapshot>> {
  const coordCheck = validateEnvironmentCoordinates(
    options.coordinates ?? VIJAYAWADA_ENVIRONMENT_COORDINATES,
  );
  if (!coordCheck.ok) {
    return {
      ok: false,
      code: 'invalid_coordinates',
      error: coordCheck.error,
    };
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number' &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_REQUEST_TIMEOUT_MS;
  const fetchImpl = resolveFetchImpl(options.fetchImpl);
  const nowFn = options.now ?? (() => new Date());

  const url = buildOpenMeteoWeatherUrl(coordCheck.coordinates);
  const rawResult = await fetchJsonWithTimeout(url, 'Open-Meteo Weather API', {
    signal: options.signal,
    timeoutMs,
    fetchImpl,
  });

  if (!rawResult.ok) {
    return rawResult;
  }

  return parseOpenMeteoWeatherResponse(
    rawResult.data,
    coordCheck.coordinates,
    nowFn().toISOString(),
  );
}

export async function fetchOpenMeteoAirQuality(
  options: FetchEnvironmentOptions = {},
): Promise<ApiFetchResult<OpenMeteoAirQualitySnapshot>> {
  const coordCheck = validateEnvironmentCoordinates(
    options.coordinates ?? VIJAYAWADA_ENVIRONMENT_COORDINATES,
  );
  if (!coordCheck.ok) {
    return {
      ok: false,
      code: 'invalid_coordinates',
      error: coordCheck.error,
    };
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number' &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_REQUEST_TIMEOUT_MS;
  const fetchImpl = resolveFetchImpl(options.fetchImpl);
  const nowFn = options.now ?? (() => new Date());

  const url = buildOpenMeteoAirQualityUrl(coordCheck.coordinates);
  const rawResult = await fetchJsonWithTimeout(
    url,
    'Open-Meteo Air Quality API',
    {
      signal: options.signal,
      timeoutMs,
      fetchImpl,
    },
  );

  if (!rawResult.ok) {
    return rawResult;
  }

  return parseOpenMeteoAirQualityResponse(
    rawResult.data,
    coordCheck.coordinates,
    nowFn().toISOString(),
  );
}

function isServiceUnavailabilityCode(code: EnvironmentApiErrorCode): boolean {
  return code === 'timeout' || code === 'network_error' || code === 'http_error';
}

export async function fetchLiveEnvironmentSnapshot(
  options: FetchEnvironmentOptions = {},
): Promise<LiveEnvironmentResult> {
  const nowFn = options.now ?? (() => new Date());

  const [weatherResult, airQualityResult] = await Promise.all([
    fetchOpenMeteoWeather(options),
    fetchOpenMeteoAirQuality(options),
  ]);

  const fetchedAtIso = nowFn().toISOString();
  const fetchedAtIst = formatIstDateTime(fetchedAtIso);

  const weather = weatherResult.ok ? weatherResult.data : null;
  const airQuality = airQualityResult.ok ? airQualityResult.data : null;
  const weatherError = weatherResult.ok ? null : weatherResult.error;
  const airQualityError = airQualityResult.ok ? null : airQualityResult.error;

  if (weather && airQuality) {
    return {
      status: 'success',
      weather,
      airQuality,
      weatherError: null,
      airQualityError: null,
      lastFetchedAtIso: fetchedAtIso,
      lastFetchedAtIst: fetchedAtIst,
      attribution: OPEN_METEO_ATTRIBUTION,
    };
  }

  if (weather || airQuality) {
    return {
      status: 'partial_success',
      weather,
      airQuality,
      weatherError,
      airQualityError,
      lastFetchedAtIso: fetchedAtIso,
      lastFetchedAtIst: fetchedAtIst,
      attribution: OPEN_METEO_ATTRIBUTION,
    };
  }

  const weatherCode = weatherResult.ok ? null : weatherResult.code;
  const airQualityCode = airQualityResult.ok ? null : airQualityResult.code;
  const bothUnavailable =
    weatherCode !== null &&
    airQualityCode !== null &&
    isServiceUnavailabilityCode(weatherCode) &&
    isServiceUnavailabilityCode(airQualityCode);

  return {
    status: bothUnavailable ? 'unavailable' : 'error',
    weather: null,
    airQuality: null,
    weatherError,
    airQualityError,
    lastFetchedAtIso: fetchedAtIso,
    lastFetchedAtIst: fetchedAtIst,
    attribution: OPEN_METEO_ATTRIBUTION,
  };
}
