import React from 'react';
import type { EtaMinutesResult, SavedBusItem, WeatherData } from '../types';
import type { BatteryInfo } from '../services/battery';
import { formatRouteJourneyLabel } from '../services/busDb';

interface BoardViewProps {
  now: Date;
  weather: WeatherData | null;
  weatherError: boolean;
  routes: SavedBusItem[];
  etas: Record<string, EtaMinutesResult>;
  dbLoading: boolean;
  dbError: string | null;
  etaRefreshing: boolean;
  lastUpdated: Date | null;
  battery: BatteryInfo;
  onOpenEditor: () => void;
  onRefreshNow: () => void;
  onOpenInterchange?: () => void;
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

export const BoardView: React.FC<BoardViewProps> = ({
  now,
  weather,
  weatherError,
  routes,
  etas,
  dbLoading,
  dbError,
  etaRefreshing,
  lastUpdated,
  battery,
  onOpenEditor,
  onRefreshNow,
  onOpenInterchange,
}) => {
  const weatherLabel = (() => {
    if (weather && weather.temperature !== null) {
      return `${weather.symbol} ${weather.temperature}°C ${weather.conditionText}`.trim();
    }
    if (weatherError) return '天氣 --';
    return '天氣載入中...';
  })();

  const batteryLabel = battery.supported && battery.levelPercent !== null
    ? `電量 ${battery.levelPercent}%${battery.charging ? '⚡' : ''}`
    : '電量 --';

  return (
    <div className="h-full w-full flex flex-col justify-between board-surface board-font px-4 sm:px-7 py-3 sm:py-5 box-border overflow-hidden">
      {/* TOP BAR: Date/Time (Left) | Weather (Right) */}
      <header className="flex items-center justify-between gap-4 pb-2.5 sm:pb-3.5 border-b board-divider shrink-0">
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

      {/* TABLE HEADER */}
      <div className="grid grid-cols-12 items-center py-2 sm:py-3 border-b board-divider board-muted text-sm sm:text-xl md:text-2xl shrink-0">
        <div className="col-span-3 sm:col-span-2">Route</div>
        <div className="col-span-6 sm:col-span-7 cjk-font">目的地</div>
        <div className="col-span-3 text-right">ETA</div>
      </div>

      {/* ROUTE LIST */}
      <main className="flex-1 overflow-y-auto py-1 sm:py-2">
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
        ) : routes.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center gap-4 text-center py-8">
            <div className="cjk-font text-lg sm:text-2xl board-muted">
              {dbLoading ? '正在載入香港巴士路線資料庫...' : '未有監察路線'}
            </div>
            {!dbLoading && (
              <button
                type="button"
                onClick={onOpenEditor}
                className="board-btn px-5 py-2.5 text-base sm:text-xl cjk-font cursor-pointer"
              >
                ＋ 新增巴士路線
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-transparent">
            {routes.map((item) => {
              const res = etas[item.id];
              let etaNode: React.ReactNode = <span className="board-muted">--</span>;

              if (!res && (dbLoading || etaRefreshing)) {
                etaNode = <span className="board-muted">...</span>;
              } else if (res && res.minutes.length === 1) {
                etaNode = <span>{formatSingleEta(res.minutes[0])}</span>;
              } else if (res && res.minutes.length >= 2) {
                etaNode = (
                  <>
                    <span>{formatSingleEta(res.minutes[0])}</span>
                    <span className="board-muted mx-1.5 sm:mx-2">/</span>
                    <span>{formatSingleEta(res.minutes[1])}</span>
                  </>
                );
              }

              return (
                <div
                  key={item.id}
                  className="grid grid-cols-12 items-center py-2.5 sm:py-4 text-lg sm:text-3xl md:text-4xl leading-snug"
                >
                  <div className="col-span-3 sm:col-span-2 font-bold tracking-wide truncate pr-2">
                    {item.route}
                  </div>
                  <div className="col-span-6 sm:col-span-7 cjk-font truncate pr-3">
                    {formatRouteJourneyLabel(item)}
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
      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-2.5 sm:pt-3.5 border-t board-divider shrink-0 text-xs sm:text-base md:text-lg">
        <div className="board-muted tabular-nums flex items-center gap-4 sm:gap-6 cjk-font">
          <span>{batteryLabel}</span>
          <button
            type="button"
            onClick={onRefreshNow}
            className="hover:underline cursor-pointer tabular-nums"
            title="點擊立即更新到站時間"
          >
            {etaRefreshing ? '更新中...' : `更新 ${formatTimeHHMM(lastUpdated)}`}
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {onOpenInterchange && (
            <button
              type="button"
              onClick={onOpenInterchange}
              className="board-btn px-3 sm:px-4 py-1 sm:py-1.5 text-xs sm:text-base font-medium cjk-font cursor-pointer"
            >
              屯門轉車站
            </button>
          )}
          <button
            type="button"
            onClick={onOpenEditor}
            className="board-btn px-3 sm:px-4 py-1 sm:py-1.5 text-xs sm:text-base font-medium cjk-font cursor-pointer"
          >
            ＋路線
          </button>
        </div>
      </footer>
    </div>
  );
};
