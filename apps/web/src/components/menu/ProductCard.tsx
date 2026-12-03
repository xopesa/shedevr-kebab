import { formatSom, type MenuItemDto } from '@shedevr/shared';
import { useI18n, type MessageKey } from '../../i18n';
import { haptic } from '../../lib/telegram';
import { useCart } from '../../store/cart';
import { PlusIcon } from '../icons';
import { ItemImage, QtyStepper } from '../ui';

const TAGS: Record<string, { key: MessageKey; cls: string }> = {
  hit: { key: 'menu.tagHit', cls: 'bg-white text-orange-600 shadow-sm' },
  new: { key: 'menu.tagNew', cls: 'bg-emerald-500 text-white' },
  spicy: { key: 'menu.tagSpicy', cls: 'bg-red-500 text-white' },
};

export function TagBadges({ tags }: { tags: string[] }) {
  const { t } = useI18n();
  const known = tags.filter((x) => TAGS[x]);
  if (!known.length) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {known.map((x) => (
        <span key={x} className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${TAGS[x]!.cls}`}>
          {x === 'spicy' ? '🌶 ' : x === 'hit' ? '🔥 ' : ''}
          {t(TAGS[x]!.key)}
        </span>
      ))}
    </div>
  );
}

export function ProductCard({
  item,
  icon,
  onOpen,
}: {
  item: MenuItemDto;
  icon: string | null;
  onOpen: (item: MenuItemDto) => void;
}) {
  const { t, tl } = useI18n();
  const cart = useCart();
  const simple = item.modifierGroups.length === 0;
  // «dan» (от) — только если цена зависит от обязательного выбора (размер пиццы, вид лаваша)
  const priceFrom = item.modifierGroups.some((g) => g.minSelect > 0 && g.modifiers.some((m) => m.priceDelta > 0));
  const simpleLine = simple ? cart.lines.find((l) => l.menuItemId === item.id && !l.comment) : undefined;
  const name = tl(item.name);

  function quickAdd() {
    if (!simple) return onOpen(item);
    cart.add({ menuItemId: item.id, quantity: 1, modifiers: [] });
    haptic('success');
  }

  return (
    <article
      className={`group flex min-w-0 flex-col overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-md ${
        item.isAvailable ? '' : 'opacity-60'
      }`}
    >
      <button type="button" onClick={() => onOpen(item)} className="relative block text-left" aria-label={name}>
        <ItemImage src={item.imageUrl} icon={icon} alt={name} className="aspect-[4/3] w-full" />
        <div className="absolute top-2 left-2">
          <TagBadges tags={item.tags} />
        </div>
        {!item.isAvailable && (
          <span className="absolute inset-x-0 bottom-0 bg-fg/80 py-1.5 text-center text-xs font-bold text-card">
            {t('menu.soldOut')}
          </span>
        )}
      </button>

      <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
        <button type="button" onClick={() => onOpen(item)} className="text-left">
          <h3 className="leading-tight font-bold sm:text-lg">{name}</h3>
        </button>
        {item.description && <p className="line-clamp-2 text-xs text-hint sm:text-sm">{tl(item.description)}</p>}
        {item.weightGrams && (
          <span className="text-xs text-hint">
            {item.weightGrams} {t('common.gram')}
          </span>
        )}

        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2">
          <div className="min-w-0 leading-tight">
            {item.oldPrice && (
              <div className="text-xs text-hint line-through">{formatSom(item.oldPrice)}</div>
            )}
            {priceFrom && <div className="text-[11px] font-semibold text-hint">{t('menu.from')}</div>}
            <div className={`text-[15px] font-extrabold whitespace-nowrap sm:text-lg ${item.price === 0 && !priceFrom ? 'text-success' : ''}`}>
              {item.price === 0 && !priceFrom ? t('cart.free') : formatSom(item.price)}
            </div>
          </div>

          {item.isAvailable &&
            (simpleLine ? (
              <QtyStepper size="sm" value={simpleLine.quantity} onChange={(v) => cart.setQuantity(simpleLine.key, v)} />
            ) : (
              <button
                type="button"
                onClick={quickAdd}
                aria-label={t('menu.add')}
                className="grid size-9 shrink-0 place-items-center rounded-2xl bg-primary sm:size-10 text-primary-fg shadow-sm shadow-primary/40 transition hover:bg-primary-strong active:scale-95"
              >
                <PlusIcon />
              </button>
            ))}
        </div>
      </div>
    </article>
  );
}
