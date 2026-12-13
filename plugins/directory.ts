// Build-time pieces for Vite:
// - the plain HTML directory page (directory/index.html), rendered from the same
//   content files as the game, so the two never disagree;
// - a Content-Security-Policy meta tag on every page (build only: the dev server needs inline styles).
import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import type { Content, Link, Place, Resident, Work } from '../src/content/types.ts';
import { STATUS } from '../src/world/catalog.ts';
import { workHref } from '../src/content/links.ts';

const GAME_CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "media-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');
const DIRECTORY_CSP = ["default-src 'none'", "style-src 'self'", "img-src 'self' data:", "base-uri 'self'", "form-action 'none'"].join('; ');

function load(root: string): Content {
  const json = (n: string) => JSON.parse(readFileSync(`${root}/src/content/${n}`, 'utf8'));
  return {
    site: json('site.json'),
    map: [],
    legend: json('legend.json'),
    districts: json('districts.json'),
    residents: json('residents.json'),
    places: json('places.json'),
    work: json('work.json'),
    log: json('log.json'),
  };
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

function links(list: Link[] | undefined): string {
  if (!list?.length) return '';
  return `<p class="links">${list
    .map((l) => `<a href="${esc(l.href)}" rel="noopener noreferrer">${esc(l.label)} ↗</a>`)
    .join(' ')}</p>`;
}

function pages(list: string[] | undefined): string {
  return (list ?? []).map((p) => `<p dir="auto">${esc(p)}</p>`).join('\n');
}

function resident(r: Resident): string {
  return `<article class="entry" id="${esc(r.id)}">
<h3>${esc(r.name)} <span class="role">${esc(r.role)}</span></h3>
${pages(r.pages)}
${links(r.links)}
</article>`;
}

function place(p: Place, work: Map<string, Work>): string {
  const w = p.work ? work.get(p.work) : undefined;
  if (w) {
    const st = STATUS[w.status];
    return `<article class="entry work" id="${esc(p.id)}">
<h3>${esc(w.title)}</h3>
<p class="meta"><span class="dot dot-${esc(w.status)}" aria-hidden="true"></span>${esc(st.label)} · ${esc(w.period)} · ${esc(p.name)}</p>
<p dir="auto">${esc(w.summary)}</p>
<p dir="auto" class="flavor">${esc(w.flavor)}</p>
<p class="links"><a href="${esc(workHref(w.slug))}" rel="noopener noreferrer">Open the case study ↗</a></p>
</article>`;
  }
  if (!p.pages?.length) return '';
  return `<article class="entry" id="${esc(p.id)}">
<h3>${esc(p.name)}</h3>
${pages(p.pages)}
${links(p.links)}
</article>`;
}

export function renderDirectory(c: Content): string {
  const work = new Map(c.work.map((w) => [w.slug, w]));
  const order = (p: Place) => (p.work ? (work.get(p.work)?.order ?? 99) : 0);
  const districts = c.districts
    .map((d) => {
      const rs = c.residents.filter((r) => r.district === d.id).map(resident);
      const ps = c.places
        .filter((p) => p.district === d.id)
        .sort((a, b) => order(a) - order(b))
        .map((p) => place(p, work))
        .filter(Boolean);
      if (!rs.length && !ps.length) return '';
      return `<section id="${esc(d.id)}">
<h2>${esc(d.name)}</h2>
<p class="blurb" dir="auto">${esc(d.blurb)}</p>
${[...ps, ...rs].join('\n')}
</section>`;
    })
    .join('\n');
  const toc = c.districts.map((d) => `<li><a href="#${esc(d.id)}">${esc(d.name)}</a></li>`).join('');
  const log = c.log
    .map(
      (e) => `<li><strong>Sunday ${e.sunday}</strong> (${esc(e.date)}): ${esc(e.title)}
<ul>${e.built.map((b) => `<li>${esc(b)}</li>`).join('')}</ul></li>`,
    )
    .join('\n');
  return `<header>
<p class="kicker"><a href="../">← Walk the village</a></p>
<h1>${esc(c.site.name)} · <span lang="ar" dir="rtl">${esc(c.site.nameAr)}</span></h1>
<p class="tagline">${esc(c.site.tagline)}</p>
<p>${esc(c.site.about)} This page lists every resident and place in plain text, with the same links.</p>
<nav aria-label="Districts"><ul class="toc">${toc}</ul></nav>
</header>
<main>
${districts}
<section id="log">
<h2>Construction log</h2>
<ul class="log">${log}</ul>
</section>
</main>
<footer>
<p><a href="../">Walk the village</a> · <a href="https://mohammaddalil0.github.io/" rel="noopener noreferrer">Mohammad's portfolio ↗</a> · <a href="https://github.com/MohammadDAlil0" rel="noopener noreferrer">GitHub ↗</a></p>
<p class="small">Built in code by Claude, with Mohammad. All art and words are original.</p>
</footer>`;
}

export function village(root: string): Plugin[] {
  let base = '/';
  return [
    {
      name: 'dalil-directory',
      transformIndexHtml: {
        order: 'pre',
        handler(html, ctx) {
          if (!ctx.path.endsWith('directory/index.html')) return html;
          return html.replace('<!--directory-->', renderDirectory(load(root)));
        },
      },
    },
    {
      name: 'dalil-csp',
      apply: 'build',
      transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
          const policy = ctx.path.endsWith('directory/index.html') ? DIRECTORY_CSP : GAME_CSP;
          return html.replace(
            /<meta charset="utf-8" \/>/i,
            `<meta charset="utf-8" />\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />`,
          );
        },
      },
    },
    {
      // The game page loads the game and Phaser with a dynamic import (after the title card
      // is up); these hints start those downloads at once, alongside the page's own script.
      name: 'dalil-preload-phaser',
      apply: 'build',
      configResolved(config) {
        base = config.base;
      },
      transformIndexHtml: {
        order: 'post',
        handler(html, ctx) {
          if (ctx.path.endsWith('directory/index.html') || !ctx.bundle) return html;
          const chunks = Object.values(ctx.bundle).filter((c) => c.type === 'chunk' && (c.name === 'boot' || c.name === 'phaser'));
          return {
            html,
            tags: chunks.map((c) => ({
              tag: 'link',
              attrs: { rel: 'modulepreload', crossorigin: true, href: base + c.fileName },
              injectTo: 'head' as const,
            })),
          };
        },
      },
    },
  ];
}
