import { Link } from 'react-router';
import { formatUzPhone } from '@shedevr/shared';
import { useI18n } from '../../i18n';
import { hoursLabel, telHref } from '../../lib/store-info';
import { useMenu } from '../../store/menu';
import { ClockIcon, PhoneIcon, PinIcon } from '../icons';
import { Logo } from './SiteHeader';

const BOT_USERNAME = (import.meta.env.VITE_BOT_USERNAME as string | undefined) ?? '';

export function SiteFooter() {
  const { t } = useI18n();
  const { store } = useMenu();
  const hours = store ? hoursLabel(store) : null;

  return (
    <footer className="mt-16 border-t border-line bg-card">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <Logo />
          <p className="text-sm text-hint">{t('home.heroText')}</p>
        </div>

        <nav className="flex flex-col gap-2 text-sm font-semibold">
          <Link to="/" className="hover:text-primary">{t('nav.home')}</Link>
          <Link to="/menu" className="hover:text-primary">{t('nav.menu')}</Link>
          <Link to="/orders" className="hover:text-primary">{t('nav.orders')}</Link>
          <Link to="/cart" className="hover:text-primary">{t('nav.cart')}</Link>
        </nav>

        {store && (
          <div className="space-y-3 text-sm">
            <div className="flex gap-2">
              <PinIcon width={18} height={18} className="mt-0.5 shrink-0 text-primary" />
              <span>{store.location.address}</span>
            </div>
            {hours && (
              <div className="flex gap-2">
                <ClockIcon width={18} height={18} className="mt-0.5 shrink-0 text-primary" />
                <span>
                  {hours.same ? `${t('store.everyDay')} ` : ''}
                  {hours.text}
                </span>
              </div>
            )}
            {store.location.phone && (
              <a href={telHref(store.location.phone)} className="flex gap-2 font-bold">
                <PhoneIcon width={18} height={18} className="mt-0.5 shrink-0 text-primary" />
                {formatUzPhone(store.location.phone)}
              </a>
            )}
          </div>
        )}

        {BOT_USERNAME && (
          <div className="space-y-2 text-sm">
            <a
              href={`https://t.me/${BOT_USERNAME}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-2xl bg-soft px-4 py-3 font-bold text-soft-fg"
            >
              ✈️ {t('footer.telegramBot')}
            </a>
            <div className="text-hint">@{BOT_USERNAME}</div>
          </div>
        )}
      </div>
      <div className="border-t border-line py-4 text-center text-xs text-hint">
        © {new Date().getFullYear()} {t('common.appName')} · {t('footer.rights')}
      </div>
    </footer>
  );
}
