import { Activity, AlertCircle, MapPin, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  getFirebaseAuthErrorMessage,
  loginWithEmail,
  loginWithGoogle,
} from './authService';
import { PasswordField } from './PasswordField';
import { useAuth } from './useAuth';

interface LocationState {
  from?: {
    pathname: string;
  };
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { refreshAuthSession } = useAuth();
  const state = location.state as LocationState | null;
  const redirectTarget = state?.from?.pathname || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<{ email?: boolean; password?: boolean }>({});
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const isBusy = submitting || googleSubmitting;

  const emailError =
    touched.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
      ? 'Enter a valid email address in the format name@example.com.'
      : undefined;

  const passwordError =
    touched.password && password.length < 6
      ? 'Enter your password (at least 6 characters).'
      : undefined;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched({ email: true, password: true });
    setFormError(null);

    if (
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      password.length < 6
    ) {
      return;
    }

    setSubmitting(true);
    try {
      await loginWithEmail({ email, password });
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      setFormError(getFirebaseAuthErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setGoogleSubmitting(true);
    try {
      await loginWithGoogle();
      await refreshAuthSession();
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      setFormError(getFirebaseAuthErrorMessage(error));
    } finally {
      setGoogleSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 lg:flex-row">
      <div className="flex flex-col justify-between bg-slate-950 px-6 py-8 text-slate-200 sm:px-10 lg:w-5/12 lg:px-12 lg:py-12">
        <div>
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-base font-bold tracking-tight text-white">
                CityPulse
              </p>
              <p className="text-xs text-slate-400">
                Smart City Digital Twin
              </p>
            </div>
          </div>

          <div className="mt-10 max-w-md space-y-4">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-800 bg-slate-900 px-3 py-1 text-xs font-medium text-indigo-300">
              <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Vijayawada, Andhra Pradesh</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Municipal Command &amp; Citizen Services Portal
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Sign in with your registered CityPulse account to access the
              Vijayawada geospatial digital twin, urban telemetry dashboards, and
              role-authorized operational tools.
            </p>
          </div>
        </div>

        <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-300">
          <div className="flex items-center gap-2 font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-indigo-400" aria-hidden="true" />
            <span>Role-Based Access Control</span>
          </div>
          <p className="mt-1.5 leading-relaxed text-slate-400">
            Access levels are enforced server-side via Firebase Authentication and
            Firestore Security Rules across Citizen, Field Worker, Department
            Officer, and Super Admin roles.
          </p>
        </div>
      </div>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-900">Sign in</h2>
            <p className="mt-1 text-xs text-slate-500">
              Enter your email address and password to continue.
            </p>
          </div>

          {formError ? (
            <div
              role="alert"
              className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
              <span>{formError}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-slate-800"
              >
                Email address <span aria-hidden="true" className="text-rose-600">*</span>
              </label>
              <input
                id="login-email"
                name="email"
                type="email"
                required
                value={email}
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="next"
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? 'login-email-error' : undefined}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (formError) setFormError(null);
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                placeholder="name@example.com"
                className={`min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
                  emailError
                    ? 'border-rose-500 focus:outline-rose-600'
                    : 'border-slate-300 focus:border-indigo-600 focus:outline-indigo-600'
                }`}
              />
              {emailError ? (
                <p id="login-email-error" className="text-xs font-medium text-rose-700">
                  Error: {emailError}
                </p>
              ) : null}
            </div>

            <PasswordField
              id="login-password"
              name="password"
              label="Password"
              value={password}
              autoComplete="current-password"
              minLength={6}
              error={passwordError}
              onChange={(value) => {
                setPassword(value);
                if (formError) setFormError(null);
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
            />

            <button
              type="submit"
              disabled={isBusy}
              className="mt-2 min-h-11 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <div className="relative my-5 flex items-center" role="separator">
            <div className="flex-grow border-t border-slate-200" />
            <span className="mx-3 shrink-0 text-xs font-semibold tracking-wider text-slate-400 uppercase">
              OR
            </span>
            <div className="flex-grow border-t border-slate-200" />
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={() => void handleGoogleSignIn()}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          >
            <svg
              className="h-4 w-4 shrink-0"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.05 1.15-3.12 0-5.76-2.11-6.7-4.94H1.3v3.1A12 12 0 0 0 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.3 14.29A7.18 7.18 0 0 1 4.92 12c0-.79.14-1.57.38-2.29V6.61H1.3A12 12 0 0 0 0 12c0 1.94.46 3.77 1.3 5.39l4-3.1Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.77c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.3 6.61l4 3.1c.94-2.83 3.58-4.94 6.7-4.94Z"
              />
            </svg>
            <span>
              {googleSubmitting ? 'Connecting to Google...' : 'Continue with Google'}
            </span>
          </button>

          <p className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-600">
            New Vijayawada resident?{' '}
            <Link
              to="/register"
              className="font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
            >
              Create a Citizen Account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
