import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ENVIRONMENT_REFRESH_INTERVAL_MS,
  fetchLiveEnvironmentSnapshot,
  OPEN_METEO_ATTRIBUTION,
  VIJAYAWADA_ENVIRONMENT_COORDINATES,
} from './environmentService.ts';
import type {
  EnvironmentCoordinates,
  LiveEnvironmentResult,
  LiveEnvironmentState,
} from './types.ts';

export interface UseLiveEnvironmentOptions {
  coordinates?: EnvironmentCoordinates;
  refreshIntervalMs?: number;
}

function summarizeErrors(result: LiveEnvironmentResult): string | null {
  if (result.status === 'success') {
    return null;
  }
  const parts = [result.weatherError, result.airQualityError].filter(
    (msg): msg is string => Boolean(msg),
  );
  return parts.length > 0 ? parts.join(' | ') : null;
}

export function useLiveEnvironment(
  options: UseLiveEnvironmentOptions = {},
): LiveEnvironmentState {
  const latitude =
    options.coordinates?.latitude ??
    VIJAYAWADA_ENVIRONMENT_COORDINATES.latitude;
  const longitude =
    options.coordinates?.longitude ??
    VIJAYAWADA_ENVIRONMENT_COORDINATES.longitude;
  const refreshIntervalMs =
    options.refreshIntervalMs ?? ENVIRONMENT_REFRESH_INTERVAL_MS;

  const [state, setState] = useState<Omit<LiveEnvironmentState, 'refresh'>>({
    status: 'loading',
    loading: true,
    refreshing: false,
    weather: null,
    airQuality: null,
    weatherError: null,
    airQualityError: null,
    error: null,
    lastFetchedAtIso: null,
    lastFetchedAtIst: null,
    attribution: OPEN_METEO_ATTRIBUTION,
  });

  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);
  const inFlightControllerRef = useRef<AbortController | null>(null);

  const executeFetch = useCallback(
    (lat: number, lon: number, isManualOrPeriodicRefresh: boolean) => {
      if (inFlightControllerRef.current) {
        return;
      }

      const controller = new AbortController();
      inFlightControllerRef.current = controller;
      const requestSeq = ++requestSeqRef.current;

      if (isManualOrPeriodicRefresh) {
        setState((prev) => ({
          ...prev,
          refreshing: true,
        }));
      }

      fetchLiveEnvironmentSnapshot({
        coordinates: { latitude: lat, longitude: lon },
        signal: controller.signal,
      })
        .then((result) => {
          if (
            !mountedRef.current ||
            controller.signal.aborted ||
            requestSeq !== requestSeqRef.current
          ) {
            return;
          }

          setState({
            status: result.status,
            loading: false,
            refreshing: false,
            weather: result.weather,
            airQuality: result.airQuality,
            weatherError: result.weatherError,
            airQualityError: result.airQualityError,
            error: summarizeErrors(result),
            lastFetchedAtIso: result.lastFetchedAtIso,
            lastFetchedAtIst: result.lastFetchedAtIst,
            attribution: result.attribution,
          });
        })
        .catch((err) => {
          if (
            !mountedRef.current ||
            controller.signal.aborted ||
            requestSeq !== requestSeqRef.current
          ) {
            return;
          }

          const message =
            err instanceof Error
              ? err.message
              : 'Unexpected error while loading live environment telemetry.';

          setState((prev) => ({
            ...prev,
            status: 'error',
            loading: false,
            refreshing: false,
            weather: null,
            airQuality: null,
            weatherError: message,
            airQualityError: message,
            error: message,
          }));
        })
        .finally(() => {
          if (inFlightControllerRef.current === controller) {
            inFlightControllerRef.current = null;
          }
        });
    },
    [],
  );

  useEffect(() => {
    mountedRef.current = true;
    executeFetch(latitude, longitude, false);

    const intervalId =
      Number.isFinite(refreshIntervalMs) && refreshIntervalMs > 0
        ? setInterval(() => {
            executeFetch(latitude, longitude, true);
          }, refreshIntervalMs)
        : null;

    return () => {
      mountedRef.current = false;
      requestSeqRef.current += 1;
      if (intervalId !== null) {
        clearInterval(intervalId);
      }
      if (inFlightControllerRef.current) {
        inFlightControllerRef.current.abort();
        inFlightControllerRef.current = null;
      }
    };
  }, [executeFetch, latitude, longitude, refreshIntervalMs]);

  const refresh = useCallback(() => {
    executeFetch(latitude, longitude, true);
  }, [executeFetch, latitude, longitude]);

  return {
    ...state,
    refresh,
  };
}
