import type { DataProvenanceLabel, SeverityLevel } from '../../types/citypulse.ts';

export interface EnvironmentCoordinates {
  latitude: number;
  longitude: number;
}

export interface ExternalDataAttribution {
  provider: 'Open-Meteo';
  modelType: 'external_gridded_model';
  sourceLabel: Extract<DataProvenanceLabel, 'EXTERNAL API'>;
  notice: string;
}

export type AqiScale = 'US_AQI' | 'EUROPEAN_AQI';

export interface AqiClassification {
  scale: AqiScale;
  value: number;
  categoryLabel: string;
  severity: SeverityLevel;
}

export interface OpenMeteoWeatherSnapshot {
  temperatureC: number;
  apparentTemperatureC: number;
  relativeHumidityPct: number;
  windSpeedKmh: number;
  precipitationMm: number;
  weatherCode: number;
  weatherLabel: string;
  observationTimeIso: string;
  observationTimeIst: string;
  fetchedAtIso: string;
  fetchedAtIst: string;
  coordinates: EnvironmentCoordinates;
  attribution: ExternalDataAttribution;
}

export interface HourlyAirQualityPoint {
  timeIso: string;
  timeLabelIst: string;
  usAqi: number | null;
  europeanAqi: number | null;
  pm25: number | null;
}

export interface OpenMeteoAirQualitySnapshot {
  usAqi: number;
  europeanAqi: number | null;
  pm25: number;
  pm10: number;
  nitrogenDioxide: number;
  ozone: number;
  primaryClassification: AqiClassification;
  europeanClassification: AqiClassification | null;
  hourlySeries: HourlyAirQualityPoint[];
  observationTimeIso: string;
  observationTimeIst: string;
  fetchedAtIso: string;
  fetchedAtIst: string;
  coordinates: EnvironmentCoordinates;
  attribution: ExternalDataAttribution;
}

export type EnvironmentApiErrorCode =
  | 'invalid_coordinates'
  | 'timeout'
  | 'http_error'
  | 'network_error'
  | 'malformed_response'
  | 'aborted';

export type ApiFetchResult<T> =
  | {
      ok: true;
      data: T;
    }
  | {
      ok: false;
      code: EnvironmentApiErrorCode;
      error: string;
    };

export type EnvironmentLoadStatus =
  | 'loading'
  | 'success'
  | 'partial_success'
  | 'unavailable'
  | 'error';

export interface LiveEnvironmentResult {
  status: Exclude<EnvironmentLoadStatus, 'loading'>;
  weather: OpenMeteoWeatherSnapshot | null;
  airQuality: OpenMeteoAirQualitySnapshot | null;
  weatherError: string | null;
  airQualityError: string | null;
  lastFetchedAtIso: string | null;
  lastFetchedAtIst: string | null;
  attribution: ExternalDataAttribution;
}

export interface LiveEnvironmentState extends Omit<LiveEnvironmentResult, 'status'> {
  status: EnvironmentLoadStatus;
  loading: boolean;
  refreshing: boolean;
  error: string | null;
  refresh: () => void;
}
