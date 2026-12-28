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
const oneFace = requests => requests.some(u => /\/companions\/bit-[A-Z0-9]+\.js$/.test(u))
  && !requests.some(u => /\/companions\/designs-[A-Z0-9]+\.js$/.test(u));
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
  for (let round = 0; round < 60; round++) {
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
