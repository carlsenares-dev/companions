import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';

async function measure() {
  const { loadDesigns } = await import('/engine/designs.js');
  const { env, startRun } = await import('/engine/core.js');
  const { useClock } = await import('/engine/clock.js');
  const { makeCompanion, arrive, morph, snapShape, drawCompanion, cast } = await import('/engine/companion.js');
  const { initWorld, FLOOR } = await import('/engine/world.js');
  const { props, drawStage, drawStageFront } = await import('/engine/stage.js');
  const { clear, draw } = await import('/engine/particles.js');
  const { ability } = await import('/engine/abilities.js');
  const { randomFrom } = await import('/preview/gallery/random.js');
  const designs = await loadDesigns(['artemis', 'terminal', 'clawd', 'duck']);
  const results = [];
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(resolve));
  for (const [W, H, S] of [[1920, 1080, 4], [2560, 1440, 5]]) for (const count of [1, 8]) {
    Math.random = randomFrom(121);
    let now = 0, frames = [], timers = [];
    const drawing = [], work = [];
    useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms = 0) => timers.push({ cb, at: now + ms }) });
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    document.body.replaceChildren(canvas);
    Object.assign(env, { W, H, S, ctx: canvas.getContext('2d') });
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: H - 48, x1: 0, x2: W }, surfaces: [], occluders: [] }) });
    props.clear(); clear();
    const stand = (id, x) => {
      const me = makeCompanion(designs[id], S);
      arrive(me, { ledge: FLOOR, dx: x * W, rest: 'stand' }); snapShape(me);
      return me;
    };
    const me = stand('artemis', 0.19), foes = Array.from({ length: count }, (_, i) => stand(['terminal', 'clawd', 'duck'][i % 3], i ? 0.08 + 0.12 * i : 0.78));
    cast.splice(0, cast.length, me, ...foes);
    const paint = () => {
      env.ctx.clearRect(0, 0, W, H);
      drawStage(now);
      for (const actor of cast) { morph(actor, now); drawCompanion(actor, now); }
      drawStageFront(now); draw(now);
    };
    // The desktop has already been painted before the duel.
    for (let i = 0; i < 10; i++) { await nextFrame(); now += 16; paint(); }
    const began = now;
    let over = false, failure;
    ability('moonbow').ultra(startRun(me), foes, () => true).then(() => { over = true; }, error => { over = true; failure = String(error); });
    let warmup = 0;
    while (!over && now < 15000) {
      await nextFrame();
      now += 16;
      const start = performance.now();
      const due = timers.filter(t => t.at <= now);
      timers = timers.filter(t => t.at > now);
      for (const t of due) t.cb();
      const waiting = frames; frames = [];
      for (const cb of waiting) cb(now);
      for (let i = 0; i < 12; i++) await Promise.resolve();
      const beforeDraw = performance.now();
      if (now - began <= 1000) warmup = Math.max(warmup, beforeDraw - start);
      paint();
      const done = performance.now();
      drawing.push(done - beforeDraw);
      work.push(done - start);
    }
    if (!over || failure) throw new Error(failure ?? 'The hunt did not finish');
    drawing.sort((a, b) => a - b);
    const first = work[0], slow = work.filter(ms => ms >= 5).length;
    work.sort((a, b) => a - b);
    results.push({ W, H, count, frames: work.length, first, warmup, max: work.at(-1), slow, maxDraw: drawing.at(-1), p95: work[Math.floor(work.length * 0.95)] });
  }
  useClock(null);
  return results;
}

const page = '/preview/gallery.html';
const server = await serve({ csp: "default-src 'self'", rewrite: path => path === page ? '<!doctype html><title>Canvas timings</title>' : null });
try {
  const { cdp, close } = await launchBrowser();
  try {
    const target = await openTarget(cdp);
    const loaded = new Promise(resolve => target.on(method => { if (method === 'Page.loadEventFired') resolve(); }));
    await target.send('Page.navigate', { url: server.base + page });
    await loaded;
    const { result, exceptionDetails } = await target.send('Runtime.evaluate', { expression: `(${measure.toString()})()`, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    for (const row of result.value) console.log(JSON.stringify(row));
  } finally { await close(); }
} finally { server.close(); }
