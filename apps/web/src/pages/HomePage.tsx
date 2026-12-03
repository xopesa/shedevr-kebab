import { Link } from 'react-router';
import { LOCALES } from '@shedevr/shared';
import { useAuth } from '../auth/AuthProvider';
import { PhoneCapture } from '../auth/PhoneCapture';
import { useI18n } from '../i18n';
import { api } from '../lib/api';
import type { AuthUser } from '@shedevr/shared';

/** Временная главная: проверка авторизации и телефона. Витрина меню — шаг 3. */
export function HomePage() {
  const { t, locale, setLocale } = useI18n();
  const { status, user, inMiniApp, logout, setUser } = useAuth();

  async function changeLocale(l: (typeof LOCALES)[number]) {
    setLocale(l);
    if (user) setUser(await api<AuthUser>('/auth/me', { method: 'PATCH', body: { locale: l } }));
  }

  return (
    <div className="mx-auto max-w-md space-y-6 px-4 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{t('common.appName')}</h1>
        <div className="flex gap-1" aria-label={t('common.language')}>
          {LOCALES.map((l) => (
            <button
              key={l}
              onClick={() => void changeLocale(l)}
              className={`rounded-lg px-2 py-1 text-sm uppercase ${l === locale ? 'bg-primary text-primary-fg' : 'bg-surface'}`}
            >
              {l}
            </button>
          ))}
        </div>
      </header>

      {status === 'authenticated' && user ? (
        <>
          <div className="flex items-center gap-3">
            {user.photoUrl && <img src={user.photoUrl} alt="" className="size-10 rounded-full" />}
            <div className="flex-1">
              <div className="font-medium">{t('auth.hello', { name: user.firstName ?? '' })}</div>
              {user.staff && <div className="text-sm text-hint">{t(`role.${user.staff.role}`)}</div>}
            </div>
            {!inMiniApp && (
              <button onClick={logout} className="text-sm text-link">
                {t('auth.logout')}
              </button>
            )}
          </div>

          <PhoneCapture />

          {user.staff && (
            <nav className="flex gap-2">
              <Link to="/kitchen" className="rounded-xl bg-surface px-4 py-2">
                {t('nav.kitchen')}
              </Link>
              {['owner', 'admin'].includes(user.staff.role) && (
                <Link to="/admin" className="rounded-xl bg-surface px-4 py-2">
                  {t('nav.admin')}
                </Link>
              )}
            </nav>
          )}
        </>
      ) : (
        <Link to="/login" className="block rounded-xl bg-primary py-3 text-center text-primary-fg">
          {t('auth.loginTitle')}
        </Link>
      )}

      <p className="rounded-xl bg-surface p-6 text-center text-hint">{t('home.menuSoon')}</p>
    </div>
  );
}
