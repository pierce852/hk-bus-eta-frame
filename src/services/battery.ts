export interface BatteryInfo {
  supported: boolean;
  levelPercent: number | null;
  charging: boolean;
}

interface BatteryManagerLike extends EventTarget {
  level: number;
  charging: boolean;
}

interface NavigatorWithBattery extends Navigator {
  getBattery?: () => Promise<BatteryManagerLike>;
}

export async function subscribeBattery(
  onChange: (info: BatteryInfo) => void
): Promise<() => void> {
  const nav = navigator as NavigatorWithBattery;
  if (typeof nav.getBattery !== 'function') {
    onChange({ supported: false, levelPercent: null, charging: false });
    return () => {};
  }

  try {
    const battery = await nav.getBattery();
    const emit = () => {
      onChange({
        supported: true,
        levelPercent: Math.round(battery.level * 100),
        charging: battery.charging,
      });
    };
    emit();
    battery.addEventListener('levelchange', emit);
    battery.addEventListener('chargingchange', emit);
    return () => {
      battery.removeEventListener('levelchange', emit);
      battery.removeEventListener('chargingchange', emit);
    };
  } catch {
    onChange({ supported: false, levelPercent: null, charging: false });
    return () => {};
  }
}
