import { Eye, EyeOff } from 'lucide-react';
import { useId, useState } from 'react';

interface PasswordFieldProps {
  id: string;
  name: string;
  label: string;
  value: string;
  autoComplete: 'current-password' | 'new-password';
  hint?: string;
  error?: string;
  minLength?: number;
  enterKeyHint?: 'done' | 'next';
  onChange: (value: string) => void;
  onBlur?: () => void;
}

export function PasswordField({
  id,
  name,
  label,
  value,
  autoComplete,
  hint,
  error,
  minLength,
  enterKeyHint = 'done',
  onChange,
  onBlur,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const hintId = useId();
  const errorId = useId();
  const warningId = useId();

  const describedBy =
    [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') ||
    undefined;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="block text-xs font-semibold text-slate-800">
          {label} <span aria-hidden="true" className="text-rose-600">*</span>
        </label>
      </div>

      {hint ? (
        <p id={hintId} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}

      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? 'text' : 'password'}
          value={value}
          required
          minLength={minLength}
          autoComplete={autoComplete}
          enterKeyHint={enterKeyHint}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          className={`min-h-11 w-full rounded-lg border bg-white py-2.5 pr-11 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-2 focus:outline-offset-0 ${
            error
              ? 'border-rose-500 focus:outline-rose-600'
              : 'border-slate-300 focus:border-indigo-600 focus:outline-indigo-600'
          }`}
        />

        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-pressed={visible}
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-describedby={warningId}
          className="absolute top-1/2 right-1.5 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
        >
          {visible ? (
            <EyeOff className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Eye className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        <span id={warningId} className="sr-only">
          Toggling visibility displays your password on screen.
        </span>
      </div>

      {error ? (
        <p id={errorId} className="text-xs font-medium text-rose-700">
          Error: {error}
        </p>
      ) : null}
    </div>
  );
}
