import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { formatSom, formatUzPhone, type OrderDto, type OrderStatus } from '@shedevr/shared';
import { useAuth } from '../auth/AuthProvider';
import { LoginBox } from '../auth/LoginBox';
import { CardDetails } from '../components/CardDetails';
import { CheckIcon } from '../components/icons';
import { Button, Card, Spinner } from '../components/ui';
import { DATE_LOCALE, useI18n } from '../i18n';
import { api, ApiRequestError } from '../lib/api';
import { telHref } from '../lib/store-info';

const FINAL: OrderStatus[] = ['completed', 'cancelled'];

/** /order/:publicId — отслеживание статуса (обновление каждые 10 секунд, пока заказ не завершён). */
export function OrderPage() {
  const { publicId } = useParams();
  const { t, tl, te } = useI18n();
  const { status: authStatus } = useAuth();
  const justPlaced = Boolean((useLocation().state as { justPlaced?: boolean } | null)?.justPlaced);
  const [order, setOrder] = useState<OrderDto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setOrder(await api<OrderDto>(`/orders/${publicId}`));
      setError(null);
    } catch (e) {
      setError(te(e instanceof ApiRequestError ? e.code : 'generic'));
    }
  }, [publicId, te]);

  useEffect(() => {
    if (authStatus !== 'authenticated') return;
    void load();
  }, [authStatus, load]);

  useEffect(() => {
    if (!order || FINAL.includes(order.status)) return;
    const id = window.setInterval(() => void load(), 10_000);
    return () => window.clearInterval(id);
  }, [order, load]);

  if (authStatus !== 'authenticated') {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card className="py-10">
          <LoginBox />
        </Card>
      </div>
    );
  }
  if (!order) {
    return (
      <div className="grid min-h-[50vh] place-items-center gap-3 text-center">
        {error ? (
          <>
            <p className="text-hint">{error}</p>
            <Button onClick={() => void load()}>{t('common.retry')}</Button>
          </>
        ) : (
          <Spinner />
        )}
      </div>
    );
  }

  const steps: OrderStatus[] = order.type === 'delivery' ? ['new', 'preparing', 'ready', 'delivering', 'completed'] : ['new', 'preparing', 'ready', 'completed'];
  const currentIdx = steps.indexOf(order.status);
  const time = (s: number | null) =>
    s ? new Date(s * 1000).toLocaleTimeString(DATE_LOCALE, { hour: '2-digit', minute: '2-digit' }) : null;
  const stepTime: Partial<Record<OrderStatus, string | null>> = {
    new: time(order.createdAt),
    preparing: time(order.confirmedAt),
    ready: time(order.readyAt),
    delivering: time(order.deliveringAt),
    completed: time(order.completedAt),
  };

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      {justPlaced && order.status === 'new' && (
        <div className="rounded-3xl bg-gradient-to-br from-orange-500 to-amber-400 p-5 text-white shadow-lg shadow-orange-500/30">
          <div className="text-3xl">🎉</div>
          <h2 className="mt-1 text-xl font-extrabold">{t('order.thanks')}</h2>
          <p className="text-white/90">{t('order.waitingCall')}</p>
        </div>
      )}

      <Card className="space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold">{t('order.title', { n: order.dailyNumber })}</h1>
            <p className="text-sm text-hint">{t(`statusHint.${order.status}`)}</p>
          </div>
          <span
            className={`rounded-xl px-3 py-1.5 text-sm font-bold ${
              order.status === 'cancelled' ? 'bg-danger/10 text-danger' : order.status === 'completed' ? 'bg-success/10 text-success' : 'bg-soft text-soft-fg'
            }`}
          >
            {t(`status.${order.status}`)}
          </span>
        </div>

        {order.status === 'cancelled' ? (
          order.cancelReason && <p className="text-sm text-danger">{t('order.cancelReason', { reason: order.cancelReason })}</p>
        ) : (
          <ol className="relative space-y-4 pl-1">
            {steps.map((s, i) => {
              const done = i < currentIdx || order.status === 'completed';
              const current = i === currentIdx && order.status !== 'completed';
              return (
                <li key={s} className="relative flex items-center gap-3">
                  {i < steps.length - 1 && (
                    <span className={`absolute top-8 left-[15px] h-[calc(100%-8px)] w-0.5 ${done ? 'bg-primary' : 'bg-line'}`} aria-hidden />
                  )}
                  <span
                    className={`relative grid size-8 shrink-0 place-items-center rounded-full text-sm font-bold ${
                      done ? 'bg-primary text-primary-fg' : current ? 'bg-soft text-soft-fg ring-2 ring-primary' : 'bg-bg text-hint'
                    }`}
                  >
                    {done ? <CheckIcon width={16} height={16} strokeWidth={3} /> : i + 1}
                    {current && <span className="absolute inset-0 animate-ping rounded-full bg-primary/30" />}
                  </span>
                  <span className={`flex-1 font-semibold ${done || current ? '' : 'text-hint'}`}>{t(`status.${s}`)}</span>
                  {stepTime[s] && (done || current) && <span className="text-sm text-hint tabular-nums">{stepTime[s]}</span>}
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      {order.card && <CardDetails card={order.card} amount={order.total} />}

      <Card className="space-y-3">
        <h2 className="font-bold">{t('order.items')}</h2>
        <ul className="divide-y divide-line">
          {order.items.map((it, i) => (
            <li key={i} className="flex justify-between gap-3 py-2 text-sm">
              <div>
                <span className="font-semibold">
                  {it.quantity} × {tl(it.name)}
                </span>
                {it.modifiers.length > 0 && (
                  <div className="text-xs text-hint">{it.modifiers.map((m) => `${tl(m.name)}${m.quantity > 1 ? ` ×${m.quantity}` : ''}`).join(', ')}</div>
                )}
                {it.comment && <div className="text-xs text-hint italic">«{it.comment}»</div>}
              </div>
              <span className="font-semibold whitespace-nowrap tabular-nums">{formatSom(it.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className="space-y-1 border-t border-line pt-3 text-sm">
          {order.type === 'delivery' && (
            <div className="flex justify-between">
              <span className="text-hint">{t('cart.delivery')}</span>
              {order.deliveryFeeNegotiable ? (
                <span className="font-bold text-soft-fg">{t('cart.negotiable')}</span>
              ) : order.deliveryFee > 0 ? (
                <span className="tabular-nums">{formatSom(order.deliveryFee)}</span>
              ) : (
                <span className="font-bold text-success">{t('cart.free')}</span>
              )}
            </div>
          )}
          <div className="flex justify-between text-lg font-extrabold">
            <span>{t('cart.total')}</span>
            <span className="tabular-nums">{formatSom(order.total)}</span>
          </div>
          {order.deliveryFeeNegotiable && <p className="text-xs text-hint">{t('checkout.totalNoDelivery')}</p>}
        </div>
      </Card>

      <Card className="space-y-2 text-sm">
        <h2 className="font-bold">{t('order.details')}</h2>
        <Row label={order.type === 'delivery' ? t('checkout.delivery') : t('checkout.pickup')}>
          {order.type === 'delivery'
            ? [order.deliveryZoneName, order.addressLine, order.entrance && `${t('checkout.entrance')} ${order.entrance}`, order.floor && `${t('checkout.floor')} ${order.floor}`, order.apartment && `${t('checkout.apartment')} ${order.apartment}`, order.landmark]
                .filter(Boolean)
                .join(', ')
            : '—'}
        </Row>
        <Row label={t('checkout.contact')}>
          {order.customerName}, {formatUzPhone(order.customerPhone)}
        </Row>
        <Row label={t('order.payment')}>
          {t(`payment.${order.paymentMethod}`)} · {order.paymentStatus === 'paid' ? t('order.paid') : t('order.unpaid')}
          {order.changeFrom ? ` · ${t('order.changeFrom', { sum: formatSom(order.changeFrom) })}` : ''}
        </Row>
        {order.comment && <Row label={t('checkout.comment')}>{order.comment}</Row>}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        {order.storePhone && (
          <a href={telHref(order.storePhone)} className="text-sm font-semibold text-link">
            {t('order.callUs', { phone: formatUzPhone(order.storePhone) })}
          </a>
        )}
        <Link to="/menu">
          <Button variant="soft">{t('order.repeat')}</Button>
        </Link>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="shrink-0 text-hint">{label}</span>
      <span className="text-right">{children}</span>
    </div>
  );
}
