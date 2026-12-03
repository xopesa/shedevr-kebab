import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate } from 'react-router';
import {
  formatSom,
  formatUzPhone,
  type CreateOrderInput,
  type DeliveryZoneDto,
  type OrderDto,
  type OrderType,
  type PaymentMethod,
} from '@shedevr/shared';
import { useAuth } from '../auth/AuthProvider';
import { LoginBox } from '../auth/LoginBox';
import { PhoneCapture } from '../auth/PhoneCapture';
import { ArrowLeftIcon, BagIcon, TruckIcon } from '../components/icons';
import { Button, Card } from '../components/ui';
import { CardDetails } from '../components/CardDetails';
import { DATE_LOCALE, useI18n } from '../i18n';
import { api, ApiRequestError } from '../lib/api';
import { haptic } from '../lib/telegram';
import { useCart } from '../store/cart';
import { useMenu } from '../store/menu';

const ADDRESS_KEY = 'shedevr.lastAddress';
type Address = NonNullable<CreateOrderInput['address']>;

function readAddress(): Address {
  try {
    return { addressLine: '', ...(JSON.parse(localStorage.getItem(ADDRESS_KEY) ?? '{}') as Partial<Address>) };
  } catch {
    return { addressLine: '' };
  }
}

const inputCls =
  'w-full rounded-2xl bg-bg px-4 py-3 outline-none ring-1 ring-transparent transition focus:ring-2 focus:ring-primary placeholder:text-hint/70';

export function CheckoutPage() {
  const { t, te } = useI18n();
  const { status, user, inMiniApp } = useAuth();
  const { store } = useMenu();
  const cart = useCart();
  const navigate = useNavigate();

  const [type, setType] = useState<OrderType>('delivery');
  const [payment, setPayment] = useState<PaymentMethod>('cash');
  const [zoneId, setZoneId] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState<Address>(readAddress);
  const [comment, setComment] = useState('');
  const [changeFrom, setChangeFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKey = useRef(crypto.randomUUID());

  useEffect(() => {
    if (user && !name) setName([user.firstName, user.lastName].filter(Boolean).join(' '));
  }, [user, name]);

  useEffect(() => {
    if (!store) return;
    if (!store.location.deliveryEnabled && store.location.pickupEnabled) setType('pickup');
    if (!store.paymentMethods.includes(payment) && store.paymentMethods[0]) setPayment(store.paymentMethods[0]);
  }, [store, payment]);

  const zones = store?.deliveryZones ?? [];
  const zone = zones.find((z) => z.id === zoneId) ?? zones[0];
  const negotiable = type === 'delivery' && Boolean(zone?.feeNegotiable);
  const deliveryFee = useMemo(() => {
    if (type !== 'delivery' || !zone || zone.feeNegotiable) return 0;
    return zone.freeDeliveryFrom !== null && cart.subtotal >= zone.freeDeliveryFrom ? 0 : zone.deliveryFee;
  }, [type, zone, cart.subtotal]);
  const zoneHint = (z: DeliveryZoneDto) =>
    z.feeNegotiable ? (z.note ?? t('cart.negotiable')) : z.deliveryFee ? formatSom(z.deliveryFee) : t('cart.free');
  const total = cart.subtotal + deliveryFee;

  if (cart.lines.length === 0 && !busy) return <Navigate to="/cart" replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!user?.phone) return setError(t('checkout.needPhone'));
    if (!name.trim()) return setError(t('checkout.needName'));
    if (type === 'delivery' && address.addressLine.trim().length < 3) return setError(t('checkout.needAddress'));

    const body: CreateOrderInput = {
      type,
      paymentMethod: payment,
      customerName: name.trim(),
      phone: user.phone,
      address: type === 'delivery' ? address : undefined,
      deliveryZoneId: type === 'delivery' ? zone?.id : undefined,
      comment: comment.trim() || undefined,
      changeFrom: payment === 'cash' && changeFrom ? Number(changeFrom.replace(/\D/g, '')) || undefined : undefined,
      items: cart.toOrderItems(),
    };

    setBusy(true);
    try {
      const order = await api<OrderDto>('/orders', {
        body,
        headers: { 'Idempotency-Key': idempotencyKey.current, 'X-Client': inMiniApp ? 'miniapp' : 'web' },
      });
      try {
        if (type === 'delivery') localStorage.setItem(ADDRESS_KEY, JSON.stringify(address));
      } catch {
        /* ignore */
      }
      haptic('success');
      cart.clear();
      navigate(`/order/${order.publicId}`, { replace: true, state: { justPlaced: true } });
    } catch (err) {
      haptic('error');
      setError(te(err instanceof ApiRequestError ? err.code : 'generic'));
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <Link to="/cart" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold text-hint">
        <ArrowLeftIcon width={16} height={16} /> {t('nav.cart')}
      </Link>
      <h1 className="mb-5 text-3xl font-extrabold">{t('checkout.title')}</h1>

      {status !== 'authenticated' ? (
        <Card className="py-10">
          <LoginBox hint={t('checkout.loginToOrder')} />
        </Card>
      ) : (
        <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="space-y-5">
            {/* Способ получения */}
            <Card className="space-y-3">
              <h2 className="text-lg font-bold">{t('checkout.howToGet')}</h2>
              <div className="grid grid-cols-2 gap-2">
                {store?.location.deliveryEnabled && (
                  <Choice active={type === 'delivery'} onClick={() => setType('delivery')} icon={<TruckIcon />}>
                    {t('checkout.delivery')}
                  </Choice>
                )}
                {store?.location.pickupEnabled && (
                  <Choice active={type === 'pickup'} onClick={() => setType('pickup')} icon={<BagIcon />}>
                    {t('checkout.pickup')}
                  </Choice>
                )}
              </div>

              {type === 'delivery' ? (
                <div className="space-y-2 pt-1">
                  {zones.length > 1 && (
                    <div className="space-y-2 pb-1" role="radiogroup" aria-label={t('checkout.zone')}>
                      {zones.map((z) => (
                        <PayOption
                          key={z.id}
                          active={zone?.id === z.id}
                          onClick={() => setZoneId(z.id)}
                          emoji={z.feeNegotiable ? '🚗' : '🏠'}
                          title={z.name}
                          hint={zoneHint(z)}
                        />
                      ))}
                    </div>
                  )}
                  {negotiable && (
                    <p className="rounded-2xl bg-soft p-3 text-sm font-semibold text-soft-fg">{t('checkout.negotiableNotice')}</p>
                  )}
                  <input
                    className={inputCls}
                    placeholder={`${t('checkout.addressLine')} *`}
                    value={address.addressLine}
                    onChange={(e) => setAddress({ ...address, addressLine: e.target.value })}
                    maxLength={200}
                    autoComplete="street-address"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    {(['entrance', 'floor', 'apartment'] as const).map((k) => (
                      <input
                        key={k}
                        className={inputCls}
                        placeholder={t(`checkout.${k}`)}
                        value={address[k] ?? ''}
                        onChange={(e) => setAddress({ ...address, [k]: e.target.value })}
                        maxLength={20}
                      />
                    ))}
                  </div>
                  <input
                    className={inputCls}
                    placeholder={t('checkout.landmark')}
                    value={address.landmark ?? ''}
                    onChange={(e) => setAddress({ ...address, landmark: e.target.value })}
                    maxLength={200}
                  />
                </div>
              ) : (
                store && <p className="rounded-2xl bg-soft p-3 text-sm text-soft-fg">{t('checkout.pickupFrom', { address: store.location.address })}</p>
              )}
            </Card>

            {/* Контакты */}
            <Card className="space-y-3">
              <h2 className="text-lg font-bold">{t('checkout.contact')}</h2>
              <input
                className={inputCls}
                placeholder={`${t('checkout.name')} *`}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={64}
                autoComplete="name"
              />
              <PhoneCapture />
            </Card>

            {/* Оплата */}
            <Card className="space-y-3">
              <h2 className="text-lg font-bold">{t('checkout.payment')}</h2>
              <div className="space-y-2">
                {store?.paymentMethods.includes('cash') && (
                  <PayOption active={payment === 'cash'} onClick={() => setPayment('cash')} emoji="💵" title={t('checkout.cash')} hint={t('checkout.cashHint')} />
                )}
                {store?.paymentMethods.includes('card_transfer') && (
                  <PayOption active={payment === 'card_transfer'} onClick={() => setPayment('card_transfer')} emoji="💳" title={t('checkout.card')} hint={t('checkout.cardHint')} />
                )}
              </div>
              {payment === 'card_transfer' && store?.card && <CardDetails card={store.card} amount={total} />}
              {payment === 'cash' && (
                <input
                  className={inputCls}
                  inputMode="numeric"
                  placeholder={t('checkout.changeFrom')}
                  value={changeFrom}
                  onChange={(e) => {
                    const d = e.target.value.replace(/\D/g, '').slice(0, 8);
                    setChangeFrom(d ? Number(d).toLocaleString(DATE_LOCALE) : '');
                  }}
                />
              )}
              <textarea
                className={`${inputCls} min-h-20 resize-y`}
                placeholder={t('checkout.comment')}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                maxLength={500}
              />
            </Card>
          </div>

          {/* Итог */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <Card className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-hint">
                  {t('cart.subtotal')} · {t('cart.items', { n: cart.count })}
                </span>
                <span className="font-semibold tabular-nums">{formatSom(cart.subtotal)}</span>
              </div>
              {type === 'delivery' && (
                <div className="flex justify-between text-sm">
                  <span className="text-hint">{t('cart.delivery')}</span>
                  <span className="font-semibold tabular-nums">
                    {negotiable ? (
                      <span className="font-bold text-soft-fg">{t('cart.negotiable')}</span>
                    ) : deliveryFee ? (
                      formatSom(deliveryFee)
                    ) : (
                      <span className="font-bold text-success">{t('cart.free')}</span>
                    )}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-3 text-xl font-extrabold">
                <span>{t('cart.total')}</span>
                <span className="tabular-nums">{formatSom(total)}</span>
              </div>
              {negotiable && <p className="-mt-1 text-xs text-hint">{t('checkout.totalNoDelivery')}</p>}

              {user?.phone && (
                <p className="text-xs text-hint">{t('checkout.callNotice', { phone: formatUzPhone(user.phone) })}</p>
              )}
              {error && <p className="rounded-xl bg-danger/10 p-3 text-sm font-semibold text-danger">{error}</p>}

              <Button type="submit" size="lg" className="w-full" disabled={busy || !store?.acceptingOrders || cart.hasUnavailable}>
                {t('checkout.submit', { sum: formatSom(total) })}
              </Button>
            </Card>
          </aside>
        </form>
      )}
    </div>
  );
}

function Choice({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex items-center justify-center gap-2 rounded-2xl px-3 py-3 text-sm font-bold whitespace-nowrap ring-1 transition sm:text-base ${
        active ? 'bg-primary text-primary-fg ring-primary shadow-sm shadow-primary/40' : 'bg-bg ring-line'
      }`}
    >
      {icon}
      {children}
    </button>
  );
}

function PayOption({
  active,
  onClick,
  emoji,
  title,
  hint,
}: {
  active: boolean;
  onClick: () => void;
  emoji: string;
  title: string;
  hint: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-2xl p-3 text-left ring-1 transition ${active ? 'bg-soft ring-primary' : 'ring-line'}`}
    >
      <span className="text-2xl">{emoji}</span>
      <span className="flex-1">
        <span className="block font-bold">{title}</span>
        <span className="block text-xs text-hint">{hint}</span>
      </span>
      <span className={`size-5 rounded-full border-2 ${active ? 'border-primary bg-primary ring-3 ring-inset ring-card' : 'border-hint/50'}`} />
    </button>
  );
}
