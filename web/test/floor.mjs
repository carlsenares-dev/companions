// How much of their time the companions spend covering the page's text or controls, and how much on
// the floor (the bottom edge of the window, which lies over the page) instead of on the page's own
// spots. The bundle runs on the blog, docs and portfolio fixture pages (web/test/world/) and the demo page
// (web/demo/, with its own tag: its four companions, normal activity, gatherings sometimes), desktop and
// phone, all at once in one headless Chrome, with a reader who scrolls a third of a screen every 15
// seconds, with the mouse wheel or a swipe that starts away from the companions (back to the top at
// the end). The runtime takes that as the visitor being there, so they don't all doze off.
// The fixtures get the site's defaults otherwise (calm, gatherings rarely); five companions on desktop,
// three on a phone (--companions picks them: the first three on a phone).
//
//   node web/test/floor.mjs [--ms 180000] [--only blog,docs,portfolio,demo] [--no-build] [--shots <folder>]
//                           [--still] [--bundle web/dist/other.min.js]   (implies --no-build; not the demo)
//                           [--companions spark,ghost,cupid,docker]   (not on the demo)
//
// Four times a second it looks at every companion: what its body covers (web/test/cover.mjs: a word's
// letters, a field, an icon), whether it is at rest (where it was a quarter of a second ago, or moved
// just as the page scrolled: it rides its spot) and whether its feet are at the floor's height.
// Prints, per page and size, the share of time covering something (all of it, and at rest: on the
// floor and on the page), the share on the floor, how many started on a page spot, and what they
// covered most. --still runs them in Still (as for a visitor who asks for reduced motion).
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, sleep, serve, withBundle, launchBrowser, openTarget } from './harness.mjs';
import { COVER } from './cover.mjs';

const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const MS = Number(arg('--ms') || 180000);
const PAGES = arg('--only')?.split(',') || ['blog', 'docs', 'portfolio', 'demo'];
const SHOTS = path.resolve(arg('--shots') || path.join(os.tmpdir(), 'companions-floor'));
const BUNDLE = arg('--bundle') ? '/' + path.relative(ROOT, path.resolve(arg('--bundle'))).split(path.sep).join('/') : null;
const STILL = process.argv.includes('--still');
const WHO = arg('--companions')?.split(',');
const DESKTOP = WHO || ['clawd', 'chrome', 'terminal', 'clippy', 'duck'], PHONE = WHO?.slice(0, 3) || ['clawd', 'chrome', 'terminal'];
const SIZES = {
  desktop: { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false },
  phone: { width: 390, height: 844, deviceScaleFactor: 3, mobile: true },
};
const SAFE = 34;                                     // a phone's home indicator

if (!process.argv.includes('--no-build') && !BUNDLE) {
  const build = spawnSync(process.execPath, [path.join(ROOT, 'web/build.mjs')], { stdio: 'inherit' });
  if (build.status !== 0) { console.error('The build failed.'); process.exit(1); }
}

// In the page: samples every companion four times a second (the reader scrolls from here, below).
const SAMPLER = `(() => {
  const S = Companions.getOptions().size, safe = window.__safe;
  const T = window.__floor = { samples: 0, floor: 0, cover: 0, restCover: 0, restFloorCover: 0, frames: 0, startedOnPage: null, startedWith: 0, what: {} };
  Companions.on('frame', () => { T.frames++; });
  const onFloor = r => {
    const floorY = visualViewport.offsetTop + visualViewport.height - safe - 6, feet = r.y + r.height - 4;
    return feet >= floorY - 3 * S - 2 && feet <= floorY + 2 * S;     // standing, walking or hovering low over it
  };
  setTimeout(() => { const list = Companions.regions(); T.startedWith = list.length; T.startedOnPage = list.filter(r => !onFloor(r)).length; }, 4000);
  let last = new Map(), lastY = scrollY;
  setInterval(() => {
    const list = Companions.regions(), covers = new Map(window.__cover(list).map(c => [c.id, c.covers])), dy = scrollY - lastY, next = new Map();
    for (const r of list) {
      const was = last.get(r.id), floor = onFloor(r), covered = covers.get(r.id);
      const resting = was && was.x === r.x && was.width === r.width && was.height === r.height && (Math.abs(was.y - r.y) < 0.5 || Math.abs(was.y - dy - r.y) < 1.5);
      T.samples++;
      if (floor) T.floor++;
      if (covered) {
        T.cover++;
        if (resting) { T.restCover++; if (floor) T.restFloorCover++; }
        const key = covered + (floor ? ' (floor)' : '');
        T.what[key] = (T.what[key] || 0) + 1;
      }
      next.set(r.id, r);
    }
    last = next; lastY = scrollY;
  }, 250);
})();`;
// Where the reader's next scroll starts (away from the companions: a touch on one holds it) and how far.
const NEXT_SCROLL = `(() => {
  const end = scrollY + innerHeight >= document.documentElement.scrollHeight - 2, list = Companions.regions();
  const free = p => !list.some(r => p.x > r.x - 20 && p.x < r.x + r.width + 20 && p.y > r.y - 20 && p.y < r.y + r.height + 20);
  const at = [[0.5, 0.6], [0.3, 0.5], [0.7, 0.4], [0.5, 0.3]].map(([x, y]) => ({ x: x * innerWidth, y: y * innerHeight })).find(free) || { x: innerWidth / 2, y: innerHeight / 2 };
  return { ...at, distance: end ? -scrollY : Math.round(innerHeight / 3) };
})()`;

async function run(cdp, base, page, size) {
  const t = await openTarget(cdp);
  try {
    await t.send('Emulation.setDeviceMetricsOverride', SIZES[size]);
    if (STILL) await t.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    let safe = 0;
    if (size === 'phone') safe = await t.send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: SAFE } }).then(() => SAFE, () => 0);
    await t.send('Page.navigate', { url: page === 'demo' ? `${base}/web/demo/index.html` : `${base}/web/test/world/${page}.html?embed` });
    const evaluate = async expression => {
      const r = await t.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    for (let i = 0; i < 100 && !(await evaluate('!!window.Companions && document.readyState === "complete"').catch(() => false)); i++) await sleep(100);
    // (The demo starts on its own tag's options; start() then returns that start.)
    await evaluate(`window.__safe = ${safe}; Companions.start({ companions: ${JSON.stringify(DESKTOP)}, phone: { companions: ${JSON.stringify(PHONE)} } })`);
    await evaluate(COVER);
    await evaluate(SAMPLER);
    for (const end = Date.now() + MS; Date.now() < end;) {
      await sleep(Math.min(15000, end - Date.now()));
      if (Date.now() >= end) break;
      const next = await evaluate(NEXT_SCROLL);
      await t.send('Input.synthesizeScrollGesture', { x: Math.round(next.x), y: Math.round(next.y), yDistance: -next.distance,
        speed: 1200, gestureSourceType: size === 'phone' ? 'touch' : 'mouse' });
    }
    const result = await evaluate('window.__floor');
    await fsp.mkdir(SHOTS, { recursive: true });
    const { data } = await t.send('Page.captureScreenshot', { format: 'png' });
    await fsp.writeFile(path.join(SHOTS, `${page}-${size}.png`), Buffer.from(data, 'base64'));
    const errors = t.logs.filter(l => l.level === 'error').map(l => l.text);
    return { page, size, ...result, fps: result.frames / (MS / 1000), errors };
  } finally { await t.close(); }
}

const server = await serve({ csp: "default-src 'self'",
  rewrite: (pathname, params, body) => (params.has('embed') && pathname.endsWith('.html') ? withBundle(body, { autostart: 'false' }, BUNDLE || undefined) : null) });
const { cdp, close } = await launchBrowser();
let results = [];
try {
  const jobs = PAGES.flatMap(page => Object.keys(SIZES).map(size => run(cdp, server.base, page, size)));
  results = await Promise.all(jobs);
} finally { await close(); server.close(); }

const pct = (a, b) => (b ? (100 * a / b).toFixed(1).padStart(5) + '%' : '    - ');
const sum = key => results.reduce((n, r) => n + r[key], 0);
console.log(`${(MS / 1000).toFixed(0)} s per page${STILL ? ', Still' : ''}; share of the companions' time (screenshots in ${SHOTS})`);
console.log(`${''.padEnd(18)} covering   at rest: floor   page    on the floor`);
for (const r of results) {
  const top = Object.entries(r.what).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([what, n]) => `${what} ${pct(n, r.samples).trim()}`).join(', ');
  console.log(`${(r.page + ' (' + r.size + ')').padEnd(18)} ${pct(r.cover, r.samples)}    ${pct(r.restFloorCover, r.samples)}  ${pct(r.restCover - r.restFloorCover, r.samples)}    ${pct(r.floor, r.samples)}`
    + `   started on page spots ${r.startedOnPage}/${r.startedWith}   ${r.fps.toFixed(0)} fps${top ? '   most: ' + top : ''}${r.errors.length ? '   ERRORS: ' + r.errors.join(' | ').slice(0, 200) : ''}`);
}
console.log(`${'all'.padEnd(18)} ${pct(sum('cover'), sum('samples'))}    ${pct(sum('restFloorCover'), sum('samples'))}  ${pct(sum('restCover') - sum('restFloorCover'), sum('samples'))}    ${pct(sum('floor'), sum('samples'))}`);
process.exitCode = results.some(r => r.errors.length) ? 1 : 0;
