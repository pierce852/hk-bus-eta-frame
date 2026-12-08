import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { EtaDb } from 'hk-bus-eta';
import type {
  EtaMinutesResult,
  GeoCoords,
  SavedBusItem,
  ThemeMode,
  WeatherData,
} from './types';
import {
  loadPreferredWeatherPlace,
  loadSavedRoutes,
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
import { BoardView } from './components/BoardView';
import { RouteEditor } from './components/RouteEditor';

const ETA_POLL_MS = 30_000;
const WEATHER_POLL_MS = 10 * 60_000;
const DAY_START_HOUR = 6;
const NIGHT_START_HOUR = 18;

function getAutoThemeForDate(d: Date): ThemeMode {
  const hour = d.getHours();
  return hour >= DAY_START_HOUR && hour < NIGHT_START_HOUR ? 'eink' : 'dark';
}

export const App: React.FC = () => {
  const [now, setNow] = useState(() => new Date());
  const theme: ThemeMode = getAutoThemeForDate(now);
  const [isEditing, setIsEditing] = useState(false);

  const [routes, setRoutes] = useState<SavedBusItem[]>(() => loadSavedRoutes());
  const [db, setDb] = useState<EtaDb | null>(null);
  const [dbLoading, setDbLoading] = useState(true);
  const [dbError, setDbError] = useState<string | null>(null);

  const [etas, setEtas] = useState<Record<string, EtaMinutesResult>>({});
  const [etaRefreshing, setEtaRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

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

  // Sync automatic day/night theme class on document root
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('theme-eink', theme === 'eink');
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'eink' ? '#ffffff' : '#050507');
    }
  }, [theme]);

  // Clock tick every 10 seconds (aligned for crisp HH:MM display without wasteful E-Ink repaints)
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
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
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

  // Fetch ETAs for all saved routes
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

  // Poll ETAs every 30s while on main board
  useEffect(() => {
    if (!db || routes.length === 0) return;
    refreshEtas();
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        refreshEtas();
      }
    }, ETA_POLL_MS);
    return () => window.clearInterval(id);
  }, [db, routes, refreshEtas]);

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

  const handleRefreshNow = useCallback(() => {
    if (!db) {
      initDb(true);
    } else {
      refreshEtas();
    }
    refreshWeather();
  }, [db, initDb, refreshEtas, refreshWeather]);

  if (isEditing) {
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
        onClose={() => setIsEditing(false)}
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
      onOpenEditor={() => setIsEditing(true)}
      onRefreshNow={handleRefreshNow}
    />
  );
};

export default App;
