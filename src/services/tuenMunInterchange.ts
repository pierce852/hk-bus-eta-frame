import { fetchEtas } from 'hk-bus-eta';
import type { Company, EtaDb, RouteListEntry } from 'hk-bus-eta';
import type { EtaMinutesResult } from '../types';
import { getPrimaryStopIds } from './busDb';

export type InterchangeDirection = 'outbound' | 'inbound';

export interface InterchangeRouteVariant {
  routeKey: string;
  entry: RouteListEntry;
  seq: number;
  stopId: string;
  co: Company[];
}

export interface InterchangeRouteRow {
  /** Unique key per direction + route */
  id: string;
  direction: InterchangeDirection;
  route: string;
  destTc: string;
  co: Company[];
  variants: InterchangeRouteVariant[];
}

export interface TuenMunInterchangeCatalog {
  outbound: InterchangeRouteRow[];
  inbound: InterchangeRouteRow[];
}

const DIRECTION_LAT_SPLIT = 22.360;

function isTuenMunRoadInterchangeStop(nameZh: string): boolean {
  return (
    nameZh.includes('屯門公路') &&
    (nameZh.includes('轉車站') || nameZh.includes('轉乘站'))
  );
}

function compareRouteNumbers(a: string, b: string): number {
  const numA = parseInt(a.replace(/\D/g, ''), 10);
  const numB = parseInt(b.replace(/\D/g, ''), 10);
  if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
    return numA - numB;
  }
  return a.localeCompare(b, 'en');
}

export function buildTuenMunInterchangeCatalog(db: EtaDb): TuenMunInterchangeCatalog {
  const stopDirectionMap = new Map<string, InterchangeDirection>();

  for (const [stopId, stopInfo] of Object.entries(db.stopList)) {
    const nameZh = stopInfo?.name?.zh ?? '';
    if (!nameZh || !isTuenMunRoadInterchangeStop(nameZh)) continue;
    const lat = stopInfo.location?.lat;
    if (typeof lat !== 'number') continue;
    stopDirectionMap.set(stopId, lat > DIRECTION_LAT_SPLIT ? 'outbound' : 'inbound');
  }

  const outboundMap = new Map<string, InterchangeRouteRow>();
  const inboundMap = new Map<string, InterchangeRouteRow>();

  for (const [routeKey, entry] of Object.entries(db.routeList)) {
    if (!entry) continue;
    const stopIds = getPrimaryStopIds(entry);
    if (stopIds.length < 2) continue;

    // Exclude alighting-only final terminus stop
    let matchedSeq = -1;
    let matchedStopId = '';
    let matchedDir: InterchangeDirection | null = null;

    for (let seq = 0; seq < stopIds.length - 1; seq++) {
      const sid = stopIds[seq];
      const dir = stopDirectionMap.get(sid);
      if (dir) {
        matchedSeq = seq;
        matchedStopId = sid;
        matchedDir = dir;
        break;
      }
    }

    if (matchedSeq < 0 || !matchedDir) continue;

    const targetMap = matchedDir === 'outbound' ? outboundMap : inboundMap;
    const routeCode = String(entry.route ?? '').toUpperCase();
    const rowId = `${matchedDir}__${routeCode}`;
    const destTc = entry.dest?.zh || entry.dest?.en || '';

    const variant: InterchangeRouteVariant = {
      routeKey,
      entry,
      seq: matchedSeq,
      stopId: matchedStopId,
      co: Array.isArray(entry.co) ? [...entry.co] : [],
    };

    const existing = targetMap.get(rowId);
    if (!existing) {
      targetMap.set(rowId, {
        id: rowId,
        direction: matchedDir,
        route: entry.route,
        destTc,
        co: [...variant.co],
        variants: [variant],
      });
    } else {
      existing.variants.push(variant);
      // Prefer main serviceType "1" destination label if available
      if (String(entry.serviceType) === '1' && destTc) {
        existing.destTc = destTc;
      }
      for (const c of variant.co) {
        if (!existing.co.includes(c)) existing.co.push(c);
      }
    }
  }

  const sortRows = (rows: InterchangeRouteRow[]) =>
    rows.sort((a, b) => compareRouteNumbers(a.route, b.route));

  return {
    outbound: sortRows(Array.from(outboundMap.values())),
    inbound: sortRows(Array.from(inboundMap.values())),
  };
}

interface KmbStopEtaItem {
  route?: string;
  dir?: string;
  service_type?: number | string;
  seq?: number;
  eta?: string | null;
  rmk_tc?: string;
}

async function fetchKmbStopEtasBatch(
  stopIds: string[]
): Promise<Map<string, KmbStopEtaItem[]>> {
  const result = new Map<string, KmbStopEtaItem[]>();
  const uniqueIds = Array.from(new Set(stopIds));

  await Promise.all(
    uniqueIds.map(async (stopId) => {
      try {
        const res = await fetch(
          `https://data.etabus.gov.hk/v1/transport/kmb/stop-eta/${stopId}`,
          { cache: 'no-store' }
        );
        if (!res.ok) return;
        const json = (await res.json()) as { data?: KmbStopEtaItem[] };
        if (Array.isArray(json.data)) {
          result.set(stopId, json.data);
        }
      } catch {
        // Ignore single stop fetch failures
      }
    })
  );

  return result;
}

async function runWithConcurrency<T>(
  tasks: Array<() => Promise<T>>,
  limit: number
): Promise<T[]> {
  const results: T[] = new Array(tasks.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < tasks.length) {
      const idx = nextIndex++;
      results[idx] = await tasks[idx]();
    }
  }

  const workers = Array.from(
    { length: Math.min(limit, tasks.length) },
    () => worker()
  );
  await Promise.all(workers);
  return results;
}

function extractTopTwoMinutes(isoTimes: string[], nowMs: number): number[] {
  const validMs: number[] = [];
  for (const iso of isoTimes) {
    if (!iso) continue;
    const ts = Date.parse(iso);
    if (Number.isNaN(ts)) continue;
    if (ts - nowMs < -60_000) continue;
    validMs.push(ts);
  }
  validMs.sort((a, b) => a - b);

  // Deduplicate timestamps within 30s (e.g. merged service variants / joint routes)
  const dedupedMins: number[] = [];
  let lastTs = -Infinity;
  for (const ts of validMs) {
    if (ts - lastTs < 30_000) continue;
    lastTs = ts;
    dedupedMins.push(Math.max(0, Math.floor((ts - nowMs) / 60_000)));
    if (dedupedMins.length >= 2) break;
  }
  return dedupedMins;
}

export async function fetchInterchangeDirectionEtas(
  db: EtaDb,
  rows: InterchangeRouteRow[]
): Promise<Record<string, EtaMinutesResult>> {
  const kmbStopIds: string[] = [];
  const nonKmbTasks: Array<{ rowId: string; variant: InterchangeRouteVariant }> = [];

  for (const row of rows) {
    for (const v of row.variants) {
      const hasKmb = v.co.includes('kmb') && Array.isArray(v.entry.stops?.kmb);
      if (hasKmb) {
        const kmbStopId = v.entry.stops.kmb[v.seq];
        if (kmbStopId) kmbStopIds.push(kmbStopId);
      }
      const needsNonKmb = v.co.some((c) => c !== 'kmb');
      if (needsNonKmb) {
        nonKmbTasks.push({ rowId: row.id, variant: v });
      }
    }
  }

  // Deduplicate non-KMB route fetches by (co + stopId + route)
  const seenNonKmb = new Set<string>();
  const uniqueNonKmbTasks = nonKmbTasks.filter(({ variant }) => {
    const key = `${variant.co.join(',')}__${variant.stopId}__${variant.entry.route}__${variant.seq}`;
    if (seenNonKmb.has(key)) return false;
    seenNonKmb.add(key);
    return true;
  });

  const [kmbBatchMap, nonKmbResults] = await Promise.all([
    fetchKmbStopEtasBatch(kmbStopIds),
    runWithConcurrency(
      uniqueNonKmbTasks.map(({ rowId, variant }) => async () => {
        try {
          const etas = await fetchEtas({
            ...variant.entry,
            seq: variant.seq,
            language: 'zh',
            stopList: db.stopList,
            holidays: db.holidays,
            serviceDayMap: db.serviceDayMap,
          });
          return {
            rowId,
            isos: etas.map((e) => e.eta).filter(Boolean),
          };
        } catch {
          return { rowId, isos: [] as string[] };
        }
      }),
      6
    ),
  ]);

  const rowIsoMap = new Map<string, string[]>();
  const pushIso = (rowId: string, iso: string) => {
    let arr = rowIsoMap.get(rowId);
    if (!arr) {
      arr = [];
      rowIsoMap.set(rowId, arr);
    }
    arr.push(iso);
  };

  // Populate from KMB batch stop-eta responses
  for (const row of rows) {
    for (const v of row.variants) {
      if (!v.co.includes('kmb') || !v.entry.stops?.kmb) continue;
      const kmbStopId = v.entry.stops.kmb[v.seq];
      const stopData = kmbStopId ? kmbBatchMap.get(kmbStopId) : undefined;
      if (!stopData) continue;

      const bound = v.entry.bound?.kmb;
      const routeUpper = String(v.entry.route ?? '').toUpperCase();
      const serviceTypeStr = String(v.entry.serviceType ?? '');

      for (const item of stopData) {
        if (!item.eta) continue;
        if (String(item.route ?? '').toUpperCase() !== routeUpper) continue;
        if (bound && item.dir && item.dir !== bound) continue;
        if (
          serviceTypeStr &&
          item.service_type !== undefined &&
          String(item.service_type) !== serviceTypeStr
        ) {
          continue;
        }
        pushIso(row.id, item.eta);
      }
    }
  }

  // Populate from CTB / GMB / other operator queries
  for (const res of nonKmbResults) {
    for (const iso of res.isos) {
      pushIso(res.rowId, iso);
    }
  }

  const nowMs = Date.now();
  const output: Record<string, EtaMinutesResult> = {};
  for (const row of rows) {
    const isos = rowIsoMap.get(row.id) ?? [];
    output[row.id] = {
      minutes: extractTopTwoMinutes(isos, nowMs),
    };
  }
  return output;
}
