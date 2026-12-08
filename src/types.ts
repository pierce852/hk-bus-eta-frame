export type ThemeMode = 'dark' | 'eink';

export interface GeoCoords {
  lat: number;
  lng: number;
  updatedAt: number;
}

export interface SavedBusItem {
  /** Unique ID: `${routeKey}__${seq}__${dropoffSeq}` (or legacy `${routeKey}__${seq}`) */
  id: string;
  /** Key in hk-bus-eta EtaDb.routeList */
  routeKey: string;
  /** Route number e.g. "87D" */
  route: string;
  /** Route terminus destination in Traditional Chinese e.g. "紅磡站" */
  destTc: string;
  /** Route origin in Traditional Chinese */
  origTc: string;
  /** Boarding stop sequence index (0-based in route stops array) */
  seq: number;
  /** Boarding stop ID */
  stopId: string;
  /** Boarding stop name in Traditional Chinese e.g. "耀安邨" */
  stopNameTc: string;
  /** Alighting (dropoff) stop sequence index (optional for backwards compatibility) */
  dropoffSeq?: number;
  /** Alighting stop ID */
  dropoffStopId?: string;
  /** Alighting stop name in Traditional Chinese e.g. "聖安德烈堂" */
  dropoffStopNameTc?: string;
  /** Operator code(s) */
  co: string[];
}

export interface EtaMinutesResult {
  /** Next 2 arrival minutes (0 means arriving/due). Empty if no upcoming bus */
  minutes: number[];
  /** Raw remark if no numeric ETA */
  remark?: string;
  error?: boolean;
}

export interface WeatherData {
  place: string;
  temperature: number | null;
  iconCode: number | null;
  conditionText: string;
  symbol: string;
  humidity: number | null;
  updatedAt: string;
  availablePlaces: string[];
}
