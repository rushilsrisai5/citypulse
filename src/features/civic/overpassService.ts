import { formatIstDateTime } from '../../utils/formatters.ts';

export const OVERPASS_INTERPRETER_ENDPOINT =
  'https://overpass-api.de/api/interpreter';
export const DEFAULT_OVERPASS_TIMEOUT_MS = 12_000;
export const OVERPASS_CACHE_TTL_MS = 10 * 60 * 1000;
export const VIJAYAWADA_OVERPASS_CENTER = {
  latitude: 16.5062,
  longitude: 80.648,
} as const;

export type EmergencyFacilityType =
  | 'hospital'
  | 'clinic'
  | 'fire_station'
  | 'police';

export interface ExternalEmergencyFacility {
  id: string;
  name: string;
  facilityType: EmergencyFacilityType;
  latitude: number;
  longitude: number;
  address: string | null;
  phone: string | null;
  sourceLabel: 'EXTERNAL API';
  fetchedAtIso: string;
  fetchedAtIst: string;
}

export interface ExternalRoadSegment {
  id: string;
  name: string;
  highwayClass: 'trunk' | 'primary';
  ref: string | null;
  latitude: number;
  longitude: number;
  sourceLabel: 'EXTERNAL API';
  fetchedAtIso: string;
  fetchedAtIst: string;
}

export interface VijayawadaInfrastructureSnapshot {
  emergencyFacilities: ExternalEmergencyFacility[];
  roadCorridors: ExternalRoadSegment[];
  fetchedAtIso: string;
  fetchedAtIst: string;
  providerNotice: string;
}

export type OverpassErrorCode =
  | 'timeout'
  | 'http_error'
  | 'network_error'
  | 'malformed_response'
  | 'aborted';

export type OverpassFetchResult =
  | {
      ok: true;
      data: VijayawadaInfrastructureSnapshot;
      fromCache?: boolean;
    }
  | {
      ok: false;
      code: OverpassErrorCode;
      error: string;
      httpStatus?: number;
      retryAfterSeconds?: number;
    };

export const EMERGENCY_FACILITY_LABELS: Record<EmergencyFacilityType, string> = {
  hospital: 'Hospital',
  clinic: 'Clinic',
  fire_station: 'Fire Station',
  police: 'Police Station',
};

export const OVERPASS_PROVIDER_NOTICE =
  'External OpenStreetMap Overpass geographic catalog (static map features only — not live bed availability, ambulance GPS, or live traffic flow).';

interface OverpassCacheEntry {
  data: VijayawadaInfrastructureSnapshot;
  expiresAtMs: number;
}

let cachedInfrastructure: OverpassCacheEntry | null = null;
let inFlightSharedRequest: Promise<OverpassFetchResult> | null = null;
let rateLimitedUntilMs: number | null = null;
let rateLimitRetryAfterSeconds = 60;
let policyRejectedError: string | null = null;

const DEFAULT_RATE_LIMIT_SECONDS = 60;
const MAX_RATE_LIMIT_SECONDS = 600;

export function clearVijayawadaInfrastructureCache(): void {
  cachedInfrastructure = null;
  inFlightSharedRequest = null;
  rateLimitedUntilMs = null;
  rateLimitRetryAfterSeconds = DEFAULT_RATE_LIMIT_SECONDS;
  policyRejectedError = null;
}

function parseRetryAfterSeconds(
  response: Pick<Response, 'headers'>,
  nowMs: number,
): number {
  const raw = response.headers?.get?.('Retry-After')?.trim();
  if (!raw) {
    return DEFAULT_RATE_LIMIT_SECONDS;
  }
  if (/^\d+$/.test(raw)) {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(parsed, MAX_RATE_LIMIT_SECONDS);
    }
  }
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) {
    const deltaSeconds = Math.ceil((dateMs - nowMs) / 1000);
    if (deltaSeconds > 0) {
      return Math.min(deltaSeconds, MAX_RATE_LIMIT_SECONDS);
    }
  }
  return DEFAULT_RATE_LIMIT_SECONDS;
}

function buildOverpassHttpErrorResult(
  response: Response,
  nowMs: number,
): OverpassFetchResult {
  const status = response.status;
  if (status === 406) {
    const error =
      'OpenStreetMap Overpass API rejected request headers or referrer policy (HTTP 406 Not Acceptable). Automatic retries are disabled.';
    policyRejectedError = error;
    return {
      ok: false,
      code: 'http_error',
      httpStatus: 406,
      error,
    };
  }

  if (status === 429) {
    const retryAfterSeconds = parseRetryAfterSeconds(response, nowMs);
    rateLimitRetryAfterSeconds = retryAfterSeconds;
    rateLimitedUntilMs = nowMs + retryAfterSeconds * 1000;
    return {
      ok: false,
      code: 'http_error',
      httpStatus: 429,
      retryAfterSeconds,
      error: `OpenStreetMap Overpass API rate-limited this request (HTTP 429 Too Many Requests). Retry after ${retryAfterSeconds}s.`,
    };
  }

  if (status === 502 || status === 503 || status === 504) {
    return {
      ok: false,
      code: 'http_error',
      httpStatus: status,
      error: `OpenStreetMap Overpass API experienced a temporary upstream failure (HTTP ${status}${response.statusText ? ` ${response.statusText}` : ''}).`,
    };
  }

  return {
    ok: false,
    code: 'http_error',
    httpStatus: status,
    error: `OpenStreetMap Overpass API returned HTTP ${status}${response.statusText ? ` (${response.statusText})` : ''}.`,
  };
}

export function getCachedVijayawadaInfrastructure(
  now: () => Date = () => new Date(),
): VijayawadaInfrastructureSnapshot | null {
  if (!cachedInfrastructure) {
    return null;
  }
  if (now().getTime() >= cachedInfrastructure.expiresAtMs) {
    cachedInfrastructure = null;
    return null;
  }
  return cachedInfrastructure.data;
}

export function buildVijayawadaOverpassQuery(
  latitude = VIJAYAWADA_OVERPASS_CENTER.latitude,
  longitude = VIJAYAWADA_OVERPASS_CENTER.longitude,
): string {
  return [
    '[out:json][timeout:12];',
    '(',
    `  nwr(around:7000,${latitude},${longitude})["amenity"~"^(hospital|clinic|fire_station|police)$"]["name"];`,
    `  way(around:6000,${latitude},${longitude})["highway"~"^(trunk|primary)$"]["name"];`,
    ');',
    'out center 80;',
  ].join('\n');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function extractCoordinates(
  element: Record<string, unknown>,
): { latitude: number; longitude: number } | null {
  if (
    typeof element.lat === 'number' &&
    Number.isFinite(element.lat) &&
    typeof element.lon === 'number' &&
    Number.isFinite(element.lon)
  ) {
    return { latitude: element.lat, longitude: element.lon };
  }

  if (
    isRecord(element.center) &&
    typeof element.center.lat === 'number' &&
    Number.isFinite(element.center.lat) &&
    typeof element.center.lon === 'number' &&
    Number.isFinite(element.center.lon)
  ) {
    return { latitude: element.center.lat, longitude: element.center.lon };
  }

  return null;
}

function extractAddress(tags: Record<string, unknown>): string | null {
  const parts = [
    typeof tags['addr:full'] === 'string' ? tags['addr:full'].trim() : '',
    typeof tags['addr:street'] === 'string' ? tags['addr:street'].trim() : '',
    typeof tags['addr:suburb'] === 'string' ? tags['addr:suburb'].trim() : '',
    typeof tags['addr:city'] === 'string' ? tags['addr:city'].trim() : '',
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(', ') : null;
}

function extractPhone(tags: Record<string, unknown>): string | null {
  const candidates = [tags.phone, tags['contact:phone'], tags['emergency:phone']];
  for (const raw of candidates) {
    if (typeof raw === 'string' && raw.trim().length > 0) {
      return raw.trim();
    }
  }
  return null;
}

export function parseOverpassInfrastructureResponse(
  raw: unknown,
  fetchedAtIso: string,
): OverpassFetchResult {
  if (!isRecord(raw) || !Array.isArray(raw.elements)) {
    return {
      ok: false,
      code: 'malformed_response',
      error:
        'OpenStreetMap Overpass response is missing a valid "elements" array.',
    };
  }

  const fetchedAtIst = formatIstDateTime(fetchedAtIso);
  const emergencyFacilities: ExternalEmergencyFacility[] = [];
  const roadCorridors: ExternalRoadSegment[] = [];
  const seenFacilities = new Set<string>();
  const seenRoads = new Set<string>();

  for (const entry of raw.elements) {
    if (!isRecord(entry) || !isRecord(entry.tags)) {
      continue;
    }
    const tags = entry.tags;
    const rawName = typeof tags.name === 'string' ? tags.name.trim() : '';
    if (!rawName) {
      continue;
    }

    const coords = extractCoordinates(entry);
    if (!coords) {
      continue;
    }

    const elementType = typeof entry.type === 'string' ? entry.type : 'osm';
    const elementId =
      typeof entry.id === 'number' || typeof entry.id === 'string'
        ? String(entry.id)
        : rawName;
    const id = `${elementType}-${elementId}`;

    const amenity = typeof tags.amenity === 'string' ? tags.amenity : '';
    if (
      amenity === 'hospital' ||
      amenity === 'clinic' ||
      amenity === 'fire_station' ||
      amenity === 'police'
    ) {
      const dedupeKey = `${amenity}:${rawName.toLowerCase()}`;
      if (!seenFacilities.has(dedupeKey)) {
        seenFacilities.add(dedupeKey);
        emergencyFacilities.push({
          id,
          name: rawName,
          facilityType: amenity,
          latitude: Number(coords.latitude.toFixed(5)),
          longitude: Number(coords.longitude.toFixed(5)),
          address: extractAddress(tags),
          phone: extractPhone(tags),
          sourceLabel: 'EXTERNAL API',
          fetchedAtIso,
          fetchedAtIst,
        });
      }
      continue;
    }

    const highway = typeof tags.highway === 'string' ? tags.highway : '';
    if (highway === 'trunk' || highway === 'primary') {
      const dedupeKey = `${highway}:${rawName.toLowerCase()}`;
      if (!seenRoads.has(dedupeKey)) {
        seenRoads.add(dedupeKey);
        roadCorridors.push({
          id,
          name: rawName,
          highwayClass: highway,
          ref: typeof tags.ref === 'string' && tags.ref.trim() ? tags.ref.trim() : null,
          latitude: Number(coords.latitude.toFixed(5)),
          longitude: Number(coords.longitude.toFixed(5)),
          sourceLabel: 'EXTERNAL API',
          fetchedAtIso,
          fetchedAtIst,
        });
      }
    }
  }

  emergencyFacilities.sort((a, b) => a.name.localeCompare(b.name));
  roadCorridors.sort((a, b) => a.name.localeCompare(b.name));

  return {
    ok: true,
    data: {
      emergencyFacilities,
      roadCorridors,
      fetchedAtIso,
      fetchedAtIst,
      providerNotice: OVERPASS_PROVIDER_NOTICE,
    },
  };
}

export interface FetchOverpassOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  forceRefresh?: boolean;
  cacheTtlMs?: number;
}

function awaitWithCallerSignal(
  promise: Promise<OverpassFetchResult>,
  signal?: AbortSignal,
): Promise<OverpassFetchResult> {
  if (!signal) {
    return promise;
  }
  if (signal.aborted) {
    return Promise.resolve({
      ok: false,
      code: 'aborted',
      error: 'OpenStreetMap Overpass request was cancelled.',
    });
  }

  return new Promise((resolve) => {
    const onAbort = () => {
      resolve({
        ok: false,
        code: 'aborted',
        error: 'OpenStreetMap Overpass request was cancelled.',
      });
    };

    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (result) => {
        signal.removeEventListener('abort', onAbort);
        resolve(result);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        const detail = err instanceof Error ? err.message : 'Network failure';
        resolve({
          ok: false,
          code: 'network_error',
          error: `OpenStreetMap Overpass request failed: ${detail}`,
        });
      },
    );
  });
}

async function executeOverpassNetworkRequest(
  fetchImpl: typeof fetch,
  timeoutMs: number,
  nowFn: () => Date,
): Promise<OverpassFetchResult> {
  const controller = new AbortController();
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const body = new URLSearchParams({
      data: buildVijayawadaOverpassQuery(),
    }).toString();

    const response = await fetchImpl(OVERPASS_INTERPRETER_ENDPOINT, {
      method: 'POST',
      referrerPolicy: 'strict-origin-when-cross-origin',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      },
      body,
      signal: controller.signal,
    });

    if (!response.ok) {
      return buildOverpassHttpErrorResult(response, nowFn().getTime());
    }

    let rawJson: unknown;
    try {
      rawJson = await response.json();
    } catch {
      return {
        ok: false,
        code: 'malformed_response',
        error: 'OpenStreetMap Overpass API returned invalid JSON.',
      };
    }

    return parseOverpassInfrastructureResponse(rawJson, nowFn().toISOString());
  } catch (err) {
    if (timedOut) {
      return {
        ok: false,
        code: 'timeout',
        error: `OpenStreetMap Overpass API timed out after ${timeoutMs} ms.`,
      };
    }
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        ok: false,
        code: 'aborted',
        error: 'OpenStreetMap Overpass request was cancelled.',
      };
    }
    const detail = err instanceof Error ? err.message : 'Network or CORS failure';
    return {
      ok: false,
      code: 'network_error',
      error: `OpenStreetMap Overpass API unavailable due to network or CORS failure: ${detail}`,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

function resolveFetchImpl(fetchImpl?: typeof fetch): typeof fetch {
  if (fetchImpl) {
    return fetchImpl;
  }
  return (...args) => globalThis.fetch(...args);
}

export async function fetchVijayawadaInfrastructure(
  options: FetchOverpassOptions = {},
): Promise<OverpassFetchResult> {
  if (options.signal?.aborted) {
    return {
      ok: false,
      code: 'aborted',
      error: 'OpenStreetMap Overpass request was cancelled.',
    };
  }

  const nowFn = options.now ?? (() => new Date());
  const nowMs = nowFn().getTime();

  // Do not repeatedly retry HTTP 406 policy/referrer rejections automatically.
  if (policyRejectedError && !options.forceRefresh) {
    return {
      ok: false,
      code: 'http_error',
      httpStatus: 406,
      error: policyRejectedError,
    };
  }

  // Respect HTTP 429 Retry-After cooldown across repeated callers/navigations.
  if (rateLimitedUntilMs !== null) {
    if (nowMs < rateLimitedUntilMs) {
      const remainingSeconds = Math.max(
        1,
        Math.ceil((rateLimitedUntilMs - nowMs) / 1000),
      );
      return {
        ok: false,
        code: 'http_error',
        httpStatus: 429,
        retryAfterSeconds: remainingSeconds || rateLimitRetryAfterSeconds,
        error: `OpenStreetMap Overpass API rate-limited (HTTP 429). Respecting Retry-After cooldown; try again in ${remainingSeconds}s.`,
      };
    }
    rateLimitedUntilMs = null;
  }

  const cacheTtlMs =
    typeof options.cacheTtlMs === 'number' &&
    Number.isFinite(options.cacheTtlMs) &&
    options.cacheTtlMs >= 0
      ? options.cacheTtlMs
      : OVERPASS_CACHE_TTL_MS;

  if (!options.forceRefresh) {
    const cached = getCachedVijayawadaInfrastructure(nowFn);
    if (cached) {
      return {
        ok: true,
        data: cached,
        fromCache: true,
      };
    }
  }

  const timeoutMs =
    typeof options.timeoutMs === 'number' &&
    Number.isFinite(options.timeoutMs) &&
    options.timeoutMs > 0
      ? options.timeoutMs
      : DEFAULT_OVERPASS_TIMEOUT_MS;
  const fetchImpl = resolveFetchImpl(options.fetchImpl);

  if (!inFlightSharedRequest) {
    policyRejectedError = null;
    const pendingPromise = executeOverpassNetworkRequest(
      fetchImpl,
      timeoutMs,
      nowFn,
    )
      .then((result) => {
        // Never cache failed or completely empty Overpass responses
        if (
          result.ok &&
          cacheTtlMs > 0 &&
          (result.data.emergencyFacilities.length > 0 ||
            result.data.roadCorridors.length > 0)
        ) {
          cachedInfrastructure = {
            data: result.data,
            expiresAtMs: nowFn().getTime() + cacheTtlMs,
          };
        }
        return result;
      })
      .finally(() => {
        if (inFlightSharedRequest === pendingPromise) {
          inFlightSharedRequest = null;
        }
      });

    inFlightSharedRequest = pendingPromise;
  }

  return awaitWithCallerSignal(inFlightSharedRequest, options.signal);
}
