// Loads the blog fixture on a phone again and again and follows the one companion from the first moment: where it
// stands, and what changes on the page meanwhile. Prints a load only when it ends on the floor.
//   node web/test/start-probe.mjs <bundle|host> <loads> <times slower>
import { sleep, serve, withBundle, launchBrowser, openTarget } from './harness.mjs';

const [how, loads, slower] = [process.argv[2], Number(process.argv[3]), Number(process.argv[4])];
const server = await serve({ csp: "default-src 'self'", rewrite: (pathname, params, body) =>
  (params.has('embed') && pathname.endsWith('.html') ? withBundle(body, { companions: params.get('embed') }) : null) });
const { cdp, close } = await launchBrowser();
const FOLLOW = `(() => {
  const lines = [], say = (what, value) => { const text = JSON.stringify(value); if (last[what] !== text) { last[what] = text; lines.push([Math.round(performance.now()), what, value]); } }, last = {};
  window.__follow = { lines, since: null };
  addEventListener('load', () => say('page', 'loaded'));
  document.addEventListener('DOMContentLoaded', () => say('page', 'read'));
  setTimeout(function look() {
    const h1 = document.querySelector('h1')?.getBoundingClientRect(), img = document.querySelector('#hero');
    if (h1) say('heading', [Math.round(h1.top), Math.round(h1.height), document.documentElement.scrollHeight, innerWidth, innerHeight, Math.round(visualViewport.height)]);
    if (img) say('picture', [img.complete, Math.round(img.getBoundingClientRect().height)]);
    const world = window.__world, r = window.Companions?.regions?.()[0] ?? world?.runtime?.inspect.cast.map(me => ({ x: me.x, y: me.y, width: 0, height: 4 }))[0];
    if (r) {
      window.__follow.since ??= performance.now();
      const feet = Math.round(r.y + r.height - 4);
      say('feet', [Math.round(r.x + r.width / 2), feet]);
    }
    if (world?.runtime) {
      const [me] = world.runtime.inspect.cast, snap = world.world.snapshot();
      say('on', [me.anchor?.ledge?.id ?? null, me.anchor?.rest ?? null, Boolean(me.moving), me.dest?.ledge?.id ?? null]);
      say('surfaces', snap.surfaces.filter(s => s.y > 0 && s.y < innerHeight).map(s => s.id + ':' + s.kind + '@' + Math.round(s.y) + ' ' + Math.round(s.x1) + '-' + Math.round(s.x2) + (s.room ? ' room ' + Math.round(s.room) : '')));
    }
    setTimeout(look, 16);
  }, 0);
})();`;
let floor = 0, shown = 0;
for (let i = 0; i < loads; i++) {
  const target = await openTarget(cdp), { send } = target;
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Emulation.setSafeAreaInsetsOverride', { insets: { bottom: 34 } }).catch(() => {});
  if (slower > 1) await send('Emulation.setCPUThrottlingRate', { rate: slower });
  await send('Page.addScriptToEvaluateOnNewDocument', { source: FOLLOW });
  await send('Page.navigate', { url: `${server.base}/web/test/world/blog.html?${how === 'bundle' ? 'embed=clawd,chrome,terminal,clippy,duck' : 'companions=clawd'}` });
  const value = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
  for (let t = 0; t < 200 && !(await value('window.__follow?.since')); t++) await sleep(50);
  await sleep(2500);
  const lines = JSON.parse(await value('JSON.stringify(window.__follow.lines)') ?? '[]'), feet = lines.filter(l => l[1] === 'feet').at(-1)?.[2][1];
  const down = feet === undefined || feet > 750;
  if (down) floor++;
  if ((down && shown++ < 4) || i === 0) {
    console.log(`--- load ${i}${down ? ' ON THE FLOOR' : ''}`);
    for (const [t, what, v] of lines) console.log(`${t} ms ${what} ${JSON.stringify(v).slice(0, 900)}`);
  }
  await target.close();
}
console.log(`${how}, ${slower} times slower: ${floor} of ${loads} ended on the floor`);
await close();
process.exit(0);
