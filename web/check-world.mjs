// Checks the page world (web/page-world.js) on the fixture pages in web/test/world/ in headless
// Chrome: what it finds and what it leaves out, scrolling, scroll boxes, sticky and fixed bars, a page
// that swaps its content, stable ids, the time a snapshot takes and teardown. Then it lets the
// companions live on every page for a while (no console errors allowed) and saves screenshots,
// desktop and phone, with the world's snapshot drawn over the page. Every page is served with a
// strict Content-Security-Policy, so an inline style anywhere would show up as an error.
// No packages: the Chrome DevTools Protocol over Node's own WebSocket.
//
//   node web/check-world.mjs                     every page; screenshots in a temporary folder
//   node web/check-world.mjs --out <folder>      screenshots there
//   node web/check-world.mjs --only article,sticky
//   node web/check-world.mjs --only glyphs     companions on headings and line ends change no text pixel
//   node web/check-world.mjs --only redraw     lines the page draws anew are kept, with whoever is on them
//   node web/check-world.mjs --only forms      forms whose fields are named like the DOM's own properties
//
// Set CHROME to the browser's path if it isn't found on its own.
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { sleep, serve, launchBrowser, openTarget } from './test/harness.mjs';
import { decodePng } from './test/png.mjs';
import { redrawChecks } from './test/redraw.js';
import { formChecks, nameChecks } from './test/forms.js';

const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const ONLY = arg('--only')?.split(',');
const OUT = path.resolve(arg('--out') || path.join(os.tmpdir(), 'companions-check-world'));
const LIVE = 9000;                 // ms the companions live on each page before its last screenshot
const PARALLEL = 4;
const CSP = "default-src 'self'";  // a strict site: no inline scripts or styles, nothing from elsewhere
const SIZES = {
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  phone: { width: 390, height: 844, deviceScaleFactor: 3, mobile: true },
  tall: { width: 1280, height: 1400, deviceScaleFactor: 1, mobile: false },
  retina: { width: 1280, height: 800, deviceScaleFactor: 2, mobile: false },
};

// ---------- helpers inside the page ----------
// window.__t: the world's snapshot, surfaces by element, rectangles, frames, and checks every
// snapshot must pass.
const HELPERS = String.raw`(async () => {
  const { env } = await import('/engine/core.js');
  const el = x => (typeof x === 'string' ? document.querySelector(x) : x);
  window.__t = {
    snap: () => __world.world.snapshot(),
    id: x => __world.world.idOf(el(x)),
    of: x => { const id = __world.world.idOf(el(x)); return __world.world.snapshot().surfaces.filter(s => s.id.startsWith(id + ':')); },
    has: (x, suffix) => __t.of(x).some(s => s.id.endsWith(suffix)),
    rect: x => { const r = el(x).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; },
    inner: x => { const e = el(x), r = e.getBoundingClientRect(); return { l: r.left + e.clientLeft, t: r.top + e.clientTop, r: r.left + e.clientLeft + e.clientWidth, b: r.top + e.clientTop + e.clientHeight }; },
    frames: (n = 2) => new Promise(res => { const step = () => (n-- <= 0 ? res() : requestAnimationFrame(step)); requestAnimationFrame(step); }),
    sleep: ms => new Promise(r => setTimeout(r, ms)),
    S: () => env.S,
    // Waits until cond() holds (spots that a hit test hides or shows are checked every few seconds).
    until: async (cond, ms) => { for (const end = Date.now() + ms; Date.now() < end; await __t.sleep(100)) if (cond()) return true; return cond(); },
    // A surface lying inside a rectangle (its line within it, not just touching its top).
    inside: (s, r) => s.x2 > r.l + 1 && s.x1 < r.r - 1 && s.y > r.t + 1 && s.y < r.b,
    invariants() {
      const s = __t.snap(), v = s.viewport, bad = [], ids = new Set(), zs = new Set(s.occluders.map(o => o.id));
      if (!(v.width > 0 && v.height > 0) || !s.floor) bad.push('no viewport or floor');
      for (const x of s.surfaces) {
        if (ids.has(x.id)) bad.push('duplicate id ' + x.id);
        ids.add(x.id);
        if (![x.x1, x.x2, x.y].every(Number.isFinite) || !(x.x2 > x.x1)) bad.push('bad geometry ' + x.id);
        if (x.x1 < -0.5 || x.x2 > v.width + 0.5 || x.y < 0 || x.y > s.floor.y + 0.5) bad.push('outside the visible area ' + x.id);
        if (!zs.has(x.ownerId)) bad.push('owner without z ' + x.id);
        if (x.kind !== 'pill' && !(x.room >= 7 * Math.min(env.S, x.scale ?? env.S) - 0.5)) bad.push('no room for a body ' + x.id);
        if (x.y - (x.room || 0) < -0.5) bad.push('room above the screen ' + x.id);
        if (x.kind === 'text' && (!x.at || x.x2 - x.x1 > 48 * Math.min(env.S, x.scale ?? env.S) + 0.5)) bad.push('a line end that is not a short seat at its word ' + x.id);
      }
      for (const o of s.occluders) if (![o.l, o.t, o.r, o.b, o.z].every(Number.isFinite)) bad.push('bad occluder ' + o.id);
      return bad;
    },
  };
})()`;

// ---------- the checks, page by page ----------
// Each runs in the page (desktop unless `phone` is passed) and returns a list of problems.
const CASES = {
  async article(t) {
    const bad = await t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      const title = __t.rect('#title'), top = __t.of('#title').find(s => s.id.endsWith(':h'));
      ok(top && top.y > title.t && top.y < title.t + 16 && top.x1 >= title.l - 1, 'the h1 has a top edge on its text');
      // (Its first line ends at a <br>: where a line wraps, and so the room after it, depends on the font.)
      ok(__t.has('#title', ':t0'), 'the h1 has a seat at the end of its line');
      // The seat starts right after the last word and is only as long as the widest companion needs:
      // companions sit at that end (at), never somewhere along the empty rest of the line.
      const seat = __t.of('#title').find(s => s.id.endsWith(':t0')), words = document.createRange();
      words.selectNodeContents(document.querySelector('#title'));
      const rects = [...words.getClientRects()], first = Math.min(...rects.map(q => q.top));   // its first line
      const end = Math.max(...rects.filter(q => q.top < first + 4).map(q => q.right)), s = Math.min(__t.S(), seat?.scale ?? __t.S());
      ok(seat && seat.at === 'x1' && seat.x1 - end >= 0 && seat.x1 - end < 6 && seat.x2 - seat.x1 <= 48 * s + 0.5,
        `the h1's seat starts at its last word and is short (${seat && [seat.at, Math.round(seat.x1 - end), Math.round(seat.x2 - seat.x1)]})`);
      ok([...document.querySelectorAll('#list li')].filter(li => __t.has(li, ':t0')).length >= 3, 'short list items have line ends');
      ok(__t.has('#p-ragged', ':t0') && !__t.has('#p-ragged', ':t1'), 'a short line has a seat, the long line under it none');
      // Scrolling moves surfaces with the page...
      const item = document.querySelector('#list li'), y0 = __t.of(item).find(s => s.id.endsWith(':t0'))?.y;
      scrollBy(0, 60); await __t.frames(3);
      const moved = __t.of(item).find(s => s.id.endsWith(':t0'));
      ok(y0 != null && moved && Math.abs(moved.y - (y0 - 60)) < 1.5, `scrolling moves surfaces (${y0} -> ${moved?.y})`);
      // ...and drops them when there is no room left under the top of the screen.
      scrollTo(0, scrollY + __t.rect('#title').t - 4); await __t.frames(3);
      ok(!__t.has('#title', ':h') && !__t.has('#title', ':t0'), 'the h1 scrolled to the top has no seat on its first line');
      // Further down: the image's top, and nothing inside the code block.
      document.querySelector('#figure-img').scrollIntoView({ block: 'center' }); await __t.frames(3);
      const img = __t.rect('#figure-img'), itop = __t.of('#figure-img').find(s => s.id.endsWith(':top'));
      ok(itop && Math.abs(itop.y - img.t) < 1, 'the image has a top edge');
      document.querySelector('#code').scrollIntoView({ block: 'center' }); await __t.frames(3);
      const code = __t.rect('#code');
      ok(!__t.snap().surfaces.some(s => __t.inside(s, code)), 'no seats inside the code block');
      // The same elements keep their ids when the page is discovered again.
      const before = __t.snap().surfaces.map(s => s.id).sort().join(), scans = __world.world.stats().scans;
      document.body.append(document.createElement('div'));
      await __t.sleep(900); await __t.frames(2);
      const after = __t.snap().surfaces.map(s => s.id).sort().join();
      ok(__world.world.stats().scans > scans, 'a change to the page discovers it again');
      ok(before === after, 'ids stay the same across a rediscovery');
      scrollTo(0, 0); await __t.frames(3);
      // A page that rewrites its heading into more lines: it has its spots again, one seat per line, also
      // when somebody asks for spots after the change and before it's discovered.
      const text = part => [document.createElement('br'), part];
      document.querySelector('#title').replaceChildren('How long ago', ...text('the river'), ...text('learned to read'));
      await null; __world.world.snapshot();
      ok(await __t.until(() => [':h', ':t0', ':t1', ':t2'].every(spot => __t.has('#title', spot)), 4000),
        `a heading rewritten into more lines has its spots again (${__t.of('#title').map(s => s.id)})`);
      return bad;
    });
    return bad;
  },
  async sticky(t) {
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      const bar = __t.rect('#cookies');
      ok(Math.abs(__t.snap().floor.y - bar.t) < 1, `the floor is the bottom bar's top (${__t.snap().floor.y} vs ${bar.t})`);
      scrollTo(0, 700); await __t.frames(3);
      const head = __t.rect('#sticky'), bubble = __t.rect('#bubble'), snap = __t.snap();
      ok(snap.surfaces.length > 0, 'there are surfaces below the sticky header');
      for (const s of snap.surfaces) {
        ok(s.y - s.room >= head.b - 0.5, `no room reaches under the sticky header (${s.id})`);
        ok(!(s.x2 > bubble.l && s.x1 < bubble.r && s.y > bubble.t && s.y - 28 < bubble.b), `nothing under the chat button (${s.id})`);
      }
      scrollTo(0, 0); await __t.frames(2);
      return bad;
    });
  },
  async scroller(t) {
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      const items = [...document.querySelectorAll('#box .item')];
      const inBox = () => {
        const box = __t.inner('#box');
        return items.flatMap(i => __t.of(i).concat([...i.querySelectorAll('*')].flatMap(c => __t.of(c))))
          .every(s => s.x1 >= box.l - 0.5 && s.x2 <= box.r + 0.5 && s.y <= box.b && s.y - s.room >= box.t - 0.5);
      };
      const seats = item => __t.of(item).length + [...item.querySelectorAll('*')].reduce((n, c) => n + __t.of(c).length, 0);
      ok(seats(items[0]) > 0, 'the first item in the scroll box has seats');
      ok(inBox(), 'seats in the scroll box stay inside it');
      document.querySelector('#box').scrollTop = 420;
      await __t.sleep(800); await __t.frames(3);
      ok(seats(items[0]) === 0, 'an item scrolled out of the box has no seats');
      ok(items.slice(2).some(i => seats(i) > 0), 'items scrolled into the box have seats');
      ok(inBox(), 'after scrolling, seats stay inside the box');
      document.querySelector('#carousel').scrollLeft = 120; await __t.frames(3);
      const car = __t.inner('#carousel'), slides = [...document.querySelectorAll('#carousel .item')];
      ok(__t.of('#slide-1').length === 0, 'a slide cut off on the left has no seats');
      ok(slides.flatMap(s => __t.of(s)).every(s => s.x1 >= car.l - 0.5 && s.x2 <= car.r + 0.5), 'slide seats stay inside the row');
      return bad;
    });
  },
  async search(t) {
    return t.eval(async (phone) => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      ok(__t.has('#search', ':top'), 'the search field has a top edge');
      ok(__t.has('#search', ':top:inR'), 'the round search field has an inside to lean in');
      if (!phone) ok(__t.has('#searchbox', ':top'), 'a role=searchbox has a top edge');
      ok(__t.of('#plain').length === 0, 'a plain text field has no seats');
      const field = document.querySelector('#search');
      field.focus(); await __t.frames(2);
      ok(!__t.has('#search', ':top:inR'), 'no leaning inside while the field has the focus');
      field.blur(); field.value = 'river'; await __t.frames(2);
      ok(!__t.has('#search', ':top:inR'), 'no leaning inside while there is text in it');
      field.value = ''; await __t.frames(2);
      ok(__t.has('#search', ':top:inR'), 'the inside comes back when the field is empty again');
      // A search field of the page's own making, with what it holds as its value.
      const own = document.querySelector('#searchbox'), { scans } = __world.world.stats();
      own.className = 'pill-search'; own.textContent = '';
      await __t.until(() => __world.world.stats().scans > scans, 2000); await __t.frames(2);
      ok(__t.has('#searchbox', ':top:inR'), "a round search field of the page's own has an inside to lean in");
      for (const value of [7, 'seven']) { own.value = value; await __t.frames(2); ok(!__t.has('#searchbox', ':top:inR'), `no leaning inside while its value is ${JSON.stringify(value)}`); }
      Object.defineProperty(own, 'value', { get() { throw new Error('Not while somebody writes'); } });
      own.focus(); await __t.frames(2);
      ok(!__t.has('#searchbox', ':top:inR'), 'no leaning inside while it has the focus, whatever its value says');
      return bad;
    }, t.phone);
  },
  async cards(t) {
    if (t.phone) return [];
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      for (const n of [1, 2, 3]) ok(__t.has('#card-' + n, ':top'), `card ${n} (first row) has a top edge`);
      for (const n of [4, 5, 6]) ok(!__t.has('#card-' + n, ':top'), `card ${n} (second row) has none: a body would cover the card above`);
      ok([1, 2, 3, 4, 5, 6].filter(n => [...document.querySelectorAll(`#card-${n} *`)].some(c => __t.of(c).length)).length >= 4, 'card titles and text have seats');
      return bad;
    });
  },
  async editor(t) {
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      const snap = __t.snap();
      for (const sel of ['#editable', '#textarea', '#code']) {
        const r = __t.rect(sel);
        if (r.b < 0 || r.t > snap.viewport.height) continue;
        ok(!snap.surfaces.some(s => __t.inside(s, r)), `no seats inside ${sel}`);
        ok(__t.of(sel).length === 0, `${sel} itself has no seats`);
        ok(snap.occluders.some(o => Math.abs(o.l - r.l) < 1 && Math.abs(o.t - Math.max(0, r.t)) < 1), `${sel} is not to be covered`);
      }
      return bad;
    });
  },
  async iframe(t) {
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      const r = __t.rect('#frame'), snap = __t.snap();
      ok(!snap.surfaces.some(s => __t.inside(s, r)), 'nothing inside the frame');
      ok(snap.occluders.some(o => Math.abs(o.l - r.l) < 1 && Math.abs(o.t - r.t) < 1 && Math.abs(o.b - Math.min(r.b, snap.viewport.height)) < 1), 'the frame is not to be covered');
      return bad;
    });
  },
  async dark(t) {
    if (t.phone) return [];
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      ok(__t.has('#panel-1', ':top') && __t.has('#panel-2', ':top'), 'panels a little lighter than a dark page have top edges');
      ok(!__t.has('#panel-plain', ':top'), 'a panel without a background has none');
      const v = __t.snap().viewport;
      ok(!__t.snap().occluders.some(o => (o.r - o.l) * (o.b - o.t) > 0.8 * v.width * v.height), 'the fixed backdrop behind the page covers nothing');
      ok([...document.querySelectorAll('#panel-1 *')].some(c => __t.of(c).length), 'text in a dark panel has seats');
      return bad;
    });
  },
  async spa(t) {
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      ok(document.documentElement.dataset.swapped !== 'yes', 'the old content is still there at the start');
      if (bad.length) return bad;
      const old = [__t.id('#loading'), __t.id('#wait')];
      ok(old.some(id => __t.snap().surfaces.some(s => s.id.startsWith(id + ':'))), 'the old content has surfaces');
      for (let i = 0; i < 60 && document.documentElement.dataset.swapped !== 'yes'; i++) await __t.sleep(100);
      ok(document.documentElement.dataset.swapped === 'yes', 'the page swapped its content');
      await __t.sleep(900); await __t.frames(2);
      const snap = __t.snap();
      ok(!snap.surfaces.some(s => old.some(id => s.id.startsWith(id + ':'))), 'nothing is left of the old content');
      ok(['#tile-1', '#tile-2', '#tile-3'].filter(sel => __t.has(sel, ':top')).length >= 2 || __t.has('#tile-1', ':top'), 'the new content has surfaces');
      return bad;
    });
  },
  async portfolio(t) {
    return t.eval(async (phone) => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      const snap = __t.snap(), v = snap.viewport;
      ok(__t.has('#name', ':h'), 'the name has a top edge');
      ok(__t.has('#tile-apps', ':top'), 'the first tile has a top edge');
      if (!phone) ok(__t.has('#tile-github', ':top') && __t.has('#tile-linkedin', ':top'), 'every tile has a top edge');
      ok(!snap.occluders.some(o => (o.r - o.l) * (o.b - o.t) > 0.8 * v.width * v.height), 'the full-screen decoration behind the page covers nothing');
      if (!phone) ok(__t.of('#current-title').length > 0, 'the small title above the projects has seats');
      return bad;
    }, t.phone);
  },
  async blog(t) {
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      ok(__t.has('#title', ':h'), 'the post title has a top edge');
      document.querySelector('#float').scrollIntoView({ block: 'center' }); await __t.frames(3);
      const f = __t.rect('#float img');
      ok(!__t.snap().surfaces.some(s => s.x2 > f.l + 1 && s.x1 < f.r - 1 && s.y > f.t + 1 && s.y < f.b + 4), 'no seats over the floated image');
      scrollTo(0, 0); await __t.frames(2);
      return bad;
    });
  },
  async docs(t) {
    return t.eval(async (phone) => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      ok(__t.has('#search', ':top:inR'), 'the search field in the fixed bar has an inside to lean in');
      scrollTo(0, 260); await __t.frames(3);
      const bar = __t.rect('#bar'), search = __t.id('#search');
      for (const s of __t.snap().surfaces) {
        if (s.id.startsWith(search + ':')) continue;
        ok(s.y - s.room >= bar.b - 0.5, `nothing reaches under the fixed bar (${s.id})`);
      }
      if (!phone) ok([...document.querySelectorAll('#side a')].some(a => __t.of(a).length), 'links in the fixed sidebar have seats');
      scrollTo(0, 0); await __t.frames(2);
      return bad;
    }, t.phone);
  },
  async hints(t) {
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      ok(__t.has('#hinted', ':top'), 'an element marked data-companions-surface has a top edge');
      const ignored = __t.rect('#ignored'), snap = __t.snap();
      ok(!snap.surfaces.some(s => __t.inside(s, ignored)) && !__t.has('#ignored', ':top'), 'nothing in a data-companions-ignore part');
      for (const sel of ['#hidden-attr', '#display-none', '#visibility-hidden', '#opacity-zero', '#aria-hidden']) ok(__t.of(sel).length === 0, `nothing on ${sel}`);
      const inner = document.querySelector('#open-card').shadowRoot.querySelector('h3');
      ok(__t.of(inner).length > 0, 'a heading inside an open shadow root has seats');
      const closed = __t.rect('#closed-card');
      ok(!snap.surfaces.some(s => __t.inside(s, closed)), 'nothing inside a closed shadow root');
      // A modal dialog dims the page: only the dialog itself is left to stand on.
      const dialog = document.querySelector('#dialog'), before = __t.snap().surfaces.map(s => s.id);
      dialog.showModal(); await __t.sleep(1500); await __t.frames(2);
      const d = __t.rect(dialog), open = __t.snap().surfaces;
      ok(open.every(s => s.x1 >= d.l - 1 && s.x2 <= d.r + 1 && s.y >= d.t - 1 && s.y <= d.b), 'with a modal dialog open, only the dialog has surfaces');
      dialog.close();
      let back = false;
      for (let i = 0; i < 30 && !back; i++) { await __t.sleep(100); const now = new Set(__t.snap().surfaces.map(s => s.id)); back = before.every(id => now.has(id)); }
      ok(back, 'the page has its surfaces back when the dialog closes');
      // Two marked ones side by side are one line to stand on: between them nobody falls through.
      const line = document.createElement('div'), pair = [0, 1].map(() => document.createElement('div')), style = (el, all) => { for (const [k, v] of Object.entries(all)) el.style.setProperty(k, v); };
      style(line, { display: 'flex', margin: '120px 0' });
      for (const el of pair) { el.setAttribute('data-companions-surface', ''); style(el, { width: '140px', height: '4px' }); line.append(el); }
      document.querySelector('#content').append(line); line.scrollIntoView({ block: 'center' });
      const tops = () => pair.map(el => __t.of(el).find(s => s.id.endsWith(':top')));
      for (let i = 0; i < 40 && !tops().every(Boolean); i++) await __t.sleep(100);
      const [one, other] = tops();
      ok(one && other && other.x1 - one.x2 < 0.5, `two marked elements that meet leave no gap (${one?.x2} to ${other?.x1})`);
      line.remove(); scrollTo(0, 0); await __t.frames(2);
      return bad;
    });
  },
  async landing(t) {
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      ok(__t.has('#hero-title', ':h'), 'the title over the hero image has a top edge');
      ok(__t.has('#cta', ':top'), 'the call-to-action button has a top edge');
      document.querySelector('#features').scrollIntoView({ block: 'center' }); await __t.frames(3);
      ok([...document.querySelectorAll('.feature')].filter(f => __t.of(f).length).length >= 2, 'feature cards have top edges');
      scrollTo(0, 0); await __t.frames(2);
      return bad;
    });
  },
  async tile(t) {
    return t.eval(async () => {
      const bad = [], ok = (cond, msg) => { if (!cond) bad.push(msg); };
      const seats = () => __t.of('#tile-title').length + __t.of('#tile-sub').length;
      const cast = () => __world.runtime.inspect.cast, alphas = () => cast().map(c => `${c.design.id} ${c.alpha.toFixed(2)}`).join(', ');
      // The empty link over the tile paints nothing, and the text lets the pointer through: what a hit
      // test finds there is the link, then the photo the text lies on. Neither hides the text.
      ok(await __t.until(() => seats() > 0, 4000), 'the title under a link stretched over its tile has seats');
      ok(__t.snap().floor.rest?.length === 0, 'the photo passes under the whole floor: nowhere there to stay');
      // A dialog's backdrop covers it all: the seats go, and with nowhere to stay the companions wait
      // out of sight (not over the page)...
      document.querySelector('#backdrop').hidden = false;
      ok(await __t.until(() => seats() === 0, 5000), 'a backdrop over the tile covers its seats');
      // (Those on the title first float down to the floor: a fall takes its time.)
      ok(await __t.until(() => cast().every(c => c.alpha === 0), 16000), `with nowhere to stay they wait out of sight (${alphas()})`);
      // ...and come back to the seats when it closes.
      document.querySelector('#backdrop').hidden = true;
      ok(await __t.until(() => seats() > 0 && cast().some(c => c.alpha === 1 && c.anchor && c.anchor.ledge.id !== 'floor'), 8000),
        `they come back to the seats when it closes (${alphas()})`);
      return bad;
    });
  },
  forms: t => t.eval(formChecks),
};

// ---------- running a page ----------
async function openPage(cdp, base, page, size, query = '?debug') {
  const target = await openTarget(cdp), send = target.send;
  await send('Emulation.setDeviceMetricsOverride', SIZES[size]);
  // A phone's home indicator: the floor must stay above it (skipped where Chrome can't pretend).
  if (size === 'phone') await send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } }).catch(() => {});
  await send('Page.navigate', { url: `${base}/web/test/world/${page}.html${query}` });
  const evaluate = async (fn, ...args) => {
    const r = await send('Runtime.evaluate', { expression: `(${fn})(...${JSON.stringify(args)})`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const raw = async expression => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  return {
    size, phone: size === 'phone', eval: evaluate, raw, send, logs: target.logs,
    // Uncaught exceptions, console errors and assertions, and the browser's own errors (CSP among them).
    get errors() { return target.logs.filter(l => l.level === 'error' || l.level === 'assert').map(l => l.text); },
    async ready(test = () => window.__world?.ready === true) {
      for (let i = 0; i < 150; i++) { if (await evaluate(test).catch(() => false)) return; await sleep(100); }
      throw new Error(`${page} (${size}) did not get ready`);
    },
    async shot(name) {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      const file = path.join(OUT, `${name}.png`);
      await fsp.writeFile(file, Buffer.from(data, 'base64'));
      return file;
    },
    close: () => target.close(),
  };
}

async function checkPage(cdp, base, page, size) {
  const t = await openPage(cdp, base, page, size);
  const started = Date.now(), problems = [];
  try {
    await t.ready();
    await t.raw(HELPERS);
    await sleep(1200);                                     // fonts, images and the first rediscovery settle
    await t.shot(`${page}-${size}-start`);
    const run = async label => { for (const p of await t.eval(() => __t.invariants())) problems.push(`${label}: ${p}`); };
    await run('at the start');
    for (const p of await CASES[page](t)) problems.push(p);
    await run('after the checks');
    await sleep(Math.max(0, LIVE - (Date.now() - started)));
    const cast = await t.eval(() => __world.runtime.inspect.cast.map(c => c.design.id + (c.anchor ? '@' + (c.anchor.ledge?.kind || '?') : '')));
    await run('after living there');
    if (!cast.length) problems.push('no companions on the page');
    const file = await t.shot(`${page}-${size}`);
    if (t.phone) await phoneFloor(t, problems);
    else {                                                  // the window changes size under them
      await t.send('Emulation.setDeviceMetricsOverride', { ...SIZES.desktop, width: 1000, height: 700 });
      await sleep(900);
      await run('after a resize');
    }
    return { page, size, problems: problems.concat(t.errors.map(e => `console: ${e}`)), cast, file };
  } catch (e) {
    return { page, size, problems: problems.concat([String(e.message || e)], t.errors.map(e => `console: ${e}`)), cast: [] };
  } finally { await t.close(); }
}

// On a phone the floor stays above the home indicator (the safe area), and follows the visible part
// of the page when it is pinched to zoom in.
async function phoneFloor(t, problems) {
  const before = await t.eval(() => ({ floor: __t.snap().floor.y, height: innerHeight,
    safe: getComputedStyle(document.querySelector('companions-probe')).paddingBottom, bar: !!document.querySelector('#cookies') }));
  if (!before.bar && before.safe === '34px' && Math.abs(before.floor - (before.height - 34 - 6)) > 1) problems.push(`the floor (${before.floor}) is not above the safe area`);
  await t.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  await sleep(500);
  const zoomed = await t.eval(() => ({ floor: __t.snap().floor, bottom: visualViewport.offsetTop + visualViewport.height, scale: visualViewport.scale }));
  if (zoomed.scale > 1.5 && !(zoomed.floor.y <= zoomed.bottom && zoomed.floor.y > zoomed.bottom - 60)) {
    problems.push(`zoomed in, the floor (${zoomed.floor.y}) is not at the bottom of what is visible (${zoomed.bottom})`);
  }
  await t.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
}

// The time a snapshot takes on a long article (about a hundred candidates found), without the
// companions. Each scroll step waits a frame, so the browser's own layout is done before the timing
// (it happens before every paint anyway). Fresh snapshots are timed 200 at a time (the page's clock
// is coarse), marking the cache stale between them the way a scroll does.
async function timing(cdp, base) {
  const t = await openPage(cdp, base, 'article', 'tall', '?noruntime&repeat=8');
  try {
    await t.ready();
    await sleep(800);
    const r = await t.eval(async () => {
      const w = __world.world, frame = () => new Promise(res => requestAnimationFrame(res));
      const off = w.subscribe(() => {});                 // as the runtime does: rediscovery then runs outside snapshot()
      const mark = new Event('scroll'), per = [];
      w.snapshot();
      let candidates = 0, t0 = performance.now();
      for (let k = 0; k < 2000; k++) document.dispatchEvent(mark);
      const markCost = (performance.now() - t0) / 2000;
      for (let i = 0; i < 60; i++) {
        scrollBy(0, i < 30 ? 120 : -120); await frame();
        const found = w.stats(); candidates = Math.max(candidates, found.owners.length + found.blocks.length);
        t0 = performance.now();
        for (let k = 0; k < 200; k++) { document.dispatchEvent(mark); w.snapshot(); }
        per.push((performance.now() - t0) / 200 - markCost);
      }
      per.sort((a, b) => a - b);
      const snap = w.snapshot(), stats = { ms: w.stats().ms };
      // A poem of 3,000 lines ahead of it all: a frame somewhere in it, and the one after a discovery, when all of it is measured.
      const poem = document.createElement('p'), median = list => list.sort((a, b) => a - b)[list.length >> 1], lines = [], measured = [];
      for (let i = 0; i < 3000; i++) poem.append(`Line ${i} of it`, document.createElement('br'));
      document.querySelector('h1').after(poem);
      scrollTo(0, 20000);
      for (let i = 0; i < 5; i++) {
        const { scans } = w.stats();
        poem.lastChild.previousSibling.data = `The end ${i}`; document.body.offsetHeight;
        while (w.stats().scans === scans) await new Promise(res => setTimeout(res, 20));
        for (const into of [measured, lines, lines, lines]) { document.dispatchEvent(mark); t0 = performance.now(); w.snapshot(); into.push(performance.now() - t0); }
      }
      const poemLines = w.snapshot().surfaces.filter(s => s.id.startsWith(w.idOf(poem) + ':t')).length;
      // A text that goes on past the 5,000 elements that are looked at: nobody sits on the words after the last known one.
      const long = document.createElement('p'), { scans } = w.stats();
      for (let i = 0; i < 7000; i++) { const word = document.createElement('span'); word.textContent = 'word'; long.append(word, ' '); }
      Object.assign(long.style, { lineHeight: 3, width: '430px' });         // (far apart: else the line above leaves no room for a body)
      poem.replaceWith(long);
      while (w.stats().scans === scans) await new Promise(res => setTimeout(res, 20));
      let known = 0, onWords = 0;
      for (let i = 3500; i < 5000; i += 100) {
        long.children[i].scrollIntoView({ block: 'center' }); await frame(); await frame();
        if (w.stats().visited > 5000) known++;
        for (const s of w.snapshot().surfaces) if (s.id.startsWith(w.idOf(long) + ':t') && long.contains(document.elementFromPoint(s.x1 + 12, s.y - 3)?.closest('span'))) onWords++;
      }
      off();
      return { known, onWords, line: median(lines), measured: median(measured), poemLines, median: per[30], p95: per[Math.floor(per.length * 0.95)], max: per[per.length - 1], stats, candidates,
        surfaces: snap.surfaces.length, occluders: snap.occluders.length };
    });
    const problems = [];
    if (!(r.median < 0.5)) problems.push(`a snapshot takes ${r.median.toFixed(3)} ms (median; budget 0.5)`);
    if (!(r.p95 < 1)) problems.push(`95% of snapshots take up to ${r.p95.toFixed(3)} ms (budget 1)`);
    const most = process.env.CI ? 24 : 16;               // ms: GitHub's computers are slower than a person's, and shared
    if (!(r.line < 2 && r.measured < most && r.poemLines > 10)) problems.push(`in a text of 3,000 lines a snapshot takes ${r.line.toFixed(2)} ms (budget 2), after a discovery ${r.measured.toFixed(1)} ms (budget ${most}), with ${r.poemLines} seats`);
    if (!r.known || r.onWords) problems.push(`${r.onWords} seats on the words of a text that is too long to be known whole (${r.known} looks)`);
    if (!(r.candidates >= 80)) problems.push(`only ${r.candidates} candidates: the timing page is too small`);
    return { page: 'timing', size: 'desktop', problems: problems.concat(t.errors), info: r };
  } finally { await t.close(); }
}

// Companions standing on headings and sitting at line ends change no pixel of the text: the glyphs
// page (text on white, in several fonts and line heights) is screenshotted with the companions hidden
// and shown, and every pixel that isn't white with them hidden (ink, its soft edges too) must be the
// same with them shown. Shown is taken a few times, while sitting legs swing. Each companion is put
// where the engine itself would put it on that spot (as far in from an end as chooseSpot keeps it),
// asked to sit everywhere: on a heading it stands instead.
//   [design, element, spot, where along it (0..1), rest, extra]
const GLYPH_SPOTS = [
  ['ferris', '#g-accents', ':h', 0.5, 'sit', { size: 2 }],   // wide, its splayed legs reach below its feet; Huge
  ['bit', '#g-serif', ':h', 0.3, 'sit'],
  ['cursor', '#g-demo', ':h', 0.2, 'stand'],                  // tall
  ['capybara', '#g-demo', ':t0', 0, 'sit'],
  ['ghost', '#g-title', ':h', 0.5, 'stand'],                  // tall, floating
  ['baby-dragon', '#g-loose', ':h', 0.5, 'sit'],
  ['neko', '#g-line', ':t0', 0, 'sit'],
  ['clawd', '#g-two', ':t1', 0, 'sit', { hat: 'tophat' }],    // a line end under a longer line, in a top hat
  ['snowman', '#g-caps', ':h', 0.5, 'stand'],
  ['ares', '#g-item', ':t0', 0, 'sit'],
  ['terminal', '#g-mixed', ':h', 0.4, 'sit', { hat: 'tophat' }],
  ['duck', '#g-quote', ':h', 0.5, 'sit'],
  ['tux', '#g-nav', ':h', 0.5, 'stand'],
  ['cerberus', '#g-wide1', ':t0', 0, 'sit'],                 // wide bodies at line ends
  ['docker', '#g-wide2', ':t0', 0, 'sit'],
  ['axolotl', '#g-wide3', ':t0', 0, 'sit'],
  ['byte', '#g-wide4', ':t0', 0, 'sit'],                     // as wide, and low
];
async function glyphs(cdp, base, size) {
  const ids = [...new Set(GLYPH_SPOTS.map(s => s[0]))].join(',');
  const t = await openPage(cdp, base, 'glyphs', size, `?still&companions=${ids}`);
  const problems = [];
  try {
    await t.ready();
    await sleep(1200);                                     // fonts settle
    const placed = await t.eval(async spots => {
      const { arrive } = await import('/engine/travel.js');
      const { discoverLedges } = await import('/engine/world.js');
      const { snapShape, spotScale, insideMargin } = await import('/engine/companion.js');
      const cast = __world.runtime.inspect.cast, bad = [], want = {};
      for (const [id, sel, suffix, at, rest, extra = {}] of spots) {
        const me = cast.find(c => c.design.id === id), surface = __world.world.idOf(document.querySelector(sel)) + suffix;
        const ledge = discoverLedges().find(l => l.id === surface), g = ledge?.geom();
        if (!me || !g) { bad.push(`no ${suffix} spot on ${sel} for ${id}`); continue; }
        me.gen++;                                          // whatever it was doing stops
        if (extra.size) me.size = extra.size;
        if (extra.hat) me.outfit = { ...me.outfit, head: extra.hat };
        const s = spotScale(me, { ledge }), half = g.inside ? insideMargin(me, s) : 9 * s, lo = g.x1 + half, hi = g.x2 - half;
        if (hi < lo) { bad.push(`${id} is too wide for ${surface} on ${sel}`); continue; }
        arrive(me, { ledge, dx: lo + (hi - lo) * at - g.x1, rest });
        snapShape(me);
        want[id] = { surface, rest: suffix === ':h' ? 'stand' : rest };
      }
      return { bad, want };
    }, GLYPH_SPOTS);
    problems.push(...placed.bad);
    await sleep(500);
    const canvas = "document.querySelector('#companions-test-overlay canvas:last-child')";
    const screenshot = async () => decodePng(Buffer.from((await t.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    await t.raw(`${canvas}.style.setProperty('visibility', 'hidden'); new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
    const bare = await screenshot();
    await t.raw(`${canvas}.style.removeProperty('visibility'); new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
    const changed = new Map();                             // companion -> { n, rows }
    for (let k = 0; k < 4; k++) {
      if (k) await sleep(450);
      const shown = await screenshot();
      if (k === 0) await t.shot(`glyphs-${size}`);
      const who = await t.eval(() => __world.runtime.inspect.cast.filter(c => c.bbox).map(c => ({ id: c.design.id, ...c.bbox })));
      const dpr = bare.width / 1280, d0 = bare.data, d1 = shown.data;
      for (let i = 0; i < d0.length; i += 4) {
        if (d0[i] === 255 && d0[i + 1] === 255 && d0[i + 2] === 255) continue;   // white: not text
        if (d0[i] === d1[i] && d0[i + 1] === d1[i + 1] && d0[i + 2] === d1[i + 2]) continue;
        const x = ((i / 4) % bare.width) / dpr, y = Math.floor(i / 4 / bare.width) / dpr;
        const c = who.find(b => x >= b.l - 2 && x <= b.r + 2 && y >= b.t - 2 && y <= b.b + 2)?.id || 'something';
        const e = changed.get(c) || { n: 0, top: Infinity, bottom: -Infinity };
        e.n++; e.top = Math.min(e.top, y); e.bottom = Math.max(e.bottom, y);
        changed.set(c, e);
      }
    }
    for (const [id, e] of changed) problems.push(`${id} covers ${e.n} text pixels (y ${e.top}..${e.bottom})`);
    // What the page world relies on everywhere, not only on this page: every design, in any hat,
    // standing or sitting, is drawn within the height it asks room for (heightOf) and, seen from the
    // front, within the reach it keeps from the ends of a line (reachOf). Drawn off screen.
    if (size === 'desktop') problems.push(...await t.eval(async () => {
      const C = await import('/engine/companion.js'), { env } = await import('/engine/core.js'), { loadDesigns } = await import('/engine/designs.js');
      const designs = await loadDesigns(), W = 240, H = 240, X = 120, Y = 200, s = 2, bad = [];
      const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
      const ctx = canvas.getContext('2d', { willReadFrequently: true }), live = env.ctx;
      try {
        env.ctx = ctx;                                     // (no await in here: the runtime's frames never see it)
        for (const [id, design] of Object.entries(designs)) for (const head of ['none', 'tophat', 'crown', 'nightcap']) for (const sit of [false, true]) {
          const c = C.makeCompanion(design, s);
          Object.assign(c.pose, { sit }); c.outfit = { body: 'none', head }; c.x = X; c.y = Y;
          ctx.clearRect(0, 0, W, H); C.drawCompanion(c, 1000);
          const d = ctx.getImageData(0, 0, W, H).data;
          let top = H, l = W, r = -1;
          for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3]) { top = Math.min(top, y); l = Math.min(l, x); r = Math.max(r, x); }
          if (Y - top > C.heightOf(c, s)) bad.push(`${id} in ${head}${sit ? ', sitting,' : ''} is drawn ${Y - top} px tall, more than heightOf ${C.heightOf(c, s)}`);
          if (head === 'none' && Math.max(X - l, r + 1 - X) > (C.reachOf(c) + 1) * s) bad.push(`${id}${sit ? ' sitting' : ''} reaches past reachOf`);
        }
      } finally { env.ctx = live; }
      return bad;
    }));
    // Each stayed where it was put, standing on headings.
    const now = await t.eval(() => Object.fromEntries(__world.runtime.inspect.cast.map(c => [c.design.id, { surface: c.anchor?.ledge?.id, rest: c.anchor?.rest }])));
    for (const [id, w] of Object.entries(placed.want)) {
      const n = now[id];
      if (n?.surface !== w.surface) problems.push(`${id} left ${w.surface} (now on ${n?.surface})`);
      else if (n.rest !== w.rest) problems.push(`${id} ${n.rest}s on ${w.surface} (expected to ${w.rest})`);
    }
    return { page: 'glyphs', size, problems: problems.concat(t.errors.map(e => `console: ${e}`)), info: Object.keys(placed.want).length };
  } finally { await t.close(); }
}

// Parts of the page drawn anew, and texts changed, under the companions (test/redraw.js).
async function redraw(cdp, base, scroll) {
  const t = await openPage(cdp, base, 'redraw', 'tall', `?still&companions=clawd,chrome${scroll === 'ride' ? '&ride' : ''}`);
  try {
    await t.ready();
    await t.raw(HELPERS);
    await sleep(1200);
    const problems = await t.eval(redrawChecks, scroll === 'ride');
    return { page: 'redraw', size: scroll, problems: problems.concat(t.errors.map(e => `console: ${e}`)) };
  } finally { await t.close(); }
}

// Every name a node of the page has, given to a field of a form (with `whole` to the form): test/forms.js. In a loop without
// end the page never answers, so this gives up when it says no new name for 15 seconds.
async function names(cdp, base, whole) {
  const t = await openPage(cdp, base, 'forms', 'desktop', '?noruntime');
  let timer, heard = 0;
  const hangs = new Promise((_, reject) => { timer = setInterval(() => {
    if (t.logs.length === heard) reject(new Error(`the page hangs with the name "${t.logs.at(-1)?.text}"`));
    heard = t.logs.length;
  }, 15000); });
  try {
    await t.ready();
    const problems = await Promise.race([t.eval(nameChecks, whole), hangs]);
    return { page: 'names', size: whole ? 'forms' : 'fields', problems: problems.concat(t.errors.map(e => `console: ${e}`)) };
  } finally { clearInterval(timer); await t.close(); }
}

// The boxes a page's content sticks out of: far down a long page the places are the same when its body, or a box around it
// all, is only as high as the window.
async function tall(cdp, base) {
  const t = await openPage(cdp, base, 'article', 'desktop', '?noruntime&repeat=8');
  try {
    await t.ready();
    await t.raw(HELPERS);
    const problems = await t.eval(async () => {
      const bad = [], { world } = __world, root = document.documentElement, { body } = document;
      const look = async () => {
        scrollTo(0, 0); await __t.sleep(700); scrollTo(0, 6000);
        world.subscribe(() => {})(); await __t.sleep(700); await __t.frames(2);
        return JSON.stringify([scrollY, world.snapshot().surfaces.map(s => [s.x1, s.x2, s.y].map(Math.round)).sort()]);
      };
      const plain = await look();
      if (JSON.parse(plain)[1].length < 3 || !plain.startsWith('[6000')) bad.push(`too few places to compare (${plain})`);
      root.style.height = body.style.height = '100%';
      if (await look() !== plain) bad.push('other places with a body as high as the window');
      const box = document.createElement('div');
      box.style.height = '100%'; box.append(...[...body.children].filter(el => el.localName !== 'script' && el.id !== 'companions-test-overlay')); body.prepend(box);
      if (box.getBoundingClientRect().bottom > -1000 && scrollY > 5000) bad.push('the box is as high as what it holds');
      if (await look() !== plain) bad.push('other places with a box around it as high as the window');
      root.style.height = body.style.height = '';
      const rows = Array.from({ length: 10000 }, (_, i) => {
        const row = document.createElement('div');
        row.textContent = 'Row ' + i;
        return row;
      });
      body.replaceChildren(...rows);
      rows[8000].scrollIntoView({ block: 'center' });
      world.startIds(rows[8000]);
      const feed = world.snapshot();
      if (!world.stats().blocks.some(b => b.el === rows[8000] && b.vis)) bad.push('a visible row deep in a list was missed');
      if (!world.stats().truncated || feed.air || feed.floor.rest.length) bad.push('unverified floor or air in a long list');
      const scroller = document.createElement('div');
      Object.assign(scroller.style, { height: '100vh', overflow: 'auto' });
      scroller.append(...rows); body.replaceChildren(scroller);
      rows[8000].scrollIntoView({ block: 'center' });
      world.startIds(rows[8000]); world.snapshot();
      if (!world.stats().blocks.some(b => b.el === rows[8000] && b.vis)) bad.push('a visible row deep in a scroll box was missed');
      for (const kind of ['transparent', 'highlighted', 'scrolling']) {
        const pre = document.createElement('pre'), code = document.createElement('code');
        Object.assign(pre.style, { height: '100vh', margin: 0, background: 'transparent', border: 'none' });
        code.textContent = 'word '.repeat(kind === 'scrolling' ? 1000 : 1);
        if (kind === 'highlighted') code.style.background = 'yellow';
        pre.append(code); body.replaceChildren(pre); scrollTo(0, 0); pre.scrollLeft = 100;
        world.startIds(pre);
        const snap = world.snapshot(), id = world.idOf(pre);
        if (snap.surfaces.length || snap.floor.rest.length || !snap.occluders.some(o => o.id === id && o.b >= innerHeight - 1))
          bad.push(kind + ' listing has a seat or leaves its floor or air free');
      }
      // The first tied picture keeps its place, and the last box has priority.
      const { createPageWorld } = await import('/web/page-world.js');
      const row = Array.from({ length: 10 }, (_, i) => {
        const el = document.createElement(i === 9 ? 'div' : 'img');
        Object.assign(el.style, { position: 'absolute', top: '200px', left: 120 * i + 'px', width: '110px', height: '50px' });
        return el;
      });
      row[9].setAttribute('data-companions-surface', '');
      body.replaceChildren(...row);
      const small = createPageWorld({ maxSurfaces: 2 });
      const chosen = small.snapshot().surfaces.map(s => s.ownerId);
      if (chosen.join() !== [small.idOf(row[9]), small.idOf(row[0])].join()) bad.push('wrong places at the limit');
      if (small.stats().owners.filter(o => o.type === 'media' && o.linked != null).length > 3) bad.push('pictures still checked after the limit');
      small.destroy();
      return bad;
    });
    return { page: 'tall', size: 'desktop', problems: problems.concat(t.errors) };
  } finally { await t.close(); }
}

async function teardown(cdp, base) {
  const t = await openPage(cdp, base, 'destroy', 'desktop', '');
  try {
    await t.ready(() => window.__destroyCheck?.done === true);
    const r = await t.eval(() => window.__destroyCheck);
    return { page: 'destroy', size: 'desktop', problems: (r.problems || []).concat(t.errors), info: r.steps };
  } finally { await t.close(); }
}

// ---------- main ----------
await fsp.mkdir(OUT, { recursive: true });
const server = await serve({ csp: CSP }), base = server.base;
const { cdp, close } = await launchBrowser();
const watchdog = setTimeout(async () => { console.error('The check timed out.'); await close(); process.exit(1); }, 600000);
let failed = 0;
try {
  const jobs = [];
  const job = (label, fn) => Object.assign(fn, { label });
  for (const page of Object.keys(CASES)) if (!ONLY || ONLY.includes(page)) for (const size of ['desktop', 'phone']) jobs.push(job(page, () => checkPage(cdp, base, page, size)));
  if (!ONLY || ONLY.includes('timing')) jobs.push(job('timing', () => timing(cdp, base)));
  if (!ONLY || ONLY.includes('tall')) jobs.push(job('tall', () => tall(cdp, base)));
  if (!ONLY || ONLY.includes('destroy')) jobs.push(job('destroy', () => teardown(cdp, base)));
  if (!ONLY || ONLY.includes('glyphs')) for (const size of ['desktop', 'retina']) jobs.push(job('glyphs', () => glyphs(cdp, base, size)));
  if (!ONLY || ONLY.includes('redraw')) for (const scroll of ['fall', 'ride']) jobs.push(job('redraw', () => redraw(cdp, base, scroll)));
  if (!ONLY || ONLY.includes('forms')) for (const whole of [false, true]) jobs.push(job('names', () => names(cdp, base, whole)));
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: PARALLEL }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      results.push(await job().catch(e => ({ page: job.label, size: '', problems: [String(e.stack || e)] })));
    }
  }));
  results.sort((a, b) => (a.page + a.size).localeCompare(b.page + b.size));
  for (const r of results) {
    const head = `${r.problems.length ? 'FAIL' : 'ok  '} ${r.page} (${r.size})`;
    let extra = '';
    if (r.cast) extra = ` companions: ${r.cast.join(' ')}`;
    if (r.page === 'timing' && r.info) extra = ` snapshot median ${r.info.median.toFixed(3)} ms, p95 ${r.info.p95.toFixed(3)} ms, max ${r.info.max.toFixed(3)} ms`
      + `; up to ${r.info.candidates} candidates found (last discovery ${r.info.stats.ms.toFixed(1)} ms),`
      + ` ${r.info.surfaces} surfaces and ${r.info.occluders} occluders on screen`;
    if (r.page === 'destroy' && r.info) extra = ' ' + r.info.join('; ');
    if (r.page === 'glyphs' && r.info) extra = ` ${r.info} companions on headings and line ends`;
    console.log(head + extra);
    for (const p of r.problems) console.log('     ' + p);
    if (r.problems.length) failed++;
  }
  console.log(`\nScreenshots: ${OUT}`);
  console.log(failed ? `${failed} of ${results.length} failed` : `all ${results.length} passed`);
} finally {
  clearTimeout(watchdog);
  await close(); server.close();
}
process.exitCode = failed ? 1 : 0;
