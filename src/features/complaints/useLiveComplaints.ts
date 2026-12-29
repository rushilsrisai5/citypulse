import { useEffect, useState } from 'react';
import { useAuth } from '../authentication/useAuth';
import {
  subscribeToAllComplaints,
  subscribeToCitizenComplaints,
} from './complaintService';
import type { CitizenComplaint } from './types';

export type ComplaintFeedScope = 'citywide' | 'citizen_own' | 'restricted';

export interface LiveComplaintsState {
  complaints: CitizenComplaint[];
  loading: boolean;
  error: string | null;
  lastUpdatedAt: string | null;
  scope: ComplaintFeedScope;
}

export function useLiveComplaints(): LiveComplaintsState {
  const { user, role, accountStatus } = useAuth();
  const [complaints, setComplaints] = useState<CitizenComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const scope: ComplaintFeedScope =
    role === 'department_officer' || role === 'super_admin'
      ? 'citywide'
      : role === 'citizen'
        ? 'citizen_own'
        : 'restricted';

  useEffect(() => {
    if (accountStatus !== 'active' || !user?.uid || scope === 'restricted') {
      setComplaints([]);
      setLoading(false);
      setError(null);
      return;
    }

    setLoading(true);
    setError(null);

    if (scope === 'citywide') {
      const unsubscribe = subscribeToAllComplaints(
        (items, updatedIso) => {
          setComplaints(items);
          setLastUpdatedAt(updatedIso);
          setLoading(false);
          setError(null);
        },
        (message) => {
          setError(message);
          setLoading(false);
        },
      );
      return () => unsubscribe();
    }

    const unsubscribe = subscribeToCitizenComplaints(
      user.uid,
      (items, updatedIso) => {
        setComplaints(items);
        setLastUpdatedAt(updatedIso);
        setLoading(false);
        setError(null);
      },
      (message) => {
        setError(message);
        setLoading(false);
      },
    );

    return () => unsubscribe();
  }, [accountStatus, scope, user?.uid]);

  return {
    complaints,
    loading,
    error,
    lastUpdatedAt,
    scope,
  };
}
