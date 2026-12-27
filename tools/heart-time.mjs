import { serve, launchBrowser, openTarget } from '../web/test/harness.mjs';

async function measure() {
  const ms = performance.now.bind(performance);
  const { clock } = await import('/preview/gallery/clock.js');
  const { env, startRun } = await import('/engine/core.js');
  const { loadDesigns } = await import('/engine/designs.js');
  const { initWorld } = await import('/engine/world.js');
  const { makeCompanion, cast, morph } = await import('/engine/companion.js');
  const { drawStage, drawStageFront } = await import('/engine/stage.js');
  const { default: move } = await import('/engine/abilities/heartloop.js');
  const { cupid, duck } = await loadDesigns(['cupid', 'duck']);
  const results = [];
  for (const [W, H] of [[1920,1080],[2560,1440]]) for (const n of [1,8]) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    Object.assign(env, { W, H, S: 4, ctx });
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: H - 40, x1: 0, x2: W }, surfaces: [], occluders: [] }) });
    clock.reset(10000, 42);
    const put = (design, x) => Object.assign(makeCompanion(design, 4), { x: x * W, y: H - 40 });
    const me = put(cupid, 0.3), foes = Array.from({length:n}, (_,i) => put(duck, 0.85 - i * 0.1));
    cast.splice(0, cast.length, me, ...foes);
    let done = false;
    const task = move.ultra(startRun(me), foes, () => true).finally(() => { done = true; });
    const times = [];
    while (!done && times.length < 720) {
      await clock.step(1000 / 60);
      morph(me, clock.now());
      ctx.clearRect(0, 0, W, H);
      const start = ms();
      drawStage(clock.now()); drawStageFront(clock.now());
      times.push(ms() - start);
    }
    await task;
    const peak = Math.max(...times);
    results.push({ W, n, peak, frame: times.indexOf(peak), p99: times.sort((a,b) => a - b)[Math.floor(times.length * 0.99)] });
  }
  return results;
}
const server = await serve({ csp: "default-src 'self'", rewrite: path => path === '/preview/gallery.html' ? '<!doctype html><title>Timing</title>' : null });
const browser = await launchBrowser();
try {
  const page = await openTarget(browser.cdp);
  const loaded = new Promise(done => page.on(method => { if (method === 'Page.loadEventFired') done(); }));
  await page.send('Page.navigate', {url: server.base + '/preview/gallery.html'});
  await loaded;
  const { result, exceptionDetails } = await page.send('Runtime.evaluate', {expression:'(' + measure + ')()', awaitPromise:true, returnByValue:true});
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  console.log('Heart loop props in ms', JSON.stringify(result.value));
} finally { await browser.close(); server.close(); }
