import {
  Activity,
  AlertTriangle,
  LogOut,
  RefreshCw,
  ShieldBan,
  UserX,
} from 'lucide-react';
import { useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from './useAuth';

function AuthLoadingScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-xs">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white">
          <Activity className="h-5 w-5" aria-hidden="true" />
        </span>
        <div>
          <p className="text-sm font-semibold text-slate-900">CityPulse</p>
          <p className="text-xs text-slate-500">
            Verifying account status and session claims...
          </p>
        </div>
      </div>
    </div>
  );
}

interface AccountBlockedScreenProps {
  badge: string;
  title: string;
  description: string;
  variant: 'deactivated' | 'missing_profile' | 'profile_error';
  allowRetry?: boolean;
}

function AccountBlockedScreen({
  badge,
  title,
  description,
  variant,
  allowRetry = false,
}: AccountBlockedScreenProps) {
  const { logout, refreshAuthSession } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const Icon =
    variant === 'deactivated'
      ? ShieldBan
      : variant === 'missing_profile'
        ? UserX
        : AlertTriangle;

  const handleSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } finally {
      setSigningOut(false);
    }
  };

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await refreshAuthSession();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <section
        role="alert"
        className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-xs sm:p-8"
      >
        <div className="flex items-start gap-3.5">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-xs font-semibold tracking-wider text-rose-700 uppercase">
              {badge}
            </p>
            <h1 className="mt-1 text-xl font-bold text-slate-900">{title}</h1>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              {description}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row">
          {allowRetry ? (
            <button
              type="button"
              disabled={retrying || signingOut}
              onClick={() => void handleRetry()}
              className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {retrying ? 'Verifying...' : 'Retry verification'}
            </button>
          ) : null}

          <button
            type="button"
            disabled={signingOut || retrying}
            onClick={() => void handleSignOut()}
            className="inline-flex min-h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {signingOut ? 'Signing out...' : 'Sign out'}
          </button>
        </div>
      </section>
    </div>
  );
}

export function ProtectedRoute() {
  const { user, accountStatus, profileError } = useAuth();
  const location = useLocation();

  if (accountStatus === 'loading') {
    return <AuthLoadingScreen />;
  }

  if (!user || accountStatus === 'unauthenticated') {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (accountStatus === 'deactivated') {
    return (
      <AccountBlockedScreen
        variant="deactivated"
        badge="Account Inactive"
        title="Account Deactivated"
        description={`Your CityPulse account (${user.email ?? 'signed-in user'}) is marked inactive and cannot access protected municipal or citizen applications. Contact CityPulse administration to restore access.`}
      />
    );
  }

  if (accountStatus === 'missing_profile') {
    return (
      <AccountBlockedScreen
        variant="missing_profile"
        badge="Profile Missing"
        title="User Profile Not Provisioned"
        description={`Your authentication account (${user.email ?? 'signed-in user'}) does not have an active CityPulse Firestore profile yet. Retry verification if registration just finished, or sign out and contact CityPulse administration.`}
        allowRetry
      />
    );
  }

  if (accountStatus === 'profile_error') {
    return (
      <AccountBlockedScreen
        variant="profile_error"
        badge="Verification Error"
        title="Unable to Verify Account Status"
        description={
          profileError ||
          'CityPulse could not verify your Firestore account status. Protected routes remain locked until verification succeeds.'
        }
        allowRetry
      />
    );
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { user, accountStatus, initialized } = useAuth();

  if (!initialized) {
    return <AuthLoadingScreen />;
  }

  if (user && accountStatus === 'active') {
    return <Navigate to="/" replace />;
  }

  return <Outlet />;
}
