import type { ReactNode } from 'react';
import type { DataProvenanceLabel, SeverityLevel } from '../../types/citypulse';
import { SEVERITY_STYLES } from '../../utils/formatters';

interface SeverityBadgeProps {
  level: SeverityLevel;
  customLabel?: string;
}

export function SeverityBadge({ level, customLabel }: SeverityBadgeProps) {
  const style = SEVERITY_STYLES[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.badgeBg} ${style.badgeText}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dotColor}`} aria-hidden="true" />
      {customLabel ?? style.label}
    </span>
  );
}

const PROVENANCE_STYLES: Record<DataProvenanceLabel, string> = {
  'LIVE DATABASE': 'border-emerald-200 bg-emerald-50 text-emerald-700',
  'EXTERNAL API': 'border-sky-200 bg-sky-50 text-sky-700',
  'OFFICIAL ADVISORY': 'border-indigo-200 bg-indigo-50 text-indigo-700',
  'USER REPORTED': 'border-teal-200 bg-teal-50 text-teal-700',
  'AI ADVISORY': 'border-violet-200 bg-violet-50 text-violet-700',
  'AI FALLBACK': 'border-slate-200 bg-slate-100 text-slate-700',
  SIMULATED: 'border-amber-200 bg-amber-50 text-amber-800',
  UNAVAILABLE: 'border-rose-200 bg-rose-50 text-rose-700',
};

interface SourceBadgeProps {
  label: DataProvenanceLabel;
}

export function SourceBadge({ label }: SourceBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${PROVENANCE_STYLES[label]}`}
    >
      {label}
    </span>
  );
}

interface DemoBadgeProps {
  label?: DataProvenanceLabel;
}

export function DemoBadge({ label = 'SIMULATED' }: DemoBadgeProps) {
  return <SourceBadge label={label} />;
}

interface PanelCardProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  sourceLabels?: readonly DataProvenanceLabel[] | null;
}

export function PanelCard({
  title,
  subtitle,
  action,
  children,
  className = '',
  sourceLabels = ['SIMULATED'],
}: PanelCardProps) {
  return (
    <section
      className={`rounded-xl border border-slate-200 bg-white shadow-xs ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {sourceLabels?.map((badge) => (
              <SourceBadge key={badge} label={badge} />
            ))}
          </div>
          {subtitle ? (
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}
