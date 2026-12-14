import { fetchEtas } from 'hk-bus-eta';
import type { Company, EtaDb, Location, RouteListEntry } from 'hk-bus-eta';
import type { EtaMinutesResult } from '../types';
import { getPrimaryStopIds } from './busDb';

export type InterchangeDirection = 'dirA' | 'dirB';

export type InterchangeRegion =
  | 'ntw'
  | 'nte'
  | 'kln'
  | 'harbour'
  | 'lantau';

export interface InterchangeDefinition {
  id: string;
  name: string;
  shortName: string;
  region: InterchangeRegion;
  dirLabels: [string, string];
  /** Representative coordinates for GPS distance sorting */
  coords: { lat: number; lng: number };
  matchStop: (nameZh: string) => boolean;
  /** Returns true for dirA (first tab), false for dirB (second tab) */
  classifyDir: (
    stopLoc: Location,
    targetLoc: Location,
    entry: RouteListEntry
  ) => boolean;
}

export interface InterchangeRouteVariant {
  routeKey: string;
  entry: RouteListEntry;
  seq: number;
  stopId: string;
  co: Company[];
}

export interface InterchangeRouteRow {
  id: string;
  interchangeId: string;
  direction: InterchangeDirection;
  route: string;
  destTc: string;
  co: Company[];
  variants: InterchangeRouteVariant[];
}

export interface InterchangeRoutesByDir {
  dirA: InterchangeRouteRow[];
  dirB: InterchangeRouteRow[];
}

export const REGION_LABELS: Record<InterchangeRegion, string> = {
  ntw: '新界西',
  nte: '新界東',
  kln: '九龍',
  harbour: '過海／港島',
  lantau: '大嶼山',
};

export const HK_INTERCHANGES: InterchangeDefinition[] = [
  // 新界西
  {
    id: 'tuen-mun-road',
    name: '屯門公路轉車站',
    shortName: '屯門公路',
    region: 'ntw',
    dirLabels: ['往其他地區', '往屯門'],
    coords: { lat: 22.3605, lng: 114.0172 },
    matchStop: (s) =>
      s.includes('屯門公路') && (s.includes('轉車站') || s.includes('轉乘站')),
    classifyDir: (stopLoc) => stopLoc.lat > 22.360,
  },
  {
    id: 'tai-lam-tunnel',
    name: '大欖隧道轉車站',
    shortName: '大欖隧道',
    region: 'ntw',
    dirLabels: ['往市區／其他', '往元朗／天水圍'],
    coords: { lat: 22.4203, lng: 114.0637 },
    matchStop: (s) =>
      s.includes('大欖隧道轉車站') || s.includes('大欖隧道巴士轉乘站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat,
  },
  {
    id: 'tm-clk-tunnel',
    name: '屯門赤鱲角隧道轉車站',
    shortName: '屯赤隧道',
    region: 'ntw',
    dirLabels: ['往機場／東涌', '往屯門／新界'],
    coords: { lat: 22.3688, lng: 113.9482 },
    matchStop: (s) => s.includes('屯門赤鱲角隧道轉車站'),
    classifyDir: (_stopLoc, targetLoc) => targetLoc.lat < 22.34,
  },
  {
    id: 'tsing-yi',
    name: '青衣轉車站',
    shortName: '青衣轉車站',
    region: 'ntw',
    dirLabels: ['往葵荃／九龍／港島', '往青衣／機場／新界西'],
    coords: { lat: 22.3612, lng: 114.1030 },
    matchStop: (s) => s.includes('青衣轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng > stopLoc.lng,
  },
  {
    id: 'tai-wo-hau',
    name: '大窩口轉車站',
    shortName: '大窩口',
    region: 'ntw',
    dirLabels: ['往葵涌／九龍', '往荃灣／屯元天'],
    coords: { lat: 22.3708, lng: 114.1251 },
    matchStop: (s) => s.includes('大窩口轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng > stopLoc.lng,
  },
  {
    id: 'po-tin',
    name: '寶田轉車站',
    shortName: '寶田',
    region: 'ntw',
    dirLabels: ['往屯門市中心／市區', '往寶田／良田／元朗'],
    coords: { lat: 22.4079, lng: 113.9636 },
    matchStop: (s) => s.includes('寶田轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat,
  },

  // 新界東
  {
    id: 'shing-mun-tunnel',
    name: '城門隧道轉車站',
    shortName: '城門隧道',
    region: 'nte',
    dirLabels: ['往沙田／新界東', '往荃灣／葵青'],
    coords: { lat: 22.3812, lng: 114.1378 },
    matchStop: (s) => s.includes('城門隧道轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng > stopLoc.lng,
  },
  {
    id: 'lion-rock-tunnel',
    name: '獅子山隧道轉車站',
    shortName: '獅子山隧道',
    region: 'nte',
    dirLabels: ['往九龍／港島', '往沙田／新界東'],
    coords: { lat: 22.3600, lng: 114.1753 },
    matchStop: (s) => s === '獅子山隧道' || s === '獅子山隧道巴士轉乘站',
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat,
  },
  {
    id: 'tates-cairn-tunnel',
    name: '大老山隧道轉車站',
    shortName: '大老山隧道',
    region: 'nte',
    dirLabels: ['往九龍／港島', '往沙田／新界東'],
    coords: { lat: 22.3787, lng: 114.2121 },
    matchStop: (s) => s === '大老山隧道' || s === '大老山隧道巴士轉乘站',
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat,
  },
  {
    id: 'tsing-sha-highway',
    name: '青沙公路轉車站',
    shortName: '青沙公路',
    region: 'nte',
    dirLabels: ['往九龍／港島', '往沙田／新界東'],
    coords: { lat: 22.3574, lng: 114.1597 },
    matchStop: (s) =>
      s.includes('青沙公路轉車站') || s.includes('青沙公路巴士轉乘站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat,
  },
  {
    id: 'tko-tunnel',
    name: '將軍澳隧道轉車站',
    shortName: '將軍澳隧道',
    region: 'nte',
    dirLabels: ['往九龍／港島', '往將軍澳'],
    coords: { lat: 22.3156, lng: 114.2414 },
    matchStop: (s) =>
      s.includes('將軍澳隧道轉車站') || s.includes('將軍澳隧道巴士轉乘站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng < stopLoc.lng,
  },
  {
    id: 'tko-lam-tin-tunnel',
    name: '將藍隧道轉車站',
    shortName: '將藍隧道',
    region: 'nte',
    dirLabels: ['往九龍／港島', '往將軍澳'],
    coords: { lat: 22.3037, lng: 114.2484 },
    matchStop: (s) => s.includes('將藍隧道轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng < stopLoc.lng,
  },
  {
    id: 'fanling-highway',
    name: '粉嶺公路轉車站',
    shortName: '粉嶺公路',
    region: 'nte',
    dirLabels: ['往大埔／九龍', '往上水／粉嶺'],
    coords: { lat: 22.4820, lng: 114.1510 },
    matchStop: (s) =>
      s.includes('粉嶺公路轉車站') || s.includes('粉嶺公路巴士轉乘站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat,
  },
  {
    id: 'tai-wai',
    name: '大圍轉車站',
    shortName: '大圍轉車站',
    region: 'nte',
    dirLabels: ['往九龍／港島', '往沙田／新界東'],
    coords: { lat: 22.3717, lng: 114.1795 },
    matchStop: (s) => s.includes('大圍轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat,
  },
  {
    id: 'shek-mun',
    name: '石門轉車站',
    shortName: '石門轉車站',
    region: 'nte',
    dirLabels: ['往沙田／九龍／港島', '往馬鞍山／大埔／北區'],
    coords: { lat: 22.3880, lng: 114.2084 },
    matchStop: (s) => s.includes('石門轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat,
  },
  {
    id: 'kwong-fuk-road',
    name: '廣福道轉車站',
    shortName: '廣福道',
    region: 'nte',
    dirLabels: ['往沙田／九龍／港島', '往大埔／北區'],
    coords: { lat: 22.4488, lng: 114.1670 },
    matchStop: (s) => s.includes('廣福道轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat,
  },
  {
    id: 'sheung-shui',
    name: '上水轉車站',
    shortName: '上水轉車站',
    region: 'nte',
    dirLabels: ['往粉嶺／大埔／九龍', '往上水／口岸／元朗'],
    coords: { lat: 22.5015, lng: 114.1282 },
    matchStop: (s) => s.includes('上水轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat - 0.008,
  },
  {
    id: 'fanling-station',
    name: '粉嶺站轉車站',
    shortName: '粉嶺站',
    region: 'nte',
    dirLabels: ['往大埔／沙田／九龍', '往粉嶺／上水／北區'],
    coords: { lat: 22.4922, lng: 114.1388 },
    matchStop: (s) => s.includes('粉嶺站轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat - 0.008,
  },
  {
    id: 'wah-ming',
    name: '華明轉車站',
    shortName: '華明轉車站',
    region: 'nte',
    dirLabels: ['往大埔／沙田／九龍', '往粉嶺／上水'],
    coords: { lat: 22.4840, lng: 114.1417 },
    matchStop: (s) => s.includes('華明轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat < stopLoc.lat - 0.008,
  },

  // 過海／港島
  {
    id: 'cross-harbour-tunnel',
    name: '紅隧轉車站',
    shortName: '紅隧',
    region: 'harbour',
    dirLabels: ['往港島', '往九龍／新界'],
    coords: { lat: 22.3016, lng: 114.1806 },
    matchStop: (s) =>
      s.includes('紅隧轉車站') || s === '海底隧道巴士轉乘站',
    classifyDir: (_stopLoc, targetLoc) => targetLoc.lat < 22.295,
  },
  {
    id: 'western-harbour-crossing',
    name: '西隧轉車站',
    shortName: '西隧',
    region: 'harbour',
    dirLabels: ['往港島', '往九龍／新界'],
    coords: { lat: 22.3046, lng: 114.1597 },
    matchStop: (s) =>
      s.includes('西隧轉車站') || s === '西區海底隧道巴士轉乘站',
    classifyDir: (_stopLoc, targetLoc) => targetLoc.lat < 22.295,
  },
  {
    id: 'eastern-harbour-crossing',
    name: '東隧轉車站',
    shortName: '東隧',
    region: 'harbour',
    dirLabels: ['往港島', '往九龍／新界'],
    coords: { lat: 22.3016, lng: 114.2338 },
    matchStop: (s) =>
      s.includes('東隧轉車站') || s === '東區海底隧道巴士轉乘站',
    classifyDir: (_stopLoc, targetLoc) => targetLoc.lat < 22.295,
  },
  {
    id: 'aberdeen-tunnel',
    name: '香港仔隧道轉車站',
    shortName: '香港仔隧道',
    region: 'harbour',
    dirLabels: ['往銅鑼灣／九龍', '往南區／香港仔'],
    coords: { lat: 22.2504, lng: 114.1757 },
    matchStop: (s) =>
      s === '香港仔隧道巴士轉乘站' || s === '黃竹坑道, 香港仔隧道收費廣場',
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat > stopLoc.lat,
  },

  // 大嶼山
  {
    id: 'lantau-link',
    name: '青嶼幹線轉車站',
    shortName: '青嶼幹線',
    region: 'lantau',
    dirLabels: ['往機場／大嶼山', '往市區／新界'],
    coords: { lat: 22.3396, lng: 114.0419 },
    matchStop: (s) =>
      s.includes('青嶼幹線轉車站') || s.includes('青嶼幹線巴士轉乘站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng < stopLoc.lng,
  },

  // 九龍
  {
    id: 'mei-foo',
    name: '美孚轉車站',
    shortName: '美孚',
    region: 'kln',
    dirLabels: ['往九龍／港島', '往新界西／機場'],
    coords: { lat: 22.3372, lng: 114.1397 },
    matchStop: (s) => s.includes('美孚轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng > stopLoc.lng,
  },
  {
    id: 'kowloon-city',
    name: '九龍城轉車站',
    shortName: '九龍城',
    region: 'kln',
    dirLabels: ['往旺角／新界西', '往九龍東／新界東'],
    coords: { lat: 22.3270, lng: 114.1905 },
    matchStop: (s) => s.includes('九龍城轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng < stopLoc.lng,
  },
  {
    id: 'wong-tai-sin',
    name: '黃大仙轉車站',
    shortName: '黃大仙',
    region: 'kln',
    dirLabels: ['往觀塘／將軍澳／東區', '往旺角／新界西'],
    coords: { lat: 22.3418, lng: 114.1947 },
    matchStop: (s) => s.includes('黃大仙轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng > stopLoc.lng,
  },
  {
    id: 'choi-hung',
    name: '彩虹／牛池灣轉車站',
    shortName: '彩虹／牛池灣',
    region: 'kln',
    dirLabels: ['往九龍中西／新界', '往觀塘／將軍澳／西貢'],
    coords: { lat: 22.3348, lng: 114.2089 },
    matchStop: (s) =>
      s.includes('彩虹轉車站') || s.includes('牛池灣轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng < stopLoc.lng,
  },
  {
    id: 'kwun-tong',
    name: '觀塘轉車站',
    shortName: '觀塘',
    region: 'kln',
    dirLabels: ['往九龍西／新界／港島', '往將軍澳／油塘／藍田'],
    coords: { lat: 22.3133, lng: 114.2255 },
    matchStop: (s) => s.includes('觀塘轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng < stopLoc.lng,
  },
  {
    id: 'tsim-sha-tsui',
    name: '尖沙咀轉車站',
    shortName: '尖沙咀',
    region: 'kln',
    dirLabels: ['往九龍／新界', '往尖沙咀碼頭／港島'],
    coords: { lat: 22.2959, lng: 114.1722 },
    matchStop: (s) => s.includes('尖沙咀轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lat > stopLoc.lat + 0.008,
  },
  {
    id: 'kai-tak-tunnel',
    name: '啟隧轉車站',
    shortName: '啟隧',
    region: 'kln',
    dirLabels: ['往尖沙咀／九龍西', '往觀塘／九龍東'],
    coords: { lat: 22.3230, lng: 114.2059 },
    matchStop: (s) => s.includes('啟隧轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng < stopLoc.lng,
  },
  {
    id: 'po-tat',
    name: '寶達邨轉車站',
    shortName: '寶達邨',
    region: 'kln',
    dirLabels: ['往九龍／港島／新界', '往將軍澳／秀茂坪'],
    coords: { lat: 22.3182, lng: 114.2367 },
    matchStop: (s) => s.includes('寶達邨轉車站'),
    classifyDir: (stopLoc, targetLoc) => targetLoc.lng < stopLoc.lng,
  },
];

export function getInterchangeById(id: string): InterchangeDefinition | undefined {
  return HK_INTERCHANGES.find((item) => item.id === id);
}

function compareRouteNumbers(a: string, b: string): number {
  const numA = parseInt(a.replace(/\D/g, ''), 10);
  const numB = parseInt(b.replace(/\D/g, ''), 10);
  if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
    return numA - numB;
  }
  return a.localeCompare(b, 'en');
}

export function buildInterchangeRoutes(
  db: EtaDb,
  def: InterchangeDefinition
): InterchangeRoutesByDir {
  const matchedStopIds = new Set<string>();
  for (const [stopId, stopInfo] of Object.entries(db.stopList)) {
    const nameZh = stopInfo?.name?.zh ?? '';
    if (nameZh && def.matchStop(nameZh)) {
      matchedStopIds.add(stopId);
    }
  }

  const dirAMap = new Map<string, InterchangeRouteRow>();
  const dirBMap = new Map<string, InterchangeRouteRow>();

  for (const [routeKey, entry] of Object.entries(db.routeList)) {
    if (!entry) continue;
    const stopIds = getPrimaryStopIds(entry);
    if (stopIds.length < 2) continue;

    // Exclude alighting-only final terminus stop
    let matchedSeq = -1;
    let matchedStopId = '';
    for (let seq = 0; seq < stopIds.length - 1; seq++) {
      if (matchedStopIds.has(stopIds[seq])) {
        matchedSeq = seq;
        matchedStopId = stopIds[seq];
        break;
      }
    }
    if (matchedSeq < 0) continue;

    const stopLoc = db.stopList[matchedStopId]?.location;
    if (!stopLoc) continue;

    const destZh = entry.dest?.zh || entry.dest?.en || '';
    const isCircular =
      destZh.includes('循環線') || stopIds[0] === stopIds[stopIds.length - 1];

    const targetStopId = isCircular
      ? stopIds[Math.min(matchedSeq + 2, stopIds.length - 1)]
      : stopIds[stopIds.length - 1];
    const targetLoc =
      db.stopList[targetStopId]?.location ??
      db.stopList[stopIds[matchedSeq + 1]]?.location ??
      stopLoc;

    const dir: InterchangeDirection = def.classifyDir(stopLoc, targetLoc, entry)
      ? 'dirA'
      : 'dirB';

    const targetMap = dir === 'dirA' ? dirAMap : dirBMap;
    const routeCode = String(entry.route ?? '').toUpperCase();
    const rowId = `${def.id}__${dir}__${routeCode}`;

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
        interchangeId: def.id,
        direction: dir,
        route: entry.route,
        destTc: destZh,
        co: [...variant.co],
        variants: [variant],
      });
    } else {
      existing.variants.push(variant);
      if (String(entry.serviceType) === '1' && destZh) {
        existing.destTc = destZh;
      }
      for (const c of variant.co) {
        if (!existing.co.includes(c)) existing.co.push(c);
      }
    }
  }

  const sortRows = (rows: InterchangeRouteRow[]) =>
    rows.sort((a, b) => compareRouteNumbers(a.route, b.route));

  return {
    dirA: sortRows(Array.from(dirAMap.values())),
    dirB: sortRows(Array.from(dirBMap.values())),
  };
}

interface KmbStopEtaItem {
  route?: string;
  dir?: string;
  service_type?: number | string;
  seq?: number;
  eta?: string | null;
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
        // Ignore single stop fetch failure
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
      8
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
