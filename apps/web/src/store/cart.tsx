import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { calcLineTotal, type MenuItemDto, type ModifierDto, type OrderItemInput } from '@shedevr/shared';
import { useMenu } from './menu';

export interface CartEntry {
  /** Одинаковые блюдо + модификаторы + комментарий схлопываются в одну строку. */
  key: string;
  menuItemId: number;
  quantity: number;
  modifiers: { modifierId: number; quantity: number }[];
  comment?: string;
}

export interface CartLine extends CartEntry {
  item: MenuItemDto | null;
  modifierDetails: (ModifierDto & { quantity: number })[];
  unitTotal: number;
  lineTotal: number;
  available: boolean;
}

interface CartValue {
  lines: CartLine[];
  count: number;
  subtotal: number;
  hasUnavailable: boolean;
  add: (entry: Omit<CartEntry, 'key'>) => void;
  setQuantity: (key: string, quantity: number) => void;
  remove: (key: string) => void;
  clear: () => void;
  /** Сколько штук этого блюда в корзине (во всех вариантах). */
  quantityOf: (menuItemId: number) => number;
  toOrderItems: () => OrderItemInput[];
}

const STORAGE_KEY = 'shedevr.cart.v1';
const CartContext = createContext<CartValue | null>(null);

function entryKey(e: Omit<CartEntry, 'key' | 'quantity'>): string {
  const mods = [...e.modifiers]
    .sort((a, b) => a.modifierId - b.modifierId)
    .map((m) => `${m.modifierId}x${m.quantity}`)
    .join(',');
  return `${e.menuItemId}|${mods}|${(e.comment ?? '').trim()}`;
}

function readStored(): CartEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as CartEntry[]) : [];
    return Array.isArray(parsed) ? parsed.filter((e) => e && e.menuItemId && e.quantity > 0) : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: ReactNode }) {
  const { itemById, status } = useMenu();
  const [entries, setEntries] = useState<CartEntry[]>(readStored);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    } catch {
      /* приватный режим */
    }
  }, [entries]);

  const add = useCallback((e: Omit<CartEntry, 'key'>) => {
    const key = entryKey(e);
    setEntries((prev) => {
      const existing = prev.find((x) => x.key === key);
      if (existing) {
        return prev.map((x) => (x.key === key ? { ...x, quantity: Math.min(50, x.quantity + e.quantity) } : x));
      }
      return [...prev, { ...e, key }];
    });
  }, []);

  const setQuantity = useCallback((key: string, quantity: number) => {
    setEntries((prev) =>
      quantity <= 0 ? prev.filter((x) => x.key !== key) : prev.map((x) => (x.key === key ? { ...x, quantity: Math.min(50, quantity) } : x)),
    );
  }, []);

  const value = useMemo<CartValue>(() => {
    const lines: CartLine[] = entries.map((e) => {
      const item = itemById.get(e.menuItemId) ?? null;
      const allMods = new Map(item?.modifierGroups.flatMap((g) => g.modifiers.map((m) => [m.id, m] as const)) ?? []);
      const modifierDetails = e.modifiers.flatMap((m) => {
        const d = allMods.get(m.modifierId);
        return d ? [{ ...d, quantity: m.quantity }] : [];
      });
      const { lineTotal } = calcLineTotal(item?.price ?? 0, modifierDetails, e.quantity);
      const available =
        status !== 'ready' ||
        (!!item && item.isAvailable && modifierDetails.length === e.modifiers.length && modifierDetails.every((m) => m.isAvailable));
      return { ...e, item, modifierDetails, unitTotal: e.quantity ? lineTotal / e.quantity : 0, lineTotal, available };
    });

    return {
      lines,
      count: lines.reduce((s, l) => s + l.quantity, 0),
      subtotal: lines.filter((l) => l.available).reduce((s, l) => s + l.lineTotal, 0),
      hasUnavailable: lines.some((l) => !l.available),
      add,
      setQuantity,
      remove: (key) => setQuantity(key, 0),
      clear: () => setEntries([]),
      quantityOf: (id) => lines.filter((l) => l.menuItemId === id).reduce((s, l) => s + l.quantity, 0),
      toOrderItems: () =>
        lines
          .filter((l) => l.available)
          .map((l) => ({
            menuItemId: l.menuItemId,
            quantity: l.quantity,
            comment: l.comment || undefined,
            modifiers: l.modifiers,
          })),
    };
  }, [entries, itemById, status, add, setQuantity]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart outside CartProvider');
  return ctx;
}
