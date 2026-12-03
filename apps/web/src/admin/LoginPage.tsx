import { useState, type FormEvent } from 'react';
import { LogoImage } from '../components/layout/SiteHeader';
import { Button } from '../components/ui';
import { useI18n, type MessageKey } from '../i18n';
import { ApiRequestError } from '../lib/api';
import { inputCls } from '../pages/admin/form';
import { useAdminAuth } from './AdminAuth';

export function AdminLoginPage() {
  const { t } = useI18n();
  const { login } = useAdminAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
    } catch (err) {
      const key = `errors.${err instanceof ApiRequestError ? err.code : 'generic'}` as MessageKey;
      const text = t(key);
      setError(text === key ? t('errors.generic') : text);
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-br from-orange-500 to-orange-700 p-4">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-3xl bg-card p-6 shadow-2xl">
        <div className="flex flex-col items-center gap-1 pb-2">
          <LogoImage className="h-20" />
          <h1 className="text-xl font-extrabold">{t('adminAuth.title')}</h1>
        </div>
        <label className="block space-y-1">
          <span className="text-sm font-semibold">{t('adminAuth.username')}</span>
          <input
            className={inputCls}
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
            required
          />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-semibold">{t('adminAuth.password')}</span>
          <input
            className={inputCls}
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
          />
        </label>
        {error && <p className="rounded-xl bg-danger/10 p-3 text-sm font-semibold text-danger">{error}</p>}
        <Button type="submit" size="lg" className="w-full" disabled={busy || !username || !password}>
          {busy ? '…' : t('adminAuth.login')}
        </Button>
      </form>
    </div>
  );
}
