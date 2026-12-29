import { useEffect, useState } from 'react';
import { useAuth } from '../authentication/useAuth';
import {
  subscribeToAllDispatches,
  subscribeToDepartmentDispatches,
  subscribeToDepartmentFieldWorkers,
  subscribeToWorkerDispatches,
} from './dispatchService.ts';
import type { DepartmentFieldWorker, OperationalDispatch } from './types.ts';

export type DispatchFeedScope =
  | 'super_admin'
  | 'department_officer'
  | 'field_worker'
  | 'restricted';

export interface LiveDispatchesState {
  dispatches: OperationalDispatch[];
  workers: DepartmentFieldWorker[];
  loading: boolean;
  workersLoading: boolean;
  error: string | null;
  workersError: string | null;
  lastUpdatedAt: string | null;
  scope: DispatchFeedScope;
}

export function useLiveDispatches(): LiveDispatchesState {
  const { user, role, departmentId, accountStatus } = useAuth();

  const [dispatches, setDispatches] = useState<OperationalDispatch[]>([]);
  const [workers, setWorkers] = useState<DepartmentFieldWorker[]>([]);
  const [loading, setLoading] = useState(true);
  const [workersLoading, setWorkersLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [workersError, setWorkersError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const scope: DispatchFeedScope =
    role === 'super_admin'
      ? 'super_admin'
      : role === 'department_officer'
        ? 'department_officer'
        : role === 'field_worker'
          ? 'field_worker'
          : 'restricted';

  useEffect(() => {
    if (accountStatus !== 'active' || !user?.uid || scope === 'restricted') {
      setDispatches([]);
      setWorkers([]);
      setLoading(false);
      setWorkersLoading(false);
      setError(null);
      setWorkersError(null);
      return;
    }

    setLoading(true);
    setError(null);

    if (scope === 'super_admin') {
      setWorkers([]);
      setWorkersLoading(false);
      setWorkersError(null);
      const unsubDispatches = subscribeToAllDispatches(
        (items, updatedIso) => {
          setDispatches(items);
          setLastUpdatedAt(updatedIso);
          setLoading(false);
          setError(null);
        },
        (message) => {
          setError(message);
          setLoading(false);
        },
      );
      return () => unsubDispatches();
    }

    if (!departmentId) {
      setDispatches([]);
      setWorkers([]);
      setLoading(false);
      setWorkersLoading(false);
      setError(
        'Your staff session does not have an assigned departmentId custom claim.',
      );
      return;
    }

    if (scope === 'field_worker') {
      setWorkers([]);
      setWorkersLoading(false);
      setWorkersError(null);
      const unsubWorker = subscribeToWorkerDispatches(
        departmentId,
        user.uid,
        (items, updatedIso) => {
          setDispatches(items);
          setLastUpdatedAt(updatedIso);
          setLoading(false);
          setError(null);
        },
        (message) => {
          setError(message);
          setLoading(false);
        },
      );
      return () => unsubWorker();
    }

    // department_officer: subscribe to department dispatches + active department field workers
    setWorkersLoading(true);
    setWorkersError(null);
    const unsubDeptDispatches = subscribeToDepartmentDispatches(
      departmentId,
      (items, updatedIso) => {
        setDispatches(items);
        setLastUpdatedAt(updatedIso);
        setLoading(false);
        setError(null);
      },
      (message) => {
        setError(message);
        setLoading(false);
      },
    );

    const unsubWorkers = subscribeToDepartmentFieldWorkers(
      departmentId,
      (deptWorkers) => {
        setWorkers(deptWorkers);
        setWorkersLoading(false);
        setWorkersError(null);
      },
      (message) => {
        setWorkersError(message);
        setWorkersLoading(false);
      },
    );

    return () => {
      unsubDeptDispatches();
      unsubWorkers();
    };
  }, [accountStatus, departmentId, scope, user?.uid]);

  return {
    dispatches,
    workers,
    loading,
    workersLoading,
    error,
    workersError,
    lastUpdatedAt,
    scope,
  };
}
