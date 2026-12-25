// The bench for places in web pages: how many of the places companions are offered in a page are on a line a person can
// see, how many of the lines have one, whether a companion that is let go right at a line comes down on it, and where one
// lands that is let go anywhere over the page.
//   node desktop/tests/lines/bench.mjs [--out <folder>] [--size 3,5] [--system windows] [--kept <folder>] [<url>...]
// Without an address it takes the made-up pages in pages/. --out: a picture per page and size, with the places drawn on it
// (green: on a line, red: not; thick: free, thin: by hand, dotted: only a guess, for who is let go right at it; blue: a line
// without a place). --kept: the recorded pages are kept there
// as files, and read from there when they are there already, so other rules can be tried on the very same pages.
// --system windows: of a page with too many elements those that the app reads there.
// The rules are the app's own (rules.mjs). Not a test: check.mjs is.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchBrowser } from '../../../web/test/harness.mjs';
import { landings } from './landing.mjs';
import { counts, drawn, measure } from './measure.mjs';
import { pictureOf, record } from './page.mjs';
import { placesIn } from './rules.mjs';

const PAGES = fileURLToPath(new URL('./pages', import.meta.url));
// What is made of a page before it is looked at: its panel or dialog closed, the page scrolled.
const CLOSED = `document.body.className = 'closed'`, SCROLLED = 'document.scrollingElement.scrollTo(0, 260)';
export const MADE_UP = [['player'], ['player', 'closed', CLOSED], ['chat'], ['shop'], ['shop', 'scrolled', SCROLLED], ['article'], ['article', 'scrolled', SCROLLED], ['table'], ['table', 'plain', `document.body.className = 'plain'`], ['settings'], ['dialog'], ['dialog', 'closed', CLOSED],
  ['messages'], ['editor'], ['letter'], ['account'], ['board'], ['news'], ['covers'], ['covers', 'closed', CLOSED]]
  .map(([page, as, then]) => ({ name: as ? `${page}-${as}` : page, url: pathToFileURL(path.join(PAGES, `${page}.html`)).href, then }));

export async function recordAll(pages, { kept = null, launch = launchBrowser, system } = {}) {
  const file = p => kept && path.join(kept, `${p.name}.json`), out = [];
  let browser = null;
  try {
    for (const p of pages) {
      if (kept && fs.existsSync(file(p))) { out.push(JSON.parse(fs.readFileSync(file(p), 'utf8'))); continue; }
      browser ??= await launch();
      const page = await record(browser.cdp, p.url, { ...p, system });
      if (kept) { fs.mkdirSync(kept, { recursive: true }); fs.writeFileSync(file(p), JSON.stringify(page)); }
      out.push(page);
    }
  } finally { await browser?.close(); }
  return out;
}

// Somebody aims at a line: the feet a little above or below it, at three points along it.
const AIMED = [[0.25, -6], [0.5, 4], [0.75, -3]];

// Every page with this size of companion: its places, its lines and where somebody comes down who is let go anywhere, and
// who is let go right at a line that can be seen.
export async function judge(pages, size) {
  const places = placesIn(pages, size), out = [];
  for (const [k, page] of pages.entries()) {
    const picture = pictureOf(page), found = measure(page, picture, places[k], size), byId = new Map(found.places.map(p => [p.id, p]));
    const drops = (await landings(page, places[k], size)).filter(d => !d.on || byId.has(d.on)).map(d => ({ ...d, seen: d.on ? found.seenAt(d.x1, d.x2, d.to) : null }));
    const [left, top] = page.view;
    const at = found.lines.flatMap(l => AIMED.map(([along, off]) => ({ x: Math.round(l.x1 + (l.x2 - l.x1) * along) + left, y: l.y + off + top, line: l.y + top })));
    const aimed = (await landings(page, places[k], size, at)).map((d, i) => ({ ...d, right: d.on !== null && Math.abs(d.to - at[i].line) <= 3 }));
    const landed = drops.filter(d => d.on), far = landed.map(d => Math.abs(d.to - d.y)).sort((a, b) => a - b);
    out.push({ name: page.name, picture, found, drops, ...counts(found), aimed: [aimed.filter(d => d.right).length, aimed.length], landed: [landed.filter(d => d.seen).length, landed.length], floor: drops.length - landed.length, far: far[far.length >> 1] ?? 0 });
  }
  return out;
}

const share = ([a, b]) => `${String(a).padStart(4)} of ${String(b).padStart(4)} ${b ? `${String(Math.round(a / b * 100)).padStart(3)} %` : '    -'}`;
export function table(results) {
  const total = key => results.reduce((sum, r) => [sum[0] + r[key][0], sum[1] + r[key][1]], [0, 0]);
  const line = (name, r) => `${name.padEnd(20)} ${share(r.free)}  ${share(r.hand)}  ${share(r.guess)}  ${share(r.lines)}  ${share(r.aimed)}  ${share(r.landed)}  ${String(r.floor).padStart(5)} ${String(r.far).padStart(5)}`;
  const all = { ...Object.fromEntries(['free', 'hand', 'guess', 'lines', 'aimed', 'landed'].map(k => [k, total(k)])), floor: results.reduce((n, r) => n + r.floor, 0), far: '' };
  return [`${'page'.padEnd(20)} ${'free, on a line'.padEnd(18)} ${'by hand, on a line'.padEnd(18)} ${'guessed, on a line'.padEnd(18)} ${'lines with a place'.padEnd(18)} ${'aimed at, it sits'.padEnd(18)} ${'let go, on a line'.padEnd(18)} floor   far`,
    ...results.map(r => line(r.name, r)), line('all', all)].join('\n');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), take = name => { const k = args.indexOf(name); return k < 0 ? null : args.splice(k, 2)[1]; };
  const out = take('--out'), kept = take('--kept'), system = take('--system') ?? 'mac', sizes = (take('--size') ?? '3,5').split(',').map(Number);
  const pages = args.length ? args.map(url => ({ name: url.replace(/^\w+:\/+/, '').replace(/[^\w.-]+/g, '_').slice(0, 60), url, settle: 4000 })) : MADE_UP;
  const recorded = await recordAll(pages, { kept, system });
  for (const size of sizes) {
    const results = await judge(recorded, size);
    console.log(`size ${size}\n${table(results)}\n`);
    if (out) { fs.mkdirSync(out, { recursive: true }); for (const r of results) fs.writeFileSync(path.join(out, `${r.name}-${size}.png`), drawn(r.picture, r.found, r.drops)); }
  }
}
