import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatSom, formatUzPhone, type MenuItemDto } from '@shedevr/shared';
import { BagIcon, CartIcon, ClockIcon, PhoneIcon, PinIcon, TruckIcon } from '../components/icons';
import { ProductCard } from '../components/menu/ProductCard';
import { ProductSheet } from '../components/menu/ProductSheet';
import { Card, ItemImage } from '../components/ui';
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
  const zones = store?.deliveryZones ?? [];

  return (
    <div>
      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-orange-600 text-white">
        {/* Фото шаурмы: на мобильном — кроп с шаурмой внизу, на десктопе — на всю ширину, шаурма справа */}
        <picture>
          <source media="(min-width: 768px)" srcSet="/brand/hero-900.webp 900w, /brand/hero-1600.webp 1600w" sizes="100vw" />
          <img
            src="/brand/hero-mobile-800.webp"
            alt=""
            fetchPriority="high"
            className="absolute inset-x-0 bottom-0 h-[58%] w-full object-cover object-center md:inset-0 md:h-full md:object-right"
          />
        </picture>
        {/* Мобильный: сверху сплошной оранжевый под текст, плавно переходит в фото.
            Десктоп: затемнение слева, шаурма справа открыта. */}
        <div
          aria-hidden
          className="absolute inset-0 bg-gradient-to-b from-orange-600 from-40% via-orange-600/40 via-55% to-transparent to-70% md:bg-gradient-to-r md:from-orange-700/85 md:from-0% md:via-orange-600/35 md:via-45% md:to-transparent md:to-70%"
        />

        <div className="relative mx-auto max-w-6xl px-4 pt-8 pb-[82vw] sm:pb-[60vw] md:py-24 lg:py-28">
          <div className="max-w-xl space-y-5 [text-shadow:0_2px_14px_rgba(124,45,18,0.35)]">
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
        </div>
      </section>

      {/* ── Доставка / самовывоз ─────────────────────────────── */}
      {store && (
        <section className="relative z-10 mx-auto -mt-6 grid max-w-6xl gap-3 px-4 sm:grid-cols-3">
          {store.location.deliveryEnabled && zones.length > 0 && (
            <InfoTile icon={<TruckIcon />} title={t('store.delivery')}>
              {zones.map((z) => (
                <div key={z.id}>
                  {zones.length > 1 && <span className="font-semibold text-fg">{z.name}: </span>}
                  {z.feeNegotiable
                    ? t('cart.negotiable')
                    : t('store.deliveryInfo', { fee: z.deliveryFee ? formatSom(z.deliveryFee) : t('cart.free'), eta: z.etaMinutes })}
                  {!z.feeNegotiable && z.freeDeliveryFrom && z.deliveryFee > 0 && (
                    <div>{t('store.freeFrom', { sum: formatSom(z.freeDeliveryFrom) })}</div>
                  )}
                </div>
              ))}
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
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {categories.map((c) => (
              <Link
                key={c.id}
                to={`/menu?c=${c.slug}`}
                className="group relative block aspect-[4/3] overflow-hidden rounded-3xl bg-card shadow-sm ring-1 ring-line"
              >
                <ItemImage
                  src={c.imageUrl}
                  icon={c.icon}
                  alt=""
                  className="absolute inset-0 size-full transition duration-500 group-hover:scale-105"
                />
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-3 text-base leading-tight font-extrabold text-white drop-shadow sm:p-4 sm:text-lg">
                  {tl(c.name)}
                </span>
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
          {(
            [
              [<CartIcon key="c" />, t('home.how1'), t('home.how1Text')],
              [<PhoneIcon key="p" />, t('home.how2'), t('home.how2Text')],
              [<TruckIcon key="t" />, t('home.how3'), t('home.how3Text')],
            ] as const
          ).map(([icon, title, text], i) => (
            <li key={i}>
              <Card className="flex h-full items-start gap-4">
                <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-primary text-primary-fg shadow-sm shadow-primary/40">
                  {icon}
                </span>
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
