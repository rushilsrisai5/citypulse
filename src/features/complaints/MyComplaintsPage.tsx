import {
  AlertCircle,
  FilePlus2,
  FileText,
  MapPin,
  Search,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatIstDateTime } from '../../utils/formatters';
import { SourceBadge } from '../../components/ui/PanelCard';
import { CitizenAiAssistant } from '../ai/CitizenAiAssistant';
import { useAuth } from '../authentication/useAuth';
import { subscribeToCitizenComplaints } from './complaintService';
import {
  COMPLAINT_CATEGORIES,
  COMPLAINT_STATUS_META,
  type CitizenComplaint,
  type ComplaintCategory,
} from './types';

function ComplaintStatusBadge({ status }: { status: CitizenComplaint['status'] }) {
  const meta = COMPLAINT_STATUS_META[status];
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

export function MyComplaintsPage() {
  const { user } = useAuth();
  const [complaints, setComplaints] = useState<CitizenComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ComplaintCategory>(
    'all',
  );

  useEffect(() => {
    if (!user?.uid) {
      setComplaints([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setLoadError(null);

    const unsubscribe = subscribeToCitizenComplaints(
      user.uid,
      (items, updatedIso) => {
        setComplaints(items);
        setLastUpdatedAt(updatedIso);
        setLoading(false);
        setLoadError(null);
      },
      (message) => {
        setLoadError(message);
        setLoading(false);
      },
    );

    return () => {
      unsubscribe();
    };
  }, [user?.uid]);

  const filteredComplaints = useMemo(() => {
    const queryText = searchTerm.trim().toLowerCase();
    return complaints.filter((item) => {
      const matchesCategory =
        categoryFilter === 'all' || item.category === categoryFilter;
      const matchesQuery =
        !queryText ||
        item.title.toLowerCase().includes(queryText) ||
        item.location.toLowerCase().includes(queryText) ||
        item.complaintId.toLowerCase().includes(queryText);
      return matchesCategory && matchesQuery;
    });
  }, [complaints, searchTerm, categoryFilter]);

  const selectedComplaint = useMemo(() => {
    if (filteredComplaints.length === 0) return null;
    return (
      filteredComplaints.find((item) => item.complaintId === selectedId) ??
      filteredComplaints[0]
    );
  }, [filteredComplaints, selectedId]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              My Complaints
            </h1>
            <SourceBadge label="LIVE DATABASE" />
            <SourceBadge label="USER REPORTED" />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Live tracking of civic grievances submitted from your CityPulse
            account
            {lastUpdatedAt ? ` · Last synced ${formatIstDateTime(lastUpdatedAt)}` : ''}.
          </p>
        </div>

        <Link
          to="/complaints/new"
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          Submit Complaint
        </Link>
      </div>

      {loadError ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
            aria-hidden="true"
          />
          <span>{loadError}</span>
        </div>
      ) : null}

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-xs">
          Loading your complaints from Firestore...
        </div>
      ) : complaints.length === 0 ? (
        <section className="rounded-xl border border-slate-200 bg-white p-8 text-center shadow-xs">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <FileText className="h-6 w-6" aria-hidden="true" />
          </span>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            No complaints submitted yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-slate-500">
            You have not submitted any civic complaints yet. Report a road,
            traffic, water supply, streetlight, drainage, or waste issue in
            Vijayawada to track it here in real time.
          </p>
          <Link
            to="/complaints/new"
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
            Submit Your First Complaint
          </Link>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="xl:col-span-2">
            <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Submitted Complaints ({filteredComplaints.length})
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Select any complaint row to inspect full details. Updates
                    automatically in real time.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="my-complaints-search" className="sr-only">
                    Search my complaints
                  </label>
                  <div className="relative">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                      aria-hidden="true"
                    />
                    <input
                      id="my-complaints-search"
                      type="search"
                      value={searchTerm}
                      onChange={(event) => setSearchTerm(event.target.value)}
                      placeholder="Search title, location..."
                      className="h-8 rounded-lg border border-slate-200 bg-white pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                    />
                  </div>

                  <label htmlFor="my-complaints-category" className="sr-only">
                    Filter by category
                  </label>
                  <select
                    id="my-complaints-category"
                    value={categoryFilter}
                    onChange={(event) =>
                      setCategoryFilter(
                        event.target.value as 'all' | ComplaintCategory,
                      )
                    }
                    className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700 focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="all">All Categories</option>
                    {COMPLAINT_CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="p-5">
                {filteredComplaints.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-500">
                    No complaints match your current search or category filter.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] border-collapse text-left text-xs">
                      <caption className="sr-only">
                        Citizen submitted complaints list
                      </caption>
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                          <th scope="col" className="py-2.5 pr-4">
                            Title
                          </th>
                          <th scope="col" className="py-2.5 pr-4">
                            Category
                          </th>
                          <th scope="col" className="py-2.5 pr-4">
                            Location
                          </th>
                          <th scope="col" className="py-2.5 pr-4">
                            Submitted
                          </th>
                          <th scope="col" className="py-2.5">
                            Status
                          </th>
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
                                isSelected
                                  ? 'bg-indigo-50/60'
                                  : 'hover:bg-slate-50/70'
                              }
                            >
                              <td className="py-3 pr-4">
                                <button
                                  type="button"
                                  onClick={() => setSelectedId(item.complaintId)}
                                  className="text-left font-semibold text-slate-900 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                                >
                                  {item.title}
                                </button>
                              </td>
                              <td className="py-3 pr-4 text-slate-700">
                                {item.category}
                              </td>
                              <td className="py-3 pr-4 text-slate-600">
                                {item.location}
                              </td>
                              <td className="py-3 pr-4 text-slate-600">
                                {item.createdAt
                                  ? formatIstDateTime(item.createdAt.toDate())
                                  : 'Syncing...'}
                              </td>
                              <td className="py-3">
                                <ComplaintStatusBadge status={item.status} />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          </div>

          <div className="space-y-6">
            <section className="rounded-xl border border-slate-200 bg-white shadow-xs">
              <div className="border-b border-slate-100 px-5 py-4">
                <h2 className="text-base font-semibold text-slate-900">
                  Complaint Details
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Full grievance record stored in Firestore
                </p>
              </div>

              <div className="p-5">
                {selectedComplaint ? (
                  <div className="space-y-4 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-slate-900">
                          {selectedComplaint.title}
                        </h3>
                        <p className="mt-1 font-mono text-[11px] text-slate-500">
                          ID: {selectedComplaint.complaintId}
                        </p>
                      </div>
                      <ComplaintStatusBadge status={selectedComplaint.status} />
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
                          <MapPin
                            className="h-3.5 w-3.5 shrink-0 text-indigo-600"
                            aria-hidden="true"
                          />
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
                        <dt className="text-slate-500">Submitted By</dt>
                        <dd className="font-medium text-slate-800">
                          {selectedComplaint.citizenName}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-slate-500">Created At</dt>
                        <dd className="text-slate-700">
                          {selectedComplaint.createdAt
                            ? formatIstDateTime(selectedComplaint.createdAt.toDate())
                            : 'Pending server timestamp'}
                        </dd>
                      </div>
                      <div className="flex items-center justify-between gap-3">
                        <dt className="text-slate-500">Last Updated</dt>
                        <dd className="text-slate-700">
                          {selectedComplaint.updatedAt
                            ? formatIstDateTime(selectedComplaint.updatedAt.toDate())
                            : 'Pending server timestamp'}
                        </dd>
                      </div>
                    </dl>
                  </div>
                ) : (
                  <p className="py-6 text-center text-xs text-slate-500">
                    Select a complaint to view details.
                  </p>
                )}
              </div>
            </section>

            <CitizenAiAssistant
              ownSelectedComplaint={
                selectedComplaint
                  ? {
                      complaintId: selectedComplaint.complaintId,
                      title: selectedComplaint.title,
                      category: selectedComplaint.category,
                      status: selectedComplaint.status,
                      location: selectedComplaint.location,
                    }
                  : null
              }
            />
          </div>
        </div>
      )}
    </div>
  );
}
