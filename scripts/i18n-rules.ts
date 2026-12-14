// The language rules, as plain functions over strings: `npm run check` (scripts/check.ts, which
// also self-tests them) and the post-build checks (scripts/size.ts) both use them.
// English has no Arabic script; Arabic has no Latin outside LATIN_ALLOWED (and the key names the
// English names); Arabic uses its own punctuation and Western digits; translations are current
// (stamps) and use the glossary.
import { GLOSSARY, type Term } from '../src/content/glossary.ts';
import { normalizeArabic, stamp } from '../src/content/validate.ts';
import type { Lang } from '../src/i18n/lang.ts';
import type { Tr } from '../src/i18n/strings.ts';

/**
 * The Latin that Arabic text may keep, as whole words in this exact case: product and technology
 * names, as Arabic tech writing keeps them. Add one only if the English already uses it.
 */
export const LATIN_ALLOWED: readonly string[] = [
  'Elasticsearch',
  'Solr',
  'Python',
  'Go',
  'Vertex AI',
  'GPU',
  'LLM',
  'A/B',
  'ICPC',
  'ACPC',
  'WeCP',
  'GitHub',
  'Node.js',
  'TypeScript',
  'REST',
  'API',
  'Stone Steed',
];

/**
 * Key names, as printed on the keys. Arabic may keep one only where its English names the same key
 * (keysIn): "اضغط Q" for "Press Q". Anywhere else, a stray "A" or "S" is Latin like any other.
 */
export const KEY_NAMES: readonly string[] = ['W', 'A', 'S', 'D', 'E', 'Q', 'M', 'N', 'L', 'Shift', 'Esc', 'Enter', 'Space'];

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

/** A Latin term as a whole word: only between non-Latin characters, so "Go" doesn't let "Google" through, but "بـPython" is fine. */
const latinWord = (term: string, flags = 'gu') =>
  new RegExp(`(?<![\\p{Script=Latin}\\p{N}])${escapeRe(term)}(?![\\p{Script=Latin}\\p{N}])`, flags);

// Longest first, so a name that holds a shorter one goes as a whole.
const ALLOWED = [...LATIN_ALLOWED].sort((a, b) => b.length - a.length).map((t) => latinWord(t));
const KEYS = new Map(KEY_NAMES.map((k) => [k, latinWord(k)]));

/**
 * The key names an English string names, each standing alone ("Press Q", "[Esc]", "E: next"). None of these is a
 * key: "A/B"; an "A" before a lowercase word, the article (but "Press A to walk" names the key); a capital in an
 * abbreviation ("B.S.", "E.g.").
 */
export function keysIn(en: string): string[] {
  const text = en
    .replace(/\bA\/B\b/g, ' ')
    .replace(/(?<!\b(?:[Pp]ress|[Hh]old|[Tt]ap)\s+)(?<![\p{L}\p{N}])A(?=\s+\p{Ll})/gu, ' ')
    .replace(/(?<=\.)\p{Lu}(?=\.)|\b\p{Lu}(?=\.\p{L}\.)/gu, ' ');
  return KEY_NAMES.filter((k) => latinWord(k, 'u').test(text));
}

/** The words in English text that hold Arabic script (rule 2). */
export function arabicIn(text: string): string[] {
  return unique([...text.matchAll(/\S*\p{Script_Extensions=Arabic}\S*/gu)].map((m) => m[0]));
}

/** The Latin words in Arabic text outside LATIN_ALLOWED and the given key names (rule 3). {placeholders} don't count. */
export function latinIn(text: string, keys: readonly string[] = []): string[] {
  let t = text.replace(/\{\w+\}/g, ' ');
  for (const re of ALLOWED) t = t.replace(re, ' ');
  for (const k of keys) t = t.replace(KEYS.get(k) ?? latinWord(k), ' ');
  return unique([...t.matchAll(/\p{Script=Latin}[\p{Script=Latin}\p{N}.'’/-]*/gu)].map((m) => m[0]));
}

const ARABIC_MARKS: readonly [string, string][] = [
  ['?', '؟'],
  [',', '،'],
  [';', '؛'],
  ['"', '« »'],
  ['“', '« »'],
  ['”', '« »'],
  ["'", '« »'],
  ['‘', '« »'],
  ['’', '« »'],
  ['‚', '« »'],
  ['„', '« »'],
];

/** Rule 6: Arabic-Indic digits anywhere; in Arabic, the Latin ? , ; and quotes, double or single. */
export function wrongMarks(text: string, lang: Lang): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(/[٠-٩۰-۹]/g)) out.push(`the digit "${m[0]}" (use 0-9)`);
  if (lang === 'ar') for (const [mark, use] of ARABIC_MARKS) if (text.includes(mark)) out.push(`"${mark}" (use ${use})`);
  return unique(out);
}

/** An English glossary form as a pattern: whole words, space or hyphen alike, {n} a number; any case, unless proper. */
function englishPattern(form: string, proper = false): RegExp {
  const body = escapeRe(form)
    .replace(/\\\{n\\\}/g, '(?<n>\\d+|\\{\\w+\\})')
    .replace(/'/g, "['’]")
    .replace(/ |-/g, '[\\s-]+');
  return new RegExp(`(?<![\\p{L}\\p{N}])${body}(?![\\p{L}\\p{N}])`, proper ? 'gu' : 'giu');
}

/** True if normalized Arabic text holds the form, also after ل (لل for ال: للأرشيف holds الأرشيف). */
function holds(text: string, form: string): boolean {
  return text.includes(form) || (form.startsWith('ال') && text.includes(`لل${form.slice(2)}`));
}

/**
 * Rule 7: the glossary terms the English uses whose Arabic form the Arabic lacks. Longer terms
 * win where they overlap ("Portfolio Keeper" before "portfolio"). Diacritics are ignored.
 */
export function glossaryMisses(en: string, ar: string, glossary: readonly Term[] = GLOSSARY): string[] {
  const forms = glossary
    .flatMap((term) => [term.en, ...(term.enAlso ?? [])].map((form) => ({ form, term })))
    .sort((a, b) => b.form.length - a.form.length);
  const arabic = normalizeArabic(ar);
  const out: string[] = [];
  // Placeholders are not words ({directory} is a link filled in later), except {n}, a number.
  let rest = en.replace(/\{(?!n\})\w+\}/g, (x) => ' '.repeat(x.length));
  for (const { form, term } of forms) {
    const re = englishPattern(form, term.proper);
    for (const m of rest.matchAll(re)) {
      const n = m.groups?.n ?? '';
      const wanted = [term.ar, ...(term.arAlso ?? [])].map((a) => normalizeArabic(a.replace('{n}', n)));
      if (!wanted.some((w) => holds(arabic, w))) out.push(`"${m[0]}" needs ${term.ar.replace('{n}', n)}`);
    }
    rest = rest.replace(re, (x) => ' '.repeat(x.length));
  }
  return unique(out);
}

/** The {placeholders} and [Key] marks of a string, sorted, for comparing the two languages. */
export function marks(text: string): string {
  return [...text.matchAll(/\{\w+\}|\[[^\]]+\]/g)].map((m) => m[0]).sort().join(' ');
}

/**
 * Every rule for one translated string (rules 1, 3, 5, 6 and 7, and matching placeholders). Key
 * names count as Latin unless the English names the same key. The switch label is exempt from
 * the script and glossary rules: it names the other language in its own script.
 */
export function translationProblems(where: string, en: string, ar: Tr | undefined, switchLabel = false): string[] {
  if (!ar) return [`${where}: missing translation`];
  const out: string[] = [];
  if (!ar.t.trim()) out.push(`${where}: empty translation`);
  if (ar.h !== stamp(en)) out.push(`${where}: stale translation (the English changed: translate it again and set "h": "${stamp(en)}")`);
  if (marks(ar.t) !== marks(en)) out.push(`${where}: placeholders or keys differ from the English (${marks(en) || 'none'})`);
  for (const m of wrongMarks(ar.t, 'ar')) out.push(`${where}: ${m}`);
  if (!switchLabel) {
    for (const w of latinIn(ar.t, keysIn(en))) {
      out.push(`${where}: Latin "${w}" in Arabic text (only LATIN_ALLOWED, scripts/i18n-rules.ts, and the keys the English names)`);
    }
    for (const g of glossaryMisses(en, ar.t)) out.push(`${where}: glossary: ${g}`);
  }
  return out;
}

/** Rule 1 for the UI strings: keys missing from either table. (tsc catches this too.) */
export function missingKeys(en: Readonly<Record<string, string>>, ar: Readonly<Record<string, Tr | undefined>>): string[] {
  return [
    ...Object.keys(en).filter((k) => !ar[k]).map((k) => `strings: "${k}" has no Arabic`),
    ...Object.keys(ar).filter((k) => !(k in en)).map((k) => `strings: "${k}" is in the Arabic table only`),
  ];
}

function unique(list: string[]): string[] {
  return [...new Set(list)];
}
