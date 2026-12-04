import type { GeoCoords } from '../types';

const GEO_STORAGE_KEY = 'hk_bus_frame_geo_v1';

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistance(meters: number): string {
  if (!Number.isFinite(meters)) return '';
  if (meters < 1000) return `${Math.round(meters)}m`;
  return `${(meters / 1000).toFixed(1)}km`;
}

export function loadSavedCoords(): GeoCoords | null {
  try {
    const raw = localStorage.getItem(GEO_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeoCoords>;
    if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
      return {
        lat: parsed.lat,
        lng: parsed.lng,
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
      };
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveCoords(coords: GeoCoords | null): void {
  try {
    if (!coords) {
      localStorage.removeItem(GEO_STORAGE_KEY);
    } else {
      localStorage.setItem(GEO_STORAGE_KEY, JSON.stringify(coords));
    }
  } catch {
    // ignore storage errors
  }
}

export function requestCurrentPosition(timeoutMs = 10000): Promise<GeoCoords> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      reject(new Error('此裝置或瀏覽器不支援 GPS 定位'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: GeoCoords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          updatedAt: Date.now(),
        };
        saveCoords(coords);
        resolve(coords);
      },
      (err) => {
        switch (err.code) {
          case err.PERMISSION_DENIED:
            reject(new Error('定位權限被拒（請於瀏覽器允許位置權限）'));
            break;
          case err.POSITION_UNAVAILABLE:
            reject(new Error('未能取得 GPS 位置（室內或裝置無定位模組）'));
            break;
          case err.TIMEOUT:
            reject(new Error('GPS 定位逾時，請再試或手動選擇'));
            break;
          default:
            reject(new Error('無法取得目前位置'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 60_000,
      }
    );
  });
}
