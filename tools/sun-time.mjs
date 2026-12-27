import { serve, launchBrowser, openTarget } from '../web/test/harness.mjs';
async function measure() {
  const read = performance.now.bind(performance);
  const { clock } = await import('/preview/gallery/clock.js');
  const { env, startRun } = await import('/engine/core.js');
  const { loadDesigns } = await import('/engine/designs.js');
  const { cast, makeCompanion, drawCompanion, morph } = await import('/engine/companion.js');
  const { initWorld } = await import('/engine/world.js');
  const { drawStage, drawStageFront } = await import('/engine/stage.js');
  const { default: wheel } = await import('/engine/abilities/sunwheel.js');
  const designs = await loadDesigns(['apollo', 'bit']);
  const result = [];
  for (const [W, H] of [[1920,1080], [2560,1440]]) for (const n of [1,8]) {
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const ctx = canvas.getContext('2d');
    Object.assign(env, { W, H, S: 4, ctx });
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, surfaces: [], occluders: [] }) });
    const stand = (id, x) => Object.assign(makeCompanion(designs[id], 4), { x, y: H - 6 });
    const me = stand('apollo', W * 0.3);
    const targets = Array.from({ length: n }, (_, i) => stand('bit', W * (n === 1 ? 0.75 : (i + 0.5) / n)));
    cast.splice(0, cast.length, me, ...targets);
    clock.reset(10000, 1);
    // Let the canvas allocate its surface and draw the standing cast before the attack begins.
    for (let i = 0; i < 10; i++) {
      ctx.clearRect(0, 0, W, H);
      for (const o of cast) drawCompanion(o, clock.now());
    }
    const done = wheel.ultra(startRun(me), targets, () => true);
    const samples = [];
    for (let t = 0; t < 10000; t += 32) {
      const at = read();
      await clock.step(32);
      ctx.clearRect(0, 0, W, H);
      drawStage(clock.now());
      for (const o of cast) { morph(o, clock.now()); drawCompanion(o, clock.now()); }
      drawStageFront(clock.now());
      samples.push([read() - at, t]);
    }
    await done;
    samples.sort((a,b) => a[0] - b[0]);
    result.push({ W, n, p95: samples[Math.floor(samples.length * 0.95)], top: samples.slice(-5) });
  }
  return result;
}
const server = await serve({ csp: "default-src 'self' 'unsafe-inline' data: blob:" });
let browser;
try {
  browser = await launchBrowser({});
  const page = await openTarget(browser.cdp);
  const loaded = new Promise(done => page.on(method => { if (method === 'Page.loadEventFired') done(); }));
  await page.send('Page.navigate', { url: server.base + '/companions/apollo/design.json' });
  await loaded;
  const r = await page.send('Runtime.evaluate', { expression: '(' + measure.toString() + ')()', awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description);
  console.log('SUN TIME ' + JSON.stringify(r.result.value));
} finally { await browser?.close(); server.close(); }
