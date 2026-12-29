import {
  AlertCircle,
  CloudSun,
  Compass,
  Droplets,
  Gauge,
  RefreshCw,
  Thermometer,
  Wind,
} from 'lucide-react';
import { AirQualityTrendChartCard } from '../components/dashboard/DashboardCharts';
import {
  PanelCard,
  SeverityBadge,
  SourceBadge,
} from '../components/ui/PanelCard';
import {
  classifyEuropeanAqi,
  classifyUsAqi,
  VIJAYAWADA_ENVIRONMENT_COORDINATES,
} from '../features/environment/environmentService';
import { useLiveEnvironment } from '../features/environment/useLiveEnvironment';

export function EnvironmentPage() {
  const environment = useLiveEnvironment();
  const {
    status,
    loading,
    refreshing,
    weather,
    airQuality,
    weatherError,
    airQualityError,
    error,
    lastFetchedAtIst,
    attribution,
    refresh,
  } = environment;

  const isTotalFailure = status === 'unavailable' || status === 'error';
  const headerSourceLabel = isTotalFailure ? 'UNAVAILABLE' : 'EXTERNAL API';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Environment &amp; Air Quality
            </h1>
            <SourceBadge label={headerSourceLabel} />
          </div>
          <p className="mt-1 text-sm text-slate-600">
            Live Open-Meteo weather &amp; atmospheric model grid data for
            Vijayawada ({VIJAYAWADA_ENVIRONMENT_COORDINATES.latitude}° N,{' '}
            {VIJAYAWADA_ENVIRONMENT_COORDINATES.longitude}° E) — external model
            estimates, not physical municipal sensor readings.
          </p>
        </div>

        <button
          type="button"
          disabled={loading || refreshing}
          onClick={refresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          {refreshing ? 'Refreshing...' : 'Refresh Telemetry'}
        </button>
      </div>

      <div
        role="status"
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
          isTotalFailure
            ? 'border-rose-200 bg-rose-50 text-rose-900'
            : status === 'partial_success'
              ? 'border-amber-200 bg-amber-50 text-amber-900'
              : 'border-sky-200 bg-sky-50/70 text-slate-700'
        }`}
      >
        <div className="flex items-start gap-2.5">
          <span
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white ${
              isTotalFailure
                ? 'bg-rose-600'
                : status === 'partial_success'
                  ? 'bg-amber-600'
                  : 'bg-sky-600'
            }`}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <SourceBadge label={headerSourceLabel} />
              <span className="font-semibold text-slate-900">
                Open-Meteo Gridded Model ({VIJAYAWADA_ENVIRONMENT_COORDINATES.latitude}
                , {VIJAYAWADA_ENVIRONMENT_COORDINATES.longitude})
              </span>
            </div>
            <p className="text-slate-700">{attribution.notice}</p>
            {error ? (
              <p className="font-medium text-rose-800">{error}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-0.5 text-right text-[11px] text-slate-600">
          <p>
            Last fetched:{' '}
            <span className="font-semibold text-slate-900">
              {lastFetchedAtIst ?? (loading ? 'Syncing...' : 'Unavailable')}
            </span>
          </p>
          {weather ? (
            <p>
              Weather obs:{' '}
              <span className="font-medium text-slate-800">
                {weather.observationTimeIst}
              </span>
            </p>
          ) : null}
          {airQuality ? (
            <p>
              Air quality obs:{' '}
              <span className="font-medium text-slate-800">
                {airQuality.observationTimeIst}
              </span>
            </p>
          ) : null}
        </div>
      </div>

      <section
        aria-label="Live Open-Meteo weather and AQI summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Temperature &amp; Condition
            </span>
            <SourceBadge label={weather ? 'EXTERNAL API' : loading ? 'EXTERNAL API' : 'UNAVAILABLE'} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <Thermometer className="h-4 w-4 text-sky-600" aria-hidden="true" />
            <p className="text-2xl font-bold text-slate-900">
              {loading
                ? 'Syncing...'
                : weather
                  ? `${weather.temperatureC} °C`
                  : 'Unavailable'}
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {weather
              ? `${weather.weatherLabel} · Feels like ${weather.apparentTemperatureC} °C`
              : weatherError ?? 'Weather telemetry awaiting sync'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Humidity, Wind &amp; Precip
            </span>
            <SourceBadge label={weather ? 'EXTERNAL API' : loading ? 'EXTERNAL API' : 'UNAVAILABLE'} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <Droplets className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <p className="text-2xl font-bold text-slate-900">
              {loading
                ? 'Syncing...'
                : weather
                  ? `${weather.relativeHumidityPct}% RH`
                  : 'Unavailable'}
            </p>
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {weather
              ? `Wind ${weather.windSpeedKmh} km/h · Precip ${weather.precipitationMm} mm`
              : weatherError ?? 'Meteorological feed unavailable'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Primary Scale · US AQI
            </span>
            <SourceBadge label={airQuality ? 'EXTERNAL API' : loading ? 'EXTERNAL API' : 'UNAVAILABLE'} />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <Gauge className="h-4 w-4 text-sky-600" aria-hidden="true" />
              <p className="text-2xl font-bold text-slate-900">
                {loading
                  ? 'Syncing...'
                  : airQuality
                    ? `${airQuality.usAqi} US AQI`
                    : 'Unavailable'}
              </p>
            </div>
            {airQuality ? (
              <SeverityBadge
                level={airQuality.primaryClassification.severity}
                customLabel={airQuality.primaryClassification.categoryLabel}
              />
            ) : null}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {airQuality
              ? `PM2.5: ${airQuality.pm25} µg/m³ · US EPA AQI scale`
              : airQualityError ?? 'US AQI awaiting sync'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-slate-500">
              Secondary Scale · European AQI
            </span>
            <SourceBadge label={airQuality ? 'EXTERNAL API' : loading ? 'EXTERNAL API' : 'UNAVAILABLE'} />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <Wind className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <p className="text-2xl font-bold text-slate-900">
                {loading
                  ? 'Syncing...'
                  : airQuality
                    ? airQuality.europeanAqi !== null
                      ? `${airQuality.europeanAqi} EU AQI`
                      : 'Not Reported'
                    : 'Unavailable'}
              </p>
            </div>
            {airQuality?.europeanClassification ? (
              <SeverityBadge
                level={airQuality.europeanClassification.severity}
                customLabel={airQuality.europeanClassification.categoryLabel}
              />
            ) : null}
          </div>
          <p className="mt-1 text-xs text-slate-600">
            {airQuality
              ? `PM10: ${airQuality.pm10} µg/m³ · EEA European AQI scale`
              : airQualityError ?? 'European AQI awaiting sync'}
          </p>
        </div>
      </section>

      <AirQualityTrendChartCard
        mode="live"
        airQuality={airQuality}
        loading={loading}
        error={airQualityError}
        lastFetchedAtIst={lastFetchedAtIst}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <PanelCard
          title="Current Meteorological Observations"
          subtitle={`Open-Meteo Weather API · Grid (${VIJAYAWADA_ENVIRONMENT_COORDINATES.latitude}, ${VIJAYAWADA_ENVIRONMENT_COORDINATES.longitude})`}
          sourceLabels={
            weather
              ? ['EXTERNAL API']
              : loading
                ? ['EXTERNAL API']
                : ['UNAVAILABLE']
          }
        >
          {loading ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Loading current Open-Meteo Weather model observations...
            </p>
          ) : !weather ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                aria-hidden="true"
              />
              <span>
                {weatherError ??
                  'Open-Meteo Weather observations are currently unavailable.'}
              </span>
            </div>
          ) : (
            <dl className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <dt className="text-slate-500">Air Temperature (2m)</dt>
                <dd className="mt-1 text-base font-bold text-slate-900">
                  {weather.temperatureC} °C
                </dd>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <dt className="text-slate-500">Apparent (Feels-Like) Temp</dt>
                <dd className="mt-1 text-base font-bold text-slate-900">
                  {weather.apparentTemperatureC} °C
                </dd>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <dt className="text-slate-500">Relative Humidity</dt>
                <dd className="mt-1 text-base font-bold text-slate-900">
                  {weather.relativeHumidityPct}% RH
                </dd>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <dt className="text-slate-500">Wind Speed (10m)</dt>
                <dd className="mt-1 text-base font-bold text-slate-900">
                  {weather.windSpeedKmh} km/h
                </dd>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <dt className="text-slate-500">Precipitation</dt>
                <dd className="mt-1 text-base font-bold text-slate-900">
                  {weather.precipitationMm} mm
                </dd>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                <dt className="text-slate-500">Weather Condition (WMO)</dt>
                <dd className="mt-1 flex items-center gap-1.5 font-semibold text-slate-900">
                  <CloudSun className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  <span>
                    {weather.weatherLabel} (Code {weather.weatherCode})
                  </span>
                </dd>
              </div>
              <div className="rounded-lg border border-slate-100 bg-white p-3 sm:col-span-2">
                <dt className="text-slate-500">Observation &amp; Fetch Timestamps</dt>
                <dd className="mt-1 text-slate-800">
                  Observed: <span className="font-medium">{weather.observationTimeIst}</span> ·
                  Last fetched: <span className="font-medium">{weather.fetchedAtIst}</span>
                </dd>
              </div>
            </dl>
          )}
        </PanelCard>

        <PanelCard
          title="Air Quality Scales & Pollutant Breakdown"
          subtitle="US AQI (Primary) and European AQI (Secondary) evaluated independently · External model grid"
          sourceLabels={
            airQuality
              ? ['EXTERNAL API']
              : loading
                ? ['EXTERNAL API']
                : ['UNAVAILABLE']
          }
        >
          {loading ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Loading Open-Meteo Air Quality scale and pollutant readings...
            </p>
          ) : !airQuality ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
                aria-hidden="true"
              />
              <span>
                {airQualityError ??
                  'Open-Meteo Air Quality data is currently unavailable.'}
              </span>
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-sky-200 bg-sky-50/50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sky-900">
                      Primary Scale: US AQI
                    </span>
                    <SeverityBadge
                      level={airQuality.primaryClassification.severity}
                      customLabel={airQuality.primaryClassification.categoryLabel}
                    />
                  </div>
                  <p className="mt-1.5 text-xl font-bold text-slate-900">
                    {airQuality.usAqi} US AQI
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600">
                    US EPA AQI breakpoints (0–500+). Used for dashboard KPI and
                    primary trend alerts.
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">
                      Secondary Scale: European AQI
                    </span>
                    {airQuality.europeanClassification ? (
                      <SeverityBadge
                        level={airQuality.europeanClassification.severity}
                        customLabel={
                          airQuality.europeanClassification.categoryLabel
                        }
                      />
                    ) : null}
                  </div>
                  <p className="mt-1.5 text-xl font-bold text-slate-900">
                    {airQuality.europeanAqi !== null
                      ? `${airQuality.europeanAqi} EU AQI`
                      : 'Not reported'}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600">
                    EEA European AQI breakpoints (0–100+); displayed separately
                    and never combined with US AQI.
                  </p>
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <dt className="text-slate-500">PM2.5</dt>
                  <dd className="mt-1 font-bold text-slate-900">
                    {airQuality.pm25} µg/m³
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <dt className="text-slate-500">PM10</dt>
                  <dd className="mt-1 font-bold text-slate-900">
                    {airQuality.pm10} µg/m³
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <dt className="text-slate-500">NO₂</dt>
                  <dd className="mt-1 font-bold text-slate-900">
                    {airQuality.nitrogenDioxide} µg/m³
                  </dd>
                </div>
                <div className="rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <dt className="text-slate-500">Ozone (O₃)</dt>
                  <dd className="mt-1 font-bold text-slate-900">
                    {airQuality.ozone} µg/m³
                  </dd>
                </div>
              </dl>

              <p className="text-[11px] text-slate-500">
                Observed: <span className="font-medium text-slate-700">{airQuality.observationTimeIst}</span> ·
                Last fetched: <span className="font-medium text-slate-700">{airQuality.fetchedAtIst}</span>
              </p>
            </div>
          )}
        </PanelCard>
      </div>

      <PanelCard
        title="Hourly Model Grid Observations — Vijayawada (16.5062, 80.6480)"
        subtitle="Open-Meteo atmospheric grid time series (replaces synthetic municipal station rows; not physical street sensor readings)"
        sourceLabels={
          airQuality
            ? ['EXTERNAL API']
            : loading
              ? ['EXTERNAL API']
              : ['UNAVAILABLE']
        }
      >
        {loading ? (
          <p className="py-8 text-center text-xs text-slate-500">
            Loading Open-Meteo hourly grid observations...
          </p>
        ) : !airQuality ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-4 text-xs text-rose-800"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-rose-600"
              aria-hidden="true"
            />
            <span>
              {airQualityError ??
                'Hourly Open-Meteo air quality observations are unavailable.'}
            </span>
          </div>
        ) : airQuality.hourlySeries.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No hourly Open-Meteo observations were returned for this period.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <caption className="sr-only">
                Hourly Open-Meteo model grid air quality observations for
                Vijayawada (16.5062, 80.6480)
              </caption>
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase">
                  <th scope="col" className="py-2.5 pr-4">
                    Time (IST)
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    Grid Coordinate
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    US AQI (Primary)
                  </th>
                  <th scope="col" className="py-2.5 pr-4">
                    European AQI (Secondary)
                  </th>
                  <th scope="col" className="py-2.5">
                    PM2.5
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {airQuality.hourlySeries.map((point) => {
                  const usClass =
                    point.usAqi !== null ? classifyUsAqi(point.usAqi) : null;
                  const euClass =
                    point.europeanAqi !== null
                      ? classifyEuropeanAqi(point.europeanAqi)
                      : null;

                  return (
                    <tr key={point.timeIso} className="hover:bg-slate-50/70">
                      <td className="py-2.5 pr-4 font-medium text-slate-900">
                        {point.timeLabelIst}
                      </td>
                      <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-600">
                        {airQuality.coordinates.latitude},{' '}
                        {airQuality.coordinates.longitude}
                      </td>
                      <td className="py-2.5 pr-4">
                        {usClass ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-900">
                              {usClass.value} US AQI
                            </span>
                            <SeverityBadge
                              level={usClass.severity}
                              customLabel={usClass.categoryLabel}
                            />
                          </div>
                        ) : (
                          <span className="text-slate-400">Unavailable</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-4">
                        {euClass ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-slate-800">
                              {euClass.value} EU AQI
                            </span>
                            <SeverityBadge
                              level={euClass.severity}
                              customLabel={euClass.categoryLabel}
                            />
                          </div>
                        ) : (
                          <span className="text-slate-400">Not reported</span>
                        )}
                      </td>
                      <td className="py-2.5 text-slate-700">
                        {point.pm25 !== null ? `${point.pm25} µg/m³` : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>
    </div>
  );
}
