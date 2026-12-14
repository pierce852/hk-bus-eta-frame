import React, { useMemo, useState } from 'react';
import type { GeoCoords, WeatherData } from '../types';
import type { BatteryInfo } from '../services/battery';
import {
  HK_INTERCHANGES,
  REGION_LABELS,
  type InterchangeDefinition,
  type InterchangeRegion,
} from '../services/interchanges';
import { formatDistance, haversineMeters } from '../services/geo';

interface InterchangePickerViewProps {
  now: Date;
  weather: WeatherData | null;
  weatherError: boolean;
  battery: BatteryInfo;
  coords: GeoCoords | null;
  lastInterchangeId: string | null;
  onSelectInterchange: (def: InterchangeDefinition) => void;
  onBackToMyRoutes: () => void;
}

type RegionFilter = 'all' | InterchangeRegion;

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];

const REGION_ORDER: RegionFilter[] = [
  'all',
  'ntw',
  'nte',
  'kln',
  'harbour',
  'lantau',
];

function formatDateTime(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const day = WEEKDAYS_ZH[d.getDay()];
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${mm}/${dd} (${day}) ${hh}:${min}`;
}

export const InterchangePickerView: React.FC<InterchangePickerViewProps> = ({
  now,
  weather,
  weatherError,
  battery,
  coords,
  lastInterchangeId,
  onSelectInterchange,
  onBackToMyRoutes,
}) => {
  const [region, setRegion] = useState<RegionFilter>('all');
  const [sortByDistance, setSortByDistance] = useState<boolean>(Boolean(coords));

  const itemsWithDist = useMemo(() => {
    return HK_INTERCHANGES.map((def) => ({
      def,
      dist: coords
        ? haversineMeters(coords.lat, coords.lng, def.coords.lat, def.coords.lng)
        : null,
    }));
  }, [coords]);

  const filtered = useMemo(() => {
    const list =
      region === 'all'
        ? itemsWithDist
        : itemsWithDist.filter((item) => item.def.region === region);

    if (sortByDistance && coords) {
      return [...list].sort(
        (a, b) => (a.dist ?? Infinity) - (b.dist ?? Infinity)
      );
    }
    return list;
  }, [itemsWithDist, region, sortByDistance, coords]);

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
      {/* TOP BAR */}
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

      {/* REGION FILTER TABS */}
      <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-b board-divider shrink-0">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <span className="cjk-font font-bold text-sm sm:text-lg mr-1">
            選擇全港轉車站
          </span>
          {REGION_ORDER.map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRegion(r)}
              className={`${
                region === r ? 'board-btn-solid' : 'board-btn'
              } px-2.5 py-1 text-xs sm:text-sm font-medium cjk-font cursor-pointer`}
            >
              {r === 'all' ? `全部 (${HK_INTERCHANGES.length})` : REGION_LABELS[r]}
            </button>
          ))}
        </div>

        {coords && (
          <button
            type="button"
            onClick={() => setSortByDistance((v) => !v)}
            className={`${
              sortByDistance ? 'board-btn-solid' : 'board-btn'
            } px-2.5 py-1 text-xs sm:text-sm cjk-font cursor-pointer`}
          >
            {sortByDistance ? '排序：最近優先' : '排序：按地區'}
          </button>
        )}
      </div>

      {/* INTERCHANGE GRID */}
      <main className="flex-1 overflow-y-auto py-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
          {filtered.map(({ def, dist }) => {
            const isLast = def.id === lastInterchangeId;
            return (
              <button
                key={def.id}
                type="button"
                onClick={() => onSelectInterchange(def)}
                className={`${
                  isLast ? 'board-btn-solid' : 'board-btn'
                } text-left p-3 sm:p-4 flex flex-col justify-between gap-1.5 cursor-pointer`}
              >
                <div className="flex items-start justify-between gap-1.5">
                  <span className="cjk-font font-bold text-sm sm:text-lg leading-snug">
                    {def.name}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 text-xs opacity-75 cjk-font">
                  <span>{REGION_LABELS[def.region]}</span>
                  <span className="tabular-nums">
                    {dist !== null
                      ? formatDistance(dist)
                      : isLast
                        ? '上次查看'
                        : '進入 ▶'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </main>

      {/* BOTTOM BAR */}
      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-2.5 sm:pt-3 border-t board-divider shrink-0 text-xs sm:text-base md:text-lg">
        <div className="board-muted tabular-nums flex items-center gap-4 sm:gap-6 cjk-font">
          <span>{batteryLabel}</span>
          <span>共 {filtered.length} 個轉車站</span>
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
