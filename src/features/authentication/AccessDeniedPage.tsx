import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ROLE_LABELS, type UserRole } from './types';
import { useAuth } from './useAuth';

interface AccessDeniedPageProps {
  requiredRoles?: readonly UserRole[];
}

export function AccessDeniedPage({ requiredRoles }: AccessDeniedPageProps) {
  const { role, profile, user } = useAuth();

  return (
    <div className="mx-auto max-w-2xl py-8">
      <section className="rounded-xl border border-rose-200 bg-white p-6 shadow-xs sm:p-8">
        <div className="flex items-start gap-4">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <ShieldAlert className="h-6 w-6" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold tracking-wider text-rose-700 uppercase">
              HTTP 403 · Role-Based Access Control
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Access Denied
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Your authenticated account does not have permission to view this
              CityPulse municipal operations module.
            </p>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
          <div>
            <dt className="font-medium text-slate-500">Signed-In Account</dt>
            <dd className="mt-0.5 font-semibold text-slate-900">
              {profile?.fullName || user?.email || 'Authenticated User'}
            </dd>
          </div>
          <div>
            <dt className="font-medium text-slate-500">Current Assigned Role</dt>
            <dd className="mt-0.5 font-semibold text-indigo-700">
              {ROLE_LABELS[role]} ({role})
            </dd>
          </div>
          {requiredRoles && requiredRoles.length > 0 ? (
            <div className="sm:col-span-2">
              <dt className="font-medium text-slate-500">
                Required Role(s) for This Route
              </dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {requiredRoles.map((item) => (
                  <span
                    key={item}
                    className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700"
                  >
                    {ROLE_LABELS[item]}
                  </span>
                ))}
              </dd>
            </div>
          ) : null}
        </dl>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return to City Overview
          </Link>
        </div>
      </section>
    </div>
  );
}
