import type { SeverityLevel } from '../types/citypulse';

const IST_TIMEZONE = 'Asia/Kolkata';

const dateTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  weekday: 'short',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: true,
});

const shortTimeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  hour: '2-digit',
  minute: '2-digit',
  hour12: true,
});

export function formatIstDateTime(date: Date | string): string {
  const parsed = typeof date === 'string' ? new Date(date) : date;
  return `${dateTimeFormatter.format(parsed)} IST`;
}

export function formatIstShortTime(date: Date | string): string {
  const parsed = typeof date === 'string' ? new Date(date) : date;
  return `${shortTimeFormatter.format(parsed)} IST`;
}

export const SEVERITY_STYLES: Record<
  SeverityLevel,
  {
    label: string;
    badgeBg: string;
    badgeText: string;
    dotColor: string;
    hex: string;
  }
> = {
  normal: {
    label: 'Normal',
    badgeBg: 'bg-emerald-50 border-emerald-200',
    badgeText: 'text-emerald-700',
    dotColor: 'bg-emerald-500',
    hex: '#10b981',
  },
  moderate: {
    label: 'Moderate',
    badgeBg: 'bg-amber-50 border-amber-200',
    badgeText: 'text-amber-700',
    dotColor: 'bg-amber-500',
    hex: '#f59e0b',
  },
  high: {
    label: 'Elevated',
    badgeBg: 'bg-orange-50 border-orange-200',
    badgeText: 'text-orange-700',
    dotColor: 'bg-orange-500',
    hex: '#f97316',
  },
  critical: {
    label: 'Critical',
    badgeBg: 'bg-rose-50 border-rose-200',
    badgeText: 'text-rose-700',
    dotColor: 'bg-rose-600',
    hex: '#e11d48',
  },
};
