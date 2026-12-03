import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import {
  manageableRoles,
  type CreateStaffInput,
  type StaffMemberDto,
  type StaffRole,
  type UpdateStaffInput,
} from '@shedevr/shared';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n, type MessageKey } from '../../i18n';
import { api, ApiRequestError } from '../../lib/api';
import { confirmDialog, haptic } from '../../lib/telegram';

function errorText(t: ReturnType<typeof useI18n>['t'], e: unknown): string {
  const code = e instanceof ApiRequestError ? e.code : 'generic';
  const key = `errors.${code}` as MessageKey;
  const text = t(key);
  return text === key ? t('errors.generic') : text;
}

export function StaffPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const actorRole = user?.staff?.role;
  const allowedRoles = actorRole ? manageableRoles(actorRole) : [];

  const [list, setList] = useState<StaffMemberDto[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setList(await api<StaffMemberDto[]>('/admin/staff'));
    } catch (e) {
      setLoadError(errorText(t, e));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  const replace = (updated: StaffMemberDto) =>
    setList((prev) => prev?.map((s) => (s.id === updated.id ? updated : s)) ?? null);

  return (
    <div className="space-y-6">
      {allowedRoles.length > 0 && (
        <AddStaffForm
          roles={allowedRoles}
          onAdded={(s) => setList((prev) => [s, ...(prev ?? [])])}
        />
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">
          {t('staff.title')} {list && <span className="text-hint">({list.length})</span>}
        </h2>

        {loadError && (
          <div className="flex items-center justify-between rounded-xl bg-surface p-3 text-sm text-danger">
            {loadError}
            <button onClick={() => void load()} className="text-link">
              {t('common.retry')}
            </button>
          </div>
        )}
        {!list && !loadError && <p className="text-hint">{t('common.loading')}</p>}
        {list?.length === 0 && <p className="text-hint">{t('staff.empty')}</p>}

        {list?.map((s) => (
          <StaffRow
            key={s.id}
            member={s}
            isSelf={s.id === user?.staff?.id}
            allowedRoles={allowedRoles}
            onUpdated={replace}
            onRemoved={(id) => setList((prev) => prev?.filter((x) => x.id !== id) ?? null)}
          />
        ))}
      </section>
    </div>
  );
}

function AddStaffForm({
  roles,
  onAdded,
}: {
  roles: readonly StaffRole[];
  onAdded: (s: StaffMemberDto) => void;
}) {
  const { t } = useI18n();
  const defaultRole: StaffRole = roles.includes('operator') ? 'operator' : roles[0]!;
  const [telegramId, setTelegramId] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<StaffRole>(defaultRole);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const id = Number(telegramId);
    if (!/^\d{1,15}$/.test(telegramId) || id <= 0) {
      setMessage({ ok: false, text: t('staff.invalidId') });
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const body: CreateStaffInput = { telegramId: id, role, displayName: name.trim() || undefined };
      const created = await api<StaffMemberDto>('/admin/staff', { body });
      onAdded(created);
      setTelegramId('');
      setName('');
      setMessage({ ok: true, text: t('staff.added') });
      haptic('success');
    } catch (err) {
      setMessage({ ok: false, text: errorText(t, err) });
      haptic('error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl bg-surface p-4">
      <h2 className="text-lg font-semibold">{t('staff.addTitle')}</h2>

      <label className="block space-y-1">
        <span className="text-sm font-medium">{t('staff.telegramId')} *</span>
        <input
          value={telegramId}
          onChange={(e) => setTelegramId(e.target.value.replace(/\D/g, ''))}
          inputMode="numeric"
          placeholder="123456789"
          required
          className="w-full rounded-xl bg-bg px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary"
        />
        <span className="block text-xs text-hint">{t('staff.telegramIdHint')}</span>
      </label>

      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t('staff.name')}</span>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={64}
            placeholder={t('staff.namePlaceholder')}
            className="w-full rounded-xl bg-bg px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-medium">{t('staff.role')}</span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as StaffRole)}
            className="w-full rounded-xl bg-bg px-3 py-2.5 outline-none focus:ring-2 focus:ring-primary"
          >
            {roles.map((r) => (
              <option key={r} value={r}>
                {t(`role.${r}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      <button
        type="submit"
        disabled={busy || !telegramId}
        className="w-full rounded-xl bg-primary py-3 font-medium text-primary-fg disabled:opacity-50"
      >
        {t('staff.add')}
      </button>

      {message && (
        <p className={`text-sm ${message.ok ? 'text-fg' : 'text-danger'}`}>
          {message.ok ? '✓ ' : ''}
          {message.text}
        </p>
      )}
      <p className="text-xs text-hint">{t('staff.loginHint')}</p>
    </form>
  );
}

function StaffRow({
  member: s,
  isSelf,
  allowedRoles,
  onUpdated,
  onRemoved,
}: {
  member: StaffMemberDto;
  isSelf: boolean;
  allowedRoles: readonly StaffRole[];
  onUpdated: (s: StaffMemberDto) => void;
  onRemoved: (id: number) => void;
}) {
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Те же правила, что и на сервере: себя и главного владельца не трогаем, чужие роли — по правам
  const canManage = !isSelf && !s.isProtected && allowedRoles.includes(s.role);

  async function update(body: UpdateStaffInput) {
    setBusy(true);
    setError(null);
    try {
      onUpdated(await api<StaffMemberDto>(`/admin/staff/${s.id}`, { method: 'PATCH', body }));
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!(await confirmDialog(t('staff.removeConfirm', { name: s.displayName })))) return;
    setBusy(true);
    setError(null);
    try {
      await api<void>(`/admin/staff/${s.id}`, { method: 'DELETE' });
      onRemoved(s.id);
    } catch (e) {
      setError(errorText(t, e));
      setBusy(false);
    }
  }

  const lastSeen = s.lastSeenAt
    ? new Date(s.lastSeenAt * 1000).toLocaleString(locale === 'ru' ? 'ru-RU' : 'uz-UZ', {
        dateStyle: 'short',
        timeStyle: 'short',
      })
    : null;

  return (
    <div className={`rounded-2xl bg-surface p-4 ${s.isActive ? '' : 'opacity-60'}`}>
      <div className="flex items-start gap-3">
        {s.photoUrl ? (
          <img src={s.photoUrl} alt="" className="size-10 shrink-0 rounded-full" />
        ) : (
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-bg font-semibold text-hint">
            {s.displayName.slice(0, 1).toUpperCase()}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium">{s.displayName}</span>
            {isSelf && <Badge>{t('staff.you')}</Badge>}
            {s.isProtected && <Badge>{t('staff.mainOwner')}</Badge>}
            {!s.isActive && <Badge tone="danger">{t('staff.inactive')}</Badge>}
          </div>
          <div className="text-sm text-hint">
            {s.username && <span>@{s.username} · </span>}
            <span className="font-mono">{s.telegramId}</span>
          </div>
          <div className="mt-1 text-xs text-hint">
            {lastSeen ? t('staff.lastSeen', { date: lastSeen }) : t('staff.neverLoggedIn')}
          </div>
          {s.isActive && !s.canMessage && (
            <div className="mt-1 text-xs text-danger">⚠ {t('staff.noBotAccess')}</div>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {canManage ? (
          <select
            aria-label={t('staff.role')}
            value={s.role}
            disabled={busy}
            onChange={(e) => void update({ role: e.target.value as StaffRole })}
            className="rounded-lg bg-bg px-3 py-2 text-sm"
          >
            {allowedRoles.map((r) => (
              <option key={r} value={r}>
                {t(`role.${r}`)}
              </option>
            ))}
          </select>
        ) : (
          <span className="rounded-lg bg-bg px-3 py-2 text-sm">{t(`role.${s.role}`)}</span>
        )}

        {canManage && (
          <>
            <button
              disabled={busy}
              onClick={() => void update({ isActive: !s.isActive })}
              className="rounded-lg bg-bg px-3 py-2 text-sm disabled:opacity-50"
            >
              {s.isActive ? t('staff.deactivate') : t('staff.activate')}
            </button>
            <button
              disabled={busy}
              onClick={() => void remove()}
              className="ml-auto rounded-lg px-3 py-2 text-sm text-danger disabled:opacity-50"
            >
              {t('staff.remove')}
            </button>
          </>
        )}
      </div>

      {error && <p className="mt-2 text-sm text-danger">{error}</p>}
    </div>
  );
}

function Badge({ children, tone }: { children: ReactNode; tone?: 'danger' }) {
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 text-xs ${tone === 'danger' ? 'bg-danger/15 text-danger' : 'bg-bg text-hint'}`}
    >
      {children}
    </span>
  );
}
