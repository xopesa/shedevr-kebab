import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { formatSom } from '@shedevr/shared';
import { useI18n } from '../../i18n';
import { hoursLabel } from '../../lib/store-info';
import { useCart } from '../../store/cart';
import { useMenu } from '../../store/menu';
import { CartIcon } from '../icons';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

/** Плавающая плашка корзины на мобильных (как в приложениях доставки). */
function CartBar() {
  const { t } = useI18n();
  const { count, subtotal } = useCart();
  const { pathname } = useLocation();
  if (count === 0 || pathname.startsWith('/cart') || pathname.startsWith('/checkout') || pathname.startsWith('/order')) {
    return null;
  }
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden">
      <Link
        to="/cart"
        className="flex h-14 items-center gap-3 rounded-2xl bg-primary px-4 font-bold text-primary-fg shadow-lg shadow-primary/40"
      >
        <CartIcon />
        <span>{t('nav.cart')}</span>
        <span className="rounded-lg bg-white/20 px-2 py-0.5 text-sm">{t('cart.items', { n: count })}</span>
        <span className="ml-auto tabular-nums">{formatSom(subtotal)}</span>
      </Link>
    </div>
  );
}

function ClosedBanner() {
  const { t } = useI18n();
  const { store } = useMenu();
  if (!store || store.acceptingOrders) return null;
  return (
    <div className="bg-fg px-4 py-2 text-center text-sm font-semibold text-card">
      🌙 {t('store.closedBanner', { hours: hoursLabel(store).text })}
    </div>
  );
}

export function SiteLayout() {
  const { pathname, hash } = useLocation();

  // Прокрутка вверх при смене страницы; к якорю (#contacts) — плавно
  useEffect(() => {
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth' });
    } else if (!pathname.startsWith('/menu/')) {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);

  return (
    <div className="flex min-h-dvh flex-col">
      <ClosedBanner />
      <SiteHeader />
      <main className="flex-1 pb-24 md:pb-0">
        <Outlet />
      </main>
      <SiteFooter />
      <CartBar />
    </div>
  );
}
