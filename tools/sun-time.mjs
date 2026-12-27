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
    await clock.step(32);
    const done = wheel.ultra(startRun(me), targets, () => true);
    const samples = [], walls = [], stages = [], idle = [];
    for (let t = 0; t < 11000; t += 32) {
      const start = read(), step = clock.step(32);
      // tick and animate run as microtasks. The clock then requests another task
      // through MessageChannel, which also waits for Chrome to raster the last frame.
      for (let j = 0; j < 5; j++) await Promise.resolve();
      const update = read() - start;
      await step;
      const at = read();
      ctx.clearRect(0, 0, W, H);
      const background = read();
      drawStage(clock.now());
      const castAt = read();
      for (const o of cast) { morph(o, clock.now()); drawCompanion(o, clock.now()); }
      const frontAt = read();
      drawStageFront(clock.now());
      const end = read();
      if (t >= 9800) idle.push([end - start, t]);
      else {
        samples.push([end - at + update, t]);
        stages.push([castAt - background + end - frontAt + update, t]);
        walls.push([end - start, t]);
      }
    }
    await done;
    const stats = rows => {
      rows.sort((a,b) => a[0] - b[0]);
      const at = p => rows[Math.floor(rows.length * p)].map(x => +x.toFixed(2));
      return { median: at(.5), p95: at(.95), worst: at(.999) };
    };
    result.push({ W, n, updateAndDraw: stats(samples), stageAlone: stats(stages), withClock: stats(walls), idleWithClock: stats(idle) });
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
