import { AlertCircle, Lock, RefreshCw } from 'lucide-react';
import type { DataProvenanceLabel } from '../../types/citypulse';
import { formatIstDateTime } from '../../utils/formatters';
import { SourceBadge } from './PanelCard';

interface DataStateNoticeProps {
  variant: 'loading' | 'unavailable' | 'error' | 'empty' | 'restricted';
  title: string;
  message: string;
  sourceLabel?: DataProvenanceLabel;
  timestampIso?: string | null;
  onRetry?: () => void;
  retryBusy?: boolean;
}

export function DataStateNotice({
  variant,
  title,
  message,
  sourceLabel,
  timestampIso = null,
  onRetry,
  retryBusy = false,
}: DataStateNoticeProps) {
  const isErrorLike = variant === 'error' || variant === 'unavailable';
  const isRestricted = variant === 'restricted';

  const containerClass = isErrorLike
    ? 'border-rose-200 bg-rose-50 text-rose-900'
    : isRestricted
      ? 'border-slate-200 bg-slate-50 text-slate-700'
      : 'border-dashed border-slate-200 bg-slate-50 text-slate-600';

  return (
    <div
      role={isErrorLike ? 'alert' : 'status'}
      className={`flex flex-wrap items-start justify-between gap-3 rounded-lg border p-4 text-xs ${containerClass}`}
    >
      <div className="flex items-start gap-2.5">
        {isRestricted ? (
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" aria-hidden="true" />
        ) : (
          <AlertCircle
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              isErrorLike ? 'text-rose-600' : 'text-slate-500'
            }`}
            aria-hidden="true"
          />
        )}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold">{title}</span>
            {sourceLabel ? <SourceBadge label={sourceLabel} /> : null}
          </div>
          <p className="leading-relaxed">{message}</p>
          {timestampIso ? (
            <p className="text-[11px] opacity-80">
              Checked: {formatIstDateTime(timestampIso)}
            </p>
          ) : null}
        </div>
      </div>

      {onRetry ? (
        <button
          type="button"
          disabled={retryBusy}
          onClick={onRetry}
          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3 w-3 ${retryBusy ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {retryBusy ? 'Retrying...' : 'Retry'}
        </button>
      ) : null}
    </div>
  );
}

interface ProvenanceStripProps {
  sourceLabel?: DataProvenanceLabel | null;
  loadingBadgeText?: string | null;
  summary: string;
  detail: string;
  timestampIso?: string | null;
  timestampPrefix?: string;
  onRefresh?: () => void;
  refreshing?: boolean;
}

export function ProvenanceStrip({
  sourceLabel = null,
  loadingBadgeText = null,
  summary,
  detail,
  timestampIso = null,
  timestampPrefix = 'Updated',
  onRefresh,
  refreshing = false,
}: ProvenanceStripProps) {
  const toneClass =
    sourceLabel === 'UNAVAILABLE'
      ? 'border-rose-200 bg-rose-50 text-rose-900'
      : sourceLabel === 'EXTERNAL API'
        ? 'border-sky-200 bg-sky-50/70 text-slate-700'
        : sourceLabel === 'LIVE DATABASE'
          ? 'border-emerald-200 bg-emerald-50/70 text-slate-700'
          : !sourceLabel
            ? 'border-slate-200 bg-slate-50 text-slate-700'
            : 'border-indigo-200 bg-indigo-50/70 text-slate-700';

  return (
    <div
      role="status"
      className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${toneClass}`}
    >
      <div className="space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          {sourceLabel ? (
            <SourceBadge label={sourceLabel} />
          ) : loadingBadgeText ? (
            <span className="inline-flex items-center rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-600 uppercase">
              {loadingBadgeText}
            </span>
          ) : null}
          <span className="font-semibold text-slate-900">{summary}</span>
        </div>
        <p className="text-slate-700">{detail}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
        {timestampIso ? (
          <span>
            {timestampPrefix}:{' '}
            <strong className="font-semibold text-slate-900">
              {formatIstDateTime(timestampIso)}
            </strong>
          </span>
        ) : null}
        {onRefresh ? (
          <button
            type="button"
            disabled={refreshing}
            onClick={onRefresh}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {refreshing ? 'Refreshing...' : 'Refresh'}
          </button>
        ) : null}
      </div>
    </div>
  );
}
