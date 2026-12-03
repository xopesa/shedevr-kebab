import { useState, type FormEvent } from 'react';
import { MIN_PASSWORD, USERNAME_RE, type AdminMe, type UpdateMeInput } from '@shedevr/shared';
import { Button, Card } from '../components/ui';
import { useI18n, type MessageKey } from '../i18n';
import { api, ApiRequestError } from '../lib/api';
import { haptic } from '../lib/telegram';
import { Field, inputCls } from '../pages/admin/form';
import { useAdminAuth } from './AdminAuth';

/** Свой профиль: логин, имя, пароль. Текущий пароль нужен для любого изменения. */
export function AccountPage() {
  const { t } = useI18n();
  const { me, update } = useAdminAuth();
  const [username, setUsername] = useState(me?.username ?? '');
  const [displayName, setDisplayName] = useState(me?.displayName ?? '');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  if (!me) return null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    const u = username.trim().toLowerCase();
    if (!USERNAME_RE.test(u)) return setMsg({ ok: false, text: t('account.usernameHint') });
    if (next && next.length < MIN_PASSWORD) return setMsg({ ok: false, text: t('account.passwordHint', { n: MIN_PASSWORD }) });
    if (next !== repeat) return setMsg({ ok: false, text: t('account.mismatch') });

    const body: UpdateMeInput = {
      currentPassword: current,
      ...(u !== me!.username ? { username: u } : {}),
      ...(displayName.trim() && displayName.trim() !== me!.displayName ? { displayName: displayName.trim() } : {}),
      ...(next ? { newPassword: next } : {}),
    };
    if (Object.keys(body).length === 1) return setMsg({ ok: false, text: t('menuAdmin.noChanges') });

    setBusy(true);
    try {
      const res = await api<{ me: AdminMe; token?: string }>('/admin/auth/me', { method: 'PATCH', body });
      update(res.me, res.token);
      setCurrent('');
      setNext('');
      setRepeat('');
      setMsg({ ok: true, text: t('account.saved') });
      haptic('success');
    } catch (err) {
      const key = `errors.${err instanceof ApiRequestError ? err.code : 'generic'}` as MessageKey;
      const text = t(key);
      setMsg({ ok: false, text: text === key ? t('errors.generic') : text });
      haptic('error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-md">
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <h2 className="text-xl font-extrabold">{t('account.title')}</h2>
          {me.mustChangePassword && <p className="rounded-xl bg-amber-100 p-3 text-sm font-semibold text-amber-900">{t('adminAuth.defaultPassword')}</p>}
          <Field label={t('account.username')} hint={t('account.usernameHint')}>
            <input
              className={inputCls}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoCapitalize="none"
              autoComplete="username"
              spellCheck={false}
              required
            />
          </Field>
          <Field label={t('account.displayName')}>
            <input className={inputCls} value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={64} required />
          </Field>
          <Field label={t('account.newPassword')} hint={t('account.passwordHint', { n: MIN_PASSWORD })}>
            <input className={inputCls} type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" />
          </Field>
          {next && (
            <Field label={t('account.repeat')}>
              <input className={inputCls} type="password" value={repeat} onChange={(e) => setRepeat(e.target.value)} autoComplete="new-password" />
            </Field>
          )}
          <hr className="border-line" />
          <Field label={`${t('account.currentPassword')} *`}>
            <input
              className={inputCls}
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          {msg && (
            <p className={`rounded-xl p-3 text-sm font-semibold ${msg.ok ? 'bg-emerald-100 text-emerald-800' : 'bg-danger/10 text-danger'}`}>{msg.text}</p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={busy || !current}>
            {busy ? '…' : t('menuAdmin.save')}
          </Button>
        </form>
      </Card>
    </div>
  );
}
