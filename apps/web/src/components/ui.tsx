import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { MinusIcon, PlusIcon } from './icons';

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'soft' | 'ghost'; size?: 'md' | 'lg' }) {
  const v = {
    primary: 'bg-primary text-primary-fg hover:bg-primary-strong shadow-sm shadow-primary/30',
    soft: 'bg-soft text-soft-fg hover:brightness-95',
    ghost: 'text-fg hover:bg-line',
  }[variant];
  const s = size === 'lg' ? 'h-13 px-6 text-base' : 'h-11 px-4 text-sm';
  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl font-semibold transition active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50 ${v} ${s} ${className}`}
    />
  );
}

export function QtyStepper({
  value,
  onChange,
  min = 0,
  max = 50,
  size = 'md',
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  size?: 'sm' | 'md';
}) {
  const btn = size === 'sm' ? 'size-8' : 'size-10';
  return (
    <div className="inline-flex items-center rounded-2xl bg-soft text-soft-fg">
      <button
        type="button"
        aria-label="−"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min && min > 0}
        className={`${btn} grid place-items-center rounded-2xl disabled:opacity-40`}
      >
        <MinusIcon width={16} height={16} />
      </button>
      <span className="min-w-6 text-center text-sm font-bold tabular-nums text-fg">{value}</span>
      <button
        type="button"
        aria-label="+"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className={`${btn} grid place-items-center rounded-2xl disabled:opacity-40`}
      >
        <PlusIcon width={16} height={16} />
      </button>
    </div>
  );
}

/** Фото блюда или тёплая заглушка с эмодзи категории (пока фото не загружены в R2). */
export function ItemImage({
  src,
  icon,
  alt,
  className = '',
}: {
  src: string | null;
  icon: string | null | undefined;
  alt: string;
  className?: string;
}) {
  if (src) return <img src={src} alt={alt} loading="lazy" className={`object-cover ${className}`} />;
  return (
    <div
      role="img"
      aria-label={alt}
      className={`grid place-items-center bg-gradient-to-br from-orange-100 via-amber-50 to-orange-200 dark:from-orange-950 dark:via-stone-900 dark:to-orange-900 ${className}`}
    >
      <span className="text-5xl drop-shadow-sm sm:text-6xl">{icon ?? '🍽️'}</span>
    </div>
  );
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-3xl bg-card p-4 shadow-sm ring-1 ring-line sm:p-5 ${className}`}>{children}</div>;
}

export function Spinner() {
  return <div className="size-8 animate-spin rounded-full border-3 border-soft border-t-primary" />;
}
