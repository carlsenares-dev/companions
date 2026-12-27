import { serve, launchBrowser, openTarget } from '../web/test/harness.mjs';

async function measure() {
  const { env, startRun } = await import('/engine/core.js');
  const { useClock, clockNow, frame: next } = await import('/engine/clock.js');
  const { makeCompanion, arrive, cast, drawCompanion } = await import('/engine/companion.js');
  const { initWorld, FLOOR } = await import('/engine/world.js');
  const { drawStage, drawStageFront } = await import('/engine/stage.js');
  const { default: move } = await import('/engine/abilities/heartscale.js');
  const designs = await Promise.all(['anubis','terminal','clawd','duck'].map(id => fetch('/companions/' + id + '/design.json').then(r => r.json())));
  const results = [];
  for (const [W,H] of [[1920,1080],[2560,1440]]) for (const n of [1,8]) {
    const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
    document.body.replaceChildren(canvas);
    const ctx = canvas.getContext('2d');
    Object.assign(env, { W, H, S: 4, ctx });
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, surfaces: [], occluders: [], floor: { x1: 0, x2: W, y: H-6 } }) });
    cast.length = 0;
    for (let i = 0; i <= n; i++) {
      const o = makeCompanion(designs[i ? 1 + (i-1)%3 : 0], 4);
      arrive(o, { ledge: FLOOR, dx: W * (i === 0 ? 0.3 : i === 1 ? 0.74 : i / 9), rest: 'stand' });
      cast.push(o);
    }
    // The fighters have been on screen for a while when the move begins.
    for (let i = 0; i < 10; i++) {
      ctx.clearRect(0,0,W,H);
      for (const o of cast) drawCompanion(o,clockNow());
    }
    const samples = [];
    let now = 1000, done = false;
    const queue = [], driver = { now: () => now, frame: cb => queue.push(cb) };
    useClock(driver);
    const task = move.ultra(startRun(cast[0]), cast.slice(1), () => true).finally(() => { done = true; });
    while (!done && now < 13000) {
      useClock(null);
      await new Promise(next);
      useClock(driver);
      now += 16;
      for (const cb of queue.splice(0)) cb(now);
      for (let j = 0; j < 8; j++) await Promise.resolve();
      ctx.clearRect(0,0,W,H);
      useClock(null);
      const start = clockNow();
      useClock(driver);
      drawStage(now);
      for (const o of cast) drawCompanion(o,now);
      drawStageFront(now);
      useClock(null);
      samples.push(clockNow() - start);
      useClock(driver);
    }
    await task;
    useClock(null);
    const worst = Math.max(...samples), frame = samples.indexOf(worst);
    results.push({ W, n, worst, frame, p99: samples.sort((a,b) => a-b)[Math.floor(samples.length * 0.99)] });
  }
  return results;
}

const server = await serve({ csp: "default-src 'self' 'unsafe-inline' data: blob:", rewrite: path => path.endsWith('.html') ? '<!doctype html>' : null });
const browser = await launchBrowser();
try {
  const page = await openTarget(browser.cdp);
  const loaded = new Promise(done => page.on(method => { if (method === 'Page.loadEventFired') done(); }));
  await page.send('Page.navigate', { url: server.base + '/preview/gallery.html' });
  await loaded;
  const { result, exceptionDetails } = await page.send('Runtime.evaluate', { expression: '(' + measure.toString() + ')()', returnByValue: true, awaitPromise: true });
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  console.log(result.value);
} finally { await browser.close(); server.close(); }
