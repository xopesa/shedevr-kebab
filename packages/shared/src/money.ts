import { CURRENCY } from './constants';

/** 45000 → «45 000 so'm». Целые so'm, разделитель тысяч — пробел (узбекская норма). */
export function formatSom(amount: number): string {
  const n = Math.round(amount)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${n} ${CURRENCY.symbol}`;
}
