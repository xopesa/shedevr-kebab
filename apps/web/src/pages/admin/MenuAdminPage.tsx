import { useCallback, useEffect, useState } from 'react';
import {
  MENU_TAGS,
  formatSom,
  type AdminCategory,
  type AdminMenuItem,
  type AdminMenuResponse,
  type AdminModifierGroup,
  type CategoryInput,
  type MenuItemInput,
  type ModifierGroupInput,
} from '@shedevr/shared';
import { PlusIcon, TrashIcon } from '../../components/icons';
import { Button, Spinner } from '../../components/ui';
import { useI18n, type MessageKey } from '../../i18n';
import { api, ApiRequestError } from '../../lib/api';
import { confirmDialog, haptic } from '../../lib/telegram';
import { Field, MoneyInput, Modal, PhotoField, Switch, Toggle, inputCls } from './form';

type Editor =
  | { kind: 'item'; item: AdminMenuItem | null; categoryId: number | null }
  | { kind: 'category'; category: AdminCategory | null }
  | { kind: 'group'; group: AdminModifierGroup | null };

function useErrorText() {
  const { t } = useI18n();
  return (e: unknown) => {
    const key = `errors.${e instanceof ApiRequestError ? e.code : 'generic'}` as MessageKey;
    const text = t(key);
    return text === key ? t('errors.generic') : text;
  };
}

export function MenuAdminPage() {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [data, setData] = useState<AdminMenuResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'items' | 'groups'>('items');
  const [editor, setEditor] = useState<Editor | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api<AdminMenuResponse>('/admin/menu'));
    } catch (e) {
      setError(errorText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Быстрый стоп-лист прямо из списка. */
  async function toggleAvailable(item: AdminMenuItem) {
    setData((d) => d && patchItemLocal(d, item.id, { isAvailable: !item.isAvailable }));
    try {
      setData(await api<AdminMenuResponse>(`/admin/menu/items/${item.id}`, { method: 'PATCH', body: { isAvailable: !item.isAvailable } }));
      haptic('success');
    } catch (e) {
      setError(errorText(e));
      void load();
    }
  }

  if (!data) {
    return (
      <div className="grid place-items-center py-20">
        {error ? (
          <div className="space-y-3 text-center">
            <p className="text-danger">{error}</p>
            <Button onClick={() => void load()}>{t('common.retry')}</Button>
          </div>
        ) : (
          <Spinner />
        )}
      </div>
    );
  }

  const close = () => setEditor(null);
  const saved = (d: AdminMenuResponse) => {
    setData(d);
    setEditor(null);
    haptic('success');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex rounded-2xl bg-card p-1 ring-1 ring-line">
          {(['items', 'groups'] as const).map((x) => (
            <button
              key={x}
              onClick={() => setTab(x)}
              className={`rounded-xl px-4 py-2 text-sm font-bold ${tab === x ? 'bg-primary text-primary-fg' : 'text-hint'}`}
            >
              {t(`menuAdmin.${x}`)}
            </button>
          ))}
        </div>
        {tab === 'items' ? (
          <div className="flex gap-2">
            <Button variant="soft" onClick={() => setEditor({ kind: 'category', category: null })}>
              {t('menuAdmin.addCategory')}
            </Button>
            <Button onClick={() => setEditor({ kind: 'item', item: null, categoryId: data.categories[0]?.id ?? null })} disabled={!data.categories.length}>
              {t('menuAdmin.addItem')}
            </Button>
          </div>
        ) : (
          <Button onClick={() => setEditor({ kind: 'group', group: null })}>{t('menuAdmin.addGroup')}</Button>
        )}
      </div>

      {error && <p className="rounded-xl bg-danger/10 p-3 text-sm font-semibold text-danger">{error}</p>}

      {tab === 'items' ? (
        <div className="space-y-6">
          {data.categories.map((c) => (
            <section key={c.id} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <button
                  onClick={() => setEditor({ kind: 'category', category: c })}
                  className="flex min-w-0 items-center gap-2 text-left text-xl font-extrabold hover:text-primary"
                >
                  <span>{c.icon}</span>
                  <span className="truncate">{c.name}</span>
                  {!c.isActive && <Badge>{t('menuAdmin.hidden')}</Badge>}
                  <span className="text-sm font-semibold text-hint">✎</span>
                </button>
                <button
                  onClick={() => setEditor({ kind: 'item', item: null, categoryId: c.id })}
                  aria-label={t('menuAdmin.addItem')}
                  className="grid size-9 shrink-0 place-items-center rounded-xl bg-soft text-soft-fg"
                >
                  <PlusIcon width={18} height={18} />
                </button>
              </div>
              <div className="overflow-hidden rounded-3xl bg-card ring-1 ring-line">
                {c.items.length === 0 && <p className="p-4 text-sm text-hint">{t('menuAdmin.emptyCategory')}</p>}
                {c.items.map((it) => (
                  <ItemRow
                    key={it.id}
                    item={it}
                    icon={c.icon}
                    fallbackUrl={c.imageUrl}
                    groups={data.groups}
                    onEdit={() => setEditor({ kind: 'item', item: it, categoryId: c.id })}
                    onToggle={() => void toggleAvailable(it)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {data.groups.map((g) => (
            <button
              key={g.id}
              onClick={() => setEditor({ kind: 'group', group: g })}
              className="space-y-2 rounded-3xl bg-card p-4 text-left ring-1 ring-line transition hover:ring-primary"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-extrabold">{g.name}</div>
                  {g.internalName && <div className="text-xs text-hint">{g.internalName}</div>}
                </div>
                <Badge>{t('menuAdmin.usedBy', { n: g.usedBy })}</Badge>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {g.modifiers.map((m) => (
                  <span key={m.id} className={`rounded-lg bg-bg px-2 py-1 text-xs ring-1 ring-line ${m.isAvailable ? '' : 'line-through opacity-60'}`}>
                    {m.name}
                    {m.priceDelta !== 0 && <b> {m.priceDelta > 0 ? '+' : ''}{formatSom(m.priceDelta)}</b>}
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
      )}

      {editor?.kind === 'item' && (
        <ItemEditor data={data} item={editor.item} categoryId={editor.categoryId} onClose={close} onSaved={saved} />
      )}
      {editor?.kind === 'category' && <CategoryEditor category={editor.category} onClose={close} onSaved={saved} />}
      {editor?.kind === 'group' && <GroupEditor group={editor.group} onClose={close} onSaved={saved} />}
    </div>
  );
}

function patchItemLocal(d: AdminMenuResponse, id: number, patch: Partial<AdminMenuItem>): AdminMenuResponse {
  return { ...d, categories: d.categories.map((c) => ({ ...c, items: c.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })) };
}

function Badge({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'danger' }) {
  return (
    <span
      className={`shrink-0 rounded-lg px-2 py-0.5 text-xs font-bold whitespace-nowrap ${
        tone === 'danger' ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' : 'bg-line text-hint'
      }`}
    >
      {children}
    </span>
  );
}

function ItemRow({
  item,
  icon,
  fallbackUrl,
  groups,
  onEdit,
  onToggle,
}: {
  item: AdminMenuItem;
  icon: string | null;
  fallbackUrl: string | null;
  groups: AdminModifierGroup[];
  onEdit: () => void;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  const img = item.imageUrl ?? fallbackUrl;
  const sizeGroup = groups.find((g) => g.required && item.groupIds.includes(g.id));
  return (
    <div className="flex items-center gap-3 border-b border-line p-3 last:border-0">
      <button onClick={onEdit} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <div className={`grid size-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-soft ${item.isAvailable ? '' : 'grayscale'}`}>
          {img ? <img src={img} alt="" loading="lazy" className={`size-full object-cover ${item.imageUrl ? '' : 'opacity-50'}`} /> : <span className="text-2xl">{icon}</span>}
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-bold">{item.name}</span>
            {!item.isActive && <Badge>{t('menuAdmin.hidden')}</Badge>}
            {!item.isAvailable && <Badge tone="danger">{t('menuAdmin.soldOut')}</Badge>}
          </div>
          <div className="text-sm text-hint tabular-nums">
            {item.price === 0 ? t('cart.free') : formatSom(item.price)}
            {sizeGroup && <span> · {sizeGroup.modifiers.map((m) => m.name).join(' / ')}</span>}
          </div>
        </div>
      </button>
      <button
        onClick={onToggle}
        role="switch"
        aria-checked={item.isAvailable}
        aria-label={t('menuAdmin.stopList')}
        className="flex shrink-0 flex-col items-center gap-0.5"
      >
        <Switch on={item.isAvailable} />
        <span className={`text-[11px] font-bold ${item.isAvailable ? 'text-emerald-600' : 'text-danger'}`}>
          {item.isAvailable ? t('menuAdmin.inStock') : t('menuAdmin.soldOut')}
        </span>
      </button>
    </div>
  );
}

// ─── Редакторы ───────────────────────────────────────────────────────────────

function EditorFooter({
  busy,
  error,
  onCancel,
  onDelete,
}: {
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-2">
      {error && <p className="rounded-xl bg-danger/10 p-2.5 text-sm font-semibold text-danger">{error}</p>}
      <div className="flex items-center gap-2">
        {onDelete && (
          <button
            type="button"
            onClick={onDelete}
            disabled={busy}
            aria-label={t('menuAdmin.delete')}
            className="grid size-11 shrink-0 place-items-center rounded-2xl text-danger ring-1 ring-line hover:bg-danger/10"
          >
            <TrashIcon width={20} height={20} />
          </button>
        )}
        <Button type="button" variant="ghost" onClick={onCancel} className="flex-1 whitespace-nowrap ring-1 ring-line">
          {t('orders.back')}
        </Button>
        <Button type="submit" form="editor-form" disabled={busy} className="flex-[2]">
          {busy ? '…' : t('menuAdmin.save')}
        </Button>
      </div>
    </div>
  );
}

function useSaver(onSaved: (d: AdminMenuResponse) => void) {
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (fn: () => Promise<AdminMenuResponse>) => {
    setBusy(true);
    setError(null);
    try {
      onSaved(await fn());
    } catch (e) {
      setError(errorText(e));
      haptic('error');
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

function ItemEditor({
  data,
  item,
  categoryId,
  onClose,
  onSaved,
}: {
  data: AdminMenuResponse;
  item: AdminMenuItem | null;
  categoryId: number | null;
  onClose: () => void;
  onSaved: (d: AdminMenuResponse) => void;
}) {
  const { t } = useI18n();
  const { busy, error, setError, run } = useSaver(onSaved);
  const [f, setF] = useState(() => ({
    name: item?.name ?? '',
    description: item?.description ?? '',
    categoryId: item?.categoryId ?? categoryId ?? data.categories[0]!.id,
    price: item?.price ?? 0,
    oldPrice: item?.oldPrice ?? null,
    weightGrams: item?.weightGrams ?? null,
    imageKey: item?.imageKey ?? null,
    imageUrl: item?.imageUrl ?? null,
    tags: item?.tags ?? [],
    groupIds: item?.groupIds ?? [],
    isActive: item?.isActive ?? true,
    isAvailable: item?.isAvailable ?? true,
    sortOrder: item?.sortOrder ?? null,
  }));
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((p) => ({ ...p, [k]: v }));
  const category = data.categories.find((c) => c.id === f.categoryId);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!f.name.trim()) return setError(t('menuAdmin.name'));
    const body: MenuItemInput = {
      categoryId: f.categoryId,
      name: f.name.trim(),
      description: f.description.trim() || null,
      price: f.price,
      oldPrice: f.oldPrice,
      weightGrams: f.weightGrams,
      imageKey: f.imageKey,
      tags: f.tags,
      groupIds: f.groupIds,
      isActive: f.isActive,
      isAvailable: f.isAvailable,
      ...(f.sortOrder !== null ? { sortOrder: f.sortOrder } : {}),
    };
    void run(() =>
      item
        ? api<AdminMenuResponse>(`/admin/menu/items/${item.id}`, { method: 'PATCH', body })
        : api<AdminMenuResponse>('/admin/menu/items', { body }),
    );
  }

  async function remove() {
    if (!item || !(await confirmDialog(t('menuAdmin.deleteItemConfirm', { name: item.name })))) return;
    void run(() => api<AdminMenuResponse>(`/admin/menu/items/${item.id}`, { method: 'DELETE' }));
  }

  return (
    <Modal
      title={item ? t('menuAdmin.editItem') : t('menuAdmin.newItem')}
      onClose={onClose}
      footer={<EditorFooter busy={busy} error={error} onCancel={onClose} onDelete={item ? () => void remove() : undefined} />}
    >
      <form id="editor-form" onSubmit={submit} className="space-y-4">
        <PhotoField
          url={f.imageUrl}
          fallbackIcon={category?.icon}
          onChange={(v) => setF((p) => ({ ...p, imageKey: v?.key ?? null, imageUrl: v?.url ?? null }))}
        />
        <Field label={`${t('menuAdmin.name')} *`}>
          <input className={inputCls} value={f.name} onChange={(e) => set('name', e.target.value)} maxLength={80} required />
        </Field>
        <Field label={t('menuAdmin.description')}>
          <textarea
            className={`${inputCls} h-auto min-h-20 py-2`}
            value={f.description}
            onChange={(e) => set('description', e.target.value)}
            maxLength={400}
          />
        </Field>
        <Field label={t('menuAdmin.category')}>
          <select className={inputCls} value={f.categoryId} onChange={(e) => set('categoryId', Number(e.target.value))}>
            {data.categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.icon} {c.name}
              </option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('menuAdmin.price')} hint={t('menuAdmin.priceHint')}>
            <MoneyInput value={f.price} onChange={(v) => set('price', v ?? 0)} />
          </Field>
          <Field label={t('menuAdmin.oldPrice')} hint={t('menuAdmin.oldPriceHint')}>
            <MoneyInput value={f.oldPrice} allowEmpty onChange={(v) => set('oldPrice', v)} />
          </Field>
        </div>

        <div className="space-y-2">
          <span className="text-sm font-semibold">{t('menuAdmin.modifierGroups')}</span>
          {data.groups.length === 0 && <p className="text-sm text-hint">{t('menuAdmin.noGroups')}</p>}
          <div className="space-y-2">
            {data.groups.map((g) => {
              const on = f.groupIds.includes(g.id);
              return (
                <label key={g.id} className={`flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 ${on ? 'bg-soft ring-primary' : 'bg-bg ring-line'}`}>
                  <input
                    type="checkbox"
                    checked={on}
                    onChange={() => set('groupIds', on ? f.groupIds.filter((x) => x !== g.id) : [...f.groupIds, g.id])}
                    className="mt-1 size-4 accent-primary"
                  />
                  <span className="min-w-0 text-sm">
                    <b>{g.name}</b>
                    {g.internalName && <span className="text-hint"> · {g.internalName}</span>}
                    <span className="block text-xs text-hint">
                      {g.modifiers.map((m) => `${m.name}${m.priceDelta ? ` +${formatSom(m.priceDelta)}` : ''}`).join(' / ')}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-sm font-semibold">{t('menuAdmin.tags')}</span>
          <div className="flex flex-wrap gap-2">
            {MENU_TAGS.map((tag) => {
              const on = f.tags.includes(tag);
              const label = { hit: 'menu.tagHit', new: 'menu.tagNew', spicy: 'menu.tagSpicy' }[tag] as MessageKey;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => set('tags', on ? f.tags.filter((x) => x !== tag) : [...f.tags, tag])}
                  className={`rounded-xl px-3 py-1.5 text-sm font-bold ring-1 ${on ? 'bg-primary text-primary-fg ring-primary' : 'bg-bg ring-line'}`}
                >
                  {t(label)}
                </button>
              );
            })}
          </div>
        </div>

        <Toggle checked={f.isAvailable} onChange={(v) => set('isAvailable', v)} label={t('menuAdmin.available')} />
        <Toggle checked={f.isActive} onChange={(v) => set('isActive', v)} label={t('menuAdmin.visible')} />

        <div className="grid grid-cols-2 gap-3">
          <Field label={t('menuAdmin.weight')}>
            <input
              inputMode="numeric"
              className={inputCls}
              value={f.weightGrams ?? ''}
              onChange={(e) => {
                const d = e.target.value.replace(/\D/g, '').slice(0, 5);
                set('weightGrams', d ? Number(d) : null);
              }}
            />
          </Field>
          <Field label={t('menuAdmin.sortOrder')} hint={t('menuAdmin.sortHint')}>
            <input
              inputMode="numeric"
              className={inputCls}
              value={f.sortOrder ?? ''}
              onChange={(e) => {
                const d = e.target.value.replace(/\D/g, '').slice(0, 5);
                set('sortOrder', d ? Number(d) : null);
              }}
            />
          </Field>
        </div>
      </form>
    </Modal>
  );
}

function CategoryEditor({
  category,
  onClose,
  onSaved,
}: {
  category: AdminCategory | null;
  onClose: () => void;
  onSaved: (d: AdminMenuResponse) => void;
}) {
  const { t } = useI18n();
  const { busy, error, run } = useSaver(onSaved);
  const [f, setF] = useState({
    name: category?.name ?? '',
    icon: category?.icon ?? '',
    imageKey: category?.imageKey ?? null,
    imageUrl: category?.imageUrl ?? null,
    sortOrder: category?.sortOrder ?? null,
    isActive: category?.isActive ?? true,
  });

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const body: CategoryInput = {
      name: f.name.trim(),
      icon: f.icon.trim() || null,
      imageKey: f.imageKey,
      isActive: f.isActive,
      ...(f.sortOrder !== null ? { sortOrder: f.sortOrder } : {}),
    };
    void run(() =>
      category
        ? api<AdminMenuResponse>(`/admin/menu/categories/${category.id}`, { method: 'PATCH', body })
        : api<AdminMenuResponse>('/admin/menu/categories', { body }),
    );
  }

  async function remove() {
    if (!category || !(await confirmDialog(t('menuAdmin.deleteCategoryConfirm', { name: category.name })))) return;
    void run(() => api<AdminMenuResponse>(`/admin/menu/categories/${category.id}`, { method: 'DELETE' }));
  }

  return (
    <Modal
      title={category ? t('menuAdmin.editCategory') : t('menuAdmin.newCategory')}
      onClose={onClose}
      footer={<EditorFooter busy={busy} error={error} onCancel={onClose} onDelete={category ? () => void remove() : undefined} />}
    >
      <form id="editor-form" onSubmit={submit} className="space-y-4">
        <PhotoField url={f.imageUrl} fallbackIcon={f.icon || null} onChange={(v) => setF((p) => ({ ...p, imageKey: v?.key ?? null, imageUrl: v?.url ?? null }))} />
        <div className="grid grid-cols-[1fr_96px] gap-3">
          <Field label={`${t('menuAdmin.name')} *`}>
            <input className={inputCls} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} maxLength={80} required />
          </Field>
          <Field label={t('menuAdmin.icon')}>
            <input className={`${inputCls} text-center`} value={f.icon} onChange={(e) => setF({ ...f, icon: e.target.value })} maxLength={8} placeholder="🍕" />
          </Field>
        </div>
        <Field label={t('menuAdmin.sortOrder')} hint={t('menuAdmin.sortHint')}>
          <input
            inputMode="numeric"
            className={inputCls}
            value={f.sortOrder ?? ''}
            onChange={(e) => {
              const d = e.target.value.replace(/\D/g, '').slice(0, 5);
              setF({ ...f, sortOrder: d ? Number(d) : null });
            }}
          />
        </Field>
        <Toggle checked={f.isActive} onChange={(v) => setF({ ...f, isActive: v })} label={t('menuAdmin.visible')} />
      </form>
    </Modal>
  );
}

type OptionDraft = { key: number; id?: number; name: string; priceDelta: number; isAvailable: boolean };

function GroupEditor({
  group,
  onClose,
  onSaved,
}: {
  group: AdminModifierGroup | null;
  onClose: () => void;
  onSaved: (d: AdminMenuResponse) => void;
}) {
  const { t } = useI18n();
  const { busy, error, setError, run } = useSaver(onSaved);
  const [name, setName] = useState(group?.name ?? '');
  const [internalName, setInternalName] = useState(group?.internalName ?? '');
  const [required, setRequired] = useState(group?.required ?? true);
  const [maxSelect, setMaxSelect] = useState<number | null>(group?.maxSelect ?? null);
  const [options, setOptions] = useState<OptionDraft[]>(() =>
    group?.modifiers.length
      ? group.modifiers.map((m, i) => ({ key: i, id: m.id, name: m.name, priceDelta: m.priceDelta, isAvailable: m.isAvailable }))
      : [
          { key: 0, name: '', priceDelta: 0, isAvailable: true },
          { key: 1, name: '', priceDelta: 0, isAvailable: true },
        ],
  );
  const upd = (key: number, patch: Partial<OptionDraft>) => setOptions((p) => p.map((o) => (o.key === key ? { ...o, ...patch } : o)));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const list = options.filter((o) => o.name.trim());
    if (!name.trim() || !list.length) return setError(t('errors.validation_error'));
    const body: ModifierGroupInput = {
      name: name.trim(),
      internalName: internalName.trim() || null,
      required,
      // Обязательная группа — «один из» (размер); необязательная — несколько добавок
      multiple: !required,
      maxSelect: required ? 1 : maxSelect,
      modifiers: list.map((o, i) => ({
        ...(o.id ? { id: o.id } : {}),
        name: o.name.trim(),
        priceDelta: o.priceDelta,
        isAvailable: o.isAvailable,
        isDefault: required && i === 0,
      })),
    };
    void run(() =>
      group
        ? api<AdminMenuResponse>(`/admin/menu/groups/${group.id}`, { method: 'PATCH', body })
        : api<AdminMenuResponse>('/admin/menu/groups', { body }),
    );
  }

  async function remove() {
    if (!group || !(await confirmDialog(t('menuAdmin.deleteGroupConfirm', { name: group.name, n: group.usedBy })))) return;
    void run(() => api<AdminMenuResponse>(`/admin/menu/groups/${group.id}`, { method: 'DELETE' }));
  }

  return (
    <Modal
      title={group ? t('menuAdmin.editGroup') : t('menuAdmin.newGroup')}
      onClose={onClose}
      footer={<EditorFooter busy={busy} error={error} onCancel={onClose} onDelete={group ? () => void remove() : undefined} />}
    >
      <form id="editor-form" onSubmit={submit} className="space-y-4">
        <Field label={`${t('menuAdmin.groupName')} *`} hint={t('menuAdmin.groupNameHint')}>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
        </Field>
        <Field label={t('menuAdmin.internalName')}>
          <input className={inputCls} value={internalName} onChange={(e) => setInternalName(e.target.value)} maxLength={120} />
        </Field>

        <div className="grid gap-2 sm:grid-cols-2">
          {[true, false].map((req) => (
            <button
              key={String(req)}
              type="button"
              onClick={() => setRequired(req)}
              className={`rounded-xl p-3 text-left ring-1 ${required === req ? 'bg-soft ring-primary' : 'bg-bg ring-line'}`}
            >
              <span className="block text-sm font-bold">{req ? t('menuAdmin.required') : t('menuAdmin.optional')}</span>
              <span className="block text-xs text-hint">{req ? t('menuAdmin.requiredHint') : t('menuAdmin.optionalHint')}</span>
            </button>
          ))}
        </div>
        {!required && (
          <Field label={t('menuAdmin.maxSelect')}>
            <input
              inputMode="numeric"
              className={inputCls}
              value={maxSelect ?? ''}
              placeholder="∞"
              onChange={(e) => {
                const d = e.target.value.replace(/\D/g, '').slice(0, 2);
                setMaxSelect(d && Number(d) > 0 ? Number(d) : null);
              }}
            />
          </Field>
        )}

        <div className="space-y-2">
          <span className="text-sm font-semibold">{t('menuAdmin.options')}</span>
          {required && <p className="text-xs text-hint">{t('menuAdmin.firstIsDefault')}</p>}
          {options.map((o, i) => (
            <div key={o.key} className="flex items-center gap-2">
              <input
                className={`${inputCls} flex-[3]`}
                value={o.name}
                placeholder={t('menuAdmin.optionName')}
                onChange={(e) => upd(o.key, { name: e.target.value })}
                maxLength={80}
              />
              <div className="flex-[2]">
                <MoneyInput value={o.priceDelta} onChange={(v) => upd(o.key, { priceDelta: v ?? 0 })} placeholder="+0" />
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={o.isAvailable}
                aria-label={t('menuAdmin.available')}
                onClick={() => upd(o.key, { isAvailable: !o.isAvailable })}
              >
                <Switch on={o.isAvailable} />
              </button>
              <button
                type="button"
                disabled={options.length <= 1}
                onClick={() => setOptions((p) => p.filter((x) => x.key !== o.key))}
                aria-label={t('menuAdmin.delete')}
                className="grid size-9 shrink-0 place-items-center rounded-xl text-hint hover:text-danger disabled:opacity-30"
              >
                <TrashIcon width={18} height={18} />
              </button>
              {required && i === 0 && <span className="sr-only">{t('menuAdmin.defaultOption')}</span>}
            </div>
          ))}
          <button
            type="button"
            onClick={() => setOptions((p) => [...p, { key: Math.max(-1, ...p.map((x) => x.key)) + 1, name: '', priceDelta: 0, isAvailable: true }])}
            className="text-sm font-bold text-link"
          >
            {t('menuAdmin.addOption')}
          </button>
        </div>
      </form>
    </Modal>
  );
}
