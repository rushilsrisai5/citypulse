import {
  AlertTriangle,
  Car,
  Droplets,
  Recycle,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  Minus,
  Wind,
} from 'lucide-react';
import type { KpiMetric } from '../../types/citypulse';
import { formatIstShortTime } from '../../utils/formatters';
import { SeverityBadge, SourceBadge } from '../ui/PanelCard';

interface KpiCardProps {
  metric: KpiMetric;
}

const CATEGORY_ICON_MAP = {
  incidents: AlertTriangle,
  traffic: Car,
  environment: Wind,
  water: Droplets,
  waste: Recycle,
  emergency: ShieldAlert,
};

export function KpiCard({ metric }: KpiCardProps) {
  const Icon = CATEGORY_ICON_MAP[metric.category];
  const TrendIcon =
    metric.trendDirection === 'up'
      ? TrendingUp
      : metric.trendDirection === 'down'
        ? TrendingDown
        : Minus;

  return (
    <article className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-indigo-200">
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="text-xs font-semibold text-slate-600">
                {metric.label}
              </h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                {(
                  metric.provenanceLabels ??
                  (metric.isSimulated
                    ? ['SIMULATED']
                    : metric.source === 'unavailable'
                      ? ['UNAVAILABLE']
                      : metric.source === 'external'
                        ? ['EXTERNAL API']
                        : ['LIVE DATABASE'])
                ).map((label) => (
                  <SourceBadge key={label} label={label} />
                ))}
              </div>
            </div>
          </div>
          <SeverityBadge level={metric.status} />
        </div>

        <p className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
          {metric.value}
        </p>
        <p className="mt-1 text-xs text-slate-500">{metric.sublabel}</p>
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-500">
        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
          <TrendIcon className="h-3.5 w-3.5 text-indigo-600" aria-hidden="true" />
          {metric.trend}
        </span>
        <span>{formatIstShortTime(metric.timestamp)}</span>
      </div>
    </article>
  );
}
