import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  MIN_PASSWORD,
  USERNAME_RE,
  manageableRoles,
  type CreateStaffInput,
  type StaffMemberDto,
  type StaffRole,
  type UpdateStaffInput,
} from '@shedevr/shared';
import { useAdminAuth } from '../../admin/AdminAuth';
import { Button, Card } from '../../components/ui';
import { DATE_LOCALE, useI18n, type MessageKey } from '../../i18n';
import { api, ApiRequestError } from '../../lib/api';
import { confirmDialog, haptic } from '../../lib/telegram';
import { Field, Toggle, inputCls } from './form';

function useErrorText() {
  const { t } = useI18n();
  return (e: unknown) => {
    const key = `errors.${e instanceof ApiRequestError ? e.code : 'generic'}` as MessageKey;
    const text = t(key);
    return text === key ? t('errors.generic') : text;
  };
}

const digits = (s: string, max = 15) => s.replace(/\D/g, '').slice(0, max);

export function StaffPage() {
  const { t } = useI18n();
  const { me } = useAdminAuth();
  const errorText = useErrorText();
  const roles = me ? manageableRoles(me.role) : [];
  const [list, setList] = useState<StaffMemberDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setList(await api<StaffMemberDto[]>('/admin/staff'));
    } catch (e) {
      setError(errorText(e));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const replace = (u: StaffMemberDto) => setList((p) => p?.map((s) => (s.id === u.id ? u : s)) ?? null);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-2xl font-extrabold">
          {t('staff.title')} {list && <span className="text-hint">({list.length})</span>}
        </h2>
        {roles.length > 0 && !adding && <Button onClick={() => setAdding(true)}>{t('staff.addTitle')}</Button>}
      </div>

      {adding && (
        <AddStaffForm
          roles={roles}
          onCancel={() => setAdding(false)}
          onAdded={(s) => {
            setList((p) => [s, ...(p ?? [])]);
            setAdding(false);
          }}
        />
      )}

      {error && <p className="rounded-xl bg-danger/10 p-3 text-sm font-semibold text-danger">{error}</p>}
      {!list && !error && <p className="text-hint">{t('common.loading')}</p>}

      <div className="space-y-3">
        {list?.map((s) => (
          <StaffRow
            key={s.id}
            member={s}
            isSelf={s.id === me?.id}
            canManage={roles.includes(s.role)}
            roles={roles}
            onUpdated={replace}
            onRemoved={(id) => setList((p) => p?.filter((x) => x.id !== id) ?? null)}
          />
        ))}
      </div>
    </div>
  );
}

function AddStaffForm({
  roles,
  onAdded,
  onCancel,
}: {
  roles: readonly StaffRole[];
  onAdded: (s: StaffMemberDto) => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [f, setF] = useState({
    displayName: '',
    username: '',
    password: '',
    role: (roles.includes('operator') ? 'operator' : roles[0]!) as StaffRole,
    telegramId: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const username = f.username.trim().toLowerCase();
    if (!USERNAME_RE.test(username)) return setError(t('account.usernameHint'));
    if (f.password.length < MIN_PASSWORD) return setError(t('account.passwordHint', { n: MIN_PASSWORD }));
    setBusy(true);
    setError(null);
    try {
      const body: CreateStaffInput = {
        displayName: f.displayName.trim(),
        username,
        password: f.password,
        role: f.role,
        telegramId: f.telegramId ? Number(f.telegramId) : null,
      };
      onAdded(await api<StaffMemberDto>('/admin/staff', { body }));
      haptic('success');
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-3">
        <h3 className="text-lg font-bold">{t('staff.addTitle')}</h3>
        <Field label={`${t('staff.name')} *`}>
          <input className={inputCls} value={f.displayName} onChange={(e) => setF({ ...f, displayName: e.target.value })} maxLength={64} required />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={`${t('adminAuth.username')} *`} hint={t('account.usernameHint')}>
            <input
              className={inputCls}
              value={f.username}
              onChange={(e) => setF({ ...f, username: e.target.value })}
              autoCapitalize="none"
              autoComplete="off"
              spellCheck={false}
              required
            />
          </Field>
          <Field label={`${t('adminAuth.password')} *`} hint={t('account.passwordHint', { n: MIN_PASSWORD })}>
            <input className={inputCls} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" required />
          </Field>
        </div>
        <Field label={t('staff.role')}>
          <select className={inputCls} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as StaffRole })}>
            {roles.map((r) => (
              <option key={r} value={r}>
                {t(`role.${r}`)}
              </option>
            ))}
          </select>
        </Field>
        <Field label={t('staff.telegramId')} hint={t('staff.telegramIdHint')}>
          <input className={inputCls} inputMode="numeric" value={f.telegramId} onChange={(e) => setF({ ...f, telegramId: digits(e.target.value) })} />
        </Field>
        {error && <p className="rounded-xl bg-danger/10 p-3 text-sm font-semibold text-danger">{error}</p>}
        <div className="flex gap-2">
          <Button type="button" variant="ghost" className="flex-1 ring-1 ring-line" onClick={onCancel}>
            {t('orders.back')}
          </Button>
          <Button type="submit" className="flex-[2]" disabled={busy}>
            {busy ? '…' : t('staff.add')}
          </Button>
        </div>
      </form>
    </Card>
  );
}

function StaffRow({
  member: s,
  isSelf,
  canManage,
  roles,
  onUpdated,
  onRemoved,
}: {
  member: StaffMemberDto;
  isSelf: boolean;
  canManage: boolean;
  roles: readonly StaffRole[];
  onUpdated: (s: StaffMemberDto) => void;
  onRemoved: (id: number) => void;
}) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [telegramId, setTelegramId] = useState(s.telegramId ? String(s.telegramId) : '');
  const editable = canManage && !isSelf;

  async function patch(body: UpdateStaffInput, okText?: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      onUpdated(await api<StaffMemberDto>(`/admin/staff/${s.id}`, { method: 'PATCH', body }));
      if (okText) setNotice(okText);
      haptic('success');
    } catch (e) {
      setError(errorText(e));
      haptic('error');
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!(await confirmDialog(t('staff.removeConfirm', { name: s.displayName })))) return;
    setBusy(true);
    try {
      await api(`/admin/staff/${s.id}`, { method: 'DELETE' });
      onRemoved(s.id);
    } catch (e) {
      setError(errorText(e));
      setBusy(false);
    }
  }

  return (
    <div className={`rounded-3xl bg-card p-4 ring-1 ring-line ${s.isActive ? '' : 'opacity-60'}`}>
      <div className="flex items-center gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-soft text-lg font-extrabold text-soft-fg">
          {s.displayName.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-bold">{s.displayName}</span>
            {isSelf && <span className="rounded-lg bg-primary px-2 py-0.5 text-xs font-bold text-primary-fg">{t('staff.you')}</span>}
            {!s.isActive && <span className="rounded-lg bg-line px-2 py-0.5 text-xs font-bold text-hint">{t('staff.inactive')}</span>}
          </div>
          <div className="text-sm text-hint">
            @{s.username} · {t(`role.${s.role}`)}
          </div>
          <div className="text-xs text-hint">
            {s.lastLoginAt
              ? t('staff.lastSeen', {
                  date: new Date(s.lastLoginAt * 1000).toLocaleString(DATE_LOCALE, { dateStyle: 'short', timeStyle: 'short' }),
                })
              : t('staff.neverLoggedIn')}
          </div>
        </div>
        {editable && (
          <button onClick={() => setOpen((o) => !o)} className="shrink-0 rounded-xl px-3 py-2 text-sm font-bold ring-1 ring-line">
            {open ? t('orders.hideHistory') : t('staff.edit')}
          </button>
        )}
      </div>

      {open && editable && (
        <div className="mt-4 space-y-3 border-t border-line pt-4">
          <Field label={t('staff.role')}>
            <select className={inputCls} value={s.role} disabled={busy} onChange={(e) => void patch({ role: e.target.value as StaffRole })}>
              {roles.map((r) => (
                <option key={r} value={r}>
                  {t(`role.${r}`)}
                </option>
              ))}
            </select>
          </Field>
          <Toggle checked={s.isActive} onChange={(v) => void patch({ isActive: v })} label={t('staff.active')} hint={t('staff.activeHint')} />
          <Field label={t('staff.resetPassword')} hint={t('staff.resetHint')}>
            <div className="flex gap-2">
              <input className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
              <Button
                type="button"
                variant="soft"
                disabled={busy || password.length < MIN_PASSWORD}
                onClick={() => void patch({ password }, t('staff.passwordReset')).then(() => setPassword(''))}
              >
                {t('menuAdmin.save')}
              </Button>
            </div>
          </Field>
          <Field label={t('staff.telegramId')} hint={t('staff.telegramIdHint')}>
            <div className="flex gap-2">
              <input className={inputCls} inputMode="numeric" value={telegramId} onChange={(e) => setTelegramId(digits(e.target.value))} />
              <Button
                type="button"
                variant="soft"
                disabled={busy || telegramId === (s.telegramId ? String(s.telegramId) : '')}
                onClick={() => void patch({ telegramId: telegramId ? Number(telegramId) : null }, t('menuAdmin.saved'))}
              >
                {t('menuAdmin.save')}
              </Button>
            </div>
          </Field>
          {notice && <p className="rounded-xl bg-emerald-100 p-3 text-sm font-semibold text-emerald-800">{notice}</p>}
          {error && <p className="rounded-xl bg-danger/10 p-3 text-sm font-semibold text-danger">{error}</p>}
          <button onClick={() => void remove()} disabled={busy} className="text-sm font-bold text-danger">
            {t('staff.remove')}
          </button>
        </div>
      )}
    </div>
  );
}
