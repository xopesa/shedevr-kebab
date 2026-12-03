import { useState, type FormEvent } from 'react';
import { formatUzPhone, normalizeUzPhone, type AuthUser } from '@shedevr/shared';
import { api, ApiRequestError } from '../lib/api';
import { canRequestContact, haptic, requestContact } from '../lib/telegram';
import { useI18n, type MessageKey } from '../i18n';
import { useAuth } from './AuthProvider';

/** Маска ввода: «901234567» → «+998 90 123 45 67». */
function maskInput(raw: string): string {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('998')) d = d.slice(3);
  d = d.slice(0, 9);
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return ['+998', ...parts].join(' ');
}

/**
 * Обязательный телефон для заказа (используется на шаге оформления).
 *  - В Mini App: кнопка «📱 Raqamni yuborish» → нативный requestContact → номер подтверждён Telegram.
 *    Если пользователь отказался или клиент Telegram старый — ручной ввод.
 *  - В браузере: поле +998 XX XXX XX XX.
 */
export function PhoneCapture({ onDone }: { onDone?: (phone: string) => void }) {
  const { user, setUser } = useAuth();
  const { t } = useI18n();
  const [editing, setEditing] = useState(!user?.phone);
  const [value, setValue] = useState(user?.phone ? formatUzPhone(user.phone) : '+998 ');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nativeAvailable = canRequestContact();

  async function save(body: { contactResponse: string } | { phone: string }) {
    setBusy(true);
    setError(null);
    try {
      const updated = await api<AuthUser>('/auth/me/phone', { method: 'PUT', body });
      setUser(updated);
      setEditing(false);
      haptic('success');
      if (updated.phone) onDone?.(updated.phone);
    } catch (e) {
      const code = e instanceof ApiRequestError ? e.code : 'generic';
      setError(t(`errors.${code}` as MessageKey));
      haptic('error');
    } finally {
      setBusy(false);
    }
  }

  async function shareNative() {
    const response = await requestContact();
    if (response) await save({ contactResponse: response });
  }

  function submitManual(e: FormEvent) {
    e.preventDefault();
    const phone = normalizeUzPhone(value);
    if (!phone) return setError(t('phone.invalid'));
    void save({ phone });
  }

  if (user?.phone && !editing) {
    return (
      <div className="flex items-center justify-between rounded-xl bg-surface p-3">
        <div>
          <div className="font-medium">{formatUzPhone(user.phone)}</div>
          {user.phoneVerified && <div className="text-xs text-hint">✓ {t('phone.verified')}</div>}
        </div>
        <button type="button" className="text-sm text-link" onClick={() => setEditing(true)}>
          {t('phone.change')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div>
        <div className="font-medium">{t('phone.title')}</div>
        <div className="text-sm text-hint">{t('phone.hint')}</div>
      </div>

      {nativeAvailable && (
        <button
          type="button"
          disabled={busy}
          onClick={shareNative}
          className="w-full rounded-xl bg-primary py-3 font-medium text-primary-fg disabled:opacity-60"
        >
          {t('phone.shareButton')}
        </button>
      )}

      <form onSubmit={submitManual} className="flex gap-2">
        <input
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          aria-label={t('phone.manualLabel')}
          placeholder={t('phone.placeholder')}
          value={value}
          onChange={(e) => setValue(maskInput(e.target.value))}
          className="min-w-0 flex-1 rounded-xl bg-surface px-3 py-3 outline-none focus:ring-2 focus:ring-primary"
        />
        <button
          type="submit"
          disabled={busy}
          className={
            nativeAvailable
              ? 'rounded-xl bg-surface px-4 font-medium disabled:opacity-60'
              : 'rounded-xl bg-primary px-4 font-medium text-primary-fg disabled:opacity-60'
          }
        >
          {t('common.save')}
        </button>
      </form>

      {error && <div className="text-sm text-danger">{error}</div>}
    </div>
  );
}
