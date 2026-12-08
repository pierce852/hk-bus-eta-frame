import { fetchEtaDb, fetchEtaDbMd5, fetchEtas } from 'hk-bus-eta';
import type { Company, EtaDb, RouteListEntry } from 'hk-bus-eta';
import type { EtaMinutesResult, GeoCoords, SavedBusItem } from '../types';
import { haversineMeters } from './geo';

const IDB_NAME = 'hk_bus_tabletop_db';
const IDB_STORE = 'kv';
const IDB_KEY_DB = 'etaDb';
const IDB_KEY_MD5 = 'etaDbMd5';

let memoryDb: EtaDb | null = null;
let loadingPromise: Promise<EtaDb> | null = null;

function openIdb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openIdb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openIdb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadBusDatabase(forceRefresh = false): Promise<EtaDb> {
  if (memoryDb && !forceRefresh) return memoryDb;
  if (loadingPromise && !forceRefresh) return loadingPromise;

  loadingPromise = (async () => {
    const cachedDb = !forceRefresh ? await idbGet<EtaDb>(IDB_KEY_DB) : null;
    const cachedMd5 = !forceRefresh ? await idbGet<string>(IDB_KEY_MD5) : null;

    if (cachedDb && cachedDb.routeList && cachedDb.stopList) {
      memoryDb = cachedDb;
      // Validate MD5 in background without blocking startup
      fetchEtaDbMd5()
        .then(async (remoteMd5) => {
          const cleanRemote = remoteMd5.trim();
          if (cleanRemote && cleanRemote !== cachedMd5) {
            const fresh = await fetchEtaDb();
            memoryDb = fresh;
            await idbSet(IDB_KEY_DB, fresh);
            await idbSet(IDB_KEY_MD5, cleanRemote);
          }
        })
        .catch(() => {
          // Offline or transient error: keep cached DB
        });
      return cachedDb;
    }

    const [freshDb, remoteMd5] = await Promise.all([
      fetchEtaDb(),
      fetchEtaDbMd5().catch(() => ''),
    ]);
    memoryDb = freshDb;
    await idbSet(IDB_KEY_DB, freshDb);
    if (remoteMd5.trim()) {
      await idbSet(IDB_KEY_MD5, remoteMd5.trim());
    }
    return freshDb;
  })();

  try {
    return await loadingPromise;
  } finally {
    loadingPromise = null;
  }
}

export function getCompanyLabel(co: Company | string): string {
  switch (co) {
    case 'kmb':
      return '九巴';
    case 'ctb':
      return '城巴';
    case 'nlb':
      return '嶼巴';
    case 'gmb':
      return '小巴';
    case 'lrtfeeder':
      return '港鐵巴';
    case 'lightRail':
      return '輕鐵';
    case 'mtr':
      return '港鐵';
    case 'sunferry':
    case 'hkkf':
    case 'fortuneferry':
      return '渡輪';
    default:
      return co.toUpperCase();
  }
}

export function getPrimaryStopIds(entry: RouteListEntry): string[] {
  const companies = Array.isArray(entry.co) ? entry.co : [];
  for (const company of companies) {
    const list = entry.stops?.[company];
    if (Array.isArray(list) && list.length > 0) {
      return list;
    }
  }
  return [];
}

export interface RouteSearchMatch {
  routeKey: string;
  entry: RouteListEntry;
}

function compareRouteNumbers(aRaw: string | number | undefined, bRaw: string | number | undefined): number {
  const a = String(aRaw ?? '');
  const b = String(bRaw ?? '');
  const numA = parseInt(a.replace(/\D/g, ''), 10);
  const numB = parseInt(b.replace(/\D/g, ''), 10);
  if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
    return numA - numB;
  }
  return a.localeCompare(b, 'en');
}

function compareServiceType(aRaw: unknown, bRaw: unknown): number {
  return String(aRaw ?? '').localeCompare(String(bRaw ?? ''), 'en', { numeric: true });
}

export function searchRoutes(
  db: EtaDb,
  rawQuery: string,
  limit = 60
): RouteSearchMatch[] {
  const q = rawQuery.trim().toUpperCase();
  if (!q) return [];

  const exact: RouteSearchMatch[] = [];
  const prefix: RouteSearchMatch[] = [];

  for (const [routeKey, entry] of Object.entries(db.routeList)) {
    if (!entry) continue;
    const r = String(entry.route ?? '').toUpperCase();
    if (r === q) {
      exact.push({ routeKey, entry });
    } else if (r.startsWith(q)) {
      prefix.push({ routeKey, entry });
    }
  }

  exact.sort((a, b) => compareServiceType(a.entry.serviceType, b.entry.serviceType));
  prefix.sort((a, b) => {
    const cmp = compareRouteNumbers(a.entry.route, b.entry.route);
    if (cmp !== 0) return cmp;
    return compareServiceType(a.entry.serviceType, b.entry.serviceType);
  });

  return [...exact, ...prefix].slice(0, limit);
}

export interface NextRouteChars {
  digits: Set<string>;
  letters: string[];
}

export function getNextValidRouteChars(
  db: EtaDb,
  rawQuery: string
): NextRouteChars {
  const q = rawQuery.trim().toUpperCase();
  const digits = new Set<string>();
  const letterSet = new Set<string>();

  for (const entry of Object.values(db.routeList)) {
    if (!entry) continue;
    const r = String(entry.route ?? '').toUpperCase();
    if (!r.startsWith(q) || r.length <= q.length) continue;
    const ch = r[q.length];
    if (ch >= '0' && ch <= '9') {
      digits.add(ch);
    } else if (ch >= 'A' && ch <= 'Z') {
      letterSet.add(ch);
    }
  }

  return {
    digits,
    letters: Array.from(letterSet).sort((a, b) => a.localeCompare(b, 'en')),
  };
}

export interface StopOption {
  seq: number;
  stopId: string;
  nameTc: string;
  distanceMeters: number | null;
}

export function getRouteStopsWithDistance(
  db: EtaDb,
  entry: RouteListEntry,
  coords: GeoCoords | null
): { stops: StopOption[]; nearestSeq: number | null } {
  const stopIds = getPrimaryStopIds(entry);
  let nearestSeq: number | null = null;
  let minDist = Infinity;

  const stops: StopOption[] = stopIds.map((stopId, seq) => {
    const info = db.stopList[stopId];
    const nameTc = info?.name?.zh || info?.name?.en || stopId;
    let distanceMeters: number | null = null;

    if (coords && info?.location) {
      distanceMeters = haversineMeters(
        coords.lat,
        coords.lng,
        info.location.lat,
        info.location.lng
      );
      if (distanceMeters < minDist) {
        minDist = distanceMeters;
        nearestSeq = seq;
      }
    }

    return { seq, stopId, nameTc, distanceMeters };
  });

  return { stops, nearestSeq };
}

export interface NearbyRouteCandidate {
  routeKey: string;
  entry: RouteListEntry;
  seq: number;
  stopId: string;
  stopNameTc: string;
  distanceMeters: number;
}

export function findNearbyRouteStops(
  db: EtaDb,
  coords: GeoCoords,
  maxRadiusMeters = 600,
  limit = 40
): NearbyRouteCandidate[] {
  // Step 1: find all stops within radius
  const nearbyStopDist = new Map<string, number>();
  for (const [stopId, stopInfo] of Object.entries(db.stopList)) {
    if (!stopInfo?.location) continue;
    // Fast bounding-box pre-filter (~0.01 deg ~ 1.1km)
    if (
      Math.abs(stopInfo.location.lat - coords.lat) > 0.015 ||
      Math.abs(stopInfo.location.lng - coords.lng) > 0.015
    ) {
      continue;
    }
    const d = haversineMeters(
      coords.lat,
      coords.lng,
      stopInfo.location.lat,
      stopInfo.location.lng
    );
    if (d <= maxRadiusMeters) {
      nearbyStopDist.set(stopId, d);
    }
  }

  if (nearbyStopDist.size === 0) return [];

  // Step 2: for each route, pick its single closest stop inside the radius (excluding last stop)
  const candidates: NearbyRouteCandidate[] = [];
  for (const [routeKey, entry] of Object.entries(db.routeList)) {
    // Prefer normal serviceType '1' first unless other service types exist
    const stopIds = getPrimaryStopIds(entry);
    if (stopIds.length < 2) continue;

    let bestSeq = -1;
    let bestStopId = '';
    let bestDist = Infinity;

    // Exclude terminus alighting-only stop (last stop)
    for (let seq = 0; seq < stopIds.length - 1; seq++) {
      const sid = stopIds[seq];
      const d = nearbyStopDist.get(sid);
      if (d !== undefined && d < bestDist) {
        bestDist = d;
        bestSeq = seq;
        bestStopId = sid;
      }
    }

    if (bestSeq >= 0) {
      const stopInfo = db.stopList[bestStopId];
      candidates.push({
        routeKey,
        entry,
        seq: bestSeq,
        stopId: bestStopId,
        stopNameTc: stopInfo?.name?.zh || stopInfo?.name?.en || bestStopId,
        distanceMeters: bestDist,
      });
    }
  }

  // Deduplicate same route + dest + stop (keep lowest serviceType)
  candidates.sort((a, b) => {
    if (Math.abs(a.distanceMeters - b.distanceMeters) > 30) {
      return a.distanceMeters - b.distanceMeters;
    }
    return compareRouteNumbers(a.entry.route, b.entry.route);
  });

  const seen = new Set<string>();
  const deduped: NearbyRouteCandidate[] = [];
  for (const c of candidates) {
    const sig = `${c.entry.route}__${c.entry.dest.zh}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    deduped.push(c);
    if (deduped.length >= limit) break;
  }

  return deduped;
}

export function buildSavedBusItem(
  routeKey: string,
  entry: RouteListEntry,
  seq: number,
  stopId: string,
  stopNameTc: string,
  dropoff?: { seq: number; stopId: string; stopNameTc: string }
): SavedBusItem {
  const dropoffSeq = dropoff?.seq;
  const dropoffStopId = dropoff?.stopId;
  const dropoffStopNameTc = dropoff?.stopNameTc;
  const id =
    dropoffSeq !== undefined
      ? `${routeKey}__${seq}__${dropoffSeq}`
      : `${routeKey}__${seq}`;

  return {
    id,
    routeKey,
    route: entry.route,
    destTc: entry.dest.zh || entry.dest.en,
    origTc: entry.orig.zh || entry.orig.en,
    seq,
    stopId,
    stopNameTc,
    dropoffSeq,
    dropoffStopId,
    dropoffStopNameTc,
    co: [...entry.co],
  };
}

export function formatRouteJourneyLabel(item: SavedBusItem): string {
  const start = item.stopNameTc || item.origTc;
  const end = item.dropoffStopNameTc || item.destTc;
  if (start && end && start !== end) {
    return `${start} - ${end}`;
  }
  return end || start || '';
}

export async function fetchRouteEtaSummary(
  db: EtaDb,
  item: SavedBusItem
): Promise<EtaMinutesResult> {
  const entry = db.routeList[item.routeKey];
  if (!entry) {
    return { minutes: [], error: true };
  }

  try {
    const etas = await fetchEtas({
      ...entry,
      seq: item.seq,
      language: 'zh',
      stopList: db.stopList,
      holidays: db.holidays,
      serviceDayMap: db.serviceDayMap,
    });

    const now = Date.now();
    const minutes: number[] = [];
    let firstRemark: string | undefined;

    for (const etaObj of etas) {
      if (!firstRemark && etaObj.remark?.zh) {
        firstRemark = etaObj.remark.zh;
      }
      if (!etaObj.eta) continue;
      const ts = Date.parse(etaObj.eta);
      if (Number.isNaN(ts)) continue;
      const diffMs = ts - now;
      if (diffMs < -60_000) continue; // already passed > 1 min ago
      const min = Math.max(0, Math.floor(diffMs / 60_000));
      minutes.push(min);
      if (minutes.length >= 2) break;
    }

    return {
      minutes,
      remark: minutes.length === 0 ? firstRemark : undefined,
    };
  } catch {
    return { minutes: [], error: true };
  }
}
