import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { TelegramLoginButton } from '../auth/TelegramLoginButton';
import { useI18n, type MessageKey } from '../i18n';
import { ApiRequestError } from '../lib/api';

const BOT_USERNAME = (import.meta.env.VITE_BOT_USERNAME as string | undefined) ?? '';

export function LoginPage() {
  const { t } = useI18n();
  const { loginWithWidget, loginDev } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [devId, setDevId] = useState('');

  async function run(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
    } catch (e) {
      const code = e instanceof ApiRequestError ? e.code : 'generic';
      setError(t(`errors.${code}` as MessageKey));
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-6 px-4 text-center">
      <div>
        <h1 className="text-2xl font-bold">{t('common.appName')}</h1>
        <p className="mt-2 text-hint">{t('auth.loginHint')}</p>
      </div>

      <TelegramLoginButton botUsername={BOT_USERNAME} onAuth={(d) => run(() => loginWithWidget(d))} />

      {import.meta.env.DEV && (
        <form
          className="w-full space-y-2 rounded-xl border border-dashed border-hint/40 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => loginDev(Number(devId)));
          }}
        >
          <div className="text-xs text-hint">{t('auth.devLogin')}</div>
          <div className="flex gap-2">
            <input
              value={devId}
              onChange={(e) => setDevId(e.target.value.replace(/\D/g, ''))}
              placeholder={t('auth.telegramId')}
              inputMode="numeric"
              className="min-w-0 flex-1 rounded-lg bg-surface px-3 py-2"
            />
            <button className="rounded-lg bg-primary px-3 text-primary-fg">{t('auth.signIn')}</button>
          </div>
        </form>
      )}

      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
