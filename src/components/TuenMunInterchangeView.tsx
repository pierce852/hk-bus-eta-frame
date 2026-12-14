import React, { useMemo, useState } from 'react';
import type { EtaMinutesResult, WeatherData } from '../types';
import type { BatteryInfo } from '../services/battery';
import type {
  InterchangeDirection,
  InterchangeRouteRow,
} from '../services/tuenMunInterchange';

interface TuenMunInterchangeViewProps {
  now: Date;
  weather: WeatherData | null;
  weatherError: boolean;
  direction: InterchangeDirection;
  onChangeDirection: (dir: InterchangeDirection) => void;
  outboundRows: InterchangeRouteRow[];
  inboundRows: InterchangeRouteRow[];
  etas: Record<string, EtaMinutesResult>;
  dbLoading: boolean;
  dbError: string | null;
  etaRefreshing: boolean;
  lastUpdated: Date | null;
  battery: BatteryInfo;
  onBackToMyRoutes: () => void;
  onRefreshNow: () => void;
}

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];

function formatDateTime(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const day = WEEKDAYS_ZH[d.getDay()];
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} (${day}) ${hh}:${min}`;
}

function formatTimeHHMM(d: Date | null): string {
  if (!d) return '--:--';
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

function formatSingleEta(min: number): string {
  if (min <= 0) return '<1m';
  return `${min}m`;
}

export const TuenMunInterchangeView: React.FC<TuenMunInterchangeViewProps> = ({
  now,
  weather,
  weatherError,
  direction,
  onChangeDirection,
  outboundRows,
  inboundRows,
  etas,
  dbLoading,
  dbError,
  etaRefreshing,
  lastUpdated,
  battery,
  onBackToMyRoutes,
  onRefreshNow,
}) => {
  const [sortByEta, setSortByEta] = useState(true);
  const [onlyActive, setOnlyActive] = useState(false);

  const rawRows = direction === 'outbound' ? outboundRows : inboundRows;

  const displayedRows = useMemo(() => {
    let list = rawRows;
    if (onlyActive) {
      list = list.filter((row) => (etas[row.id]?.minutes?.length ?? 0) > 0);
    }
    if (!sortByEta) return list;

    return [...list].sort((a, b) => {
      const aMin = etas[a.id]?.minutes?.[0];
      const bMin = etas[b.id]?.minutes?.[0];
      const aHas = aMin !== undefined;
      const bHas = bMin !== undefined;
      if (aHas && bHas && aMin !== bMin) return aMin - bMin;
      if (aHas && !bHas) return -1;
      if (!aHas && bHas) return 1;
      return 0; // preserve route-number order as tie-breaker
    });
  }, [rawRows, etas, sortByEta, onlyActive]);

  const activeCount = useMemo(
    () => rawRows.filter((row) => (etas[row.id]?.minutes?.length ?? 0) > 0).length,
    [rawRows, etas]
  );

  const weatherLabel = (() => {
    if (weather && weather.temperature !== null) {
      return `${weather.symbol} ${weather.temperature}°C ${weather.conditionText}`.trim();
    }
    if (weatherError) return '天氣 --';
    return '天氣載入中...';
  })();

  const batteryLabel =
    battery.supported && battery.levelPercent !== null
      ? `電量 ${battery.levelPercent}%${battery.charging ? '⚡' : ''}`
      : '電量 --';

  return (
    <div className="h-full w-full flex flex-col justify-between board-surface board-font px-4 sm:px-7 py-3 sm:py-5 box-border overflow-hidden">
      {/* TOP BAR: Date/Time (Left) | Weather (Right) */}
      <header className="flex items-center justify-between gap-4 pb-2.5 sm:pb-3 border-b board-divider shrink-0">
        <div className="text-base sm:text-2xl md:text-3xl font-medium tabular-nums tracking-tight whitespace-nowrap">
          {formatDateTime(now)}
        </div>
        <div
          className="text-base sm:text-2xl md:text-3xl tabular-nums whitespace-nowrap cjk-font text-right"
          title={weather ? `氣象站：${weather.place}` : undefined}
        >
          {weatherLabel}
        </div>
      </header>

      {/* INTERCHANGE DIRECTION & SORT BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-b board-divider shrink-0">
        <div className="flex items-center gap-2">
          <span className="cjk-font font-bold text-sm sm:text-lg mr-1 hidden sm:inline">
            屯門轉車站
          </span>
          <button
            type="button"
            onClick={() => onChangeDirection('outbound')}
            className={`${
              direction === 'outbound' ? 'board-btn-solid' : 'board-btn'
            } px-2.5 sm:px-3.5 py-1 text-xs sm:text-base font-medium cjk-font cursor-pointer`}
          >
            往其他地區 ({outboundRows.length})
          </button>
          <button
            type="button"
            onClick={() => onChangeDirection('inbound')}
            className={`${
              direction === 'inbound' ? 'board-btn-solid' : 'board-btn'
            } px-2.5 sm:px-3.5 py-1 text-xs sm:text-base font-medium cjk-font cursor-pointer`}
          >
            往屯門 ({inboundRows.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setSortByEta((v) => !v)}
            className="board-btn px-2 sm:px-3 py-1 text-xs sm:text-sm cjk-font cursor-pointer"
          >
            {sortByEta ? '排序：最快到站' : '排序：路線編號'}
          </button>
          <button
            type="button"
            onClick={() => setOnlyActive((v) => !v)}
            className={`${
              onlyActive ? 'board-btn-solid' : 'board-btn'
            } px-2 sm:px-3 py-1 text-xs sm:text-sm cjk-font cursor-pointer`}
          >
            {onlyActive ? `只看有車 (${activeCount})` : `全部 (${rawRows.length})`}
          </button>
        </div>
      </div>

      {/* TABLE HEADER */}
      <div className="grid grid-cols-12 items-center py-1.5 sm:py-2.5 border-b board-divider board-muted text-sm sm:text-lg md:text-xl shrink-0">
        <div className="col-span-3 sm:col-span-2">Route</div>
        <div className="col-span-6 sm:col-span-7 cjk-font">目的地</div>
        <div className="col-span-3 text-right">ETA</div>
      </div>

      {/* ROUTE LIST */}
      <main className="flex-1 overflow-y-auto py-1">
        {dbError ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center py-8">
            <div className="cjk-font text-base sm:text-xl">無法載入巴士資料庫</div>
            <div className="board-muted text-xs sm:text-base">{dbError}</div>
            <button
              type="button"
              onClick={onRefreshNow}
              className="board-btn px-4 py-2 text-sm sm:text-lg cjk-font cursor-pointer"
            >
              重新載入
            </button>
          </div>
        ) : dbLoading && rawRows.length === 0 ? (
          <div className="h-full flex items-center justify-center cjk-font text-base sm:text-xl board-muted">
            正在載入屯門轉車站路線...
          </div>
        ) : displayedRows.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-center py-8 cjk-font board-muted">
            <div className="text-base sm:text-xl">
              {etaRefreshing ? '正在查詢實時到站時間...' : '目前此方向暫無即時班次'}
            </div>
            {onlyActive && (
              <button
                type="button"
                onClick={() => setOnlyActive(false)}
                className="board-btn px-3.5 py-1.5 text-sm cursor-pointer"
              >
                顯示全部路線
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-transparent">
            {displayedRows.map((row) => {
              const res = etas[row.id];
              let etaNode: React.ReactNode = <span className="board-muted">--</span>;

              if (!res && etaRefreshing) {
                etaNode = <span className="board-muted">...</span>;
              } else if (res && res.minutes.length === 1) {
                etaNode = <span>{formatSingleEta(res.minutes[0])}</span>;
              } else if (res && res.minutes.length >= 2) {
                etaNode = (
                  <>
                    <span>{formatSingleEta(res.minutes[0])}</span>
                    <span className="board-muted mx-1 sm:mx-1.5">/</span>
                    <span>{formatSingleEta(res.minutes[1])}</span>
                  </>
                );
              }

              return (
                <div
                  key={row.id}
                  className="grid grid-cols-12 items-center py-2 sm:py-2.5 text-base sm:text-2xl md:text-3xl leading-snug"
                >
                  <div className="col-span-3 sm:col-span-2 font-bold tracking-wide truncate pr-2">
                    {row.route}
                  </div>
                  <div className="col-span-6 sm:col-span-7 cjk-font truncate pr-3">
                    {row.destTc}
                  </div>
                  <div className="col-span-3 text-right tabular-nums whitespace-nowrap">
                    {etaNode}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* BOTTOM STATUS BAR */}
      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-2.5 sm:pt-3 border-t board-divider shrink-0 text-xs sm:text-base md:text-lg">
        <div className="board-muted tabular-nums flex items-center gap-4 sm:gap-6 cjk-font">
          <span>{batteryLabel}</span>
          <button
            type="button"
            onClick={onRefreshNow}
            className="hover:underline cursor-pointer tabular-nums"
            title="點擊立即更新屯門轉車站到站時間"
          >
            {etaRefreshing ? '更新中...' : `更新 ${formatTimeHHMM(lastUpdated)}`}
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={onBackToMyRoutes}
            className="board-btn px-3 sm:px-4 py-1 sm:py-1.5 text-xs sm:text-base font-medium cjk-font cursor-pointer"
          >
            ◀ 我的路線
          </button>
        </div>
      </footer>
    </div>
  );
};
