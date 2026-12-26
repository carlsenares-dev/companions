// Measure a frame on a real canvas, with the gallery's clock running the animation.
import { serve, launchBrowser, openTarget } from '../web/test/harness.mjs';
async function measure() {
  const ms = performance.now.bind(performance);
  const { clock } = await import('/preview/gallery/clock.js');
  const { env, startRun } = await import('/engine/core.js');
  const { loadDesigns } = await import('/engine/designs.js');
  const { makeCompanion, cast, arrive, morph, drawCompanion } = await import('/engine/companion.js');
  const { drawStage, drawStageFront } = await import('/engine/stage.js');
  const { initWorld, FLOOR } = await import('/engine/world.js');
  const { default: bloom } = await import('/engine/abilities/queenbloom.js');
  const designs = await loadDesigns(['persephone', 'terminal', 'duck', 'clawd']);
  const results = [];
  for (const W of [1920, 2560]) for (const count of [1, 8]) {
    const H = W * 9 / 16, canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d'), S = 4;
    Object.assign(env, { W, H, S, ctx });
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { x1: 0, x2: W, y: H - 30 }, surfaces: [], occluders: [] }) });
    clock.reset(100000, 32);
    cast.length = 0;
    for (let i = 0; i <= count; i++) {
      const c = makeCompanion(designs[i ? ['terminal', 'duck', 'clawd'][i % 3] : 'persephone'], S);
      cast.push(c);
      arrive(c, { ledge: FLOOR, dx: W * (i + 1) / (count + 2), rest: 'stand' });
    }
    const frames = [];
    let done = false;
    const run = bloom.ultra(startRun(cast[0]), cast.slice(1), () => {}).finally(() => { done = true; });
    while (!done) {
      await clock.step(1000 / 30);
      const start = ms(), t = clock.now();
      for (const o of cast) morph(o, t);
      ctx.clearRect(0, 0, W, H);
      drawStage(t);
      for (const o of cast) drawCompanion(o, t);
      drawStageFront(t);
      frames.push(ms() - start);
    }
    await run;
    frames.sort((a, b) => a - b);
    results.push({ W, count, median: frames[145], p95: frames[275], max: frames.at(-1) });
  }
  return results;
}
const server = await serve({ csp: "default-src 'self'", rewrite: path => path === '/tools/stills/film.html' ? '<!doctype html><title>Frame cost</title>' : null });
try {
  const browser = await launchBrowser();
  try {
    const page = await openTarget(browser.cdp);
    const loaded = new Promise(done => page.on(method => { if (method === 'Page.loadEventFired') done(); }));
    await page.send('Page.navigate', { url: server.base + '/tools/stills/film.html' });
    await loaded;
    const result = await page.send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: '(' + measure.toString() + ')()' });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    console.log('COST ' + JSON.stringify(result.result.value));
  } finally { await browser.close(); }
} finally { server.close(); }
