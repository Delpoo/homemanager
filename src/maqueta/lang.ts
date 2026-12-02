import { getLanguage } from '../i18n/index.js';

/** The mockup's T(es, en): both texts live next to each other in the code. */
export const T = (es: string, en: string): string => (getLanguage() === 'es' ? es : en);
export const LANG = (): string => getLanguage();
export const cx = (...a: unknown[]): string => a.filter(Boolean).join(' ');
/** A number as people read it (decimal comma in Spanish); none when there is no reading. */
export const fmt19 = (v: unknown): string =>
  typeof v === 'number'
    ? Number.isFinite(v)
      ? LANG() === 'es'
        ? String(Math.round(v * 100) / 100).replace('.', ',')
        : String(Math.round(v * 100) / 100)
      : '—'
    : String(v ?? '');
