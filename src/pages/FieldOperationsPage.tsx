import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Lock,
  Navigation,
  Play,
  Plus,
  Search,
  Send,
  ShieldAlert,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PanelCard, SourceBadge } from '../components/ui/PanelCard';
import { ROLE_LABELS } from '../features/authentication/types';
import { useAuth } from '../features/authentication/useAuth';
import {
  getComplaintErrorMessage,
  updateComplaintStatus,
} from '../features/complaints/complaintService';
import { COMPLAINT_STATUS_META } from '../features/complaints/types';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import {
  assignDispatchWorker,
  cancelOperationalDispatch,
  createOperationalDispatch,
  getDispatchErrorMessage,
  listActiveDepartments,
  listDepartmentFieldWorkers,
  submitDispatchCompletion,
  updateWorkerDispatchProgress,
  verifyDispatchCompletion,
  type ActiveDepartmentSummary,
} from '../features/dispatches/dispatchService';
import {
  getComplaintResolutionStepsOnVerify,
  isWorkerTransitionPermitted,
} from '../features/dispatches/dispatchUtils';
import {
  DISPATCH_PRIORITIES,
  DISPATCH_PRIORITY_META,
  DISPATCH_STATUSES,
  DISPATCH_STATUS_META,
  DISPATCH_VERIFICATION_META,
  type DepartmentFieldWorker,
  type DispatchPriority,
  type DispatchStatus,
  type OperationalDispatch,
} from '../features/dispatches/types';
import { useLiveDispatches } from '../features/dispatches/useLiveDispatches';
import { formatIstDateTime } from '../utils/formatters';

function DispatchStatusBadge({ status }: { status: DispatchStatus }) {
  const meta = DISPATCH_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
        aria-hidden="true"
      />
      {meta.label}
    </span>
  );
}

function DispatchPriorityBadge({ priority }: { priority: DispatchPriority }) {
  const meta = DISPATCH_PRIORITY_META[priority];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

export function FieldOperationsPage() {
  const { role, departmentId } = useAuth();
  const {
    dispatches,
    workers,
    loading,
    workersLoading,
    error,
    workersError,
    lastUpdatedAt,
    scope,
  } = useLiveDispatches();

  // Only officers/super_admins read live complaints (field_worker skips query cleanly)
  const { complaints } = useLiveComplaints();

  const isOfficer = role === 'department_officer';
  const isAdmin = role === 'super_admin';
  const isOfficerOrAdmin = isOfficer || isAdmin;

  // Super admin department & worker loading on demand
  const [adminDepartments, setAdminDepartments] = useState<
    ActiveDepartmentSummary[]
  >([]);
  const [adminDeptWorkersMap, setAdminDeptWorkersMap] = useState<
    Record<string, DepartmentFieldWorker[]>
  >({});
  const [adminDeptError, setAdminDeptError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    listActiveDepartments()
      .then((depts) => {
        if (active) {
          setAdminDepartments(depts);
          setAdminDeptError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setAdminDeptError(getDispatchErrorMessage(err));
        }
      });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  // Filtering & selection state
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DispatchStatus>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Create dispatch form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createTitle, setCreateTitle] = useState('');
  const [createDepartmentId, setCreateDepartmentId] = useState('');
  const [createPriority, setCreatePriority] =
    useState<DispatchPriority>('moderate');
  const [createWorkerUid, setCreateWorkerUid] = useState('');
  const [createWard, setCreateWard] = useState('');
  const [createLocation, setCreateLocation] = useState('');
  const [createUnit, setCreateUnit] = useState('');
  const [createNotes, setCreateNotes] = useState('');
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  // Reassign / verify / cancel action state
  const [reassignWorkerUid, setReassignWorkerUid] = useState('');
  const [reassignUnit, setReassignUnit] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Field worker execution state
  const [workerProgressNotes, setWorkerProgressNotes] = useState('');
  const [workerCompletionNotes, setWorkerCompletionNotes] = useState('');
  const [workerBusy, setWorkerBusy] = useState(false);
  const [workerActionError, setWorkerActionError] = useState<string | null>(null);
  const [workerActionSuccess, setWorkerActionSuccess] = useState<string | null>(
    null,
  );

  const effectiveCreateDeptId = isOfficer
    ? (departmentId ?? '')
    : createDepartmentId || adminDepartments[0]?.departmentId || '';

  useEffect(() => {
    if (!isAdmin || !effectiveCreateDeptId) return;
    if (adminDeptWorkersMap[effectiveCreateDeptId]) return;
    let active = true;
    listDepartmentFieldWorkers(effectiveCreateDeptId)
      .then((deptWorkers) => {
        if (active) {
          setAdminDeptWorkersMap((prev) => ({
            ...prev,
            [effectiveCreateDeptId]: deptWorkers,
          }));
        }
      })
      .catch(() => {
        // Handled cleanly via empty worker options / permission error on submit
      });
    return () => {
      active = false;
    };
  }, [adminDeptWorkersMap, effectiveCreateDeptId, isAdmin]);

  const workerLookup = useMemo(() => {
    const map = new Map<string, DepartmentFieldWorker>();
    for (const worker of workers) {
      map.set(worker.uid, worker);
    }
    for (const deptList of Object.values(adminDeptWorkersMap)) {
      for (const worker of deptList) {
        map.set(worker.uid, worker);
      }
    }
    return map;
  }, [adminDeptWorkersMap, workers]);

  const filteredDispatches = useMemo(() => {
    const normalized = searchTerm.trim().toLowerCase();
    return dispatches.filter((item) => {
      const matchesStatus =
        statusFilter === 'all' || item.status === statusFilter;
      const matchesDept =
        !isAdmin ||
        departmentFilter === 'all' ||
        item.departmentId === departmentFilter;
      const assignedWorkerName = item.assignedWorkerUid
        ? (workerLookup.get(item.assignedWorkerUid)?.fullName ?? '')
        : '';
      const matchesQuery =
        !normalized ||
        item.dispatchId.toLowerCase().includes(normalized) ||
        item.title.toLowerCase().includes(normalized) ||
        (item.location ?? '').toLowerCase().includes(normalized) ||
        (item.ward ?? '').toLowerCase().includes(normalized) ||
        (item.incidentId ?? '').toLowerCase().includes(normalized) ||
        assignedWorkerName.toLowerCase().includes(normalized);
      return matchesStatus && matchesDept && matchesQuery;
    });
  }, [dispatches, statusFilter, isAdmin, departmentFilter, searchTerm, workerLookup]);

  const selectedDispatch: OperationalDispatch | null = useMemo(() => {
    if (filteredDispatches.length === 0) return null;
    return (
      filteredDispatches.find((item) => item.dispatchId === selectedId) ??
      filteredDispatches[0]
    );
  }, [filteredDispatches, selectedId]);

  const selectedDispatchDeptId = selectedDispatch?.departmentId ?? '';
  useEffect(() => {
    if (!isAdmin || !selectedDispatchDeptId) return;
    if (adminDeptWorkersMap[selectedDispatchDeptId]) return;
    let active = true;
    listDepartmentFieldWorkers(selectedDispatchDeptId)
      .then((deptWorkers) => {
        if (active) {
          setAdminDeptWorkersMap((prev) => ({
            ...prev,
            [selectedDispatchDeptId]: deptWorkers,
          }));
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [adminDeptWorkersMap, isAdmin, selectedDispatchDeptId]);

  const awaitingVerification = useMemo(
    () => dispatches.filter((item) => item.status === 'completed'),
    [dispatches],
  );

  const activeFieldCount = useMemo(
    () =>
      dispatches.filter(
        (item) =>
          item.status === 'pending' ||
          item.status === 'dispatched' ||
          item.status === 'en_route' ||
          item.status === 'in_progress',
      ).length,
    [dispatches],
  );

  const resolvedCount = useMemo(
    () => dispatches.filter((item) => item.status === 'resolved').length,
    [dispatches],
  );

  const linkedComplaint = useMemo(() => {
    if (!selectedDispatch?.incidentId) return null;
    return (
      complaints.find(
        (item) => item.complaintId === selectedDispatch.incidentId,
      ) ?? null
    );
  }, [complaints, selectedDispatch]);

  const createDepartmentWorkers = isOfficer
    ? workers
    : (adminDeptWorkersMap[effectiveCreateDeptId] ?? []);

  const selectedDepartmentWorkers = isOfficer
    ? workers
    : (adminDeptWorkersMap[selectedDispatchDeptId] ?? []);

  const handleSelectRow = (dispatch: OperationalDispatch) => {
    setSelectedId(dispatch.dispatchId);
    setReassignWorkerUid(dispatch.assignedWorkerUid ?? '');
    setReassignUnit(dispatch.assignedUnit ?? '');
    setReviewNotes('');
    setActionError(null);
    setActionSuccess(null);
  };

  const handleCreateDispatch = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);
    setCreateSuccess(null);

    if (!effectiveCreateDeptId) {
      setCreateError('A valid departmentId is required to create a dispatch.');
      return;
    }

    setCreateBusy(true);
    try {
      const createdId = await createOperationalDispatch({
        title: createTitle,
        departmentId: effectiveCreateDeptId,
        priority: createPriority,
        assignedWorkerUid: createWorkerUid || null,
        ward: createWard || null,
        location: createLocation || null,
        assignedUnit: createUnit || null,
        notes: createNotes || null,
      });

      setCreateSuccess(`Created operational dispatch ${createdId}.`);
      setCreateTitle('');
      setCreatePriority('moderate');
      setCreateWorkerUid('');
      setCreateWard('');
      setCreateLocation('');
      setCreateUnit('');
      setCreateNotes('');
      setSelectedId(createdId);
    } catch (err) {
      setCreateError(getDispatchErrorMessage(err));
    } finally {
      setCreateBusy(false);
    }
  };

  const handleReassignWorker = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedDispatch) return;

    setActionError(null);
    setActionSuccess(null);

    if (!reassignWorkerUid) {
      setActionError('Select an active field worker in this department.');
      return;
    }

    setActionBusy(true);
    try {
      await assignDispatchWorker(
        {
          dispatchId: selectedDispatch.dispatchId,
          currentStatus: selectedDispatch.status,
          assignedWorkerUid: reassignWorkerUid,
          assignedUnit: reassignUnit || null,
        },
        selectedDispatch.departmentId,
      );
      const assignedName =
        workerLookup.get(reassignWorkerUid)?.fullName ?? reassignWorkerUid;
      setActionSuccess(
        `Assigned dispatch ${selectedDispatch.dispatchId} to ${assignedName}.`,
      );
    } catch (err) {
      setActionError(getDispatchErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleVerifyDecision = async (decision: 'verified' | 'rejected') => {
    if (!selectedDispatch) return;
    setActionError(null);
    setActionSuccess(null);
    setActionBusy(true);

    try {
      await verifyDispatchCompletion({
        dispatchId: selectedDispatch.dispatchId,
        currentStatus: selectedDispatch.status,
        decision,
        notes: reviewNotes || null,
      });

      if (decision === 'rejected') {
        setActionSuccess(
          `Returned dispatch ${selectedDispatch.dispatchId} to the assigned field worker for rework. Any linked complaint was not resolved.`,
        );
        setReviewNotes('');
        return;
      }

      if (!selectedDispatch.incidentId) {
        setActionSuccess(
          `Verified and resolved dispatch ${selectedDispatch.dispatchId}.`,
        );
        setReviewNotes('');
        return;
      }

      if (!linkedComplaint) {
        setActionSuccess(
          `Verified and resolved dispatch ${selectedDispatch.dispatchId}. Linked complaint ${selectedDispatch.incidentId} was not found in active complaints list—check Incidents & Complaints to confirm its status.`,
        );
        setReviewNotes('');
        return;
      }

      const steps = getComplaintResolutionStepsOnVerify(linkedComplaint.status);
      if (steps === null) {
        setActionSuccess(
          `Verified dispatch ${selectedDispatch.dispatchId}. Linked complaint ${linkedComplaint.complaintId} is currently "${COMPLAINT_STATUS_META[linkedComplaint.status].label}" and must first move through officer review/assignment before resolution.`,
        );
        setReviewNotes('');
        return;
      }

      try {
        for (const step of steps) {
          await updateComplaintStatus(linkedComplaint.complaintId, step);
        }
        setActionSuccess(
          `Verified dispatch ${selectedDispatch.dispatchId} and resolved linked complaint ${linkedComplaint.complaintId}.`,
        );
        setReviewNotes('');
      } catch (complaintErr) {
        setActionError(
          `Dispatch ${selectedDispatch.dispatchId} was verified as Resolved, but updating linked complaint ${linkedComplaint.complaintId} failed: ${getComplaintErrorMessage(complaintErr)}`,
        );
      }
    } catch (err) {
      setActionError(getDispatchErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleCancelDispatch = async () => {
    if (!selectedDispatch) return;
    if (
      !window.confirm(
        `Cancel operational dispatch "${selectedDispatch.title}" (${selectedDispatch.dispatchId})?`,
      )
    ) {
      return;
    }

    setActionError(null);
    setActionSuccess(null);
    setActionBusy(true);
    try {
      await cancelOperationalDispatch({
        dispatchId: selectedDispatch.dispatchId,
        currentStatus: selectedDispatch.status,
        notes: reviewNotes || null,
      });
      setActionSuccess(
        `Cancelled dispatch ${selectedDispatch.dispatchId}.`,
      );
      setReviewNotes('');
    } catch (err) {
      setActionError(getDispatchErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleSelectDispatch = (dispatchId: string) => {
    setSelectedId(dispatchId);
    setActionError(null);
    setActionSuccess(null);
    setWorkerActionError(null);
    setWorkerActionSuccess(null);
    setWorkerProgressNotes('');
    setWorkerCompletionNotes('');
  };

  const handleWorkerStatusAdvance = async (
    nextStatus: 'en_route' | 'in_progress',
  ) => {
    if (!selectedDispatch || scope !== 'field_worker') return;
    if (!isWorkerTransitionPermitted(selectedDispatch.status, nextStatus)) {
      setWorkerActionError(
        `Cannot transition from "${DISPATCH_STATUS_META[selectedDispatch.status].label}" to "${DISPATCH_STATUS_META[nextStatus].label}".`,
      );
      return;
    }

    const cleanNotes = workerProgressNotes.trim();
    if (cleanNotes.length > 2000) {
      setWorkerActionError('Progress notes must not exceed 2000 characters.');
      return;
    }

    setWorkerActionError(null);
    setWorkerActionSuccess(null);
    setWorkerBusy(true);
    try {
      await updateWorkerDispatchProgress({
        dispatchId: selectedDispatch.dispatchId,
        currentStatus: selectedDispatch.status,
        nextStatus,
        notes: cleanNotes || null,
      });
      setWorkerActionSuccess(
        nextStatus === 'en_route'
          ? `Started travel — dispatch ${selectedDispatch.dispatchId} is now En Route.`
          : `Started field work — dispatch ${selectedDispatch.dispatchId} is now In Progress.`,
      );
      setWorkerProgressNotes('');
    } catch (err) {
      setWorkerActionError(getDispatchErrorMessage(err));
    } finally {
      setWorkerBusy(false);
    }
  };

  const handleWorkerSaveNotes = async () => {
    if (!selectedDispatch || scope !== 'field_worker') return;
    if (
      selectedDispatch.status !== 'en_route' &&
      selectedDispatch.status !== 'in_progress'
    ) {
      setWorkerActionError(
        'Progress notes can only be updated while the dispatch is En Route or In Progress.',
      );
      return;
    }

    const cleanNotes = workerProgressNotes.trim();
    if (!cleanNotes) {
      setWorkerActionError('Enter progress notes before saving an update.');
      return;
    }
    if (cleanNotes.length > 2000) {
      setWorkerActionError('Progress notes must not exceed 2000 characters.');
      return;
    }

    setWorkerActionError(null);
    setWorkerActionSuccess(null);
    setWorkerBusy(true);
    try {
      await updateWorkerDispatchProgress({
        dispatchId: selectedDispatch.dispatchId,
        currentStatus: selectedDispatch.status,
        notes: cleanNotes,
      });
      setWorkerActionSuccess(
        `Updated progress notes for dispatch ${selectedDispatch.dispatchId}.`,
      );
      setWorkerProgressNotes('');
    } catch (err) {
      setWorkerActionError(getDispatchErrorMessage(err));
    } finally {
      setWorkerBusy(false);
    }
  };

  const handleWorkerSubmitCompletion = async (
    event: FormEvent<HTMLFormElement>,
  ) => {
    event.preventDefault();
    if (!selectedDispatch || scope !== 'field_worker') return;

    if (selectedDispatch.status !== 'in_progress') {
      setWorkerActionError(
        `Task must be "In Progress" before submitting completion (current status: "${DISPATCH_STATUS_META[selectedDispatch.status].label}").`,
      );
      return;
    }

    const cleanCompletion = workerCompletionNotes.trim();
    if (cleanCompletion.length < 5 || cleanCompletion.length > 2000) {
      setWorkerActionError(
        'Enter meaningful completion notes (between 5 and 2000 non-blank characters) describing the completed work.',
      );
      return;
    }

    const cleanProgressNotes = workerProgressNotes.trim();
    if (cleanProgressNotes.length > 2000) {
      setWorkerActionError('Progress notes must not exceed 2000 characters.');
      return;
    }

    setWorkerActionError(null);
    setWorkerActionSuccess(null);
    setWorkerBusy(true);
    try {
      await submitDispatchCompletion({
        dispatchId: selectedDispatch.dispatchId,
        currentStatus: selectedDispatch.status,
        completionNotes: cleanCompletion,
        notes: cleanProgressNotes || null,
      });
      setWorkerActionSuccess(
        `Submitted completion for dispatch ${selectedDispatch.dispatchId}. Status is now Awaiting Officer Verification.`,
      );
      setWorkerCompletionNotes('');
      setWorkerProgressNotes('');
    } catch (err) {
      setWorkerActionError(getDispatchErrorMessage(err));
    } finally {
      setWorkerBusy(false);
    }
  };

  const availableDepartments = useMemo(() => {
    const ids = new Set<string>();
    for (const item of dispatches) {
      if (item.departmentId) ids.add(item.departmentId);
    }
    return Array.from(ids).sort();
  }, [dispatches]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Field Operations &amp; Dispatch
            </h1>
            <SourceBadge
              label={
                scope === 'restricted' || Boolean(error)
                  ? 'UNAVAILABLE'
                  : 'LIVE DATABASE'
              }
            />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {isAdmin
              ? 'Cross-department operational dispatches & completion verification'
              : isOfficer
                ? `Department-scoped work orders & worker assignments${departmentId ? ` · Dept: ${departmentId}` : ''}`
                : `Live assigned field tasks for ${ROLE_LABELS[role]}${departmentId ? ` · Dept: ${departmentId}` : ''}`}
            {lastUpdatedAt
              ? ` · Last synced ${formatIstDateTime(lastUpdatedAt)}`
              : ''}
          </p>
        </div>

        {isOfficerOrAdmin ? (
          <button
            type="button"
            onClick={() => {
              setShowCreateForm((prev) => !prev);
              setCreateError(null);
              setCreateSuccess(null);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showCreateForm ? 'Close Dispatch Form' : 'New Operational Dispatch'}
          </button>
        ) : null}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
            aria-hidden="true"
          />
          <span>{error}</span>
        </div>
      ) : null}

      <section
        aria-label="Dispatch live summary metrics"
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Total Dispatches</p>
          <p className="mt-2 text-2xl font-bold text-slate-900">
            {loading ? '—' : dispatches.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            {scope === 'super_admin'
              ? 'All departments (Firestore)'
              : scope === 'department_officer'
                ? `Department ${departmentId ?? '—'}`
                : scope === 'field_worker'
                  ? 'Assigned to your UID'
                  : 'Access restricted'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Active Work Orders</p>
          <p className="mt-2 text-2xl font-bold text-indigo-700">
            {loading ? '—' : activeFieldCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Pending, Dispatched, En Route, In Progress
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Awaiting Verification
          </p>
          <p className="mt-2 text-2xl font-bold text-teal-700">
            {loading ? '—' : awaitingVerification.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Worker completed · Officer sign-off pending
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">
            Verified &amp; Resolved
          </p>
          <p className="mt-2 text-2xl font-bold text-emerald-700">
            {loading ? '—' : resolvedCount}
          </p>
          <p className="mt-1 text-[11px] text-slate-500">
            Confirmed in Firestore
          </p>
        </div>
      </section>

      {scope === 'restricted' ? (
        <PanelCard
          title="Field Operations Access Restricted"
          subtitle="Authorized field_worker, department_officer, or super_admin custom claims are required."
          sourceLabels={['UNAVAILABLE']}
        >
          <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
            <ShieldAlert
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Permission Denied</p>
              <p className="mt-1">
                Operational dispatches are restricted to active CityPulse municipal
                staff accounts. No dispatch records were fetched or simulated.
              </p>
            </div>
          </div>
        </PanelCard>
      ) : scope === 'field_worker' ? (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <PanelCard
              title={`My Assigned Field Dispatches (${filteredDispatches.length})`}
              subtitle={`Live operational tasks scoped strictly to department "${departmentId ?? '—'}" and your authenticated UID`}
              sourceLabels={error ? ['UNAVAILABLE'] : ['LIVE DATABASE']}
            >
              <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(event) => setSearchTerm(event.target.value)}
                    placeholder="Search assigned task ID, title, location, ward..."
                    aria-label="Search assigned field tasks"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-800 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                  />
                </div>

                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as 'all' | DispatchStatus)
                  }
                  aria-label="Filter assigned tasks by status"
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="all">All Statuses</option>
                  {DISPATCH_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {DISPATCH_STATUS_META[status].label}
                    </option>
                  ))}
                </select>
              </div>

              {loading ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  Loading your assigned dispatches from Firestore...
                </p>
              ) : error ? (
                <div className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800">
                  <ShieldAlert
                    className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">
                      Unable to Load Assigned Dispatches
                    </p>
                    <p className="mt-1">{error}</p>
                  </div>
                </div>
              ) : dispatches.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  No operational dispatches are currently assigned to your account.
                </p>
              ) : filteredDispatches.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  No assigned dispatches match the current search or status filter.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                    <caption className="sr-only">
                      Assigned field worker dispatches from Firestore
                    </caption>
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                        <th scope="col" className="py-2.5 pr-4">
                          Task &amp; ID
                        </th>
                        <th scope="col" className="py-2.5 pr-4">
                          Priority
                        </th>
                        <th scope="col" className="py-2.5 pr-4">
                          Location &amp; Unit
                        </th>
                        <th scope="col" className="py-2.5 pr-4">
                          Status
                        </th>
                        <th scope="col" className="py-2.5">
                          Updated
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredDispatches.map((task) => {
                        const isSelected =
                          selectedDispatch?.dispatchId === task.dispatchId;
                        const isRework =
                          task.status === 'in_progress' &&
                          task.verificationStatus === 'rejected';
                        return (
                          <tr
                            key={task.dispatchId}
                            onClick={() => handleSelectDispatch(task.dispatchId)}
                            className={`cursor-pointer transition-colors ${
                              isSelected
                                ? 'bg-indigo-50/70'
                                : 'hover:bg-slate-50/80'
                            }`}
                          >
                            <td className="py-3 pr-4">
                              <button
                                type="button"
                                onClick={() =>
                                  handleSelectDispatch(task.dispatchId)
                                }
                                className="text-left font-semibold text-slate-900 hover:text-indigo-700"
                              >
                                {task.title}
                              </button>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-500">
                                <span>{task.dispatchId}</span>
                                {task.incidentId ? (
                                  <span className="text-indigo-700">
                                    · Complaint {task.incidentId}
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="py-3 pr-4">
                              <DispatchPriorityBadge priority={task.priority} />
                            </td>
                            <td className="py-3 pr-4 text-slate-600">
                              <p>{task.location ?? '—'}</p>
                              <p className="text-[11px] text-slate-500">
                                {task.ward ? `${task.ward}` : 'No ward'}
                                {task.assignedUnit
                                  ? ` · Unit: ${task.assignedUnit}`
                                  : ''}
                              </p>
                            </td>
                            <td className="py-3 pr-4">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <DispatchStatusBadge status={task.status} />
                                {isRework ? (
                                  <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                    Rework Required
                                  </span>
                                ) : null}
                              </div>
                            </td>
                            <td className="py-3 text-slate-600">
                              {task.updatedAt
                                ? formatIstDateTime(task.updatedAt.toDate())
                                : 'Pending'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </PanelCard>
          </div>

          <PanelCard
            title="Task Execution & Progress"
            subtitle="Ordered workflow: Dispatched → En Route → In Progress → Completed"
            sourceLabels={error ? ['UNAVAILABLE'] : ['LIVE DATABASE']}
          >
            {selectedDispatch ? (
              <div className="space-y-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {selectedDispatch.title}
                    </h3>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {selectedDispatch.dispatchId}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <DispatchStatusBadge status={selectedDispatch.status} />
                    <DispatchPriorityBadge
                      priority={selectedDispatch.priority}
                    />
                  </div>
                </div>

                {selectedDispatch.status === 'in_progress' &&
                selectedDispatch.verificationStatus === 'rejected' ? (
                  <div
                    role="alert"
                    className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-900"
                  >
                    <p className="font-semibold">
                      Officer Requested Rework (Returned to In Progress)
                    </p>
                    <p className="mt-1 leading-relaxed text-rose-800">
                      Review the latest officer feedback in Dispatch Notes below,
                      complete any remaining field work, and submit updated
                      completion notes.
                    </p>
                  </div>
                ) : null}

                <dl className="space-y-1.5 border-t border-slate-100 pt-3">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Department</dt>
                    <dd className="font-mono font-medium text-slate-800">
                      {selectedDispatch.departmentId}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Location</dt>
                    <dd className="text-right font-medium text-slate-800">
                      {selectedDispatch.location ?? '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Ward</dt>
                    <dd className="font-medium text-slate-800">
                      {selectedDispatch.ward ?? '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Assigned Unit</dt>
                    <dd className="font-medium text-slate-800">
                      {selectedDispatch.assignedUnit ?? '—'}
                    </dd>
                  </div>
                  {selectedDispatch.incidentId ? (
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Linked Complaint ID</dt>
                      <dd className="font-mono font-medium text-slate-800">
                        {selectedDispatch.incidentId}
                      </dd>
                    </div>
                  ) : null}
                  {selectedDispatch.verificationStatus ? (
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Verification Status</dt>
                      <dd>
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${DISPATCH_VERIFICATION_META[selectedDispatch.verificationStatus].badgeClass}`}
                        >
                          {
                            DISPATCH_VERIFICATION_META[
                              selectedDispatch.verificationStatus
                            ].label
                          }
                        </span>
                      </dd>
                    </div>
                  ) : null}
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Created At</dt>
                    <dd className="text-slate-700">
                      {selectedDispatch.createdAt
                        ? formatIstDateTime(selectedDispatch.createdAt.toDate())
                        : 'Pending'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="text-slate-500">Last Updated</dt>
                    <dd className="text-slate-700">
                      {selectedDispatch.updatedAt
                        ? formatIstDateTime(selectedDispatch.updatedAt.toDate())
                        : 'Pending'}
                    </dd>
                  </div>
                  {selectedDispatch.completedAt ? (
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Completed At</dt>
                      <dd className="text-slate-700">
                        {formatIstDateTime(
                          selectedDispatch.completedAt.toDate(),
                        )}
                      </dd>
                    </div>
                  ) : null}
                  {selectedDispatch.verifiedAt ? (
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Verified At</dt>
                      <dd className="text-slate-700">
                        {formatIstDateTime(
                          selectedDispatch.verifiedAt.toDate(),
                        )}
                      </dd>
                    </div>
                  ) : null}
                </dl>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <p className="text-[11px] font-semibold text-slate-600 uppercase">
                    Dispatch / Field Notes
                  </p>
                  <p className="mt-1 whitespace-pre-wrap text-slate-800">
                    {selectedDispatch.notes ?? 'No dispatch notes recorded.'}
                  </p>
                </div>

                {workerActionSuccess ? (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-800"
                  >
                    <CheckCircle2
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                      aria-hidden="true"
                    />
                    <span>{workerActionSuccess}</span>
                  </div>
                ) : null}

                {workerActionError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800"
                  >
                    <AlertCircle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600"
                      aria-hidden="true"
                    />
                    <span>{workerActionError}</span>
                  </div>
                ) : null}

                {selectedDispatch.status === 'dispatched' ? (
                  <div className="space-y-3 border-t border-slate-100 pt-3">
                    <p className="font-semibold text-slate-800">
                      Step 1: Start Travel
                    </p>
                    <div>
                      <label
                        htmlFor="worker-progress-notes"
                        className="mb-1 block text-[11px] font-medium text-slate-700"
                      >
                        Field Progress Notes (Optional)
                      </label>
                      <textarea
                        id="worker-progress-notes"
                        rows={2}
                        maxLength={2000}
                        disabled={workerBusy}
                        value={workerProgressNotes}
                        onChange={(event) =>
                          setWorkerProgressNotes(event.target.value)
                        }
                        placeholder="Optional departure or route update..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={workerBusy}
                      onClick={() => void handleWorkerStatusAdvance('en_route')}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                      {workerBusy
                        ? 'Updating...'
                        : 'Start Travel (Dispatched → En Route)'}
                    </button>
                  </div>
                ) : selectedDispatch.status === 'en_route' ? (
                  <div className="space-y-3 border-t border-slate-100 pt-3">
                    <p className="font-semibold text-slate-800">
                      Step 2: Arrive &amp; Start Work
                    </p>
                    <div>
                      <label
                        htmlFor="worker-progress-notes"
                        className="mb-1 block text-[11px] font-medium text-slate-700"
                      >
                        Field Progress Notes (Optional)
                      </label>
                      <textarea
                        id="worker-progress-notes"
                        rows={2}
                        maxLength={2000}
                        disabled={workerBusy}
                        value={workerProgressNotes}
                        onChange={(event) =>
                          setWorkerProgressNotes(event.target.value)
                        }
                        placeholder="Optional arrival or site assessment note..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={workerBusy}
                      onClick={() =>
                        void handleWorkerStatusAdvance('in_progress')
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      {workerBusy
                        ? 'Updating...'
                        : 'Start Work (En Route → In Progress)'}
                    </button>
                    <button
                      type="button"
                      disabled={workerBusy || !workerProgressNotes.trim()}
                      onClick={() => void handleWorkerSaveNotes()}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                    >
                      Save Progress Note Only
                    </button>
                  </div>
                ) : selectedDispatch.status === 'in_progress' ? (
                  <div className="space-y-4 border-t border-slate-100 pt-3">
                    <div className="space-y-2">
                      <label
                        htmlFor="worker-progress-notes"
                        className="block text-[11px] font-semibold text-slate-700"
                      >
                        Ongoing Field Progress Notes (Optional)
                      </label>
                      <textarea
                        id="worker-progress-notes"
                        rows={2}
                        maxLength={2000}
                        disabled={workerBusy}
                        value={workerProgressNotes}
                        onChange={(event) =>
                          setWorkerProgressNotes(event.target.value)
                        }
                        placeholder="Record intermediate progress before task completion..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={workerBusy || !workerProgressNotes.trim()}
                        onClick={() => void handleWorkerSaveNotes()}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                      >
                        Save Progress Note Only
                      </button>
                    </div>

                    <form
                      onSubmit={(event) =>
                        void handleWorkerSubmitCompletion(event)
                      }
                      className="space-y-2.5 border-t border-slate-100 pt-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          htmlFor="worker-completion-notes"
                          className="font-semibold text-slate-900"
                        >
                          Step 3: Submit Task Completion *
                        </label>
                        <span className="text-[11px] text-slate-500">
                          {workerCompletionNotes.trim().length}/2000
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500">
                        Describe the repairs or action completed (minimum 5
                        non-blank characters). Once submitted, editing is locked
                        while awaiting officer verification.
                      </p>
                      <textarea
                        id="worker-completion-notes"
                        rows={3}
                        maxLength={2000}
                        disabled={workerBusy}
                        value={workerCompletionNotes}
                        onChange={(event) =>
                          setWorkerCompletionNotes(event.target.value)
                        }
                        placeholder="e.g. Replaced relay unit, tested all 4 signal phases, and confirmed normal timing."
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={
                          workerBusy ||
                          workerCompletionNotes.trim().length < 5
                        }
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3 py-2 font-semibold text-white hover:bg-teal-700 disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                        {workerBusy
                          ? 'Submitting Completion...'
                          : 'Submit Completion (In Progress → Completed)'}
                      </button>
                    </form>
                  </div>
                ) : selectedDispatch.status === 'completed' ? (
                  <div className="space-y-2.5 rounded-lg border border-teal-200 bg-teal-50 p-3 text-teal-900">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <Lock
                        className="h-3.5 w-3.5 text-teal-700"
                        aria-hidden="true"
                      />
                      <span>Awaiting Officer Verification (Read-Only)</span>
                    </div>
                    <p className="text-[11px] text-teal-800">
                      Completion is locked and cannot be edited or resubmitted
                      unless a department officer rejects the work and returns
                      it to In Progress.
                    </p>
                    <div className="rounded border border-teal-200 bg-white/80 p-2 text-slate-800">
                      <p className="text-[11px] font-semibold text-teal-900 uppercase">
                        Submitted Completion Notes
                      </p>
                      <p className="mt-1 whitespace-pre-wrap">
                        {selectedDispatch.completionNotes ?? '—'}
                      </p>
                    </div>
                  </div>
                ) : selectedDispatch.status === 'resolved' ? (
                  <div className="space-y-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900">
                    <p className="font-semibold">
                      Verified &amp; Resolved by Officer
                    </p>
                    {selectedDispatch.completionNotes ? (
                      <p className="whitespace-pre-wrap text-emerald-800">
                        {selectedDispatch.completionNotes}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-600">
                    Worker progress updates are unavailable while status is{' '}
                    <span className="font-semibold text-slate-800">
                      {DISPATCH_STATUS_META[selectedDispatch.status].label}
                    </span>
                    .
                  </p>
                )}
              </div>
            ) : (
              <p className="py-10 text-center text-xs text-slate-500">
                {loading
                  ? 'Loading assigned dispatch...'
                  : 'Select an assigned task from the table to view details and submit field progress.'}
              </p>
            )}
          </PanelCard>
        </div>
      ) : (
        <>
          {showCreateForm && isOfficerOrAdmin ? (
            <PanelCard
              title="Create Operational Dispatch"
              subtitle={
                isOfficer
                  ? `Creating in locked department "${departmentId ?? '—'}"`
                  : 'Select an active Vijayawada department and optionally assign an active field worker'
              }
              sourceLabels={['LIVE DATABASE']}
            >
              <form onSubmit={(e) => void handleCreateDispatch(e)} className="space-y-4 text-xs">
                {adminDeptError ? (
                  <p role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-amber-800">
                    Unable to load department list: {adminDeptError}
                  </p>
                ) : null}

                {createError ? (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                    <span>{createError}</span>
                  </div>
                ) : null}

                {createSuccess ? (
                  <div
                    role="status"
                    className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-900"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>{createSuccess}</span>
                  </div>
                ) : null}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="create-dispatch-title"
                      className="mb-1 block font-medium text-slate-700"
                    >
                      Task Title <span className="text-rose-600">*</span>
                    </label>
                    <input
                      id="create-dispatch-title"
                      type="text"
                      required
                      minLength={2}
                      maxLength={160}
                      value={createTitle}
                      onChange={(e) => setCreateTitle(e.target.value)}
                      placeholder="Inspect arterial drainage valve or junction controller"
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="create-dispatch-priority"
                      className="mb-1 block font-medium text-slate-700"
                    >
                      Priority
                    </label>
                    <select
                      id="create-dispatch-priority"
                      value={createPriority}
                      onChange={(e) =>
                        setCreatePriority(e.target.value as DispatchPriority)
                      }
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-slate-800 focus:border-indigo-600 focus:outline-none"
                    >
                      {DISPATCH_PRIORITIES.map((priority) => (
                        <option key={priority} value={priority}>
                          {DISPATCH_PRIORITY_META[priority].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {isAdmin ? (
                    <div>
                      <label
                        htmlFor="create-dispatch-dept"
                        className="mb-1 block font-medium text-slate-700"
                      >
                        Department <span className="text-rose-600">*</span>
                      </label>
                      <select
                        id="create-dispatch-dept"
                        value={effectiveCreateDeptId}
                        onChange={(e) => {
                          setCreateDepartmentId(e.target.value);
                          setCreateWorkerUid('');
                        }}
                        className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-slate-800 focus:border-indigo-600 focus:outline-none"
                      >
                        {adminDepartments.length === 0 ? (
                          <option value="">No active departments</option>
                        ) : (
                          adminDepartments.map((dept) => (
                            <option key={dept.departmentId} value={dept.departmentId}>
                              {dept.name} ({dept.departmentId})
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="create-dispatch-worker"
                      className="mb-1 block font-medium text-slate-700"
                    >
                      Assign Field Worker (optional)
                    </label>
                    <select
                      id="create-dispatch-worker"
                      value={createWorkerUid}
                      onChange={(e) => setCreateWorkerUid(e.target.value)}
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-slate-800 focus:border-indigo-600 focus:outline-none"
                    >
                      <option value="">Unassigned (Pending Assignment)</option>
                      {createDepartmentWorkers.map((worker) => (
                        <option key={worker.uid} value={worker.uid}>
                          {worker.fullName} ({worker.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="create-dispatch-location"
                      className="mb-1 block font-medium text-slate-700"
                    >
                      Location
                    </label>
                    <input
                      id="create-dispatch-location"
                      type="text"
                      maxLength={200}
                      value={createLocation}
                      onChange={(e) => setCreateLocation(e.target.value)}
                      placeholder="Benz Circle, MG Road, Vijayawada"
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="create-dispatch-ward"
                      className="mb-1 block font-medium text-slate-700"
                    >
                      Ward
                    </label>
                    <input
                      id="create-dispatch-ward"
                      type="text"
                      maxLength={80}
                      value={createWard}
                      onChange={(e) => setCreateWard(e.target.value)}
                      placeholder="Ward 24"
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="create-dispatch-unit"
                      className="mb-1 block font-medium text-slate-700"
                    >
                      Unit / Crew Code
                    </label>
                    <input
                      id="create-dispatch-unit"
                      type="text"
                      maxLength={80}
                      value={createUnit}
                      onChange={(e) => setCreateUnit(e.target.value)}
                      placeholder="VMC-TRF-04"
                      className="h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-slate-900 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-3">
                    <label
                      htmlFor="create-dispatch-notes"
                      className="mb-1 block font-medium text-slate-700"
                    >
                      Initial Officer Instructions
                    </label>
                    <textarea
                      id="create-dispatch-notes"
                      rows={2}
                      maxLength={2000}
                      value={createNotes}
                      onChange={(e) => setCreateNotes(e.target.value)}
                      placeholder="Dispatch instructions for the assigned field crew..."
                      className="w-full rounded-lg border border-slate-300 bg-white p-2.5 text-slate-900 focus:border-indigo-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="submit"
                    disabled={createBusy}
                    className="rounded-lg bg-indigo-600 px-4 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {createBusy ? 'Creating dispatch...' : 'Create Dispatch'}
                  </button>
                </div>
              </form>
            </PanelCard>
          ) : null}

          <PanelCard
            title={`Completed Dispatches Awaiting Verification (${awaitingVerification.length})`}
            subtitle="Review worker completionNotes and completedAt timestamps before resolving or requesting rework"
            sourceLabels={error ? ['UNAVAILABLE'] : ['LIVE DATABASE']}
          >
            {loading ? (
              <p className="py-4 text-center text-xs text-slate-500">
                Checking completed dispatches...
              </p>
            ) : awaitingVerification.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No completed dispatches are awaiting verification right now.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {awaitingVerification.map((item) => {
                  const workerName = item.assignedWorkerUid
                    ? (workerLookup.get(item.assignedWorkerUid)?.fullName ??
                      item.assignedWorkerUid)
                    : 'Unassigned';
                  const isCurrent =
                    selectedDispatch?.dispatchId === item.dispatchId;
                  return (
                    <div
                      key={item.dispatchId}
                      className={`rounded-xl border p-4 text-xs transition-colors ${
                        isCurrent
                          ? 'border-indigo-500 bg-indigo-50/40'
                          : 'border-slate-200 bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {item.title}
                          </p>
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                            {item.dispatchId} · Dept: {item.departmentId}
                            {item.incidentId ? ` · Complaint: ${item.incidentId}` : ''}
                          </p>
                        </div>
                        <DispatchStatusBadge status={item.status} />
                      </div>

                      <p className="mt-2 rounded-lg border border-slate-200 bg-white p-2.5 text-slate-700">
                        <span className="font-semibold text-slate-900">
                          Completion Notes:
                        </span>{' '}
                        {item.completionNotes ?? '—'}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                        <span>
                          Worker: <span className="font-medium text-slate-800">{workerName}</span>
                        </span>
                        <span>
                          Completed:{' '}
                          {item.completedAt
                            ? formatIstDateTime(item.completedAt.toDate())
                            : 'Pending'}
                        </span>
                      </div>

                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => handleSelectRow(item)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-50"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5" aria-hidden="true" />
                          Inspect &amp; Verify
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </PanelCard>

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <PanelCard
                title={`Operational Dispatches (${filteredDispatches.length})`}
                subtitle={
                  isAdmin
                    ? 'Citywide dispatches across all departments'
                    : `Live work orders scoped to department "${departmentId ?? '—'}"`
                }
                sourceLabels={error ? ['UNAVAILABLE'] : ['LIVE DATABASE']}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="dispatch-search" className="sr-only">
                      Search dispatches
                    </label>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="dispatch-search"
                        type="search"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Search ID, title, worker..."
                        className="h-8 rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <label htmlFor="dispatch-status-filter" className="sr-only">
                      Filter by status
                    </label>
                    <select
                      id="dispatch-status-filter"
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as 'all' | DispatchStatus)
                      }
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="all">All Statuses</option>
                      {DISPATCH_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {DISPATCH_STATUS_META[status].label}
                        </option>
                      ))}
                    </select>

                    {isAdmin ? (
                      <>
                        <label htmlFor="dispatch-dept-filter" className="sr-only">
                          Filter by department
                        </label>
                        <select
                          id="dispatch-dept-filter"
                          value={departmentFilter}
                          onChange={(e) => setDepartmentFilter(e.target.value)}
                          className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="all">All Departments</option>
                          {availableDepartments.map((dept) => (
                            <option key={dept} value={dept}>
                              {dept}
                            </option>
                          ))}
                        </select>
                      </>
                    ) : null}
                  </div>
                }
              >
                {loading ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    Syncing live dispatches from Firestore...
                  </p>
                ) : filteredDispatches.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    {dispatches.length === 0
                      ? 'No operational dispatches recorded in Firestore yet.'
                      : 'No dispatches match your current search or filters.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                      <caption className="sr-only">
                        Live operational dispatches from Firestore
                      </caption>
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                          <th scope="col" className="py-2.5 pr-4">Work Order</th>
                          <th scope="col" className="py-2.5 pr-4">Priority</th>
                          <th scope="col" className="py-2.5 pr-4">Location / Ward</th>
                          <th scope="col" className="py-2.5 pr-4">Assigned Worker</th>
                          <th scope="col" className="py-2.5 pr-4">Status</th>
                          <th scope="col" className="py-2.5">Updated</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredDispatches.map((order) => {
                          const isSelected =
                            selectedDispatch?.dispatchId === order.dispatchId;
                          const workerLabel = order.assignedWorkerUid
                            ? (workerLookup.get(order.assignedWorkerUid)?.fullName ??
                              order.assignedWorkerUid)
                            : 'Unassigned';
                          return (
                            <tr
                              key={order.dispatchId}
                              className={
                                isSelected
                                  ? 'bg-indigo-50/60'
                                  : 'hover:bg-slate-50/70'
                              }
                            >
                              <td className="py-3 pr-4">
                                <button
                                  type="button"
                                  onClick={() => handleSelectRow(order)}
                                  className="text-left font-semibold text-slate-900 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                                >
                                  {order.title}
                                </button>
                                <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                  {order.dispatchId}
                                  {isAdmin ? ` · ${order.departmentId}` : ''}
                                  {order.incidentId
                                    ? ` · Complaint ${order.incidentId.slice(0, 8)}`
                                    : ''}
                                </p>
                              </td>
                              <td className="py-3 pr-4">
                                <DispatchPriorityBadge priority={order.priority} />
                              </td>
                              <td className="py-3 pr-4 text-slate-600">
                                {order.location ?? '—'}
                                {order.ward ? ` · ${order.ward}` : ''}
                              </td>
                              <td className="py-3 pr-4 text-slate-700">
                                {workerLabel}
                              </td>
                              <td className="py-3 pr-4">
                                <DispatchStatusBadge status={order.status} />
                              </td>
                              <td className="py-3 text-slate-600">
                                {order.updatedAt
                                  ? formatIstDateTime(order.updatedAt.toDate())
                                  : 'Pending'}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </PanelCard>
            </div>

            <PanelCard
              title="Dispatch Inspector & Officer Controls"
              subtitle="Assignment, reassignment, completion verification, and cancellation"
              sourceLabels={error ? ['UNAVAILABLE'] : ['LIVE DATABASE']}
            >
              {selectedDispatch ? (
                <div className="space-y-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {selectedDispatch.title}
                      </h3>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        ID: {selectedDispatch.dispatchId}
                      </p>
                    </div>
                    <DispatchStatusBadge status={selectedDispatch.status} />
                  </div>

                  <dl className="space-y-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Department</dt>
                      <dd className="font-mono font-semibold text-slate-900">
                        {selectedDispatch.departmentId}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Priority</dt>
                      <dd>
                        <DispatchPriorityBadge priority={selectedDispatch.priority} />
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Assigned Worker</dt>
                      <dd className="font-medium text-slate-900">
                        {selectedDispatch.assignedWorkerUid
                          ? (workerLookup.get(selectedDispatch.assignedWorkerUid)
                              ?.fullName ?? selectedDispatch.assignedWorkerUid)
                          : 'Unassigned'}
                      </dd>
                    </div>
                    {selectedDispatch.assignedUnit ? (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-slate-500">Unit</dt>
                        <dd className="font-mono text-slate-800">
                          {selectedDispatch.assignedUnit}
                        </dd>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Location / Ward</dt>
                      <dd className="text-right text-slate-800">
                        {selectedDispatch.location ?? '—'}
                        {selectedDispatch.ward ? ` · ${selectedDispatch.ward}` : ''}
                      </dd>
                    </div>
                    {selectedDispatch.incidentId ? (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-slate-500">Linked Complaint</dt>
                        <dd className="text-right">
                          <Link
                            to="/incidents"
                            className="font-mono font-semibold text-indigo-700 hover:underline"
                          >
                            {selectedDispatch.incidentId}
                          </Link>
                          {linkedComplaint ? (
                            <span className="ml-1.5 text-[11px] text-slate-500">
                              ({COMPLAINT_STATUS_META[linkedComplaint.status].label})
                            </span>
                          ) : null}
                        </dd>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Created At</dt>
                      <dd className="text-slate-700">
                        {selectedDispatch.createdAt
                          ? formatIstDateTime(selectedDispatch.createdAt.toDate())
                          : 'Pending'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Updated At</dt>
                      <dd className="text-slate-700">
                        {selectedDispatch.updatedAt
                          ? formatIstDateTime(selectedDispatch.updatedAt.toDate())
                          : 'Pending'}
                      </dd>
                    </div>
                  </dl>

                  {selectedDispatch.notes ? (
                    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-slate-700">
                      <p className="font-semibold text-slate-900">Dispatch Notes</p>
                      <p className="mt-1 leading-relaxed">{selectedDispatch.notes}</p>
                    </div>
                  ) : null}

                  {selectedDispatch.completionNotes ||
                  selectedDispatch.completedAt ||
                  selectedDispatch.verificationStatus ? (
                    <div className="space-y-2 rounded-lg border border-teal-200 bg-teal-50/50 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">
                          Completion &amp; Verification
                        </span>
                        {selectedDispatch.verificationStatus ? (
                          <span
                            className={`rounded border px-2 py-0.5 text-[11px] font-semibold ${DISPATCH_VERIFICATION_META[selectedDispatch.verificationStatus].badgeClass}`}
                          >
                            {
                              DISPATCH_VERIFICATION_META[
                                selectedDispatch.verificationStatus
                              ].label
                            }
                          </span>
                        ) : null}
                      </div>
                      {selectedDispatch.completionNotes ? (
                        <p className="leading-relaxed text-slate-800">
                          {selectedDispatch.completionNotes}
                        </p>
                      ) : null}
                      {selectedDispatch.completedAt ? (
                        <p className="text-[11px] text-slate-600">
                          Completed:{' '}
                          {formatIstDateTime(
                            selectedDispatch.completedAt.toDate(),
                          )}
                        </p>
                      ) : null}
                      {selectedDispatch.verifiedByUid ? (
                        <p className="text-[11px] text-slate-600">
                          Reviewed by{' '}
                          <span className="font-mono">
                            {selectedDispatch.verifiedByUid}
                          </span>
                          {selectedDispatch.verifiedAt
                            ? ` · ${formatIstDateTime(selectedDispatch.verifiedAt.toDate())}`
                            : ''}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {actionSuccess ? (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-900"
                    >
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                      <span>{actionSuccess}</span>
                    </div>
                  ) : null}

                  {actionError ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                      <span>{actionError}</span>
                    </div>
                  ) : null}

                  {selectedDispatch.status === 'completed' ? (
                    <div className="space-y-3 border-t border-slate-100 pt-3">
                      <p className="font-semibold text-slate-900">
                        Officer Completion Review
                      </p>
                      <div>
                        <label
                          htmlFor="officer-review-notes"
                          className="mb-1 block text-slate-600"
                        >
                          Review Notes (optional)
                        </label>
                        <textarea
                          id="officer-review-notes"
                          rows={2}
                          maxLength={2000}
                          value={reviewNotes}
                          onChange={(e) => setReviewNotes(e.target.value)}
                          placeholder="Verification summary or reason for rework..."
                          className="w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900 focus:border-indigo-600 focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleVerifyDecision('verified')}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Verify &amp; Resolve
                        </button>
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleVerifyDecision('rejected')}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          Reject for Rework
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {selectedDispatch.status !== 'completed' &&
                  selectedDispatch.status !== 'resolved' &&
                  selectedDispatch.status !== 'cancelled' ? (
                    <div className="space-y-3 border-t border-slate-100 pt-3">
                      <form
                        onSubmit={(e) => void handleReassignWorker(e)}
                        className="space-y-2.5"
                      >
                        <p className="font-semibold text-slate-900">
                          Assign / Reassign Field Worker
                        </p>
                        <div>
                          <label
                            htmlFor="reassign-worker-select"
                            className="mb-1 block text-slate-600"
                          >
                            Active Worker in {selectedDispatch.departmentId}
                          </label>
                          <select
                            id="reassign-worker-select"
                            value={reassignWorkerUid}
                            onChange={(e) => setReassignWorkerUid(e.target.value)}
                            className="h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-slate-800 focus:border-indigo-600 focus:outline-none"
                          >
                            <option value="">Select active field worker...</option>
                            {selectedDepartmentWorkers.map((worker) => (
                              <option key={worker.uid} value={worker.uid}>
                                {worker.fullName} ({worker.email})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label
                            htmlFor="reassign-unit-input"
                            className="mb-1 block text-slate-600"
                          >
                            Assigned Unit (optional)
                          </label>
                          <input
                            id="reassign-unit-input"
                            type="text"
                            maxLength={80}
                            value={reassignUnit}
                            onChange={(e) => setReassignUnit(e.target.value)}
                            placeholder="VMC-TRF-04"
                            className="h-8 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-slate-900 focus:border-indigo-600 focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="submit"
                            disabled={actionBusy}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                          >
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            {selectedDispatch.assignedWorkerUid
                              ? 'Reassign Worker'
                              : 'Assign & Dispatch'}
                          </button>
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() => void handleCancelDispatch()}
                            className="rounded-lg border border-rose-200 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                          >
                            Cancel Dispatch
                          </button>
                        </div>
                      </form>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-slate-500">
                  Select a dispatch work order to inspect details, assign workers,
                  or verify completion.
                </p>
              )}
            </PanelCard>
          </div>

          {isOfficer ? (
            <PanelCard
              title={`Active Field Workers in Department (${workers.length})`}
              subtitle={`Live active field_worker profiles scoped to "${departmentId ?? '—'}"`}
              sourceLabels={workersError ? ['UNAVAILABLE'] : ['LIVE DATABASE']}
            >
              {workersError ? (
                <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
                  {workersError}
                </p>
              ) : workersLoading ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  Loading active department field workers from Firestore...
                </p>
              ) : workers.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500">
                  No active field_worker accounts found in department &quot;{departmentId ?? '—'}&quot;.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {workers.map((worker) => {
                    const activeLoad = dispatches.filter(
                      (item) =>
                        item.assignedWorkerUid === worker.uid &&
                        item.status !== 'resolved' &&
                        item.status !== 'cancelled',
                    ).length;
                    return (
                      <div
                        key={worker.uid}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
                            <Users className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                            {worker.fullName}
                          </span>
                          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                            Active
                          </span>
                        </div>
                        <p className="mt-1 truncate text-slate-600">
                          {worker.email}
                        </p>
                        <p className="mt-0.5 text-slate-500">{worker.phone}</p>
                        <p className="mt-2 font-medium text-indigo-700">
                          {activeLoad} active assigned dispatch(es)
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </PanelCard>
          ) : null}
        </>
      )}
    </div>
  );
}
