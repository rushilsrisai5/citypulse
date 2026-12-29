import {
  AlertCircle,
  Bot,
  CheckCircle2,
  FilePlus2,
  MapPin,
  Search,
  ShieldAlert,
  Sparkles,
  Trash2,
  Truck,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { IncidentStatisticsChartCard } from '../components/dashboard/DashboardCharts';
import { PanelCard, SourceBadge } from '../components/ui/PanelCard';
import { runOfficerComplaintSummary } from '../features/ai/cityAiService';
import type {
  AiInferenceResult,
  OfficerComplaintSummaryResult,
} from '../features/ai/types';
import { useAuth } from '../features/authentication/useAuth';
import {
  deleteCitizenComplaint,
  getComplaintErrorMessage,
  updateComplaintStatus,
} from '../features/complaints/complaintService';
import {
  ALL_COMPLAINT_STATUSES,
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUS_META,
  OFFICER_ALLOWED_TRANSITIONS,
  type CitizenComplaint,
  type ComplaintCategory,
  type ComplaintStatus,
} from '../features/complaints/types';
import { useLiveComplaints } from '../features/complaints/useLiveComplaints';
import {
  assignDispatchWorker,
  createOperationalDispatch,
  getDispatchErrorMessage,
  listActiveDepartments,
  listDepartmentFieldWorkers,
  type ActiveDepartmentSummary,
} from '../features/dispatches/dispatchService';
import {
  findActiveLinkedDispatch,
  isComplaintEligibleForDispatch,
} from '../features/dispatches/dispatchUtils';
import {
  DISPATCH_PRIORITIES,
  DISPATCH_PRIORITY_META,
  DISPATCH_STATUS_META,
  type DepartmentFieldWorker,
  type DispatchPriority,
  type DispatchStatus,
  type OperationalDispatch,
} from '../features/dispatches/types';
import { useLiveDispatches } from '../features/dispatches/useLiveDispatches';
import { formatIstDateTime } from '../utils/formatters';

function StatusBadge({ status }: { status: ComplaintStatus }) {
  const meta = COMPLAINT_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

function DispatchStatusBadge({ status }: { status: DispatchStatus }) {
  const meta = DISPATCH_STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${meta.badgeClass}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} aria-hidden="true" />
      {meta.label}
    </span>
  );
}

export function IncidentsComplaintsPage() {
  const { user, role, departmentId, accountStatus } = useAuth();
  const { complaints, loading, error, lastUpdatedAt, scope } = useLiveComplaints();
  const {
    dispatches,
    workers: officerWorkers,
    loading: dispatchesLoading,
    workersLoading: officerWorkersLoading,
    error: dispatchError,
    workersError: officerWorkersError,
  } = useLiveDispatches();

  const [queryText, setQueryText] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ComplaintCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ComplaintStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [actionBusy, setActionBusy] = useState(false);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [activeDepartments, setActiveDepartments] = useState<ActiveDepartmentSummary[]>([]);
  const [departmentsError, setDepartmentsError] = useState<string | null>(null);
  const [adminSelectedDeptId, setAdminSelectedDeptId] = useState('');
  const [adminDeptWorkers, setAdminDeptWorkers] = useState<DepartmentFieldWorker[]>([]);
  const [adminWorkersLoading, setAdminWorkersLoading] = useState(false);
  const [adminWorkersError, setAdminWorkersError] = useState<string | null>(null);

  const [assignPriority, setAssignPriority] = useState<DispatchPriority>('moderate');
  const [assignWorkerUid, setAssignWorkerUid] = useState('');
  const [assignUnit, setAssignUnit] = useState('');
  const [assignNotes, setAssignNotes] = useState('');
  const [reassignWorkerUid, setReassignWorkerUid] = useState('');
  const [reassignUnit, setReassignUnit] = useState('');
  const [dispatchBusy, setDispatchBusy] = useState(false);
  const [dispatchSuccess, setDispatchSuccess] = useState<string | null>(null);
  const [dispatchActionError, setDispatchActionError] = useState<string | null>(null);

  const [aiBriefBusy, setAiBriefBusy] = useState(false);
  const [aiBriefError, setAiBriefError] = useState<string | null>(null);
  const [aiBriefResult, setAiBriefResult] =
    useState<AiInferenceResult<OfficerComplaintSummaryResult> | null>(null);

  const canTriage = role === 'department_officer' || role === 'super_admin';
  const canDelete = role === 'super_admin';

  useEffect(() => {
    if (role !== 'super_admin') {
      return;
    }
    let active = true;
    listActiveDepartments()
      .then((list) => {
        if (!active) return;
        setActiveDepartments(list);
        setDepartmentsError(null);
        setAdminSelectedDeptId((prev) => prev || list[0]?.departmentId || '');
      })
      .catch((err) => {
        if (!active) return;
        setDepartmentsError(getDispatchErrorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [role]);

  const filteredComplaints = useMemo(() => {
    const normalized = queryText.trim().toLowerCase();
    return complaints.filter((item) => {
      const matchesCategory = categoryFilter === 'all' || item.category === categoryFilter;
      const matchesStatus = statusFilter === 'all' || item.status === statusFilter;
      const matchesQuery =
        !normalized ||
        item.title.toLowerCase().includes(normalized) ||
        item.location.toLowerCase().includes(normalized) ||
        item.citizenName.toLowerCase().includes(normalized) ||
        item.complaintId.toLowerCase().includes(normalized);
      return matchesCategory && matchesStatus && matchesQuery;
    });
  }, [complaints, queryText, categoryFilter, statusFilter]);

  const selectedComplaint: CitizenComplaint | null = useMemo(() => {
    if (filteredComplaints.length === 0) return null;
    return (
      filteredComplaints.find((item) => item.complaintId === selectedId) ??
      filteredComplaints[0]
    );
  }, [filteredComplaints, selectedId]);

  const linkedDispatch: OperationalDispatch | null = useMemo(() => {
    if (!canTriage || !selectedComplaint) return null;
    return findActiveLinkedDispatch(dispatches, selectedComplaint.complaintId);
  }, [canTriage, dispatches, selectedComplaint]);

  const effectiveDispatchDeptId =
    role === 'super_admin'
      ? linkedDispatch?.departmentId ?? adminSelectedDeptId
      : departmentId ?? '';

  useEffect(() => {
    if (role !== 'super_admin' || !effectiveDispatchDeptId.trim()) {
      return;
    }
    let active = true;
    listDepartmentFieldWorkers(effectiveDispatchDeptId)
      .then((list) => {
        if (!active) return;
        setAdminDeptWorkers(list);
        setAdminWorkersError(null);
        setAdminWorkersLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setAdminDeptWorkers([]);
        setAdminWorkersError(getDispatchErrorMessage(err));
        setAdminWorkersLoading(false);
      });
    return () => {
      active = false;
    };
  }, [role, effectiveDispatchDeptId]);

  const availableWorkers =
    role === 'super_admin' ? adminDeptWorkers : officerWorkers;
  const availableWorkersLoading =
    role === 'super_admin' ? adminWorkersLoading : officerWorkersLoading;
  const availableWorkersError =
    role === 'super_admin' ? adminWorkersError : officerWorkersError;

  const workerByUid = useMemo(() => {
    const map = new Map<string, DepartmentFieldWorker>();
    for (const worker of availableWorkers) {
      map.set(worker.uid, worker);
    }
    return map;
  }, [availableWorkers]);

  const handleTransition = async (complaintId: string, nextStatus: ComplaintStatus) => {
    setActionBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await updateComplaintStatus(complaintId, nextStatus);
      setActionSuccess(
        `Updated complaint ${complaintId} to "${COMPLAINT_STATUS_META[nextStatus].label}".`,
      );
    } catch (err) {
      setActionError(getComplaintErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async (complaintId: string) => {
    if (!window.confirm(`Permanently delete complaint ${complaintId}?`)) {
      return;
    }
    setActionBusy(true);
    setActionError(null);
    setActionSuccess(null);
    try {
      await deleteCitizenComplaint(complaintId);
      setActionSuccess(`Deleted complaint ${complaintId}.`);
      setSelectedId(null);
    } catch (err) {
      setActionError(getComplaintErrorMessage(err));
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateLinkedDispatch = async (complaint: CitizenComplaint) => {
    setDispatchActionError(null);
    setDispatchSuccess(null);

    const existing = findActiveLinkedDispatch(dispatches, complaint.complaintId);
    if (existing) {
      setDispatchActionError(
        `Dispatch ${existing.dispatchId} is already active for this complaint. Use reassignment instead of creating a duplicate dispatch.`,
      );
      return;
    }

    if (!isComplaintEligibleForDispatch(complaint.status)) {
      setDispatchActionError(
        `Complaints with status "${COMPLAINT_STATUS_META[complaint.status].label}" cannot be assigned to a field worker.`,
      );
      return;
    }

    if (!effectiveDispatchDeptId.trim()) {
      setDispatchActionError('Select a department before creating a dispatch.');
      return;
    }

    if (!assignWorkerUid.trim()) {
      setDispatchActionError('Select an active field worker in the target department.');
      return;
    }

    setDispatchBusy(true);
    try {
      const dispatchId = await createOperationalDispatch({
        title: complaint.title,
        departmentId: effectiveDispatchDeptId,
        priority: assignPriority,
        assignedWorkerUid: assignWorkerUid,
        incidentId: complaint.complaintId,
        location: complaint.location,
        assignedUnit: assignUnit.trim() || null,
        notes: assignNotes.trim() || null,
      });

      const workerName =
        workerByUid.get(assignWorkerUid)?.fullName || assignWorkerUid;

      if (complaint.status === 'in_review') {
        try {
          await updateComplaintStatus(complaint.complaintId, 'assigned');
          setDispatchSuccess(
            `Created dispatch ${dispatchId} for ${workerName} and updated complaint ${complaint.complaintId} to "Assigned".`,
          );
        } catch (complaintErr) {
          setDispatchSuccess(
            `Created dispatch ${dispatchId} for ${workerName}.`,
          );
          setDispatchActionError(
            `Dispatch saved, but updating complaint status to "Assigned" failed: ${getComplaintErrorMessage(complaintErr)}`,
          );
        }
      } else {
        setDispatchSuccess(
          `Created dispatch ${dispatchId} for ${workerName} (complaint remains "${COMPLAINT_STATUS_META[complaint.status].label}").`,
        );
      }

      setAssignWorkerUid('');
      setAssignUnit('');
      setAssignNotes('');
    } catch (err) {
      setDispatchActionError(getDispatchErrorMessage(err));
    } finally {
      setDispatchBusy(false);
    }
  };

  const handleReassignLinkedDispatch = async (dispatchItem: OperationalDispatch) => {
    setDispatchActionError(null);
    setDispatchSuccess(null);

    if (!reassignWorkerUid.trim()) {
      setDispatchActionError('Select an active field worker to reassign this dispatch.');
      return;
    }

    setDispatchBusy(true);
    try {
      await assignDispatchWorker(
        {
          dispatchId: dispatchItem.dispatchId,
          currentStatus: dispatchItem.status,
          assignedWorkerUid: reassignWorkerUid,
          assignedUnit: reassignUnit.trim() || dispatchItem.assignedUnit,
        },
        dispatchItem.departmentId,
      );
      const workerName =
        workerByUid.get(reassignWorkerUid)?.fullName || reassignWorkerUid;
      setDispatchSuccess(
        `Reassigned dispatch ${dispatchItem.dispatchId} to ${workerName}.`,
      );
      setReassignWorkerUid('');
      setReassignUnit('');
    } catch (err) {
      setDispatchActionError(getDispatchErrorMessage(err));
    } finally {
      setDispatchBusy(false);
    }
  };

  const availableTransitions: readonly ComplaintStatus[] = selectedComplaint
    ? role === 'super_admin'
      ? ALL_COMPLAINT_STATUSES.filter((status) => status !== selectedComplaint.status)
      : OFFICER_ALLOWED_TRANSITIONS[selectedComplaint.status]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Incidents &amp; Complaints
            </h1>
            {scope === 'restricted' ? (
              <SourceBadge label="UNAVAILABLE" />
            ) : (
              <>
                <SourceBadge label="LIVE DATABASE" />
                <SourceBadge label="USER REPORTED" />
              </>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {scope === 'citywide'
              ? 'Live citywide citizen complaints & officer review workflow across Vijayawada.'
              : scope === 'citizen_own'
                ? 'Live complaints submitted by your account (citywide triage queue is restricted to municipal officers).'
                : 'Direct complaint access is restricted for field worker accounts by Firestore security policy.'}
            {lastUpdatedAt ? ` · Last synced ${formatIstDateTime(lastUpdatedAt)}` : ''}
          </p>
        </div>

        {role === 'citizen' ? (
          <Link
            to="/complaints/new"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            Submit Complaint
          </Link>
        ) : null}
      </div>

      {scope === 'restricted' ? (
        <PanelCard
          title="Complaint Records Unavailable for Field Worker Role"
          subtitle="Firestore security rules restrict direct citizen complaint reads to citizens (own), department officers, and super admins."
          sourceLabels={['UNAVAILABLE']}
        >
          <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <p>
                Use <span className="font-semibold text-slate-800">Field Dispatch</span> for
                assigned departmental tasks and status updates.
              </p>
            </div>
            <Link
              to="/field-operations"
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-50"
            >
              Go to Field Dispatch
            </Link>
          </div>
        </PanelCard>
      ) : (
        <>
          <IncidentStatisticsChartCard
            complaints={complaints}
            loading={loading}
            error={error}
            lastUpdatedAt={lastUpdatedAt}
          />

          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
            <div className="xl:col-span-2">
              <PanelCard
                title={
                  scope === 'citywide'
                    ? `Citywide Citizen Complaints (${filteredComplaints.length})`
                    : `Your Submitted Complaints (${filteredComplaints.length})`
                }
                subtitle={
                  scope === 'citywide'
                    ? 'Select a complaint to inspect details and update permitted triage status.'
                    : 'Live Firestore records owned by your authenticated account.'
                }
                sourceLabels={['LIVE DATABASE', 'USER REPORTED']}
                action={
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="incident-search" className="sr-only">
                      Search complaints
                    </label>
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <input
                        id="incident-search"
                        type="search"
                        value={queryText}
                        onChange={(event) => setQueryText(event.target.value)}
                        placeholder="Search title, location, citizen..."
                        className="h-8 rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>

                    <label htmlFor="incident-category" className="sr-only">
                      Filter by category
                    </label>
                    <select
                      id="incident-category"
                      value={categoryFilter}
                      onChange={(event) =>
                        setCategoryFilter(event.target.value as 'all' | ComplaintCategory)
                      }
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="all">All Categories</option>
                      {COMPLAINT_CATEGORIES.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>

                    <label htmlFor="incident-status" className="sr-only">
                      Filter by status
                    </label>
                    <select
                      id="incident-status"
                      value={statusFilter}
                      onChange={(event) =>
                        setStatusFilter(event.target.value as 'all' | ComplaintStatus)
                      }
                      className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="all">All Statuses</option>
                      {ALL_COMPLAINT_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {COMPLAINT_STATUS_META[status].label}
                        </option>
                      ))}
                    </select>
                  </div>
                }
              >
                {loading ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    Syncing live complaint records from Firestore...
                  </p>
                ) : filteredComplaints.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    {complaints.length === 0
                      ? 'No active complaints recorded in Firestore yet.'
                      : 'No complaints match your current search or filter criteria.'}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[640px] border-collapse text-left text-xs">
                      <caption className="sr-only">
                        Live Firestore citizen complaints queue
                      </caption>
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                          <th scope="col" className="py-2.5 pr-4">Title</th>
                          <th scope="col" className="py-2.5 pr-4">Category</th>
                          <th scope="col" className="py-2.5 pr-4">Location</th>
                          <th scope="col" className="py-2.5 pr-4">Citizen</th>
                          <th scope="col" className="py-2.5 pr-4">Submitted</th>
                          <th scope="col" className="py-2.5">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredComplaints.map((item) => {
                          const isSelected =
                            selectedComplaint?.complaintId === item.complaintId;
                          return (
                            <tr
                              key={item.complaintId}
                              className={
                                isSelected ? 'bg-indigo-50/60' : 'hover:bg-slate-50/70'
                              }
                            >
                              <td className="py-3 pr-4">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedId(item.complaintId);
                                    setActionError(null);
                                    setActionSuccess(null);
                                  }}
                                  className="text-left font-semibold text-slate-900 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                                >
                                  {item.title}
                                </button>
                              </td>
                              <td className="py-3 pr-4 text-slate-700">{item.category}</td>
                              <td className="py-3 pr-4 text-slate-600">{item.location}</td>
                              <td className="py-3 pr-4 text-slate-700">{item.citizenName}</td>
                              <td className="py-3 pr-4 text-slate-600">
                                {item.createdAt
                                  ? formatIstDateTime(item.createdAt.toDate())
                                  : 'Syncing...'}
                              </td>
                              <td className="py-3">
                                <StatusBadge status={item.status} />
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
              title={canTriage ? 'Officer Triage & Details' : 'Complaint Details'}
              subtitle={
                canTriage
                  ? 'Review citizen report and apply permitted status transitions'
                  : 'Read-only live record from Firestore'
              }
              sourceLabels={['LIVE DATABASE', 'USER REPORTED']}
            >
              {selectedComplaint ? (
                <div className="space-y-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        {selectedComplaint.title}
                      </h3>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        ID: {selectedComplaint.complaintId}
                      </p>
                    </div>
                    <StatusBadge status={selectedComplaint.status} />
                  </div>

                  <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 leading-relaxed text-slate-700">
                    {selectedComplaint.description}
                  </p>

                  <dl className="space-y-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Category</dt>
                      <dd className="font-semibold text-slate-900">
                        {selectedComplaint.category}
                      </dd>
                    </div>
                    <div className="flex items-start justify-between gap-3">
                      <dt className="text-slate-500">Location</dt>
                      <dd className="flex items-center gap-1 text-right font-medium text-slate-900">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
                        <span>{selectedComplaint.location}</span>
                      </dd>
                    </div>
                    {selectedComplaint.latitude !== null ||
                    selectedComplaint.longitude !== null ? (
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-slate-500">Coordinates</dt>
                        <dd className="font-mono text-slate-800">
                          {selectedComplaint.latitude ?? '—'},{' '}
                          {selectedComplaint.longitude ?? '—'}
                        </dd>
                      </div>
                    ) : null}
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Reported By</dt>
                      <dd className="font-medium text-slate-800">
                        {selectedComplaint.citizenName}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Created At</dt>
                      <dd className="text-slate-700">
                        {selectedComplaint.createdAt
                          ? formatIstDateTime(selectedComplaint.createdAt.toDate())
                          : 'Pending'}
                      </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <dt className="text-slate-500">Last Updated</dt>
                      <dd className="text-slate-700">
                        {selectedComplaint.updatedAt
                          ? formatIstDateTime(selectedComplaint.updatedAt.toDate())
                          : 'Pending'}
                      </dd>
                    </div>
                  </dl>

                  {actionSuccess ? (
                    <div
                      role="status"
                      className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-800"
                    >
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                      <span>{actionSuccess}</span>
                    </div>
                  ) : null}

                  {actionError ? (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800"
                    >
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                      <span>{actionError}</span>
                    </div>
                  ) : null}

                  {canTriage ? (
                    <div className="space-y-2.5 border-t border-slate-100 pt-3">
                      {(() => {
                        const activeAiBrief =
                          aiBriefResult &&
                          aiBriefResult.data.complaintId ===
                            selectedComplaint.complaintId
                            ? aiBriefResult
                            : null;

                        const handleGenerateOfficerBrief = async () => {
                          setAiBriefBusy(true);
                          setAiBriefError(null);
                          try {
                            const res = await runOfficerComplaintSummary(
                              {
                                uid: user?.uid ?? null,
                                role,
                                accountStatus,
                                departmentId,
                              },
                              {
                                complaint: selectedComplaint,
                                linkedDispatch,
                              },
                              {
                                getIdToken: user ? () => user.getIdToken() : undefined,
                              },
                            );
                            if (!res.ok) {
                              setAiBriefError(res.error);
                              return;
                            }
                            setAiBriefResult(res);
                          } catch (err) {
                            setAiBriefError(
                              err instanceof Error
                                ? err.message
                                : 'Unable to generate AI triage summary.',
                            );
                          } finally {
                            setAiBriefBusy(false);
                          }
                        };

                        return (
                          <div className="space-y-2 rounded-lg border border-violet-200 bg-violet-50/50 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <Bot
                                  className="h-3.5 w-3.5 text-violet-700"
                                  aria-hidden="true"
                                />
                                <span className="font-semibold text-violet-950">
                                  AI Triage &amp; Priority Brief
                                </span>
                                <SourceBadge label="AI ADVISORY" />
                                <SourceBadge
                                  label={
                                    activeAiBrief?.provenance.mode ===
                                    'external_ai'
                                      ? 'EXTERNAL API'
                                      : 'AI FALLBACK'
                                  }
                                />
                              </div>
                              <button
                                type="button"
                                disabled={aiBriefBusy}
                                onClick={() => void handleGenerateOfficerBrief()}
                                className="inline-flex items-center gap-1 rounded-md border border-violet-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-violet-800 hover:bg-violet-100 disabled:opacity-60"
                              >
                                <Sparkles className="h-3 w-3" aria-hidden="true" />
                                {aiBriefBusy
                                  ? 'Analyzing...'
                                  : activeAiBrief
                                    ? 'Refresh AI Brief'
                                    : 'Summarize & Score'}
                              </button>
                            </div>

                            {aiBriefError ? (
                              <p role="alert" className="text-[11px] text-rose-700">
                                {aiBriefError}
                              </p>
                            ) : null}

                            {activeAiBrief ? (
                              <div className="space-y-2 text-[11px] leading-relaxed text-slate-700">
                                <p className="font-semibold text-slate-900">
                                  {activeAiBrief.data.headline}
                                </p>
                                <p>{activeAiBrief.data.factualSummary}</p>
                                <div className="grid grid-cols-1 gap-1.5 rounded-md border border-violet-100 bg-white p-2 sm:grid-cols-2">
                                  <div>
                                    <span className="text-slate-500">
                                      Suggested Category:{' '}
                                    </span>
                                    <span className="font-semibold text-slate-900">
                                      {
                                        activeAiBrief.data.classification
                                          .suggestedCategory
                                      }
                                    </span>
                                    <p className="text-[10px] text-slate-500">
                                      Dept:{' '}
                                      {
                                        activeAiBrief.data.classification
                                          .departmentName
                                      }
                                    </p>
                                  </div>
                                  <div>
                                    <span className="text-slate-500">
                                      Priority Advisory:{' '}
                                    </span>
                                    <span className="font-semibold text-slate-900 uppercase">
                                      {
                                        activeAiBrief.data.priorityRecommendation
                                          .recommendedPriority
                                      }
                                    </span>{' '}
                                    <span className="text-slate-500">
                                      (
                                      {
                                        activeAiBrief.data.priorityRecommendation
                                          .urgencyScore
                                      }
                                      /100)
                                    </span>
                                    {activeAiBrief.data.priorityRecommendation
                                      .safetyFlags.length > 0 ? (
                                      <p className="text-[10px] text-rose-700">
                                        Flags:{' '}
                                        {activeAiBrief.data.priorityRecommendation.safetyFlags.join(
                                          ', ',
                                        )}
                                      </p>
                                    ) : null}
                                  </div>
                                </div>
                                {!linkedDispatch &&
                                isComplaintEligibleForDispatch(
                                  selectedComplaint.status,
                                ) ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setAssignPriority(
                                        activeAiBrief.data.priorityRecommendation
                                          .recommendedPriority,
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50"
                                  >
                                    Apply Suggested Priority (
                                    {
                                      DISPATCH_PRIORITY_META[
                                        activeAiBrief.data.priorityRecommendation
                                          .recommendedPriority
                                      ].label
                                    }
                                    ) to Dispatch Form
                                  </button>
                                ) : null}
                                <p className="text-[10px] text-slate-500">
                                  {activeAiBrief.data.advisoryNote}{' '}
                                  {activeAiBrief.provenance.fallbackReason ?? ''}
                                </p>
                              </div>
                            ) : (
                              <p className="text-[11px] text-slate-600">
                                Generate an advisory summary, department routing
                                hint, and priority recommendation. Officer approval
                                is always required before changing status or
                                creating dispatches.
                              </p>
                            )}
                          </div>
                        );
                      })()}

                      <p className="font-semibold text-slate-800">
                        {role === 'super_admin'
                          ? 'Administrative Status Actions'
                          : 'Permitted Officer Status Transitions'}
                      </p>

                      {availableTransitions.length === 0 ? (
                        <p className="text-slate-500">
                          No further transitions are permitted from{' '}
                          <span className="font-medium text-slate-700">
                            {COMPLAINT_STATUS_META[selectedComplaint.status].label}
                          </span>
                          .
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          {availableTransitions.map((nextStatus) => {
                            const isReject = nextStatus === 'rejected';
                            return (
                              <button
                                key={nextStatus}
                                type="button"
                                disabled={actionBusy}
                                onClick={() =>
                                  void handleTransition(
                                    selectedComplaint.complaintId,
                                    nextStatus,
                                  )
                                }
                                className={`rounded-lg border px-3 py-1.5 font-semibold transition-colors disabled:opacity-60 ${
                                  isReject
                                    ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    : 'border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
                                }`}
                              >
                                Mark as {COMPLAINT_STATUS_META[nextStatus].label}
                              </button>
                            );
                          })}
                        </div>
                      )}

                      {canDelete ? (
                        <div className="pt-2">
                          <button
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void handleDelete(selectedComplaint.complaintId)
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Delete Complaint (Super Admin)
                          </button>
                        </div>
                      ) : null}

                      <div className="space-y-3 border-t border-slate-100 pt-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="flex items-center gap-1.5 font-semibold text-slate-800">
                            <Truck className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
                            Field Dispatch Assignment
                          </p>
                          <Link
                            to="/field-operations"
                            className="font-medium text-indigo-600 hover:underline"
                          >
                            Open Field Ops
                          </Link>
                        </div>

                        {dispatchSuccess ? (
                          <div
                            role="status"
                            className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-800"
                          >
                            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
                            <span>{dispatchSuccess}</span>
                          </div>
                        ) : null}

                        {dispatchActionError || dispatchError ? (
                          <div
                            role="alert"
                            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-rose-800"
                          >
                            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
                            <span>{dispatchActionError || dispatchError}</span>
                          </div>
                        ) : null}

                        {dispatchesLoading ? (
                          <p className="text-slate-500">
                            Checking live operational dispatches...
                          </p>
                        ) : linkedDispatch ? (
                          <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-slate-800">
                                {linkedDispatch.dispatchId}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <DispatchStatusBadge status={linkedDispatch.status} />
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${DISPATCH_PRIORITY_META[linkedDispatch.priority].badgeClass}`}
                                >
                                  {DISPATCH_PRIORITY_META[linkedDispatch.priority].label}
                                </span>
                              </div>
                            </div>

                            <dl className="space-y-1 text-[11px] text-slate-600">
                              <div className="flex justify-between gap-2">
                                <dt>Department</dt>
                                <dd className="font-mono font-medium text-slate-800">
                                  {linkedDispatch.departmentId}
                                </dd>
                              </div>
                              <div className="flex justify-between gap-2">
                                <dt>Assigned Worker</dt>
                                <dd className="font-medium text-slate-900">
                                  {linkedDispatch.assignedWorkerUid
                                    ? workerByUid.get(linkedDispatch.assignedWorkerUid)
                                        ?.fullName || linkedDispatch.assignedWorkerUid
                                    : 'Unassigned'}
                                </dd>
                              </div>
                              {linkedDispatch.assignedUnit ? (
                                <div className="flex justify-between gap-2">
                                  <dt>Unit</dt>
                                  <dd className="font-medium text-slate-800">
                                    {linkedDispatch.assignedUnit}
                                  </dd>
                                </div>
                              ) : null}
                            </dl>

                            {linkedDispatch.status !== 'completed' &&
                            linkedDispatch.status !== 'resolved' &&
                            linkedDispatch.status !== 'cancelled' ? (
                              <div className="space-y-2 border-t border-slate-200 pt-2">
                                <p className="text-[11px] font-semibold text-slate-700">
                                  Reassign Active Worker
                                </p>
                                {availableWorkersError ? (
                                  <p className="text-[11px] text-rose-700">
                                    {availableWorkersError}
                                  </p>
                                ) : null}
                                <select
                                  value={reassignWorkerUid}
                                  onChange={(e) => setReassignWorkerUid(e.target.value)}
                                  disabled={dispatchBusy || availableWorkersLoading}
                                  aria-label="Reassign field worker"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
                                >
                                  <option value="">
                                    {availableWorkersLoading
                                      ? 'Loading active department workers...'
                                      : availableWorkers.length === 0
                                        ? 'No active field workers in department'
                                        : 'Select active field worker...'}
                                  </option>
                                  {availableWorkers.map((worker) => (
                                    <option key={worker.uid} value={worker.uid}>
                                      {worker.fullName || worker.email || worker.uid}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="text"
                                  value={reassignUnit}
                                  onChange={(e) => setReassignUnit(e.target.value)}
                                  placeholder="Unit label (optional, e.g. Ward-14 Crew A)"
                                  disabled={dispatchBusy}
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
                                />
                                <button
                                  type="button"
                                  disabled={dispatchBusy || !reassignWorkerUid}
                                  onClick={() =>
                                    void handleReassignLinkedDispatch(linkedDispatch)
                                  }
                                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-60"
                                >
                                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                                  {dispatchBusy ? 'Saving...' : 'Reassign Linked Dispatch'}
                                </button>
                              </div>
                            ) : (
                              <p className="text-[11px] text-slate-500">
                                {linkedDispatch.status === 'completed'
                                  ? 'Worker marked this dispatch complete. Verify or reject it on the Field Operations page.'
                                  : 'This linked dispatch has finished verification.'}
                              </p>
                            )}
                          </div>
                        ) : isComplaintEligibleForDispatch(selectedComplaint.status) ? (
                          <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
                            <p className="text-[11px] text-slate-600">
                              {selectedComplaint.status === 'in_review'
                                ? 'Assigning creates a department dispatch and advances this complaint to "Assigned" (never Resolved until verified).'
                                : 'Create an operational dispatch for an active field worker in your department.'}
                            </p>

                            {role === 'super_admin' ? (
                              <div className="space-y-1">
                                <label className="block text-[11px] font-medium text-slate-700">
                                  Target Department
                                </label>
                                {departmentsError ? (
                                  <p className="text-[11px] text-rose-700">
                                    {departmentsError}
                                  </p>
                                ) : null}
                                <select
                                  value={adminSelectedDeptId}
                                  onChange={(e) => {
                                    setAdminSelectedDeptId(e.target.value);
                                    setAdminWorkersLoading(true);
                                    setAssignWorkerUid('');
                                  }}
                                  disabled={dispatchBusy}
                                  aria-label="Target dispatch department"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
                                >
                                  <option value="">Select department...</option>
                                  {activeDepartments.map((dept) => (
                                    <option
                                      key={dept.departmentId}
                                      value={dept.departmentId}
                                    >
                                      {dept.name} ({dept.departmentId})
                                    </option>
                                  ))}
                                </select>
                              </div>
                            ) : (
                              <p className="text-[11px] text-slate-600">
                                Department scope:{' '}
                                <span className="font-mono font-semibold text-slate-800">
                                  {departmentId || 'Unavailable'}
                                </span>
                              </p>
                            )}

                            {availableWorkersError ? (
                              <p className="text-[11px] text-rose-700">
                                {availableWorkersError}
                              </p>
                            ) : null}

                            <div className="space-y-1">
                              <label className="block text-[11px] font-medium text-slate-700">
                                Active Field Worker
                              </label>
                              <select
                                value={assignWorkerUid}
                                onChange={(e) => setAssignWorkerUid(e.target.value)}
                                disabled={
                                  dispatchBusy ||
                                  availableWorkersLoading ||
                                  !effectiveDispatchDeptId
                                }
                                aria-label="Select field worker"
                                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
                              >
                                <option value="">
                                  {availableWorkersLoading
                                    ? 'Loading active field workers...'
                                    : availableWorkers.length === 0
                                      ? 'No active field workers found'
                                      : 'Select active field worker...'}
                                </option>
                                {availableWorkers.map((worker) => (
                                  <option key={worker.uid} value={worker.uid}>
                                    {worker.fullName || worker.email || worker.uid}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                              <div className="space-y-1">
                                <label className="block text-[11px] font-medium text-slate-700">
                                  Priority
                                </label>
                                <select
                                  value={assignPriority}
                                  onChange={(e) =>
                                    setAssignPriority(e.target.value as DispatchPriority)
                                  }
                                  disabled={dispatchBusy}
                                  aria-label="Dispatch priority"
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
                                >
                                  {DISPATCH_PRIORITIES.map((priority) => (
                                    <option key={priority} value={priority}>
                                      {DISPATCH_PRIORITY_META[priority].label}
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="space-y-1">
                                <label className="block text-[11px] font-medium text-slate-700">
                                  Unit Label (Optional)
                                </label>
                                <input
                                  type="text"
                                  value={assignUnit}
                                  onChange={(e) => setAssignUnit(e.target.value)}
                                  placeholder="e.g. Ward-14 Crew A"
                                  disabled={dispatchBusy}
                                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
                                />
                              </div>
                            </div>

                            <div className="space-y-1">
                              <label className="block text-[11px] font-medium text-slate-700">
                                Dispatch Instructions (Optional)
                              </label>
                              <textarea
                                rows={2}
                                value={assignNotes}
                                onChange={(e) => setAssignNotes(e.target.value)}
                                placeholder="Field verification notes or safety context..."
                                disabled={dispatchBusy}
                                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:border-indigo-500"
                              />
                            </div>

                            <button
                              type="button"
                              disabled={
                                dispatchBusy ||
                                !assignWorkerUid ||
                                !effectiveDispatchDeptId
                              }
                              onClick={() =>
                                void handleCreateLinkedDispatch(selectedComplaint)
                              }
                              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
                            >
                              <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                              {dispatchBusy
                                ? 'Creating Dispatch...'
                                : 'Assign Field Worker via Dispatch'}
                            </button>
                          </div>
                        ) : (
                          <p className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600">
                            {selectedComplaint.status === 'submitted'
                              ? 'Move this complaint to "In Review" before assigning a field worker dispatch.'
                              : `Complaints with status "${COMPLAINT_STATUS_META[selectedComplaint.status].label}" are not eligible for new dispatch assignment.`}
                          </p>
                        )}
                      </div>
                    </div>
                  ) : null}
                </div>
              ) : (
                <p className="py-6 text-center text-xs text-slate-500">
                  {loading
                    ? 'Loading complaint details...'
                    : 'Select a complaint row to inspect its live record.'}
                </p>
              )}
            </PanelCard>
          </div>
        </>
      )}
    </div>
  );
}
