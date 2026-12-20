import type { Language } from './i18n';

export type Unit = 'eur' | 'k-eur' | 'm-eur';
export const REVENUE_OPTIONS = ['<1m', '1-3m', '3-5m', '5-10m', '>10m'] as const;
const decimalPlaces = { eur: 2, 'k-eur': 5, 'm-eur': 8 };
const labels = {
  es: { eur: 'Euros', 'k-eur': 'Miles de euros', 'm-eur': 'Millones de euros' },
  en: { eur: 'Euros', 'k-eur': 'Thousands of euros', 'm-eur': 'Millions of euros' },
};

export function getUnit(raw?: string): Unit {
  return raw === 'k-eur' || raw === 'm-eur' ? raw : 'eur';
}

export function unitLabel(unit: Unit, lang: Language) {
  return labels[lang][unit];
}

// Unit-independent integer cents keep subtotals and band boundaries exact.
export function toCents(value: string, unit: Unit): number {
  if (!value) return 0;
  const [whole, fraction = ''] = value.split('.');
  return Number(whole + fraction.padEnd(decimalPlaces[unit], '0'));
}

export function fromCents(cents: number, unit: Unit): string {
  const places = decimalPlaces[unit];
  const digits = String(Math.abs(cents)).padStart(places + 1, '0');
  const fraction = digits.slice(-places).replace(/0+$/, '');
  return (cents < 0 ? '-' : '') + digits.slice(0, -places) + (fraction ? '.' + fraction : '');
}

// A single thousands separator is not a decimal point: 1.000 (ES) and 1,000 (EN) are 1000.
// Return null for malformed amounts rather than silently changing the value.
export function parseAmount(raw: string, lang: Language, unit: Unit): string | null {
  const text = raw.trim().replace(/−/g, '-').replace(/^€\s*|\s*€$/g, '').trim();
  if (!raw.trim()) return '';
  const unsigned = text.replace(/^[+-]/, '');
  const negative = text.startsWith('-');
  const decimal = lang === 'es' ? ',' : '.';
  const group = lang === 'es' ? '.' : ',';
  const parts = unsigned.split(decimal);
  if (parts.length > 2 || !/\d/.test(unsigned)) return null;
  const [whole, fraction = ''] = parts;
  const grouped = lang === 'es' ? /^\d{1,3}(?:\.\d{3})+$/ : /^\d{1,3}(?:,\d{3})+$/;
  if (!/^\d*$/.test(whole) && !grouped.test(whole) && !/^\d{1,3}(?:[ \u00a0\u202f]\d{3})+$/.test(whole)) return null;
  if (!/^\d*$/.test(fraction) || fraction.replace(/0+$/, '').length > decimalPlaces[unit]) return null;
  const integer = whole.split(group).join('').replace(/\s/g, '').replace(/^0+(?=\d)/, '') || '0';
  const value = integer + (fraction ? '.' + fraction.slice(0, decimalPlaces[unit]) : '');
  const cents = toCents(value, unit);
  if (!Number.isSafeInteger(cents)) return null;
  return (negative && cents ? '-' : '') + value;
}

export function formatAmount(value: string, lang: Language) {
  if (!value) return '';
  const [integer, fraction] = value.split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, lang === 'es' ? '.' : ',');
  return fraction ? grouped + (lang === 'es' ? ',' : '.') + fraction : grouped;
}

export function formatEuros(cents: number, lang: Language) {
  const amount = formatAmount(fromCents(cents, 'eur'), lang);
  return lang === 'es' ? amount + ' €' : amount.replace(/^(\-?)/, '$1€');
}

// The upper band starts at 3m and 5m. Exactly 10m still belongs to 5–10m.
export function revenueBand(cents: number) {
  if (cents < 100_000_000) return REVENUE_OPTIONS[0];
  if (cents < 300_000_000) return REVENUE_OPTIONS[1];
  if (cents < 500_000_000) return REVENUE_OPTIONS[2];
  return cents <= 1_000_000_000 ? REVENUE_OPTIONS[3] : REVENUE_OPTIONS[4];
}
