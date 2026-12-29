import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildOpenMeteoAirQualityUrl,
  buildOpenMeteoWeatherUrl,
  classifyEuropeanAqi,
  classifyUsAqi,
  describeWmoWeatherCode,
  fetchLiveEnvironmentSnapshot,
  fetchOpenMeteoAirQuality,
  fetchOpenMeteoWeather,
  OPEN_METEO_AIR_QUALITY_ENDPOINT,
  OPEN_METEO_ATTRIBUTION,
  OPEN_METEO_WEATHER_ENDPOINT,
  parseOpenMeteoAirQualityResponse,
  parseOpenMeteoWeatherResponse,
  VIJAYAWADA_ENVIRONMENT_COORDINATES,
} from '../src/features/environment/environmentService.ts';

const FIXED_NOW = () => new Date('2026-12-03T16:00:00.000Z');

function createJsonResponse(body, status = 200, statusText = 'OK') {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText,
    json: async () => body,
  };
}

function validWeatherPayload() {
  return {
    latitude: 16.5062,
    longitude: 80.648,
    current: {
      time: '2026-12-03T21:30',
      temperature_2m: 28.4,
      relative_humidity_2m: 67,
      apparent_temperature: 30.2,
      precipitation: 0.0,
      weather_code: 2,
      wind_speed_10m: 11.6,
    },
  };
}

function validAirQualityPayload() {
  return {
    latitude: 16.5062,
    longitude: 80.648,
    current: {
      time: '2026-12-03T21:00',
      us_aqi: 86,
      european_aqi: 44,
      pm2_5: 29.4,
      pm10: 54.2,
      nitrogen_dioxide: 21.8,
      ozone: 48.0,
    },
    hourly: {
      time: [
        '2026-12-03T18:00',
        '2026-12-03T19:00',
        '2026-12-03T20:00',
        '2026-12-03T21:00',
      ],
      us_aqi: [78, 82, 85, 86],
      european_aqi: [38, 41, 43, 44],
      pm2_5: [25.0, 27.1, 28.8, 29.4],
    },
  };
}

describe('CityPulse environmentService (Open-Meteo Weather & Air Quality)', () => {
  it('builds pinned Vijayawada Open-Meteo URLs and parses valid Weather & Air Quality responses cleanly', async () => {
    const requestedUrls = [];
    const mockFetch = async (url) => {
      const target = String(url);
      requestedUrls.push(target);
      if (target.startsWith(OPEN_METEO_WEATHER_ENDPOINT)) {
        return createJsonResponse(validWeatherPayload());
      }
      if (target.startsWith(OPEN_METEO_AIR_QUALITY_ENDPOINT)) {
        return createJsonResponse(validAirQualityPayload());
      }
      throw new Error(`Unexpected URL: ${target}`);
    };

    assert.match(
      buildOpenMeteoWeatherUrl(VIJAYAWADA_ENVIRONMENT_COORDINATES),
      /latitude=16\.5062&longitude=80\.648/,
    );
    assert.match(
      buildOpenMeteoAirQualityUrl(VIJAYAWADA_ENVIRONMENT_COORDINATES),
      /hourly=us_aqi%2Ceuropean_aqi%2Cpm2_5/,
    );

    const result = await fetchLiveEnvironmentSnapshot({
      fetchImpl: mockFetch,
      now: FIXED_NOW,
    });

    assert.equal(requestedUrls.length, 2);
    assert.equal(result.status, 'success');
    assert.equal(result.weatherError, null);
    assert.equal(result.airQualityError, null);
    assert.equal(result.attribution.sourceLabel, 'EXTERNAL API');
    assert.equal(result.attribution.modelType, 'external_gridded_model');
    assert.match(result.lastFetchedAtIst ?? '', /IST$/);

    assert.ok(result.weather);
    assert.equal(result.weather.temperatureC, 28.4);
    assert.equal(result.weather.apparentTemperatureC, 30.2);
    assert.equal(result.weather.relativeHumidityPct, 67);
    assert.equal(result.weather.windSpeedKmh, 11.6);
    assert.equal(result.weather.precipitationMm, 0);
    assert.equal(result.weather.weatherCode, 2);
    assert.equal(result.weather.weatherLabel, 'Partly cloudy');
    assert.equal(result.weather.observationTimeIso, '2026-12-03T21:30+05:30');
    assert.match(result.weather.observationTimeIst, /IST$/);
    assert.equal(result.weather.attribution, OPEN_METEO_ATTRIBUTION);

    assert.ok(result.airQuality);
    assert.equal(result.airQuality.usAqi, 86);
    assert.equal(result.airQuality.europeanAqi, 44);
    assert.equal(result.airQuality.pm25, 29.4);
    assert.equal(result.airQuality.pm10, 54.2);
    assert.equal(result.airQuality.nitrogenDioxide, 21.8);
    assert.equal(result.airQuality.ozone, 48);
    assert.equal(result.airQuality.primaryClassification.scale, 'US_AQI');
    assert.equal(result.airQuality.primaryClassification.categoryLabel, 'Moderate');
    assert.equal(result.airQuality.primaryClassification.severity, 'moderate');
    assert.equal(result.airQuality.europeanClassification?.scale, 'EUROPEAN_AQI');
    assert.equal(result.airQuality.europeanClassification?.categoryLabel, 'Moderate');
    assert.equal(result.airQuality.hourlySeries.length, 4);
    assert.match(result.airQuality.hourlySeries[0].timeLabelIst, /IST$/);
  });

  it('rejects malformed payloads, non-JSON bodies, out-of-range measurements, and mismatched hourly arrays without substituting demo data', async () => {
    const missingCurrent = parseOpenMeteoWeatherResponse(
      { latitude: 16.5 },
      VIJAYAWADA_ENVIRONMENT_COORDINATES,
      FIXED_NOW().toISOString(),
    );
    assert.equal(missingCurrent.ok, false);
    assert.equal(missingCurrent.code, 'malformed_response');

    const badHumidity = validWeatherPayload();
    badHumidity.current.relative_humidity_2m = 140;
    const outOfRangeWeather = parseOpenMeteoWeatherResponse(
      badHumidity,
      VIJAYAWADA_ENVIRONMENT_COORDINATES,
      FIXED_NOW().toISOString(),
    );
    assert.equal(outOfRangeWeather.ok, false);
    assert.equal(outOfRangeWeather.code, 'malformed_response');

    const mismatchedHourly = validAirQualityPayload();
    mismatchedHourly.hourly.pm2_5 = [25.0];
    const aqMismatch = parseOpenMeteoAirQualityResponse(
      mismatchedHourly,
      VIJAYAWADA_ENVIRONMENT_COORDINATES,
      FIXED_NOW().toISOString(),
    );
    assert.equal(aqMismatch.ok, false);
    assert.equal(aqMismatch.code, 'malformed_response');

    const badJsonFetch = async () => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => {
        throw new SyntaxError('Unexpected token < in JSON');
      },
    });
    const combinedBad = await fetchLiveEnvironmentSnapshot({
      fetchImpl: badJsonFetch,
      now: FIXED_NOW,
    });
    assert.equal(combinedBad.status, 'error');
    assert.equal(combinedBad.weather, null);
    assert.equal(combinedBad.airQuality, null);
    assert.match(combinedBad.weatherError ?? '', /invalid JSON/);
  });

  it('handles HTTP failures and network errors cleanly with unavailable state', async () => {
    const http503Fetch = async () =>
      createJsonResponse({ error: 'Upstream unavailable' }, 503, 'Service Unavailable');

    const httpResult = await fetchLiveEnvironmentSnapshot({
      fetchImpl: http503Fetch,
      now: FIXED_NOW,
    });
    assert.equal(httpResult.status, 'unavailable');
    assert.equal(httpResult.weather, null);
    assert.equal(httpResult.airQuality, null);
    assert.match(httpResult.weatherError ?? '', /HTTP 503/);
    assert.match(httpResult.airQualityError ?? '', /HTTP 503/);

    const networkFailFetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    const weatherNetFail = await fetchOpenMeteoWeather({
      fetchImpl: networkFailFetch,
      now: FIXED_NOW,
    });
    assert.equal(weatherNetFail.ok, false);
    assert.equal(weatherNetFail.code, 'network_error');
  });

  it('aborts hung requests cleanly on timeout using AbortController', async () => {
    const hangingFetch = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal.addEventListener('abort', () => {
          const abortErr = new Error('The operation was aborted.');
          abortErr.name = 'AbortError';
          reject(abortErr);
        });
      });

    const weatherTimeout = await fetchOpenMeteoWeather({
      fetchImpl: hangingFetch,
      timeoutMs: 15,
      now: FIXED_NOW,
    });
    assert.equal(weatherTimeout.ok, false);
    assert.equal(weatherTimeout.code, 'timeout');
    assert.match(weatherTimeout.error, /timed out after 15 ms/);

    const bothTimeout = await fetchLiveEnvironmentSnapshot({
      fetchImpl: hangingFetch,
      timeoutMs: 15,
      now: FIXED_NOW,
    });
    assert.equal(bothTimeout.status, 'unavailable');
    assert.equal(bothTimeout.weather, null);
    assert.equal(bothTimeout.airQuality, null);
  });

  it('classifies US AQI and European AQI separately without mixing scales', () => {
    assert.deepEqual(classifyUsAqi(35), {
      scale: 'US_AQI',
      value: 35,
      categoryLabel: 'Good',
      severity: 'normal',
    });
    assert.equal(classifyUsAqi(88).categoryLabel, 'Moderate');
    assert.equal(classifyUsAqi(125).categoryLabel, 'Unhealthy for Sensitive Groups');
    assert.equal(classifyUsAqi(175).categoryLabel, 'Unhealthy');
    assert.equal(classifyUsAqi(240).categoryLabel, 'Very Unhealthy');
    assert.equal(classifyUsAqi(350).categoryLabel, 'Hazardous');

    assert.deepEqual(classifyEuropeanAqi(35), {
      scale: 'EUROPEAN_AQI',
      value: 35,
      categoryLabel: 'Fair',
      severity: 'normal',
    });
    assert.equal(classifyEuropeanAqi(55).categoryLabel, 'Moderate');
    assert.equal(classifyEuropeanAqi(72).categoryLabel, 'Poor');
    assert.equal(classifyEuropeanAqi(92).categoryLabel, 'Very Poor');
    assert.equal(classifyEuropeanAqi(120).categoryLabel, 'Extremely Poor');

    assert.throws(() => classifyUsAqi(-1), /Invalid US AQI/);
    assert.throws(() => classifyEuropeanAqi(Number.NaN), /Invalid European AQI/);
    assert.equal(describeWmoWeatherCode(95), 'Thunderstorm');
  });

  it('preserves valid telemetry during partial API failure (Weather only or Air Quality only)', async () => {
    const weatherOnlyFetch = async (url) => {
      if (String(url).startsWith(OPEN_METEO_WEATHER_ENDPOINT)) {
        return createJsonResponse(validWeatherPayload());
      }
      return createJsonResponse({}, 502, 'Bad Gateway');
    };

    const partialWeather = await fetchLiveEnvironmentSnapshot({
      fetchImpl: weatherOnlyFetch,
      now: FIXED_NOW,
    });
    assert.equal(partialWeather.status, 'partial_success');
    assert.ok(partialWeather.weather);
    assert.equal(partialWeather.weather.temperatureC, 28.4);
    assert.equal(partialWeather.weatherError, null);
    assert.equal(partialWeather.airQuality, null);
    assert.match(partialWeather.airQualityError ?? '', /HTTP 502/);

    const airOnlyFetch = async (url) => {
      if (String(url).startsWith(OPEN_METEO_AIR_QUALITY_ENDPOINT)) {
        return createJsonResponse(validAirQualityPayload());
      }
      throw new TypeError('DNS lookup failed');
    };

    const partialAir = await fetchLiveEnvironmentSnapshot({
      fetchImpl: airOnlyFetch,
      now: FIXED_NOW,
    });
    assert.equal(partialAir.status, 'partial_success');
    assert.equal(partialAir.weather, null);
    assert.match(partialAir.weatherError ?? '', /DNS lookup failed/);
    assert.ok(partialAir.airQuality);
    assert.equal(partialAir.airQuality.usAqi, 86);
    assert.equal(partialAir.airQualityError, null);
  });

  it('rejects invalid coordinates before invoking fetch', async () => {
    let fetchCalls = 0;
    const guardFetch = async () => {
      fetchCalls += 1;
      return createJsonResponse(validWeatherPayload());
    };

    const badLat = await fetchOpenMeteoWeather({
      coordinates: { latitude: 95, longitude: 80.648 },
      fetchImpl: guardFetch,
    });
    assert.equal(badLat.ok, false);
    assert.equal(badLat.code, 'invalid_coordinates');

    const badLon = await fetchOpenMeteoAirQuality({
      coordinates: { latitude: 16.5062, longitude: -181 },
      fetchImpl: guardFetch,
    });
    assert.equal(badLon.ok, false);
    assert.equal(badLon.code, 'invalid_coordinates');

    const nanCoords = await fetchLiveEnvironmentSnapshot({
      coordinates: { latitude: Number.NaN, longitude: 80.648 },
      fetchImpl: guardFetch,
      now: FIXED_NOW,
    });
    assert.equal(nanCoords.status, 'error');
    assert.equal(nanCoords.weather, null);
    assert.equal(nanCoords.airQuality, null);
    assert.equal(fetchCalls, 0);
  });

  it('invokes default globalThis.fetch with global receiver binding (prevents Window Illegal invocation)', async () => {
    const originalFetch = globalThis.fetch;
    const requestedUrls = [];

    function strictWindowStyleFetch(url) {
      if (this !== globalThis) {
        throw new TypeError(
          "Failed to execute 'fetch' on 'Window': Illegal invocation",
        );
      }
      const target = String(url);
      requestedUrls.push(target);
      if (target.startsWith(OPEN_METEO_WEATHER_ENDPOINT)) {
        return Promise.resolve(createJsonResponse(validWeatherPayload()));
      }
      if (target.startsWith(OPEN_METEO_AIR_QUALITY_ENDPOINT)) {
        return Promise.resolve(createJsonResponse(validAirQualityPayload()));
      }
      throw new Error(`Unexpected URL: ${target}`);
    }

    globalThis.fetch = strictWindowStyleFetch;
    try {
      const snapshot = await fetchLiveEnvironmentSnapshot({
        now: FIXED_NOW,
      });
      assert.equal(snapshot.status, 'success');
      assert.ok(snapshot.weather);
      assert.ok(snapshot.airQuality);
      assert.equal(requestedUrls.length, 2);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
