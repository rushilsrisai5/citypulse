import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchVijayawadaInfrastructure,
  getCachedVijayawadaInfrastructure,
  OVERPASS_PROVIDER_NOTICE,
  type VijayawadaInfrastructureSnapshot,
} from './overpassService.ts';

export type InfrastructureLoadStatus =
  | 'loading'
  | 'success'
  | 'unavailable'
  | 'error';

export interface VijayawadaInfrastructureState {
  status: InfrastructureLoadStatus;
  loading: boolean;
  refreshing: boolean;
  data: VijayawadaInfrastructureSnapshot | null;
  error: string | null;
  lastFetchedAtIso: string | null;
  lastFetchedAtIst: string | null;
  providerNotice: string;
  refresh: () => void;
}

export function useVijayawadaInfrastructure(): VijayawadaInfrastructureState {
  const [state, setState] = useState<
    Omit<VijayawadaInfrastructureState, 'refresh'>
  >(() => {
    const cached = getCachedVijayawadaInfrastructure();
    if (cached) {
      return {
        status: 'success',
        loading: false,
        refreshing: false,
        data: cached,
        error: null,
        lastFetchedAtIso: cached.fetchedAtIso,
        lastFetchedAtIst: cached.fetchedAtIst,
        providerNotice: cached.providerNotice,
      };
    }
    return {
      status: 'loading',
      loading: true,
      refreshing: false,
      data: null,
      error: null,
      lastFetchedAtIso: null,
      lastFetchedAtIst: null,
      providerNotice: OVERPASS_PROVIDER_NOTICE,
    };
  });

  const mountedRef = useRef(true);
  const requestSeqRef = useRef(0);
  const inFlightControllerRef = useRef<AbortController | null>(null);

  const executeFetch = useCallback((isManualRefresh: boolean) => {
    if (inFlightControllerRef.current) {
      return;
    }

    const controller = new AbortController();
    inFlightControllerRef.current = controller;
    const seq = ++requestSeqRef.current;

    if (isManualRefresh) {
      setState((prev) => ({
        ...prev,
        refreshing: true,
      }));
    }

    fetchVijayawadaInfrastructure({
      signal: controller.signal,
      forceRefresh: isManualRefresh,
    })
      .then((result) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          seq !== requestSeqRef.current
        ) {
          return;
        }

        if (result.ok) {
          setState({
            status: 'success',
            loading: false,
            refreshing: false,
            data: result.data,
            error: null,
            lastFetchedAtIso: result.data.fetchedAtIso,
            lastFetchedAtIst: result.data.fetchedAtIst,
            providerNotice: result.data.providerNotice,
          });
          return;
        }

        if (result.code === 'aborted') {
          return;
        }

        const isUnavailable =
          result.code === 'http_error' ||
          result.code === 'network_error' ||
          result.code === 'timeout';

        setState((prev) => ({
          ...prev,
          status: isUnavailable ? 'unavailable' : 'error',
          loading: false,
          refreshing: false,
          data: null,
          error: result.error,
          lastFetchedAtIso: prev.lastFetchedAtIso,
          lastFetchedAtIst: prev.lastFetchedAtIst,
        }));
      })
      .catch((err) => {
        if (
          !mountedRef.current ||
          controller.signal.aborted ||
          seq !== requestSeqRef.current
        ) {
          return;
        }

        const message =
          err instanceof Error
            ? err.message
            : 'Failed to load external Vijayawada geographic references.';

        setState((prev) => ({
          ...prev,
          status: 'error',
          loading: false,
          refreshing: false,
          data: null,
          error: message,
        }));
      })
      .finally(() => {
        if (inFlightControllerRef.current === controller) {
          inFlightControllerRef.current = null;
        }
      });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    const cached = getCachedVijayawadaInfrastructure();
    if (!cached) {
      executeFetch(false);
    }

    return () => {
      mountedRef.current = false;
      requestSeqRef.current += 1;
      if (inFlightControllerRef.current) {
        inFlightControllerRef.current.abort();
        inFlightControllerRef.current = null;
      }
    };
  }, [executeFetch]);

  const refresh = useCallback(() => {
    executeFetch(true);
  }, [executeFetch]);

  return {
    ...state,
    refresh,
  };
}
