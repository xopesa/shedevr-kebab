import { useState } from 'react';
import { useI18n } from '../i18n';
import { ApiRequestError } from '../lib/api';
import { useAuth } from './AuthProvider';
import { TelegramLoginButton } from './TelegramLoginButton';

const BOT_USERNAME = (import.meta.env.VITE_BOT_USERNAME as string | undefined) ?? '';

/** Вход через Telegram Login Widget (+ dev-вход при локальной разработке). */
export function LoginBox({ hint }: { hint?: string }) {
  const { t, te } = useI18n();
  const { loginWithWidget, loginDev } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [devId, setDevId] = useState('');

  async function run(fn: () => Promise<void>) {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(te(e instanceof ApiRequestError ? e.code : 'generic'));
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <p className="text-hint">{hint ?? t('auth.loginHint')}</p>
      <TelegramLoginButton botUsername={BOT_USERNAME} onAuth={(d) => run(() => loginWithWidget(d))} />

      {import.meta.env.DEV && (
        <form
          className="w-full max-w-xs space-y-2 rounded-2xl border border-dashed border-line p-3"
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
              className="min-w-0 flex-1 rounded-xl bg-bg px-3 py-2"
            />
            <button className="rounded-xl bg-primary px-3 font-semibold text-primary-fg">{t('auth.signIn')}</button>
          </div>
        </form>
      )}
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
