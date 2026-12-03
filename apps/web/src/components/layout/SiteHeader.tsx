import { Link, NavLink } from 'react-router';
import { LOCALES, formatSom, formatUzPhone, type AuthUser } from '@shedevr/shared';
import { useAuth } from '../../auth/AuthProvider';
import { useI18n } from '../../i18n';
import { api } from '../../lib/api';
import { telHref } from '../../lib/store-info';
import { useCart } from '../../store/cart';
import { useMenu } from '../../store/menu';
import { CartIcon, PhoneIcon, UserIcon } from '../icons';

/** Логотип (WebP с прозрачным фоном, пропорции ≈ 2.79 : 1). */
export function LogoImage({ className = 'h-11' }: { className?: string }) {
  const { t } = useI18n();
  return (
    <img
      src="/brand/logo-360.webp"
      srcSet="/brand/logo-360.webp 360w, /brand/logo-720.webp 720w, /brand/logo-1200.webp 1200w"
      sizes="(min-width: 768px) 360px, 240px"
      alt={t('common.appName')}
      width={1988}
      height={713}
      decoding="async"
      className={`w-auto select-none ${className}`}
      draggable={false}
    />
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className="flex shrink-0 items-center" aria-label="Shedevr Kebab">
      <LogoImage className={className ?? 'h-10 sm:h-12'} />
    </Link>
  );
}

export function SiteHeader() {
  const { t, locale, setLocale } = useI18n();
  const { status, user, setUser } = useAuth();
  const { count, subtotal } = useCart();
  const { store } = useMenu();

  async function changeLocale(l: (typeof LOCALES)[number]) {
    setLocale(l);
    if (user) {
      try {
        setUser(await api<AuthUser>('/auth/me', { method: 'PATCH', body: { locale: l } }));
      } catch {
        /* язык уже переключён локально */
      }
    }
  }

  const links = [
    { to: '/', label: t('nav.home'), end: true },
    { to: '/menu', label: t('nav.menu') },
    ...(status === 'authenticated' ? [{ to: '/orders', label: t('nav.orders') }] : []),
    { to: '/#contacts', label: t('nav.contacts') },
  ];
  const isStaff = Boolean(user?.staff);

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-card/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
        <Logo />

        <nav className="ml-4 hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              end={l.end}
              className={({ isActive }) =>
                `rounded-xl px-3 py-2 text-sm font-semibold transition ${
                  isActive && !l.to.includes('#') ? 'bg-soft text-soft-fg' : 'text-hint hover:text-fg'
                }`
              }
            >
              {l.label}
            </NavLink>
          ))}
          {isStaff && (
            <NavLink to={user!.staff!.role === 'owner' || user!.staff!.role === 'admin' ? '/admin' : '/kitchen'} className="rounded-xl px-3 py-2 text-sm font-semibold text-hint hover:text-fg">
              {user!.staff!.role === 'owner' || user!.staff!.role === 'admin' ? t('nav.admin') : t('nav.kitchen')}
            </NavLink>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {store?.location.phone && (
            <a
              href={telHref(store.location.phone)}
              className="hidden items-center gap-2 rounded-xl px-3 py-2 text-sm font-bold lg:flex"
            >
              <PhoneIcon width={18} height={18} className="text-primary" />
              {formatUzPhone(store.location.phone)}
            </a>
          )}

          <div className="flex rounded-xl bg-bg p-1" role="group" aria-label={t('common.language')}>
            {LOCALES.map((l) => (
              <button
                key={l}
                onClick={() => void changeLocale(l)}
                aria-pressed={l === locale}
                className={`rounded-lg px-2 py-1 text-xs font-bold uppercase transition ${
                  l === locale ? 'bg-card text-fg shadow-sm' : 'text-hint'
                }`}
              >
                {l}
              </button>
            ))}
          </div>

          {status === 'authenticated' ? (
            <Link
              to="/orders"
              className="hidden size-10 place-items-center overflow-hidden rounded-xl bg-bg sm:grid"
              aria-label={t('nav.orders')}
            >
              {user?.photoUrl ? <img src={user.photoUrl} alt="" className="size-full object-cover" /> : <UserIcon />}
            </Link>
          ) : (
            <Link to="/login" className="hidden rounded-xl px-3 py-2 text-sm font-semibold text-link sm:block">
              {t('nav.login')}
            </Link>
          )}

          <Link
            to="/cart"
            className="relative flex h-10 items-center gap-2 rounded-xl bg-primary px-3 text-sm font-bold text-primary-fg shadow-sm shadow-primary/40"
            aria-label={t('nav.cart')}
          >
            <CartIcon width={18} height={18} />
            <span className="hidden tabular-nums sm:inline">
              {count > 0 ? formatSom(subtotal) : t('nav.cart')}
            </span>
            {count > 0 && (
              <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-fg text-[11px] text-card sm:hidden">
                {count}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Мобильная навигация — лента под шапкой */}
      <nav className="no-scrollbar mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 pb-2 md:hidden">
        {links.map((l) => (
          <NavLink
            key={l.to}
            to={l.to}
            end={l.end}
            className={({ isActive }) =>
              `shrink-0 rounded-xl px-3 py-1.5 text-sm font-semibold ${
                isActive && !l.to.includes('#') ? 'bg-soft text-soft-fg' : 'text-hint'
              }`
            }
          >
            {l.label}
          </NavLink>
        ))}
        {isStaff && (
          <NavLink to={user!.staff!.role === 'owner' || user!.staff!.role === 'admin' ? '/admin' : '/kitchen'} className="shrink-0 rounded-xl px-3 py-1.5 text-sm font-semibold text-hint">
            {user!.staff!.role === 'owner' || user!.staff!.role === 'admin' ? t('nav.admin') : t('nav.kitchen')}
          </NavLink>
        )}
        {status !== 'authenticated' && (
          <NavLink to="/login" className="shrink-0 rounded-xl px-3 py-1.5 text-sm font-semibold text-link">
            {t('nav.login')}
          </NavLink>
        )}
      </nav>
    </header>
  );
}
