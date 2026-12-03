/** Узбекистан: UTC+5 круглый год (без перехода на летнее время). */
const TASHKENT_OFFSET_MIN = 5 * 60;

export interface LocalNow {
  /** 'YYYY-MM-DD' */
  date: string;
  /** 0 = воскресенье … 6 = суббота */
  weekday: number;
  /** минуты от полуночи */
  minutes: number;
}

export function tashkentNow(at: Date = new Date()): LocalNow {
  const local = new Date(at.getTime() + TASHKENT_OFFSET_MIN * 60_000);
  return {
    date: local.toISOString().slice(0, 10),
    weekday: local.getUTCDay(),
    minutes: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

/**
 * Открыто ли сейчас. Интервал с closes <= opens идёт через полночь
 * (10:00–02:00): после полуночи он проверяется по строке ВЧЕРАШНЕГО дня.
 */
export function isOpenAt(
  hours: { weekday: number; opensAt: string; closesAt: string; isClosed: boolean }[],
  now: LocalNow,
): boolean {
  const yesterday = (now.weekday + 6) % 7;
  for (const h of hours) {
    if (h.isClosed) continue;
    const open = toMin(h.opensAt);
    const close = toMin(h.closesAt);
    const overnight = close <= open;
    if (h.weekday === now.weekday) {
      if (overnight ? now.minutes >= open : now.minutes >= open && now.minutes < close) return true;
    }
    if (overnight && h.weekday === yesterday && now.minutes < close) return true;
  }
  return false;
}

/** Расстояние в метрах (для радиусных зон доставки). */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(lat2 - lat1);
  const dLng = rad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
