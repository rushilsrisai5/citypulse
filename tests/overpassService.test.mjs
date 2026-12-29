import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { beforeEach, describe, it } from 'node:test';
import {
  buildVijayawadaOverpassQuery,
  clearVijayawadaInfrastructureCache,
  fetchVijayawadaInfrastructure,
  getCachedVijayawadaInfrastructure,
  OVERPASS_INTERPRETER_ENDPOINT,
  parseOverpassInfrastructureResponse,
} from '../src/features/civic/overpassService.ts';

function sampleOverpassElements() {
  return {
    elements: [
      {
        type: 'node',
        id: 101,
        lat: 16.51234,
        lon: 80.64123,
        tags: {
          name: 'Government General Hospital Vijayawada',
          amenity: 'hospital',
          'addr:street': 'Hanumanpet',
          phone: '+91-866-2576001',
        },
      },
      {
        type: 'way',
        id: 202,
        center: { lat: 16.501, lon: 80.662 },
        tags: {
          name: 'Autonagar Fire Station',
          amenity: 'fire_station',
        },
      },
      {
        type: 'way',
        id: 303,
        center: { lat: 16.498, lon: 80.654 },
        tags: {
          name: 'MG Road',
          highway: 'primary',
          ref: 'NH-65',
        },
      },
      {
        type: 'node',
        id: 104,
        lat: 16.51235,
        lon: 80.64124,
        tags: {
          name: 'Government General Hospital Vijayawada',
          amenity: 'hospital',
        },
      },
      {
        type: 'node',
        id: 105,
        lat: 16.5,
        lon: 80.6,
        tags: { amenity: 'clinic' },
      },
    ],
  };
}

describe('CityPulse overpassService (OpenStreetMap Vijayawada POI & Road Topology)', () => {
  beforeEach(() => {
    clearVijayawadaInfrastructureCache();
  });

  it('builds Vijayawada Overpass POST request with referrer policy, headers, and parses facilities & primary roads cleanly', async () => {
    const html = await fs.readFile(new URL('../index.html', import.meta.url), 'utf8');
    assert.match(html, /name="referrer"\s+content="strict-origin-when-cross-origin"/);
    assert.doesNotMatch(html, /content="no-referrer"/i);

    const fixedNow = () => new Date('2026-12-03T16:15:00.000Z');
    const query = buildVijayawadaOverpassQuery();
    assert.match(query, /16\.5062,80\.648/);
    assert.match(query, /hospital\|clinic\|fire_station\|police/);
    assert.match(query, /trunk\|primary/);

    let calledUrl = '';
    let capturedInit = null;
    const mockFetch = async (url, init) => {
      calledUrl = String(url);
      capturedInit = init;
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => sampleOverpassElements(),
      };
    };

    const result = await fetchVijayawadaInfrastructure({
      fetchImpl: mockFetch,
      now: fixedNow,
    });

    assert.equal(calledUrl, OVERPASS_INTERPRETER_ENDPOINT);
    assert.equal(capturedInit?.method, 'POST');
    assert.equal(capturedInit?.referrerPolicy, 'strict-origin-when-cross-origin');
    assert.equal(capturedInit?.headers?.Accept, 'application/json');
    assert.equal(
      capturedInit?.headers?.['Content-Type'],
      'application/x-www-form-urlencoded; charset=UTF-8',
    );
    const bodyParams = new URLSearchParams(String(capturedInit?.body ?? ''));
    assert.equal(bodyParams.get('data'), query);

    assert.equal(result.ok, true);
    assert.equal(result.data.emergencyFacilities.length, 2);
    assert.equal(result.data.roadCorridors.length, 1);
    assert.match(result.data.fetchedAtIst, /IST$/);

    const ggh = result.data.emergencyFacilities.find(
      (f) => f.facilityType === 'hospital',
    );
    assert.ok(ggh);
    assert.equal(ggh.sourceLabel, 'EXTERNAL API');
    assert.equal(ggh.address, 'Hanumanpet');
    assert.equal(ggh.phone, '+91-866-2576001');

    const road = result.data.roadCorridors[0];
    assert.equal(road.name, 'MG Road');
    assert.equal(road.highwayClass, 'primary');
    assert.equal(road.ref, 'NH-65');
  });

  it('reuses in-memory cache within TTL, deduplicates concurrent requests, expires after TTL, and supports forceRefresh', async () => {
    let currentTimeMs = Date.parse('2026-12-03T16:15:00.000Z');
    const clock = () => new Date(currentTimeMs);
    let fetchCount = 0;

    let releasePending;
    const gatedFetch = () => {
      fetchCount += 1;
      const snapshotCount = fetchCount;
      return new Promise((resolve) => {
        const deliver = () =>
          resolve({
            ok: true,
            status: 200,
            statusText: 'OK',
            json: async () => sampleOverpassElements(),
          });
        if (snapshotCount === 1) {
          releasePending = deliver;
        } else {
          deliver();
        }
      });
    };

    // Concurrent requests share a single network fetch
    const p1 = fetchVijayawadaInfrastructure({
      fetchImpl: gatedFetch,
      now: clock,
      cacheTtlMs: 60_000,
    });
    const p2 = fetchVijayawadaInfrastructure({
      fetchImpl: gatedFetch,
      now: clock,
      cacheTtlMs: 60_000,
    });
    assert.equal(fetchCount, 1);
    releasePending();

    const [r1, r2] = await Promise.all([p1, p2]);
    assert.equal(r1.ok, true);
    assert.equal(r2.ok, true);

    // Subsequent call within TTL hits in-memory cache (no new fetch)
    currentTimeMs += 30_000;
    const cachedRes = await fetchVijayawadaInfrastructure({
      fetchImpl: gatedFetch,
      now: clock,
      cacheTtlMs: 60_000,
    });
    assert.equal(cachedRes.ok, true);
    assert.equal(cachedRes.fromCache, true);
    assert.equal(fetchCount, 1);

    // Manual forceRefresh bypasses fresh cache
    const forcedRes = await fetchVijayawadaInfrastructure({
      fetchImpl: gatedFetch,
      now: clock,
      cacheTtlMs: 60_000,
      forceRefresh: true,
    });
    assert.equal(forcedRes.ok, true);
    assert.equal(fetchCount, 2);

    // Expired cache triggers a fresh fetch after TTL elapses
    currentTimeMs += 65_000;
    const afterExpiry = await fetchVijayawadaInfrastructure({
      fetchImpl: gatedFetch,
      now: clock,
      cacheTtlMs: 60_000,
    });
    assert.equal(afterExpiry.ok, true);
    assert.equal(fetchCount, 3);
  });

  it('handles HTTP 406 without repeated retries and respects HTTP 429 Retry-After cooldowns', async () => {
    let nowMs = Date.parse('2026-12-03T16:15:00.000Z');
    const clock = () => new Date(nowMs);

    // HTTP 406: report rejection without automatic retries and without caching
    let calls406 = 0;
    const fetch406 = async () => {
      calls406 += 1;
      return {
        ok: false,
        status: 406,
        statusText: 'Not Acceptable',
        headers: new Headers({ 'Content-Type': 'text/html' }),
        json: async () => ({}),
      };
    };

    const first406 = await fetchVijayawadaInfrastructure({
      fetchImpl: fetch406,
      now: clock,
    });
    assert.equal(first406.ok, false);
    assert.equal(first406.code, 'http_error');
    assert.equal(first406.httpStatus, 406);
    assert.match(first406.error, /HTTP 406|referrer policy/i);
    assert.equal(getCachedVijayawadaInfrastructure(clock), null);

    const secondAutoCallAfter406 = await fetchVijayawadaInfrastructure({
      fetchImpl: fetch406,
      now: clock,
    });
    assert.equal(secondAutoCallAfter406.ok, false);
    assert.equal(secondAutoCallAfter406.httpStatus, 406);
    assert.equal(calls406, 1);

    // HTTP 429: respect numeric Retry-After and recover once window elapses
    clearVijayawadaInfrastructureCache();
    let calls429 = 0;
    const fetch429ThenOk = async () => {
      calls429 += 1;
      if (calls429 === 1) {
        return {
          ok: false,
          status: 429,
          statusText: 'Too Many Requests',
          headers: new Headers({ 'Retry-After': '45' }),
          json: async () => ({}),
        };
      }
      return {
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => sampleOverpassElements(),
      };
    };

    const rateLimited = await fetchVijayawadaInfrastructure({
      fetchImpl: fetch429ThenOk,
      now: clock,
    });
    assert.equal(rateLimited.ok, false);
    assert.equal(rateLimited.code, 'http_error');
    assert.equal(rateLimited.httpStatus, 429);
    assert.equal(rateLimited.retryAfterSeconds, 45);
    assert.equal(getCachedVijayawadaInfrastructure(clock), null);

    // Within Retry-After window (20s later): do not hit fetch again
    nowMs += 20_000;
    const blockedDuringWindow = await fetchVijayawadaInfrastructure({
      fetchImpl: fetch429ThenOk,
      now: clock,
      forceRefresh: true,
    });
    assert.equal(blockedDuringWindow.ok, false);
    assert.equal(blockedDuringWindow.httpStatus, 429);
    assert.equal(calls429, 1);

    // After Retry-After expires (30s more = 50s total > 45s): permits fresh fetch
    nowMs += 30_000;
    const recoveredAfter429 = await fetchVijayawadaInfrastructure({
      fetchImpl: fetch429ThenOk,
      now: clock,
    });
    assert.equal(recoveredAfter429.ok, true);
    assert.equal(calls429, 2);
  });

  it('rejects HTTP 502/503/504 upstream failures, invalid JSON, malformed payloads, CORS/network errors, timeouts, and never caches failures or empty results', async () => {
    const fixedNow = () => new Date('2026-12-03T16:15:00.000Z');
    const malformed = parseOverpassInfrastructureResponse(
      { bad: true },
      fixedNow().toISOString(),
    );
    assert.equal(malformed.ok, false);
    assert.equal(malformed.code, 'malformed_response');

    let failAttempts = 0;
    const httpFail = await fetchVijayawadaInfrastructure({
      fetchImpl: async () => {
        failAttempts += 1;
        return {
          ok: false,
          status: 503,
          statusText: 'Service Unavailable',
          json: async () => ({}),
        };
      },
      now: fixedNow,
    });
    assert.equal(httpFail.ok, false);
    assert.equal(httpFail.code, 'http_error');
    assert.equal(httpFail.httpStatus, 503);
    assert.match(httpFail.error, /HTTP 503/);
    assert.match(httpFail.error, /temporary upstream failure/i);

    // Invalid JSON body rejection (not cached)
    const invalidJson = await fetchVijayawadaInfrastructure({
      fetchImpl: async () => {
        failAttempts += 1;
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => {
            throw new SyntaxError('Unexpected token < in JSON');
          },
        };
      },
      now: fixedNow,
    });
    assert.equal(invalidJson.ok, false);
    assert.equal(invalidJson.code, 'malformed_response');
    assert.equal(failAttempts, 2);

    // Subsequent attempt after error still calls fetch (failure was not cached)
    const retryAfterEmpty = await fetchVijayawadaInfrastructure({
      fetchImpl: async () => {
        failAttempts += 1;
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => ({ elements: [] }),
        };
      },
      now: fixedNow,
    });
    assert.equal(retryAfterEmpty.ok, true);
    assert.equal(failAttempts, 3);

    // Empty response is NOT cached either; next call fetches fresh data
    const validAfterEmpty = await fetchVijayawadaInfrastructure({
      fetchImpl: async () => {
        failAttempts += 1;
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => sampleOverpassElements(),
        };
      },
      now: fixedNow,
    });
    assert.equal(validAfterEmpty.ok, true);
    assert.equal(validAfterEmpty.data.emergencyFacilities.length, 2);
    assert.equal(failAttempts, 4);

    clearVijayawadaInfrastructureCache();
    const netFail = await fetchVijayawadaInfrastructure({
      fetchImpl: async () => {
        throw new TypeError('Network unreachable');
      },
      now: fixedNow,
    });
    assert.equal(netFail.ok, false);
    assert.equal(netFail.code, 'network_error');
    assert.match(netFail.error, /network or CORS/i);

    const timeoutResult = await fetchVijayawadaInfrastructure({
      timeoutMs: 15,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => {
            const abortErr = new Error('Aborted');
            abortErr.name = 'AbortError';
            reject(abortErr);
          });
        }),
      now: fixedNow,
    });
    assert.equal(timeoutResult.ok, false);
    assert.equal(timeoutResult.code, 'timeout');
  });

  it('handles HTTP 502 temporary upstream failure gracefully without caching', async () => {
    const fixedNow = () => new Date('2026-12-03T16:15:00.000Z');
    let attempts = 0;

    const result502 = await fetchVijayawadaInfrastructure({
      fetchImpl: async () => {
        attempts += 1;
        return {
          ok: false,
          status: 502,
          statusText: 'Bad Gateway',
          json: async () => ({}),
        };
      },
      now: fixedNow,
    });

    assert.equal(result502.ok, false);
    assert.equal(result502.code, 'http_error');
    assert.equal(result502.httpStatus, 502);
    assert.match(result502.error, /HTTP 502/);
    assert.match(result502.error, /temporary upstream failure/i);
    assert.equal(getCachedVijayawadaInfrastructure(fixedNow), null);

    // Subsequent call attempts upstream again because 502 is not cached
    const recovered = await fetchVijayawadaInfrastructure({
      fetchImpl: async () => {
        attempts += 1;
        return {
          ok: true,
          status: 200,
          statusText: 'OK',
          json: async () => sampleOverpassElements(),
        };
      },
      now: fixedNow,
    });
    assert.equal(recovered.ok, true);
    assert.equal(attempts, 2);
  });

  it('invokes default globalThis.fetch with global receiver binding (prevents Window Illegal invocation)', async () => {
    const originalFetch = globalThis.fetch;
    const fixedNow = () => new Date('2026-12-03T16:15:00.000Z');
    let callCount = 0;

    function strictWindowStyleFetch() {
      if (this !== globalThis) {
        throw new TypeError(
          "Failed to execute 'fetch' on 'Window': Illegal invocation",
        );
      }
      callCount += 1;
      return Promise.resolve({
        ok: true,
        status: 200,
        statusText: 'OK',
        json: async () => sampleOverpassElements(),
      });
    }

    globalThis.fetch = strictWindowStyleFetch;
    try {
      const result = await fetchVijayawadaInfrastructure({
        now: fixedNow,
      });
      assert.equal(result.ok, true);
      assert.equal(callCount, 1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
