// Build-time pieces for Vite:
// - the plain HTML directory pages, in English (directory/index.html) and Arabic
//   (ar/directory/index.html), rendered from the same content files as the game, so they never disagree;
// - a Content-Security-Policy meta tag on every page (build only: the dev server needs inline styles);
// - the content JSON in the game's bundle without its indentation (build only).
// No page preloads the game and Phaser chunks: on a slow connection the hints share the line with the
// title card's own script and show the card later (docs/ARCHITECTURE.md, Budgets).
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import type { Content, Link, Place, Resident, Work } from '../src/content/types.ts';
import { assemble } from '../src/content/load.ts';
import { workHref } from '../src/content/links.ts';
import { date, dirOf, num, other, type Lang } from '../src/i18n/lang.ts';
import { SWITCH_LABEL_KEY, s, type StringKey } from '../src/i18n/strings.ts';
import { GITHUB_PROFILE, PORTFOLIO } from '../src/world/catalog.ts';

type PageKind = 'game' | 'directory';

/** Every HTML page of the build: its language and kind. The kind decides the CSP. */
export const PAGES = {
  'index.html': { lang: 'en', kind: 'game' },
  'directory/index.html': { lang: 'en', kind: 'directory' },
  'ar/directory/index.html': { lang: 'ar', kind: 'directory' },
} as const satisfies Record<string, { lang: Lang; kind: PageKind }>;
export type PagePath = keyof typeof PAGES;

/** The page that an HTML path such as "/ar/directory/index.html" is, if it is one of PAGES (an exact match). */
export function pageFor(path: string): { path: PagePath; lang: Lang; kind: PageKind } | undefined {
  const clean = path.replace(/^\/+/, '');
  return Object.hasOwn(PAGES, clean) ? { path: clean as PagePath, ...PAGES[clean as PagePath] } : undefined;
}

/** Each kind of page's Content-Security-Policy. `npm run size` checks that every built page has exactly its own. */
export const CSP: Record<PageKind, string> = {
  game: [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data: blob:",
    "font-src 'none'",
    "connect-src 'self'",
    "media-src 'self' data: blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
  ].join('; '),
  directory: ["default-src 'none'", "style-src 'self'", "img-src 'self' data:", "base-uri 'self'", "form-action 'none'"].join('; '),
};

/** From a directory page: the game in the same language, and the other language's directory. */
const LINKS: Record<Lang, { game: string; other: string }> = {
  en: { game: '../?lang=en', other: '../ar/directory/' },
  ar: { game: '../../?lang=ar', other: '../../directory/' },
};

const esc = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** A UI string as HTML: its text escaped, and each {name} replaced by vars.name, which is HTML already. */
function html(lang: Lang, key: StringKey, vars: Readonly<Record<string, string>> = {}): string {
  return esc(s(lang, key)).replace(/\{(\w+)\}/g, (m, name: string) => vars[name] ?? m);
}

/** A link out of the village. Every one opens an English page: in Arabic, link.label says so. */
function external(href: string, label: string, lang: Lang): string {
  const hreflang = lang === 'en' ? '' : ' hreflang="en"';
  return `<a href="${esc(href)}" rel="noopener noreferrer"${hreflang}>${esc(s(lang, 'link.label', { label }))} ${esc(s(lang, 'link.arrow'))}</a>`;
}

function links(list: Link[] | undefined, lang: Lang): string {
  if (!list?.length) return '';
  return `<p class="links" dir="${dirOf(lang)}">${list.map((l) => external(l.href, l.label, lang)).join(' ')}</p>`;
}

function pages(list: string[] | undefined, lang: Lang): string {
  return (list ?? []).map((p) => `<p dir="${dirOf(lang)}">${esc(p)}</p>`).join('\n');
}

function resident(r: Resident, lang: Lang): string {
  return `<article class="entry" id="${esc(r.id)}">
<h3>${esc(r.name)} <span class="role">${esc(r.role)}</span></h3>
${pages(r.pages, lang)}
${links(r.links, lang)}
</article>`;
}

function place(p: Place, work: Map<string, Work>, lang: Lang): string {
  const d = dirOf(lang);
  const w = p.work ? work.get(p.work) : undefined;
  if (w) {
    const meta = html(lang, 'dir.workMeta', {
      status: esc(s(lang, `status.${w.status}`)),
      period: esc(w.period),
      place: esc(p.name),
    });
    return `<article class="entry work" id="${esc(p.id)}">
<h3>${esc(w.title)}</h3>
<p class="meta" dir="${d}"><span class="dot dot-${esc(w.status)}" aria-hidden="true"></span>${meta}</p>
<p dir="${d}">${esc(w.summary)}</p>
<p dir="${d}" class="flavor">${esc(w.flavor)}</p>
<p class="links" dir="${d}">${external(workHref(w.slug), s(lang, 'dir.openCase'), lang)}</p>
</article>`;
  }
  if (!p.pages?.length) return '';
  return `<article class="entry" id="${esc(p.id)}">
<h3>${esc(p.name)}</h3>
${pages(p.pages, lang)}
${links(p.links, lang)}
</article>`;
}

/** The directory page's body in one language: every district, resident and place, and the construction log. */
export function renderDirectory(c: Content, lang: Lang): string {
  const d = dirOf(lang);
  const to = LINKS[lang];
  const work = new Map(c.work.map((w) => [w.slug, w]));
  const order = (p: Place) => (p.work ? (work.get(p.work)?.order ?? 99) : 0);
  const districts = c.districts
    .map((dist) => {
      const rs = c.residents.filter((r) => r.district === dist.id).map((r) => resident(r, lang));
      const ps = c.places
        .filter((p) => p.district === dist.id)
        .sort((a, b) => order(a) - order(b))
        .map((p) => place(p, work, lang))
        .filter(Boolean);
      if (!rs.length && !ps.length) return '';
      return `<section id="${esc(dist.id)}">
<h2>${esc(dist.name)}</h2>
<p class="blurb" dir="${d}">${esc(dist.blurb)}</p>
${[...ps, ...rs].join('\n')}
</section>`;
    })
    .join('\n');
  const toc = c.districts.map((dist) => `<li><a href="#${esc(dist.id)}">${esc(dist.name)}</a></li>`).join('');
  const log = c.log
    .map((e) => {
      const line = html(lang, 'dir.logLine', {
        build: `<strong>${esc(s(lang, 'dir.build', { n: num(e.build, lang) }))}</strong>`,
        date: esc(date(e.date, lang)),
        title: esc(e.title),
      });
      return `<li>${line}
<ul>${e.built.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></li>`;
    })
    .join('\n');
  const sep = esc(s(lang, 'dir.sep'));
  // The other directory, named in its own language and script (the switch's label).
  const theOther = other(lang);
  const switchLink = `<a href="${to.other}" hreflang="${theOther}" title="${esc(s(lang, 'dir.otherTitle'))}"><span lang="${theOther}" dir="${dirOf(theOther)}">${esc(s(lang, SWITCH_LABEL_KEY))}</span></a>`;
  return `<header>
<p class="kicker" dir="${d}"><a href="${to.game}">${esc(s(lang, 'dir.walk'))}</a>${sep}${switchLink}</p>
<h1>${esc(c.site.name)}</h1>
<p class="tagline" dir="${d}">${esc(c.site.tagline)}</p>
<p dir="${d}">${esc(c.site.about)} ${esc(s(lang, 'dir.intro'))}</p>
<nav aria-label="${esc(s(lang, 'dir.districts'))}"><ul class="toc">${toc}</ul></nav>
</header>
<main>
${districts}
<section id="log">
<h2>${esc(s(lang, 'dir.log'))}</h2>
<ul class="log">${log}</ul>
</section>
</main>
<footer>
<p dir="${d}"><a href="${to.game}">${esc(s(lang, 'dir.walkFooter'))}</a>${sep}${external(PORTFOLIO, s(lang, 'dir.portfolio'), lang)}${sep}${external(GITHUB_PROFILE, s(lang, 'dir.github'), lang)}${sep}${switchLink}</p>
<p class="small" dir="${d}">${esc(s(lang, 'dir.credits'))}</p>
</footer>`;
}

/** A content JSON file as the game imports it (src/content/index.ts): raw text. */
const CONTENT_JSON = /\/src\/content\/(?:ar\/)?[\w-]+\.json\?raw$/;

export function village(root: string): Plugin[] {
  const read = (file: string) => readFileSync(`${root}/src/content/${file}`, 'utf8');
  return [
    {
      // The game bundles the content files as raw text; the JSON goes in without its indentation.
      // Only the whitespace goes: the stamps stay, as the game reads { "t", "h" } like npm run check.
      name: 'dalil-compact-content',
      apply: 'build',
      enforce: 'pre',
      load: {
        filter: { id: CONTENT_JSON },
        handler(id) {
          if (!CONTENT_JSON.test(id)) return null;
          const file = id.slice(0, id.indexOf('?'));
          this.addWatchFile(file);
          const compact = JSON.stringify(JSON.parse(readFileSync(file, 'utf8')));
          return { code: `export default ${JSON.stringify(compact)}`, map: { mappings: '' }, moduleType: 'js' };
        },
      },
    },
    {
      name: 'dalil-directory',
      transformIndexHtml: {
        order: 'pre',
        handler(html, ctx) {
          const page = pageFor(ctx.path);
          if (page?.kind !== 'directory') return html;
          // A function, so a "$&" or "$'" in the content is never read as a replacement pattern.
          return html.replace('<!--directory-->', () => renderDirectory(assemble(read)[page.lang], page.lang));
        },
      },
    },
    {
      name: 'dalil-csp',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
          const page = pageFor(ctx.path);
          if (!page) throw new Error(`${ctx.path}: every page needs an entry in PAGES (plugins/directory.ts)`);
          return html.replace(
            /<meta charset="utf-8" \/>/i,
            `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP[page.kind]}" />`,
          );
        },
      },
    },
  ];
}
