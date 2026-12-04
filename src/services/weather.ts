import type { GeoCoords, WeatherData } from '../types';
import { haversineMeters } from './geo';

const HKO_RHRREAD_URL =
  'https://data.weather.gov.hk/weatherAPI/opendata/weather.php?dataType=rhrread&lang=tc';

/** Coordinates of HKO regional temperature stations (Traditional Chinese names) */
export const HKO_STATION_COORDS: Record<string, { lat: number; lng: number }> = {
  '香港天文台': { lat: 22.3019, lng: 114.1742 },
  '京士柏': { lat: 22.3119, lng: 114.1728 },
  '黃竹坑': { lat: 22.2478, lng: 114.1736 },
  '打鼓嶺': { lat: 22.5286, lng: 114.1567 },
  '流浮山': { lat: 22.4689, lng: 113.9836 },
  '大埔': { lat: 22.4461, lng: 114.1789 },
  '沙田': { lat: 22.4025, lng: 114.2100 },
  '屯門': { lat: 22.3858, lng: 113.9642 },
  '將軍澳': { lat: 22.3158, lng: 114.2556 },
  '西貢': { lat: 22.3756, lng: 114.2744 },
  '長洲': { lat: 22.2011, lng: 114.0267 },
  '赤鱲角': { lat: 22.3094, lng: 113.9219 },
  '青衣': { lat: 22.3442, lng: 114.1100 },
  '石崗': { lat: 22.4361, lng: 114.0847 },
  '荃灣可觀': { lat: 22.3836, lng: 114.1078 },
  '荃灣城門谷': { lat: 22.3756, lng: 114.1267 },
  '香港公園': { lat: 22.2783, lng: 114.1622 },
  '筲箕灣': { lat: 22.2817, lng: 114.2361 },
  '九龍城': { lat: 22.3350, lng: 114.1847 },
  '跑馬地': { lat: 22.2706, lng: 114.1836 },
  '黃大仙': { lat: 22.3394, lng: 114.2053 },
  '赤柱': { lat: 22.2142, lng: 114.2186 },
  '觀塘': { lat: 22.3186, lng: 114.2247 },
  '深水埗': { lat: 22.3358, lng: 114.1369 },
  '啟德跑道公園': { lat: 22.3047, lng: 114.2169 },
  '元朗公園': { lat: 22.4408, lng: 114.0183 },
  '大美督': { lat: 22.4753, lng: 114.2375 },
  '上水': { lat: 22.5019, lng: 114.1286 },
};

interface HkoRhrreadResponse {
  icon?: number[];
  temperature?: {
    data?: Array<{ place: string; value: number; unit: string }>;
  };
  humidity?: {
    data?: Array<{ place: string; value: number; unit: string }>;
  };
  updateTime?: string;
}

export function mapHkoIcon(code: number | null): { text: string; symbol: string } {
  if (code == null) return { text: '', symbol: '☁' };
  switch (code) {
    case 50:
      return { text: '天晴', symbol: '☀' };
    case 51:
      return { text: '間有陽光', symbol: '⛅' };
    case 52:
      return { text: '短暫陽光', symbol: '⛅' };
    case 53:
    case 54:
      return { text: '陽光驟雨', symbol: '🌦' };
    case 60:
      return { text: '多雲', symbol: '☁' };
    case 61:
      return { text: '密雲', symbol: '☁' };
    case 62:
      return { text: '微雨', symbol: '☂' };
    case 63:
      return { text: '有雨', symbol: '☂' };
    case 64:
      return { text: '大雨', symbol: '☔' };
    case 65:
      return { text: '雷暴', symbol: '⚡' };
    case 70:
    case 71:
    case 72:
    case 73:
    case 74:
    case 75:
      return { text: '天色良好', symbol: '☾' };
    case 76:
      return { text: '大致多雲', symbol: '☁' };
    case 77:
      return { text: '天色大致良好', symbol: '☾' };
    case 80:
      return { text: '大風', symbol: '≈' };
    case 81:
      return { text: '乾燥', symbol: '☀' };
    case 82:
      return { text: '潮濕', symbol: '☁' };
    case 83:
    case 84:
      return { text: '有霧', symbol: '≡' };
    case 85:
      return { text: '有煙霞', symbol: '≡' };
    case 90:
      return { text: '酷熱', symbol: '☀' };
    case 91:
      return { text: '暖和', symbol: '☀' };
    case 92:
      return { text: '清涼', symbol: '❄' };
    case 93:
      return { text: '寒冷', symbol: '❄' };
    default:
      return { text: '多雲', symbol: '☁' };
  }
}

export function findNearestHkoPlace(
  coords: GeoCoords,
  availablePlaces: string[]
): string {
  let bestPlace = availablePlaces.includes('香港天文台')
    ? '香港天文台'
    : availablePlaces[0] ?? '香港天文台';
  let bestDist = Infinity;

  for (const place of availablePlaces) {
    const station = HKO_STATION_COORDS[place];
    if (!station) continue;
    const dist = haversineMeters(coords.lat, coords.lng, station.lat, station.lng);
    if (dist < bestDist) {
      bestDist = dist;
      bestPlace = place;
    }
  }
  return bestPlace;
}

export async function fetchHkoWeather(
  coords: GeoCoords | null,
  preferredPlace: string | null
): Promise<WeatherData> {
  const res = await fetch(HKO_RHRREAD_URL, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`HKO HTTP ${res.status}`);
  }
  const data = (await res.json()) as HkoRhrreadResponse;
  const tempList = data.temperature?.data ?? [];
  const availablePlaces = tempList.map((t) => t.place);

  let targetPlace = '香港天文台';
  if (preferredPlace && availablePlaces.includes(preferredPlace)) {
    targetPlace = preferredPlace;
  } else if (coords && availablePlaces.length > 0) {
    targetPlace = findNearestHkoPlace(coords, availablePlaces);
  } else if (!availablePlaces.includes('香港天文台') && availablePlaces.length > 0) {
    targetPlace = availablePlaces[0];
  }

  const tempEntry =
    tempList.find((t) => t.place === targetPlace) ?? tempList[0] ?? null;
  const iconCode = Array.isArray(data.icon) && data.icon.length > 0 ? data.icon[0] : null;
  const { text, symbol } = mapHkoIcon(iconCode);
  const humidity = data.humidity?.data?.[0]?.value ?? null;

  return {
    place: tempEntry?.place ?? targetPlace,
    temperature: tempEntry ? tempEntry.value : null,
    iconCode,
    conditionText: text,
    symbol,
    humidity,
    updatedAt: data.updateTime ?? new Date().toISOString(),
    availablePlaces,
  };
}
