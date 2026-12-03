import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACTIVE_STATUSES,
  formatSom,
  formatUzPhone,
  nextStatuses,
  type AdminOrderDto,
  type OrderHistoryEntry,
  type OrderStatus,
} from '@shedevr/shared';
import { PhoneIcon } from '../../components/icons';
import { Spinner } from '../../components/ui';
import { DATE_LOCALE, useI18n, type MessageKey } from '../../i18n';
import { api, ApiRequestError } from '../../lib/api';
import { telHref } from '../../lib/store-info';
import { haptic } from '../../lib/telegram';

const POLL_MS = 5000;
const REMIND_MS = 20000;
const SOUND_KEY = 'shedevr.admin.sound';

const STATUS_CLS: Record<OrderStatus, string> = {
  new: 'bg-red-500 text-white',
  preparing: 'bg-amber-400 text-amber-950',
  ready: 'bg-emerald-500 text-white',
  delivering: 'bg-sky-500 text-white',
  completed: 'bg-line text-hint',
  cancelled: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300',
};

const ACTION_CLS: Partial<Record<OrderStatus, string>> = {
  preparing: 'bg-emerald-600 text-white hover:bg-emerald-700',
  ready: 'bg-amber-500 text-white hover:bg-amber-600',
  delivering: 'bg-sky-600 text-white hover:bg-sky-700',
  completed: 'bg-fg text-card hover:opacity-90',
};

const tashkentDate = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Tashkent' });
const hhmm = (sec: number) =>
  new Date(sec * 1000).toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' });

function useErrorText() {
  const { t } = useI18n();
  return (e: unknown) => {
    const key = `errors.${e instanceof ApiRequestError ? e.code : 'generic'}` as MessageKey;
    const text = t(key);
    return text === key ? t('errors.generic') : text;
  };
}

// ─── Звук ────────────────────────────────────────────────────────────────────

let audioCtx: AudioContext | null = null;
function beep() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  // Три коротких сигнала — слышно на кухне
  [0, 0.22, 0.44].forEach((t, i) => {
    const osc = audioCtx!.createOscillator();
    const gain = audioCtx!.createGain();
    osc.type = 'sine';
    osc.frequency.value = i === 2 ? 1320 : 880;
    gain.gain.setValueAtTime(0.0001, now + t);
    gain.gain.exponentialRampToValueAtTime(0.5, now + t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.18);
    osc.connect(gain).connect(audioCtx!.destination);
    osc.start(now + t);
    osc.stop(now + t + 0.2);
  });
}

function readSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) === '1';
  } catch {
    return false;
  }
}

// ─── Страница ────────────────────────────────────────────────────────────────

export function OrdersPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<'active' | 'history'>('active');
  const [sound, setSound] = useState(false);

  // Браузер разрешает звук только после нажатия — поэтому кнопка «включить звук»
  function toggleSound() {
    const next = !sound;
    if (next) {
      audioCtx ??= new AudioContext();
      void audioCtx.resume();
      beep();
    }
    setSound(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? '1' : '0');
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    // Был включён раньше — включим при первом касании страницы
    if (!readSound()) return;
    const on = () => {
      audioCtx ??= new AudioContext();
      void audioCtx.resume();
      setSound(true);
    };
    window.addEventListener('pointerdown', on, { once: true });
    return () => window.removeEventListener('pointerdown', on);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-2xl bg-card p-1 ring-1 ring-line">
          {(['active', 'history'] as const).map((x) => (
            <button
              key={x}
              onClick={() => setTab(x)}
              className={`rounded-xl px-4 py-2 text-sm font-bold ${tab === x ? 'bg-primary text-primary-fg' : 'text-hint'}`}
            >
              {t(`orders.${x}`)}
            </button>
          ))}
        </div>
        <button
          onClick={toggleSound}
          className={`rounded-2xl px-4 py-2 text-sm font-bold ring-1 ${sound ? 'bg-soft text-soft-fg ring-primary' : 'bg-card ring-line'}`}
        >
          {sound ? t('orders.soundOn') : t('orders.soundOff')}
        </button>
      </div>
      {tab === 'active' ? <ActiveOrders sound={sound} /> : <DayOrders />}
    </div>
  );
}

function ActiveOrders({ sound }: { sound: boolean }) {
  const { t } = useI18n();
  const [orders, setOrders] = useState<AdminOrderDto[] | null>(null);
  const [offline, setOffline] = useState(false);
  const [filter, setFilter] = useState<OrderStatus | 'all'>('all');
  const seenNew = useRef<Set<string> | null>(null);
  const soundRef = useRef(sound);
  soundRef.current = sound;

  const load = useCallback(async () => {
    try {
      const list = await api<AdminOrderDto[]>('/admin/orders?view=active');
      setOffline(false);
      setOrders(list);
      const fresh = list.filter((o) => o.status === 'new').map((o) => o.publicId);
      if (seenNew.current && fresh.some((id) => !seenNew.current!.has(id))) {
        if (soundRef.current) beep();
        haptic('warning');
      }
      seenNew.current = new Set([...(seenNew.current ?? []), ...fresh]);
    } catch {
      setOffline(true);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => {
      if (document.visibilityState === 'visible' || soundRef.current) void load();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [load]);

  const newCount = orders?.filter((o) => o.status === 'new').length ?? 0;

  // Напоминание, пока есть неподтверждённые заказы
  useEffect(() => {
    if (!newCount || !sound) return;
    const id = setInterval(beep, REMIND_MS);
    return () => clearInterval(id);
  }, [newCount, sound]);

  useEffect(() => {
    const base = t('admin.nav.orders');
    document.title = newCount ? `(${newCount}) ${base}` : base;
    return () => {
      document.title = 'Shedevr Kebab';
    };
  }, [newCount, t]);

  const replace = (o: AdminOrderDto) =>
    setOrders((prev) =>
      (prev ?? []).map((x) => (x.publicId === o.publicId ? o : x)).filter((x) => (ACTIVE_STATUSES as readonly string[]).includes(x.status)),
    );

  const counts = useMemo(() => {
    const m = new Map<OrderStatus, number>();
    orders?.forEach((o) => m.set(o.status, (m.get(o.status) ?? 0) + 1));
    return m;
  }, [orders]);

  if (!orders) return <div className="grid place-items-center py-20">{offline ? <p className="text-danger">{t('orders.offline')}</p> : <Spinner />}</div>;

  const shown = orders
    .filter((o) => filter === 'all' || o.status === filter)
    .sort((a, b) => Number(b.status === 'new') - Number(a.status === 'new') || a.createdAt - b.createdAt);

  return (
    <div className="space-y-4">
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
        {(['all', ...ACTIVE_STATUSES] as const).map((s) => {
          const n = s === 'all' ? orders.length : (counts.get(s) ?? 0);
          return (
            <button
              key={s}
              onClick={() => setFilter(s)}
              className={`flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2 text-sm font-bold ring-1 ${
                filter === s ? 'bg-fg text-card ring-fg' : 'bg-card ring-line'
              }`}
            >
              {s === 'all' ? t('orders.all') : t(`status.${s}`)}
              <span
                className={`min-w-6 rounded-lg px-1.5 text-center text-xs ${
                  s === 'new' && n > 0 ? 'animate-pulse bg-red-500 text-white' : 'bg-line'
                }`}
              >
                {n}
              </span>
            </button>
          );
        })}
      </div>

      {offline && <p className="rounded-xl bg-danger/10 p-3 text-sm font-semibold text-danger">{t('orders.offline')}</p>}
      {shown.length === 0 && <p className="py-16 text-center text-hint">{t('orders.empty')}</p>}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {shown.map((o) => (
          <OrderCard key={o.publicId} order={o} onChange={replace} />
        ))}
      </div>
    </div>
  );
}

function DayOrders() {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [date, setDate] = useState(tashkentDate);
  const [orders, setOrders] = useState<AdminOrderDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    setOrders(null);
    setError(null);
    api<AdminOrderDto[]>(`/admin/orders?view=day&date=${date}`)
      .then((list) => alive && setOrders(list))
      .catch((e) => alive && setError(errorText(e)));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date]);

  const done = orders?.filter((o) => o.status === 'completed') ?? [];
  const revenue = done.reduce((s, o) => s + o.total, 0);
  const cancelled = orders?.filter((o) => o.status === 'cancelled').length ?? 0;

  return (
    <div className="space-y-4">
      <input
        type="date"
        value={date}
        max={tashkentDate()}
        onChange={(e) => e.target.value && setDate(e.target.value)}
        className="h-11 rounded-2xl bg-card px-4 font-semibold ring-1 ring-line"
      />
      {error && <p className="text-danger">{error}</p>}
      {!orders && !error && <Spinner />}
      {orders && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat label={t('orders.summaryCount')} value={String(orders.length)} />
            <Stat label={t('orders.summaryRevenue')} value={formatSom(revenue)} accent />
            <Stat label={t('orders.summaryAvg')} value={done.length ? formatSom(Math.round(revenue / done.length)) : '—'} />
            <Stat label={t('orders.summaryCancelled')} value={String(cancelled)} />
          </div>
          {orders.length === 0 && <p className="py-12 text-center text-hint">{t('orders.emptyDay')}</p>}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {orders.map((o) => (
              <OrderCard
                key={o.publicId}
                order={o}
                onChange={(u) => setOrders((prev) => prev?.map((x) => (x.publicId === u.publicId ? u : x)) ?? null)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="rounded-3xl bg-card p-4 ring-1 ring-line">
      <div className="text-xs font-semibold text-hint">{label}</div>
      <div className={`mt-1 text-xl font-extrabold tabular-nums ${accent ? 'text-primary' : ''}`}>{value}</div>
    </div>
  );
}

// ─── Карточка заказа ─────────────────────────────────────────────────────────

function OrderCard({ order: o, onChange }: { order: AdminOrderDto; onChange: (o: AdminOrderDto) => void }) {
  const { t, tl } = useI18n();
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [history, setHistory] = useState<OrderHistoryEntry[] | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const actions = nextStatuses(o.status, o.type);
  const isActive = (ACTIVE_STATUSES as readonly string[]).includes(o.status);
  const minutes = Math.max(0, Math.floor((Date.now() / 1000 - o.createdAt) / 60));

  async function run<T>(fn: () => Promise<T>, ok: (v: T) => void) {
    setBusy(true);
    setError(null);
    try {
      ok(await fn());
      haptic('success');
    } catch (e) {
      setError(errorText(e));
      haptic('error');
    } finally {
      setBusy(false);
    }
  }

  const setStatus = (status: OrderStatus, why?: string) =>
    run(
      () => api<AdminOrderDto>(`/admin/orders/${o.publicId}/status`, { body: { status, reason: why } }),
      (u) => {
        setCancelling(false);
        setHistory(null);
        onChange(u);
      },
    );

  const togglePaid = () =>
    run(() => api<AdminOrderDto>(`/admin/orders/${o.publicId}/payment`, { method: 'PATCH', body: { paid: o.paymentStatus !== 'paid' } }), onChange);

  async function toggleHistory() {
    if (showHistory) return setShowHistory(false);
    setShowHistory(true);
    if (!history) {
      try {
        setHistory(await api<OrderHistoryEntry[]>(`/admin/orders/${o.publicId}/history`));
      } catch (e) {
        setError(errorText(e));
      }
    }
  }

  return (
    <article
      className={`flex flex-col gap-3 rounded-3xl bg-card p-4 shadow-sm ring-2 ${
        o.status === 'new' ? 'ring-red-500' : 'ring-line'
      } ${isActive ? '' : 'opacity-80'}`}
    >
      {/* Шапка */}
      <header className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-2xl font-extrabold tabular-nums">#{o.dailyNumber}</span>
            <span className={`rounded-lg px-2 py-0.5 text-xs font-bold ${STATUS_CLS[o.status]}`}>{t(`status.${o.status}`)}</span>
          </div>
          <div className="text-xs text-hint">
            {hhmm(o.createdAt)}
            {isActive && ` · ${t('orders.minutesAgo', { n: minutes })}`} · {t(`orders.source.${o.source}`)}
          </div>
        </div>
        <span className="rounded-xl bg-soft px-2.5 py-1 text-xs font-bold whitespace-nowrap text-soft-fg">
          {o.type === 'delivery' ? `🚗 ${t('orders.delivery')}` : `🏃 ${t('orders.pickup')}`}
        </span>
      </header>

      {/* Клиент */}
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-bg p-3">
        <div className="min-w-0">
          <div className="truncate font-bold">{o.customerName}</div>
          <a href={telHref(o.customerPhone)} className="text-lg font-extrabold whitespace-nowrap text-link tabular-nums">
            {formatUzPhone(o.customerPhone)}
          </a>
        </div>
        <a
          href={telHref(o.customerPhone)}
          aria-label="Call"
          className="grid size-11 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white"
        >
          <PhoneIcon width={20} height={20} />
        </a>
      </div>

      {o.type === 'delivery' && (
        <div className="text-sm">
          {o.deliveryZoneName && (
            <div className="font-semibold">
              📍 {o.deliveryZoneName}
              {o.deliveryFeeNegotiable && <span className="ml-1 font-bold text-soft-fg">· {t('cart.negotiable')}</span>}
            </div>
          )}
          <div>
            {[
              o.addressLine,
              o.entrance && `${t('checkout.entrance')} ${o.entrance}`,
              o.floor && `${t('checkout.floor')} ${o.floor}`,
              o.apartment && `${t('checkout.apartment')} ${o.apartment}`,
            ]
              .filter(Boolean)
              .join(', ')}
          </div>
          {o.landmark && <div className="text-hint">{t('checkout.landmark')}: {o.landmark}</div>}
        </div>
      )}

      {o.comment && <p className="rounded-xl bg-amber-100 p-2.5 text-sm font-semibold text-amber-900 dark:bg-amber-950 dark:text-amber-200">💬 {o.comment}</p>}

      {/* Состав */}
      <ul className="space-y-1.5 border-t border-line pt-3 text-sm">
        {o.items.map((it, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span className="min-w-0">
              <b className="tabular-nums">{it.quantity}×</b> {tl(it.name)}
              {it.modifiers.length > 0 && <span className="text-hint"> · {it.modifiers.map((m) => tl(m.name)).join(', ')}</span>}
              {it.comment && <span className="block text-xs text-hint">💬 {it.comment}</span>}
            </span>
            <span className="shrink-0 tabular-nums">{it.lineTotal ? formatSom(it.lineTotal) : t('cart.free')}</span>
          </li>
        ))}
      </ul>

      <div className="space-y-1 border-t border-line pt-3 text-sm">
        {o.type === 'delivery' && (
          <div className="flex justify-between text-hint">
            <span>{t('cart.delivery')}</span>
            <span>{o.deliveryFeeNegotiable ? t('cart.negotiable') : o.deliveryFee ? formatSom(o.deliveryFee) : t('cart.free')}</span>
          </div>
        )}
        <div className="flex justify-between text-lg font-extrabold">
          <span>{t('cart.total')}</span>
          <span className="tabular-nums">{formatSom(o.total)}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {o.paymentMethod === 'cash' ? '💵' : '💳'} {t(`payment.${o.paymentMethod}`)}
            {o.changeFrom ? <span className="text-hint"> · {t('orders.change', { sum: formatSom(o.changeFrom) })}</span> : null}
          </span>
          {o.status !== 'cancelled' && (
            <button
              disabled={busy}
              onClick={togglePaid}
              className={`rounded-lg px-2 py-1 text-xs font-bold ${
                o.paymentStatus === 'paid' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' : 'bg-line text-hint'
              }`}
              title={o.paymentStatus === 'paid' ? t('orders.markUnpaid') : t('orders.markPaid')}
            >
              {o.paymentStatus === 'paid' ? `✓ ${t('orders.paid')}` : t('orders.unpaid')}
            </button>
          )}
        </div>
      </div>

      {(o.confirmedByName || o.cancelReason) && (
        <div className="text-xs text-hint">
          {o.confirmedByName && <div>{t('orders.confirmedBy', { name: o.confirmedByName })}</div>}
          {o.cancelReason && <div className="text-danger">❌ {o.cancelReason}</div>}
        </div>
      )}

      {error && <p className="rounded-xl bg-danger/10 p-2.5 text-sm font-semibold text-danger">{error}</p>}

      {/* Действия */}
      {cancelling ? (
        <div className="space-y-2 rounded-2xl bg-bg p-3">
          <label className="text-sm font-semibold">{t('orders.cancelReason')}</label>
          <input
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={300}
            placeholder={t('orders.cancelReasonPlaceholder')}
            className="h-11 w-full rounded-xl bg-card px-3 ring-1 ring-line"
          />
          <div className="flex gap-2">
            <button onClick={() => setCancelling(false)} className="h-11 flex-1 rounded-xl bg-card font-bold ring-1 ring-line">
              {t('orders.back')}
            </button>
            <button
              disabled={busy}
              onClick={() => void setStatus('cancelled', reason)}
              className="h-11 flex-1 rounded-xl bg-red-600 font-bold text-white disabled:opacity-50"
            >
              {t('orders.cancelConfirm')}
            </button>
          </div>
        </div>
      ) : (
        actions.length > 0 && (
          <div className="flex gap-2">
            {actions
              .filter((a) => a !== 'cancelled')
              .map((a) => (
                <button
                  key={a}
                  disabled={busy}
                  onClick={() => void setStatus(a)}
                  className={`h-12 flex-1 rounded-2xl text-base font-extrabold transition active:scale-[0.98] disabled:opacity-50 ${ACTION_CLS[a]}`}
                >
                  {t(`orders.action.${a}` as MessageKey)}
                </button>
              ))}
            {actions.includes('cancelled') && (
              <button
                disabled={busy}
                onClick={() => setCancelling(true)}
                aria-label={t('orders.action.cancelled')}
                className="h-12 rounded-2xl px-4 font-bold text-red-600 ring-1 ring-red-200 hover:bg-red-50 dark:ring-red-900 dark:hover:bg-red-950"
              >
                ❌
              </button>
            )}
          </div>
        )
      )}

      <button onClick={() => void toggleHistory()} className="self-start text-xs font-semibold text-hint underline-offset-2 hover:underline">
        {showHistory ? t('orders.hideHistory') : t('orders.showHistory')}
      </button>
      {showHistory && (
        <ol className="space-y-1 text-xs text-hint">
          {!history && <li>…</li>}
          {history?.map((h, i) => (
            <li key={i}>
              {hhmm(h.at)} — {t(`status.${h.to}`)}
              {h.staffName && ` · ${h.staffName}`}
              {h.note && ` · ${h.note}`}
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}
