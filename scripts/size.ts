// `npm run size`: gzipped size of every JS file in dist/, against the budget.
// CI runs it after the build; over budget fails the deploy.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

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
if (js > BUDGET) {
  console.error(`Over budget by ${kb(js - BUDGET)}.`);
  process.exit(1);
}
