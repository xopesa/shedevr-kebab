import { Link, useNavigate } from 'react-router';
import { formatSom } from '@shedevr/shared';
import { TrashIcon } from '../components/icons';
import { Button, Card, ItemImage, QtyStepper } from '../components/ui';
import { useI18n } from '../i18n';
import { useCart } from '../store/cart';
import { useMenu } from '../store/menu';

export function CartPage() {
  const { t, tl } = useI18n();
  const cart = useCart();
  const { store, categoryById } = useMenu();
  const navigate = useNavigate();

  if (cart.lines.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center gap-4 px-4 py-20 text-center">
        <span className="grid size-24 place-items-center rounded-full bg-soft text-5xl">🛒</span>
        <h1 className="text-2xl font-extrabold">{t('cart.empty')}</h1>
        <p className="text-hint">{t('cart.emptyHint')}</p>
        <Link to="/menu">
          <Button size="lg">{t('cart.toMenu')}</Button>
        </Link>
      </div>
    );
  }

  const minOrder = Math.max(store?.location.minOrderAmount ?? 0, 0);
  const left = minOrder - cart.subtotal;

  return (
    <div className="mx-auto grid max-w-5xl gap-6 px-4 py-6 lg:grid-cols-[1fr_340px]">
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl font-extrabold">{t('cart.title')}</h1>
          <button onClick={cart.clear} className="text-sm font-semibold text-hint hover:text-danger">
            {t('cart.clear')}
          </button>
        </div>

        {cart.lines.map((l) => {
          const icon = l.item ? (categoryById.get(l.item.categoryId)?.icon ?? null) : null;
          const name = l.item ? tl(l.item.name) : '—';
          return (
            <Card key={l.key} className={`flex gap-3 !p-3 ${l.available ? '' : 'ring-danger'}`}>
              <ItemImage src={l.item?.imageUrl ?? null} icon={icon} alt={name} className="size-20 shrink-0 rounded-2xl text-3xl [&>span]:text-4xl" />
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="leading-tight font-bold">{name}</h3>
                  <button onClick={() => cart.remove(l.key)} aria-label={t('cart.clear')} className="shrink-0 text-hint hover:text-danger">
                    <TrashIcon width={18} height={18} />
                  </button>
                </div>
                {l.modifierDetails.length > 0 && (
                  <p className="text-xs text-hint">
                    {l.modifierDetails.map((m) => `${tl(m.name)}${m.quantity > 1 ? ` ×${m.quantity}` : ''}`).join(', ')}
                  </p>
                )}
                {l.comment && <p className="text-xs text-hint italic">«{l.comment}»</p>}
                {!l.available && <p className="text-xs font-semibold text-danger">{t('cart.unavailable')}</p>}
                <div className="mt-auto flex items-center justify-between pt-2">
                  <QtyStepper size="sm" value={l.quantity} onChange={(v) => cart.setQuantity(l.key, v)} />
                  <span className="font-extrabold tabular-nums">{formatSom(l.lineTotal)}</span>
                </div>
              </div>
            </Card>
          );
        })}
      </section>

      <aside className="lg:sticky lg:top-24 lg:self-start">
        <Card className="space-y-3">
          <div className="flex justify-between text-sm">
            <span className="text-hint">{t('cart.subtotal')}</span>
            <span className="font-semibold tabular-nums">{formatSom(cart.subtotal)}</span>
          </div>
          <div className="flex justify-between border-t border-line pt-3 text-lg font-extrabold">
            <span>{t('cart.total')}</span>
            <span className="tabular-nums">{formatSom(cart.subtotal)}</span>
          </div>
          {left > 0 && <p className="rounded-xl bg-soft p-3 text-sm text-soft-fg">{t('cart.minOrderLeft', { sum: formatSom(left) })}</p>}
          <Button
            size="lg"
            className="w-full"
            disabled={cart.hasUnavailable || left > 0 || (store !== null && !store.acceptingOrders)}
            onClick={() => navigate('/checkout')}
          >
            {t('cart.checkout')}
          </Button>
        </Card>
      </aside>
    </div>
  );
}
