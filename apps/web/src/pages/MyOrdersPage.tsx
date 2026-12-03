import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { formatSom, type OrderDto } from '@shedevr/shared';
import { useAuth } from '../auth/AuthProvider';
import { LoginBox } from '../auth/LoginBox';
import { Button, Card, Spinner } from '../components/ui';
import { useI18n } from '../i18n';
import { api, ApiRequestError } from '../lib/api';

export function MyOrdersPage() {
  const { t, tl, te, locale } = useI18n();
  const { status, user, inMiniApp, logout } = useAuth();
  const [orders, setOrders] = useState<OrderDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (status !== 'authenticated') return;
    api<OrderDto[]>('/orders/my')
      .then(setOrders)
      .catch((e) => setError(te(e instanceof ApiRequestError ? e.code : 'generic')));
  }, [status, te]);

  if (status !== 'authenticated') {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <Card className="py-10">
          <LoginBox />
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4 px-4 py-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-3xl font-extrabold">{t('order.myOrders')}</h1>
        {!inMiniApp && (
          <button onClick={logout} className="text-sm font-semibold text-hint hover:text-danger">
            {t('auth.logout')}
          </button>
        )}
      </div>
      {user && (
        <p className="text-sm text-hint">
          {t('auth.hello', { name: user.firstName ?? '' })}
          {user.staff && ` · ${t(`role.${user.staff.role}`)}`}
        </p>
      )}

      {error && <p className="text-danger">{error}</p>}
      {!orders && !error && (
        <div className="grid place-items-center py-10">
          <Spinner />
        </div>
      )}
      {orders?.length === 0 && (
        <Card className="space-y-3 py-10 text-center">
          <div className="text-5xl">🧾</div>
          <p className="text-hint">{t('order.noOrders')}</p>
          <Link to="/menu">
            <Button>{t('cart.toMenu')}</Button>
          </Link>
        </Card>
      )}

      {orders?.map((o) => (
        <Link key={o.publicId} to={`/order/${o.publicId}`} className="block">
          <Card className="space-y-2 transition hover:ring-primary">
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold">#{o.dailyNumber}</span>
              <span
                className={`rounded-lg px-2 py-1 text-xs font-bold ${
                  o.status === 'cancelled' ? 'bg-danger/10 text-danger' : o.status === 'completed' ? 'bg-success/10 text-success' : 'bg-soft text-soft-fg'
                }`}
              >
                {t(`status.${o.status}`)}
              </span>
            </div>
            <p className="line-clamp-1 text-sm text-hint">{o.items.map((i) => `${i.quantity}× ${tl(i.name)}`).join(', ')}</p>
            <div className="flex justify-between text-sm">
              <span className="text-hint">
                {new Date(o.createdAt * 1000).toLocaleString(locale === 'ru' ? 'ru-RU' : 'uz-UZ', { dateStyle: 'medium', timeStyle: 'short' })}
              </span>
              <span className="font-bold tabular-nums">{formatSom(o.total)}</span>
            </div>
          </Card>
        </Link>
      ))}
    </div>
  );
}
