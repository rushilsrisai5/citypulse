import { Database } from 'lucide-react';
import { formatIstDateTime } from '../../utils/formatters';

interface DemoDataBannerProps {
  timestamp: string;
  contextLabel?: string;
}

export function DemoDataBanner({
  timestamp,
  contextLabel = 'All telemetry, map overlays, and trend series are simulated demonstration records.',
}: DemoDataBannerProps) {
  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-slate-700"
    >
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
          <Database className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
        <div>
          <span className="mr-2 inline-flex items-center rounded bg-indigo-600 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-white uppercase">
            DEMO DATA · SIMULATED
          </span>
          <span className="font-medium text-slate-800">{contextLabel}</span>
        </div>
      </div>
      <div className="text-slate-600">
        Snapshot: <span className="font-medium text-slate-900">{formatIstDateTime(timestamp)}</span>
      </div>
    </div>
  );
}
