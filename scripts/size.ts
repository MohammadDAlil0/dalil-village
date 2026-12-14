// `npm run size`: gzipped size of every JS file in dist/, against the budget, and checks on
// the built pages: each has exactly its own CSP (plugins/directory.ts), before any script, link or
// style, and the right lang and dir; directory pages are rendered; no page preloads the game;
// English pages have no Arabic script (but og:title and the switch label), and Arabic pages no
// Latin outside the allow-list and the key names, in their text or in the attributes that are
// shown or read out. CI runs it after the build; any failure fails the deploy.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { CSP, PAGES, type PagePath } from '../plugins/directory.ts';
import { dirOf } from '../src/i18n/lang.ts';
import { ar, en, SWITCH_LABEL_KEY } from '../src/i18n/strings.ts';
import { arabicIn, KEY_NAMES, latinIn } from './i18n-rules.ts';

const BUDGET = 500_000; // bytes of gzipped JS, all chunks together
const dist = new URL('../dist/', import.meta.url).pathname;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

const all = files(dist);
const rows = all
  .filter((f) => /\.(js|css|html)$/.test(f))
  .map((f) => {
    const raw = readFileSync(f);
    return { file: f.slice(dist.length), raw: raw.length, gz: gzipSync(raw, { level: 9 }).length };
  })
  .sort((a, b) => b.gz - a.gz);
const kb = (n: number) => `${(n / 1000).toFixed(1)} kB`;
for (const r of rows) console.log(`${r.file.padEnd(48)} ${kb(r.raw).padStart(10)}  gzip ${kb(r.gz).padStart(9)}`);
const js = rows.filter((r) => r.file.endsWith('.js')).reduce((s, r) => s + r.gz, 0);
const total = all.reduce((s, f) => s + statSync(f).size, 0);
console.log(`\nJS gzipped: ${kb(js)} of ${kb(BUDGET)} budget · all files raw: ${kb(total)}`);

const problems: string[] = [];
if (js > BUDGET) problems.push(`Over budget by ${kb(js - BUDGET)}.`);

// The switch label, in its own element, is the one place each page may use the other script.
const switchLabel = (lang: 'en' | 'ar') => {
  const label = lang === 'en' ? en[SWITCH_LABEL_KEY] : ar[SWITCH_LABEL_KEY].t;
  const other = lang === 'en' ? 'ar' : 'en';
  return new RegExp(`<span lang="${other}" dir="${dirOf(other)}">${label}</span>`, 'g');
};

const pages = all.filter((f) => f.endsWith('.html')).map((f) => f.slice(dist.length));
for (const path of Object.keys(PAGES)) if (!pages.includes(path)) problems.push(`${path}: missing from dist/`);
for (const path of pages) {
  const page = PAGES[path as PagePath];
  if (!page) {
    problems.push(`${path}: not in PAGES (plugins/directory.ts)`);
    continue;
  }
  const html = readFileSync(join(dist, path), 'utf8');
  // Exactly one policy, this kind of page's, before anything it governs (any attribute order, case or quotes).
  const csps = [...html.matchAll(/<meta\b[^>]*>/gi)]
    .filter((m) => /\shttp-equiv\s*=\s*["']?content-security-policy\b/i.test(m[0]))
    .map((m) => {
      const content = /\scontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[0]);
      return { index: m.index, policy: content?.[1] ?? content?.[2] };
    });
  const governed = html.search(/<(?:script|link|style)\b/i);
  if (csps.length !== 1 || csps[0]!.policy !== CSP[page.kind]) {
    problems.push(`${path}: needs exactly one CSP meta tag, with the ${page.kind} policy from plugins/directory.ts`);
  } else if (governed !== -1 && csps[0]!.index > governed) {
    problems.push(`${path}: the CSP meta tag must come before every script, link and style`);
  }
  const tag = /<html\b[^>]*>/.exec(html)?.[0] ?? '';
  if (!tag.includes(`lang="${page.lang}"`) || !tag.includes(`dir="${dirOf(page.lang)}"`)) {
    problems.push(`${path}: needs <html lang="${page.lang}" dir="${dirOf(page.lang)}">`);
  }
  // A preload on the game page shares the line with the title card's script, so the card shows
  // later on slow connections; the game's dynamic import starts the downloads (docs/ARCHITECTURE.md, Budgets).
  if (html.includes('modulepreload')) problems.push(`${path}: has a modulepreload hint (no page preloads the game: docs/ARCHITECTURE.md, Budgets)`);
  if (page.kind === 'directory' && html.includes('<!--directory-->')) {
    problems.push(`${path}: the directory was not rendered into the page`);
  }
  if (page.lang === 'en') {
    const rest = html.replace(/<meta property="og:title" content="[^"]*"\s*\/?>/g, '').replace(switchLabel('en'), '');
    const found = arabicIn(rest);
    if (found.length) problems.push(`${path}: Arabic script in an English page: ${found.slice(0, 6).join(' ')}`);
  } else {
    // The text, and the attributes a visitor sees or hears: titles, labels, alt text, the description.
    const attributes = [
      ...html.matchAll(/\s(?:title|aria-label|alt)\s*=\s*(?:"([^"]*)"|'([^']*)')|<meta name="description" content="([^"]*)"/gi),
    ];
    const text = [
      html
        .replace(switchLabel(page.lang), ' ')
        .replace(/<!--[\s\S]*?-->/g, ' ')
        .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
        .replace(/<[^>]*>/g, ' '),
      ...attributes.map((m) => m[1] ?? m[2] ?? m[3]),
    ]
      .join(' ')
      .replace(/&#?\w+;/g, ' ');
    // Key names too: each line was checked against its English (npm run check), and some name keys.
    const found = latinIn(text, KEY_NAMES);
    if (found.length) {
      problems.push(`${path}: ${found.length} Latin word(s) outside the allow-list: ${found.slice(0, 8).join(', ')}${found.length > 8 ? ' …' : ''}`);
    }
  }
}

console.log(`Pages: ${pages.length} checked (CSP, lang and dir, preload, the other script, attributes included).`);
if (problems.length) {
  console.error(`\nnpm run size: ${problems.length} problem(s)`);
  for (const p of problems) console.error(`  - ${p}`);
  process.exit(1);
}
