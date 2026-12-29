import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AIR_QUALITY_TREND_DATA,
  DEMO_SNAPSHOT_TIMESTAMP,
  TRAFFIC_TREND_DATA,
  WATER_MONITORING_DATA,
} from '../../data/vijayawadaData';
import {
  COMPLAINT_CATEGORIES,
  type CitizenComplaint,
} from '../../features/complaints/types';
import type { OpenMeteoAirQualitySnapshot } from '../../features/environment/types';
import { formatIstDateTime, formatIstShortTime } from '../../utils/formatters';
import { PanelCard } from '../ui/PanelCard';

export function TrafficTrendChartCard() {
  return (
    <PanelCard
      title="Traffic Congestion Trends"
      subtitle={`Corridor congestion % across Vijayawada nodes (simulated intraday series · Snapshot ${formatIstDateTime(DEMO_SNAPSHOT_TIMESTAMP)})`}
      sourceLabels={['SIMULATED']}
    >
      <div className="h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={TRAFFIC_TREND_DATA}
            margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#475569' }} />
            <YAxis
              unit="%"
              domain={[0, 100]}
              tick={{ fontSize: 11, fill: '#475569' }}
            />
            <Tooltip
              contentStyle={{
                borderRadius: '8px',
                borderColor: '#e2e8f0',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Line
              type="monotone"
              dataKey="benzCircle"
              name="Benz Circle"
              stroke="#4f46e5"
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="mgRoad"
              name="MG Road"
              stroke="#2563eb"
              strokeWidth={2}
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="kanakaDurgaVaradhi"
              name="Kanaka Durga Varadhi"
              stroke="#0ea5e9"
              strokeWidth={2}
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </PanelCard>
  );
}

export interface AirQualityTrendChartCardProps {
  mode?: 'live' | 'simulated';
  airQuality?: OpenMeteoAirQualitySnapshot | null;
  loading?: boolean;
  error?: string | null;
  lastFetchedAtIst?: string | null;
}

export function AirQualityTrendChartCard({
  mode = 'simulated',
  airQuality = null,
  loading = false,
  error = null,
  lastFetchedAtIst = null,
}: AirQualityTrendChartCardProps = {}) {
  if (mode !== 'live') {
    return (
      <PanelCard
        title="Air Quality Trends"
        subtitle="Citywide AQI & PM2.5 (µg/m³) monitoring trajectory (simulated)"
      >
        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={AIR_QUALITY_TREND_DATA}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#475569' }} />
              <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip
                contentStyle={{
                  borderRadius: '8px',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Area
                type="monotone"
                dataKey="aqi"
                name="AQI Index"
                stroke="#4f46e5"
                fill="#e0e7ff"
                strokeWidth={2}
              />
              <Area
                type="monotone"
                dataKey="pm25"
                name="PM2.5 (µg/m³)"
                stroke="#0284c7"
                fill="#e0f2fe"
                strokeWidth={2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </PanelCard>
    );
  }

  const hourlyData =
    airQuality?.hourlySeries.map((point) => ({
      time: point.timeLabelIst,
      usAqi: point.usAqi,
      pm25: point.pm25,
    })) ?? [];

  const isUnavailable = Boolean(error) || (!loading && !airQuality);
  const subtitle = loading
    ? 'Fetching live Open-Meteo hourly US AQI & PM2.5 model series for Vijayawada...'
    : error
      ? 'Open-Meteo hourly US AQI & PM2.5 series unavailable'
      : airQuality
        ? `Open-Meteo gridded model (US AQI scale & PM2.5 µg/m³, not municipal sensors) · Observed ${airQuality.observationTimeIst}${lastFetchedAtIst ? ` · Updated ${lastFetchedAtIst}` : ''}`
        : 'Open-Meteo hourly US AQI & PM2.5 series unavailable';

  return (
    <PanelCard
      title="Air Quality Trends (US AQI)"
      subtitle={subtitle}
      sourceLabels={isUnavailable ? ['UNAVAILABLE'] : ['EXTERNAL API']}
    >
      {error ? (
        <div
          role="alert"
          className="flex h-64 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-4 text-center text-xs text-rose-700"
        >
          {error}
        </div>
      ) : loading ? (
        <div className="flex h-64 items-center justify-center text-xs text-slate-500">
          Loading Open-Meteo hourly air quality trajectory...
        </div>
      ) : !airQuality || hourlyData.length === 0 ? (
        <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-xs text-slate-500">
          No hourly Open-Meteo air quality points are currently available.
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <span>
              Scale:{' '}
              <strong className="font-semibold text-slate-800">
                US AQI ({airQuality.primaryClassification.categoryLabel})
              </strong>
              {airQuality.europeanClassification
                ? ` · Separate European AQI: ${airQuality.europeanAqi} (${airQuality.europeanClassification.categoryLabel})`
                : ''}
            </span>
            <span>
              16.5062° N, 80.6480° E · External model estimate
            </span>
          </div>
          <div className="h-60 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={hourlyData}
                margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="time" tick={{ fontSize: 10, fill: '#475569' }} />
                <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    borderColor: '#e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Area
                  type="monotone"
                  dataKey="usAqi"
                  name="US AQI (Open-Meteo)"
                  stroke="#0284c7"
                  fill="#e0f2fe"
                  strokeWidth={2}
                  connectNulls
                />
                <Area
                  type="monotone"
                  dataKey="pm25"
                  name="PM2.5 (µg/m³)"
                  stroke="#4f46e5"
                  fill="#e0e7ff"
                  strokeWidth={2}
                  connectNulls
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </PanelCard>
  );
}

interface IncidentStatisticsChartCardProps {
  complaints: CitizenComplaint[];
  loading?: boolean;
  error?: string | null;
  restrictedReason?: string | null;
  lastUpdatedAt?: string | null;
}

export function IncidentStatisticsChartCard({
  complaints,
  loading = false,
  error = null,
  restrictedReason = null,
  lastUpdatedAt = null,
}: IncidentStatisticsChartCardProps) {
  const categoryStats = COMPLAINT_CATEGORIES.map((category) => {
    const matching = complaints.filter((item) => item.category === category);
    const submitted = matching.filter((item) => item.status === 'submitted').length;
    const inProgress = matching.filter(
      (item) =>
        item.status === 'in_review' ||
        item.status === 'assigned' ||
        item.status === 'in_progress',
    ).length;
    const closed = matching.filter(
      (item) => item.status === 'resolved' || item.status === 'rejected',
    ).length;

    return {
      category,
      submitted,
      inProgress,
      closed,
      total: matching.length,
    };
  }).filter((row) => row.total > 0);

  const isUnavailable = Boolean(restrictedReason || error);
  const subtitle = restrictedReason
    ? restrictedReason
    : error
      ? 'Unable to load live complaint counts from Firestore'
      : `Calculated from live Firestore complaints${lastUpdatedAt ? ` · Synced ${formatIstShortTime(lastUpdatedAt)}` : ''}`;

  return (
    <PanelCard
      title="Complaint & Grievance Statistics"
      subtitle={subtitle}
      sourceLabels={
        isUnavailable ? ['UNAVAILABLE'] : ['LIVE DATABASE', 'USER REPORTED']
      }
    >
      {restrictedReason ? (
        <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-xs text-slate-600">
          {restrictedReason}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex h-64 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 px-4 text-center text-xs text-rose-700"
        >
          {error}
        </div>
      ) : loading ? (
        <div className="flex h-64 items-center justify-center text-xs text-slate-500">
          Calculating live statistics from Firestore...
        </div>
      ) : categoryStats.length === 0 ? (
        <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 text-center text-xs text-slate-500">
          No complaints recorded in Firestore yet. Statistics will appear automatically when records exist.
        </div>
      ) : (
        <div className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={categoryStats}
              margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
              <XAxis dataKey="category" tick={{ fontSize: 10, fill: '#475569' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
              <Tooltip
                contentStyle={{
                  borderRadius: '8px',
                  borderColor: '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="submitted" name="Submitted" stackId="a" fill="#f97316" />
              <Bar
                dataKey="inProgress"
                name="In Review / Progress"
                stackId="a"
                fill="#3b82f6"
              />
              <Bar
                dataKey="closed"
                name="Resolved / Closed"
                stackId="a"
                fill="#10b981"
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </PanelCard>
  );
}

export function WaterSupplyChartCard() {
  return (
    <PanelCard
      title="Water Supply Monitoring"
      subtitle={`Delivered supply vs. municipal demand in MLD (simulated Prakasam Barrage feed · Snapshot ${formatIstDateTime(DEMO_SNAPSHOT_TIMESTAMP)})`}
      sourceLabels={['SIMULATED']}
    >
      <div className="h-64 w-full min-w-0">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={WATER_MONITORING_DATA}
            margin={{ top: 8, right: 12, left: -12, bottom: 0 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
            <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#475569' }} />
            <YAxis unit=" MLD" tick={{ fontSize: 11, fill: '#475569' }} />
            <Tooltip
              contentStyle={{
                borderRadius: '8px',
                borderColor: '#e2e8f0',
                fontSize: '12px',
              }}
            />
            <Legend wrapperStyle={{ fontSize: '12px' }} />
            <Bar
              dataKey="supplyMld"
              name="Supply (MLD)"
              fill="#2563eb"
              radius={[4, 4, 0, 0]}
            />
            <Bar
              dataKey="demandMld"
              name="Demand (MLD)"
              fill="#94a3b8"
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </PanelCard>
  );
}
