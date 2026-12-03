import type { StoreInfoDto } from '@shedevr/shared';

/** «10:00 – 02:00», если график одинаковый каждый день; иначе — для сегодняшнего дня. */
export function hoursLabel(store: StoreInfoDto): { same: boolean; text: string } {
  const open = store.workingHours.filter((h) => !h.isClosed);
  if (!open.length) return { same: false, text: '—' };
  const fmt = (h: { opensAt: string; closesAt: string }) => `${h.opensAt} – ${h.closesAt}`;
  const first = fmt(open[0]!);
  const same = open.length === 7 && open.every((h) => fmt(h) === first);
  if (same) return { same: true, text: first };
  const today = new Date().getDay();
  const todayRows = open.filter((h) => h.weekday === today);
  return { same: false, text: todayRows.length ? todayRows.map(fmt).join(', ') : '—' };
}

export function telHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}
