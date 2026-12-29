import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { DemoDataBanner } from '../components/dashboard/DemoDataBanner';
import {
  PanelCard,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/PanelCard';
import {
  DEMO_SNAPSHOT_TIMESTAMP,
  VIJAYAWADA_CENTER,
  VIJAYAWADA_TWIN_NODES,
} from '../data/vijayawadaData';
import { ROLE_LABELS } from '../features/authentication/types';
import { useAuth } from '../features/authentication/useAuth';

const SYSTEM_INTEGRATIONS = [
  {
    component: 'Telemetry Architecture',
    state: 'Hybrid Live + Simulated',
    detail:
      'Complaints and operational dispatches use LIVE DATABASE (Firestore); Weather, AQI & OSM locations use EXTERNAL API; unconnected municipal sensors remain SIMULATED or UNAVAILABLE.',
    status: 'normal' as const,
  },
  {
    component: 'External Public APIs',
    state: 'Open-Meteo + OSM Overpass',
    detail:
      'Live Vijayawada model weather/US AQI & geographic POIs (`EXTERNAL API`, in-memory cached).',
    status: 'normal' as const,
  },
  {
    component: 'Geospatial Tile Provider',
    state: 'OpenStreetMap + Leaflet',
    detail: `Centered at ${VIJAYAWADA_CENTER[0]}, ${VIJAYAWADA_CENTER[1]} (Vijayawada).`,
    status: 'normal' as const,
  },
  {
    component: 'Firebase Auth & Firestore',
    state: 'Connected (citypulse-vijayawada)',
    detail:
      'Email/Password & Google Sign-In, custom-claim RBAC, live complaints & operational dispatches.',
    status: 'normal' as const,
  },
];

export function AdministrationPage() {
  const { role, departmentId, roleSource, user, refreshAuthSession } = useAuth();
  const [refreshingClaims, setRefreshingClaims] = useState(false);

  const handleRefreshClaims = async () => {
    setRefreshingClaims(true);
    try {
      await refreshAuthSession();
    } finally {
      setRefreshingClaims(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Administration
          </h1>
          <SourceBadge label="LIVE DATABASE" />
          <SourceBadge label="SIMULATED" />
        </div>
        <p className="mt-1 text-sm text-slate-600">
          Super Admin runtime configuration, RBAC claim verification, and
          Vijayawada anchor node registry.
        </p>
      </div>

      <DemoDataBanner
        timestamp={DEMO_SNAPSHOT_TIMESTAMP}
        contextLabel="RBAC claims, complaints, and dispatches operate on LIVE DATABASE; External Weather/POIs use EXTERNAL API; registered Digital Twin anchor benchmarks remain SIMULATED."
      />

      <PanelCard
        title="Platform Integration Status"
        subtitle="Current runtime configuration and hybrid provenance posture"
        sourceLabels={['LIVE DATABASE', 'EXTERNAL API', 'SIMULATED']}
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {SYSTEM_INTEGRATIONS.map((item) => (
            <div
              key={item.component}
              className="rounded-xl border border-slate-200 bg-slate-50 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900">
                  {item.component}
                </h3>
                <SeverityBadge level={item.status} customLabel={item.state} />
              </div>
              <p className="mt-2 text-xs text-slate-600">{item.detail}</p>
            </div>
          ))}
        </div>
      </PanelCard>

      <PanelCard
        title="RBAC &amp; Admin SDK Custom Claims Architecture"
        subtitle={`Current session (${user?.email ?? '—'}): ${ROLE_LABELS[role]}${departmentId ? ` · Dept: ${departmentId}` : ''} via ${roleSource}`}
        sourceLabels={['LIVE DATABASE']}
        action={
          <button
            type="button"
            disabled={refreshingClaims}
            onClick={() => void handleRefreshClaims()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-60"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            {refreshingClaims ? 'Refreshing token...' : 'Refresh token claims'}
          </button>
        }
      >
        <div className="space-y-3 text-xs leading-relaxed text-slate-700">
          <p>
            Public citizen self-registration writes a Firestore{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-900">
              users/{'{uid}'}
            </code>{' '}
            document locked to{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-900">
              role: &quot;citizen&quot;
            </code>
            . Firestore security rules block self-assignment or self-updates of{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-900">
              role
            </code>
            ,{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-900">
              departmentId
            </code>
            , and{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-900">
              isActive
            </code>
            .
          </p>
          <p>
            For production privileged staff provisioning (
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-900">
              field_worker
            </code>
            ,{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-900">
              department_officer
            </code>
            ,{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-900">
              super_admin
            </code>
            ), a trusted backend or Cloud Function using Firebase Admin SDK
            mints signed JWT claims via{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-slate-900">
              admin.auth().setCustomUserClaims(uid, {'{ role }'})
            </code>{' '}
            and updates the Firestore profile document accordingly.
          </p>
        </div>
      </PanelCard>

      <PanelCard
        title="Registered Vijayawada Twin Nodes"
        subtitle="Configured geospatial reference markers included in the Digital Twin"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <caption className="sr-only">
              Registered Vijayawada Digital Twin anchor nodes
            </caption>
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                <th scope="col" className="py-2.5 pr-4">Node</th>
                <th scope="col" className="py-2.5 pr-4">Zone</th>
                <th scope="col" className="py-2.5 pr-4">Category</th>
                <th scope="col" className="py-2.5 pr-4">Coordinates</th>
                <th scope="col" className="py-2.5">Data Source</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {VIJAYAWADA_TWIN_NODES.map((node) => (
                <tr key={node.id} className="hover:bg-slate-50/70">
                  <td className="py-3 pr-4 font-medium text-slate-900">
                    {node.name}
                  </td>
                  <td className="py-3 pr-4 text-slate-600">{node.zone}</td>
                  <td className="py-3 pr-4 capitalize text-slate-700">
                    {node.category}
                  </td>
                  <td className="py-3 pr-4 font-mono text-slate-700">
                    {node.coordinates[0].toFixed(4)},{' '}
                    {node.coordinates[1].toFixed(4)}
                  </td>
                  <td className="py-3 font-mono text-slate-600">
                    {node.source} (isSimulated: {String(node.isSimulated)})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
    </div>
  );
}
