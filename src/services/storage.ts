import type { SavedBusItem, ThemeMode } from '../types';

const ROUTES_KEY = 'hk_bus_frame_routes_v1';
const THEME_KEY = 'hk_bus_frame_theme_v1';
const WEATHER_PLACE_KEY = 'hk_bus_frame_weather_place_v1';

export function loadSavedRoutes(): SavedBusItem[] {
  try {
    const raw = localStorage.getItem(ROUTES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (item): item is SavedBusItem =>
          item &&
          typeof item.id === 'string' &&
          typeof item.routeKey === 'string' &&
          typeof item.route === 'string' &&
          typeof item.seq === 'number'
      );
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

export function saveRoutes(items: SavedBusItem[]): void {
  try {
    localStorage.setItem(ROUTES_KEY, JSON.stringify(items));
  } catch {
    // ignore storage errors
  }
}

export function loadThemeMode(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === 'eink' || raw === 'dark') return raw;
  } catch {
    // ignore
  }
  return 'dark';
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, mode);
  } catch {
    // ignore
  }
}

export function loadPreferredWeatherPlace(): string | null {
  try {
    const raw = localStorage.getItem(WEATHER_PLACE_KEY);
    return raw && raw.trim() ? raw : null;
  } catch {
    return null;
  }
}

export function savePreferredWeatherPlace(place: string | null): void {
  try {
    if (!place) {
      localStorage.removeItem(WEATHER_PLACE_KEY);
    } else {
      localStorage.setItem(WEATHER_PLACE_KEY, place);
    }
  } catch {
    // ignore
  }
}
