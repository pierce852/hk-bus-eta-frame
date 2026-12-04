export type ThemeMode = 'dark' | 'eink';

export interface GeoCoords {
  lat: number;
  lng: number;
  updatedAt: number;
}

export interface SavedBusItem {
  /** Unique ID: `${routeKey}__${seq}` */
  id: string;
  /** Key in hk-bus-eta EtaDb.routeList */
  routeKey: string;
  /** Route number e.g. "52X" */
  route: string;
  /** Destination in Traditional Chinese e.g. "屯門市中心" */
  destTc: string;
  /** Origin in Traditional Chinese */
  origTc: string;
  /** Stop sequence index (0-based in route stops array) */
  seq: number;
  /** Stop ID */
  stopId: string;
  /** Stop name in Traditional Chinese */
  stopNameTc: string;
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
