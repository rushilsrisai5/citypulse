import { Link } from 'react-router-dom';
import {
  COMPLAINT_STATUS_META,
  type CitizenComplaint,
} from '../../features/complaints/types';
import type { ComplaintFeedScope } from '../../features/complaints/useLiveComplaints';
import { formatIstDateTime, formatIstShortTime } from '../../utils/formatters';
import { PanelCard } from '../ui/PanelCard';

interface IncidentsListProps {
  complaints: CitizenComplaint[];
  loading?: boolean;
  error?: string | null;
  scope: ComplaintFeedScope;
  lastUpdatedAt?: string | null;
}

export function IncidentsList({
  complaints,
  loading = false,
  error = null,
  scope,
  lastUpdatedAt = null,
}: IncidentsListProps) {
  const isRestricted = scope === 'restricted';
  const visibleComplaints = complaints.slice(0, 8);

  const subtitle = isRestricted
    ? 'Direct citizen complaint records are unavailable for field_worker accounts.'
    : scope === 'citywide'
      ? `Live citywide complaints queue from Firestore${lastUpdatedAt ? ` · Synced ${formatIstShortTime(lastUpdatedAt)}` : ''}`
      : `Live complaints submitted by your account${lastUpdatedAt ? ` · Synced ${formatIstShortTime(lastUpdatedAt)}` : ''}`;

  return (
    <PanelCard
      title="Live Complaints Queue"
      subtitle={subtitle}
      sourceLabels={
        isRestricted || error
          ? ['UNAVAILABLE']
          : ['LIVE DATABASE', 'USER REPORTED']
      }
      action={
        <div className="flex flex-wrap gap-2">
          {scope === 'citizen_own' ? (
            <Link
              to="/complaints/new"
              className="inline-flex items-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
            >
              Submit Complaint
            </Link>
          ) : null}
          <Link
            to="/incidents"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50"
          >
            {scope === 'citywide' ? 'Open Officer Queue' : 'View Complaints'}
          </Link>
        </div>
      }
    >
      {isRestricted ? (
        <p className="py-6 text-center text-xs text-slate-600">
          Citizen complaints are hidden for <code className="font-mono">field_worker</code> accounts. Open{' '}
          <Link to="/field-operations" className="font-semibold text-indigo-600 hover:underline">
            Field Dispatch
          </Link>{' '}
          for assigned operational tasks.
        </p>
      ) : error ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          {error}
        </p>
      ) : loading ? (
        <p className="py-6 text-center text-xs text-slate-500">
          Loading live complaints from Firestore...
        </p>
      ) : visibleComplaints.length === 0 ? (
        <p className="py-6 text-center text-xs text-slate-500">
          No active complaints recorded in Firestore yet.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <caption className="sr-only">
              Live citizen complaints stored in Firestore
            </caption>
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                <th scope="col" className="py-2.5 pr-4">
                  ID
                </th>
                <th scope="col" className="py-2.5 pr-4">
                  Complaint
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
              {visibleComplaints.map((complaint) => {
                const statusMeta = COMPLAINT_STATUS_META[complaint.status];
                return (
                  <tr key={complaint.complaintId} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-mono font-medium text-slate-600">
                      {complaint.complaintId.slice(0, 10)}
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {complaint.title}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {complaint.category}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {complaint.location}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {complaint.createdAt
                        ? formatIstDateTime(complaint.createdAt.toDate())
                        : 'Pending'}
                    </td>
                    <td className="py-3">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${statusMeta.badgeClass}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${statusMeta.dotClass}`}
                          aria-hidden="true"
                        />
                        {statusMeta.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </PanelCard>
  );
}
