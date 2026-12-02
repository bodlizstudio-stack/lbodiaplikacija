import { useCallback } from 'react';
import { useApp } from '../store/AppContext';
import { LanguageCode } from '../types';

/**
 * Bilingual helper used across screens: `L('Slovensko', 'English')`.
 * Slovenian is the primary language of the app.
 */
export function useLang(): { lang: LanguageCode; L: (sl: string, en: string) => string } {
  const { state } = useApp();
  const lang = state.settings.language;
  const L = useCallback((sl: string, en: string) => (lang === 'en' ? en : sl), [lang]);
  return { lang, L };
}

/** Habit titles are stored as "Slovenian / English"; show the right half. */
export function habitDisplayTitle(title: string, lang: LanguageCode): string {
  if (!title.includes(' / ')) return title.trim();
  const [sl, en] = title.split(' / ');
  return (lang === 'en' ? en || sl : sl).trim();
}

/** Slovenian day count with correct dual/plural: 1 dan, 2 dneva, 3–4 dnevi, 5+ dni. */
export function slDays(n: number): string {
  const m = Math.abs(n) % 100;
  if (m === 1) return `${n} dan`;
  if (m === 2) return `${n} dneva`;
  if (m === 3 || m === 4) return `${n} dnevi`;
  return `${n} dni`;
}
