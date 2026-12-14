import React, { useEffect, useMemo, useState } from 'react';
import type { EtaMinutesResult, WeatherData } from '../types';
import type { BatteryInfo } from '../services/battery';
import type {
  InterchangeDefinition,
  InterchangeDirection,
  InterchangeRouteRow,
} from '../services/interchanges';

interface InterchangeBoardViewProps {
  now: Date;
  weather: WeatherData | null;
  weatherError: boolean;
  interchange: InterchangeDefinition;
  direction: InterchangeDirection;
  onChangeDirection: (dir: InterchangeDirection) => void;
  dirARows: InterchangeRouteRow[];
  dirBRows: InterchangeRouteRow[];
  etas: Record<string, EtaMinutesResult>;
  dbLoading: boolean;
  dbError: string | null;
  etaRefreshing: boolean;
  lastUpdated: Date | null;
  battery: BatteryInfo;
  onOpenInterchangePicker: () => void;
  onBackToMyRoutes: () => void;
  onRefreshNow: () => void;
}

const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];

const NUMPAD_KEYS = [
  '1', '2', '3',
  '4', '5', '6',
  '7', '8', '9',
  '清除', '0', '⌫',
];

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

const SearchIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="11" cy="11" r="7" />
    <line x1="20" y1="20" x2="16.65" y2="16.65" />
  </svg>
);

export const InterchangeBoardView: React.FC<InterchangeBoardViewProps> = ({
  now,
  weather,
  weatherError,
  interchange,
  direction,
  onChangeDirection,
  dirARows,
  dirBRows,
  etas,
  dbLoading,
  dbError,
  etaRefreshing,
  lastUpdated,
  battery,
  onOpenInterchangePicker,
  onBackToMyRoutes,
  onRefreshNow,
}) => {
  const [sortByEta, setSortByEta] = useState(true);
  const [onlyActive, setOnlyActive] = useState(false);

  // Route search & single-route focus state
  const [isSearching, setIsSearching] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [focusedRouteCode, setFocusedRouteCode] = useState<string | null>(null);

  // Reset search/focus whenever user selects a different interchange
  useEffect(() => {
    setIsSearching(false);
    setSearchQuery('');
    setFocusedRouteCode(null);
  }, [interchange.id]);

  const rawRows = direction === 'dirA' ? dirARows : dirBRows;
  const activeDirLabel =
    direction === 'dirA' ? interchange.dirLabels[0] : interchange.dirLabels[1];

  // Smart predictive next characters scoped strictly to current interchange & direction
  const nextChars = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    const digits = new Set<string>();
    const letterSet = new Set<string>();

    for (const row of rawRows) {
      const r = row.route.toUpperCase();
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
  }, [rawRows, searchQuery]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toUpperCase();
    if (!q) return rawRows;
    const exact = rawRows.filter((r) => r.route.toUpperCase() === q);
    const prefix = rawRows.filter(
      (r) => r.route.toUpperCase() !== q && r.route.toUpperCase().startsWith(q)
    );
    return [...exact, ...prefix];
  }, [rawRows, searchQuery]);

  const activeFocusedRow = useMemo(() => {
    if (!focusedRouteCode) return null;
    const code = focusedRouteCode.toUpperCase();
    return rawRows.find((r) => r.route.toUpperCase() === code) ?? null;
  }, [rawRows, focusedRouteCode]);

  const displayedRows = useMemo(() => {
    if (activeFocusedRow) {
      return [activeFocusedRow];
    }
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
      return 0;
    });
  }, [rawRows, activeFocusedRow, etas, sortByEta, onlyActive]);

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

  const handleKeyPress = (k: string) => {
    if (k === '清除') {
      setSearchQuery('');
    } else if (k === '⌫') {
      setSearchQuery((prev) => prev.slice(0, -1));
    } else if (searchQuery.length < 6) {
      setSearchQuery((prev) => prev + k);
    }
  };

  const handleOpenSearch = () => {
    setSearchQuery('');
    setIsSearching(true);
  };

  const handlePickRoute = (routeCode: string) => {
    setFocusedRouteCode(routeCode);
    setIsSearching(false);
    setSearchQuery('');
  };

  const handleClearFocus = () => {
    setFocusedRouteCode(null);
    setIsSearching(false);
    setSearchQuery('');
  };

  const handleSwitchDirection = (dir: InterchangeDirection) => {
    onChangeDirection(dir);
    setSearchQuery('');
    if (focusedRouteCode) {
      const targetList = dir === 'dirA' ? dirARows : dirBRows;
      const exists = targetList.some(
        (r) => r.route.toUpperCase() === focusedRouteCode.toUpperCase()
      );
      if (!exists) {
        setFocusedRouteCode(null);
      }
    }
  };

  const renderEtaNode = (rowId: string) => {
    const res = etas[rowId];
    if (!res && etaRefreshing) {
      return <span className="board-muted">...</span>;
    }
    if (res && res.minutes.length === 1) {
      return <span>{formatSingleEta(res.minutes[0])}</span>;
    }
    if (res && res.minutes.length >= 2) {
      return (
        <>
          <span>{formatSingleEta(res.minutes[0])}</span>
          <span className="board-muted mx-1 sm:mx-1.5">/</span>
          <span>{formatSingleEta(res.minutes[1])}</span>
        </>
      );
    }
    return <span className="board-muted">--</span>;
  };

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

      {/* INTERCHANGE NAME, DIRECTION & SEARCH/SORT BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-b board-divider shrink-0">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={onOpenInterchangePicker}
            className="cjk-font font-bold text-sm sm:text-lg mr-1 hover:underline cursor-pointer"
            title="點擊切換其他轉車站"
          >
            {interchange.name} ▾
          </button>
          <button
            type="button"
            onClick={() => handleSwitchDirection('dirA')}
            className={`${
              direction === 'dirA' ? 'board-btn-solid' : 'board-btn'
            } px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-medium cjk-font cursor-pointer`}
          >
            {interchange.dirLabels[0]} ({dirARows.length})
          </button>
          <button
            type="button"
            onClick={() => handleSwitchDirection('dirB')}
            className={`${
              direction === 'dirB' ? 'board-btn-solid' : 'board-btn'
            } px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-medium cjk-font cursor-pointer`}
          >
            {interchange.dirLabels[1]} ({dirBRows.length})
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {isSearching ? (
            <button
              type="button"
              onClick={() => {
                setIsSearching(false);
                setSearchQuery('');
              }}
              className="board-btn-solid px-3 py-1 text-xs sm:text-sm font-medium cjk-font cursor-pointer"
            >
              ◀ 返回{interchange.shortName}
            </button>
          ) : activeFocusedRow ? (
            <>
              <button
                type="button"
                onClick={handleOpenSearch}
                className="board-btn px-2.5 sm:px-3 py-1 text-xs sm:text-sm cjk-font cursor-pointer flex items-center gap-1.5"
                aria-label="搜尋其他路線"
              >
                <SearchIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>再搵線</span>
              </button>
              <button
                type="button"
                onClick={handleClearFocus}
                className="board-btn-solid px-2.5 sm:px-3.5 py-1 text-xs sm:text-sm font-bold cjk-font cursor-pointer"
              >
                ◀ 返回全部路線
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleOpenSearch}
                className="board-btn px-2.5 sm:px-3 py-1 text-xs sm:text-sm font-medium cjk-font cursor-pointer flex items-center gap-1.5"
                aria-label="搜尋巴士線"
                title={`搜尋${interchange.name}巴士路線`}
              >
                <SearchIcon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                <span>搵線</span>
              </button>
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
            </>
          )}
        </div>
      </div>

      {/* MAIN CONTENT: SEARCH KEYPAD OR ROUTE BOARD */}
      {isSearching ? (
        <div className="flex-1 min-h-0 overflow-hidden pt-2">
          <div className="h-full grid grid-cols-1 md:grid-cols-12 gap-3 min-h-0">
            {/* LEFT: Matching routes with live ETA */}
            <div className="md:col-span-7 flex flex-col min-h-0 border-b md:border-b-0 md:border-r board-divider pb-2 md:pb-0 md:pr-3">
              <div className="flex items-center justify-between pb-2 border-b board-divider shrink-0">
                <span className="board-muted text-xs sm:text-sm cjk-font">
                  搵路線（{interchange.shortName} · {activeDirLabel}）：
                </span>
                <span className="text-lg sm:text-2xl font-bold tracking-widest">
                  {searchQuery || '—'}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto divide-y board-divider">
                {searchMatches.length === 0 ? (
                  <div className="py-8 text-center board-muted cjk-font text-sm sm:text-base">
                    此方向未有「{searchQuery}」路線
                  </div>
                ) : (
                  searchMatches.map((row) => (
                    <button
                      key={row.id}
                      type="button"
                      onClick={() => handlePickRoute(row.route)}
                      className="w-full text-left py-2.5 px-1 grid grid-cols-12 items-center gap-2 hover:opacity-80 cursor-pointer"
                    >
                      <div className="col-span-3 sm:col-span-2 font-bold text-base sm:text-xl truncate">
                        {row.route}
                      </div>
                      <div className="col-span-5 sm:col-span-6 cjk-font text-sm sm:text-base truncate">
                        {row.destTc}
                      </div>
                      <div className="col-span-4 text-right tabular-nums text-sm sm:text-lg whitespace-nowrap">
                        {renderEtaNode(row.id)}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* RIGHT: Smart predictive keypad scoped to current interchange */}
            <div className="md:col-span-5 grid grid-cols-12 gap-2 min-h-0">
              <div className="col-span-7 grid grid-cols-3 gap-1.5 sm:gap-2">
                {NUMPAD_KEYS.map((k) => {
                  const isControl = k === '清除' || k === '⌫';
                  const disabled = isControl
                    ? searchQuery.length === 0
                    : !nextChars.digits.has(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleKeyPress(k)}
                      className="board-btn flex items-center justify-center text-base sm:text-2xl font-bold py-2 sm:py-3 cursor-pointer disabled:opacity-25 disabled:cursor-not-allowed"
                    >
                      {k}
                    </button>
                  );
                })}
              </div>

              <div className="col-span-5 flex flex-col min-h-0 border-l board-divider pl-2">
                <div className="text-xs board-muted cjk-font pb-1.5 shrink-0">
                  {searchQuery ? `「${searchQuery}」字母` : '開頭字母'}
                </div>
                {nextChars.letters.length === 0 ? (
                  <div className="flex-1 flex items-center justify-center text-xs sm:text-sm board-muted cjk-font text-center px-1">
                    無可用字母
                  </div>
                ) : (
                  <div
                    className={`flex-1 overflow-y-auto grid gap-1.5 sm:gap-2 content-start ${
                      nextChars.letters.length <= 4
                        ? 'grid-cols-1'
                        : nextChars.letters.length <= 10
                          ? 'grid-cols-2'
                          : 'grid-cols-3'
                    }`}
                  >
                    {nextChars.letters.map((ch) => (
                      <button
                        key={ch}
                        type="button"
                        onClick={() => handleKeyPress(ch)}
                        className="board-btn flex items-center justify-center text-base sm:text-xl font-bold py-2 sm:py-3 cursor-pointer"
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        <>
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
                正在載入{interchange.name}路線...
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
                {displayedRows.map((row) =>
                  activeFocusedRow ? (
                    <div
                      key={row.id}
                      className="flex items-center justify-between gap-4 py-6 sm:py-8 text-xl sm:text-3xl md:text-4xl leading-snug"
                    >
                      <div className="font-bold tracking-wide shrink-0">
                        {row.route}
                      </div>
                      <div className="cjk-font truncate flex-1 min-w-0">
                        {row.destTc}
                      </div>
                      <div className="text-right tabular-nums whitespace-nowrap shrink-0">
                        {renderEtaNode(row.id)}
                      </div>
                    </div>
                  ) : (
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
                        {renderEtaNode(row.id)}
                      </div>
                    </div>
                  )
                )}
              </div>
            )}
          </main>
        </>
      )}

      {/* BOTTOM STATUS BAR */}
      <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-2.5 sm:pt-3 border-t board-divider shrink-0 text-xs sm:text-base md:text-lg">
        <div className="board-muted tabular-nums flex items-center gap-4 sm:gap-6 cjk-font">
          <span>{batteryLabel}</span>
          <button
            type="button"
            onClick={onRefreshNow}
            className="hover:underline cursor-pointer tabular-nums"
            title={`點擊立即更新${interchange.name}到站時間`}
          >
            {etaRefreshing ? '更新中...' : `更新 ${formatTimeHHMM(lastUpdated)}`}
          </button>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          {activeFocusedRow && !isSearching && (
            <button
              type="button"
              onClick={handleClearFocus}
              className="board-btn px-3 sm:px-4 py-1 sm:py-1.5 text-xs sm:text-base font-medium cjk-font cursor-pointer"
            >
              全部路線
            </button>
          )}
          <button
            type="button"
            onClick={onOpenInterchangePicker}
            className="board-btn px-3 sm:px-4 py-1 sm:py-1.5 text-xs sm:text-base font-medium cjk-font cursor-pointer"
          >
            切換轉車站
          </button>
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
