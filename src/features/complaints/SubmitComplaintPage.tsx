import { AlertCircle, CheckCircle2, FileText, MapPin } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PanelCard } from '../../components/ui/PanelCard';
import { CitizenAiAssistant } from '../ai/CitizenAiAssistant';
import { useAuth } from '../authentication/useAuth';
import {
  getComplaintErrorMessage,
  submitCitizenComplaint,
} from './complaintService';
import { COMPLAINT_CATEGORIES, type ComplaintCategory } from './types';

function parseCoordinate(
  raw: string,
  min: number,
  max: number,
): { value: number | null; valid: boolean } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null, valid: true };
  }
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < min || num > max) {
    return { value: null, valid: false };
  }
  return { value: num, valid: true };
}

export function SubmitComplaintPage() {
  const { user, profile } = useAuth();

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ComplaintCategory>('Roads');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [latitudeInput, setLatitudeInput] = useState('');
  const [longitudeInput, setLongitudeInput] = useState('');

  const [touched, setTouched] = useState<{
    title?: boolean;
    description?: boolean;
    location?: boolean;
    latitude?: boolean;
    longitude?: boolean;
  }>({});

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const trimmedTitle = title.trim();
  const trimmedDescription = description.trim();
  const trimmedLocation = location.trim();
  const parsedLat = parseCoordinate(latitudeInput, -90, 90);
  const parsedLng = parseCoordinate(longitudeInput, -180, 180);

  const titleError =
    touched.title && (trimmedTitle.length < 4 || trimmedTitle.length > 160)
      ? 'Enter a concise title between 4 and 160 characters.'
      : undefined;

  const descriptionError =
    touched.description &&
    (trimmedDescription.length < 10 || trimmedDescription.length > 2000)
      ? 'Provide at least 10 characters (maximum 2000) describing the issue.'
      : undefined;

  const locationError =
    touched.location &&
    (trimmedLocation.length < 3 || trimmedLocation.length > 200)
      ? 'Enter a Vijayawada street, ward, or landmark (3 to 200 characters).'
      : undefined;

  const latitudeError =
    touched.latitude && !parsedLat.valid
      ? 'Latitude must be a decimal value between -90 and 90.'
      : undefined;

  const longitudeError =
    touched.longitude && !parsedLng.valid
      ? 'Longitude must be a decimal value between -180 and 180.'
      : undefined;

  const citizenDisplayName = profile?.fullName ?? '';

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched({
      title: true,
      description: true,
      location: true,
      latitude: true,
      longitude: true,
    });
    setSubmitError(null);
    setSubmittedId(null);

    if (!citizenDisplayName || citizenDisplayName.trim().length < 2) {
      setSubmitError(
        'Your active CityPulse citizen profile name could not be verified. Refresh your session and try again.',
      );
      return;
    }

    if (
      trimmedTitle.length < 4 ||
      trimmedTitle.length > 160 ||
      trimmedDescription.length < 10 ||
      trimmedDescription.length > 2000 ||
      trimmedLocation.length < 3 ||
      trimmedLocation.length > 200 ||
      !parsedLat.valid ||
      !parsedLng.valid
    ) {
      return;
    }

    setSubmitting(true);
    try {
      const createdId = await submitCitizenComplaint({
        citizenName: citizenDisplayName,
        title: trimmedTitle,
        category,
        description: trimmedDescription,
        location: trimmedLocation,
        latitude: parsedLat.value,
        longitude: parsedLng.value,
      });

      setSubmittedId(createdId);
      setTitle('');
      setCategory('Roads');
      setDescription('');
      setLocation('');
      setLatitudeInput('');
      setLongitudeInput('');
      setTouched({});
    } catch (error) {
      setSubmitError(getComplaintErrorMessage(error));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Submit Complaint
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Report civic infrastructure or municipal service issues in Vijayawada
            directly to Firestore tracking.
          </p>
        </div>

        <Link
          to="/my-complaints"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
        >
          <FileText className="h-4 w-4" aria-hidden="true" />
          View My Complaints
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
            <div className="mb-5 border-b border-slate-100 pb-4">
              <h2 className="text-base font-semibold text-slate-900">
                Civic Grievance Form
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Submitting as{' '}
                <span className="font-semibold text-slate-800">
                  {citizenDisplayName}
                </span>{' '}
                ({user?.email}). Initial status is assigned automatically as{' '}
                <span className="font-semibold text-indigo-700">Submitted</span>.
              </p>
            </div>

            {submittedId ? (
              <div
                role="status"
                className="mb-5 flex flex-wrap items-start justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 text-xs text-emerald-900"
              >
                <div className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold">
                      Complaint submitted successfully.
                    </p>
                    <p className="mt-0.5 text-emerald-800">
                      Reference ID:{' '}
                      <code className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold text-emerald-900">
                        {submittedId}
                      </code>
                    </p>
                  </div>
                </div>
                <Link
                  to="/my-complaints"
                  className="font-semibold text-emerald-900 underline hover:text-emerald-700"
                >
                  Track in My Complaints
                </Link>
              </div>
            ) : null}

            {submitError ? (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                  aria-hidden="true"
                />
                <span>{submitError}</span>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="complaint-title"
                  className="block text-xs font-semibold text-slate-800"
                >
                  Complaint title{' '}
                  <span aria-hidden="true" className="text-rose-600">
                    *
                  </span>
                </label>
                <input
                  id="complaint-title"
                  name="title"
                  type="text"
                  required
                  minLength={4}
                  maxLength={160}
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  onBlur={() => setTouched((prev) => ({ ...prev, title: true }))}
                  aria-invalid={Boolean(titleError)}
                  aria-describedby={titleError ? 'complaint-title-error' : undefined}
                  placeholder="e.g., Broken streetlight near Benz Circle junction"
                  className={`min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
                    titleError
                      ? 'border-rose-500 focus:outline-rose-600'
                      : 'border-slate-300 focus:border-indigo-600 focus:outline-indigo-600'
                  }`}
                />
                {titleError ? (
                  <p
                    id="complaint-title-error"
                    className="text-xs font-medium text-rose-700"
                  >
                    Error: {titleError}
                  </p>
                ) : null}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="complaint-category"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Category{' '}
                    <span aria-hidden="true" className="text-rose-600">
                      *
                    </span>
                  </label>
                  <select
                    id="complaint-category"
                    name="category"
                    value={category}
                    onChange={(event) =>
                      setCategory(event.target.value as ComplaintCategory)
                    }
                    className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-2 focus:outline-offset-0 focus:outline-indigo-600"
                  >
                    {COMPLAINT_CATEGORIES.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="complaint-location"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Location / address in Vijayawada{' '}
                    <span aria-hidden="true" className="text-rose-600">
                      *
                    </span>
                  </label>
                  <input
                    id="complaint-location"
                    name="location"
                    type="text"
                    required
                    minLength={3}
                    maxLength={200}
                    value={location}
                    onChange={(event) => {
                      setLocation(event.target.value);
                      if (submitError) setSubmitError(null);
                    }}
                    onBlur={() =>
                      setTouched((prev) => ({ ...prev, location: true }))
                    }
                    aria-invalid={Boolean(locationError)}
                    aria-describedby={
                      locationError ? 'complaint-location-error' : undefined
                    }
                    placeholder="e.g., MG Road, Labbipet, Ward 29"
                    className={`min-h-11 w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
                      locationError
                        ? 'border-rose-500 focus:outline-rose-600'
                        : 'border-slate-300 focus:border-indigo-600 focus:outline-indigo-600'
                    }`}
                  />
                  {locationError ? (
                    <p
                      id="complaint-location-error"
                      className="text-xs font-medium text-rose-700"
                    >
                      Error: {locationError}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="complaint-description"
                    className="block text-xs font-semibold text-slate-800"
                  >
                    Detailed description{' '}
                    <span aria-hidden="true" className="text-rose-600">
                      *
                    </span>
                  </label>
                  <span className="text-[11px] text-slate-500">
                    {trimmedDescription.length} / 2000
                  </span>
                </div>
                <textarea
                  id="complaint-description"
                  name="description"
                  rows={4}
                  required
                  minLength={10}
                  maxLength={2000}
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    if (submitError) setSubmitError(null);
                  }}
                  onBlur={() =>
                    setTouched((prev) => ({ ...prev, description: true }))
                  }
                  aria-invalid={Boolean(descriptionError)}
                  aria-describedby={
                    descriptionError ? 'complaint-description-error' : undefined
                  }
                  placeholder="Describe the issue, severity, nearby landmarks, and duration..."
                  className={`w-full rounded-lg border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
                    descriptionError
                      ? 'border-rose-500 focus:outline-rose-600'
                      : 'border-slate-300 focus:border-indigo-600 focus:outline-indigo-600'
                  }`}
                />
                {descriptionError ? (
                  <p
                    id="complaint-description-error"
                    className="text-xs font-medium text-rose-700"
                  >
                    Error: {descriptionError}
                  </p>
                ) : null}
              </div>

              <fieldset className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                <legend className="px-1 text-xs font-semibold text-slate-700">
                  Optional GPS Coordinates (Vijayawada ref: 16.5062, 80.6480)
                </legend>
                <div className="mt-2 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="complaint-latitude"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Latitude (optional)
                    </label>
                    <input
                      id="complaint-latitude"
                      name="latitude"
                      type="text"
                      inputMode="decimal"
                      value={latitudeInput}
                      onChange={(event) => setLatitudeInput(event.target.value)}
                      onBlur={() =>
                        setTouched((prev) => ({ ...prev, latitude: true }))
                      }
                      aria-invalid={Boolean(latitudeError)}
                      aria-describedby={
                        latitudeError ? 'complaint-lat-error' : undefined
                      }
                      placeholder="16.5062"
                      className={`min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
                        latitudeError
                          ? 'border-rose-500 focus:outline-rose-600'
                          : 'border-slate-300 focus:border-indigo-600 focus:outline-indigo-600'
                      }`}
                    />
                    {latitudeError ? (
                      <p
                        id="complaint-lat-error"
                        className="text-xs font-medium text-rose-700"
                      >
                        Error: {latitudeError}
                      </p>
                    ) : null}
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="complaint-longitude"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Longitude (optional)
                    </label>
                    <input
                      id="complaint-longitude"
                      name="longitude"
                      type="text"
                      inputMode="decimal"
                      value={longitudeInput}
                      onChange={(event) => setLongitudeInput(event.target.value)}
                      onBlur={() =>
                        setTouched((prev) => ({ ...prev, longitude: true }))
                      }
                      aria-invalid={Boolean(longitudeError)}
                      aria-describedby={
                        longitudeError ? 'complaint-lng-error' : undefined
                      }
                      placeholder="80.6480"
                      className={`min-h-10 w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
                        longitudeError
                          ? 'border-rose-500 focus:outline-rose-600'
                          : 'border-slate-300 focus:border-indigo-600 focus:outline-indigo-600'
                      }`}
                    />
                    {longitudeError ? (
                      <p
                        id="complaint-lng-error"
                        className="text-xs font-medium text-rose-700"
                      >
                        Error: {longitudeError}
                      </p>
                    ) : null}
                  </div>
                </div>
              </fieldset>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <p className="text-[11px] text-slate-500">
                  Photo attachments are disabled in v1 until Firebase Storage is
                  verified.
                </p>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-11 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                >
                  {submitting ? 'Submitting complaint...' : 'Submit Complaint'}
                </button>
              </div>
            </form>
          </section>
        </div>

        <div className="space-y-6">
          <PanelCard
            title="Submission Guidelines"
            subtitle="How CityPulse records your civic report"
            sourceLabels={['LIVE DATABASE', 'USER REPORTED']}
          >
            <ul className="space-y-3 text-xs leading-relaxed text-slate-600">
              <li className="flex items-start gap-2">
                <MapPin
                  className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                  aria-hidden="true"
                />
                <span>
                  Include clear Vijayawada landmarks (e.g., Benz Circle, MG Road,
                  Prakasam Barrage, Autonagar, Patamata, One Town) for faster
                  department routing.
                </span>
              </li>
              <li>
                Your authenticated UID and account name are attached securely at
                submission time; citizen accounts cannot alter complaint status or
                timestamps after submission.
              </li>
              <li>
                Track status transitions in real time from{' '}
                <Link
                  to="/my-complaints"
                  className="font-semibold text-indigo-600 hover:underline"
                >
                  My Complaints
                </Link>
                .
              </li>
            </ul>
          </PanelCard>

          <CitizenAiAssistant
            draftTitle={title}
            draftDescription={description}
            draftLocation={location}
            declaredCategory={category}
            onApplySuggestedCategory={setCategory}
          />
        </div>
      </div>
    </div>
  );
}
