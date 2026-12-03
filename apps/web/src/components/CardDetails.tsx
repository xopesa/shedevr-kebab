import { useState } from 'react';
import { formatSom } from '@shedevr/shared';
import { useI18n } from '../i18n';
import { CopyIcon, CheckIcon } from './icons';

/** Реквизиты для «Karta orqali» — номер можно скопировать одним нажатием. */
export function CardDetails({ card, amount }: { card: { number: string; holder: string; bank?: string }; amount: number }) {
  const { t } = useI18n();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(card.number.replace(/\s/g, ''));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* буфер недоступен — номер виден на экране */
    }
  }

  return (
    <div className="space-y-2 rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 p-4 text-white shadow-md shadow-orange-500/30">
      <div className="text-xs font-semibold text-white/80">{t('checkout.cardTo')}</div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-lg font-bold whitespace-nowrap sm:text-xl sm:tracking-wider">{card.number}</span>
        <button
          type="button"
          onClick={copy}
          aria-label={t('checkout.copy')}
          className="flex shrink-0 items-center gap-1 rounded-xl bg-white/20 px-2.5 py-1.5 text-xs font-bold whitespace-nowrap hover:bg-white/30"
        >
          {copied ? <CheckIcon width={14} height={14} /> : <CopyIcon width={14} height={14} />}
          <span className="hidden min-[400px]:inline">{copied ? t('checkout.copied') : t('checkout.copy')}</span>
        </button>
      </div>
      <div className="flex items-end justify-between text-sm">
        <span className="font-semibold uppercase">
          {card.holder}
          {card.bank && <span className="font-normal text-white/80"> · {card.bank}</span>}
        </span>
        <span className="text-lg font-extrabold">{formatSom(amount)}</span>
      </div>
    </div>
  );
}
