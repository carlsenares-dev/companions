// Checks the website embed in headless Chrome. Builds the bundle (unless --no-build), serves the
// repository on a random port with a strict Content-Security-Policy on every response,
// and drives the test pages (web/test/) with real mouse, touch and key input over the DevTools
// protocol. Then the bundle's own tag on pages like real sites (the world's blog, docs and portfolio
// fixtures, desktop and phone): companions on the page's spots, clicks beside and on them, scrolling,
// and Still (on the page's spots, never over text or controls, moving only with the page) at 1280x800,
// 1440x900 and on a phone. Needs Node 22+ and Chrome; no packages (web/test/harness.mjs). (What is in the settings sheet: web/test/sheet.mjs.)
//
//   node web/check.mjs [--no-build] [--shots <folder>]
//
//
// Prints a pass/fail line per check and saves screenshots (desktop 1280x800 and phone 390x844,
// settings closed and open, each site page) to --shots (default: a temporary folder). Exit code 1
// on a failure.
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, sleep, serve, withBundle, launchBrowser, openTarget } from './test/harness.mjs';
import { COVER } from './test/cover.mjs';
import { PLAYED } from '../tools/lib/hostile-designs.mjs';

const WEB = path.join(ROOT, 'web');
// Every companion there is, in the order of companions/index.json (the bundle builds them all).
const ALL = JSON.parse(fs.readFileSync(path.join(ROOT, 'companions/index.json'), 'utf8')).length;
const CSP = "default-src 'self'";                    // a strict site: no inline scripts or styles, nothing from elsewhere
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const SHOTS = path.resolve(arg('--shots') || path.join(os.tmpdir(), 'companions-web-shots'));
// The menu in the sheet, by what is done with it here (in the page, `s` is its root): there it is; the page of one who isn't on the page,
// with what it says about it (gives that); its moves; back to Clawd; and everybody there is, one after the other.
const MENU = { is: '.companions-menu .list', about: `s.querySelector('[data-focus="add"]').click(); s.querySelector('[data-focus="add:terminal"]').click(); s.querySelector('[data-focus="hero:about"]').click(); await moment(); return s.querySelector('.page .note p').textContent;`,
    moves: `s.querySelector('[data-focus="tab:moves"]').click();`, move: '.companions-menu .movetile [role="checkbox"]', back: `s.querySelector('[data-focus="roster:clawd"]').click();`, everybody: `s.querySelector('[data-focus="add"]').click();`, one: '.companions-menu [data-focus^="add:"]' };

// ---------- results ----------
const results = [], notes = [];
function check(ok, label, detail = '') {
  results.push({ ok: !!ok, label });
  console.log(`${ok ? 'pass' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`);
}

// ---------- the bundle ----------
if (!process.argv.includes('--no-build')) {
  const build = spawnSync(process.execPath, [path.join(WEB, 'build.mjs')], { stdio: 'inherit' });
  if (build.status !== 0) { console.error('The build failed.'); process.exit(1); }
} else if (!fs.existsSync(path.join(WEB, 'dist/companions.min.js'))) {
  console.error('No web/dist/companions.min.js: run node web/build.mjs first.'); process.exit(1);
}

// ---------- the site's CSP on every response; the world's test pages can get the bundle's tag ----------
// /web/test/world/<page>.html?embed=clawd,chrome serves that page as a site would: with the bundle's
// script tag (data-companions) in place of its test host.
const FOLDER_PAGE = '/web/test/script-folder.html', FOLDER_LOADER = '/web/test/script-folder.js';
const BUNDLE = '/web/dist/companions.min.js', RENAMED = '/web/dist/visitors.js', OTHER_SCRIPT = '/other/companions-help.js';
const folderCases = [
  ...['form', 'iframe', 'embed'].map(named => ({ id: named, named, src: RENAMED,
    label: `Clawd appears beside ${named === 'form' ? 'a' : 'an'} ${named} named currentScript or scripts` })),
  { id: 'async', async: true, label: 'Clawd appears from an async script tag' },
  { id: 'defer', label: 'Clawd appears from a deferred script tag' },
  { id: 'later', dynamic: true, src: RENAMED, label: 'Clawd appears when another script adds the tag after load' },
  { id: 'other', other: true, label: 'Clawd comes from our tag between two similarly named scripts from another site' },
  { id: 'query', src: BUNDLE + '?cache=/old/version', label: 'a query in the tag URL leaves Clawd in the same folder' },
  { id: 'hash', src: BUNDLE + '#old/version', label: 'a fragment in the tag URL leaves Clawd in the same folder' },
  { id: 'renamed', src: RENAMED, label: 'Clawd appears when the script is called visitors.js' },
  { id: 'base', base: true, label: 'Clawd appears even when the page has a different base URL' },
];
const ELSEWHERE = '/web/test/elsewhere/nested/';
const server = await serve({ csp: CSP, aliases: { [OTHER_SCRIPT]: FOLDER_LOADER },
  rewrite: (pathname, params, body) => {
    if (params.has('manual') && pathname === '/web/test/bundle.html')
      return String(body).replace('data-companions=', 'data-autostart="false" data-companions=');
    if (params.has('embed') && pathname.startsWith('/web/test/world/') && pathname.endsWith('.html'))
      return withBundle(body, { companions: params.get('embed') });
    return null;
  } });
const BASE = server.base, decoy = side => BASE + OTHER_SCRIPT + '?side=' + side;
const folderSite = await serve({
  csp: `${CSP}; script-src 'self' ${BASE + OTHER_SCRIPT}`,
  aliases: { [RENAMED]: BUNDLE },
  rewrite: (pathname, params, body) => {
    if (pathname === FOLDER_PAGE) {
      const fixture = folderCases.find(one => one.id === params.get('case'));
      if (!fixture) return null;
      const { named, async, dynamic, other, base, src = BUNDLE } = fixture;
      const names = named ? ['currentScript', 'scripts'].map(name => named === 'embed' ? `<embed name="${name}" hidden>` : `<${named} name="${name}" hidden></${named}>`) : [];
      const tag = dynamic ? `<script src="${FOLDER_LOADER}" data-bundle="${src}"></script>`
        : `<script id="our-embed" ${async ? 'async' : 'defer'} src="${src}" data-companions="clawd"></script>`;
      const tags = other ? [`<script defer src="${decoy('before')}"></script>`, tag, `<script defer src="${decoy('after')}"></script>`] : [tag];
      return String(body).replace('<!-- base -->', base ? `<base href="${ELSEWHERE}">` : '').replace('<!-- scripts -->', [...names, ...tags].join('\n'));
    }
    return null;
  } });
const { cdp, close: closeBrowser } = await launchBrowser();
setTimeout(async () => { console.error('The check timed out.'); await closeBrowser(); process.exit(1); }, 20 * 60000).unref();

// Runs in every test page before its own scripts (DevTools scripts aren't bound by the page's CSP):
// records CSP violations, animation frames, pending timers, listeners on the page's global objects, observers with what
// they watch and the page's own element count before any deferred script runs.
const INSTRUMENT = `(() => {
  const T = window.__test = { violations: [], frames: 0, timers: new Set(), listeners: new Map(), watched: new Map(), baseline: null };
  addEventListener('securitypolicyviolation', e => T.violations.push(e.violatedDirective + ' ' + e.blockedURI), true);
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = cb => { T.frames++; return raf(cb); };
  const setT = window.setTimeout.bind(window), clearT = window.clearTimeout.bind(window);
  window.setTimeout = (fn, ms, ...rest) => {
    const id = setT((...a) => { T.timers.delete(id); if (typeof fn === 'function') fn(...a); }, ms, ...rest);
    T.timers.add(id); return id;
  };
  window.clearTimeout = id => { T.timers.delete(id); clearT(id); };
  const add = EventTarget.prototype.addEventListener, remove = EventTarget.prototype.removeEventListener;
  const global = t => t === window || t === document || t === document.documentElement || t === document.body
    || t === window.visualViewport || (typeof MediaQueryList === 'function' && t instanceof MediaQueryList);
  const capture = o => (typeof o === 'boolean' ? o : !!o?.capture);
  let n = 0;
  EventTarget.prototype.addEventListener = function (type, fn, o) {
    if (fn && global(this) && !['DOMContentLoaded', 'readystatechange', 'securitypolicyviolation'].includes(type)
      && ![...T.listeners.values()].some(l => l.t === this && l.type === type && l.fn === fn && l.capture === capture(o))) {
      const id = ++n;
      T.listeners.set(id, { t: this, type, fn, capture: capture(o) });
      o?.signal?.addEventListener('abort', () => T.listeners.delete(id));
    }
    return add.call(this, type, fn, o);
  };
  EventTarget.prototype.removeEventListener = function (type, fn, o) {
    for (const [id, l] of T.listeners) if (l.t === this && l.type === type && l.fn === fn && l.capture === capture(o)) T.listeners.delete(id);
    return remove.call(this, type, fn, o);
  };
  document.addEventListener('readystatechange', () => {
    if (document.readyState === 'interactive') T.baseline = document.getElementsByTagName('*').length;
  });
  new MutationObserver((list, observer) => {
    if (document.querySelector('companions-overlay')) { T.overlayAt = performance.now(); observer.disconnect(); }
  }).observe(document, { childList: true, subtree: true });
  for (const name of ['MutationObserver', 'ResizeObserver', 'IntersectionObserver']) window[name] = class extends window[name] {
    observe(node, ...a) { super.observe(node, ...a); T.watched.set(this, [...T.watched.get(this) || [], node]); }
    unobserve(node) { super.unobserve(node); T.watched.set(this, (T.watched.get(this) || []).filter(n => n !== node)); }
    disconnect() { super.disconnect(); T.watched.delete(this); }
  };
})();`;
const BLOCK_STORAGE = `for (const name of ['localStorage', 'sessionStorage'])
  Object.defineProperty(window, name, { configurable: true, get() { throw new DOMException('Blocked', 'SecurityError'); } });`;

async function openPage(url, { width = 1280, height = 800, dpr = 1, mobile = false, touch = false, reducedMotion = false, blockStorage = false, safeBottom = 0, startOptions = null, blocked = null, parsed = '', origin = BASE } = {}) {
  const target = await openTarget(cdp), send = target.send, logs = target.logs, requests = [];
  target.on((method, p) => { if (method === 'Network.requestWillBeSent') requests.push(p.request.url); });
  await send('Network.enable');
  if (blocked) await send('Network.setBlockedURLs', { urls: blocked });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile });
  if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  if (reducedMotion) await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  // A phone's home indicator (skipped where Chrome can't pretend).
  if (safeBottom) await send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: safeBottom } }).catch(() => {});
  const start = startOptions ? `document.addEventListener('DOMContentLoaded', () => {
    Companions.start(${JSON.stringify(startOptions)}).then(() => { window.__started = true; });
  }, { once: true });` : '';
  // `parsed`: the page's own doing once it's parsed, ahead of the deferred scripts.
  const early = parsed ? `document.addEventListener('readystatechange', () => { ${parsed} }, { once: true });` : '';
  await send('Page.addScriptToEvaluateOnNewDocument', { source: INSTRUMENT + (blockStorage ? BLOCK_STORAGE : '') + start + early });
  await send('Page.navigate', { url: origin + url });
  const page = {
    send, logs, requests,
    async eval(expression) {
      const r = await send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    },
    async waitFor(expression, ms = 10000) {
      const end = Date.now() + ms;
      while (Date.now() < end) {
        try { if (await page.eval(expression)) return true; } catch { /* not there yet */ }
        await sleep(100);
      }
      return false;
    },
    async shot(name, clip) {
      await fsp.mkdir(SHOTS, { recursive: true });
      const { data } = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 4 } } : {}) });
      await fsp.writeFile(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
    },
    close: () => target.close(),
  };
  return page;
}

// ---------- real input ----------
const mouse = (page, type, x, y, extra = {}) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, ...extra });
async function click(page, { x, y }) {
  await mouse(page, 'mouseMoved', x, y, { button: 'none', buttons: 0 });
  await mouse(page, 'mousePressed', x, y, { buttons: 1 });
  await mouse(page, 'mouseReleased', x, y, { buttons: 0 });
}
async function drag(page, from, to, steps = 15) {
  await mouse(page, 'mouseMoved', from.x, from.y, { button: 'none', buttons: 0 });
  await mouse(page, 'mousePressed', from.x, from.y, { buttons: 1 });
  for (let i = 1; i <= steps; i++) {
    await mouse(page, 'mouseMoved', from.x + (to.x - from.x) * i / steps, from.y + (to.y - from.y) * i / steps, { buttons: 1 });
    await sleep(16);
  }
  await mouse(page, 'mouseReleased', to.x, to.y, { buttons: 0 });
}
const touch = (page, type, points) => page.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ ...p, id: 1 })) });
async function swipe(page, from, to, steps = 12) {
  await touch(page, 'touchStart', [from]);
  for (let i = 1; i <= steps; i++) { await touch(page, 'touchMove', [{ x: from.x + (to.x - from.x) * i / steps, y: from.y + (to.y - from.y) * i / steps }]); await sleep(16); }
  await touch(page, 'touchEnd', []);
}
async function tap(page, at) { await touch(page, 'touchStart', [at]); await sleep(30); await touch(page, 'touchEnd', []); }
async function key(page, key, code = key, keyCode = 27) {
  for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: keyCode });
}

// ---------- page helpers (expressions evaluated in the page) ----------
const SHADOW = "document.querySelector('companions-overlay')?.shadowRoot";
const CAST = "globalThis[Symbol.for('companions.modules')]['engine/companion.js'].cast";
const faceReady = `const c = ${SHADOW}.querySelector('.opener canvas');
  return c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(v => v > 0);`;
// The files with the designs alone (a few for all companions), by the addresses of a page's requests and those the build wrote.
const ofDesigns = requests => requests.filter(u => /\/companions\/designs-\d+-[A-Z0-9]+\.js$/.test(u));
const designsWritten = () => ofDesigns(fs.readdirSync(path.join(WEB, 'dist/companions')).map(name => '/companions/' + name)).length;
const oneFace = requests => requests.some(u => /\/companions\/bit-[A-Z0-9]+\.js$/.test(u)) && !ofDesigns(requests).length;
const rectOf = (page, expr) => page.eval(`const r = (${expr}).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, l: r.left, t: r.top, r: r.right, b: r.bottom };`);
const regions = page => page.eval('return Companions.regions();');
// Whether two regions of a companion are on the same spot: its feet at the same height, its middle close
// (a pose of its own, like Ares raising his spear, changes the rest of what it draws, and his spear's tip
// can reach a few pixels below his feet).
const sameSpot = (r, b) => !!r && !!b && Math.abs(r.y + r.height - (b.y + b.height)) < 7
  && Math.abs(r.x + r.width / 2 - (b.x + b.width / 2)) < 12;
// Whether they are where they were, and as they were: whoever moves is outside its old region on one side. (A region may get smaller by itself:
// what a companion showed, a raised arm, takes clicks for 12 seconds more while it stays put, HOLD in engine/clickable.js.) Also for use in the page.
const stayed = (now, was) => now.length === was.length && now.every(({ x, y, width, height, ...as }) => {
  const { x: l, y: t, width: w, height: h, ...asBefore } = was.find(one => one.id === as.id) ?? {};
  return x >= l && y >= t && x + width <= l + w && y + height <= t + h && JSON.stringify(as) === JSON.stringify(asBefore);
});
const center = r => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 });
// Points in a companion's region, as the page itself finds them: `on` is one that takes clicks for the companion, the
// nearest to `near` (its middle), `beside` one in its box, as far in as there is, that is the page's own.
const pointsOf = async (page, r, near = center(r)) => {
  const { on, beside } = await page.eval(`const r = ${JSON.stringify(r)}, near = ${JSON.stringify(near)}, overlay = document.querySelector('companions-overlay');
    let on = null, beside = null;
    for (let y = Math.max(1, r.y + 1); y < Math.min(innerHeight, r.y + r.height); y += 2) for (let x = Math.max(1, r.x + 1); x < Math.min(innerWidth, r.x + r.width); x += 2) {
      const target = document.elementFromPoint(x, y) === overlay && overlay.shadowRoot.elementFromPoint(x, y), far = Math.hypot(x - near.x, y - near.y), own = target && target.className === 'target';
      if (own && Math.abs(target.getBoundingClientRect().x - r.x) < 1 && !(on?.far <= far)) on = { x, y, far };
      const inside = Math.min(x - r.x, r.x + r.width - x, y - r.y, r.y + r.height - y);
      if (!own && !(beside?.inside >= inside)) beside = { x, y, inside };
    }
    return { on, beside };`);
  return { on: on && { x: on.x, y: on.y }, beside: beside && { x: beside.x, y: beside.y } };
};
const onBody = async (page, r, near) => (await pointsOf(page, r, near)).on ?? center(r);
const focusedExpr = `let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a;`;
async function settled(page, ms = 4000) {             // regions that stay put for a moment
  const end = Date.now() + ms;
  let last = JSON.stringify(await regions(page));
  while (Date.now() < end) {
    await sleep(350);
    const now = JSON.stringify(await regions(page));
    if (now === last) return JSON.parse(now);
    last = now;
  }
  return JSON.parse(last);
}
// Where each companion stands: on a page spot (its feet above the floor, on one of the page's own
// elements) or on the floor (the bottom of the visible page, above the home indicator).
const SPOTS = `const probe = ${SHADOW}.querySelector('companions-probe'), safe = probe ? parseFloat(getComputedStyle(probe).paddingBottom) || 0 : 0;
  const floor = visualViewport.offsetTop + visualViewport.height - safe - 6, S = Companions.getOptions().size, all = Companions.regions();
  const low = r => r.y + r.height - 4 >= floor - 3 * S - 2;
  // One this low may stand on the page all the same (a heading just above the screen's edge): then it goes along
  // when the page scrolls a little, and one on the floor stays.
  let along = () => false;
  if (all.some(low)) {
    const from = scrollY, moment = () => new Promise(resolve => setTimeout(resolve, 200));
    scrollBy(0, 8); await moment();
    const by = scrollY - from, then = new Map(Companions.regions().map(r => [r.id, r]));
    along = r => by > 0 && then.has(r.id) && Math.abs(r.y - then.get(r.id).y - by) < by / 2;
    scrollTo(0, from); await moment();
  }
  return all.map(r => {
    const feet = r.y + r.height - 4, under = document.elementsFromPoint(r.x + r.width / 2, Math.min(innerHeight - 1, feet + 2)).find(el => el.localName !== 'companions-overlay');
    const element = under && under !== document.documentElement && under !== document.body;
    return { id: r.id, feet: Math.round(feet), floor: Math.round(floor), onPage: low(r) ? along(r) : Boolean(element), under: under?.localName };
  });`;
// A point on the page `gap` pixels beside a companion (nothing of ours there), and its middle.
const BESIDE = `for (const r of Companions.regions()) {
    const mid = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    for (const p of [{ x: r.x - gap, y: mid.y }, { x: r.x + r.width + gap, y: mid.y }, { x: mid.x, y: r.y - gap }]) {
      const at = (x, y) => x > 0 && y > 0 && x < innerWidth && y < innerHeight && document.elementFromPoint(x, y);
      const ours = [[0, 0], [2 - gap, 0], [gap - 2, 0], [0, 2 - gap], [0, gap - 2]].some(([dx, dy]) => at(p.x + dx, p.y + dy)?.localName === 'companions-overlay');
      if (at(p.x, p.y) && !ours) return { beside: p, on: mid };
    }
  }
  return null;`;
// Every frame, how the companions' positions change (they may stay, ride along with the page, or
// change while out of sight: gone, then back), and every third frame what is under their bodies
// (web/test/cover.mjs: evaluate COVER first). window.__stillOff() stops it.
const STILL_WATCH = `{
  const W = window.__still = { frames: 0, samples: 0, covering: [], moves: [], appeared: 0, gone: 0 };
  let prev = null, prevY = scrollY;
  window.__stillOff = Companions.on('hitRegions', list => {
    const y = scrollY, dy = y - prevY, now = new Map(list.map(r => [r.id, r]));
    W.frames++;
    if (prev) {
      for (const [id, r] of now) {
        const p = prev.get(id);
        if (!p) { W.appeared++; continue; }
        const same = Math.abs(r.x - p.x) <= 0.5 && Math.abs(r.width - p.width) <= 0.5 && Math.abs(r.height - p.height) <= 0.5;
        const rides = Math.abs(r.y - p.y) <= 0.5 || Math.abs(r.y - p.y + dy) <= 1.5;
        if (!(same && rides) && W.moves.length < 20) W.moves.push({ id, dx: r.x - p.x, dy: r.y - p.y, scroll: dy, w: r.width - p.width, h: r.height - p.height, at: y });
      }
      for (const id of prev.keys()) if (!now.has(id)) W.gone++;
    }
    if (W.frames % 3 === 0) {
      W.samples++;
      for (const c of window.__cover(list)) if (c.covers && W.covering.length < 20) W.covering.push({ id: c.id, covers: c.covers, at: y });
    }
    prev = now; prevY = y;
  });
}`;
const pageErrors = page => page.logs.filter(l => l.level === 'error');
function reportLogs(page, name) {
  const errors = pageErrors(page);
  check(!errors.length, `${name}: no console errors`, errors.map(e => e.text).join(' | ').slice(0, 300));
  return errors;
}

// Read the filenames from the build. The expected URLs use the folder of the script's own request.
// (A <base> that comes after the tag isn't here: web/README.md, "The files".)
async function checkScriptFolders() {
  const origin = folderSite.base, dist = path.join(WEB, 'dist/companions');
  const files = fs.readdirSync(dist);
  const part = name => files.find(file => file.startsWith(name + '-') && /^.+-[A-Z0-9]{8}\.js$/.test(file));
  const stills = files.find(file => /^stills-[a-f0-9]+$/.test(file));
  for (const { id, label, named, other, dynamic, base: hasBase, src = BUNDLE } of folderCases) {
    const address = FOLDER_PAGE + '?case=' + id, script = new URL(src, origin + address);
    script.hash = '';   // the fragment is on the tag, but isn't sent in its request
    const base = new URL('companions/', script).href;
    const hostFiles = new Set([origin + address, origin + '/favicon.ico', script.href]);
    if (dynamic) hostFiles.add(origin + FOLDER_LOADER);
    if (other) for (const side of ['before', 'after']) hostFiles.add(decoy(side));
    const pictures = ['stills.json', 'stills.png'].map(file => base + `${stills}/clawd/${file}`);
    const ownFiles = new Set([...files.filter(file => file.endsWith('.js')).map(file => base + file), ...pictures]);
    const page = await openPage(address, { origin, reducedMotion: true });
    try {
      const up = await page.waitFor(`return document.readyState === 'complete' && Companions.regions().some(r => r.id === 'clawd');`, 6000);
      if (named) {
        check(await page.eval(`return ['currentScript', 'scripts'].every(name => {
          const el = document.querySelector('[name="' + name + '"]');
          return !!el && document[name] === ${named === 'iframe' ? 'el.contentWindow' : 'el'};
        });`), `${label}: both names are exposed by the page`);
      }
      if (other) check(await page.eval("return window.otherScripts?.join() === 'before,after';"), `${label}: the other site's two tags ran`);
      if (hasBase) check(await page.eval(`return new URL(document.baseURI).pathname === ${JSON.stringify(ELSEWHERE)};`), `${label}: the page's base points elsewhere`);
      const first = page.requests.find(url => !hostFiles.has(url));
      check(up && page.requests.includes(script.href) && first === base + part('clawd'), `${label}: the first companion file comes from the script's folder`,
        `expected ${base + part('clawd')}, asked for ${first ?? 'nothing'}`);
      if (up) {
        await page.eval('Companions.openSettings();');
        const menu = await page.waitFor(`return !!${SHADOW}.querySelector(${JSON.stringify(MENU.is)});`, 6000);
        check(menu && page.requests.includes(base + part('menu')), `${label}: Settings opens from the same folder`);
        if (menu && MENU.moves) {
          await page.eval(`const s = ${SHADOW}; s.querySelector('[data-focus="roster:clawd"]')?.click(); s.querySelector('[data-focus="tab:moves"]')?.click();`);
          const drawn = await page.waitFor(`return !!${SHADOW}.querySelector('.movetile .film') &&
            performance.getEntriesByName(${JSON.stringify(pictures[1])}).some(entry => entry.responseStatus === 200);`, 6000);
          check(drawn && pictures.every(url => page.requests.includes(url)), `${label}: Moves gets its picture and index from the same folder`,
            page.requests.filter(url => /stills/.test(url)).join(', '));
        }
      }
      const elsewhere = page.requests.filter(url => !hostFiles.has(url) && !ownFiles.has(url));
      const violations = await page.eval('return __test.violations;');
      check(!elsewhere.length && !violations.length, `${label}: no companion files are requested anywhere else`, [...elsewhere, ...violations].join(', '));
    } finally { await page.close(); }
  }
}

// In a page with the settings button and nobody to be seen: all that is still watched is what may come to its corners.
const CORNERS = "(all => all.length === 1 && all[0].length === 1 && all[0][0] === document)([...__test.watched.values()])";

// What of ours is still on a page (with `own` elements of the check's), looked at for half a second.
const leftOver = (page, own = 0) => page.eval(`const T = window.__test, f = T.frames; await new Promise(r => setTimeout(r, 500));
  return { elements: document.getElementsByTagName('*').length - T.baseline - ${own}, sheets: document.adoptedStyleSheets.length,
    listeners: [...T.listeners.values()].map(l => l.type), observers: [...T.watched.values()].filter(nodes => nodes.some(n => n.isConnected)).length, frames: T.frames - f, timers: T.timers.size };`);
const nothing = left => !left.elements && !left.sheets && !left.listeners.length && !left.observers && !left.frames && !left.timers;

// Opened first and looked at last: a page nobody touches, where they doze off after 45 seconds.
const napPage = await openPage('/web/test/bundle.html');

try {
  for (const [kind, descriptor] of [['ordinary', 'value: 42, writable: true'], ['read only', 'value: 42'],
    ['accessor', 'get() { __touched++; }, set(v) { __touched++; }']]) {
    const page = await openPage('/web/test/bundle.html', { parsed: `window.__touched = 0;
      Object.defineProperty(window, 'Companions', { ${descriptor} });` });
    await page.waitFor("return !!window.pageClicks && document.readyState === 'complete';");
    const left = await page.eval(`const d = Object.getOwnPropertyDescriptor(window, 'Companions');
      return !__touched && (d.value === 42 || !!d.get) && !document.querySelector('companions-overlay') && !globalThis[Symbol.for('companions.embed')]?.api;`);
    check(left && page.logs.filter(l => l.level === 'warning' && /already in use/.test(l.text)).length === 1,
      `global: an existing ${kind} Companions is left alone with one warning`);
    reportLogs(page, kind);
    await page.close();
  }
  // The window has a name for every element with an id, too: such a heading isn't a Companions of the page's own.
  {
    const page = await openPage('/web/test/bundle.html', { parsed: "document.querySelector('h1').id = 'Companions'; window.__named = window.Companions === document.querySelector('h1');" });
    check(await page.waitFor("return __named && typeof Companions.start === 'function' && Companions.regions().length === 2;")
      && !page.logs.some(l => /already in use/.test(l.text)), 'global: they start on a page with a heading that has the id Companions');
    reportLogs(page, 'named heading');
    await page.close();
  }
  // The document has a name for a picture and a form, too. They don't stand in for the script: its files come from where it did.
  {
    const page = await openPage('/web/test/bundle.html', { parsed: `document.body.insertAdjacentHTML('beforeend', '<img name="currentScript" src="page.js"><form name="scripts"></form>');
      window.__named = document.currentScript?.localName === 'img' && document.scripts.localName === 'form';` });
    check(await page.waitFor("return __named && typeof Companions.start === 'function' && Companions.regions().length === 2;"), 'global: a picture named currentScript and a form named scripts say nothing about where the files are');
    reportLogs(page, 'named picture');
    await page.close();
  }
  await checkScriptFolders();
  // A stalled design must not hold up teardown or a different start. The old response can arrive last.
  {
    const page = await openPage('/web/test/spots.html');
    await page.waitFor('return !!window.Companions;');
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/companions/duck-*.js' }] });
    await page.eval(`window.__starts = 0; Companions.on('start', () => __starts++);
      Companions.start({ companions: ['duck'] }).catch(e => { window.__cancel = e.name; });`);
    for (let i = 0; i < 50 && !page.requests.some(u => u.includes('/duck-')); i++) await sleep(100);
    await page.eval('Companions.destroy().then(() => { window.__stopped = true; });');
    const stopped = await page.waitFor("return __stopped && __cancel === 'AbortError';", 2000);
    // Let the deadline for a second start pass while the same response is still pending.
    if (stopped) await page.eval(`const set = window.setTimeout;
      window.setTimeout = (fn, ms, ...args) => {
        if (ms === 30000) window.__expire = fn;
        return set(fn, ms, ...args);
      };
      Companions.start({ companions: ['duck'] }).catch(e => { window.__timeout = e.message; });
      await new Promise(r => set(r, 50)); window.setTimeout = set; window.__expire?.();`);
    const expired = stopped && await page.waitFor("return /timed out/.test(window.__timeout);", 2000);
    check(expired, 'start: a stalled design times out without a destroy or a response');
    if (expired) await page.eval("await Companions.start({ companions: ['bit'] });");
    await page.send('Fetch.disable');
    await sleep(300);
    check(stopped && page.requests.some(u => u.includes('/duck-')) && await page.eval("return __cancel === 'AbortError';"),
      'destroy: a stalled design can be cancelled before the response');
    check(expired && await page.eval("return __starts === 1 && Companions.getOptions().companions.join() === 'bit';"),
      'start: a late design cannot replace the next start');
    await page.close();
  }
  // ---------- a companion whose file can't be had costs only itself ----------
  {
    const page = await openPage('/web/test/bundle.html', { blocked: ['*/web/dist/companions/chrome-*.js'] });
    const up = await page.waitFor('return Companions.regions().length === 1;');
    const seen = up ? await page.eval('return Companions.getOptions().companions.join();') : `nobody: ${pageErrors(page)[0]?.text}`;
    check(seen === 'clawd', "bundle: with one companion's file missing the other one comes", seen);
    await page.close();
  }
  // With none to be had nobody comes, and the visitor still gets the settings button to pick another.
  {
    const page = await openPage('/web/test/bundle.html', { blocked: ['*/web/dist/companions/chrome-*.js', '*/web/dist/companions/clawd-*.js'] });
    const up = await page.waitFor(`return !!Companions.getOptions() && !!${SHADOW}.querySelector('.opener');`);
    const seen = up ? await page.eval(`const r = ${SHADOW}.querySelector('.opener').getBoundingClientRect();
      return { on: Companions.getOptions().companions.join(), button: r.width > 0 && r.height > 0 };`) : { failed: pageErrors(page)[0]?.text };
    check(seen.on === '' && seen.button, 'bundle: with every companion\'s file missing it starts with nobody, and the settings button is there', JSON.stringify(seen));
    check(await page.waitFor(faceReady, 3000) && oneFace(page.requests), 'bundle: if both files are missing the button loads just one face');
    await page.close();
  }
  {
    const page = await openPage('/web/test/bundle.html?manual', { startOptions: { companions: ['bit'] },
      blocked: ['*/web/dist/companions/bit-*.js'] });
    check(await page.waitFor(faceReady, 3000) && !ofDesigns(page.requests).length,
      'bundle: if the missing file is the usual face, the button shows another');
    await page.close();
  }

  // ---------- desktop, the bundle, under the strict CSP ----------
  {
    const page = await openPage('/web/test/bundle.html');
    const up = await page.waitFor('return Companions.regions().length === 2;');
    check(up, 'bundle: companions appear (two hit regions)');
    check(await page.eval('return Companions.regions().every(r => r.at > r.x && r.at < r.x + r.width);'), 'bundle: and regions() says where the feet are, inside the box');
    check((await page.eval('return Companions.getOptions().companions.join();')) === 'clawd,chrome', 'bundle: data-companions picks who is on screen');
    check(await page.eval('return localStorage.length === 0 && sessionStorage.length === 0;'), 'bundle: nothing is saved before the visitor changes something');
    // The script, then the files of those on screen (and what they share) from its folder: no other
    // companion's file, and no designs until a menu needs them.
    const own = page.requests.filter(u => !u.startsWith('data:'));
    const allowed = ['/web/test/bundle.html', '/web/test/test.css', '/web/dist/companions.min.js', '/web/test/page.js', '/favicon.ico'];
    const PARTS = BASE + '/web/dist/companions/', isPart = u => u.startsWith(PARTS) && u.endsWith('.js');
    check(own.every(u => allowed.some(a => u === BASE + a) || isPart(u)), 'bundle: loads only the page, its files, the script and parts from its folder (no fetches)', own.filter(u => !allowed.some(a => u === BASE + a) && !isPart(u)).join(', '));
    const whose = own.filter(isPart).map(u => u.slice(PARTS.length).replace(/-[A-Z0-9]+\.js$/, '')).filter(n => n !== 'shared').sort();
    check(whose.join() === 'chrome,clawd', 'bundle: at the start it loads the files of those on screen only', whose.join());
    await page.shot('desktop-closed');
    const corner = await rectOf(page, `${SHADOW}.querySelector('.opener')`);
    await page.shot('desktop-opener', { x: corner.l - 12, y: corner.t - 12, width: corner.r - corner.l + 24, height: corner.b - corner.t + 24 });

    // Still, so positions only change by input; at the end of the page, where only its padding is above
    // the fixed page button, so the button's top is a place to stand.
    await page.eval("Companions.setOptions({ motion: 'still' }); scrollTo(0, document.documentElement.scrollHeight);");
    await page.waitFor("return Companions.regions().some(r => r.id === 'clawd');", 5000);
    let list = await settled(page);
    const button = await rectOf(page, "document.getElementById('under')");
    const clawd = list.find(r => r.id === 'clawd');
    await page.eval("window.__companionClicks = []; window.__offClick = Companions.on('click', event => window.__companionClicks.push(event));");
    // Pick it up and let go of it over the page button: the release lands on the button too.
    await drag(page, await onBody(page, clawd), { x: button.x, y: button.b - 10 });
    list = await settled(page);
    const moved = list.find(r => r.id === 'clawd');
    check(moved && Math.abs(center(moved).x - button.x) < 40 && Math.hypot(center(moved).x - center(clawd).x, center(moved).y - center(clawd).y) > 40,
      'bundle: a drag moves a companion', moved ? `from ${Math.round(center(clawd).x)},${Math.round(center(clawd).y)} to ${Math.round(center(moved).x)},${Math.round(center(moved).y)}` : 'gone');
    let clicks = await page.eval('return window.pageClicks.under;');
    check(clicks === 0, 'bundle: releasing a dragged companion over a button does not click it', `clicks ${clicks}`);
    check(await page.eval('return window.__companionClicks.length === 0;'), 'click: dragging a companion does not fire click');
    // (Still puts it on the button's top: the lowest part of its region reaches over the button.)
    const on = await onBody(page, moved, { x: center(moved).x, y: Math.min(button.b - 4, moved.y + moved.height - 2) });
    await click(page, on);
    await sleep(300);
    clicks = await page.eval('return window.pageClicks.under;');
    check(clicks === 0 && on.y > button.t && on.y >= moved.y, 'bundle: a click on a companion standing on a button does not reach the button', `clicks ${clicks}`);
    check(await page.eval("return JSON.stringify(window.__companionClicks) === JSON.stringify([{ id: 'clawd' }]);"), 'click: clicking a companion fires once with its id');
    list = await settled(page);
    let beside = null;
    for (let x = button.l + 6; x < button.r - 6 && !beside; x += 8) {
      const pt = { x, y: button.y };
      if (!list.some(r => pt.x >= r.x - 4 && pt.x <= r.x + r.width + 4 && pt.y >= r.y && pt.y <= r.y + r.height)) beside = pt;
    }
    await click(page, beside);
    await sleep(200);
    check((await page.eval('return window.pageClicks.under;')) === 1, 'bundle: a click next to a companion reaches the page button');
    check(await page.eval('return window.__companionClicks.length === 1;'), 'click: clicking next to a companion does not fire click');
    await page.eval('window.__offClick();');
    await page.eval('scrollTo(0, 0);');
    await page.waitFor('return Companions.regions().length === 2;', 5000);
    await settled(page);
    const link = await rectOf(page, "document.getElementById('link')");
    await click(page, link);
    await sleep(200);
    check((await page.eval('return window.pageClicks.link;')) === 1, 'bundle: a click on empty page area reaches a link');

    // A hidden tab stops frames; showing it again continues without a jump in animation time.
    const idle = await page.eval(`let frames = 0;
      const off = Companions.on('frame', () => frames++);
      await new Promise(r => setTimeout(r, 1100)); off(); return frames;`);
    check(idle > 0 && idle <= 15, 'bundle: a settled Still page draws about ten times a second', idle);
    await page.eval("Companions.setOptions({ motion: 'moving' });");
    await page.eval(`window.__frames = []; window.__offFrames = Companions.on('frame', t => window.__frames.push([t, performance.now()]));`);
    await sleep(400);
    await page.eval(`Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange')); window.__hiddenAt = window.__frames.length;`);
    await sleep(800);
    const whileHidden = await page.eval('return window.__frames.length - window.__hiddenAt;');
    check(await page.eval('return ![...__test.watched.values()].some(nodes => nodes.includes(document));'), 'bundle: a hidden tab stops watching the page');
    await page.eval(`delete document.visibilityState; delete document.hidden; document.dispatchEvent(new Event('visibilitychange'));`);
    await sleep(400);
    const frames = await page.eval('return { list: window.__frames, at: window.__hiddenAt };');
    const before = frames.list[frames.at - 1], after = frames.list[frames.at];
    check(whileHidden === 0, 'bundle: a hidden tab stops the frames', `${whileHidden} frames while hidden`);
    check(after && after[0] - before[0] < 120 && after[1] - before[1] > 700, 'bundle: showing the tab again continues without a time jump',
      after ? `animation time +${Math.round(after[0] - before[0])} ms over ${Math.round(after[1] - before[1])} ms` : 'no frames after');
    const gaps = frames.list.slice(frames.at + 2).map((f, i, a) => (i ? f[1] - a[i - 1][1] : null)).filter(Boolean);
    const fps = gaps.length ? 1000 / (gaps.reduce((s, g) => s + g, 0) / gaps.length) : 0;
    check(fps > 24 && fps < 36, 'bundle: draws at about 30 frames a second', `${fps.toFixed(1)} fps`);
    await page.eval("window.__offFrames(); Companions.setOptions({ motion: 'still' });");

    // The settings sheet: from the round button, Escape closes it and focus goes back. The menu's
    // file loads when the pointer comes over the button, before the click.
    const opener = await rectOf(page, `${SHADOW}.querySelector('.opener')`);
    const menuFile = () => page.requests.some(u => /\/web\/dist\/companions\/menu-[A-Z0-9]+\.js$/.test(u));
    check(!menuFile(), 'bundle: the menu\'s file is not loaded before the visitor reaches for the settings');
    await mouse(page, 'mouseMoved', opener.x, opener.y, { button: 'none', buttons: 0 });
    let reached = false;
    for (let i = 0; i < 60 && !(reached = menuFile()); i++) await sleep(50);
    check(reached, 'bundle: the pointer over the settings button loads the menu\'s file');
    await click(page, opener);
    const opened = await page.waitFor(`return ${SHADOW}.querySelector('dialog')?.open;`, 3000);
    check(opened, 'bundle: the settings button opens the sheet');
    check(await page.eval(`const a = (() => { ${focusedExpr} })(); return ${SHADOW}.querySelector('dialog').contains(a);`), 'bundle: focus moves into the sheet');
    // (The first time it opens, every companion's design loads for the pictures, a file for each group.)
    check(await page.waitFor(`return !!${SHADOW}.querySelector(${JSON.stringify(MENU.is)});`, 5000), 'bundle: the sheet holds the settings menu');
    const designsFiles = ofDesigns(page.requests);
    check(designsFiles.length > 1 && designsFiles.length === designsWritten() && new Set(designsFiles).size === designsFiles.length, 'bundle: opening the sheet loads all files with the designs, each once', designsFiles.join(', '));
    // The page of one not on screen: its description comes with the designs, its switches with its
    // file.
    const termiAbout = await page.eval(`const s = ${SHADOW}, moment = () => new Promise(r => setTimeout(r, 50)); ${MENU.about}`);
    check(termiAbout.length > 0, 'bundle: the page of one not on screen shows its description', termiAbout);
    await page.eval(`const s = ${SHADOW}; ${MENU.moves}`);
    check(await page.waitFor(`return ${SHADOW}.querySelectorAll(${JSON.stringify(MENU.move)}).length > 0;`, 5000),
      "bundle: the page of one not on screen shows its switches once its file has loaded");
    await page.eval(`const s = ${SHADOW}; ${MENU.back} localStorage.clear();`);
    await sleep(200);
    await page.shot('desktop-open');
    await key(page, 'Escape');
    check(await page.waitFor(`return !${SHADOW}.querySelector('dialog').open;`, 2000), 'bundle: Escape closes the sheet');
    check(await page.waitFor(`const a = (() => { ${focusedExpr} })(); return a === ${SHADOW}.querySelector('.opener');`, 2000), 'bundle: focus returns to the settings button');

    // From a data-companions-settings element; a click beside the sheet closes it.
    const customize = await rectOf(page, "document.getElementById('customize')");
    await click(page, customize);
    check(await page.waitFor(`return ${SHADOW}.querySelector('dialog').open;`, 2000), 'bundle: a data-companions-settings element opens the sheet');
    await click(page, { x: 40, y: 400 });
    check(await page.waitFor(`return !${SHADOW}.querySelector('dialog').open;`, 2000), 'bundle: a click beside the sheet closes it');
    check(await page.waitFor(`return document.activeElement === document.getElementById('customize');`, 2000), 'bundle: focus returns to the element that opened it');

    // The visitor's Pause choice: Hidden takes them off the page and stops the frames, for this visit.
    await page.eval("Companions.setOptions({ motion: 'hidden' });");
    await sleep(300);
    const hiddenState = await page.eval(`const f = window.__test.frames; await new Promise(r => setTimeout(r, 400));
      return { frames: window.__test.frames - f, canvas: ${SHADOW}.querySelector('canvas').hidden, saved: sessionStorage.getItem('companions.motion') };`);
    check(hiddenState.frames === 0 && hiddenState.canvas && hiddenState.saved === 'hidden', 'bundle: Pause > Hidden hides them, stops frames and is kept for the visit', JSON.stringify(hiddenState));
    await page.eval("Companions.setOptions({ motion: 'moving' });");
    check(await page.waitFor('return Companions.regions().length === 2 && Companions.getOptions().alive;', 3000), 'bundle: Pause > Moving brings them back');

    // A second copy of the script does nothing but say so, once.
    await page.eval(`window.__api = window.Companions;
      for (let i = 0; i < 2; i++) document.head.append(Object.assign(document.createElement('script'), { src: '/web/dist/companions.min.js', className: 'duplicate' }));`);
    await sleep(800);
    const duplicates = page.logs.filter(l => l.level === 'warning' && /more than once/.test(l.text)).length;
    check(duplicates === 1 && await page.eval("return window.__api === window.Companions && document.querySelectorAll('companions-overlay').length === 1;"),
      'bundle: a duplicate script tag warns once and does nothing', `${duplicates} warnings`);
    await page.eval("document.querySelectorAll('script.duplicate').forEach(s => s.remove());");   // the check's own

    // How long start() takes with every companion (the bundle builds all of them), and the first open.
    const load = await page.eval(`const script = performance.getEntriesByType('resource').find(e => e.name.endsWith('companions.min.js'));
      return { download: script.responseEnd, overlay: window.__test.overlayAt };`);
    notes.push(`the script arrived at ${load.download.toFixed(0)} ms; its overlay was up (parsed, run, designs ready) at ${load.overlay.toFixed(0)} ms`);
    const observed = `[...__test.watched.values()].flat().filter(n => n.matches?.('canvas.pic'))`;
    await page.eval(`${SHADOW}.querySelector('[data-focus="add"]').click();`);
    check(await page.waitFor(`return ${observed}.length > 5;`), 'destroy: offscreen pictures are waiting');
    await page.eval(`const s = ${SHADOW}; ${MENU.back} s.querySelector('[data-focus="kind:size"]').click();`);
    check(await page.waitFor(`return !!${SHADOW}.querySelector('input[data-focus="size"]');`), 'destroy: the size slider is there');
    check(await page.eval(`return !${observed}.some(n => !n.isConnected);`), 'leaving the list releases its offscreen pictures');
    const ended = await page.eval(`const before = __test.listeners.size;
      ${SHADOW}.querySelector('input[data-focus="size"]').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      const pulling = __test.listeners.size > before;
      await Companions.destroy();
      return { pulling, listeners: __test.listeners.size, pictures: ${observed}.length };`);
    check(ended.pulling && !ended.listeners, 'destroy: a pull in progress releases its window listeners', JSON.stringify(ended));
    check(!ended.pictures, 'destroy: even detached pictures are no longer watched', JSON.stringify(ended));
    check(await page.eval('await Companions.destroy(); return !__test.timers.size;'), 'destroy: no timers at resolution after loading every design');
    const cost = await page.eval(`
      let t = performance.now(); await Companions.start(); const start = performance.now() - t;
      t = performance.now(); Companions.openSettings(); const open = performance.now() - t; Companions.closeSettings();
      return { start, open, count: Companions.designs().length };`);
    notes.push(`start() with all ${cost.count} companions: ${cost.start.toFixed(0)} ms; the call of openSettings() alone, before the menu is made: ${cost.open.toFixed(0)} ms`);

    // destroy() takes away everything it added; start() works again afterwards.
    await page.eval('await Companions.destroy();');
    await sleep(700);
    const after1 = await leftOver(page);
    check(!after1.elements && !after1.sheets, 'bundle: destroy() leaves no added DOM nodes or styles', `${after1.elements} elements`);
    check(!after1.listeners.length && !after1.observers, 'bundle: destroy() leaves no listeners on window, document or the viewport, and no observers', `${after1.listeners.join(', ')}; ${after1.observers} observers`);
    check(!after1.frames && !after1.timers, 'bundle: destroy() leaves no frames or timers running', `${after1.frames} frames, ${after1.timers} timers`);
    const again = await page.eval(`const a = Companions.start(), b = Companions.start(); await a;
      await new Promise(r => setTimeout(r, 600)); return { same: a === b, regions: Companions.regions().length };`);
    check(again.same && again.regions === 2, 'bundle: start() works again after destroy() (and a second call returns the same start)');
    const restart = await page.eval(`let count = 0; Companions.on('start', () => count++);
      const end = Companions.destroy(), one = Companions.start({ size: 5 }), two = Companions.start({ size: 7 });
      await Promise.allSettled([end, one, two]);
      const size = Companions.getOptions().size, hosts = document.querySelectorAll('companions-overlay').length;
      await Companions.destroy();
      return one === two && count === 1 && size === 5 && hosts === 1 && !document.querySelector('companions-overlay');`);
    check(restart && nothing(await leftOver(page)), 'restart: calls during destroy share the first options and the next destroy removes everything');
    check(!(await page.eval('return window.__test.violations;')).length, 'bundle: no CSP violations', (await page.eval('return window.__test.violations;')).join(', '));
    reportLogs(page, 'bundle');
    await page.close();
  }

  // ---------- a page's own menu, and the visitor's saved choices ----------
  {
    const page = await openPage('/web/test/bundle.html');
    await page.waitFor('return Companions.regions().length === 2;');
    const api = await page.eval(`const designs = Companions.designs(), skins = Companions.skins('clawd'), outfits = Companions.outfits('clawd');
      const c = document.createElement('canvas'); c.width = c.height = 64; Companions.drawPortrait(c, 'clawd');
      const painted = c.getContext('2d').getImageData(0, 0, 64, 64).data.some(v => v > 0);
      const b = document.createElement('canvas'); b.id = 'bubble'; Object.assign(b.style, { position: 'fixed', left: '300px', top: '120px' }); document.body.append(b);
      const bubble = Companions.drawBubble(b, 'Customize us!');
      return { designs: designs.length, first: designs[0], clawd: designs.find(d => d.id === 'clawd'), groups: Companions.groups(), skins: skins.length,
        rainbow: skins.find(s => s.key === 'rainbow')?.swatch, original: skins[0].swatch, outfits: Object.keys(outfits),
        sizes: Companions.sizes().map(s => s.label).join(), painted, bubble, wave: typeof Companions.wave('chrome') };`);
    check(api.designs === ALL && api.first.name === 'Bit' && api.clawd.about && api.groups[0] === 'Originals' && /gradient/.test(api.rainbow)
      && api.original && api.outfits.includes('head') && api.sizes === 'Tiny,Small,Normal,Big,Huge' && api.painted
      && api.bubble.width > 40 && api.wave === 'boolean',
      'page API: designs, groups, skins with swatches, outfits, sizes, a portrait and a bubble, no engine imports', JSON.stringify(api).slice(0, 160));
    const bubble = await rectOf(page, "document.getElementById('bubble')");
    await page.shot('page-bubble', { x: bubble.l - 4, y: bubble.t - 4, width: bubble.r - bubble.l + 8, height: bubble.b - bubble.t + 8 });
    // One that isn't on screen is listed (the script has only ids, names and groups), but its looks and
    // description need its design: load() brings it in its own file, and it goes on screen with that.
    const later = await page.eval(`let early = ''; try { Companions.skins('ferris'); } catch (e) { early = e.message; }
      const about = () => Companions.designs().find(d => d.id === 'ferris').about;
      const aboutBefore = about();
      await Companions.load(['ferris']);
      const skins = Companions.skins('ferris').length, aboutAfter = about();
      await Companions.setOnScreen('ferris', true);
      await new Promise(r => setTimeout(r, 300));
      return { early, aboutBefore, aboutAfter, skins, on: Companions.getOptions().companions.join(), shown: Companions.regions().some(r => r.id === 'ferris') };`);
    const ferrisFile = page.requests.filter(u => /\/web\/dist\/companions\/ferris-[A-Z0-9]+\.js$/.test(u));
    check(/isn't loaded yet/.test(later.early) && later.aboutBefore === '' && later.aboutAfter.length > 0 && later.skins > 0
      && later.on === 'clawd,chrome,ferris' && later.shown && ferrisFile.length === 1,
      'page API: load() of one brings its own file, with its looks and description, and setOnScreen() puts it there', JSON.stringify(later));
    const everyDesign = () => ofDesigns(page.requests).length, before = everyDesign();
    await page.eval('await Companions.load();');
    check(before === 0 && everyDesign() === designsWritten(), 'page API: the files with the designs come only when they are all asked for, each once', `${before}, then ${everyDesign()}`);
    // When the settings button's face can't be drawn, the page still hears who left.
    const heard = await page.eval(`const face = ${SHADOW}.querySelector('.opener canvas'), report = console.error, heard = [], reported = [];
      const off = Companions.on('change', c => heard.push(c.type + ' ' + c.id));
      face.getContext = () => { throw new Error('no face'); }; console.error = e => reported.push(e.message);
      await Companions.setOnScreen('ferris', false);
      off(); delete face.getContext; console.error = report;
      return { heard, reported };`);
    check(heard.heard.includes('onScreen ferris') && heard.reported.includes('no face'),
      "page API: a settings button that can't draw its face doesn't swallow the change", JSON.stringify(heard));
    // The visitor takes Clawd off and makes them bigger: that wins over the page's options next time.
    await page.eval("Companions.setOnScreen('clawd', false); Companions.setOptions({ size: 6 });");
    const kept = await page.eval('return Object.keys(localStorage).sort().join();');
    await page.send('Page.reload');
    await page.waitFor('return Companions.regions().length === 1;');
    const reloaded = await page.eval('return Companions.getOptions();');
    check(kept === 'companions.onScreen,companions.size' && reloaded.companions.join() === 'chrome' && reloaded.size === 6,
      "saved choices: the visitor's choices win over the page's options", `${kept}; ${reloaded.companions.join()} at ${reloaded.size}`);
    // A saved list with only companions that are gone counts as none: the page's own come.
    const startWith = async saved => {                   // who comes then, or why they didn't start
      await page.eval(`localStorage.setItem('companions.onScreen', ${JSON.stringify(JSON.stringify(saved))}); window.__leaving = true;`);
      await page.send('Page.reload');
      const up = await page.waitFor('return !window.__leaving && !!Companions.getOptions();', 5000);
      return up ? page.eval('return Companions.getOptions().companions.join();') : 'did not start: ' + pageErrors(page).at(-1)?.text;
    };
    const gone = await startWith(['gone', 'lost']);
    check(gone === 'clawd,chrome', "saved choices: with only companions that are gone the page's own come, as if nothing was saved", gone);
    check(await page.eval(`await Companions.setOnScreen('chrome', false);
      return JSON.parse(localStorage['companions.onScreen']).join() === 'gone,lost,clawd';`),
      'saved choices: an edit keeps the other default companion and absent designs');
    // With everyone taken off nobody comes, and the settings button still shows its face.
    const start = page.requests.length, nobody = await startWith([]);
    const face = await page.waitFor(faceReady, 3000);
    check(oneFace(page.requests.slice(start)), 'saved choices: an empty cast loads one face without the files with the designs');
    check(nobody === '' && face, 'saved choices: with everyone taken off nobody comes, and the settings button has its face', `on screen: "${nobody}"; face: ${face}`);
    const parked = (watched = CORNERS) => page.eval(`const f = __test.frames; await new Promise(r => setTimeout(r, 400));
      return __test.frames === f && ${watched};`);
    await sleep(300);
    check(await parked(), 'saved choices: an empty cast requests no frames and watches only what comes to the corners of the settings button');
    check(await page.eval(`return await Promise.race([Companions.party().then(ids => ids.length === 0),
      new Promise(r => setTimeout(() => r(false), 3000))]);`), 'a party with nobody ends without waiting for a frame');
    await page.eval(`Companions.setOptions({ motion: 'still' });
      window.__puff = 0; Companions.on('frame', () => { if (window.__played) __puff++; });
      Companions.showMe('clawd', 'think').then(ok => { window.__played = ok; });`);
    check(await page.waitFor("return Companions.regions().some(r => r.id === 'clawd');", 4000) && await page.waitFor('return window.__played;'),
      'Show me: a visitor wakes an empty page');
    await sleep(1500);
    check(await page.eval('return __puff > 2;') && await parked(), 'Show me: the last puff plays before the page rests again');
    await page.eval('Companions.pause(); Companions.resume();');
    check(await parked(), 'resuming the page leaves an empty cast at rest');
    await page.eval("await Companions.setOnScreen('bit', true);");
    check(await page.waitFor("return Companions.regions().some(r => r.id === 'bit');", 4000), 'a new companion wakes an empty page');
    await page.eval("await Companions.setOnScreen('bit', false);");
    check(await page.waitFor('return !Companions.regions().length;') && await page.waitFor(`return ${CORNERS};`),
      'the page rests once the last companion and its puff are gone');
    await page.eval("Companions.pause(); await Companions.setOnScreen('bit', true);");
    check(await parked('!__test.watched.size'), 'a new companion releases the empty cast pause but respects the page pause');
    await page.eval('Companions.resume();');
    check(await page.waitFor("return Companions.regions().some(r => r.id === 'bit');", 4000), 'resuming the page reveals the new companion');
    await page.eval('await Companions.reset();');
    await page.waitFor('return Companions.regions().length === 2;');
    const reset = await page.eval('return { options: Companions.getOptions(), stored: localStorage.length };');
    check(reset.options.companions.join() === 'clawd,chrome' && reset.options.size === 4 && reset.stored === 0,
      "saved choices: reset() forgets them and starts again with the page's options", JSON.stringify(reset));
    reportLogs(page, 'page API');
    await page.close();
  }

  // ---------- a booking form: its fields are named like the DOM's own properties, which they hide ----------
  for (const phone of [false, true]) {
    const label = `a booking form${phone ? ' on a phone' : ''}`;
    const page = await openPage('/web/test/world/forms.html?embed=clawd,chrome', phone ? { width: 390, height: 844, mobile: true, touch: true } : {});
    check(await page.waitFor(`return Companions.regions().length === ${phone ? 1 : 2};`), `${label}: the companions start`);
    const did = await page.eval(`
      const form = document.querySelector('#booking'), hidden = form.matches instanceof HTMLElement && form.closest instanceof HTMLElement;
      for (const type of ['pointerover', 'pointerdown', 'focusin', 'focusout', 'click']) form.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
      form.setAttribute('data-companions-settings', '');
      form.dispatchEvent(new Event('click', { bubbles: true, cancelable: true }));
      return hidden;`);
    check(did && await page.waitFor(`return ${SHADOW}.querySelector('dialog')?.open;`), `${label}: a click on the form opens the settings when it's marked for them`);
    reportLogs(page, label);
    await page.close();
  }

  // ---------- something of the page that the script can't work with: it gets out of the page's way ----------
  // (a form named like a method of the document hides that method: document.createRange is the form)
  const hideMethod = name => `const form = document.createElement('form'); form.setAttribute('name', '${name}'); document.body.append(form);`;
  // The page's own button at a place (numbers, or words of the page's script), counting its clicks.
  const buttonAt = (x, y, size) => `const button = Object.assign(document.createElement('button'), { id: 'its-own', textContent: 'Buy' });
    Object.assign(button.style, { position: 'fixed', margin: 0, left: ${x} + 'px', top: ${y} + 'px', width: '${size}px', height: '${size}px' });
    window.__bought = 0; button.addEventListener('click', () => window.__bought++); document.body.append(button);`;
  const ourLines = page => page.logs.filter(l => ['error', 'warning'].includes(l.level));
  for (const touch of [false, true]) {
    const page = await openPage('/web/test/spots.html', { touch, mobile: touch, parsed: buttonAt(12, 752, 36) });
    await page.waitFor('return !!window.Companions;');
    await page.eval("await Companions.start({ companions: ['bit'] });");
    const at = { x: 30, y: 770 }, press = () => (touch ? tap(page, at) : click(page, at));
    const button = `${SHADOW}.querySelector('.opener')`;
    const moved = `const b = ${button}; return !b.hidden && b.getBoundingClientRect().left > 100 && document.elementFromPoint(30,770).id === 'its-own';`;
    const clear = await page.waitFor(moved, 2000);
    await press();
    check(clear && await page.waitFor('return __bought === 1;', 1000), `opener: the page button gets the first ${touch ? 'tap' : 'click'}`);
    await page.eval(`Companions.setOptions({ motion: 'hidden' });
      const b = document.getElementById('its-own'); b.style.position = 'absolute'; b.style.top = '1152px';`);
    check(await page.waitFor(`return ${button}.getBoundingClientRect().left === 12;`, 2000), 'opener: back in the free corner in Hidden');
    await page.eval('scrollTo(0,400);');
    check(await page.waitFor(moved, 2000), 'opener: scroll in Hidden frees the page button again');
    await press();
    check(await page.waitFor('return __bought === 2;', 1000), 'opener: the page still gets the click in Hidden');
    check(await page.eval(`const r = ${button}.getBoundingClientRect(); Companions.pause();
      return r.width && !${button}.getClientRects().length && document.elementFromPoint(r.x + 18, r.y + 18)?.localName !== 'companions-overlay';`),
      'opener: a page pause gives up its corner immediately');
    await page.eval('Companions.resume();');
    check(await page.waitFor(moved, 2000), 'opener: resume restores it in a free corner');
    await page.eval(`const b = document.getElementById('its-own');
      Object.assign(b.style, { position: 'fixed', inset: '0', width: '100%', height: '100%' });`);
    check(await page.waitFor(`return ${button}.hidden && document.elementFromPoint(30, 770).id === 'its-own';`, 2000),
      'opener: no button when all four corners are in use');
    reportLogs(page, 'opener');
    await page.close();
  }
  // Nor does it stay on something of the page that comes under it while nobody is seen: with nobody on the page, or while somebody
  // types on a phone. Nothing scrolls here and no window changes its size.
  for (const typing of [false, true]) {
    const page = await openPage('/web/test/bundle.html?manual', typing ? { width: 390, height: 844, mobile: true, touch: true } : {});
    await page.waitFor('return !!window.Companions;');
    await page.eval(`await Companions.start({ companions: ['bit'] }); ${typing ? "document.getElementById('field').focus();" : "await Companions.setOnScreen('bit', false);"}`);
    const button = `${SHADOW}.querySelector('.opener')`, still = `if (${button}.hidden) dispatchEvent(new Event('resize')); const f = __test.frames, y = scrollY; await new Promise(r => setTimeout(r, 500));
      return f === __test.frames && y === scrollY && ${typing ? `${SHADOW}.querySelector('.stage').hidden` : '!Companions.regions().length'} && !${button}.hidden;`;
    const rests = await page.waitFor(still, 15000), { x, y, l, t } = await rectOf(page, button);
    await page.eval(buttonAt(l, t, 36));
    const clear = await page.waitFor(`const r = ${button}.getBoundingClientRect(); return (!r.width || r.left !== ${l} || r.top !== ${t}) && document.elementFromPoint(${x}, ${y}).id === 'its-own';`, 2000);
    await (typing ? tap : click)(page, { x, y });
    check(rests && clear && await page.waitFor('return __bought === 1;', 1000),
      `opener: a button of the page that comes under it ${typing ? 'while somebody types on a phone' : 'with nobody on the page'} gets the first ${typing ? 'tap' : 'click'}`);
    reportLogs(page, 'opener, nobody seen');
    await page.eval('localStorage.clear();');                 // (who is on the page is remembered, for the pages after this one, too)
    await page.close();
  }
  // Whoever is on the floor isn't disturbed when the button changes its corner: the floor's ends stay where they are.
  for (const phone of [false, true]) {
    const page = await openPage('/web/test/spots.html', phone ? { width: 390, height: 844, mobile: true, touch: true } : {});
    await page.waitFor('return !!window.Companions;');
    const { ends, width } = await page.eval(`const { createPageWorld } = await import('/web/page-world.js'), { createOverlay } = await import('/web/overlay.js'), out = [];
      const cover = (...at) => { const b = document.createElement('button'); b.style.cssText = 'position: fixed; width: 60px; height: 60px; ' + at.map(side => side + ': 0').join('; '); document.body.append(b); };
      for (const button of [true, false]) {
        const overlay = createOverlay({ body: () => document.body, button }), world = createPageWorld({ exclude: [overlay.host], overlay });
        const b = overlay.opener, where = () => (!b ? 'without' : b.hidden ? 'none' : (parseFloat(b.style.top) > innerHeight / 2 ? 'bottom ' : 'top ') + (parseFloat(b.style.left) < innerWidth / 2 ? 'left' : 'right'));
        const look = async at => {                            // (a slow machine can take more than one try for a corner)
          let floor;
          for (let i = 0; i < 10 && (!floor || where() !== at); i++) { await new Promise(r => setTimeout(r, 250)); floor = world.snapshot().floor; }
          out.push([where(), Math.round(floor.x1), Math.round(floor.x2)].join());
        };
        await look(button ? 'bottom left' : 'without');
        if (button) for (const [at, next] of [['bottom left', 'bottom right'], ['bottom right', 'top left'], ['top left', 'top right'], ['top right', 'none']]) { cover(...at.split(' ')); await look(next); }
        world.destroy(); overlay.destroy();
      }
      return { ends: out.join('|'), width: document.documentElement.clientWidth };`);
    check(ends === ['bottom left', 'bottom right', 'top left', 'top right', 'none'].map(at => `${at},56,${width - 56}`).join('|') + `|without,0,${width}`,
      `floor${phone ? ' (phone)' : ''}: its ends stay the same whatever corner the button is in, or none; without the button it has all of the edge`, ends);
    reportLogs(page, 'floor');
    await page.close();
  }
  {
    const page = await openPage('/web/test/spots.html');
    await page.waitFor('return !!window.Companions;');
    await page.eval(`const css = new CSSStyleSheet(); css.replaceSync('body:last-child #box { background: navy }');
      document.adoptedStyleSheets = [css];`);
    const picture = async () => (await page.send('Page.captureScreenshot', { clip: { x: 340, y: 380, width: 100, height: 24, scale: 1 } })).data;
    const before = await picture();
    const layout = await page.eval(`const box = document.querySelector('#box'), before = box.getBoundingClientRect().toJSON();
      await Companions.start({ settingsButton: false }); Companions.setOptions({ motion: 'hidden' });
      return document.body.matches('body:last-child') && !document.querySelector('companions-probe')
        && !!${SHADOW}.querySelector('companions-probe') && JSON.stringify(box.getBoundingClientRect()) === JSON.stringify(before);`);
    check(layout && before === await picture(), 'overlay: body stays the last child, the probe is private and page geometry and pixels stay put');
    await page.eval("Companions.setOptions({ motion: 'moving' });");
    check(await page.eval(`await Companions.destroy(); const mount = document.createElement('div'); document.body.append(mount);
      await Companions.start({ mount }); return mount.firstChild === document.querySelector('companions-overlay');`),
      'overlay: a page can supply its own mount');
    const up = `const s = ${SHADOW}; return s.querySelector('.target')?.getClientRects().length && !s.querySelector('.opener').hidden;`;
    for (const [style, value] of [['transform', 'translateX(60px)'], ['zoom', '1.5'], ['opacity', '0']]) {
      const before = await page.waitFor(up, 2000);
      const { x, y } = await rectOf(page, `${SHADOW}.querySelector('.opener')`);
      await page.eval(`document.documentElement.style.${style} = '${value}'; scrollTo(0,100);`);
      check(before && await page.waitFor(`const s = ${SHADOW}; return !s.querySelector('.target')?.getClientRects().length
        && !s.querySelector('.opener').getClientRects().length && document.elementFromPoint(${x},${y})?.localName !== 'companions-overlay';`, 2000),
        `overlay: no targets when root ${style} hides or displaces them`);
      await page.eval(`document.documentElement.style.${style} = ''; scrollTo(0,0);`);
    }
    check(await page.waitFor(up), 'overlay: targets return with normal geometry');
    reportLogs(page, 'overlay');
    await page.close();
  }
  {
    // Something of the body's own that moves what is fixed in it: they can't be where they belong once the page scrolls.
    // (flow-root: the body begins at the very top, not where the margin of what is in it ends.)
    const page = await openPage('/web/test/spots.html');
    await page.waitFor('return !!window.Companions;');
    await page.eval("Object.assign(document.body.style, { filter: 'grayscale(.1)', display: 'flow-root' }); await Companions.start({ companions: ['bit'] });");
    const up = `const s = ${SHADOW}; return s.querySelector('.target')?.getClientRects().length && !s.querySelector('.opener').hidden;`;
    const said = () => page.logs.filter(l => l.level === 'warning' && /body.*`mount`/.test(l.text)).length;
    const there = await page.waitFor(up);
    await page.eval('scrollTo(0, 100);');
    const off = await page.waitFor(`return ${SHADOW}.querySelector('.stage').hidden;`, 1500), early = said();
    for (let i = 0; i < 50 && !said(); i++) await sleep(100);
    await sleep(500);
    check(there && off && !early && said() === 1, 'overlay: hidden for good by a filter on the body, one warning says why and names mount', JSON.stringify({ there, off, early, said: said() }));
    await page.eval("await Companions.destroy(); await Companions.start({ companions: ['bit'], mount: document.documentElement });");
    check(await page.waitFor(up), 'overlay: in a mount beside that body they are there');
    reportLogs(page, 'overlay, a filter on the body');
    await page.close();
  }
  {
    // Our own page moves the whole layer, by its style and in an animation: they stay in sight and go along. Any other way hides them.
    const page = await openPage('/web/test/spots.html', { startOptions: { companions: ['bit'] } });
    await page.waitFor(`return window.__started && ${SHADOW}?.querySelector('.target')?.getClientRects().length;`);
    const at = `const layer = document.querySelector('companions-overlay'), stage = ${SHADOW}.querySelector('.stage'), top = () => (stage.hidden ? null : Math.round(stage.getBoundingClientRect().top));`;
    const seen = `const tops = []; for (let i = 0; i < 20; i++) { await new Promise(requestAnimationFrame); tops.push(top()); }`;
    const inline = await page.eval(`return await (async () => { ${at} const was = top(); layer.style.translate = '0 120px'; ${seen} return [...new Set(tops)].map(one => one === null ? 'hidden' : one - was); })();`);
    const moved = await page.eval(`return await (async () => { ${at} layer.style.translate = ''; await new Promise(requestAnimationFrame); const was = top(), run = layer.animate({ translate: ['0 0', '0 200px'] }, { duration: 600, fill: 'forwards' });
      const tops = []; let isOver = false; run.finished.then(() => { isOver = true; }); while (!isOver) { await new Promise(requestAnimationFrame); tops.push(top()); } await new Promise(requestAnimationFrame);
      const end = top() - was; run.cancel(); return { hidden: tops.filter(one => one === null).length, on: new Set(tops).size, end }; })();`);
    const scaled = await page.eval(`return await (async () => { ${at} layer.style.scale = '.9'; ${seen} const off = tops.at(-1) === null; layer.style.scale = ''; return off; })();`);
    check(inline.join() === '120' && !moved.hidden && moved.on > 3 && moved.end === 200 && scaled, 'overlay: moved as a whole by its own translate, set or animated, they stay in sight; scaled they are hidden', JSON.stringify({ inline, moved, scaled }));
    reportLogs(page, 'overlay: moved');
    await page.close();
  }
  {
    // A page whose router swaps the body: for a copy of it, which has an empty copy of the overlay in it, as the pages that some
    // routers keep for Back and Forward do, and for the old body itself.
    const page = await openPage('/web/test/spots.html');
    await page.waitFor('return !!window.Companions;');
    await page.eval("await Companions.start({ companions: ['bit'] });");
    const one = `const all = document.querySelectorAll('companions-overlay'), s = all[0]?.shadowRoot; if (all.length !== 1 || all[0].parentNode !== document.body || s.querySelector('.opener').hidden) return false;`;
    const seen = `${one} return !!s.querySelector('.target')?.getClientRects().length;`, copy = 'document.body.replaceWith(document.body.cloneNode(true));';
    const before = await page.waitFor(seen);
    await page.eval(`window.__old = document.body; ${copy}`);
    check(before && await page.waitFor(seen, 5000), 'swapped body: the companions and the settings button are on the new one');
    await page.eval('document.body.replaceWith(__old);');
    check(await page.waitFor(seen, 5000), 'swapped body: and on the old one when it comes back');
    await page.eval('Companions.openSettings();');
    const open = await page.waitFor(`return ${SHADOW}.querySelector('dialog')?.matches(':modal');`);
    await page.eval(copy);
    check(open && await page.waitFor(`${one} return !s.querySelector('dialog').open;`, 5000), 'swapped body: the settings that were open on the page before are closed');
    await page.eval('Companions.openSettings();');
    check(await page.waitFor(`return ${SHADOW}.querySelector('dialog').matches(':modal');`, 5000), 'swapped body: and open again');
    await page.eval("Companions.closeSettings(); Companions.setOptions({ motion: 'hidden' });");
    await sleep(500);
    await page.eval(copy);
    check(await page.waitFor(`${one} return true;`, 2000), 'swapped body: in Hidden the settings button is on the new one');
    await page.eval(`Companions.setOptions({ motion: 'moving' });`);
    check(await page.waitFor(seen, 5000), 'swapped body: and after Hidden the companions are there');
    // Without the button nobody watches the page in Hidden: the settings still open on the new body.
    await page.eval(`await Companions.destroy(); await Companions.start({ companions: ['bit'], settingsButton: false });
      Companions.setOptions({ motion: 'hidden' }); ${copy} Companions.openSettings();`);
    check(await page.waitFor(`return ${SHADOW}?.querySelector('dialog')?.matches(':modal');`, 5000), 'swapped body: the settings open in Hidden without the button, too');
    await page.eval(`await Companions.destroy(); ${copy}`);
    await sleep(600);
    check(await page.eval("return !document.querySelector('companions-overlay');"), 'swapped body: after destroy() they stay away');
    await page.eval(`window.__mount = document.createElement('div'); document.body.append(__mount);
      await Companions.start({ companions: ['bit'], mount: __mount, settingsButton: true }); Companions.setOptions({ motion: 'moving' });
      document.body.replaceWith(document.createElement('body'));`);
    await sleep(600);
    check(await page.eval("return !document.querySelector('companions-overlay') && __mount.firstChild.localName === 'companions-overlay';"),
      "swapped body: in a mount of the page's own they stay in that, and nothing is put back");
    reportLogs(page, 'swapped body');
    await page.close();
  }
  {
    // On a phone, out of a field that somebody types in. (Not every browser says that a field has gone: here none does.)
    const page = await openPage('/web/test/bundle.html?manual', { width: 390, height: 844, mobile: true, touch: true });
    await page.waitFor('return !!window.Companions;');
    await page.eval(`await Companions.start({ companions: ['bit'] });
      addEventListener('blur', e => e.stopImmediatePropagation(), true); document.getElementById('field').focus();`);
    const typing = await page.waitFor(`return ${SHADOW}.querySelector('.stage').hidden;`, 3000);
    await page.eval('document.body.replaceWith(document.body.cloneNode(true));');
    check(typing && await page.waitFor(`const s = ${SHADOW}; return !s.querySelector('.stage').hidden && !!s.querySelector('.target');`, 5000),
      'swapped body (phone): the companions are back once the field that somebody typed in has gone with the old one');
    reportLogs(page, 'swapped body, phone');
    await page.close();
  }
  {
    const page = await openPage('/web/test/world/blog.html?embed=clawd', { parsed: hideMethod('addEventListener') });
    await sleep(1500);
    await page.eval(buttonAt(12, 752, 36));               // (where the settings opener is)
    const left = await leftOver(page, 2);
    await click(page, { x: 30, y: 770 });
    check(nothing(left) && await page.eval('return window.__bought === 1;'), "a page it can't start on: nothing of it is left, and the page's button in its corner gets the click", JSON.stringify(left));
    const lines = ourLines(page);
    check(lines.length === 1 && /could not start.*addEventListener/s.test(lines[0].text), "a page it can't start on: one line in the console says why", lines.map(l => l.text.slice(0, 120)).join(' | '));
    const later = await page.eval("document.querySelector('form[name=addEventListener]').remove(); await Companions.start(); await new Promise(r => setTimeout(r, 600)); return Companions.regions().length;");
    check(later === 1, "a page it can't start on: once that is gone, start() works");
    await page.close();
  }
  {
    // The page's listeners fail one after the other: while the page is first looked at, once the companions are made, when
    // they begin to move, and in the middle of what they hear of the pointer and the keys.
    const page = await openPage('/web/test/bundle.html?manual');
    await page.waitFor('return !!window.Companions;');
    for (const type of ['scroll', 'visibilitychange', 'pointermove', 'wheel']) {
      const refused = await page.eval(`document.addEventListener = function (type, ...rest) {
          if (type === '${type}') throw new Error('Not here');
          return EventTarget.prototype.addEventListener.call(this, type, ...rest);
        };
        const failed = () => Companions.start().then(() => '', e => e.message), out = [await failed(), await failed()];
        delete document.addEventListener;
        return out.join();`);
      const left = await leftOver(page);
      check(refused === 'Not here,Not here' && nothing(left), `a start that fails at the listener for ${type} fails the same way again and leaves nothing`, `${refused}; ${JSON.stringify(left)}`);
    }
    const started = await page.eval('await Companions.start(); await new Promise(r => setTimeout(r, 600)); return Companions.regions().length;');
    check(started === 2, 'a start after failed ones works');
    // And one that can't take a listener away by the document's own method.
    const ended = await page.eval(`${hideMethod('removeEventListener')} const hidden = document.removeEventListener === form;
      await Companions.destroy(); form.remove(); return hidden;`);
    const kept = await leftOver(page);
    check(ended && nothing(kept) && await page.eval('await Companions.start(); await new Promise(r => setTimeout(r, 600)); return Companions.regions().length === 2;'),
      'destroy() leaves nothing on a page that hides removeEventListener, and start() works again', JSON.stringify(kept));
    reportLogs(page, 'failed starts');
    await page.close();
  }
  {
    const page = await openPage('/web/test/world/blog.html?embed=clawd');
    await page.waitFor('return Companions.regions().length === 1;');
    // The page's own button under the companion, and then the fault: at once the pointer reaches the button, before the script ends itself.
    const at = await page.eval(`const r = Companions.regions()[0], x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
      window.__gone = 0; Companions.on('destroy', () => { window.__gone = performance.now(); });
      ${buttonAt('(x - 6)', '(y - 6)', 12)}
      const covered = document.elementFromPoint(x, y).id !== 'its-own';
      Companions.on('hitRegions', list => { if (!list.length) window.__free ??= { on: document.elementFromPoint(x, y).id, here: !!document.querySelector('companions-overlay'), at: performance.now() }; });
      ${hideMethod('createRange')}
      return { x, y, covered };`);
    const ended = await page.waitFor('return window.__gone > 0;', 5000);
    const free = await page.eval('return window.__free && { ...window.__free, before: window.__gone - window.__free.at };');
    check(at.covered && free?.on === 'its-own' && free.here && free.before > 300, "a page that breaks later: at the first bad frame the page's button under the companion is free, before the script ends", JSON.stringify(free));
    await click(page, at);
    const left = await leftOver(page, 2);
    check(ended && nothing(left) && await page.eval('return window.__bought === 1;'), 'a page that breaks later: the script ends itself, leaves nothing, and the button gets the click', JSON.stringify(left));
    const lines = ourLines(page);
    // (Where the button came under it, it sets off, and what goes wrong with that is a line of its own.)
    check([1, 2].includes(lines.length) && lines.every(l => l.level === 'error' && /createRange/.test(l.text)) && /have left/.test(lines.at(-1).text), 'a page that breaks later: the console says that they left, and why', lines.map(l => l.text.slice(0, 120)).join(' | '));
    const later = await page.eval(`const before = !!document.querySelector('companions-overlay');
      document.querySelector('form[name=createRange]').remove(); document.querySelector('#its-own').remove();
      await Companions.start(); await new Promise(r => setTimeout(r, 600)); return !before && Companions.regions().length;`);
    check(later === 1, 'a page that breaks later: it stays away by itself, and start() works once the fault is gone');
    await page.close();
  }
  {
    // The layout viewport of a tall frame and a wide high-density screen. Only the backing pixels shrink.
    const page = await openPage('/web/test/bundle.html', { dpr: 2 });
    await page.waitFor('return Companions.regions().length === 2;');
    const sizes = await page.eval(`const root = document.documentElement, stage = ${SHADOW}.querySelector('.stage'), sizes = [];
      for (const [w, h] of [[1280, 12000], [4096, 4096], [1280, 800]]) {
        Object.defineProperty(root, 'clientWidth', { configurable: true, value: w });
        Object.defineProperty(root, 'clientHeight', { configurable: true, value: h });
        window.dispatchEvent(new Event('resize'));
        await new Promise(r => setTimeout(r, 150));
        sizes.push([parseFloat(stage.style.width), parseFloat(stage.style.height), stage.width, stage.height]);
      }
      return sizes;`);
    check(sizes.map(s => s.join()).join('|') === '1280,12000,874,8192|4096,4096,4000,4000|1280,800,2560,1600',
      'canvas: large frames stay within the pixel and side limits and ordinary ones use full density', JSON.stringify(sizes));
    reportLogs(page, 'canvas sizes');
    await page.close();
  }
  {
    const page = await openPage('/web/test/bundle.html');
    await page.waitFor(`return !!${SHADOW}.querySelector('.target');`);
    const free = await page.eval(`const root = ${SHADOW}, canvas = root.querySelector('.stage');
      const before = !!root.querySelector('.target');
      canvas.dispatchEvent(new Event('contextlost'));
      return before && !root.querySelector('.target') && !Companions.regions().length;`);
    check(free && await page.waitFor(`return !!${SHADOW}.querySelector('.target');`), 'canvas: context loss immediately releases clicks until a good frame');
    // Lost for longer than they put up with frames that fail (30 of them): every drawing call still seems to go well.
    const away = await page.eval(`const root = ${SHADOW}, ctx = root.querySelector('.stage').getContext('2d'), lists = [];
      ctx.isContextLost = () => true;
      const off = Companions.on('hitRegions', list => lists.push(list.length));
      await new Promise(r => setTimeout(r, 2500));
      const here = root.host.isConnected, targets = root.querySelectorAll('.target').length;
      off(); delete ctx.isContextLost;
      return { here, targets, frames: lists.length, seen: lists.slice(1).filter(Boolean).length };`);
    check(away.frames > 30 && !away.seen && !away.targets, 'canvas: while it stays lost nobody is there to be clicked at', JSON.stringify(away));
    check(away.here && await page.waitFor(`return !!${SHADOW}?.querySelector('.target') && Companions.regions().length === 2;`, 5000) && !ourLines(page).length,
      'canvas: they wait for a lost one and are there again with it', ourLines(page).map(l => l.text.slice(0, 120)).join(' | '));
    await page.eval(`const root = ${SHADOW}, ctx = root.querySelector('.stage').getContext('2d');
      window.__failed = null;
      Companions.on('hitRegions', hits => { __failed ??= !hits.length && !root.querySelector('.target') && !!root.host.isConnected; });
      ctx.clearRect = () => { throw new Error('Cannot paint'); };`);
    check(await page.waitFor('return __failed;', 1000), 'canvas: the first failed draw releases every target');
    const left = await page.waitFor("return !document.querySelector('companions-overlay');", 5000);
    check(left && ourLines(page).some(l => /have left/.test(l.text) && /Cannot paint/.test(l.text)),
      'canvas: persistent drawing failure ends the run and reports the cause');
    check(left && await page.eval('await Companions.start(); return true;') && await page.waitFor('return Companions.regions().length === 2;'),
      'canvas: a new start works after a persistent failure');
    await page.close();
  }
  {
    const page = await openPage('/web/test/world/blog.html?embed=clawd');
    await page.waitFor('return Companions.regions().length === 1;');
    const once = await page.eval(`const r = Companions.regions()[0], x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2), seen = [];
      Companions.on('hitRegions', list => seen.push(list.length ? 'theirs' : document.elementFromPoint(x, y).closest('companions-overlay') ? 'kept' : 'free'));
      Companions.on('destroy', () => seen.push('gone'));
      document.createRange = () => { delete document.createRange; throw new Error('Only once'); };
      document.querySelector('h1').append(' ');
      await new Promise(r => setTimeout(r, 2500));
      return { free: seen.filter(s => s === 'free').length, last: seen.at(-1), here: Companions.regions().length, bad: seen.filter(s => !['theirs', 'free'].includes(s)) };`);
    check(once.free === 1 && once.last === 'theirs' && once.here === 1 && !once.bad.length, "a single bad frame: the page gets its clicks in that one, and the companion goes on after it", JSON.stringify(once));
    const lines = ourLines(page);
    check(lines.length === 1 && /Only once/.test(lines[0].text), 'a single bad frame: the console has its error once', lines.map(l => l.text.slice(0, 120)).join(' | '));
    await page.close();
  }

  // ---------- the page's opening spots, including phones and reduced motion ----------
  const chosenSpots = { ares: { on: '#name', at: 0.75, rest: 'sit' }, clawd: { on: '#box', at: 0.3 } };
  const spotOptions = { companions: ['ares', 'clawd'], spots: chosenSpots, activity: 'background', gatherings: 'never', storage: 'spots-check' };
  for (const still of [false, true]) {
    const label = `ride (${still ? 'Still' : 'Moving'})`;
    const options = { ...spotOptions, storage: 'spots-check-' + (still ? 'still' : 'moving') };
    const page = await openPage('/web/test/spots.html', { startOptions: options, reducedMotion: still });
    check(await page.waitFor('return Companions.regions().length === 2;'), `${label}: both chosen companions start`);
    const placed = await page.eval(`
      const { createPageWorld } = await import('/web/page-world.js');
      const world = createPageWorld({ exclude: [document.querySelector('companions-overlay')] });
      const s = world.snapshot().surfaces, list = Companions.regions();
      const choices = ${JSON.stringify(chosenSpots)};
      const out = list.map(r => {
        const choice = choices[r.id], id = world.idOf(document.querySelector(choice.on));
        const spot = s.find(q => q.id === id + (r.id === 'ares' ? ':h' : ':top'));
        return { id: r.id, feet: r.y + r.height - 4, middle: r.x + r.width / 2,
          y: spot?.y, x: spot && spot.x1 + (spot.x2 - spot.x1) * choice.at };
      }); world.destroy(); return out;`);
    // (The middle of what it draws moves with the way it faces: Ares's spear and shield stick out to one side. And what
    // takes clicks ends up to one of its squares, 4 pixels, lower than its feet.)
    check(placed.length === 2 && placed.every(r => Math.abs(r.feet - r.y) < 12 && Math.abs(r.middle - r.x) < 16),
      `${label}: starts above heading ink and on the box, near at`, JSON.stringify(placed));
    // The color behind a point (colorAt, the octopus's camouflage): a box's own, through text in it, a
    // see-through one mixed over the page, none for a gradient, and behind a companion the page's.
    if (!still) {
      const colors = await page.eval(`
        const { createPageWorld } = await import('/web/page-world.js');
        const world = createPageWorld({ exclude: [document.querySelector('companions-overlay')] });
        const add = css => { const el = document.createElement('div'); el.style.cssText = 'position: fixed; top: 10px; width: 40px; height: 40px; ' + css; document.body.append(el); return el; };
        const plain = add('left: 10px; background: #123456; color: #fff'), see = add('left: 60px; background: rgba(255, 255, 255, 0.5)'), grad = add('left: 110px; background: linear-gradient(red, blue)');
        plain.textContent = 'x';
        const r = Companions.regions()[0];
        const out = { plain: world.colorAt(30, 30), text: world.colorAt(13, 18), see: world.colorAt(80, 30), grad: world.colorAt(130, 30),
          behind: world.colorAt(r.x + r.width / 2, r.y + r.height / 2) };
        for (const el of [plain, see, grad]) el.remove();
        world.destroy(); return out;`);
      const hex = c => /^#[0-9A-F]{6}$/.test(c);
      check(colors.plain === '#123456' && colors.text === '#123456' && hex(colors.see) && colors.grad === null && hex(colors.behind),
        `${label}: colorAt gives the background behind a point (null for a gradient), never the companions' own`, JSON.stringify(colors));
    }
    check(await page.eval(`return !Object.keys(localStorage).concat(Object.keys(sessionStorage)).some(k => k.startsWith(${JSON.stringify(options.storage + '.')}));`),
      `${label}: opening spots and scrolling choice write nothing to storage`);
    check(await page.eval("return Companions.getOptions().scroll === 'ride';"), `${label}: data-scroll selects ride`);
    // Hold each rest so the comparison measures scrolling, even if its first fidget would move it.
    if (!still) await page.eval('for (const r of Companions.regions()) Companions.hold(r.id);');
    await sleep(150);
    const before = await regions(page);
    await page.eval('scrollTo(0, 130);');
    await sleep(250);
    const partial = await regions(page);
    check(partial.length === 2 && partial.every(r => { const b = before.find(q => q.id === r.id); return Math.abs(r.y - b.y + 130) < 3; }),
      `${label}: a short scroll clips naturally without a pop`);
    await page.eval('scrollTo(0, innerHeight);');
    await sleep(3200);
    const away = await page.eval(`return { y: scrollY, list: Companions.regions() };`);
    check(away.list.length === 2 && away.list.every(r => {
      const b = before.find(q => q.id === r.id);
      return r.y + r.height < 0 && !r.free && Math.abs(r.y - b.y + away.y) < 3 && Math.abs(r.x - b.x) < 3;
    }), `${label}: all wait above the screen on their own spots, none on the floor`, JSON.stringify(away));
    // Leave the discovery band too; returning must not depend on the last visible scan.
    await page.eval('scrollTo(0, document.documentElement.scrollHeight);');
    await sleep(650);
    await page.eval('scrollTo(0, 0);');
    await sleep(350);
    const back = await regions(page);
    // (Back on its spot and free, it may start one of its own little moves at once, which changes what it
    // draws but not where it stands: compare its feet and its middle.)
    check(back.length === 2 && back.every(r => sameSpot(r, before.find(q => q.id === r.id))),
      `${label}: returning from beyond discovery brings each back on its element`, JSON.stringify(back));
    check(await page.waitFor('return Companions.regions().length === 2 && Companions.regions().every(r => r.free);', 3000),
      `${label}: back in view they are free again`);
    // A modal dialog over the page (its backdrop is on top of every spot): they wait on their spots out of
    // sight, and are back there when it closes, instead of falling or going somewhere else.
    const open = await regions(page);
    await page.eval("const d = document.createElement('dialog'); d.id = 'cover'; d.textContent = 'A dialog'; document.body.append(d); d.showModal();");
    check(await page.waitFor('return Companions.regions().length === 0;', 3000) && (await sleep(1200), (await regions(page)).length === 0),
      `${label}: under a modal dialog they wait out of sight`, JSON.stringify(await regions(page)));
    await page.eval("const d = document.querySelector('#cover'); d.close(); d.remove();");
    const sameAsOpen = `const sameSpot = ${sameSpot.toString()};
      return Companions.regions().length === 2 && Companions.regions().every(r => sameSpot(r, ${JSON.stringify(open)}.find(q => q.id === r.id)));`;
    check(await page.waitFor(sameAsOpen, 3000), `${label}: the dialog closed, each is back on its own spot`, JSON.stringify(await regions(page)));
    await page.eval("scrollTo(0, innerHeight); Companions.setOptions({ motion: 'still' });");
    await sleep(500);
    await page.eval("Companions.setOptions({ motion: 'moving' });");
    await sleep(500);
    check(await page.eval('return Companions.regions().length === 2 && Companions.regions().every(r => r.y + r.height < 0 && !r.free);'),
      `${label}: Moving and Still switching keeps off-screen spots`);
    await page.eval("document.querySelector('#name').remove(); scrollTo(0, 0);");
    check(await page.waitFor("return Companions.regions().some(r => r.id === 'ares' && r.y > 0 && r.y + r.height < innerHeight && r.free);", 4000),
      `${label}: a removed element recovers at a free visible spot`);
    reportLogs(page, label);
    await page.close();
  }
  {
    const page = await openPage('/web/test/spots.html', { width: 390, height: 844, mobile: true, touch: true, reducedMotion: true,
      startOptions: { ...spotOptions, storage: 'phone-spots', phone: { spots: { ares: { on: '#phone' } } } } });
    await page.waitFor("return Companions.regions().length === 1;");
    check(await page.eval(`const r = Companions.regions()[0], b = document.querySelector('#phone').getBoundingClientRect();
      return r?.id === 'ares' && Math.abs(r.y + r.height - 4 - b.top) < 8 && Math.abs(r.x + r.width / 2 - (b.left + b.width / 2)) < 8;`),
      'spots: phone.spots replaces the page spots');
    await page.eval(`await Companions.destroy(); await Companions.start(${JSON.stringify({ ...spotOptions, storage: 'phone-spots-fallback' })});`);
    await page.waitFor('return Companions.regions().length === 1;');
    check(await page.eval(`const r = Companions.regions()[0], b = document.querySelector('#name').getBoundingClientRect();
      return r?.id === 'ares' && r.y + r.height < b.bottom && Math.abs(r.y + r.height - b.top) < 30;`),
      'spots: phones use the page spots without phone.spots');
    reportLogs(page, 'phone spots');
    await page.close();
  }
  {
    const invalid = { companions: ['ares'], scroll: 'unknown', storage: 'invalid-spots', spots: {
      ares: { on: '#missing' }, clawd: { on: '[' }, nobody: { on: '#box' } } };
    const page = await openPage('/web/test/spots.html', { reducedMotion: true, startOptions: invalid });
    await page.waitFor('return Companions.regions().length === 1;');
    await page.eval(`await Companions.destroy(); await Companions.start(${JSON.stringify(invalid)});`);
    check(await page.waitFor('return Companions.regions().length === 1;'), 'spots: missing and invalid selectors still let the start work');
    const warnings = page.logs.filter(l => l.level === 'warning').map(l => l.text);
    check(['#missing', 'not a valid selector', 'nobody', 'scroll "unknown"'].every(key => warnings.filter(w => w.includes(key)).length === 1),
      'spots: missing selectors, invalid selectors, unknown ids and scroll values warn once', warnings.join(' | '));
    check(await page.eval("return Companions.getOptions().scroll === 'fall';"), 'scroll: an unknown value uses fall');
    reportLogs(page, 'invalid spots');
    await page.close();
  }

  // Two pages with the same choices, each still showing the companions it started with.
  {
    const startOptions = { companions: ['ares', 'bit'], storage: 'tabs' };
    const open = async () => {
      const page = await openPage('/web/test/spots.html', { startOptions });
      await page.waitFor('return window.__started;');
      return page;
    };
    const a = await open(), b = await open();
    await a.eval(`Companions.setCompanion('ares', { skin: 'golden', parachute: { pattern: 'dots' } });
      Companions.setOptions({ events: { parties: false } });
      Companions.setOnScreen('bit', false);`);
    // (Chrome hands what one page wrote to the other one record at a time: until all three are there, there is nothing to survive.)
    await b.waitFor("return localStorage['tabs.companion.ares'] && localStorage['tabs.events'] && !localStorage['tabs.onScreen'].includes('bit');");
    const both = await b.eval(`Companions.setCompanion('ares', { size: 1, parachute: { color: 'gold' } });
      Companions.setOptions({ events: { fights: false } });
      await Companions.setOnScreen('duck', true);
      return { me: JSON.parse(localStorage['tabs.companion.ares']), events: JSON.parse(localStorage['tabs.events']), on: JSON.parse(localStorage['tabs.onScreen']) };`);
    check(both.me.skin === 'golden' && both.me.size === 1 && both.me.parachute.pattern === 'dots' && both.me.parachute.color === 'gold',
      'tabs: different looks and parts of a parachute survive both edits', JSON.stringify(both));
    check(both.events.parties === false && both.events.fights === false, 'tabs: switches for everybody survive both edits');
    check(both.on.join() === 'ares,duck', 'tabs: adding someone leaves a removal alone', both.on.join());
    await b.eval('await Companions.reset();');
    const back = await a.eval(`dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      Companions.setCompanion('ares', { size: 2 });
      await Companions.setOnScreen('chrome', true);
      return { me: JSON.parse(localStorage['tabs.companion.ares']), on: JSON.parse(localStorage['tabs.onScreen']) };`);
    check(!back.me.skin && !back.me.parachute?.pattern && back.me.size === 2 && back.on.join() === 'ares,bit,chrome',
      'tabs: a restored page edits the reset choices without reviving its old ones', JSON.stringify(back));
    // Back can restore the same document or reload it. The saved choices must agree either way.
    await a.eval("Companions.setCompanion('ares', { skin: 'golden' });");
    await a.send('Page.navigate', { url: BASE + '/web/test/spots.html?visit' });
    check(await a.waitFor("return location.search === '?visit' && window.__started;"), 'tabs: a second history entry starts');
    await b.eval('await Companions.reset();');
    await a.eval('history.back();');
    check(await a.waitFor('return !location.search && window.__started;'), 'tabs: Back returns to the first page');
    check(await a.eval(`Companions.setCompanion('ares', { size: 1 });
      await Companions.setOnScreen('duck', true);
      const saved = JSON.parse(localStorage['tabs.companion.ares']);
      return saved.size === 1 && (saved.skin ?? 'original') === 'original' && JSON.parse(localStorage['tabs.onScreen']).join() === 'ares,bit,duck';`),
      'tabs: Back after reset keeps the new size and addition without restoring the old skin or roster');
    await a.eval('await Companions.reset();');
    await a.close(); await b.close();
  }

  // ---------- the page's starting looks, before the visitor makes a choice ----------
  {
    const startOptions = { companions: ['ares'], storage: 'looks-check', looks: {
      ares: { skin: 'golden', outfit: { head: 'crown' }, size: 1,
        parachute: { color: 'gold', pattern: 'stripes' }, does: { 'party.host': true } },
      duck: { skin: 'blue' }, ferris: { skin: 'red' }, chrome: { skin: 'canary' },
    } };
    const page = await openPage('/web/test/bundle.html?manual', { startOptions });
    check(await page.waitFor('return window.__started;'), 'looks: the script starts with page looks');
    const initial = await page.eval("return { settings: Companions.getCompanion('ares'), keys: Object.keys(localStorage).filter(k => k.startsWith('looks-check.')) };");
    const s = initial.settings;
    check(s.skin === 'golden' && s.outfit.head === 'crown' && s.size === 1 && s.parachute.color === 'gold'
      && s.parachute.pattern === 'stripes' && !Object.keys(s.does).length,
      'looks: getCompanion returns the starting skin, outfit, size and parachute; does is ignored', JSON.stringify(s));
    check(initial.keys.length === 0, 'looks: starting looks write nothing to storage', initial.keys.join());
    const loaded = await page.eval("await Companions.load(['duck']); return { skin: Companions.getCompanion('duck').skin, keys: Object.keys(localStorage).filter(k => k.startsWith('looks-check.')) };");
    check(loaded.skin === 'blue' && loaded.keys.length === 0, 'looks: load() applies page looks without saving them');
    const onScreen = await page.eval("await Companions.setOnScreen('ferris', true); return Companions.getCompanion('ferris').skin;");
    check(onScreen === 'red', 'looks: a companion first loaded by setOnScreen() gets its page looks');
    await page.eval("Companions.setOptions({ companions: ['ares', 'chrome'] });");
    check(await page.waitFor("return Companions.getOptions().companions.includes('chrome') && Companions.getCompanion('chrome').skin === 'canary';"),
      'looks: a companion first loaded by setOptions() gets its page looks');
    await page.eval("Companions.setCompanion('ares', { skin: 'original', outfit: { head: 'none' }, parachute: { pattern: 'checkers' } }); window.__started = false;");
    await page.send('Page.reload');
    await page.waitFor('return window.__started;');
    const saved = await page.eval("return { settings: Companions.getCompanion('ares'), saved: JSON.parse(localStorage.getItem('looks-check.companion.ares')) };");
    check(saved.settings.skin === 'original' && saved.settings.outfit.head === 'none' && saved.settings.size === 1
      && saved.settings.parachute.color === 'gold' && saved.settings.parachute.pattern === 'checkers' && saved.saved.skin === 'original',
      'looks: a saved visitor choice wins after a reload, with the other looks kept', JSON.stringify(saved.settings));
    const reset = await page.eval("await Companions.reset(); return { settings: Companions.getCompanion('ares'), keys: Object.keys(localStorage).filter(k => k.startsWith('looks-check.')) };");
    check(JSON.stringify(reset.settings) === JSON.stringify(initial.settings) && !reset.keys.length,
      'looks: reset() restores the page looks and clears saved choices', JSON.stringify(reset.settings));
    // A later version of the page reaches someone who never changed this companion.
    const changed = await page.eval(`await Companions.destroy();
      const options = ${JSON.stringify(startOptions)}; options.looks.ares.skin = 'mars';
      await Companions.start(options); return Companions.getCompanion('ares').skin;`);
    check(changed === 'mars', 'looks: new page looks reach a visitor who has not changed the companion');
    // Partial saved settings merge by field, and the old individual storage keys still win.
    const partial = await page.eval(`await Companions.destroy();
      localStorage.setItem('looks-check.companion.ares', JSON.stringify({ outfit: { head: 'none' }, parachute: { pattern: 'checkers' } }));
      await Companions.start(${JSON.stringify(startOptions)}); return Companions.getCompanion('ares');`);
    check(partial.skin === 'golden' && partial.outfit.head === 'none' && partial.size === 1
      && partial.parachute.color === 'gold' && partial.parachute.pattern === 'checkers', 'looks: partial saved outfits and parachutes merge with page looks');
    const notHere = await page.eval(`await Companions.destroy();
      localStorage.setItem('looks-check.companion.ares', JSON.stringify({ skin: 'my-000000000001' }));
      await Companions.start(${JSON.stringify(startOptions)}); const now = Companions.getCompanion('ares');
      Companions.setCompanion('ares', { size: 2 }); return { now, saved: JSON.parse(localStorage.getItem('looks-check.companion.ares')) };`);
    check(notHere.now.skin === 'my-000000000001' && notHere.now.worn.skin === 'original' && notHere.saved.skin === 'my-000000000001' && notHere.saved.size === 2,
      'looks: a saved skin that somebody made and that is not here stays the choice, and is saved again', JSON.stringify(notHere));
    const legacy = await page.eval(`await Companions.destroy(); localStorage.removeItem('looks-check.companion.ares');
      localStorage.setItem('looks-check.ares.color', 'red'); await Companions.start(${JSON.stringify(startOptions)});
      return Companions.getCompanion('ares');`);
    check(legacy.skin === 'red' && legacy.outfit.head === 'crown' && legacy.size === 1, 'looks: old individual choices win without hiding the other page looks');
    const neighbors = await page.eval(`const prefix = 'looks-check.';
      const site = ['cart', 'draft.size', 'companion.unknown', 'panel.theme.extra', 'motion', 'cart.color'];
      const owned = ['ares.color', 'duck.outfit.body', 'panel.theme', 'panel.list', 'companion.bit', 'companion.my-000000000001'];
      for (const k of [...site, ...owned]) localStorage.setItem(prefix + k, k);
      for (const k of ['size', 'motion', 'other.motion']) sessionStorage.setItem(prefix + k, k);
      await Companions.reset();
      const ok = site.every(k => localStorage.getItem(prefix + k) === k) && owned.every(k => localStorage.getItem(prefix + k) === null)
        && sessionStorage.getItem(prefix + 'motion') === null && ['size', 'other.motion'].every(k => sessionStorage.getItem(prefix + k) === k);
      for (const s of [localStorage, sessionStorage]) for (const k of Object.keys(s)) if (k.startsWith(prefix)) s.removeItem(k);
      return ok;`);
    check(neighbors, "reset: only the embed's keys in each store go, including old and custom looks");
    const screen = await page.eval(`await Companions.destroy();
      localStorage.setItem('looks-check.size', '0x6'); localStorage.setItem('looks-check.activity', 'constructor');
      await Companions.start({ ...${JSON.stringify(startOptions)}, size: 3.5, activity: 'lively' }); return Companions.getOptions();`);
    check(screen.size === 3.5 && screen.activity === 'lively', 'looks: unreadable screen choices leave the page defaults in effect');
    await page.eval('await Companions.reset();');
    reportLogs(page, 'looks');
    await page.close();
  }
  {
    const page = await openPage('/web/test/bundle.html?manual', { startOptions: {
      companions: ['ares'], storage: 'looks-invalid', looks: {
        nobody: { skin: 'gold' }, ares: { skin: 'no-such-skin', outfit: { head: 'no-such-hat' }, size: 1 },
        duck: { outfit: { head: 'no-such-hat' } },
      },
    } });
    await page.waitFor('return window.__started;');
    const fallback = await page.eval("await Companions.load(['duck']); await Companions.load(['duck']); return Companions.getCompanion('ares');");
    const warnings = page.logs.filter(l => l.level === 'warning').map(l => l.text);
    check(fallback.skin === 'original' && fallback.outfit.head === 'none' && fallback.size === 1
      && await page.waitFor("return Companions.regions().some(r => r.id === 'ares');"), 'looks: unknown ids, skins and outfits do not stop the start');
    check(warnings.length === 4 && ['nobody', 'looks.ares.skin', 'looks.ares.outfit.head', 'looks.duck.outfit.head']
      .every(key => warnings.filter(w => w.includes(key)).length === 1), 'looks: each unknown id, skin or outfit warns once, including a later load', warnings.join(' | '));
    reportLogs(page, 'looks: unknown choices');
    await page.close();
  }

  // ---------- the page's bubble: asleep and free in regions(), and hold() ----------
  {
    const page = await openPage('/web/test/bundle.html');
    await page.waitFor('return Companions.regions().length === 2;');
    const fields = await page.eval("const r = Companions.regions()[0]; return [typeof r.asleep, typeof r.free, typeof r.held, typeof r.onHold].join();");
    check(fields === 'boolean,boolean,boolean,boolean', 'page API: regions() say asleep, free, held and onHold', fields);
    await page.eval("Companions.setOptions({ activity: 'lively' });");
    const present = () => mouse(page, 'mouseMoved', 20 + Math.random() * 40, 780, { button: 'none', buttons: 0 });   // the visitor is there: nobody dozes off
    const where = () => page.eval("const r = Companions.regions().find(q => q.id === 'clawd'); return r ? [Math.round(r.x), Math.round(r.y)].join() : null;");
    const free = () => page.waitFor("return Companions.regions().find(q => q.id === 'clawd')?.free;", 15000);
    const onHold = () => page.eval("return !!Companions.regions().find(q => q.id === 'clawd')?.onHold;");
    // On hold it stays put, for as long as it takes (lively: it would be off within seconds).
    await free();
    const held = await page.eval("return Companions.hold('clawd');");
    const at = await where(), seen = new Set([at]);
    for (let i = 0; i < 16; i++) { await sleep(500); seen.add(await where()); if (i % 4 === 0) await present(); }
    check(held && await onHold() && seen.size === 1, 'page API: hold() keeps it where it is', `hold ${held}, ${seen.size} places in 8 s`);
    const waved = await page.eval("return Companions.wave('clawd');");
    await sleep(1600);
    check(waved && await onHold() && await where() === at, 'page API: it waves on hold, and stays on hold');
    // Let go, it carries on with its own life: it rests (free), then does something of its own (not
    // free). What that is, and so whether it moves, is up to chance: it may think, or look about from
    // a seat it can't walk along. Watched frame by frame, as a short thing falls between two looks.
    await present();
    const next = await page.eval(`
      const me = () => Companions.regions().find(q => q.id === 'clawd');
      let kept = true, free = null;
      const until = async (ms, seen) => { for (const end = performance.now() + ms; performance.now() < end;) { await new Promise(requestAnimationFrame); if (seen(me())) return true; } return false; };
      await until(1000, r => { if (!r?.onHold || r.free) kept = false; });   // still on hold, in every frame
      Companions.hold('clawd', false);
      const start = performance.now(), sec = () => ((performance.now() - start) / 1000).toFixed(1);
      if (await until(5000, r => r?.free && !r.onHold)) free = sec();
      const own = free !== null && await until(30000, r => r && !r.free);
      return { kept, free, own: own ? sec() : null };`);
    check(next.kept && next.free !== null && next.own !== null, 'page API: hold(id, false) lets it carry on',
      `on hold until then ${next.kept}, free after ${next.free} s, something of its own after ${next.own} s`);
    // It lets go by itself: a change of motion, picked up, taken off the page, destroy().
    await free();
    const beforeStill = await page.eval("const held = Companions.hold('clawd'); Companions.setOptions({ motion: 'still' }); return held;");
    await free();
    check(beforeStill && !await onHold(), 'page API: changing motion ends the page hold');
    await page.eval("Companions.setOptions({ motion: 'moving' });");
    await free();
    await page.eval("Companions.hold('clawd');");
    const me = (await regions(page)).find(r => r.id === 'clawd');
    const grip = await onBody(page, me);
    await drag(page, grip, { x: grip.x + 80, y: grip.y - 60 });
    await sleep(200);
    const afterDrag = await onHold();
    await free();
    await page.eval("Companions.hold('clawd');");
    const offOn = await page.eval("Companions.setOnScreen('clawd', false); Companions.setOnScreen('clawd', true); await new Promise(r => setTimeout(r, 300)); return !!Companions.regions().find(q => q.id === 'clawd')?.onHold;");
    await free();
    await page.eval("Companions.hold('clawd');");
    const destroyed = await page.eval("await Companions.destroy(); await Companions.start(); await new Promise(r => setTimeout(r, 400)); return Companions.regions().some(q => q.onHold);");
    check(!afterDrag && !offOn && !destroyed, 'page API: the hold ends when the visitor picks it up, when it leaves the page and on destroy()',
      `picked up ${afterDrag}, off and on ${offOn}, destroy ${destroyed}`);
    check(await page.eval("try { Companions.hold('nobody'); return false; } catch { return true; }"), 'page API: hold() throws for an id that does not exist');
    reportLogs(page, 'page API: hold');
    await page.eval('localStorage.clear(); sessionStorage.clear();');   // the next pages start with the page's options
    await page.close();
  }

  // ---------- Show me: from the page's API, in Moving, Still and Hidden ----------
  {
    const page = await openPage('/web/test/bundle.html');
    await page.waitFor('return Companions.regions().length === 2;');
    const keys = await page.eval("return Companions.shows('clawd').map(k => k.key + (k.partner ? '+' : ''));");
    check(['near', 'far', 'pests:bug', 'pests:glitch', 'fight.duel+', 'party.host'].every(k => keys.includes(k)), 'Show me: shows(id) lists its moves', keys.slice(0, 12).join());
    // Moving: one not on the page visits for it (who is on the page doesn't change), then leaves.
    const visit = await page.eval(`const was = Companions.getOptions().companions.join(), p = Companions.showMe('ares', 'think');
      let during = false;
      for (let i = 0; i < 40 && !during; i++) { await new Promise(r => setTimeout(r, 100)); during = Companions.regions().some(r => r.id === 'ares'); }
      return { during, same: Companions.getOptions().companions.join() === was, played: await p, saved: localStorage.getItem('companions.onScreen') };`);
    const left = await page.waitFor("return !Companions.regions().some(r => r.id === 'ares');", 20000);
    check(visit.during && visit.same && visit.played === true && visit.saved === null && left, 'Show me: one not on the page visits for it and leaves again', JSON.stringify({ ...visit, left }));
    // Still: it plays, then they hold still again.
    await page.eval("Companions.setOptions({ motion: 'still' });");
    await sleep(800);
    const still = await page.eval(`const p = Companions.showMe('clawd', 'think');
      return { played: await p, motion: Companions.getOptions().motion, alive: Companions.getOptions().alive };`);
    await sleep(600);
    const after = await regions(page);
    await sleep(2000);
    const later = await regions(page);
    check(still.played === true && still.motion === 'still' && !still.alive && stayed(later, after),
      'Show me: in Still it plays, and they hold still again', JSON.stringify({ ...still, after, later }));
    // Hidden: they show for it, then are hidden again (no frames).
    await page.eval("Companions.setOptions({ motion: 'hidden' });");
    await sleep(300);
    const hidden = await page.eval(`const canvas = ${SHADOW}.querySelector('canvas'), p = Companions.showMe('clawd', 'think');
      await new Promise(r => setTimeout(r, 300));
      const shown = !canvas.hidden, f = window.__test.frames;
      await new Promise(r => setTimeout(r, 300));
      const drawn = window.__test.frames - f, played = await p;
      await new Promise(r => setTimeout(r, 200));
      const f2 = window.__test.frames;
      await new Promise(r => setTimeout(r, 400));
      return { shown, drawn, played, hiddenAgain: canvas.hidden, framesAfter: window.__test.frames - f2, motion: Companions.getOptions().motion };`);
    check(hidden.shown && hidden.drawn > 0 && hidden.played === true && hidden.hiddenAgain && hidden.framesAfter === 0 && hidden.motion === 'hidden',
      'Show me: in Hidden they show for it and are hidden again', JSON.stringify(hidden));
    await page.eval("Companions.setOptions({ motion: 'moving' });");
    check(await page.eval("return await Companions.showMe('clawd', 'no such thing') === false;"), 'Show me: an unknown one is refused');
    reportLogs(page, 'Show me');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();
  }

  // ---------- what plays a Show me: a file of its own, for whoever asks for one ----------
  {
    const files = (page, part = 'showme') => page.requests.filter(u => new RegExp(`/web/dist/companions/${part}-[A-Z0-9]+\\.js$`).test(u)).length;
    const cold = await openPage('/web/test/bundle.html');
    await cold.waitFor('return Companions.regions().length === 2;');
    await cold.send('Fetch.enable', { patterns: [{ urlPattern: '*/showme-*.js' }] });
    await cold.eval(`Companions.setOptions({ motion: 'hidden' });
      Companions.showMe('clawd', 'think').then(ok => { window.__cold = ok; });`);
    for (let i = 0; i < 50 && !files(cold); i++) await sleep(100);
    check(files(cold) && await cold.eval(`return ${SHADOW}.querySelector('canvas').hidden && window.__cold === undefined;`),
      'Show me: Hidden stays in effect while the player loads');
    await cold.eval('await Companions.destroy();');
    check(await cold.waitFor('return window.__cold === false;', 1000), 'Show me: teardown answers before the player arrives');
    await cold.send('Fetch.disable');
    await cold.close();
    const page = await openPage('/web/test/bundle.html');
    await page.waitFor('return Companions.regions().length === 2;');
    const known = await page.eval("return { shows: Companions.shows('clawd').length, partners: Companions.partners('clawd', 'fight.duel').join() };"), before = files(page);
    const played = await page.eval("return [await Companions.showMe('clawd', 'far'), await Companions.showMe('chrome', 'pinwheel')];");
    check(known.shows > 10 && known.partners === 'chrome' && before === 0 && played.join() === 'true,true' && files(page) === 1,
      'Show me: what there is to show is known at once; the first one loads what plays it, the next one nothing', JSON.stringify({ ...known, before, played, loaded: files(page) }));
    reportLogs(page, 'Show me: the first one');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();

    // The settings bring it with the menu, before anybody presses anything there.
    const menu = await openPage('/web/test/bundle.html');
    await menu.waitFor('return Companions.regions().length === 2;');
    await menu.eval('Companions.openSettings();');
    await menu.waitFor(`return ${SHADOW}.querySelector('dialog')?.open;`, 5000);
    for (let i = 0; i < 50 && !files(menu); i++) await sleep(100);
    const brought = files(menu), pressed = await menu.eval("return await Companions.showMe('clawd', 'think');");
    check(brought === 1 && pressed === true && files(menu) === 1, 'Show me: the settings load what plays it along with the menu', `${brought}, ${pressed}, loaded ${files(menu)} times`);
    reportLogs(menu, 'Show me: with the menu');
    await menu.eval('localStorage.clear(); sessionStorage.clear();');
    await menu.close();

    // To a point the page says: both files it needs are asked for at once (they wait until Fetch.disable).
    const place = await openPage('/web/test/spots.html', { startOptions: { companions: ['clawd'], gatherings: 'never' } });
    await place.waitFor('return window.__started && Companions.regions().length === 1;');
    await place.send('Fetch.enable', { patterns: [{ urlPattern: '*/showme-*.js' }, { urlPattern: '*/directed-*.js' }] });
    await place.eval(`const el = document.createElement('div'); el.id = 'win'; el.style.cssText = 'position: fixed; left: 700px; top: 300px; width: 300px; height: 200px; background: #dde';
      el.setAttribute('data-companions-surface', ''); document.body.append(el);
      window.__went = 'loading'; Companions.showMe('clawd', 'todosteps', { place: { on: el, x: 150 } }).then(r => { __went = r; }, e => { __went = String(e); });`);
    for (let i = 0; i < 50 && !(files(place) && files(place, 'directed')); i++) await sleep(100);
    const asked = [files(place), files(place, 'directed'), await place.eval('return __went;')];
    await place.send('Fetch.disable');
    await place.waitFor("return __went !== 'loading';", 20000);
    const went = await place.eval('return __went;');
    check(asked.join() === '1,1,loading' && went === true, 'Show me: one to a place asks for both its files at once', JSON.stringify({ asked, went }));
    // Sent off while they load: it stays away.
    const left = await openPage('/web/test/spots.html', { startOptions: { companions: ['clawd', 'bit'], gatherings: 'never' } });
    await left.waitFor('return window.__started && Companions.regions().length === 2;');
    const off = await left.eval(`const trip = Companions.showMe('clawd', 'far', { place: { on: document.body, x: 150 } });
      Companions.setOnScreen('clawd', false);
      const went = await trip;
      await new Promise(r => setTimeout(r, 300));
      return { went, on: Companions.regions().map(r => r.id) };`);
    check(off.went === false && off.on.join() === 'bit', 'Show me: one sent off while its trip to a place loads stays away', JSON.stringify(off));
    reportLogs(left, 'Show me: sent off before its trip');
    await left.eval('localStorage.clear(); sessionStorage.clear();');
    await left.close();
    reportLogs(place, 'Show me: to a place');
    await place.eval('localStorage.clear(); sessionStorage.clear();');
    await place.close();

    // Its file isn't there: it says no, the companions go on, and there is no error.
    const without = await openPage('/web/test/bundle.html', { blocked: ['*/web/dist/companions/showme-*.js'] });
    await without.waitFor('return Companions.regions().length === 2;');
    const refused = await without.eval(`const played = await Companions.showMe('clawd', 'think'), visit = await Companions.showMe('ares', 'think'), was = window.__test.frames;
      await new Promise(r => setTimeout(r, 500));
      return { played, visit, shows: Companions.shows('clawd').length, on: Companions.regions().length, frames: window.__test.frames - was };`);
    const errors = pageErrors(without).filter(l => !/^network: /.test(l.text));
    check(refused.played === false && refused.visit === false && refused.shows === known.shows && refused.on === 2 && refused.frames > 0 && files(without) >= 1 && !errors.length,
      'Show me: with its file missing it says no, nobody comes, the companions go on, and there is no error', JSON.stringify({ ...refused, asked: files(without), errors: errors.map(e => e.text).slice(0, 3) }));
    await without.eval('localStorage.clear(); sessionStorage.clear();');
    await without.close();
  }

  // The part for a companion that floats brings the flight used by its ordinary moves and by Show me.
  {
    const page = await openPage('/web/test/spots.html', { startOptions: { companions: ['spark'], activity: 'background', gatherings: 'never' } });
    await page.waitFor('return window.__started && Companions.regions().length === 1;');
    await page.eval(`window.__flew = false;
      const me = globalThis[Symbol.for('companions.modules')]['engine/companion.js'].cast[0];
      Companions.on('frame', () => { if (!me.anchor && me.dest?.ledge.kind === 'air') __flew = true; });
      Companions.showMe('spark', 'wander');`);
    check(await page.waitFor('return window.__flew;', 10000), 'the floating companion can fly with the code from its own file');
    reportLogs(page, 'flight');
    await page.close();
  }

  // ---------- the fights: a file of their own, for a page with something to fight ----------
  {
    // (The build's own modules, as its files take them from the script. A duel is due at once instead of after an hour or two.)
    const own = file => `globalThis[Symbol.for('companions.modules')]['${file}']`, duel = `${own('engine/duel.js')}.duelOn()`;
    const dueNow = page => page.eval(`${own('engine/activity.js')}.ACTIVITY.calm.fights = 0;`);
    const files = page => page.requests.filter(u => /\/web\/dist\/companions\/fights-[A-Z0-9]+\.js$/.test(u)).length;
    const page = await openPage('/web/test/spots.html', { startOptions: { companions: ['clawd'] } });
    await page.waitFor('return window.__started && Companions.regions().length === 1;');
    await dueNow(page);
    await sleep(3000);
    check(files(page) === 0, 'fights: a page with one companion never loads them', `${files(page)} times`);
    await page.eval("return Companions.setOnScreen('chrome', true);");
    const fighting = await page.waitFor(`return !!${duel};`, 15000);
    const who = fighting && await page.eval(`return ${duel}?.fighters.map(me => me.design.id).sort().join();`);
    check(who === 'chrome,clawd' && files(page) === 1, 'fights: two that fight load them once a duel is due, and have it', `${who}, loaded ${files(page)} times`);
    // Another start on the same page: they're here already.
    await page.eval('await Companions.destroy(); await Companions.start();');
    const again = await page.waitFor(`return !!${duel};`, 15000);
    check(again && files(page) === 1, 'fights: the next duel, after destroy() and start(), loads nothing', `loaded ${files(page)} times`);
    reportLogs(page, 'fights');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();

    // Their file isn't there: nobody misses it. (What the browser itself says about a file that didn't come is its own.)
    const without = await openPage('/web/test/bundle.html', { blocked: ['*/web/dist/companions/fights-*.js'] });
    await without.waitFor('return Companions.regions().length === 2;');
    await dueNow(without);
    // (One that is on its way somewhere has to arrive first, as above.)
    for (let i = 0; i < 150 && !files(without); i++) await sleep(100);
    await sleep(3000);
    const automatic = files(without);
    const played = await without.eval("return await Companions.showMe('clawd', 'fight.duel', { with: 'chrome' });");
    const seen = await without.eval(`return { duel: !!${duel}, on: Companions.regions().length };`);
    check(automatic === 1 && played === false && !seen.duel && seen.on === 2, 'fights: with their file missing there is no duel, a Show me of one says no, and the companions go on',
      JSON.stringify({ automatic, played, ...seen }));
    const errors = pageErrors(without).filter(l => !/^network: /.test(l.text));
    check(!errors.length, 'fights: and no error on the page', errors.map(e => e.text).join(' | ').slice(0, 300));
    await without.eval('localStorage.clear(); sessionStorage.clear();');
    await without.close();
  }
  // A Show me of a duel brings them for one alone on the page, too: its partner visits (known to the page, as in the menu).
  {
    const page = await openPage('/web/test/spots.html', { startOptions: { companions: ['clawd'] } });
    await page.waitFor('return window.__started && Companions.regions().length === 1;');
    const shown = await page.eval("await Companions.load(['chrome']); return await Companions.showMe('clawd', 'fight.duel', { with: 'chrome' });");
    const loaded = page.requests.filter(u => /\/fights-[A-Z0-9]+\.js$/.test(u)).length;
    check(shown === true && loaded === 1, 'fights: a Show me of a duel loads them and plays', `${shown}, loaded ${loaded} times`);
    reportLogs(page, 'fights: Show me');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();
  }

  // ---------- parties, dancing and file basketball: a file of their own, for a page with somebody to play with ----------
  {
    // (A party or a game is due at once, all the time.)
    const own = file => `globalThis[Symbol.for('companions.modules')]['${file}']`;
    const playing = `(!!${own('engine/party.js')}.partyOn() || [...${own('engine/stage.js')}.props].some(p => p.kind === 'file'))`;
    const dueNow = page => page.eval(`${own('engine/activity.js')}.ACTIVITY.calm.together = 0;`);
    const files = page => page.requests.filter(u => /\/web\/dist\/companions\/together-[A-Z0-9]+\.js$/.test(u)).length;
    const page = await openPage('/web/test/spots.html', { startOptions: { companions: ['clawd'] } });
    await page.waitFor('return window.__started && Companions.regions().length === 1;');
    await dueNow(page);
    await sleep(3000);
    check(files(page) === 0, 'parties and games: a page with one companion never loads them', `${files(page)} times`);
    await page.eval("return Companions.setOnScreen('explorer', true);");
    const began = await page.waitFor(`return ${playing};`, 60000);
    check(began && files(page) === 1, 'parties and games: two load them once one is due, and have it', `${began}, loaded ${files(page)} times`);
    reportLogs(page, 'parties and games');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();

    // Their file isn't there: nobody misses it, and whoever asks for a dance hears that there is none.
    const without = await openPage('/web/test/spots.html', { startOptions: { companions: ['clawd', 'explorer'] }, blocked: ['*/web/dist/companions/together-*.js'] });
    await without.waitFor('return window.__started && Companions.regions().length === 2;');
    await dueNow(without);
    for (let i = 0; i < 50 && !files(without); i++) await sleep(100);
    await sleep(3000);
    const automatic = files(without);
    const asked = await without.eval(`const events = []; Companions.on('party', e => events.push(e));
      return { shown: await Companions.showMe('clawd', 'dance.step'), danced: await Companions.party({ ms: 2000 }), events: events.length, on: Companions.regions().length, playing: ${playing} };`);
    const errors = pageErrors(without).filter(l => !/^network: /.test(l.text));
    check(automatic === 1 && asked.shown === false && !asked.danced.length && !asked.events && asked.on === 2 && !asked.playing && !errors.length,
      'parties and games: with their file missing there are none, a Show me and a party of the page\'s say so, the companions go on, and there is no error',
      JSON.stringify({ automatic, ...asked, errors: errors.map(e => e.text).slice(0, 3) }));
    await without.eval('localStorage.clear(); sessionStorage.clear();');
    await without.close();
  }

  // ---------- the sky windows: a file of their own, for whoever goes that way ----------
  {
    // (Whoever has ways of its own never takes them, so it's one of the page's own that does.)
    const MINE = 'my-robin0000001', comes = `await Companions.addDesign(${JSON.stringify({ ...PLAYED, id: MINE })}); await Companions.setOnScreen('${MINE}', true);`;
    const windows = `[...globalThis[Symbol.for('companions.modules')]['engine/stage.js'].props].some(p => p.kind === 'skywindows')`;
    const files = page => page.requests.filter(u => /\/web\/dist\/companions\/sky-[A-Z0-9]+\.js$/.test(u)).length;
    const page = await openPage('/web/test/spots.html', { startOptions: { companions: ['clawd'] } });
    await page.waitFor('return window.__started && Companions.regions().length === 1;');
    await page.eval(comes);
    const before = files(page);
    await page.eval(`window.__sky = null; Companions.showMe('${MINE}', 'skywindows').then(shown => { window.__sky = shown; });`);
    const open = await page.waitFor(`return ${windows};`, 15000), done = await page.waitFor('return window.__sky !== null;', 30000);
    const shown = done && await page.eval('return window.__sky;');
    check(before === 0 && open && shown === true && files(page) >= 1, 'sky windows: a Show me of them loads them and plays', JSON.stringify({ before, open: !!open, shown, loaded: files(page) }));
    reportLogs(page, 'sky windows');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();

    const without = await openPage('/web/test/spots.html', { startOptions: { companions: ['clawd'] }, blocked: ['*/web/dist/companions/sky-*.js'] });
    await without.waitFor('return window.__started && Companions.regions().length === 1;');
    await without.eval(comes);
    const played = await without.eval(`return await Companions.showMe('${MINE}', 'skywindows');`), other = await without.eval(`return await Companions.showMe('${MINE}', 'jetpack');`);
    const errors = pageErrors(without).filter(l => !/^network: /.test(l.text));
    check(played === false && other === true && files(without) >= 1 && !errors.length, 'sky windows: with their file missing a Show me of them says no, the other ways play, and there is no error',
      JSON.stringify({ played, other, asked: files(without), errors: errors.map(e => e.text).slice(0, 3) }));
    await without.eval('localStorage.clear(); sessionStorage.clear();');
    await without.close();
  }

  // ---------- the play with the pointer: a file of its own, for the first one that is invited to it ----------
  {
    // (Neko comes for a pointer that rests anywhere on the screen, as soon as it has nothing else to do.)
    const files = page => page.requests.filter(u => /\/web\/dist\/companions\/pointer-[A-Z0-9]{8}\.js$/.test(u)).length;
    const invited = async page => {
      await page.waitFor('return window.__started && Companions.regions().length === 1;');
      const before = files(page);
      for (const x of [500, 520, 540]) await mouse(page, 'mouseMoved', x, 300, { button: 'none', buttons: 0 });
      return before;
    };
    const page = await openPage('/web/test/spots.html', { startOptions: { companions: ['neko'] } });
    const before = await invited(page), plays = await page.waitFor(`return ${CAST}.some(me => me.playingPointer);`, 90000), loaded = files(page);
    const shown = await page.eval("return await Companions.showMe('neko', 'pointer');");
    check(before === 0 && !!plays && loaded === 1 && shown === true && files(page) === 1, 'play with the pointer: a pointer that rests brings its file, once, and then somebody plays',
      JSON.stringify({ before, plays: !!plays, loaded, shown }));
    reportLogs(page, 'play with the pointer');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();

    // (Bit, whose own file needs none of it.)
    const without = await openPage('/web/test/spots.html', { startOptions: { companions: ['bit'] }, blocked: ['*/web/dist/companions/pointer-*.js'] });
    await invited(without);
    const played = await without.eval("return await Companions.showMe('bit', 'pointer');");
    const errors = pageErrors(without).filter(l => !/^network: /.test(l.text));
    check(played === false && files(without) >= 1 && !errors.length && await without.eval('return Companions.regions().length === 1;'), 'play with the pointer: with its file missing a Show me of it says no, the companion stays, and there is no error',
      JSON.stringify({ played, asked: files(without), errors: errors.map(e => e.text).slice(0, 3) }));
    await without.eval('localStorage.clear(); sessionStorage.clear();');
    await without.close();
  }

  // The script's tag a second time on the page: a duel after it is the first copy's like everything else, so both fight on the page.
  {
    const page = await openPage('/web/test/bundle.html');
    await page.waitFor('return Companions.regions().length === 2;');
    const duel = await page.eval(`await new Promise((resolve, reject) => document.head.append(Object.assign(document.createElement('script'), { src: '/web/dist/companions.min.js', onload: resolve, onerror: reject })));
      const tall = Math.max(...Companions.regions().map(r => r.height)), seen = [], off = Companions.on('hitRegions', list => seen.push(...list));
      const played = await Companions.showMe('clawd', 'fight.duel', { with: 'chrome' });
      off();
      return { played, seen: seen.length, outside: seen.filter(r => r.x + r.width < 0 || r.y + r.height < 0 || r.x > innerWidth || r.y > innerHeight).length,
        // (In most of it: Clawd's big attack at the end makes him more than three times as high for two seconds. At another size than the page's they would be so all the time.)
        grown: Math.max(...['clawd', 'chrome'].map(id => seen.filter(r => r.id === id).map(r => r.height).sort((a, b) => a - b)).map(all => all[all.length >> 1] ?? Infinity)) / tall };`);
    check(duel.played === true && duel.seen > 0 && !duel.outside && duel.grown < 1.6, 'fights: a duel after a second script tag is fought on the page, at their own size', JSON.stringify(duel));
    reportLogs(page, 'fights: a second script tag');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();
  }
  // Their file takes its time (every request for it waits until Fetch.disable), and the visitor or the page goes on meanwhile.
  for (const meanwhile of ['hidden', 'destroy']) {
    const page = await openPage('/web/test/bundle.html');
    await page.waitFor('return Companions.regions().length === 2;');
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/fights-*.js' }] });
    await page.eval("window.__shown = 'loading'; Companions.showMe('clawd', 'fight.duel', { with: 'chrome' }).then(r => { __shown = r; }, e => { __shown = String(e); });");
    const asked = () => page.requests.some(u => /\/fights-[A-Z0-9]+\.js$/.test(u));
    for (let i = 0; i < 50 && !asked(); i++) await sleep(100);
    const state = () => page.eval(`const f = window.__test.frames; await new Promise(r => setTimeout(r, 400));
      return { shown: __shown, hidden: ${SHADOW}.querySelector('canvas').hidden, frames: window.__test.frames - f, on: Companions.regions().length };`);
    if (meanwhile === 'hidden') {
      await page.eval("Companions.setOptions({ motion: 'hidden' });");
      await sleep(200);
      const loading = await state();
      check(asked() && loading.shown === 'loading' && loading.hidden && loading.frames === 0, 'fights: Hidden, chosen while a Show me of a duel loads, hides them at once', JSON.stringify(loading));
      await page.send('Fetch.disable');
      const answered = await page.waitFor("return __shown !== 'loading';", 5000), after = await state();
      check(answered && after.shown === false && after.hidden && after.frames === 0, 'fights: and once they are here that duel is not played', JSON.stringify(after));
      await page.eval("Companions.setOptions({ motion: 'moving' });");
      check(await page.eval("return await Companions.showMe('clawd', 'fight.duel', { with: 'chrome' });") === true, 'fights: in Moving again, the next one is');
    } else {
      await page.eval('await Companions.destroy(); await Companions.start();');
      await page.send('Fetch.disable');
      const answered = await page.waitFor("return __shown !== 'loading';", 5000);
      await sleep(500);
      const after = await state();
      check(asked() && answered && after.shown === false && after.on === 2 && !after.hidden && after.frames > 0, 'fights: destroy() while a Show me of a duel loads ends it, and the next start goes on', JSON.stringify(after));
    }
    reportLogs(page, `fights: ${meanwhile} while they load`);
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();
  }

  // ---------- the page's own companions: a file of their own, and one for each of their moves ----------
  {
    const MINE = 'my-robin0000001', NAME = '<img src=x onerror=a()>', design = JSON.stringify({ ...PLAYED, id: MINE, name: NAME });
    const files = (page, name = '\\w+') => page.requests.filter(u => new RegExp(`/web/dist/companions/made-${name}-?[A-Z0-9]*\\.js$`).test(u)).length;
    const page = await openPage('/web/test/bundle.html?manual');
    await page.waitFor('return !!window.Companions;');
    // Given before the start, and one more while it runs.
    const start = await page.eval(`const added = await Companions.addDesign(${design});
      await Companions.start({ companions: ['clawd', '${MINE}'], activity: 'background', gatherings: 'never', storage: 'made-check' });
      for (let i = 0; i < 50 && Companions.regions().length < 2; i++) await new Promise(r => setTimeout(r, 100));
      return { added, on: Companions.regions().map(r => r.id).join(), listed: Companions.designs().at(-1), again: await Companions.addDesign(${design}).then(() => '', e => e.message) };`);
    check(start.added === true && start.on === `clawd,${MINE}` && start.listed.name === NAME && start.listed.group === 'Yours' && /already/.test(start.again),
      "the page's own design: given before the start it is there from the start, and once", JSON.stringify(start));
    const later = await page.eval(`const other = { ...${design}, id: 'my-other0000001', name: 'Other', moves: { walk: 'hop' } }, count = Companions.getCompanions().length;
      const bad = await Companions.addDesign({ ...other, body: { ...other.body, art: [] } }).then(() => '', e => e.message), same = Companions.getCompanions().length === count;
      await Companions.addDesign(other); Companions.setOnScreen(other.id, true); await new Promise(r => setTimeout(r, 600));
      const on = Companions.regions().length;
      await Companions.removeDesign(other.id); await new Promise(r => setTimeout(r, 200));
      return { bad, same, on, after: Companions.regions().length, count: Companions.getCompanions().length - count };`);
    check(/can't be used: /.test(later.bad) && later.same && later.on === 3 && later.after === 2 && later.count === 0,
      "the page's own design: a bad one changes nothing, one added while they run can go on the page, and one is taken away", JSON.stringify(later));
    // Its name is text wherever it shows: over it, and in the menu.
    await page.eval('Companions.openSettings();');
    await page.waitFor(`return ${SHADOW}.querySelector('dialog')?.open && !!${SHADOW}.querySelector(${JSON.stringify(MENU.is)});`, 5000);
    await page.eval(`const s = ${SHADOW}; ${MENU.everybody}`);
    const isListed = await page.waitFor(`return ${SHADOW}.querySelectorAll(${JSON.stringify(MENU.one)}).length > ${ALL};`, 5000);
    const shown = await page.eval(`const root = ${SHADOW};
      return { labels: [...root.querySelectorAll('.target')].map(t => t.getAttribute('aria-label')), text: root.querySelector('dialog').textContent.includes(${JSON.stringify(NAME)}), img: root.querySelectorAll('img').length, bad: window.__test.violations.length };`);
    check(isListed && shown.labels.includes(NAME) && shown.text && !shown.img && !shown.bad, "the page's own design: markup in its name is shown as text", JSON.stringify({ isListed: !!isListed, ...shown }));
    await page.eval('Companions.closeSettings(); await Companions.reset();');
    check(await page.waitFor(`return Companions.regions().some(r => r.id === '${MINE}');`), "the page's own design: it stays over a reset()");
    check(files(page) > 5 && files(page, 'stomp') === 1, "the page's own design: its moves came, each from its own file", `${files(page)} files`);
    reportLogs(page, "the page's own design");
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();

    // One of its moves can't be had: it isn't there, and the others are.
    const without = await openPage('/web/test/bundle.html', { blocked: ['*/web/dist/companions/made-stomp-*.js'] });
    await without.waitFor('return Companions.regions().length === 2;');
    const before = files(without), refused = await without.eval(`const why = await Companions.addDesign(${design}).then(() => '', e => e.message);
      return { why, known: Companions.getCompanions().includes('${MINE}'), on: Companions.regions().length };`);
    check(before === 0 && /made-stomp/.test(refused.why) && !refused.known && refused.on === 2, "the page's own design: a page without one loads nothing for it; one whose move can't be had is refused", JSON.stringify({ before, ...refused }));
    await without.eval('localStorage.clear(); sessionStorage.clear();');
    await without.close();
  }

  // ---------- the general ways: the jetpack, the hook, the wormhole and the parachute come with the page's own companions ----------
  {
    const MINE = 'my-robin0000001', FOUR = ['jetpack', 'hook', 'wormhole', 'parachute'], modules = "globalThis[Symbol.for('companions.modules')]";
    const does = { ...Object.fromEntries(PLAYED.moves.travel.map(way => [way, false])), ...Object.fromEntries(FOUR.map(way => [way, true])) };
    const comes = `await Companions.addDesign(${JSON.stringify({ ...PLAYED, id: MINE })});`, loaded = page => page.requests.map(u => u.match(/\/companions\/([\w-]+)-[A-Z0-9]{8}\.js$/)?.[1]).filter(Boolean);
    const startOptions = { companions: ['clawd'], activity: 'background', gatherings: 'never', storage: 'ways-check' };
    const page = await openPage('/web/test/spots.html', { startOptions });
    await page.waitFor('return window.__started && Companions.regions().length === 1;');
    await sleep(500);
    const first = loaded(page).length, none = await page.eval(`return await Companions.showMe('clawd', 'jetpack');`), more = loaded(page).slice(first);
    check(none === false && more.every(name => name === 'showme'), 'the general ways: clawd has no jetpack, and asking for it loads nothing but what answers a Show me', JSON.stringify({ none, more }));
    // One that comes long after the page opened. What is seen of each way: its pack, its canopy, its gun or its wormholes.
    await sleep(3000);
    const went = await page.eval(`for (const [left, top] of [[60, 560], [900, 330]]) { const el = document.createElement('div'); el.style.cssText = 'position: fixed; width: 320px; height: 150px; background: #dde; left: ' + left + 'px; top: ' + top + 'px'; el.setAttribute('data-companions-surface', ''); document.body.append(el); }
      ${comes} Companions.setCompanion('${MINE}', { does: ${JSON.stringify(does)} }); Companions.setOnScreen('${MINE}', true);
      const { cast } = ${modules}['engine/companion.js'], { props } = ${modules}['engine/stage.js'], me = () => cast.find(o => o.design.id === '${MINE}'), its = kind => [...props].some(p => p.kind === kind && p.owner === me());
      for (let i = 0; i < 100 && !(me()?.anchor && !me().moving); i++) await new Promise(r => setTimeout(r, 100));
      const seen = new Set(), off = Companions.on('frame', () => { const o = me(); if (o.pose.pack) seen.add('jetpack'); if (o.chute === 1) seen.add('parachute'); if (its('hook')) seen.add('hook'); if (its('wormhole')) seen.add('wormhole'); });
      const all = {};
      for (const way of ${JSON.stringify(FOUR)}) { seen.clear(); all[way] = [await Companions.showMe('${MINE}', way), seen.has(way), me().alpha, me().chute || 0, its('hook') || its('wormhole')].join(); }
      off(); return all;`);
    check(FOUR.every(way => went[way] === 'true,true,1,0,false'), "the general ways: a design of the page's own, added long after the page opened, goes by each of the four", JSON.stringify(went));
    reportLogs(page, 'the general ways');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();

    // The file that brings them can't be had: then there is no companion that would need them, and the others go on.
    const without = await openPage('/web/test/spots.html', { startOptions, blocked: ['*/web/dist/companions/made-*.js'] });
    await without.waitFor('return window.__started && Companions.regions().length === 1;');
    const left = await without.eval(`const why = await (async () => { ${comes} })().then(() => '', e => e.message);
      return { why: !!why, known: Companions.getCompanions().includes('${MINE}'), jetpack: await Companions.showMe('clawd', 'jetpack'), far: await Companions.showMe('clawd', 'far'), on: Companions.regions().length };`);
    const errors = pageErrors(without).filter(l => !/^network: /.test(l.text));
    check(left.why && !left.known && left.jetpack === false && left.far === true && left.on === 1 && !errors.length,
      'the general ways: with their file missing the page hears that its design didn\'t come, clawd gets about as ever, and there is no error', JSON.stringify({ ...left, errors: errors.map(e => e.text).slice(0, 3) }));
    await without.eval('localStorage.clear(); sessionStorage.clear();');
    await without.close();
  }

  // ---------- a place and a party: what a page's script asks for at a point or a moment it says ----------
  {
    const MINE = 'my-robin0000001', design = JSON.stringify({ ...PLAYED, id: MINE });
    const files = page => page.requests.filter(u => /\/web\/dist\/companions\/directed-[A-Z0-9]+\.js$/.test(u)).length;
    // A window of the page's own, which can be closed again: 300 x 200 at (left, top).
    const OPEN = `const open = (id, left, top) => { const el = document.createElement('div'); el.id = id; el.style.cssText = 'position: fixed; width: 300px; height: 200px; background: #dde; border: 1px solid #99a; left: ' + left + 'px; top: ' + top + 'px'; el.setAttribute('data-companions-surface', ''); document.body.append(el); return el; };`;
    const startOptions = { companions: ['clawd', 'chrome'], activity: 'background', gatherings: 'never', scroll: 'fall', storage: 'place-check' };
    const cold = await openPage('/web/test/spots.html');
    await cold.waitFor('return !!window.Companions;');
    check(await cold.eval(`const calls = await Promise.allSettled([Companions.ours.bringSnowman(),
      Companions.ours.build('clawd', { with: 'chrome', place: { on: '#box', x: 150 } })]);
      return calls.every(c => c.status === 'rejected' && c.reason.message.includes('start()'));`) && !files(cold),
      'a placed build and its warm-up require start before either file is requested');
    await cold.close();
    {
      const route = await openPage('/web/test/spots.html', { startOptions });
      await route.waitFor('return window.__started;');
      await route.send('Fetch.enable', { patterns: [{ urlPattern: '*/companions/directed-*.js' }] });
      await route.eval(`window.__building = 'waiting';
        Companions.ours.build('clawd', { with: 'chrome', place: { on: '#box', x: 150 } }).then(is => __building = is);`);
      for (let i = 0; i < 50 && !files(route); i++) await sleep(100);
      await route.eval(`Companions.ours.endSnowman(); window.__old = Promise.all([Companions.party({ ms: 500 }), Companions.ours.bringSnowman(),
        Companions.showMe('clawd', 'far', { place: { on: '#box', x: 150 } }).then(is => (window.__placed = is)),
        Companions.setOnScreen('bit', true, { place: { on: '#box', x: 150 } })]);`);
      check(await route.eval('return window.__placed === undefined;'), 'a placed move waits for its file');
      check(await route.eval('return __building === false;'), 'removal answers a placed build before even the first file arrives');
      await route.eval(`await Companions.destroy(); await Companions.start(${JSON.stringify(startOptions)});`);
      check(await route.eval(`return await Promise.race([__old.then(() => true), new Promise(r => setTimeout(r, 500, false))]);`),
        'restart: the old commands settle before their file arrives');
      await route.send('Fetch.disable');
      check(files(route) && await route.eval("return JSON.stringify(await __old) === '[[],false,false,false]';"),
        'restart: a party, snowman, placed move and placement still loading belong only to the route that asked');
      reportLogs(route, 'commands across restart');
      await route.close();
    }
    const page = await openPage('/web/test/spots.html', { startOptions });
    await page.waitFor('return window.__started && Companions.regions().length === 2;');
    const placed = await page.eval(`${OPEN}
      await Companions.addDesign(${design});
      const before = performance.getEntriesByType('resource').filter(e => /directed-/.test(e.name)).length;
      const seen = []; Companions.on('frame', () => { const me = ${CAST}.find(o => o.design.id === '${MINE}'); if (me && seen.length < 20) seen.push([me.x, me.y, me.alpha, me.jump]); });
      const no = await Companions.setOnScreen('${MINE}', true, { place: { on: open('other', 970, 380), x: 2 } });
      const wrong = await Companions.setOnScreen('${MINE}', true, { place: { on: '#missing', x: 20 } }).then(() => '', e => e.message);
      const nobody = Companions.regions().length;
      // (The window has been there for no frame at all.)
      const yes = await Companions.setOnScreen('${MINE}', true, { place: { on: open('win', 120, 300), x: 130 } });
      const on = Companions.getOptions().companions.includes('${MINE}');
      for (let i = 0; i < 100 && seen.length < 20; i++) await new Promise(r => setTimeout(r, 50));
      return { before, no, wrong, nobody, yes, on, seen };`);
    check(placed.before === 0 && placed.no === false && /matches nothing/.test(placed.wrong) && placed.nobody === 2,
      'a place: where it has no room or there is nothing, nobody comes', JSON.stringify({ ...placed, seen: undefined }));
    check(placed.yes && placed.on && placed.seen.length === 20 && placed.seen.every(at => at.join() === '250,300,1,0'),
      'a place: a design of the page\'s own stands at that very point of a window that has just opened, from its first frame on', JSON.stringify(placed.seen.slice(0, 3)));
    const went = await page.eval(`const there = await Companions.showMe('${MINE}', 'jetpack', { place: { on: '#other', x: 150 } }), me = ${CAST}.find(o => o.design.id === '${MINE}');
      return { there, x: me.x, y: me.y };`);
    check(went.there && went.x === 1120 && went.y === 380, 'a place: its jetpack takes it to the point the page says', JSON.stringify(went));
    // The window closes under it: with only its parachute on, it comes down with that.
    const fell = await page.eval(`const travel = ${design}.moves.travel;
      Companions.setCompanion('${MINE}', { does: { ...Object.fromEntries(travel.map(way => [way, false])), parachute: true } });
      const me = ${CAST}.find(o => o.design.id === '${MINE}'); let chute = 0;
      const off = Companions.on('frame', () => { chute = Math.max(chute, me.chute || 0); });
      document.querySelector('#other').remove();
      for (let i = 0; i < 150 && !(chute && me.anchor && !me.moving); i++) await new Promise(r => setTimeout(r, 100));
      off(); return { chute, y: Math.round(me.y), landed: !!me.anchor };`);
    check(fell.chute === 1 && fell.landed && fell.y > 500, 'a place: when its window closes it comes down with its parachute', JSON.stringify(fell));

    // Everybody dances at once, but one the page holds; the promise and the event come when nobody does any more.
    const party = await page.eval(`const events = [], cast = ${CAST}, t = performance.now(); Companions.on('party', e => events.push({ ...e, dancing: cast.filter(me => me.dancing).length }));
      for (let i = 0; i < 100 && !Companions.hold('clawd'); i++) await new Promise(r => setTimeout(r, 100));
      for (let i = 0; i < 100 && !cast.every(me => me.anchor && !me.moving); i++) await new Promise(r => setTimeout(r, 100));
      const over = Companions.party({ ms: 3000, beat: 400 }), same = Companions.party();
      await new Promise(r => setTimeout(r, 700));
      const first = cast.filter(me => me.dancing).map(me => me.design.id);
      Companions.hold('clawd', false);
      const danced = await over, after = cast.filter(me => me.dancing).length, waited = await same;
      const next = Companions.party();
      for (let i = 0; i < 100 && !cast.every(me => me.dancing); i++) await new Promise(r => setTimeout(r, 100));
      await Companions.party(false);
      return { first, danced, after, waited, events, next: await next, dancing: cast.filter(me => me.dancing).length };`);
    check(party.first.sort().join() === `chrome,${MINE}` && party.danced.sort().join() === `chrome,clawd,${MINE}` && party.waited.length === 3 && party.after === 0,
      'a party: all but the one on hold dance within a moment, that one once it is let go, and the promise comes when the last has stopped', JSON.stringify(party));
    check(party.events.map(e => e.on).join() === 'true,false,true,false' && party.events.filter(e => !e.on).every(e => e.dancing === 0 && e.ids.length === 3) && party.next.length === 3 && !party.dancing,
      'a party: its event tells the first beat and the end, also when the page ends it', JSON.stringify(party.events));
    check(files(page) === 1, 'a place and a party: their file loads once, with the first of them', `${files(page)} times`);
    reportLogs(page, 'a place and a party');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();

    // For a visitor who wants less motion: put there all the same, but no party.
    const still = await openPage('/web/test/spots.html', { reducedMotion: true, startOptions });
    await still.waitFor('return window.__started && Companions.regions().length === 2;');
    // A menu that opens over the beginning of the edge it stands on, or a banner: it stays right there, and so it does when that closes.
    // (Nobody else is here meanwhile: one that loses its place to a window takes the nearest one, and could be where Bit is to be put.)
    const ALONE = "for (const id of Companions.getOptions().companions) if (id !== 'bit') await Companions.setOnScreen(id, false);";
    for (const how of ['absolute', 'fixed']) {
      const kept = await still.eval(`${OPEN} ${ALONE}
        const there = await Companions.setOnScreen('bit', true, { place: { on: '#box', x: 400 } }), me = ${CAST}.find(o => o.design.id === 'bit'), top = document.querySelector('#box').getBoundingClientRect().top;
        const seen = new Set(), look = async () => { for (let i = 0; i < 40; i++) { await new Promise(r => requestAnimationFrame(r)); seen.add([me.x, me.y, me.alpha].map(Math.round).join()); } };
        await look();
        const menu = open('menu', 120, top - 60); menu.style.position = '${how}';
        await look(); menu.remove(); await look();
        Companions.setOnScreen('bit', false);
        return { there, seen: [...seen] };`);
      check(kept.there && kept.seen.length === 1, `a place: something ${how} that opens over the beginning of an edge and closes again moves nobody further along it`, JSON.stringify(kept));
    }
    for (const how of ['removed', 'covered', 'superseded', 'destroyed']) {
      const failed = await still.eval(`${OPEN} ${ALONE}
        await Companions.load(['bit']); await Companions.party(false);
        const el = open('pending', 120, 300), put = x => Companions.setOnScreen('bit', true, { place: { on: el, x } });
        Companions.pause();
        let early = false;
        const first = put(130).then(ok => { early = true; return ok; });
        await new Promise(r => setTimeout(r, 100));
        const waited = !early && Companions.getOptions().companions.includes('bit');
        let second, cover;
        if ('${how}' === 'removed') el.remove();
        if ('${how}' === 'covered') cover = open('cover', 120, 200);
        if ('${how}' === 'superseded') second = put(200);
        if ('${how}' === 'destroyed') {
          await Companions.destroy();
          el.remove();
          await Companions.start(${JSON.stringify(startOptions)});
        }
        Companions.resume();
        const result = await first, next = await second, me = ${CAST}.find(o => o.design.id === 'bit');
        const ok = waited && !result && (second ? next && me?.x === 320 : !me && !Companions.getOptions().companions.includes('bit'));
        if (me) Companions.setOnScreen('bit', false);
        el.remove(); cover?.remove();
        return ok;`);
      check(failed, `a place: ${how} before resume, the first placement fails and leaves no stray companion`);
    }
    // What the page asks for from its own listener, while an older order ends: the last one asked for counts.
    const inside = await still.eval(`${OPEN} ${ALONE}
      const el = open('inside', 120, 300), put = x => Companions.setOnScreen('bit', true, { place: { on: el, x } });
      const once = then => { const off = Companions.on('change', c => { if (c.type === 'onScreen' && c.id === 'bit' && !c.on) { off(); then(); } }); };
      Companions.pause();
      const first = put(130);
      await new Promise(r => setTimeout(r, 100));
      let newer;
      once(() => { newer = put(250); });
      Companions.setOnScreen('bit', false);
      Companions.resume();
      const answers = [await first, await newer], x = ${CAST}.find(o => o.design.id === 'bit')?.x;
      Companions.setOnScreen('bit', false);
      Companions.pause();
      const last = put(130);
      await new Promise(r => setTimeout(r, 100));
      let again;
      // (Its window goes first: one of those who start anew would stand on it, and be where the next check puts Bit.)
      once(() => { el.remove(); again = Companions.start(${JSON.stringify(startOptions)}).then(() => 'started', e => String(e)); });
      await Companions.destroy();
      const after = [await last, await again];
      return { answers, x, after, there: Companions.getOptions().companions.includes('bit') };`);
    check(inside.answers.join() === 'false,true' && inside.x === 370 && inside.after.join() === 'false,started' && !inside.there,
      'a place: the page can ask for a newer one, and start again, right when it hears that the older one ended', JSON.stringify(inside));
    const calm = await still.eval(`${OPEN} const events = []; Companions.on('party', e => events.push(e));
      const there = await Companions.setOnScreen('bit', true, { place: { on: open('win', 120, 300), x: 130 } }), others = there ? undefined : Companions.regions();
      await new Promise(r => setTimeout(r, 1000));
      const r = Companions.regions().find(q => q.id === 'bit');
      return { there, others, at: r && [Math.round(r.x + r.width / 2), Math.round(r.y + r.height)], danced: await Companions.party(), events: events.length };`);
    check(calm.there && Math.abs(calm.at?.[0] - 250) < 16 && Math.abs(calm.at?.[1] - 300) < 12 && calm.danced.length === 0 && calm.events === 0,
      'a place and a party: with less motion it stands there and stays, and nobody dances', JSON.stringify(calm));
    await still.eval('localStorage.clear(); sessionStorage.clear();');
    await still.close();

    // Two build a snowman where the page says, with a file that comes with the first one; what is there goes when the page says so.
    const THERE = "[...globalThis[Symbol.for('companions.modules')]['engine/stage.js'].props].filter(one => one.layer === -0.5).length", scenes = page => page.requests.filter(u => /\/web\/dist\/companions\/directed-scene-[A-Z0-9]+\.js$/.test(u)).length;
    // (On an edge with room for the tiny one: what its two do is the same, and sooner done. Nobody else is there, who could walk to where they are put.)
    const PAIR = `const box = open('win', 120, 300), two = ['bit', 'clawd'], at = { place: { on: box, x: 150 } };
      const some = async is => { for (let k = 0; k < 100; k++) { if (await is()) return true; await new Promise(r => setTimeout(r, 50)); } return false; };
      for (const { id } of Companions.regions()) await Companions.setOnScreen(id, false);
      await some(() => !${CAST}.length);
      for (const [i, id] of two.entries()) if (!await some(() => Companions.setOnScreen(id, true, { place: { on: box, x: 50 + 200 * i } }))) throw new Error(id + ' has no place there');`;
    const builds = await openPage('/web/test/spots.html', { startOptions });
    await builds.waitFor('return window.__started && Companions.regions().length === 2;');
    const early = await builds.eval(`${OPEN} ${PAIR} window.__at = at; const had = ${THERE};
      const nobody = await Companions.ours.build('bit', { with: 'chrome-not-here', ...at }), alone = await Companions.ours.build('bit', { with: 'bit', ...at }), narrow = await Companions.ours.build('bit', { with: 'clawd', size: 'big', ...at }), left = ${THERE};
      const answer = Companions.ours.build('bit', { with: 'clawd', ...at });
      await new Promise(r => setTimeout(r, 1500));
      const begun = ${THERE}, gone = await Companions.ours.endSnowman();
      return { had, nobody, alone, narrow, left, begun, gone, answer: await answer, after: ${THERE} };`);
    check(!early.nobody && !early.alone && !early.narrow && early.left === early.had, 'a snowman: where there is no room for it or nobody to build it with, nothing happens', JSON.stringify(early));
    check(!builds.requests.some(u => /\/showme-[A-Z0-9]+\.js$/.test(u)), 'a snowman: the placed build never fetches the ordinary player');
    check(early.begun === early.had + 1 && early.gone === true && early.answer === false && early.after === early.had, 'a snowman: the page ends it before it is done, and nothing of it is left', JSON.stringify(early));
    // Nor when one of the two is in the visitor's hand, or naps.
    const where = await builds.eval(`for (let i = 0; i < 100 && !Companions.hold('bit'); i++) await new Promise(r => setTimeout(r, 50)); await new Promise(r => setTimeout(r, 200)); const q = Companions.regions().find(one => one.id === 'bit'); return { x: q.x + q.width / 2, y: q.y + q.height / 2 };`);
    await mouse(builds, 'mouseMoved', where.x, where.y, { button: 'none', buttons: 0 }); await mouse(builds, 'mousePressed', where.x, where.y, { buttons: 1 });
    for (let i = 1; i <= 6; i++) { await mouse(builds, 'mouseMoved', where.x + 2 * i, where.y - 10 * i, { buttons: 1 }); await sleep(30); }
    const held = await builds.eval(`const me = ${CAST}.find(one => one.design.id === 'bit'); return { held: !!me.held, stood: await Companions.ours.build('bit', { with: 'clawd', ...__at }), there: ${THERE} };`);
    await mouse(builds, 'mouseReleased', where.x + 12, where.y - 60);
    const naps = await builds.eval(`const me = ${CAST}.find(one => one.design.id === 'clawd'); for (let i = 0; i < 100 && !${CAST}.every(one => one.anchor && !one.held); i++) await new Promise(r => setTimeout(r, 50));
      me.sleeping = true; const stood = await Companions.ours.build('bit', { with: 'clawd', ...__at }), there = ${THERE}; me.sleeping = false; return { stood, there };`);
    check(held.held && !held.stood && !held.there && !naps.stood && !naps.there, 'a snowman: not with one who is in the visitor\'s hand or naps', JSON.stringify({ held, naps }));
    // (While one that came to nothing still sinks away, the page asks again.)
    const built = await builds.eval(`const first = Companions.ours.build('bit', { with: 'clawd', ...__at }); await new Promise(r => setTimeout(r, 1500)); Companions.ours.endSnowman();
      const no = await first, sinks = ${THERE}, stood = await Companions.ours.build('bit', { with: 'clawd', ...__at, after: 500 }), there = ${THERE}, gone = [${CAST}.every(me => me.anchor)];
      for (let i = 0; i < 100 && ${THERE} === there; i++) await new Promise(r => setTimeout(r, 100));
      return { no, sinks, stood, there, gone, after: ${THERE} };`);
    check(built.no === false && built.sinks === 1 && built.stood === true, 'a snowman: the page asks again right after one came to nothing, and gets it', JSON.stringify(built));
    check(built.stood === true && built.gone[0] && built.after === built.there - 1, 'a snowman: two build one, and it goes by itself after the time the page says', JSON.stringify(built));
    // The page lays something new under both in the moment in which it asks, puts it away once he stands, and has him stand on a mark of its own from then on.
    const foot = await builds.eval(`${OPEN} const wait = ms => new Promise(r => setTimeout(r, ms)), { env } = globalThis[Symbol.for('companions.modules')]['engine/core.js'];
      const both = open('both', 120, 300), mark = document.createElement('i'), seen = []; mark.style.cssText = 'position: fixed; left: 260px; top: 300px'; document.body.append(mark); document.querySelector('#win').remove();
      const answer = Companions.ours.build('bit', { with: 'clawd', place: { on: both, x: 150 }, foot: { on: mark, x: 10 }, heap: { lies: true } });
      for (let i = 0; i < 100 && !${THERE}; i++) await wait(10);
      // (Where its snow is drawn, in every frame: its left side and what it stands on. Its picture is as high as the hill is just then, which gets lower as the balls grow.)
      const [one] = ${THERE.replace('.length', '')}, draw = one?.draw;
      if (one) one.draw = now => { const at = []; env.ctx.drawImage = function (...how) { at.push(how.at(-4), how.at(-3) + how.at(-1)); return Object.getPrototypeOf(this).drawImage.apply(this, how); }; try { draw(now); } finally { delete env.ctx.drawImage; } if (at.length) seen.push(at.slice(0, 2).join()); };
      const stood = await answer; both.remove(); await wait(2500);
      const places = [...new Set(seen)], there = ${THERE}; seen.length = 0; mark.style.top = '340px'; await wait(300);
      const next = seen.at(-1); mark.style.display = 'none';
      for (let i = 0; i < 100 && ${THERE}; i++) await wait(100);
      return { stood, places, there, next, after: ${THERE} };`);
    const [[x, y] = []] = foot.places.map(at => at.split(',').map(Number));
    check(foot.stood === true, 'a snowman: also when the page lays that under both in the very moment in which it asks', JSON.stringify(foot));
    check(foot.places.length === 1 && foot.there === 1 && foot.next === `${x},${y + 40}` && foot.after === 0, 'a snowman: once built it stands where the page says apart from that, without a jump, goes along with it and comes down when that is gone', JSON.stringify(foot));
    check(scenes(builds) === 1 && scenes(page) === 0, 'a snowman: its file loads once, with the first of them, and with nothing else a page asks for', `${scenes(builds)} and ${scenes(page)} times`);
    reportLogs(builds, 'a snowman');
    await builds.eval('localStorage.clear(); sessionStorage.clear();');
    await builds.close();

    // With less motion it is there at once. Without its file there is none, and they go on; and nothing is left once they are stopped.
    const calmly = await openPage('/web/test/spots.html', { reducedMotion: true, startOptions });
    await calmly.waitFor('return window.__started && Companions.regions().length === 2;');
    const whole = await calmly.eval(`${OPEN} ${PAIR} const t = performance.now(), stood = await Companions.ours.build('bit', { with: 'clawd', ...at }), took = performance.now() - t, there = ${THERE};
      const who = two.map(id => Math.round(${CAST}.find(me => me.design.id === id).x));
      Companions.pause();
      const c = ${SHADOW}.querySelector('.stage'), d = c.width / c.getBoundingClientRect().width;
      const ink = () => c.getContext('2d').getImageData(250*d, 215*d, 40*d, 85*d).data.filter((v, i) => i % 4 === 3 && v).length;
      const before = ink(), gone = await Companions.ours.endSnowman(), left = ink();
      Companions.resume();
      const rebuilt = await Companions.ours.build('bit', { with: 'clawd', ...at });
      await Companions.destroy();
      return { stood, took, there, who, before, gone, left, rebuilt, after: ${THERE} };`);
    check(whole.gone && whole.before > whole.left && whole.rebuilt, 'a snowman: even paused, the last picture changes as soon as the static man goes', JSON.stringify(whole));
    check(whole.stood && whole.took < 1500 && whole.who.join() === '170,370' && whole.there === 1 && whole.after === 0, 'a snowman: with less motion it is there at once and nobody goes anywhere, and it is gone with the companions', JSON.stringify(whole));
    await calmly.close();
    const fileless = await openPage('/web/test/spots.html', { startOptions, blocked: ['*/web/dist/companions/directed-scene-*.js'] });
    await fileless.waitFor('return window.__started && Companions.regions().length === 2;');
    const noFile = await fileless.eval(`${OPEN} ${PAIR} return { stood: await Companions.ours.build('bit', { with: 'clawd', ...at }), ahead: await Companions.ours.bringSnowman(), on: Companions.regions().length };`);
    check(noFile.stood === false && noFile.ahead === false && noFile.on === 2, 'a snowman: with its file missing there is none, and the companions go on', JSON.stringify(noFile));
    await fileless.eval('localStorage.clear(); sessionStorage.clear();');
    await fileless.close();
    // Stopped and started again while its file loads (that waits until Fetch.disable): what was asked before is over, and the next ones are built as ever. In Hidden, where no frame comes, nothing is left waiting for one.
    const again = await openPage('/web/test/spots.html', { startOptions });
    await again.waitFor('return window.__started && Companions.regions().length === 2;');
    await again.send('Fetch.enable', { patterns: [{ urlPattern: '*/directed-scene-*.js' }] });
    await again.eval(`${OPEN} ${PAIR} window.__stood = 'loading'; Companions.ours.build('bit', { with: 'clawd', ...at }).then(is => { __stood = is; }, e => { __stood = String(e); });`);
    for (let i = 0; i < 50 && !scenes(again); i++) await sleep(100);
    await again.eval(`const set = window.setTimeout;
      let waits = 0;
      window.setTimeout = (fn, ms, ...args) => {
        if (ms === 30000 && ++waits === 2) { window.__expire = fn; window.setTimeout = set; }
        return set(fn, ms, ...args);
      };
      Companions.ours.endSnowman(); Companions.ours.bringSnowman().then(ok => { window.__timed = ok; });`);
    check(await again.eval('return __stood === false;'), 'removal answers a build while its scene file is still in flight');
    await again.waitFor('return !!window.__expire;', 1000);
    await again.eval('window.__expire?.();');
    check(await again.waitFor('return window.__timed === false;', 1000), 'a stalled scene warm-up expires without a frame or teardown');
    await again.eval(`window.__warm = Companions.ours.bringSnowman();
      __stood = 'loading'; Companions.ours.build('bit', { with: 'clawd', place: { on: '#win', x: 150 } }).then(is => __stood = is);`);
    const waited = await again.eval(`const was = __stood; await Companions.destroy(); await Companions.start(${JSON.stringify(startOptions)}); return was;`);
    check(await again.eval('return __stood === false && !await Promise.race([__warm, Promise.resolve(true)]);'), 'teardown also answers both a build and a warm-up before the file arrives');
    await again.waitFor('return Companions.regions().length === 2;');
    await again.eval(`document.querySelector('#win').remove(); ${OPEN} ${PAIR} window.__at = at;`);
    await again.send('Fetch.disable');
    await again.waitFor("return __stood !== 'loading';", 5000);
    const next = await again.eval(`await new Promise(r => setTimeout(r, 300)); const no = __stood, left = ${THERE}, soon = its => Promise.race([its, new Promise(r => setTimeout(r, 20000, 'waits'))]), asks = () => Companions.ours.build('bit', { with: 'clawd', ...__at });
      const stood = await soon(asks()), gone = await soon(Companions.ours.endSnowman()), second = asks(); await new Promise(r => setTimeout(r, 1500));
      const begun = ${THERE}, t = performance.now(); Companions.setOptions({ motion: 'hidden' });
      const hidden = [await soon(second), await soon(Companions.ours.endSnowman()), await soon(asks())], took = performance.now() - t;
      Companions.setOptions({ motion: 'moving' }); await new Promise(r => setTimeout(r, 300));
      return { no, left, stood, gone, begun, hidden, took, after: ${THERE} };`);
    check(waited === 'loading' && next.no === false && next.left === 0 && next.stood === true && next.gone === true, 'a snowman: stopped and started again while its file loads, that one is over, and the next is built', JSON.stringify({ waited, ...next }));
    check(next.begun === 1 && next.hidden.join() === 'false,true,false' && next.took < 1000 && next.after === 0, 'a snowman: Hidden, chosen while they build, ends it at once, and the page is told', JSON.stringify(next));
    reportLogs(again, 'a snowman: stopped, started and hidden');
    await again.eval('localStorage.clear(); sessionStorage.clear();');
    await again.close();

    // Their file can't be had: said, and nobody comes.
    const without = await openPage('/web/test/spots.html', { startOptions, blocked: ['*/web/dist/companions/directed-*.js'] });
    await without.waitFor('return window.__started && Companions.regions().length === 2;');
    const said = await without.eval(`const why = p => p.then(() => '', e => e.message);
      const place = { on: '#box', x: 60 };
      return { place: await why(Companions.setOnScreen('bit', true, { place })), party: await why(Companions.party()),
        build: await why(Companions.ours.build('clawd', { with: 'chrome', place })), warm: await why(Companions.ours.bringSnowman()), on: Companions.regions().length };`);
    check(said.place && said.party && said.build && said.warm && said.on === 2, 'a place, a party and a snowman reject when their shared file is missing', JSON.stringify(said));
    await without.eval('localStorage.clear(); sessionStorage.clear();');
    await without.close();
  }

  // ---------- snow: the app's own, for as long as the page wants it ----------
  {
    const MODULES = "globalThis[Symbol.for('companions.modules')]", CAST = `${MODULES}['engine/companion.js'].cast`, WEATHER = `${MODULES}['engine/hooks.js'].hooks.weather`;
    const files = (page, name = 'snow') => page.requests.filter(u => new RegExp(`/web/dist/companions/${name}-[A-Z0-9]+\\.js$`).test(u)).length;
    const startOptions = { companions: ['chrome'], activity: 'background', gatherings: 'never', scroll: 'fall', storage: 'snow-check' };
    // A line of the page's own (L to L + W, at T) with two on it, a link before its right end, which it would end at if the page hadn't told them to leave that link alone, and what the page can tell of the snow there. depth(x): how much lies there, in squares.
    // drawn(): on how much of the line there is something to be seen right above it, of 1 (each snowfall has hills of its own: mostly 0.8 to 1). grabs(): the boxes of what a pointer can take besides companions. flat(units): no more than that lies anywhere.
    // both(): once the two are there and at rest. (Now and then Bit splits up into four little ones for some seconds, all by itself: then it can't be clicked, and is asked for nothing.)
    // (Nothing else of the page is there, and neither of the two begins anything with a snowball by itself: all that happens to one is this check's doing.)
    const L = 150, W = 960, T = 420, S = 4, BIT = L + 560, LINK = { x: L + 900, y: T - 10 };
    const LINE = `document.querySelector('main').remove(); window.__clicks = []; window.__pressed = 0; Companions.on('click', e => __clicks.push(e.id));
      window.some = async (is, tries = 100) => { for (let k = 0; k < tries; k++) { if (await is()) return true; await new Promise(r => setTimeout(r, 50)); } return false; };
      window.line = document.createElement('i'); line.style.cssText = 'position: fixed; height: 4px; background: #99a; left: ${L}px; width: ${W}px; top: ${T}px'; line.setAttribute('data-companions-surface', ''); document.body.append(line);
      const link = document.createElement('a'); link.href = '#there'; link.textContent = 'link'; link.setAttribute('data-companions-ignore', ''); link.style.cssText = 'position: fixed; width: 40px; height: 20px; left: ${LINK.x - 20}px; top: ${T - 20}px'; document.body.append(link);
      link.addEventListener('click', e => { e.preventDefault(); __pressed++; });
      for (const { id } of Companions.regions()) await Companions.setOnScreen(id, false);
      await some(() => !${CAST}.length);
      for (const [id, x] of [['bit', ${BIT - L}], ['clawd', ${BIT - L + 180}]]) if (!await some(() => Companions.setOnScreen(id, true, { place: { on: line, x } }))) throw new Error(id + ' has no place there');
      for (const id of ['bit', 'clawd']) Companions.ours.forNow(id, { does: { weather: false } });
      window.ledge = ${CAST}[0].anchor.ledge; window.weather = () => ${WEATHER};
      window.depth = x => weather()?.depthAt(ledge, x) ?? 0;
      window.drawn = (top = ${T}) => { const { data } = ${SHADOW}.querySelector('canvas').getContext('2d').getImageData(${L + 20}, top - 3, ${W - 40}, 1); let n = 0; for (let i = 3; i < data.length; i += 4) n += data[i] > 0; return n / ${W - 40}; };
      window.flat = units => { for (const one of [ledge, ${MODULES}['engine/world.js'].FLOOR]) for (let x = 2; x < innerWidth; x += ${S}) weather().take(one, x, Math.max(0, weather().depthAt(one, x) - units)); };
      window.grabs = () => [...${SHADOW}.querySelectorAll('.target:not([aria-label])')].map(el => { const { x, y, width, height } = el.getBoundingClientRect(); return { x, y, width, height }; });
      window.both = () => some(() => Companions.regions().filter(r => ['bit', 'clawd'].includes(r.id)).length === 2 && ${CAST}.every(me => me.anchor && me.idle), 200);
      window.kept = () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, Companions.getOptions()]);
      window.hears = () => [...__test.listeners.values()].map(l => l.type).sort().join();`;
    const lined = async (more = {}) => {
      const page = await openPage('/web/test/spots.html', { startOptions, ...more });
      await page.waitFor('return window.__started && Companions.regions().length === 1;');
      await page.eval(LINE);
      return page;
    };
    const page = await lined();
    const first = await page.eval(`window.__kept = kept(); window.__hears = hears(); const listed = JSON.stringify(Companions.shows('bit')), none = await Companions.ours.play('bit', { with: 'clawd', what: 'fight' });
      const empty = drawn(), t = performance.now(), lies = await Companions.snow(true), took = performance.now() - t, there = drawn(), again = await Companions.ours.snow({ helpings: 8 });
      return { none, empty, lies, took: Math.round(took), there, again, snows: weather()?.snows(), same: kept() === __kept, listed: JSON.stringify(Companions.shows('bit')) === listed && !listed.includes('weather') };`);
    check(first.lies === true && first.empty < 0.2 && first.there > 0.6 && first.snows && first.again === true, 'snow: it lies on the page\'s line in the first picture in which it is said to, and falls', JSON.stringify(first));
    check(first.none === false && first.same && first.listed, 'snow: nothing of it is saved, and neither the options nor what a companion can show tell of it', JSON.stringify(first));
    await page.shot('snow');

    // A ball of the visitor's own: rubbed together with no button down, taken, thrown at one of them. (Where one can press into a hill nobody has to rub: here it lies so thinly that none comes of what falls meanwhile.)
    const move = (x, y, buttons = 0) => mouse(page, 'mouseMoved', x, y, { button: buttons ? 'left' : 'none', buttons });
    const slides = async (from, to, ms, buttons = 0) => { const n = Math.max(1, Math.round(ms / 20)); for (let i = 1; i <= n; i++) { await move(from.x + (to.x - from.x) * i / n, from.y + (to.y - from.y) * i / n, buttons); await sleep(16); } };
    const ball = () => page.eval('const b = weather()?.ball(); return b && { state: b.state, x: b.x, y: b.y };');
    const RUB = { x: L + 160, y: T - 2 * S }, END = { x: RUB.x + 16 * S, y: RUB.y };
    await page.eval('flat(1.5);');
    await sleep(1300);
    await move(RUB.x, RUB.y - 60);
    await slides({ x: RUB.x, y: RUB.y - 60 }, RUB, 60);
    for (const [from, to] of [[RUB, END], [END, RUB], [RUB, END]]) await slides(from, to, 240);
    const lay = await page.waitFor("return weather()?.ball()?.state === 'lying';", 3000), rubbed = await ball();
    check(lay && Math.abs(rubbed.x - RUB.x) < 40 * S, 'snow: a pointer going to and fro through it, with no button down, has a ball beside it', JSON.stringify(rubbed));
    await move(END.x, END.y - 150); await sleep(400);
    const at = (await ball()) ?? RUB;
    await slides({ x: END.x, y: END.y - 150 }, at, 100); await sleep(150);
    const boxes = await page.eval('return grabs();');
    await mouse(page, 'mousePressed', at.x, at.y, { buttons: 1 });
    await slides(at, { x: at.x + 40, y: at.y - 80 }, 160, 1);
    const taken = await ball();
    check(boxes.length > 0 && taken?.state === 'inHand' && Math.hypot(taken.x - at.x - 40, taken.y - at.y + 80) < 12 * S, 'snow: a press takes it, and it is in the pointer\'s hand', JSON.stringify({ boxes, taken }));
    await page.shot('snow-hand');
    // (Whether it hits: in the frame in which the ball isn't on its way any more the one it met begins something else.)
    const x = await page.eval(`window.__seen = []; Companions.on('frame', () => { if (__seen.length < 200) __seen.push([weather()?.ball()?.state ?? null, ${CAST}.find(me => me.design.id === 'bit').gen]); }); return ${CAST}.find(me => me.design.id === 'bit').x;`);
    await slides({ x: at.x + 40, y: at.y - 80 }, { x: x - 270, y: T - 14 * S }, 200, 1);
    await slides({ x: x - 270, y: T - 14 * S }, { x: x - 110, y: T - 13 * S }, 160, 1);
    await mouse(page, 'mouseReleased', x - 110, T - 13 * S, { buttons: 0 });
    const HIT = "__seen.some(([state, gen], i) => i && ['flying', 'rolling'].includes(__seen[i - 1][0]) && gen > __seen[i - 1][1])";
    const hits = await page.waitFor(`return ${HIT};`, 3000);
    check(hits, 'snow: let go of in the middle of a swing it flies, and hits a companion', JSON.stringify(await page.eval('return __seen.filter(([state, gen], i) => !i || state !== __seen[i - 1][0] || gen !== __seen[i - 1][1]);')));
    await page.shot('snow-hit');
    check(await page.eval('return __clicks.length === 0;'), 'snow: none of that is a click on a companion');

    // A link of the page's under a hill of it gets its press; beside the link the hill can be pressed into.
    await page.eval(`flat(2); for (let x = ${LINK.x - 110}; x < ${LINK.x + 60}; x += ${S}) weather().put(ledge, x, Math.max(0, 8 - depth(x)));`);
    const HILL = { x: LINK.x - 28, y: LINK.y };
    // (A hill as fresh as this one settles for a while. Its box goes when it doesn't fit any more, and one that comes where the pointer is takes nothing until that has left. So the pointer comes again until there is one.)
    const OVER = 'const overlay = document.querySelector("companions-overlay"); return document.elementFromPoint(';
    let beside = false;
    for (let k = 0; k < 10 && !beside; k++) {
      await move(HILL.x, HILL.y - 120); await sleep(1200);
      await slides({ x: HILL.x, y: HILL.y - 120 }, HILL, 100); await sleep(100);
      beside = await page.eval(`${OVER}${HILL.x}, ${HILL.y}) === overlay;`);
    }
    // (What a press would meet over the link, asked right after each move of the pointer: before the next picture.)
    await page.eval(`window.__met = []; const link = document.querySelector('a[href="#there"]'), overlay = document.querySelector('companions-overlay');
      window.meets = ({ clientX: x, clientY: y }) => { const r = link.getBoundingClientRect(); if (x > r.left && x < r.right && y > r.top && y < r.bottom) __met.push(document.elementFromPoint(x, y) === overlay ? 'snow' : 'link'); };
      addEventListener('pointermove', meets);`);
    await slides(HILL, LINK, 100); await sleep(100);
    const over = await page.eval(`${OVER}${LINK.x}, ${LINK.y}) === overlay;`), high = await page.eval(`return depth(${LINK.x}) * ${S};`);
    await click(page, LINK);
    const { pressed, met } = await page.eval("removeEventListener('pointermove', meets); return { pressed: __pressed, met: [...new Set(__met)].join() };");
    check(beside && !over && high > 12 && pressed === 1 && met === 'link', 'snow: a link under it gets its click, from the first move over it on, and beside the link the snow can be taken', JSON.stringify({ beside, over, high, pressed, met }));
    await move(700, 100);

    // Two do something in it when the page says so, but nobody comes for it. A snowman with a snow of its own has to wait until this one is gone, and the other way round.
    const PLACE = `{ with: 'clawd', place: { on: line, x: ${BIT - L} } }`;
    const plays = await page.eval(`for (const id of ['bit', 'clawd']) Companions.forNow(id, null); await Companions.snow(false); await Companions.snow(true); await both();
      const fight = await Companions.ours.play('bit', { with: 'clawd', what: 'fight' }), stranger = await Companions.ours.play('bit', { with: 'frog', what: 'fight' });
      const what = await Companions.ours.play('bit', { with: 'clawd', what: 'dinner' }).then(String, e => e.message), snowman = await Companions.ours.build('bit', ${PLACE});
      await both(); return { fight, stranger, what, snowman, on: ${CAST}.map(me => me.design.id).sort().join() };`);
    check(plays.fight === true && plays.stranger === false && /dinner/.test(plays.what) && plays.on === 'bit,clawd' && files(page, 'frog') === 0, 'snow: two have a snowball fight when the page says so, and nobody comes onto the page for one', JSON.stringify(plays));
    check(plays.snowman === false && files(page, 'directed-scene') === 0, 'snow: while it lies there the page gets no snowman with a snow of its own');

    // The line moves, goes, and another one comes: the snow goes along and goes, and nothing breaks.
    const moved = await page.eval(`const wait = ms => new Promise(r => setTimeout(r, ms)), lay = drawn(); line.style.top = '${T + 80}px'; await wait(600);
      const low = drawn(${T + 80}), old = drawn(); line.remove(); await wait(1000); const none = drawn(${T + 80});
      line = line.cloneNode(true); line.style.top = '${T}px'; document.body.append(line); await wait(1500);
      return { lay, low, old, none, snows: weather()?.snows() };`);
    // (The two have thrown some of it at each other before, and of what lay there some falls off a line that jumps that far, in some snowfalls half of it.)
    check(moved.lay > 0.3 && moved.low > 0.3 * moved.lay && moved.old < 0.3 && moved.none < 0.3 && moved.snows, 'snow: it goes along with the page\'s line, and goes with it', JSON.stringify(moved));

    // All of it goes at once, out of the visitor's hand, too, and nothing listens on that didn't before.
    const gone = await page.eval(`const off = await Companions.snow(false); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { off, drawn: drawn(), weather: !!weather(), grabs: grabs().length, hears: hears() === __hears, same: kept() === __kept, on: await both() };`);
    check(gone.off === true && gone.drawn < 0.2 && !gone.weather && gone.grabs === 0 && gone.hears && gone.same && gone.on, 'snow: the page takes it away, and nothing of it is left', JSON.stringify(gone));
    const turns = await page.eval(`await both(); const at = ${PLACE};
      const asks = Companions.ours.build('bit', at), no = await Companions.snow(true), stood = await asks, stands = await Companions.snow(true);
      await Companions.ours.endSnowman(); return { no, stood, stands, yes: await Companions.snow(true) };`);
    check(turns.no === false && turns.stood === true && turns.stands === false && turns.yes === true, 'snow: none while two build a snowman with a snow of its own, and as soon as that is gone there is some again', JSON.stringify(turns));
    check(files(page) === 1, 'snow: its file loads once, with the first time the page asks', `${files(page)} times`);
    // Still, chosen while it lies there: it stays, and nothing falls any more. And it goes with the companions.
    const calmed = await page.eval(`const wait = ms => new Promise(r => setTimeout(r, ms)); Companions.setOptions({ motion: 'still' }); await wait(1500); const lies = drawn() > 0.6, asked = await Companions.snow(true);
      Companions.setOptions({ motion: 'moving' }); await wait(500); const back = weather()?.snows(); await Companions.destroy(); return { lies, asked, back, weather: !!weather(), after: await Companions.snow(true) };`);
    check(calmed.lies && calmed.asked === false && calmed.back && !calmed.weather && calmed.after === false, 'snow: in Still it goes on lying there, and with the companions it is gone', JSON.stringify(calmed));
    reportLogs(page, 'snow');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();

    // The page asks for its file early, and asks again while it loads: the latest wish counts. For a visitor who wants less motion there is none, and nothing loads.
    const early = await lined(), before = files(early);
    const wishes = await early.eval('const first = Companions.snow(true), second = Companions.ours.snow({ helpings: 1 }), off = Companions.snow(false); return [await first, await second, await off, !!weather(), await Companions.snow(true)];');
    check(before === 0 && files(early) === 1 && wishes.join() === 'false,false,true,false,true', 'snow: a page that never asks loads nothing of it, and of several wishes the latest counts', JSON.stringify({ before, wishes }));
    // What plays in it loads with the first one: when the snow goes meanwhile it doesn't begin any more, not even when there is other snow by then.
    const shown = await early.eval(`let begun = 0; const off = Companions.on('frame', () => { begun += !!weather()?.snowmen?.().men.length; }); const show = Companions.ours.play('bit', { with: 'clawd', what: 'snowman' });
      const gone = await Companions.snow(false), again = await Companions.snow(true), played = await show; off(); return [gone, again, played, begun];`);
    check(shown.join() === 'true,true,false,0', 'snow: what was to be shown in it doesn\'t begin once it has gone', shown.join());
    reportLogs(early, 'snow, asked for several times');
    await early.eval('localStorage.clear(); sessionStorage.clear();');
    await early.close();
    // One that waits for the file when the companions go is no for good, whoever is there by the time it comes.
    const later = await lined();
    const ends = await later.eval(`const first = Companions.snow(true); await Companions.destroy(); await Companions.start(${JSON.stringify(startOptions)}); const still = [await first, !!weather()];
      return [...still, await Companions.snow(false)];`);
    check(ends.join() === 'false,false,true', 'snow: asked for just before the companions go, there is none for those who come after them', ends.join());
    reportLogs(later, 'snow, asked for before the end');
    await later.eval('localStorage.clear(); sessionStorage.clear();');
    await later.close();
    // The same for a snowman that two are asked to build, while the file for that loads: those who come after them build none, though they are the same two.
    const two = { ...startOptions, companions: ['bit', 'clawd'] }, anew = await openPage('/web/test/spots.html', { startOptions: two });
    await anew.waitFor('return window.__started && Companions.regions().length === 2;');
    const asked = files(anew, 'directed'), built = await anew.eval(`const asks = Companions.ours.build('bit', { with: 'clawd', place: { on: '#box', x: 60 } });
      await Companions.destroy(); await Companions.start(${JSON.stringify(two)}); return asks;`);
    check(asked === 0 && files(anew, 'directed') === 1 && built === false, 'snow: nor is a snowman built by those who come after the two that were asked for it', JSON.stringify({ asked, built }));
    reportLogs(anew, 'a snowman asked for before the end');
    await anew.eval('localStorage.clear(); sessionStorage.clear();');
    await anew.close();
    const calm = await openPage('/web/test/spots.html', { reducedMotion: true, startOptions });
    await calm.waitFor('return window.__started && Companions.regions().length === 1;');
    check(await calm.eval('return Companions.snow(true);') === false && files(calm) === 0, 'snow: with less motion there is none, and its file isn\'t loaded');
    await calm.close();
    // Its file can't be had: the page is told, and the companions go on.
    const fileless = await openPage('/web/test/spots.html', { startOptions, blocked: ['*/web/dist/companions/snow-*.js'] });
    await fileless.waitFor('return window.__started && Companions.regions().length === 1;');
    const noFile = await fileless.eval('return [await Companions.snow(true), await Companions.snow(false), Companions.regions().length];');
    check(noFile.join() === 'false,true,1', 'snow: with its file missing there is none, and the companions go on', noFile.join());
    await fileless.eval('localStorage.clear(); sessionStorage.clear();');
    await fileless.close();

    // On a phone the page scrolls under a finger that begins in the snow, and nothing is there to grab.
    const phone = await openPage('/web/test/spots.html', { width: 390, height: 844, mobile: true, touch: true, startOptions });
    await phone.waitFor('return window.__started && Companions.regions().length === 1;');
    const spot = await phone.eval(`document.body.style.height = '3000px'; const el = document.createElement('i'); el.style.cssText = 'position: absolute; height: 4px; left: 10px; width: 370px; top: 500px'; el.setAttribute('data-companions-surface', ''); document.body.append(el);
      await new Promise(r => setTimeout(r, 800)); return { lies: await Companions.snow(true), grabs: ${SHADOW}.querySelectorAll('.target:not([aria-label])').length };`);
    const clear = await phone.eval('for (const x of [60, 200, 320]) if (!Companions.regions().some(r => x > r.x - 20 && x < r.x + r.width + 20 && r.y < 500 && r.y + r.height > 440)) return x;');
    await swipe(phone, { x: clear, y: 492 }, { x: clear, y: 200 });
    await sleep(300);
    const scrolled = await phone.eval('return scrollY;');
    check(spot.lies === true && spot.grabs === 0 && scrolled > 100, 'snow: a phone\'s page scrolls with a finger that begins in it', JSON.stringify({ ...spot, clear, scrolled }));
    reportLogs(phone, 'snow on a phone');
    await phone.eval('localStorage.clear(); sessionStorage.clear();');
    await phone.close();
  }

  // ---------- the colors a person chose: a file of their own, for a visitor who has some ----------
  {
    // The duck in red, its own yellow left as it is: what each frame shows of it is one of these, by the colors on the canvas.
    const CHOICE = { skin: 'red', paint: { Y: false } }, KEY = 'companions.companion.duck';
    const files = page => page.requests.filter(u => /\/web\/dist\/companions\/colors-[A-Z0-9]+\.js$/.test(u)).length;
    const watch = page => page.eval(`window.__shows = [];
      Companions.on('hitRegions', list => {
        const at = list.find(r => r.id === 'duck'), canvas = ${SHADOW}?.querySelector('canvas');
        if (!at || !canvas) return;
        const { data } = canvas.getContext('2d').getImageData(at.x, at.y, at.width, at.height), seen = new Set();
        for (let i = 0; i < data.length; i += 4) seen.add(data[i] << 16 | data[i + 1] << 8 | data[i + 2]);
        const its = seen.has(0xD8343F) ? 'all red' : !seen.has(0xFFD43B) ? null : seen.has(0xF5A29E) ? 'as chosen' : 'its own';
        if (its && its !== __shows.at(-1)) __shows.push(its);
      });`);
    const shows = page => page.eval('return __shows.join();');
    const page = await openPage('/web/test/spots.html', { startOptions: { companions: ['duck'] } });
    await page.waitFor('return window.__started && Companions.regions().length === 1;');
    await watch(page);
    // (What it showed before that click doesn't count: it can have moved in the meantime.)
    await page.eval("__shows.length = 0; Companions.setCompanion('duck', { skin: 'red' });");
    await page.waitFor("return __shows.at(-1) === 'all red';", 5000);
    check(files(page) === 0 && await shows(page) === 'all red', "chosen colors: a visitor without some never loads their file, in a skin's color either", `${await shows(page)}, loaded ${files(page)} times`);
    // Chosen while it's on screen (by the page), and saved from before.
    await page.eval(`__shows.length = 0; Companions.setCompanion('duck', ${JSON.stringify(CHOICE)});`);
    await page.waitFor("return __shows.at(-1) === 'as chosen';", 5000);
    check(/^(all red,)?as chosen$/.test(await shows(page)) && files(page) === 1, 'chosen colors: a choice made on the page loads them, and shows', `${await shows(page)}, loaded ${files(page)} times`);
    reportLogs(page, 'chosen colors');
    await page.close();
    const saved = `localStorage.setItem('${KEY}', ${JSON.stringify(JSON.stringify(CHOICE))});`;
    const next = await openPage('/web/test/spots.html');
    await next.waitFor('return !!window.Companions;');
    await watch(next);
    await next.eval(`${saved} await Companions.start({ companions: ['duck'] });`);
    await next.waitFor('return __shows.length > 0;', 5000);
    await sleep(1000);
    check(await shows(next) === 'as chosen' && files(next) === 1, 'chosen colors: saved ones are there from the first frame', `${await shows(next)}, loaded ${files(next)} times`);
    reportLogs(next, 'chosen colors: saved');
    await next.eval('localStorage.clear(); sessionStorage.clear();');
    await next.close();

    // Their file isn't there: the design's own colors for that skin, the choice stays saved, and the menu brings them.
    const without = await openPage('/web/test/spots.html', { blocked: ['*/web/dist/companions/colors-*.js'] });
    await without.waitFor('return !!window.Companions;');
    await watch(without);
    await without.eval(`${saved} await Companions.start({ companions: ['duck'] });`);
    await without.waitFor('return __shows.length > 0;', 5000);
    await sleep(500);
    const kept = await without.eval(`return JSON.parse(localStorage.getItem('${KEY}')).paint.Y;`), first = await shows(without);
    check(first === 'all red' && kept === false && files(without) === 1, "chosen colors: with their file missing it's as its design has that skin, and the choice stays saved", JSON.stringify({ first, kept, files: files(without) }));
    await click(without, await rectOf(without, `${SHADOW}.querySelector('.opener')`));
    await without.waitFor("return __shows.at(-1) === 'as chosen';", 5000);
    check(await shows(without) === 'all red,as chosen', 'chosen colors: and the menu brings them', await shows(without));
    const errors = pageErrors(without).filter(l => !/^network: /.test(l.text));
    check(!errors.length, 'chosen colors: and no error on the page', errors.map(e => e.text).join(' | ').slice(0, 300));
    await without.eval('localStorage.clear(); sessionStorage.clear();');
    await without.close();

    // destroy() while they load, and another start.
    const gone = await openPage('/web/test/spots.html', { width: 390, height: 844, mobile: true, touch: true });
    await gone.waitFor('return !!window.Companions;');
    await watch(gone);
    await gone.send('Fetch.enable', { patterns: [{ urlPattern: '*/companions/colors-*.js' }] });
    await gone.eval(`${saved} Companions.start({ companions: ['duck'] }).catch(() => {});`);
    for (let i = 0; i < 50 && !files(gone); i++) await sleep(100);
    await sleep(300);
    const waiting = await shows(gone);
    await gone.eval(`const field = document.createElement('input'); document.body.append(field);
      field.focus(); field.blur(); field.remove();`);
    check(!pageErrors(gone).length, 'phone: focusing a field during startup needs no running companions');
    await gone.eval("window.__again = Companions.destroy().then(() => { window.__gone = true; });");
    check(await gone.waitFor(`return __gone && !document.querySelector('companions-overlay') && !__test.watched.size && !globalThis[Symbol.for('companions.runtime')];`, 2000),
      'chosen colors: destroy releases the runtime, overlay and observers before the response');
    await gone.send('Fetch.disable');
    await gone.eval("await __again; await Companions.start({ companions: ['duck'] });");
    await gone.waitFor('return __shows.length > 0;', 5000);
    await sleep(500);
    check(files(gone) > 0 && !waiting && await shows(gone) === 'as chosen', "chosen colors: nobody is seen while they load, and destroy() then and a start after it go well", `${waiting || 'nobody'}, then ${await shows(gone)}`);
    reportLogs(gone, 'chosen colors: destroy() while they load');
    await gone.eval('localStorage.clear(); sessionStorage.clear();');
    await gone.close();

    // Clothes are in the same file. Each frame shows some of the suit or none of it: chosen by the page before the start, and for one on screen.
    const suited = page => page.eval(`window.__suit = [];
      Companions.on('hitRegions', list => {
        const at = list.find(r => r.id === 'clawd'), canvas = ${SHADOW}?.querySelector('canvas');
        if (!at || !canvas) return;
        const { data } = canvas.getContext('2d').getImageData(at.x, at.y, at.width, at.height);
        let there = false, suit = false;
        for (let i = 0; i < data.length; i += 4) { there ||= data[i + 3] === 255; suit ||= (data[i] << 16 | data[i + 1] << 8 | data[i + 2]) === 0x2E3038; }
        if (there && suit !== __suit.at(-1)) __suit.push(suit);
      });`);
    const dressed = await openPage('/web/test/spots.html');
    await dressed.waitFor('return !!window.Companions;');
    await suited(dressed);
    await dressed.eval("await Companions.start({ companions: ['clawd'], looks: { clawd: { outfit: { body: 'suit' } } } });");
    await dressed.waitFor('return __suit.length > 0;', 5000);
    await sleep(1000);
    const from = await dressed.eval('return __suit.join();');
    check(from === 'true' && files(dressed) === 1, 'clothes: those a page chose are on from the first frame', `${from}, loaded ${files(dressed)} times`);
    reportLogs(dressed, 'clothes');
    await dressed.close();
    const plain = await openPage('/web/test/spots.html', { startOptions: { companions: ['clawd'] } });
    await plain.waitFor('return window.__started && Companions.regions().length === 1;');
    await suited(plain);
    await plain.waitFor('return __suit.length > 0;', 5000);
    const before = files(plain);
    await plain.eval("Companions.setCompanion('clawd', { outfit: { body: 'suit' } });");
    await plain.waitFor('return __suit.at(-1) === true;', 5000);
    check(before === 0 && files(plain) === 1 && await plain.eval('return __suit.join();') === 'false,true', 'clothes: one on screen has them on once their file is here', `${await plain.eval('return __suit.join();')}, loaded ${before} and ${files(plain)} times`);
    reportLogs(plain, 'clothes: chosen later');
    await plain.eval('localStorage.clear(); sessionStorage.clear();');
    await plain.close();
  }

  // Changing tasks while either half of the settings is on its way cancels just that opening.
  for (const [part, action] of [['menu', 'Escape'], ['lang-de-menu', 'type'], ['menu', 'dialog'], ['menu', 'pointer'], ['menu', 'another page']]) {
    const page = await openPage('/web/test/bundle.html?manual', { startOptions: { language: 'de' } });
    await page.waitFor('return window.__started;');
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/companions/' + part + '-*.js' }] });
    await page.eval("document.querySelector('#customize').click();");
    const file = () => page.requests.find(u => u.includes('/' + part + '-'));
    for (let i = 0; i < 50 && !file(); i++) await sleep(100);
    if (action === 'Escape') await key(page, 'Escape');
    if (action === 'type') await page.eval("document.querySelector('#field').focus();");
    if (action === 'pointer') await click(page, { x: 8, y: 120 });
    if (action === 'dialog') await page.eval("const d = document.createElement('dialog'); document.body.append(d); d.showModal();");
    if (action === 'another page') {                                 // (a router that swaps the body)
      await page.eval('document.body.replaceWith(document.body.cloneNode(true));');
      await page.waitFor(`return ${SHADOW};`);
    }
    await page.eval('window.__focus = document.activeElement;');
    await page.send('Fetch.disable');
    const arrived = file() && await page.waitFor(`return performance.getEntriesByName(${JSON.stringify(file())}).length;`);
    await sleep(300);
    check(arrived && await page.eval(`return document.activeElement === __focus && !${SHADOW}.querySelector('dialog')?.open;`),
      `settings: ${action} cancels opening while ${part} loads`);
    await page.eval("document.querySelector('dialog')?.close(); Companions.openSettings();");
    check(await page.waitFor(`return ${SHADOW}.querySelector('dialog')?.open;`), 'settings: a fresh request opens it');
    reportLogs(page, 'slow settings');
    await page.close();
  }
  // What is left of the press that asked for them cancels nothing: its click, and the focus that a page's menu gives back to a button.
  for (const asks of ['mousedown', 'keydown', 'focus back']) {
    const page = await openPage('/web/test/bundle.html?manual', { startOptions: { companions: ['clawd'] } });
    await page.waitFor('return window.__started;');
    await page.eval(`Companions.setOptions({ motion: 'hidden' });
      const b = Object.assign(document.createElement('button'), { id: 'its-menu', textContent: 'Settings' });
      Object.assign(b.style, { position: 'fixed', left: '20px', top: '200px', width: '100px', height: '40px' }); document.body.append(b);
      window.__heard = []; b.addEventListener('click', () => __heard.push('click'));
      b.addEventListener('${asks}', e => { if (!e.repeat) { __heard.push('asked'); Companions.openSettings(b); } }); b.focus();`);
    await page.send('Fetch.enable', { patterns: [{ urlPattern: '*/companions/menu-*.js' }] });
    if (asks === 'mousedown') await click(page, { x: 70, y: 220 });
    if (asks === 'keydown') await key(page, ' ', 'Space', 32);
    if (asks === 'focus back') await page.eval("__heard.push('asked', 'click'); Companions.openSettings(); document.getElementById('customize').focus();");
    const file = () => page.requests.some(u => /\/companions\/menu-/.test(u));
    for (let i = 0; i < 50 && !file(); i++) await sleep(100);
    const waited = file() && await page.eval(`return __heard.join() === 'asked,click' && !${SHADOW}.querySelector('dialog');`);
    await page.send('Fetch.disable');
    check(waited && await page.waitFor(`return ${SHADOW}.querySelector('dialog')?.open;`, 5000), `settings: asked for with ${asks}, they open when the menu is here`);
    reportLogs(page, 'settings asked for');
    await page.close();
  }

  // ---------- the language: the page's, its own file, the visitor's choice ----------
  {
    const page = await openPage('/web/test/spots.html', { startOptions: { companions: ['clawd'], language: 'de' },
      parsed: "document.documentElement.dir = 'rtl'; document.documentElement.lang = 'ar';" });
    await page.waitFor('return window.__started;');
    const options = await page.eval('return Companions.getOptions();');
    const langParts = () => page.requests.filter(u => /\/companions\/lang-[\w-]+-[\w]+\.js$/.test(u)).map(u => u.match(/lang-([\w-]+?)-[\w]+\.js$/)[1]);
    check(options.language === 'auto' && options.systemLanguage === 'de' && options.systemLanguageFrom === 'page' && options.languageInUse === 'de' && langParts().join() === 'de',
      "language: the page's own (data-language) comes first, and only its file loads", JSON.stringify({ ...options, parts: langParts() }));
    const opener = `${SHADOW}.querySelector('.opener')`, target = `${SHADOW}.querySelector('.target')`;
    check(await page.eval(`const b = ${opener}; return b.lang === 'de' && b.title === 'Einstellungen …' && b.getAttribute('aria-label') === b.title;`),
      'language: the opener speaks German on an Arabic page before the menu loads');
    await page.eval(`Companions.setOptions({ motion: 'still' }); window.__activated = [];
      Companions.on('click', e => __activated.push(e.id));`);
    check(await page.waitFor(`const b = ${target}; return b?.matches('button:lang(de)') && b.tabIndex === 0 && b.getAttribute('aria-label') === 'Clawd';`),
      'keyboard: the companion is a named button');
    await page.eval(`${target}.focus();`);
    await key(page, ' ', 'Space', 32);
    check(await page.eval("return __activated.join() === 'clawd';"), 'keyboard: Space activates the companion once');
    await key(page, 'Tab', 'Tab', 9);
    check(await page.eval(`return ${SHADOW}.activeElement === ${opener};`), 'keyboard: Tab reaches the opener');
    await key(page, ' ', 'Space', 32);
    const german = await page.waitFor(`return !!${SHADOW}.querySelector('.sheet-body')?.textContent.includes('Größe');`, 5000);
    check(german && langParts().join() === 'de,de-menu', "language: the menu's texts load with the menu, and it shows them", langParts().join());
    check(await page.eval(`return ${SHADOW}.querySelector('dialog')?.lang === 'de';`), 'language: the dialog uses the menu language');
    await key(page, 'Escape');
    check(await page.waitFor(`return ${SHADOW}.activeElement === ${opener};`), 'keyboard: Escape returns to the opener');
    // The visitor's choice: one with texts is in use (with its menu texts, the menu having been
    // wanted); one without texts yet, if there is any, is English with one warning.
    await page.eval("Companions.setOptions({ language: 'ja' });");
    const hasJa = fs.readdirSync(path.join(ROOT, 'web/dist/companions')).some(f => /^lang-ja-[A-Z0-9]+\.js$/.test(f));   // in this build
    const chose = await page.waitFor(`return Companions.getOptions().language === 'ja' && Companions.getOptions().languageInUse === '${hasJa ? 'ja' : 'en'}';`, 3000);
    check(await page.eval(`const b = ${opener}, d = ${SHADOW}.querySelector('dialog');
      return d.lang === b.lang && b.lang === '${hasJa ? 'ja' : 'en'}' && b.getAttribute('aria-label') === '${hasJa ? '設定…' : 'Settings…'}';`),
      'language: the opener and dialog follow a new choice');
    check(chose && await page.eval("return localStorage.getItem('companions.language') === 'ja';")
      && (hasJa ? langParts().includes('ja-menu') : page.logs.filter(l => l.level === 'warning' && /日本語/.test(l.text)).length === 1),
      hasJa ? "language: the visitor's choice is saved and in use, menu texts and all" : "language: the visitor's choice is saved; one without texts yet is English, with one warning",
      langParts().join());
    // The focus on a companion is for the keyboard. After a press of the mouse it goes: Space is the page's again.
    await page.eval('Companions.closeSettings();');
    const [who] = await settled(page), press = await onBody(page, who);
    await click(page, press);
    await page.waitFor("return __activated.length === 2;", 2000);
    check(await page.eval(`return !${SHADOW}.activeElement?.matches('.target');`), 'keyboard: a press on a companion leaves no focus on it');
    await page.eval(`const b = Object.assign(document.createElement('button'), { id: 'its-own', textContent: 'Buy' });
      Object.assign(b.style, { position: 'fixed', left: '20px', top: '20px', width: '60px', height: '40px' }); document.body.append(b);`);
    await click(page, { x: 50, y: 40 });                  // (from here on the browser shows no focus until a key is pressed)
    check(await page.eval(`const own = document.activeElement.id === 'its-own', it = ${target}; it?.focus(); return own && !!it && !${SHADOW}.activeElement;`),
      "keyboard: a companion gives up a focus that isn't shown");
    reportLogs(page, 'language');
    await page.eval('localStorage.clear(); sessionStorage.clear();');
    await page.close();
  }

  // ---------- reduced motion ----------
  {
    const page = await openPage('/web/test/bundle.html', { reducedMotion: true });
    await page.waitFor('return Companions.regions().length === 2;');
    await sleep(1500);                                    // (one that starts over a control of the page's is put somewhere else once that is known)
    const first = JSON.stringify(await regions(page));
    await sleep(2500);
    const options = await page.eval('return Companions.getOptions();');
    check(options.motion === 'still' && !options.alive, 'reduced motion: starts still', `motion ${options.motion}, alive ${options.alive}`);
    const later = JSON.stringify(await regions(page));
    check(later === first, 'reduced motion: no hop, no moves of their own', later === first ? '' : `${first} > ${later}`);
    reportLogs(page, 'reduced motion');
    await page.close();
  }

  // ---------- blocked storage (a private window, blocked site data) ----------
  {
    const page = await openPage('/web/test/bundle.html', { blockStorage: true });
    const up = await page.waitFor('return Companions.regions().length === 2;');
    const kept = up && await page.eval("Companions.setOnScreen('chrome', false); return Companions.getOptions().companions.join() === 'clawd';");
    check(up && kept, 'blocked storage: companions still start and changes work in memory');
    const choices = await page.eval(`Companions.setOptions({ size: 6, motion: 'still' });
      const read = () => { const o = Companions.getOptions(); return [o.size, o.motion, ...o.companions].join(); };
      const result = [];
      for (const storage of ['companions', 'another', 'companions']) {
        await Companions.destroy(); await Companions.start({ storage }); result.push(read());
      }
      await Companions.reset(); return [...result, read()];`);
    check(choices.join('|') === '6,still,clawd|4,moving,clawd,chrome|6,still,clawd|4,moving,clawd,chrome',
      'blocked storage: choices survive restart under their own prefix until reset', choices.join('|'));
    reportLogs(page, 'blocked storage');
    await page.close();
  }

  // ---------- the empty corners around a companion are the page's ----------
  for (const touching of [false, true]) {
    const label = touching ? 'corner, touch' : 'corner';
    // (With less motion, so in Still from the start, which is no option of start(): at other times Nessie hops as she comes and goes under now and then.)
    const page = await openPage('/web/test/bundle.html?manual', { reducedMotion: true, ...(touching && { width: 900, height: 700, mobile: true, touch: true }), startOptions: { companions: ['nessie'], size: 8, phone: false } });
    await page.waitFor('return window.Companions && Companions.regions().length === 1;');
    await page.eval(`window.__clicks = { page: 0, companion: 0 }; Companions.on('click', () => { window.__clicks.companion++; });
      let pressed = false;                                 // (each press once: one on a form's label is a click on its field too)
      addEventListener('pointerdown', () => { pressed = true; }, true);
      addEventListener('click', e => { if (pressed && e.target.localName !== 'companions-overlay') { window.__clicks.page++; pressed = false; } }, true);
      window.__seen = [];                                  // (for a red one: everything it looked like, and when)
      Companions.on('hitRegions', ([r]) => { const me = ${CAST}[0], is = [r ? [r.x, r.y, r.width, r.height] : 'nowhere', me && [me.alpha, me.view, me.shape.bw, me.jump, me.sink, me.idle, me.anchor && (me.anchor.base ?? me.anchor.ledge).id]].join(' ');
        if (window.__seen.at(-1)?.is !== is) window.__seen.push({ at: Math.round(performance.now()), is }); });`);
    const seen = async () => `; seen: ${(await page.eval('return [...window.__seen.slice(-14), { at: Math.round(performance.now()), is: "now" }];')).map(({ at, is }) => `${at}: ${is}`).join(' | ')}`;
    const [me] = await settled(page), { on, beside } = await pointsOf(page, me), { motion } = await page.eval('return Companions.getOptions();');
    check(on && beside && motion === 'still', `${label}: its region has room beside it`, JSON.stringify({ me, on, beside, motion }));
    if (on && beside) {
      await (touching ? tap : click)(page, beside);
      await sleep(200);
      let got = await page.eval('return window.__clicks;');
      check(got.page === 1 && got.companion === 0, `${label}: a click there is the page's`, JSON.stringify(got) + (got.companion ? await seen() : ''));
      await (touching ? tap : click)(page, on);
      await sleep(200);
      got = await page.eval('return window.__clicks;');
      check(got.page === 1 && got.companion === 1, `${label}: one on it is the companion's`, JSON.stringify(got) + (got.page === 1 && got.companion === 1 ? '' : await seen()));
      const there = await page.waitFor('return Companions.regions().length === 1;', 6000), [now] = await settled(page);
      check(there && now, `${label}: it is still there after that`, there && now ? '' : (await seen()).slice(2));
      if (touching && now) {
        const at = (await pointsOf(page, now)).beside, before = await page.eval('return scrollY;');
        await swipe(page, at, { x: at.x, y: at.y - 200 });
        await sleep(300);
        const after = await page.eval('return scrollY;');
        check(after - before > 100, `${label}: a swipe from there scrolls the page`, `${before} to ${after}`);
      }
    }
    reportLogs(page, label);
    await page.close();
  }

  // ---------- a phone ----------
  {
    const page = await openPage('/web/test/spots.html', { width: 390, height: 844, mobile: true, touch: true });
    await page.waitFor('return !!window.Companions;');
    await page.eval(`const root = document.createElement('div');
      Object.assign(root.style, { position: 'fixed', top: '100px', left: '50px', width: '280px' });
      document.body.append(root);
      const inner = document.createElement('div'); root.attachShadow({ mode: 'open' }).append(inner);
      const tree = inner.attachShadow({ mode: 'open' });
      window.__field = Object.assign(document.createElement('input'), { type: 'search' });
      Object.assign(__field.style, { width: '260px', height: '44px', borderRadius: '24px' });
      window.__text = document.createElement('textarea');
      window.__link = Object.assign(document.createElement('a'), { href: '#later', textContent: 'Settings' });
      __link.setAttribute('data-companions-settings', '');
      tree.append(__field, __text, __link); __field.focus();
      await Companions.start({ companions: ['bit'], scroll: 'fall', spots: { bit: { on: '#box' } } });`);
    check(await page.eval('return !Companions.getOptions().alive;'), 'phone: a nested search field already focused stops activity');
    check(await page.eval(`return ${CORNERS};`), 'phone: initial typing suspends discovery before the first frame');
    const seat = await page.eval(`const { createPageWorld } = await import('/web/page-world.js');
      const world = createPageWorld({ exclude: [document.querySelector('companions-overlay')] });
      const inside = () => world.snapshot().surfaces.some(s => s.id === world.idOf(__field) + ':top:inR');
      const focused = inside(); __field.blur(); await new Promise(r => setTimeout(r, 100));
      const empty = inside(); world.destroy(); return !focused && empty;`);
    check(seat, 'phone: only an unfocused empty search field offers a seat inside nested shadows');
    check(await page.waitFor('return Companions.regions().length === 1;'), 'phone: leaving the initial field starts the clock');
    await page.eval('__link.focus(); __text.focus();');
    check(await page.eval('return !Companions.getOptions().alive;'), 'phone: typing in a nested textarea stops activity');
    const layered = await page.eval(`const root = ${SHADOW}, button = root.querySelector('.opener'), stage = root.querySelector('.stage');
      const tab = hidden => {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: hidden ? 'hidden' : 'visible' });
        document.dispatchEvent(new Event('visibilitychange'));
      };
      const before = __test.frames;
      Companions.setOptions({ motion: 'hidden' });
      Companions.pause(); tab(true); Companions.resume();
      const background = button.hidden && !__test.watched.size;
      tab(false);
      const hidden = !button.hidden && stage.hidden;
      Companions.setOptions({ motion: 'moving' });
      await new Promise(r => setTimeout(r, 200));
      const typing = stage.hidden && ${CORNERS} && !Companions.getOptions().alive;
      Companions.pause(); __link.focus();
      await new Promise(r => setTimeout(r, 200));
      const paused = Companions.getOptions().alive && button.hidden && !__test.watched.size;
      delete document.visibilityState;
      return { background, hidden, typing, paused, quiet: before === __test.frames };`);
    check(Object.values(layered).every(Boolean), 'phone: typing, Hidden, page pause and tab visibility release independently', JSON.stringify(layered));
    await page.eval('Companions.resume();');
    check(await page.waitFor(`return !!${SHADOW}.querySelector('.target');`), 'phone: the last release restores clicks');
    const entered = await page.eval(`Companions.pause(); __field.focus(); Companions.resume();
      return !Companions.getOptions().alive && ${CORNERS} && ${SHADOW}.querySelector('.stage').hidden;`);
    check(entered, 'phone: resume notices a field entered inside a shadow tree during the page pause');
    await page.eval('__text.focus();');
    check(await page.eval(`return !Companions.getOptions().alive && ${CORNERS};`), 'phone: switching fields keeps discovery suspended');
    await page.eval('__link.focus();');
    check(await page.waitFor(`return Companions.getOptions().alive && !!${SHADOW}.querySelector('.target');`),
      'phone: leaving two fields within one shadow root wakes the page without a document focus event');
    check(await page.eval(`return !__link.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, cancelable: true }));`)
      && await page.waitFor(`return ${SHADOW}.querySelector('dialog')?.open;`), 'phone: a nested settings link opens the sheet without navigating');
    reportLogs(page, 'shadow focus');
    await page.close();
  }
  {
    const page = await openPage('/web/test/spots.html', { width: 390, height: 844, mobile: true, touch: true,
      startOptions: { companions: ['bit'], scroll: 'fall', spots: { bit: { on: '#box' } } } });
    await page.waitFor('return window.__started && Companions.regions().length === 1;');
    const safe = await page.eval(`const input = document.createElement('input');
      Object.assign(input.style, { position: 'fixed', top: '250px', left: '60px', width: '270px', height: '48px' });
      document.body.append(input);
      const [me] = globalThis[Symbol.for('companions.modules')]['engine/companion.js'].cast;
      const y = me.y, onBox = Math.abs(y - document.querySelector('#box').getBoundingClientRect().top) < 1;
      input.focus(); scrollBy(0, 900);
      await new Promise(r => setTimeout(r, 600));
      const kept = onBox && me.y === y && ${SHADOW}.querySelector('canvas').hidden && !${SHADOW}.querySelector('.target')
        && document.elementFromPoint(180, 270) === input;
      input.blur(); return kept;`);
    check(safe && await page.waitFor(`return Companions.getOptions().alive && !${SHADOW}.querySelector('canvas').hidden;`),
      'phone: scrolling the spot away while typing holds the position out of sight and leaves the field free until blur');
    reportLogs(page, 'phone typing');
    await page.close();
  }
  {
    const page = await openPage('/web/test/bundle.html', { width: 390, height: 844, dpr: 3, mobile: true, touch: true });
    await page.waitFor('return Companions.regions().length === 1;');
    const options = await page.eval('return Companions.getOptions();');
    check(options.companions.join() === 'clawd' && options.size === 3, 'phone: one companion, at size 3', `${options.companions.join()} at ${options.size}`);
    await page.eval("Companions.setOptions({ motion: 'still' });");
    await settled(page);
    await page.eval("window.__companionClicks = []; Companions.on('click', event => window.__companionClicks.push(event));");
    await page.shot('phone-closed');
    // A swipe on the page scrolls it; a swipe that starts on a companion holds it instead.
    await swipe(page, { x: 200, y: 600 }, { x: 200, y: 300 });
    await sleep(500);
    const scrolled = await page.eval('return scrollY;');
    await page.waitFor('return Companions.regions().length === 1;', 5000);   // back in view once the page is quiet (Still)
    const [me] = await settled(page);
    const from = await onBody(page, me);
    const to = { x: from.x + (from.x < 195 ? 120 : -120), y: from.y + (from.y < 422 ? 260 : -260) };   // (away from the end it is near: past that, its own spot is the nearest)
    await swipe(page, from, to);                             // let go elsewhere: the nearest spot
    await sleep(300);
    const held = await page.eval('return scrollY;');
    await page.waitFor('return Companions.regions().length === 1;', 5000);
    const [moved] = await settled(page);
    check(scrolled > 50 && held === scrolled, 'phone: touching a companion holds it instead of scrolling the page', `scroll ${scrolled} then ${held}`);
    check(moved && JSON.stringify(moved) !== JSON.stringify(me), 'phone: a touch drag moves the companion', `${JSON.stringify(me)} to ${JSON.stringify(moved)}, let go at ${Math.round(to.x)},${Math.round(to.y)}`);
    check(await page.eval('return window.__companionClicks.length === 0;'), 'click: a touch drag does not fire click');
    await tap(page, await onBody(page, moved));
    check(await page.eval("return JSON.stringify(window.__companionClicks) === JSON.stringify([{ id: 'clawd' }]);"), 'click: tapping a companion fires once with its id');
    await page.eval("Companions.setOptions({ motion: 'moving' });");
    await page.eval("document.getElementById('field').focus();");
    await sleep(100);
    const typing = await page.eval('return Companions.getOptions().alive;');
    await page.eval("document.getElementById('field').blur();");
    await sleep(100);
    check(typing === false && await page.eval('return Companions.getOptions().alive;'), 'phone: they keep still while the visitor types in a field');
    await page.eval('scrollTo(0, 0);');
    const opener = await rectOf(page, `${SHADOW}.querySelector('.opener')`);
    await tap(page, opener);
    check(await page.waitFor(`return ${SHADOW}.querySelector('dialog')?.open;`, 3000), 'phone: tapping the settings button opens the sheet');
    const sheet = await rectOf(page, `${SHADOW}.querySelector('dialog')`);
    check(Math.abs(sheet.l) < 1 && Math.abs(sheet.r - 390) < 1 && Math.abs(sheet.b - 844) < 2, 'phone: the sheet is full width along the bottom', JSON.stringify(sheet));
    await sleep(200);
    await page.shot('phone-open');
    await tap(page, await rectOf(page, `${SHADOW}.querySelector('.sheet-close')`));
    check(await page.waitFor(`return !${SHADOW}.querySelector('dialog').open;`, 2000), 'phone: the close button closes it');
    check(!(await page.eval('return window.__test.violations;')).length, 'phone: no CSP violations');
    reportLogs(page, 'phone');
    await page.close();
  }

  // ---------- the bundle on pages like real sites (web/test/world/): a blog, docs, a portfolio ----------
  for (const name of ['blog', 'docs', 'portfolio']) for (const phone of [false, true]) {
    const label = `${name} (${phone ? 'phone' : 'desktop'})`, count = phone ? 1 : 5;
    const page = await openPage(`/web/test/world/${name}.html?embed=clawd,chrome,terminal,clippy,duck`,
      phone ? { width: 390, height: 844, dpr: 3, mobile: true, touch: true, safeBottom: 34 } : {});
    check(await page.waitFor(`return window.Companions && Companions.regions().length === ${count};`), `${label}: the script tag puts them on the page`);
    await sleep(2500);                                    // the hop on arrival
    // Each starts on a spot of the page where it fits, most of them on the page (it has a few spots in
    // view; a seat holds one); one with no free spot there starts on the floor, or waits out of sight
    // where it may not stay on the floor.
    const spots = await page.eval(SPOTS), present = await page.eval('return Companions.getOptions().companions.length;');
    check(present === count && spots.filter(s => s.onPage).length >= Math.ceil(count / 2), `${label}: they start on the page's own spots, not on the floor`,
      spots.map(s => `${s.id} ${s.onPage ? 'on ' + s.under : 'at ' + s.feet + ' (floor ' + s.floor + ')'}`).join(', ')
      + (spots.length < count ? `; ${count - spots.length} out of sight` : ''));
    await page.shot(`site-${name}-${phone ? 'phone' : 'desktop'}`);
    // A click (a tap) right beside a companion reaches the page; one on the companion doesn't.
    await page.eval(`window.__clicks = []; addEventListener('click', e => { const own = e.target.localName === 'companions-overlay';
      window.__clicks.push(e.target.localName + (own ? ': ' + (e.composedPath()[0].className || e.composedPath()[0].localName) : '')); e.preventDefault(); }, true);`);
    // They go about meanwhile, so there are several tries, a moment apart: when nobody is there to click at, and when the one it was
    // meant for has moved since. One that stayed where it was has had its answer.
    const clickAt = async (which, isRight) => {
      let got = null;
      for (let i = 0; i < 12; i++) {
        const at = await page.eval(`const gap = ${phone ? 16 : 6}; ${BESIDE}`);   // a finger's tap snaps to a companion within a few pixels
        if (at) {
          await (phone ? tap(page, at[which]) : click(page, at[which]));
          await sleep(250);
          got = await page.eval('return window.__clicks.splice(0);');
          const stayed = await page.eval(`return Companions.regions().some(r => Math.abs(r.x + r.width / 2 - ${at.on.x}) < 1 && Math.abs(r.y + r.height / 2 - ${at.on.y}) < 1);`);
          if (isRight(got) || stayed) break;
        }
        await sleep(300);
      }
      return got;
    };
    const reaches = got => got.length === 1 && !got[0].startsWith('companions-overlay'), isKept = got => got.every(t => /^companions-overlay: targets?$/.test(t));      // (a mouse's click goes to what caught its press: all the targets)
    const about = async () => ` (settings ${await page.eval(`return ${SHADOW}.querySelector('dialog')?.open ? 'open' : 'closed';`)}; ${JSON.stringify(await regions(page))})`;
    const beside = await clickAt('beside', reaches);
    check(beside && reaches(beside), `${label}: a click next to a companion reaches the page`, (beside ? beside.join() || 'no click' : 'no spot beside one found') + (beside && reaches(beside) ? '' : await about()));
    const on = await clickAt('on', isKept);
    check(on && isKept(on), `${label}: a click on a companion does not reach the page under it`, (on ? on.join() : 'none found') + (on && isKept(on) ? '' : await about()));
    // The visitor reads on: they stay on the page (riding their spots, or falling to what is below).
    await page.eval('scrollBy(0, Math.round(innerHeight / 2));');
    await sleep(2000);
    // (One that finds something of the page's under it may be out of sight for a moment, until there is a place.)
    check(await page.waitFor(`return Companions.regions().length === ${count};`, 6000), `${label}: after scrolling they are still on screen`);
    check(!(await page.eval('return window.__test.violations;')).length, `${label}: no CSP violations`, (await page.eval('return window.__test.violations;')).join(', '));
    reportLogs(page, label);
    await page.close();
  }

  // (With one seat, free of text and only wide enough for one of the two: whoever isn't on it is out of sight. So this isn't a page
  // on which nobody would ever be.)
  for (const reducedMotion of [false, true]) {
    const page = await openPage('/web/test/bundle.html?manual', { reducedMotion, startOptions: { companions: ['clawd', 'chrome'] },
      parsed: `const rows = Array.from({ length: 10000 }, () => {
        const row = document.createElement('div');
        row.style.whiteSpace = 'nowrap'; row.style.overflow = 'hidden';
        row.textContent = 'Full width text '.repeat(30);
        return row;
      });
      const seat = Object.assign(document.createElement('div'), { id: 'seat' });
      seat.setAttribute('data-companions-surface', '');
      Object.assign(seat.style, { width: '90px', height: '30px', margin: '140px 0 0 300px', background: '#ddd' });
      rows[8004].replaceChildren(seat);
      document.body.replaceChildren(...rows);
      rows[8000].scrollIntoView({ block: 'center' });` });
    const started = await page.waitFor('return window.__started && scrollY > 10000;');
    const seated = `const seat = document.getElementById('seat').getBoundingClientRect(), all = Companions.regions(), [r] = all;
      const on = !!r && r.x + r.width / 2 > seat.left && r.x + r.width / 2 < seat.right && Math.abs(r.y + r.height - 4 - seat.top) < 16;`;
    const one = started && await page.waitFor(`${seated} return all.length === 1 && on;`, 10000);
    await sleep(2500);
    const still = one && await page.waitFor(`${seated} return all.length === 1 && on;`, 1500);      // (a hop is over by then)
    const rest = await page.eval('return { seen: Companions.regions(), chosen: Companions.getOptions().companions.length };');
    check(still && rest.chosen === 2,
      `row 8000: one is on the only seat, and nobody settles over full-width text in ${reducedMotion ? 'Still' : 'Moving'}`, JSON.stringify(rest));
    await page.close();
  }

  // ---------- Still on pages like real sites: on the page's spots, over nothing, moving only with the page ----------
  // A visitor who asks for reduced motion: Still from the start. They scroll through the page and back
  // in steps, pausing between them (companions whose spot left come back then). Every frame, each
  // companion's position may only stay, ride along with the page, or change while it was out of sight
  // (it disappeared and reappeared); every third frame, nothing under its body may be a word, a field
  // or a control's icon (web/test/cover.mjs).
  const STILL_SIZES = { '1280': { width: 1280, height: 800 }, '1440': { width: 1440, height: 900 },
    phone: { width: 390, height: 844, dpr: 3, mobile: true, touch: true, safeBottom: 34 } };
  async function stillRun(name, size) {
    const label = `still ${name} (${size})`, phone = size === 'phone', count = phone ? 1 : 5;
    const page = await openPage(`/web/test/world/${name}.html?embed=clawd,chrome,terminal,clippy,duck`, { reducedMotion: true, ...STILL_SIZES[size] });
    try {
      await page.waitFor('return window.Companions && Companions.getOptions && Companions.regions().length > 0;');
      await sleep(800);
      const options = await page.eval('return Companions.getOptions();');
      check(options.motion === 'still' && !options.alive && options.companions.length === count, `${label}: reduced motion starts Still`, `motion ${options.motion}, alive ${options.alive}`);
      await page.eval(COVER + STILL_WATCH);
      await page.shot(`still-${name}-${size}-top`);
      const where = await page.eval(SPOTS);
      // Down a third of a screen at a time, then back up half a screen at a time, from a point away from them.
      const step = async down => {
        const next = await page.eval(`const list = Companions.regions(), H = innerHeight, W = innerWidth;
          const clear = p => !list.some(r => p.x > r.x - 24 && p.x < r.x + r.width + 24 && p.y > r.y - 24 && p.y < r.y + r.height + 24);
          const at = [[0.5, 0.55], [0.3, 0.45], [0.7, 0.35], [0.5, 0.25], [0.2, 0.7]].map(([x, y]) => ({ x: x * W, y: y * H })).find(clear) || { x: W / 2, y: H / 2 };
          const end = ${down} ? scrollY + H >= document.documentElement.scrollHeight - 2 : scrollY <= 0;
          return { ...at, end, distance: Math.round(H / (${down} ? 3 : 2)) };`);
        if (next.end) return false;
        await page.send('Input.synthesizeScrollGesture', { x: Math.round(next.x), y: Math.round(next.y), yDistance: down ? -next.distance : next.distance,
          speed: 1500, gestureSourceType: phone ? 'touch' : 'mouse' });
        await sleep(700);
        return true;
      };
      let steps = 0;
      while (steps < 30 && await step(true)) steps++;
      await page.shot(`still-${name}-${size}-bottom`);
      while (steps < 60 && await step(false)) steps++;
      await sleep(1500);
      await page.shot(`still-${name}-${size}-back`);
      await page.waitFor('return window.__still.samples >= 10;');      // (a page that fits on the screen has nothing to scroll, and a slow machine few looks by now)
      const w = await page.eval('window.__stillOff(); return window.__still;');
      const onScreen = (await regions(page)).length;
      check(w.samples >= 10 && !w.covering.length, `${label}: never over text, links, buttons or fields (${w.samples} samples over ${steps} scroll steps)`,
        w.covering.slice(0, 4).map(c => `${c.id} over ${c.covers} at scroll ${Math.round(c.at)}`).join('; '));
      check(!w.moves.length, `${label}: no walk, hop or fall: they only ride along or reappear (${w.appeared} reappearances)`,
        w.moves.slice(0, 4).map(m => `${m.id} moved ${m.dx.toFixed(1)},${m.dy.toFixed(1)} while the page scrolled ${m.scroll.toFixed(1)} (size ${m.w},${m.h})`).join('; '));
      check(onScreen >= Math.min(count, 1), `${label}: back at the top, ${onScreen} of ${count} on screen`,
        `started ${where.map(s => `${s.id} ${s.onPage ? 'on ' + s.under : 'on the floor'}`).join(', ')}`);
      reportLogs(page, label);
    } finally { await page.close(); }
  }
  for (const name of ['blog', 'docs', 'portfolio']) await Promise.all(Object.keys(STILL_SIZES).map(size => stillRun(name, size)));

  // ---------- switching Moving and Still, and letting go of one in Still ----------
  {
    const label = 'still switch (portfolio, 1280)';
    const page = await openPage('/web/test/world/portfolio.html?embed=clawd,chrome,terminal,clippy,duck');
    await page.waitFor('return window.Companions && Companions.regions().length === 5;');
    await page.eval("Companions.setOptions({ activity: 'lively' });");
    await sleep(7000);                                    // they move about
    await page.eval(COVER);
    await page.eval("Companions.setOptions({ motion: 'still' });");
    await sleep(250);                                     // each stops where it is (or is placed) on the next frames
    await page.eval(STILL_WATCH);
    await sleep(2500);
    let w = await page.eval('return window.__still;');
    check(!w.moves.length && !w.covering.length, `${label}: Moving to Still: each takes its place at once (no walk), over nothing`,
      [...w.moves.slice(0, 3).map(m => `${m.id} moved ${m.dx.toFixed(1)},${m.dy.toFixed(1)}`), ...w.covering.slice(0, 3).map(c => `${c.id} over ${c.covers}`)].join('; '));
    await page.shot('still-switch-portfolio-1280');
    // Picked up and let go over the page: placed at the nearest spot at once, without falling.
    const list = await regions(page), me = list[0], from = await onBody(page, me), to = { x: 640, y: 120 };
    await mouse(page, 'mouseMoved', from.x, from.y, { button: 'none', buttons: 0 });
    await mouse(page, 'mousePressed', from.x, from.y, { buttons: 1 });
    for (let i = 1; i <= 15; i++) { await mouse(page, 'mouseMoved', from.x + (to.x - from.x) * i / 15, from.y + (to.y - from.y) * i / 15, { buttons: 1 }); await sleep(16); }
    await sleep(400);                                     // (in the hand it trails the pointer a little)
    await page.eval(`window.__drop = []; window.__dropOff = Companions.on('hitRegions', list => { const r = list.find(q => q.id === '${me.id}'); window.__drop.push(r ? Math.round(r.x) + ',' + Math.round(r.y) : '-'); });`);
    await mouse(page, 'mouseReleased', to.x, to.y, { buttons: 0 });
    await sleep(1200);
    const drop = await page.eval('window.__dropOff(); return window.__drop;');
    const positions = drop.filter((p, i) => i === 0 || p !== drop[i - 1]), last = (await regions(page)).find(r => r.id === me.id);
    const over = last && (await page.eval(`return window.__cover([${JSON.stringify(last)}])[0].covers;`));
    check(positions.length <= 2 && last && !over, `${label}: let go in Still, it is placed at the nearest spot at once (no fall)`,
      `${me.id}: ${positions.slice(0, 6).join(' > ')}${over ? ', over ' + over : ''}`);
    // Still to Moving: they carry on from where they are. (They rest first as they do between two things, for some ten to twenty seconds.)
    const before = await regions(page);
    await page.eval("Companions.setOptions({ motion: 'moving' });");
    check(await page.waitFor(`return !(${stayed})(Companions.regions(), ${JSON.stringify(before)});`, 40000), `${label}: Still to Moving: they carry on`);
    await page.eval('window.__stillOff(); localStorage.clear(); sessionStorage.clear();');
    reportLogs(page, label);
    await page.close();
  }

  // ---------- the unbundled source (ES modules, fetching designs), under the same CSP ----------
  {
    const page = await openPage('/web/test/source.html', { parsed: "localStorage.setItem('companions.weather', 'snow');" });
    check(await page.waitFor('return window.Companions && Companions.regions().length === 2;', 15000), 'source: companions appear from the unbundled modules');
    await page.eval('Companions.openSettings();');
    const there = await page.waitFor(`return ${SHADOW}.querySelector('dialog')?.open && !!${SHADOW}.querySelector(${JSON.stringify(MENU.is)});`, 3000);
    if (there) await page.eval(`const s = ${SHADOW}; ${MENU.everybody}`);
    check(there && await page.waitFor(`return ${SHADOW}.querySelectorAll(${JSON.stringify(MENU.one)}).length === ${ALL};`, 3000), `source: the sheet lists all ${ALL} companions`);
    await page.shot('source-open');
    await page.eval("localStorage.removeItem('companions.weather');");
    check(!page.requests.some(url => url.endsWith('/web/snow.js')) && !page.logs.some(l => /createWeather/.test(l.text)), 'source: a saved weather choice doesn\'t bring snow to a page that never asked');
    // The page's own start(): unknown ids are ignored with one warning, and so is a size there is none of, also later, the button can go,
    // and pause() / resume() hold and release everything.
    const own = await page.eval(`await Companions.destroy();
      await Companions.start({ companions: ['clawd', 'nobody'], size: '9', settingsButton: false });
      const button = !!${SHADOW}.querySelector('.opener');
      await new Promise(r => setTimeout(r, 200));
      Companions.pause(); const f = window.__test.frames; await new Promise(r => setTimeout(r, 400)); const paused = window.__test.frames - f;
      const watching = [...__test.watched.values()].some(nodes => nodes.includes(document));
      Companions.resume(); await new Promise(r => setTimeout(r, 300)); const resumed = window.__test.frames - f - paused;
      return { button, paused, watching, resumed, companions: Companions.getOptions().companions.join(), size: Companions.getOptions().size,
        later: [6, 10].map(size => { Companions.setOptions({ size }); return Companions.getOptions().size; }) };`);
    const unknown = page.logs.filter(l => l.level === 'warning' && /nobody/.test(l.text)).length;
    check(own.companions === 'clawd' && unknown === 1, 'source: an unknown companion id is ignored with one warning', `${own.companions}, ${unknown} warnings`);
    const sizes = page.logs.filter(l => l.level === 'warning' && /size "/.test(l.text)).map(l => l.text);
    check(own.size === 4 && own.later.join() === '6,4' && sizes.length === 2 && /size "9"/.test(sizes[0]) && /size "10"/.test(sizes[1]), 'source: a size past the largest gives the usual one with a warning, at the start and later', `${own.size}, ${own.later}, ${sizes.join(' | ') || 'no warning'}`);
    check(!own.button, 'source: settingsButton: false leaves the button out');
    check(own.paused === 0 && own.resumed > 3, 'source: pause() stops the frames and resume() continues them', JSON.stringify(own));
    check(!own.watching, 'source: pause() stops watching the page');
    check(!(await page.eval('return window.__test.violations;')).length, 'source: no CSP violations');
    // One drawn with care (engine/careful.js) looks the same from the build, whose script goes without that code: squeezed
    // and stretched, where the care shows, by the engine the page runs (the build's own modules, or the source's).
    // (Of the page's own too: made-*.js brings the code for it.)
    const drawings = (p, mine = null) => p.eval(`const mine = ${JSON.stringify(mine)};
      if (mine) await Companions.addDesign(mine); else await Companions.load(['almost']);
      const own = globalThis[Symbol.for('companions.modules')], from = async file => own ? own[file] : import('/' + file);
      const { makeCompanion, drawCompanion } = await from('engine/companion.js'), { env } = await from('engine/core.js');
      const design = mine ?? await (await fetch('/companions/almost/design.json')).json(), keep = env.ctx;
      return [[0, 0], [3, -3], [-6, 2]].map(([wider, higher]) => {
        const c = document.createElement('canvas'); c.width = 200; c.height = 160;
        const me = Object.assign(makeCompanion(design, 4), { x: 100, y: 150 }); me.shape.bw += wider; me.shape.bh += higher;
        me.pose.time = 0;                                      // (the page's own has a clock's hands, and the two are drawn one after the other)
        env.ctx = c.getContext('2d');
        try { drawCompanion(me, 0); } finally { env.ctx = keep; }
        return [...c.getContext('2d').getImageData(0, 0, 200, 160).data].reduce((h, v) => (h * 31 + v) % 4294967291, 7);
      });`);
    const built = await openPage('/web/test/bundle.html');
    await built.waitFor('return Companions.regions().length === 2;');
    const MINE = { ...PLAYED, id: 'my-robin0000001' }, itsOwn = [await drawings(page, MINE), await drawings(built, MINE)];
    check(itsOwn[0].join() === itsOwn[1].join() && new Set(itsOwn[0]).size === 3, "source: one of the page's own drawn with care looks the same from the build", itsOwn.map(p => p.join()).join(' and '));
    const [fromSource, fromBuild] = [await drawings(page), await drawings(built)];
    check(fromSource.join() === fromBuild.join() && new Set(fromSource).size === 3, 'source: a companion drawn with care looks the same from the build', `${fromSource.join()} and ${fromBuild.join()}`);
    await built.close();
    reportLogs(page, 'source');
    await page.close();
  }

  // ---------- asleep, on the page nobody touched ----------
  {
    const asleep = await napPage.waitFor('return Companions.regions().some(r => r.asleep);', 40000);
    const r = await napPage.eval('const r = Companions.regions().find(q => q.asleep); return r && { id: r.id, free: r.free, hold: Companions.hold(r.id) };');
    check(asleep && r && !r.free && r.hold === false, "page API: regions() say when one is asleep (then it isn't free and can't be put on hold)", JSON.stringify(r));
    reportLogs(napPage, 'page API: asleep');
    await napPage.close();
  }
} catch (e) {
  check(false, 'the check itself ran to the end', e.stack.split('\n').slice(0, 3).join(' '));
} finally {
  await closeBrowser(); server.close(); folderSite.close();
}

for (const note of notes) console.log('note  ' + note);
console.log(`screenshots in ${SHOTS}`);
const failed = results.filter(r => !r.ok).length;
console.log(failed ? `${failed} of ${results.length} checks failed` : `all ${results.length} checks passed`);
process.exitCode = failed ? 1 : 0;
