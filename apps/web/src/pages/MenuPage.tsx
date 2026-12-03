import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import type { MenuItemDto } from '@shedevr/shared';
import { ProductCard } from '../components/menu/ProductCard';
import { ProductSheet } from '../components/menu/ProductSheet';
import { Button, Spinner } from '../components/ui';
import { useI18n } from '../i18n';
import { useMenu } from '../store/menu';

/**
 * /menu        — всё меню по категориям, лента категорий липнет под шапкой (scroll-spy)
 * /menu/:slug  — то же + открыто окно блюда (ссылкой можно поделиться)
 * /menu?c=slug — прокрутка к категории
 */
export function MenuPage() {
  const { t, tl } = useI18n();
  const { status, categories, itemBySlug, categoryById, reload } = useMenu();
  const { slug } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [active, setActive] = useState<string | null>(null);
  const chipsRef = useRef<HTMLDivElement>(null);

  const openItem = slug ? itemBySlug.get(slug) : undefined;

  // Scroll-spy: подсвечиваем категорию, которая сейчас под шапкой
  useEffect(() => {
    if (!categories.length) return;
    const io = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]) setActive(visible[0].target.id.replace('cat-', ''));
      },
      { rootMargin: '-140px 0px -55% 0px' },
    );
    categories.forEach((c) => {
      const el = document.getElementById(`cat-${c.slug}`);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [categories]);

  // Держим активный чип в зоне видимости
  useEffect(() => {
    if (!active) return;
    chipsRef.current?.querySelector(`[data-slug="${active}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [active]);

  // /menu?c=lavash
  useEffect(() => {
    const c = params.get('c');
    if (c && status === 'ready') document.getElementById(`cat-${c}`)?.scrollIntoView({ behavior: 'smooth' });
  }, [params, status]);

  const open = (item: MenuItemDto) => navigate(`/menu/${item.slug}`, { preventScrollReset: true });
  const close = () => navigate('/menu', { replace: true, preventScrollReset: true });

  if (status === 'loading' && !categories.length) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Spinner />
      </div>
    );
  }
  if (status === 'error' && !categories.length) {
    return (
      <div className="grid min-h-[50vh] place-items-center gap-3 text-center">
        <p className="text-hint">{t('menu.loadError')}</p>
        <Button onClick={reload}>{t('common.retry')}</Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4">
      <h1 className="pt-6 pb-2 text-3xl font-extrabold sm:text-4xl">{t('menu.title')}</h1>

      <div className="sticky top-[100px] z-20 -mx-4 bg-bg/90 px-4 py-3 backdrop-blur-md md:top-16">
        <div ref={chipsRef} className="no-scrollbar flex gap-2 overflow-x-auto">
          {categories.map((c) => (
            <a
              key={c.id}
              href={`#cat-${c.slug}`}
              data-slug={c.slug}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(`cat-${c.slug}`)?.scrollIntoView({ behavior: 'smooth' });
              }}
              className={`flex shrink-0 items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-bold transition ${
                active === c.slug ? 'bg-primary text-primary-fg shadow-sm shadow-primary/40' : 'bg-card text-fg ring-1 ring-line'
              }`}
            >
              {c.imageUrl ? (
                <img src={c.imageUrl} alt="" className="-my-1 -ml-2 size-7 rounded-full object-cover" />
              ) : (
                c.icon && <span>{c.icon}</span>
              )}
              {tl(c.name)}
            </a>
          ))}
        </div>
      </div>

      {categories.length === 0 && <p className="py-20 text-center text-hint">{t('menu.empty')}</p>}

      {categories.map((c) => (
        <section key={c.id} id={`cat-${c.slug}`} className="scroll-mt-40 pt-6 md:scroll-mt-32">
          <h2 className="mb-4 text-2xl font-extrabold">{tl(c.name)}</h2>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
            {c.items.map((item) => (
              <ProductCard key={item.id} item={item} icon={c.icon} onOpen={open} />
            ))}
          </div>
        </section>
      ))}

      {openItem && (
        <ProductSheet item={openItem} icon={categoryById.get(openItem.categoryId)?.icon ?? null} onClose={close} />
      )}
    </div>
  );
}
