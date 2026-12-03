import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatSom, formatUzPhone, type MenuItemDto } from '@shedevr/shared';
import { ClockIcon, PhoneIcon, PinIcon, BagIcon, TruckIcon } from '../components/icons';
import { ProductCard } from '../components/menu/ProductCard';
import { ProductSheet } from '../components/menu/ProductSheet';
import { Card } from '../components/ui';
import { LogoImage } from '../components/layout/SiteHeader';
import { useI18n } from '../i18n';
import { hoursLabel, telHref } from '../lib/store-info';
import { useMenu } from '../store/menu';

export function HomePage() {
  const { t, tl } = useI18n();
  const { store, categories, categoryById } = useMenu();
  const [sheetItem, setSheetItem] = useState<MenuItemDto | null>(null);

  const all = categories.flatMap((c) => c.items);
  const popular = [...all.filter((i) => i.tags.includes('hit')), ...all.filter((i) => !i.tags.includes('hit'))]
    .filter((i) => i.isAvailable)
    .slice(0, 8);
  const hours = store ? hoursLabel(store) : null;
  const zone = store?.deliveryZones[0];

  return (
    <div>
      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-orange-500 via-orange-500 to-amber-400 text-white">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-white/10" />
        <div aria-hidden className="pointer-events-none absolute -bottom-32 left-1/3 size-80 rounded-full bg-orange-700/20" />

        <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div className="space-y-5">
            {store && (
              <span className="inline-flex items-center gap-2 rounded-full bg-white/20 px-3 py-1 text-sm font-semibold backdrop-blur">
                <span className={`size-2 rounded-full ${store.isOpen ? 'bg-lime-300' : 'bg-white/60'}`} />
                {store.isOpen ? t('store.open') : t('store.closed')}
                {hours && ` · ${hours.text}`}
              </span>
            )}
            <LogoImage className="h-24 drop-shadow-[0_8px_24px_rgba(124,45,18,0.35)] sm:h-32 lg:h-40" />
            <h1 className="text-3xl leading-[1.05] font-extrabold tracking-tight text-balance sm:text-5xl">
              {t('home.heroTitle')}
            </h1>
            <p className="max-w-lg text-lg text-white/90">{t('home.heroText')}</p>
            <div className="flex flex-wrap gap-3">
              <Link
                to="/menu"
                className="inline-flex h-13 items-center rounded-2xl bg-white px-6 font-bold text-orange-600 shadow-lg shadow-orange-900/20 transition hover:bg-orange-50 active:scale-[0.98]"
              >
                {t('home.heroCta')}
              </Link>
              {store?.location.phone && (
                <a
                  href={telHref(store.location.phone)}
                  className="inline-flex h-13 items-center gap-2 rounded-2xl bg-white/15 px-5 font-bold ring-1 ring-white/40 backdrop-blur transition hover:bg-white/25"
                >
                  <PhoneIcon width={18} height={18} />
                  {formatUzPhone(store.location.phone)}
                </a>
              )}
            </div>
          </div>

          <div className="relative hidden aspect-square place-items-center md:grid" aria-hidden>
            <div className="absolute inset-6 rounded-full bg-white/15" />
            <div className="absolute inset-16 rounded-full bg-white/15" />
            <span className="relative text-[9rem] drop-shadow-2xl">🌯</span>
            <span className="absolute top-8 right-10 rotate-12 text-6xl drop-shadow-xl">🍔</span>
            <span className="absolute bottom-10 left-6 -rotate-12 text-6xl drop-shadow-xl">🍕</span>
            <span className="absolute right-4 bottom-20 text-5xl drop-shadow-xl">🥤</span>
          </div>
        </div>
      </section>

      {/* ── Доставка / самовывоз ─────────────────────────────── */}
      {store && (
        <section className="relative z-10 mx-auto -mt-6 grid max-w-6xl gap-3 px-4 sm:grid-cols-3">
          {store.location.deliveryEnabled && zone && (
            <InfoTile icon={<TruckIcon />} title={t('store.delivery')}>
              {t('store.deliveryInfo', { fee: formatSom(zone.deliveryFee), eta: zone.etaMinutes })}
              {zone.freeDeliveryFrom && <div>{t('store.freeFrom', { sum: formatSom(zone.freeDeliveryFrom) })}</div>}
            </InfoTile>
          )}
          {store.location.pickupEnabled && (
            <InfoTile icon={<BagIcon />} title={t('store.pickup')}>
              {t('store.pickupInfo', { eta: store.location.pickupEtaMinutes })}
            </InfoTile>
          )}
          {hours && (
            <InfoTile icon={<ClockIcon />} title={t('store.hours')}>
              {hours.same ? `${t('store.everyDay')} ` : ''}
              {hours.text}
            </InfoTile>
          )}
        </section>
      )}

      {/* ── Категории ────────────────────────────────────────── */}
      {categories.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-12">
          <h2 className="mb-4 text-2xl font-extrabold sm:text-3xl">{t('home.categories')}</h2>
          <div className="grid grid-cols-4 gap-2 sm:gap-3 md:grid-cols-8">
            {categories.map((c) => (
              <Link
                key={c.id}
                to={`/menu?c=${c.slug}`}
                className="group flex flex-col items-center gap-2 rounded-3xl bg-card p-3 text-center shadow-sm ring-1 ring-line transition hover:-translate-y-0.5 hover:ring-primary"
              >
                <span className="grid size-14 place-items-center rounded-2xl bg-soft text-3xl transition group-hover:scale-110">
                  {c.icon ?? '🍽️'}
                </span>
                <span className="text-xs leading-tight font-bold sm:text-sm">{tl(c.name)}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ── Популярное ───────────────────────────────────────── */}
      {popular.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pt-12">
          <div className="mb-4 flex items-end justify-between gap-4">
            <h2 className="text-2xl font-extrabold sm:text-3xl">{t('home.popular')}</h2>
            <Link to="/menu" className="shrink-0 text-sm font-bold text-link">
              {t('home.allMenu')}
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {popular.map((item) => (
              <ProductCard key={item.id} item={item} icon={categoryById.get(item.categoryId)?.icon ?? null} onOpen={setSheetItem} />
            ))}
          </div>
        </section>
      )}

      {/* ── Как заказать ─────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-4 pt-14">
        <h2 className="mb-4 text-2xl font-extrabold sm:text-3xl">{t('home.howTitle')}</h2>
        <ol className="grid gap-3 sm:grid-cols-3">
          {[
            ['🛒', t('home.how1'), t('home.how1Text')],
            ['📞', t('home.how2'), t('home.how2Text')],
            ['😋', t('home.how3'), t('home.how3Text')],
          ].map(([emoji, title, text], i) => (
            <li key={i}>
              <Card className="flex h-full items-start gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-soft text-2xl">{emoji}</span>
                <div>
                  <div className="text-xs font-bold text-primary">0{i + 1}</div>
                  <div className="font-bold">{title}</div>
                  <div className="text-sm text-hint">{text}</div>
                </div>
              </Card>
            </li>
          ))}
        </ol>
      </section>

      {/* ── Контакты ─────────────────────────────────────────── */}
      {store && (
        <section id="contacts" className="mx-auto max-w-6xl scroll-mt-24 px-4 pt-14">
          <h2 className="mb-4 text-2xl font-extrabold sm:text-3xl">{t('home.contactsTitle')}</h2>
          <Card className="grid gap-5 sm:grid-cols-3">
            <ContactRow icon={<PinIcon />} label={t('store.address')}>
              {store.location.address}
            </ContactRow>
            {hours && (
              <ContactRow icon={<ClockIcon />} label={t('store.hours')}>
                {hours.same ? `${t('store.everyDay')} ` : ''}
                {hours.text}
              </ContactRow>
            )}
            {store.location.phone && (
              <ContactRow icon={<PhoneIcon />} label={t('store.phone')}>
                <a href={telHref(store.location.phone)} className="font-bold text-link">
                  {formatUzPhone(store.location.phone)}
                </a>
              </ContactRow>
            )}
          </Card>
        </section>
      )}

      {sheetItem && (
        <ProductSheet item={sheetItem} icon={categoryById.get(sheetItem.categoryId)?.icon ?? null} onClose={() => setSheetItem(null)} />
      )}
    </div>
  );
}

function InfoTile({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3 rounded-3xl bg-card p-4 shadow-md ring-1 ring-line">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-soft text-soft-fg">{icon}</span>
      <div className="text-sm">
        <div className="font-bold">{title}</div>
        <div className="text-hint">{children}</div>
      </div>
    </div>
  );
}

function ContactRow({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="flex gap-3">
      <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-soft text-soft-fg">{icon}</span>
      <div>
        <div className="text-xs font-semibold text-hint">{label}</div>
        <div>{children}</div>
      </div>
    </div>
  );
}
