import React, { useMemo, useState } from 'react';
import type { EtaDb } from 'hk-bus-eta';
import type { GeoCoords, SavedBusItem, WeatherData } from '../types';
import {
  buildSavedBusItem,
  findNearbyRouteStops,
  formatRouteJourneyLabel,
  getCompanyLabel,
  getNextValidRouteChars,
  getRouteStopsWithDistance,
  searchRoutes,
  type RouteSearchMatch,
  type StopOption,
} from '../services/busDb';
import { formatDistance } from '../services/geo';

interface RouteEditorProps {
  db: EtaDb | null;
  dbLoading: boolean;
  routes: SavedBusItem[];
  coords: GeoCoords | null;
  gpsLoading: boolean;
  gpsError: string | null;
  weather: WeatherData | null;
  preferredWeatherPlace: string | null;
  onAddRoute: (item: SavedBusItem) => void;
  onRemoveRoute: (id: string) => void;
  onMoveRoute: (id: string, delta: -1 | 1) => void;
  onLocateGps: () => void;
  onClearGps: () => void;
  onChangeWeatherPlace: (place: string | null) => void;
  onClose: () => void;
}

type EditorTab = 'keypad' | 'nearby' | 'selected';

const NUMPAD_KEYS = [
  '1', '2', '3',
  '4', '5', '6',
  '7', '8', '9',
  '清除', '0', '⌫',
];

export const RouteEditor: React.FC<RouteEditorProps> = ({
  db,
  dbLoading,
  routes,
  coords,
  gpsLoading,
  gpsError,
  weather,
  preferredWeatherPlace,
  onAddRoute,
  onRemoveRoute,
  onMoveRoute,
  onLocateGps,
  onClearGps,
  onChangeWeatherPlace,
  onClose,
}) => {
  const [tab, setTab] = useState<EditorTab>('keypad');
  const [query, setQuery] = useState('');
  const [pickingRoute, setPickingRoute] = useState<RouteSearchMatch | null>(null);
  const [boardingStop, setBoardingStop] = useState<StopOption | null>(null);
  const [showWeatherPicker, setShowWeatherPicker] = useState(false);

  const savedIdSet = useMemo(() => new Set(routes.map((r) => r.id)), [routes]);

  const searchMatches = useMemo(() => {
    if (!db || !query) return [];
    return searchRoutes(db, query, 40);
  }, [db, query]);

  const nextChars = useMemo(() => {
    if (!db) return { digits: new Set<string>(), letters: [] as string[] };
    return getNextValidRouteChars(db, query);
  }, [db, query]);

  const stopSelection = useMemo(() => {
    if (!db || !pickingRoute) return null;
    return getRouteStopsWithDistance(db, pickingRoute.entry, coords);
  }, [db, pickingRoute, coords]);

  const nearbyCandidates = useMemo(() => {
    if (!db || !coords || tab !== 'nearby') return [];
    const within600 = findNearbyRouteStops(db, coords, 600, 40);
    if (within600.length > 0) return within600;
    return findNearbyRouteStops(db, coords, 1500, 40);
  }, [db, coords, tab]);

  const handleKeyPress = (k: string) => {
    setPickingRoute(null);
    setBoardingStop(null);
    if (k === '清除') {
      setQuery('');
    } else if (k === '⌫') {
      setQuery((prev) => prev.slice(0, -1));
    } else if (query.length < 6) {
      setQuery((prev) => prev + k);
    }
  };

  const handleChooseBoardingStop = (stop: StopOption) => {
    if (!pickingRoute || !stopSelection) return;
    const hasFollowingStops = stopSelection.stops.some((st) => st.seq > stop.seq);
    if (!hasFollowingStops) {
      const item = buildSavedBusItem(
        pickingRoute.routeKey,
        pickingRoute.entry,
        stop.seq,
        stop.stopId,
        stop.nameTc
      );
      if (savedIdSet.has(item.id)) onRemoveRoute(item.id);
      else onAddRoute(item);
      return;
    }
    setBoardingStop(stop);
  };

  const handleToggleDropoffStop = (dropoff: StopOption) => {
    if (!pickingRoute || !boardingStop) return;
    const item = buildSavedBusItem(
      pickingRoute.routeKey,
      pickingRoute.entry,
      boardingStop.seq,
      boardingStop.stopId,
      boardingStop.nameTc,
      {
        seq: dropoff.seq,
        stopId: dropoff.stopId,
        stopNameTc: dropoff.nameTc,
      }
    );
    if (savedIdSet.has(item.id)) {
      onRemoveRoute(item.id);
    } else {
      onAddRoute(item);
    }
  };

  return (
    <div className="h-full w-full flex flex-col board-surface board-font px-3 sm:px-6 py-3 sm:py-4 box-border overflow-hidden">
      {/* EDITOR TOP BAR */}
      <header className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b board-divider shrink-0">
        <div className="flex items-center gap-2 sm:gap-3">
          <span className="cjk-font text-base sm:text-xl font-bold">加減巴士路線</span>
          <button
            type="button"
            onClick={() => setTab('keypad')}
            className={`${tab === 'keypad' ? 'board-btn-solid' : 'board-btn'} px-2.5 py-1 text-xs sm:text-sm cjk-font cursor-pointer`}
          >
            鍵盤搵線
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('nearby');
              setPickingRoute(null);
              setBoardingStop(null);
              if (!coords && !gpsLoading) {
                onLocateGps();
              }
            }}
            className={`${tab === 'nearby' ? 'board-btn-solid' : 'board-btn'} px-2.5 py-1 text-xs sm:text-sm cjk-font cursor-pointer`}
          >
            附近車站
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('selected');
              setPickingRoute(null);
              setBoardingStop(null);
            }}
            className={`${tab === 'selected' ? 'board-btn-solid' : 'board-btn'} px-2.5 py-1 text-xs sm:text-sm cjk-font cursor-pointer`}
          >
            已選 ({routes.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLocateGps}
            disabled={gpsLoading}
            className="board-btn px-2.5 py-1 text-xs sm:text-sm cjk-font cursor-pointer"
            title={coords ? `已定位：${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}` : '使用 GPS 輔助搵最近車站及天氣'}
          >
            {gpsLoading ? '定位中...' : coords ? '◎ 重新定位' : '◎ GPS定位'}
          </button>
          <button
            type="button"
            onClick={() => setShowWeatherPicker((v) => !v)}
            className={`${showWeatherPicker ? 'board-btn-solid' : 'board-btn'} px-2.5 py-1 text-xs sm:text-sm cjk-font cursor-pointer`}
          >
            天氣:{preferredWeatherPlace ?? (weather?.place ? `自動(${weather.place})` : '自動')}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="board-btn-solid px-3.5 py-1 text-xs sm:text-sm font-bold cjk-font cursor-pointer"
          >
            完成
          </button>
        </div>
      </header>

      {/* GPS ERROR / WEATHER STATION DRAWER */}
      {gpsError && (
        <div className="py-1.5 px-2 border-b board-divider text-xs sm:text-sm flex items-center justify-between gap-2 shrink-0 cjk-font">
          <span>定位提示：{gpsError}（仍可手動選擇車站及天氣分區）</span>
          {coords && (
            <button
              type="button"
              onClick={onClearGps}
              className="board-btn px-2 py-0.5 text-xs cursor-pointer shrink-0"
            >
              清除定位
            </button>
          )}
        </div>
      )}

      {showWeatherPicker && (
        <div className="py-2 border-b board-divider shrink-0">
          <div className="flex items-center justify-between mb-1.5 text-xs sm:text-sm cjk-font">
            <span className="board-muted">選擇香港天文台氣溫分區（預設按 GPS 自動配對最近氣象站）：</span>
            <button
              type="button"
              onClick={() => setShowWeatherPicker(false)}
              className="board-btn px-2 py-0.5 text-xs cursor-pointer"
            >
              收起
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
            <button
              type="button"
              onClick={() => {
                onChangeWeatherPlace(null);
                setShowWeatherPicker(false);
              }}
              className={`${preferredWeatherPlace === null ? 'board-btn-solid' : 'board-btn'} px-2.5 py-1 text-xs cjk-font cursor-pointer`}
            >
              自動 (GPS / 天文台)
            </button>
            {(weather?.availablePlaces ?? []).map((place) => (
              <button
                key={place}
                type="button"
                onClick={() => {
                  onChangeWeatherPlace(place);
                  setShowWeatherPicker(false);
                }}
                className={`${preferredWeatherPlace === place ? 'board-btn-solid' : 'board-btn'} px-2.5 py-1 text-xs cjk-font cursor-pointer`}
              >
                {place}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* MAIN EDITOR CONTENT */}
      <div className="flex-1 min-h-0 overflow-hidden pt-2">
        {dbLoading && !db ? (
          <div className="h-full flex items-center justify-center cjk-font text-base sm:text-xl board-muted">
            正在載入全港巴士路線資料...
          </div>
        ) : tab === 'keypad' ? (
          <div className="h-full grid grid-cols-1 md:grid-cols-12 gap-3 min-h-0">
            {/* LEFT PANEL: Route Results OR Stop Picker */}
            <div className="md:col-span-7 flex flex-col min-h-0 border-b md:border-b-0 md:border-r board-divider pb-2 md:pb-0 md:pr-3">
              {pickingRoute && stopSelection ? (
                boardingStop ? (
                  /* STEP 2/2: PICK ALIGHTING (DROPOFF) STOP */
                  <>
                    <div className="flex items-center justify-between gap-2 pb-2 border-b board-divider shrink-0">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-bold text-base sm:text-xl shrink-0">
                            {pickingRoute.entry.route}
                          </span>
                          <span className="cjk-font text-sm sm:text-base truncate">
                            起點：{boardingStop.nameTc}
                          </span>
                        </div>
                        <div className="text-xs board-muted cjk-font">
                          步驟 2/2：請選擇落車站（終點）
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setBoardingStop(null)}
                        className="board-btn px-2.5 py-1 text-xs sm:text-sm cjk-font cursor-pointer shrink-0"
                      >
                        ◀ 重選起點
                      </button>
                    </div>

                    <div className="flex-1 overflow-y-auto divide-y board-divider">
                      {stopSelection.stops
                        .filter((st) => st.seq > boardingStop.seq)
                        .map((st, idx, arr) => {
                          const id = `${pickingRoute.routeKey}__${boardingStop.seq}__${st.seq}`;
                          const added = savedIdSet.has(id);
                          const isTerminus = idx === arr.length - 1;
                          return (
                            <button
                              key={`${st.stopId}-${st.seq}`}
                              type="button"
                              onClick={() => handleToggleDropoffStop(st)}
                              className="w-full text-left py-2 px-1 flex items-center justify-between gap-2 hover:opacity-80 cursor-pointer"
                            >
                              <div className="min-w-0 cjk-font text-sm sm:text-base truncate">
                                <span className="board-muted mr-2 tabular-nums">
                                  {st.seq + 1}.
                                </span>
                                <span>{st.nameTc}</span>
                                {isTerminus && (
                                  <span className="board-muted text-xs ml-2">
                                    (總站)
                                  </span>
                                )}
                              </div>
                              <span
                                className={`${added ? 'board-btn-solid' : 'board-btn'} px-2.5 py-0.5 text-xs cjk-font shrink-0`}
                              >
                                {added ? '已加 ✓' : '＋ 加入'}
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </>
                ) : (
                  /* STEP 1/2: PICK BOARDING (ORIGIN) STOP */
                  <>
                    <div className="flex items-center justify-between gap-2 pb-2 border-b board-divider shrink-0">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="font-bold text-base sm:text-xl shrink-0">
                            {pickingRoute.entry.route}
                          </span>
                          <span className="cjk-font text-sm sm:text-base truncate">
                            往 {pickingRoute.entry.dest.zh || pickingRoute.entry.dest.en}
                          </span>
                        </div>
                        <div className="text-xs board-muted cjk-font">
                          步驟 1/2：請選擇上車站（起點）
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setPickingRoute(null);
                          setBoardingStop(null);
                        }}
                        className="board-btn px-2.5 py-1 text-xs sm:text-sm cjk-font cursor-pointer shrink-0"
                      >
                        ◀ 返回路線
                      </button>
                    </div>

                    {/* GPS Nearest Stop Quick Pick */}
                    {stopSelection.nearestSeq !== null && (() => {
                      const nearest = stopSelection.stops[stopSelection.nearestSeq];
                      if (!nearest) return null;
                      return (
                        <div className="py-2 border-b board-divider flex items-center justify-between gap-2 shrink-0">
                          <div className="min-w-0 cjk-font text-sm sm:text-base">
                            <span className="board-btn-solid px-1.5 py-0.5 text-xs mr-2">
                              GPS 最近 {nearest.distanceMeters !== null ? formatDistance(nearest.distanceMeters) : ''}
                            </span>
                            <span className="font-bold">
                              {nearest.seq + 1}. {nearest.nameTc}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleChooseBoardingStop(nearest)}
                            className="board-btn px-3 py-1 text-xs sm:text-sm cjk-font cursor-pointer shrink-0"
                          >
                            選為起點 ▶
                          </button>
                        </div>
                      );
                    })()}

                    {/* Full Ordered Stop List (boarding stops) */}
                    <div className="flex-1 overflow-y-auto divide-y board-divider">
                      {stopSelection.stops
                        .slice(0, Math.max(1, stopSelection.stops.length - 1))
                        .map((st) => {
                          const isNearest = st.seq === stopSelection.nearestSeq;
                          return (
                            <button
                              key={`${st.stopId}-${st.seq}`}
                              type="button"
                              onClick={() => handleChooseBoardingStop(st)}
                              className="w-full text-left py-2 px-1 flex items-center justify-between gap-2 hover:opacity-80 cursor-pointer"
                            >
                              <div className="min-w-0 cjk-font text-sm sm:text-base truncate">
                                <span className="board-muted mr-2 tabular-nums">
                                  {st.seq + 1}.
                                </span>
                                <span className={isNearest ? 'font-bold' : ''}>
                                  {st.nameTc}
                                </span>
                                {st.distanceMeters !== null && (
                                  <span className="board-muted text-xs ml-2 tabular-nums">
                                    ({formatDistance(st.distanceMeters)})
                                  </span>
                                )}
                              </div>
                              <span className="board-btn px-2.5 py-0.5 text-xs cjk-font shrink-0">
                                選起點 ▶
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </>
                )
              ) : (
                <>
                  <div className="flex items-center justify-between pb-2 border-b board-divider shrink-0">
                    <span className="board-muted text-xs sm:text-sm cjk-font">輸入路線編號：</span>
                    <span className="text-lg sm:text-2xl font-bold tracking-widest">
                      {query || '—'}
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto divide-y board-divider">
                    {!query ? (
                      <div className="py-6 text-center board-muted cjk-font text-sm sm:text-base space-y-2">
                        <div>請按右側大掣鍵盤輸入路線（如 52X、960、A33）</div>
                        <div>或按上方「附近車站」用 GPS 直接搵屋企附近巴士線</div>
                      </div>
                    ) : searchMatches.length === 0 ? (
                      <div className="py-8 text-center board-muted cjk-font text-sm sm:text-base">
                        搵唔到「{query}」相關路線
                      </div>
                    ) : (
                      searchMatches.map((m) => (
                        <button
                          key={m.routeKey}
                          type="button"
                          onClick={() => {
                            setPickingRoute(m);
                            setBoardingStop(null);
                          }}
                          className="w-full text-left py-2.5 px-1 flex items-center justify-between gap-2 hover:opacity-80 cursor-pointer"
                        >
                          <div className="min-w-0 flex items-baseline gap-2.5">
                            <span className="font-bold text-base sm:text-xl shrink-0">
                              {m.entry.route}
                            </span>
                            <span className="cjk-font text-sm sm:text-base truncate">
                              往 {m.entry.dest.zh || m.entry.dest.en}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="board-muted text-xs cjk-font">
                              {m.entry.co.map(getCompanyLabel).join('/')}
                            </span>
                            <span className="board-btn px-2 py-0.5 text-xs cjk-font">
                              揀車站 ▶
                            </span>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>

            {/* RIGHT PANEL: Smart Predictive Number + Dynamic Letter Keypad */}
            <div className="md:col-span-5 grid grid-cols-12 gap-2 min-h-0">
              {/* 3x4 Number Pad */}
              <div className="col-span-7 grid grid-cols-3 gap-1.5 sm:gap-2">
                {NUMPAD_KEYS.map((k) => {
                  const isControl = k === '清除' || k === '⌫';
                  const disabled = isControl
                    ? query.length === 0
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

              {/* Dynamic Matching Letters Only */}
              <div className="col-span-5 flex flex-col min-h-0 border-l board-divider pl-2">
                <div className="text-xs board-muted cjk-font pb-1.5 shrink-0">
                  {query ? `「${query}」可用字母` : '開頭字母'}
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
        ) : tab === 'nearby' ? (
          /* GPS NEARBY ROUTES TAB */
          <div className="h-full flex flex-col min-h-0">
            {!coords ? (
              <div className="h-full flex flex-col items-center justify-center gap-3 text-center">
                <div className="cjk-font text-base sm:text-lg board-muted">
                  {gpsLoading
                    ? '正在取得目前 GPS 位置...'
                    : '需要 GPS 定位以搜尋附近車站路線'}
                </div>
                {!gpsLoading && (
                  <button
                    type="button"
                    onClick={onLocateGps}
                    className="board-btn px-4 py-2 text-sm sm:text-base cjk-font cursor-pointer"
                  >
                    ◎ 立即取得 GPS 位置
                  </button>
                )}
              </div>
            ) : nearbyCandidates.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-center cjk-font board-muted">
                <div>附近 1.5 公里內未搵到香港巴士站（可能目前不在香港或定位偏差）</div>
                <button
                  type="button"
                  onClick={() => setTab('keypad')}
                  className="board-btn px-3 py-1.5 text-sm cursor-pointer"
                >
                  改用鍵盤手動搜尋
                </button>
              </div>
            ) : (
              <>
                <div className="pb-1.5 text-xs sm:text-sm board-muted cjk-font shrink-0">
                  按目前位置由近至遠列出附近路線（點選後選擇落車站）：
                </div>
                <div className="flex-1 overflow-y-auto divide-y board-divider">
                  {nearbyCandidates.map((c) => {
                    const key = `${c.routeKey}__${c.seq}`;
                    return (
                      <div
                        key={key}
                        className="py-2.5 px-1 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-baseline gap-2.5">
                            <span className="font-bold text-base sm:text-xl">
                              {c.entry.route}
                            </span>
                            <span className="cjk-font text-sm sm:text-base truncate">
                              往 {c.entry.dest.zh || c.entry.dest.en}
                            </span>
                          </div>
                          <div className="text-xs sm:text-sm board-muted cjk-font truncate">
                            起點：{c.stopNameTc} · {formatDistance(c.distanceMeters)} ·{' '}
                            {c.entry.co.map(getCompanyLabel).join('/')}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setPickingRoute({ routeKey: c.routeKey, entry: c.entry });
                            setBoardingStop({
                              seq: c.seq,
                              stopId: c.stopId,
                              nameTc: c.stopNameTc,
                              distanceMeters: c.distanceMeters,
                            });
                            setTab('keypad');
                          }}
                          className="board-btn px-3 py-1 text-xs sm:text-sm cjk-font cursor-pointer shrink-0"
                        >
                          揀終點 ▶
                        </button>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        ) : (
          /* SELECTED ROUTES MANAGEMENT TAB */
          <div className="h-full flex flex-col min-h-0">
            {routes.length === 0 ? (
              <div className="h-full flex items-center justify-center board-muted cjk-font text-base">
                尚未加入任何路線
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto divide-y board-divider">
                {routes.map((item, idx) => (
                  <div
                    key={item.id}
                    className="py-2.5 px-1 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2.5">
                        <span className="font-bold text-base sm:text-xl shrink-0">
                          {item.route}
                        </span>
                        <span className="cjk-font text-sm sm:text-base truncate">
                          {formatRouteJourneyLabel(item)}
                        </span>
                      </div>
                      <div className="text-xs sm:text-sm board-muted cjk-font truncate">
                        路線方向：往 {item.destTc} · {item.co.map(getCompanyLabel).join('/')}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => onMoveRoute(item.id, -1)}
                        className="board-btn px-2 py-1 text-xs sm:text-sm cursor-pointer disabled:opacity-30"
                        aria-label="上移"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={idx === routes.length - 1}
                        onClick={() => onMoveRoute(item.id, 1)}
                        className="board-btn px-2 py-1 text-xs sm:text-sm cursor-pointer disabled:opacity-30"
                        aria-label="下移"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveRoute(item.id)}
                        className="board-btn px-2.5 py-1 text-xs sm:text-sm cjk-font cursor-pointer"
                      >
                        移除 ×
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
