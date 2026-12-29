import { Activity, AlertCircle, MapPin, UserPlus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  getFirebaseAuthErrorMessage,
  registerCitizen,
  RegistrationProfileSaveError,
} from './authService';
import { PasswordField } from './PasswordField';
import { useAuth } from './useAuth';

const PASSWORD_POLICY_HINT =
  'Use at least 8 characters including uppercase, lowercase, a number, and a symbol.';

// Matches Firestore isValidEmail rule: ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$
const FIRESTORE_EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function isValidFullName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length >= 2 && trimmed.length <= 120;
}

function isValidEmailAddress(email: string): boolean {
  const trimmed = email.trim();
  return trimmed.length <= 254 && FIRESTORE_EMAIL_REGEX.test(trimmed);
}

function isStrongPassword(password: string): boolean {
  return /^(?=.*\d)(?=.*[a-z])(?=.*[A-Z])(?=.*[\W_]).{8,}$/.test(password);
}

function isValidPhone(phone: string): boolean {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/[^\d]/g, '');
  return (
    trimmed.length >= 7 &&
    trimmed.length <= 20 &&
    digits.length >= 10 &&
    digits.length <= 15
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const { refreshAuthSession } = useAuth();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState<{
    fullName?: boolean;
    email?: boolean;
    phone?: boolean;
    password?: boolean;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [profileSaveFailed, setProfileSaveFailed] = useState(false);

  const fullNameError =
    touched.fullName && !isValidFullName(fullName)
      ? 'Enter your full name (2 to 120 characters).'
      : undefined;

  const emailError =
    touched.email && !isValidEmailAddress(email)
      ? 'Enter a valid email address in the format name@example.com.'
      : undefined;

  const phoneError =
    touched.phone && !isValidPhone(phone)
      ? 'Enter a valid phone number (10–15 digits, maximum 20 characters).'
      : undefined;

  const passwordError =
    touched.password && !isStrongPassword(password)
      ? 'Password does not meet all requirements listed above.'
      : undefined;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched({ fullName: true, email: true, phone: true, password: true });
    setFormError(null);
    setProfileSaveFailed(false);

    if (
      !isValidFullName(fullName) ||
      !isValidEmailAddress(email) ||
      !isValidPhone(phone) ||
      !isStrongPassword(password)
    ) {
      return;
    }

    setSubmitting(true);
    try {
      await registerCitizen({ fullName, email, phone, password });
      await refreshAuthSession();
      navigate('/', { replace: true });
    } catch (error) {
      setProfileSaveFailed(error instanceof RegistrationProfileSaveError);
      setFormError(getFirebaseAuthErrorMessage(error));
    } finally {
      setSubmitting(false);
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
              Citizen Registration
            </h1>
            <p className="text-sm leading-relaxed text-slate-400">
              Register for a Vijayawada Citizen account to monitor live citywide
              indicators, traffic corridors, air quality, and civic grievance
              status.
            </p>
          </div>
        </div>

        <div className="mt-8 rounded-xl border border-slate-800 bg-slate-900/70 p-4 text-xs text-slate-300">
          <div className="flex items-center gap-2 font-semibold text-white">
            <UserPlus className="h-4 w-4 text-indigo-400" aria-hidden="true" />
            <span>Citizen Role Policy</span>
          </div>
          <p className="mt-1.5 leading-relaxed text-slate-400">
            Self-service registration always creates a Citizen profile. Municipal
            staff roles (Field Worker, Department Officer, Super Admin) are
            provisioned exclusively by authorized administrators.
          </p>
        </div>
      </div>

      <main className="flex flex-1 items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="mb-6">
            <h2 className="text-xl font-bold text-slate-900">
              Create Citizen Account
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Complete all fields below to register with CityPulse.
            </p>
          </div>

          {formError ? (
            <div
              role="alert"
              className="mb-5 space-y-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
            >
              <div className="flex items-start gap-2.5">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                <span>{formError}</span>
              </div>
              {profileSaveFailed ? (
                <p className="pl-6">
                  <Link
                    to="/login"
                    className="font-semibold text-rose-900 underline hover:text-rose-700"
                  >
                    Go to Sign in
                  </Link>
                </p>
              ) : null}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="reg-fullname"
                className="block text-xs font-semibold text-slate-800"
              >
                Full name <span aria-hidden="true" className="text-rose-600">*</span>
              </label>
              <input
                id="reg-fullname"
                name="fullName"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={fullName}
                autoComplete="name"
                enterKeyHint="next"
                aria-invalid={Boolean(fullNameError)}
                aria-describedby={fullNameError ? 'reg-fullname-error' : undefined}
                onChange={(event) => {
                  setFullName(event.target.value);
                  if (formError) setFormError(null);
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, fullName: true }))}
                placeholder="Srinivas Rao"
                className={`min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
                  fullNameError
                    ? 'border-rose-500 focus:outline-rose-600'
                    : 'border-slate-300 focus:border-indigo-600 focus:outline-indigo-600'
                }`}
              />
              {fullNameError ? (
                <p id="reg-fullname-error" className="text-xs font-medium text-rose-700">
                  Error: {fullNameError}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reg-email"
                className="block text-xs font-semibold text-slate-800"
              >
                Email address <span aria-hidden="true" className="text-rose-600">*</span>
              </label>
              <input
                id="reg-email"
                name="email"
                type="email"
                required
                maxLength={254}
                value={email}
                autoComplete="username"
                spellCheck={false}
                autoCapitalize="none"
                autoCorrect="off"
                enterKeyHint="next"
                aria-invalid={Boolean(emailError)}
                aria-describedby={emailError ? 'reg-email-error' : undefined}
                onChange={(event) => {
                  setEmail(event.target.value);
                  if (formError) setFormError(null);
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                placeholder="citizen@example.com"
                className={`min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
                  emailError
                    ? 'border-rose-500 focus:outline-rose-600'
                    : 'border-slate-300 focus:border-indigo-600 focus:outline-indigo-600'
                }`}
              />
              {emailError ? (
                <p id="reg-email-error" className="text-xs font-medium text-rose-700">
                  Error: {emailError}
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="reg-phone"
                className="block text-xs font-semibold text-slate-800"
              >
                Phone number <span aria-hidden="true" className="text-rose-600">*</span>
              </label>
              <p id="reg-phone-hint" className="text-xs text-slate-500">
                10–15 digits, up to 20 characters total (e.g., +91 9876543210).
              </p>
              <input
                id="reg-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                required
                minLength={7}
                maxLength={20}
                value={phone}
                autoComplete="tel"
                enterKeyHint="next"
                aria-invalid={Boolean(phoneError)}
                aria-describedby={
                  phoneError ? 'reg-phone-hint reg-phone-error' : 'reg-phone-hint'
                }
                onChange={(event) => {
                  setPhone(event.target.value);
                  if (formError) setFormError(null);
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, phone: true }))}
                placeholder="+91 9876543210"
                className={`min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
                  phoneError
                    ? 'border-rose-500 focus:outline-rose-600'
                    : 'border-slate-300 focus:border-indigo-600 focus:outline-indigo-600'
                }`}
              />
              {phoneError ? (
                <p id="reg-phone-error" className="text-xs font-medium text-rose-700">
                  Error: {phoneError}
                </p>
              ) : null}
            </div>

            <PasswordField
              id="reg-password"
              name="password"
              label="Password"
              value={password}
              autoComplete="new-password"
              minLength={8}
              hint={PASSWORD_POLICY_HINT}
              error={passwordError}
              onChange={(value) => {
                setPassword(value);
                if (formError) setFormError(null);
              }}
              onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
            />

            <button
              type="submit"
              disabled={submitting}
              className="mt-2 min-h-11 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
            >
              {submitting ? 'Creating account...' : 'Create account'}
            </button>
          </form>

          <p className="mt-6 border-t border-slate-100 pt-5 text-center text-xs text-slate-600">
            Already have a CityPulse account?{' '}
            <Link
              to="/login"
              className="font-semibold text-indigo-600 hover:text-indigo-700 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
