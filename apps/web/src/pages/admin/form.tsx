// Мелкие элементы форм админки.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { CloseIcon } from '../../components/icons';
import { useI18n } from '../../i18n';
import { uploadMenuPhoto } from '../../lib/image';
import { ApiRequestError } from '../../lib/api';

export const inputCls =
  'h-11 w-full rounded-xl bg-bg px-3 text-base ring-1 ring-line outline-none transition focus:ring-2 focus:ring-primary';

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-semibold">{label}</span>
      {children}
      {hint && <span className="block text-xs text-hint">{hint}</span>}
    </label>
  );
}

/** Сумма в so'm: только цифры, показываем с пробелами (35 000). */
export function MoneyInput({
  value,
  onChange,
  allowEmpty,
  placeholder,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  allowEmpty?: boolean;
  placeholder?: string;
}) {
  return (
    <input
      inputMode="numeric"
      className={`${inputCls} tabular-nums`}
      placeholder={placeholder ?? (allowEmpty ? '—' : '0')}
      value={value === null ? '' : value.toLocaleString('ru-RU').replace(/ /g, ' ')}
      onChange={(e) => {
        const d = e.target.value.replace(/\D/g, '').slice(0, 9);
        onChange(d ? Number(d) : allowEmpty ? null : 0);
      }}
    />
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex w-full items-center justify-between gap-3 rounded-xl bg-bg p-3 text-left ring-1 ring-line"
    >
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-xs text-hint">{hint}</span>}
      </span>
      <Switch on={checked} />
    </button>
  );
}

export function Switch({ on }: { on: boolean }) {
  return (
    <span className={`relative inline-flex h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-emerald-500' : 'bg-hint/40'}`}>
      <span className={`absolute top-0.5 size-6 rounded-full bg-white shadow transition-all ${on ? 'left-5.5' : 'left-0.5'}`} />
    </span>
  );
}

/** Модальное окно: снизу на телефоне, по центру на компьютере. */
export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet flex max-h-[92dvh] w-full max-w-lg flex-col rounded-t-3xl bg-card shadow-xl sm:rounded-3xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-lg font-extrabold">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="grid size-9 place-items-center rounded-xl hover:bg-line">
            <CloseIcon width={20} height={20} />
          </button>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">{children}</div>
        <footer className="border-t border-line px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</footer>
      </div>
    </div>
  );
}

/** Фото: загрузка (сжатие в браузере → R2), превью, удаление. */
export function PhotoField({
  url,
  onChange,
  fallbackIcon,
}: {
  url: string | null;
  onChange: (v: { key: string; url: string } | null) => void;
  fallbackIcon?: string | null;
}) {
  const { t } = useI18n();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      onChange(await uploadMenuPhoto(file));
    } catch (e) {
      const code = e instanceof ApiRequestError ? e.code : 'generic';
      const key = `errors.${code}` as Parameters<typeof t>[0];
      const text = t(key);
      setError(text === key ? t('errors.generic') : text);
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <span className="text-sm font-semibold">{t('menuAdmin.photo')}</span>
      <div className="flex items-center gap-3">
        <div className="grid aspect-[4/3] w-36 shrink-0 place-items-center overflow-hidden rounded-2xl bg-soft ring-1 ring-line">
          {url ? <img src={url} alt="" className="size-full object-cover" /> : <span className="text-4xl">{fallbackIcon ?? '🍽️'}</span>}
        </div>
        <div className="flex flex-col items-start gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="rounded-xl bg-soft px-3 py-2 text-sm font-bold text-soft-fg disabled:opacity-50"
          >
            {busy ? t('menuAdmin.uploading') : url ? t('menuAdmin.changePhoto') : t('menuAdmin.uploadPhoto')}
          </button>
          {url && !busy && (
            <button type="button" onClick={() => onChange(null)} className="text-sm font-semibold text-danger">
              {t('menuAdmin.removePhoto')}
            </button>
          )}
        </div>
        <input ref={input} type="file" accept="image/*" hidden onChange={(e) => void pick(e.target.files?.[0])} />
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
    </div>
  );
}
