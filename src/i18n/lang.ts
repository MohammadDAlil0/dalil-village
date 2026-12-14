// The visitor's language, English or Arabic, one at a time, and the one helper for every
// number and date the code shows. Plain TypeScript with no DOM access at import time, so
// `npm run check` can import it in Node.

export type Lang = 'en' | 'ar';
export const LANGS: readonly Lang[] = ['en', 'ar'];

/** Where the choice is remembered. The portfolio shares this origin's localStorage, hence the prefix. */
export const STORAGE_KEY = 'dalil-village:lang';

export const isLang = (v: unknown): v is Lang => v === 'en' || v === 'ar';
export const dirOf = (lang: Lang): 'ltr' | 'rtl' => (lang === 'ar' ? 'rtl' : 'ltr');
export const other = (lang: Lang): Lang => (lang === 'ar' ? 'en' : 'ar');

/** An element's language and its direction, set together: never guessed, never one without the other. */
export function setLang(node: HTMLElement, lang: Lang): void {
  node.lang = lang;
  node.dir = dirOf(lang);
}

/** The page's localStorage, or null where there is none or it is blocked (reading it can throw). */
export function browserStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * The language to start in: a valid `?lang=en|ar` first (it also replaces the stored choice),
 * then a valid stored choice, then English. Without storage this still works, for this visit.
 */
export function readInitialLang(search: string, storage: Storage | null): Lang {
  const asked = new URLSearchParams(search).get('lang');
  if (isLang(asked)) {
    storeLang(asked, storage);
    return asked;
  }
  try {
    const stored = storage?.getItem(STORAGE_KEY);
    if (isLang(stored)) return stored;
  } catch {
    // Storage that throws counts as no storage.
  }
  return 'en';
}

/** Remembers the choice for the next visit, if storage allows. */
export function storeLang(lang: Lang, storage: Storage | null = browserStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, lang);
  } catch {
    // Full or blocked storage: the choice lasts for this visit only.
  }
}

// Numbers and dates. Every number the code shows goes through these, so the style is decided in
// one place: Western digits (0-9) in both languages, and the Levantine month names in Arabic.

const MONTHS: Record<Lang, readonly string[]> = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ar: [
    'كانون الثاني',
    'شباط',
    'آذار',
    'نيسان',
    'أيار',
    'حزيران',
    'تموز',
    'آب',
    'أيلول',
    'تشرين الأول',
    'تشرين الثاني',
    'كانون الأول',
  ],
};

/** A number as shown on screen: Western digits in both languages. */
export function num(n: number, _lang: Lang): string {
  return String(n);
}

/** "1/3": item i of total (the dialog's page number). */
export function count(i: number, total: number, lang: Lang): string {
  return `${num(i, lang)}/${num(total, lang)}`;
}

/** An ISO date (YYYY-MM-DD) as "13 Dec 2026" or "13 كانون الأول 2026". Anything else comes back as it is. */
export function date(iso: string, lang: Lang): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  const month = m ? MONTHS[lang][Number(m[2]) - 1] : undefined;
  if (!m || !month) return iso;
  return `${num(Number(m[3]), lang)} ${month} ${num(Number(m[1]), lang)}`;
}
