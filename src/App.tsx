import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { EtaDb } from 'hk-bus-eta';
import type {
  EtaMinutesResult,
  GeoCoords,
  SavedBusItem,
  ThemeMode,
  WeatherData,
} from './types';
import {
  loadLastInterchangeId,
  loadPreferredWeatherPlace,
  loadSavedRoutes,
  saveLastInterchangeId,
  savePreferredWeatherPlace,
  saveRoutes,
} from './services/storage';
import {
  loadSavedCoords,
  requestCurrentPosition,
  saveCoords,
} from './services/geo';
import { fetchHkoWeather } from './services/weather';
import { subscribeBattery, type BatteryInfo } from './services/battery';
import { fetchRouteEtaSummary, loadBusDatabase } from './services/busDb';
import {
  HK_INTERCHANGES,
  buildInterchangeRoutes,
  fetchInterchangeDirectionEtas,
  getInterchangeById,
  type InterchangeDefinition,
  type InterchangeDirection,
} from './services/interchanges';
import { BoardView } from './components/BoardView';
import { RouteEditor } from './components/RouteEditor';
import { InterchangePickerView } from './components/InterchangePickerView';
import { InterchangeBoardView } from './components/InterchangeBoardView';

export type AppVariant = 'v1' | 'v2';

interface AppProps {
  variant?: AppVariant;
}

type ActivePage = 'board' | 'editor' | 'interchange-picker' | 'interchange-board';

const ETA_POLL_MS = 30_000;
const WEATHER_POLL_MS = 10 * 60_000;
const DAY_START_HOUR = 6;
const NIGHT_START_HOUR = 18;

function getAutoThemeForDate(d: Date): ThemeMode {
  const hour = d.getHours();
  return hour >= DAY_START_HOUR && hour < NIGHT_START_HOUR ? 'eink' : 'dark';
}

export const App: React.FC<AppProps> = ({ variant = 'v1' }) => {
  const [now, setNow] = useState(() => new Date());
  const theme: ThemeMode = getAutoThemeForDate(now);
  const [activePage, setActivePage] = useState<ActivePage>('board');

  const [routes, setRoutes] = useState<SavedBusItem[]>(() => loadSavedRoutes());
  const [db, setDb] = useState<EtaDb | null>(null);
  const [dbLoading, setDbLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  const [etas, setEtas] = useState<Record<string, EtaMinutesResult>>({});
  const [etaRefreshing, setEtaRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  // V2: All-HK Bus-Bus Interchanges state
  const [selectedInterchangeId, setSelectedInterchangeId] = useState<string>(
    () => loadLastInterchangeId() ?? HK_INTERCHANGES[0].id
  );
  const [interchangeDirection, setInterchangeDirection] =
    useState<InterchangeDirection>('dirA');
  const [interchangeEtas, setInterchangeEtas] = useState<
    Record<string, EtaMinutesResult>
  >({});
  const [interchangeRefreshing, setInterchangeRefreshing] = useState(false);
  const [interchangeLastUpdated, setInterchangeLastUpdated] = useState<Date | null>(null);

  const [coords, setCoords] = useState<GeoCoords | null>(() => loadSavedCoords());
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  const [preferredWeatherPlace, setPreferredWeatherPlace] = useState<string | null>(
    () => loadPreferredWeatherPlace()
  );
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [weatherError, setWeatherError] = useState(false);

  const [battery, setBattery] = useState<BatteryInfo>({
    supported: false,
    levelPercent: null,
    charging: false,
  });

  const isFetchingEtasRef = useRef(false);
  const interchangeFetchSeqRef = useRef(0);

  const selectedInterchange: InterchangeDefinition = useMemo(
    () => getInterchangeById(selectedInterchangeId) ?? HK_INTERCHANGES[0],
    [selectedInterchangeId]
  );

  const interchangeRoutes = useMemo(() => {
    if (variant !== 'v2' || !db) return null;
    return buildInterchangeRoutes(db, selectedInterchange);
  }, [variant, db, selectedInterchange]);

  // Sync automatic day/night theme class on document root
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('theme-eink', theme === 'eink');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'eink' ? '#ffffff' : '#050507');
    }
  }, [theme]);

  // Clock tick every 10 seconds
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 10_000);
    return () => window.clearInterval(id);
  }, []);

  // Battery Status API subscription
  useEffect(() => {
    let cleanup = () => {};
    let cancelled = false;
    subscribeBattery((info) => {
      if (!cancelled) setBattery(info);
    }).then((fn) => {
      if (cancelled) fn();
      else cleanup = fn;
    });
    return () => {
      cancelled = true;
      cleanup();
    };
  }, []);

  // Optional Screen Wake Lock for tabletop display usage
  useEffect(() => {
    let wakeLock: { release: () => Promise<void> } | null = null;
    const requestWakeLock = async () => {
      try {
        const nav = navigator as Navigator & {
          wakeLock?: {
            request: (type: 'screen') => Promise<{ release: () => Promise<void> }>;
          };
        };
        if (nav.wakeLock && document.visibilityState === 'visible') {
          wakeLock = await nav.wakeLock.request('screen');
        }
      } catch {
        // Unsupported or blocked; fail silently
      }
    };
    requestWakeLock();
    const onVisChange = () => {
      if (document.visibilityState === 'visible') requestWakeLock();
    };
    document.addEventListener('visibilitychange', onVisChange);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      wakeLock?.release().catch(() => {});
    };
  }, []);

  // Load HK Bus ETA database on mount
  const initDb = useCallback(async (force = false) => {
    setDbLoading(true);
    setDbError(null);
    try {
      const loaded = await loadBusDatabase(force);
      setDb(loaded);
    } catch (err) {
      setDbError(err instanceof Error ? err.message : '網路連線失敗');
    } finally {
      setDbLoading(false);
    }
  }, []);

  useEffect(() => {
    initDb(false);
  }, [initDb]);

  // Fetch weather on mount & every 10 minutes & when coords / preferred station changes
  const refreshWeather = useCallback(async () => {
    try {
      const data = await fetchHkoWeather(coords, preferredWeatherPlace);
      setWeather(data);
      setWeatherError(false);
    } catch {
      setWeatherError(true);
    }
  }, [coords, preferredWeatherPlace]);

  useEffect(() => {
    refreshWeather();
    const id = window.setInterval(refreshWeather, WEATHER_POLL_MS);
    return () => window.clearInterval(id);
  }, [refreshWeather]);

  // Fetch ETAs for user's saved routes
  const refreshEtas = useCallback(async () => {
    if (!db || routes.length === 0 || isFetchingEtasRef.current) return;
    isFetchingEtasRef.current = true;
    setEtaRefreshing(true);
    try {
      const entries = await Promise.all(
        routes.map(async (item) => {
          const result = await fetchRouteEtaSummary(db, item);
          return [item.id, result] as const;
        })
      );
      const nextMap: Record<string, EtaMinutesResult> = {};
      for (const [id, result] of entries) {
        nextMap[id] = result;
      }
      setEtas(nextMap);
      setLastUpdated(new Date());
    } finally {
      isFetchingEtasRef.current = false;
      setEtaRefreshing(false);
    }
  }, [db, routes]);

  // Poll saved route ETAs every 30s while on main board
  useEffect(() => {
    if (activePage !== 'board' || !db || routes.length === 0) return;
    refreshEtas();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshEtas();
      }
    }, ETA_POLL_MS);
    return () => window.clearInterval(id);
  }, [activePage, db, routes, refreshEtas]);

  // Fetch ETAs for active interchange & direction (V2 only, cancels stale requests)
  const refreshInterchangeEtas = useCallback(async () => {
    if (variant !== 'v2' || !db || !interchangeRoutes) return;
    const targetRows =
      interchangeDirection === 'dirA'
        ? interchangeRoutes.dirA
        : interchangeRoutes.dirB;
    if (targetRows.length === 0) return;

    const token = ++interchangeFetchSeqRef.current;
    setInterchangeRefreshing(true);
    try {
      const nextMap = await fetchInterchangeDirectionEtas(db, targetRows);
      if (interchangeFetchSeqRef.current !== token) return;
      setInterchangeEtas((prev) => ({ ...prev, ...nextMap }));
      setInterchangeLastUpdated(new Date());
    } finally {
      if (interchangeFetchSeqRef.current === token) {
        setInterchangeRefreshing(false);
      }
    }
  }, [variant, db, interchangeRoutes, interchangeDirection]);

  // Poll interchange ETAs every 30s while viewing an interchange board
  useEffect(() => {
    if (
      variant !== 'v2' ||
      activePage !== 'interchange-board' ||
      !db ||
      !interchangeRoutes
    ) {
      return;
    }
    refreshInterchangeEtas();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshInterchangeEtas();
      }
    }, ETA_POLL_MS);
    return () => window.clearInterval(id);
  }, [variant, activePage, db, interchangeRoutes, refreshInterchangeEtas]);

  // Persist route changes
  const handleAddRoute = useCallback((item: SavedBusItem) => {
    setRoutes((prev) => {
      if (prev.some((r) => r.id === item.id)) return prev;
      const next = [...prev, item];
      saveRoutes(next);
      return next;
    });
  }, []);

  const handleRemoveRoute = useCallback((id: string) => {
    setRoutes((prev) => {
      const next = prev.filter((r) => r.id !== id);
      saveRoutes(next);
      return next;
    });
  }, []);

  const handleMoveRoute = useCallback((id: string, delta: -1 | 1) => {
    setRoutes((prev) => {
      const idx = prev.findIndex((r) => r.id === id);
      if (idx < 0) return prev;
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      saveRoutes(next);
      return next;
    });
  }, []);

  const handleLocateGps = useCallback(async () => {
    setGpsLoading(true);
    setGpsError(null);
    try {
      const pos = await requestCurrentPosition();
      setCoords(pos);
    } catch (err) {
      setGpsError(err instanceof Error ? err.message : '定位失敗');
    } finally {
      setGpsLoading(false);
    }
  }, []);

  const handleClearGps = useCallback(() => {
    saveCoords(null);
    setCoords(null);
    setGpsError(null);
  }, []);

  const handleChangeWeatherPlace = useCallback((place: string | null) => {
    setPreferredWeatherPlace(place);
    savePreferredWeatherPlace(place);
  }, []);

  const handleSelectInterchange = useCallback((def: InterchangeDefinition) => {
    setSelectedInterchangeId(def.id);
    saveLastInterchangeId(def.id);
    setInterchangeDirection('dirA');
    setInterchangeLastUpdated(null);
    setActivePage('interchange-board');
  }, []);

  const handleRefreshBoardNow = useCallback(() => {
    if (!db) {
      initDb(true);
    } else {
      refreshEtas();
    }
    refreshWeather();
  }, [db, initDb, refreshEtas, refreshWeather]);

  const handleRefreshInterchangeNow = useCallback(() => {
    if (!db) {
      initDb(true);
    } else {
      refreshInterchangeEtas();
    }
    refreshWeather();
  }, [db, initDb, refreshInterchangeEtas, refreshWeather]);

  if (activePage === 'editor') {
    return (
      <RouteEditor
        db={db}
        dbLoading={dbLoading}
        routes={routes}
        coords={coords}
        gpsLoading={gpsLoading}
        gpsError={gpsError}
        weather={weather}
        preferredWeatherPlace={preferredWeatherPlace}
        onAddRoute={handleAddRoute}
        onRemoveRoute={handleRemoveRoute}
        onMoveRoute={handleMoveRoute}
        onLocateGps={handleLocateGps}
        onClearGps={handleClearGps}
        onChangeWeatherPlace={handleChangeWeatherPlace}
        onClose={() => setActivePage('board')}
      />
    );
  }

  if (variant === 'v2' && activePage === 'interchange-picker') {
    return (
      <InterchangePickerView
        now={now}
        weather={weather}
        weatherError={weatherError}
        battery={battery}
        coords={coords}
        lastInterchangeId={selectedInterchangeId}
        onSelectInterchange={handleSelectInterchange}
        onBackToMyRoutes={() => setActivePage('board')}
      />
    );
  }

  if (variant === 'v2' && activePage === 'interchange-board') {
    return (
      <InterchangeBoardView
        now={now}
        weather={weather}
        weatherError={weatherError}
        interchange={selectedInterchange}
        direction={interchangeDirection}
        onChangeDirection={setInterchangeDirection}
        dirARows={interchangeRoutes?.dirA ?? []}
        dirBRows={interchangeRoutes?.dirB ?? []}
        etas={interchangeEtas}
        dbLoading={dbLoading}
        dbError={dbError}
        etaRefreshing={interchangeRefreshing}
        lastUpdated={interchangeLastUpdated}
        battery={battery}
        onOpenInterchangePicker={() => setActivePage('interchange-picker')}
        onBackToMyRoutes={() => setActivePage('board')}
        onRefreshNow={handleRefreshInterchangeNow}
      />
    );
  }

  return (
    <BoardView
      now={now}
      weather={weather}
      weatherError={weatherError}
      routes={routes}
      etas={etas}
      dbLoading={dbLoading}
      dbError={dbError}
      etaRefreshing={etaRefreshing}
      lastUpdated={lastUpdated}
      battery={battery}
      onOpenEditor={() => setActivePage('editor')}
      onRefreshNow={handleRefreshBoardNow}
      onOpenInterchange={
        variant === 'v2' ? () => setActivePage('interchange-picker') : undefined
      }
    />
  );
};

export default App;
