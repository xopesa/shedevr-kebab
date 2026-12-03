import { useEffect, useMemo, useState } from 'react';
import { calcLineTotal, formatSom, type MenuItemDto, type ModifierGroupDto } from '@shedevr/shared';
import { useI18n } from '../../i18n';
import { haptic } from '../../lib/telegram';
import { useCart } from '../../store/cart';
import { CheckIcon, CloseIcon } from '../icons';
import { Button, ItemImage, QtyStepper } from '../ui';
import { TagBadges } from './ProductCard';

type Selection = Record<number, Record<number, number>>; // groupId → modifierId → qty

function initialSelection(item: MenuItemDto): Selection {
  const sel: Selection = {};
  for (const g of item.modifierGroups) {
    sel[g.id] = {};
    const defaults = g.modifiers.filter((m) => m.isDefault && m.isAvailable);
    // Для обязательной single-группы без дефолта — выбираем первый доступный
    const pick = defaults.length ? defaults : g.selection === 'single' && g.minSelect > 0 ? g.modifiers.filter((m) => m.isAvailable).slice(0, 1) : [];
    for (const m of pick.slice(0, g.maxSelect ?? pick.length)) sel[g.id]![m.id] = 1;
  }
  return sel;
}

function groupValid(g: ModifierGroupDto, picked: Record<number, number> | undefined): boolean {
  const n = Object.keys(picked ?? {}).length;
  return n >= g.minSelect && (g.maxSelect === null || n <= g.maxSelect);
}

export function ProductSheet({
  item,
  icon,
  onClose,
}: {
  item: MenuItemDto;
  icon: string | null;
  onClose: () => void;
}) {
  const { t, tl } = useI18n();
  const cart = useCart();
  const [sel, setSel] = useState<Selection>(() => initialSelection(item));
  const [qty, setQty] = useState(1);
  const [comment, setComment] = useState('');

  // Esc закрывает, фон не скроллится
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const chosen = useMemo(
    () =>
      item.modifierGroups.flatMap((g) =>
        g.modifiers.filter((m) => sel[g.id]?.[m.id]).map((m) => ({ ...m, quantity: sel[g.id]![m.id]! })),
      ),
    [item, sel],
  );
  const { lineTotal } = calcLineTotal(item.price, chosen, qty);
  const valid = item.modifierGroups.every((g) => groupValid(g, sel[g.id]));

  function toggle(g: ModifierGroupDto, modifierId: number) {
    setSel((prev) => {
      const cur = { ...(prev[g.id] ?? {}) };
      if (g.selection === 'single') return { ...prev, [g.id]: cur[modifierId] && g.minSelect === 0 ? {} : { [modifierId]: 1 } };
      if (cur[modifierId]) delete cur[modifierId];
      else if (g.maxSelect === null || Object.keys(cur).length < g.maxSelect) cur[modifierId] = 1;
      return { ...prev, [g.id]: cur };
    });
  }

  function setModQty(groupId: number, modifierId: number, q: number) {
    setSel((prev) => {
      const cur = { ...(prev[groupId] ?? {}) };
      if (q <= 0) delete cur[modifierId];
      else cur[modifierId] = q;
      return { ...prev, [groupId]: cur };
    });
  }

  function addToCart() {
    cart.add({
      menuItemId: item.id,
      quantity: qty,
      comment: comment.trim() || undefined,
      modifiers: chosen.map((m) => ({ modifierId: m.id, quantity: m.quantity })),
    });
    haptic('success');
    onClose();
  }

  const name = tl(item.name);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center md:items-center md:p-6" role="dialog" aria-modal="true" aria-label={name}>
      <button type="button" aria-label={t('common.close')} onClick={onClose} className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />

      <div className="animate-sheet relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-card shadow-2xl md:max-w-2xl md:flex-row md:rounded-3xl">
        <button
          type="button"
          onClick={onClose}
          aria-label={t('common.close')}
          className="absolute top-3 right-3 z-10 grid size-10 place-items-center rounded-full bg-card/90 shadow-md"
        >
          <CloseIcon />
        </button>

        <ItemImage src={item.imageUrl} icon={icon} alt={name} className="aspect-[4/3] w-full shrink-0 md:aspect-auto md:w-[45%]" />

        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            <div className="space-y-2">
              <TagBadges tags={item.tags} />
              <h2 className="text-2xl leading-tight font-extrabold">{name}</h2>
              {item.description && <p className="text-sm text-hint">{tl(item.description)}</p>}
              {item.weightGrams && (
                <p className="text-xs text-hint">
                  {item.weightGrams} {t('common.gram')}
                </p>
              )}
            </div>

            {item.modifierGroups.map((g) => {
              const picked = sel[g.id] ?? {};
              const full = g.maxSelect !== null && Object.keys(picked).length >= g.maxSelect;
              return (
                <fieldset key={g.id} className="space-y-2">
                  <legend className="flex w-full items-baseline justify-between gap-2">
                    <span className="font-bold">{tl(g.name)}</span>
                    <span className={`text-xs ${g.minSelect > 0 && !groupValid(g, picked) ? 'font-bold text-primary' : 'text-hint'}`}>
                      {g.minSelect > 0 ? t('menu.required') : g.selection === 'single' ? t('menu.chooseOne') : g.maxSelect ? t('menu.chooseUpTo', { n: g.maxSelect }) : ''}
                    </span>
                  </legend>

                  <div className="space-y-1.5">
                    {g.modifiers.map((m) => {
                      const q = picked[m.id] ?? 0;
                      const on = q > 0;
                      const disabled = !m.isAvailable || (!on && full && g.selection === 'multiple');
                      return (
                        <div
                          key={m.id}
                          className={`flex items-center gap-3 rounded-2xl px-3 py-2.5 ring-1 transition ${
                            on ? 'bg-soft ring-primary' : 'ring-line'
                          } ${disabled ? 'opacity-45' : ''}`}
                        >
                          <button
                            type="button"
                            role={g.selection === 'single' ? 'radio' : 'checkbox'}
                            aria-checked={on}
                            disabled={disabled}
                            onClick={() => toggle(g, m.id)}
                            className="flex flex-1 items-center gap-3 text-left"
                          >
                            <span
                              className={`grid size-5 shrink-0 place-items-center border-2 ${
                                g.selection === 'single' ? 'rounded-full' : 'rounded-md'
                              } ${on ? 'border-primary bg-primary text-primary-fg' : 'border-hint/50'}`}
                            >
                              {on && <CheckIcon width={12} height={12} strokeWidth={3} />}
                            </span>
                            <span className="flex-1 text-sm font-semibold">
                              {tl(m.name)}
                              {!m.isAvailable && <span className="ml-1 text-xs text-hint">· {t('menu.soldOut')}</span>}
                            </span>
                            {m.priceDelta > 0 && <span className="text-sm text-hint">+{formatSom(m.priceDelta)}</span>}
                          </button>
                          {on && m.maxQuantity > 1 && (
                            <QtyStepper size="sm" value={q} min={0} max={m.maxQuantity} onChange={(v) => setModQty(g.id, m.id, v)} />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </fieldset>
              );
            })}

            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              maxLength={200}
              placeholder={t('menu.commentPlaceholder')}
              className="w-full rounded-2xl bg-bg px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <div className="flex items-center gap-3 border-t border-line p-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
            <QtyStepper value={qty} min={1} onChange={setQty} />
            <Button size="lg" className="flex-1 whitespace-nowrap" disabled={!valid || !item.isAvailable} onClick={addToCart}>
              {item.isAvailable ? (
                <>
                  {t('menu.add')} · <span className="tabular-nums">{formatSom(lineTotal)}</span>
                </>
              ) : (
                t('menu.soldOut')
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
