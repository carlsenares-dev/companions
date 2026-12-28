import { serve, launchBrowser, openTarget } from '../web/test/harness.mjs';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const source = readFileSync('engine/abilities/eclipse.js');
console.log('SIZE', source.length, gzipSync(source).length);

async function measure() {
  const { loadDesigns } = await import('/engine/designs.js');
  const { env, startRun } = await import('/engine/core.js');
  const { useClock } = await import('/engine/clock.js');
  const { initWorld } = await import('/engine/world.js');
  const { cast, makeCompanion, morph, drawCompanion } = await import('/engine/companion.js');
  const { drawStage, drawStageFront } = await import('/engine/stage.js');
  const { ability } = await import('/engine/abilities.js');
  const designs = await loadDesigns(['apollo', 'artemis', 'terminal', 'duck', 'bit']);
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const sheet = document.createElement('canvas'), small = sheet.getContext('2d');
  sheet.width = 4 * 446; sheet.height = 4 * 274;
  small.imageSmoothingQuality = 'high';
  const results = [];
  let now = 0;
  for (const [W, H, S] of [[760, 480, 3], [1920, 1080, 4], [2560, 1440, 5]]) for (const count of [1, 8]) {
    const high = count === 8;
    const floor = H - 25, y = high ? H * .27 : floor;
    canvas.width = W; canvas.height = H;
    Object.assign(env, { W, H, S, ctx });
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: floor, x1: 0, x2: W }, surfaces: [], occluders: [] }) });
    const add = (id, x, y) => Object.assign(makeCompanion(designs[id], S), { x, y });
    const a = add('apollo', W * .34, y), b = add('artemis', W * .66, y);
    const list = Array.from({ length: count }, (_, i) => i ? add(i % 2 ? 'duck' : 'bit', W * (i / 8), floor) : add('terminal', W / 2, y));
    cast.splice(0, cast.length, a, b, ...list);
    const frames = [];
    useClock({ now: () => now, frame: cb => frames.push(cb) });
    const times = [];
    for (let pass = 0; pass < 3; pass++) {
      let done = false;
      const run = ability('eclipse').together.play(startRun(a), startRun(b), list, () => true).finally(() => done = true);
      const picks = [1000, 2150, 2800, 3260, 3620, 3990, 4140, 4520];
      for (let ms = 0; !done && ms < 8500; ms += 20) {
        await new Promise(resolve => setTimeout(resolve, 10));
        now += 20;
        ctx.fillStyle = high ? '#161525' : '#ffffff'; ctx.fillRect(0, 0, W, H);
        ctx.getImageData(0, 0, 1, 1);
        const t0 = performance.now();
        for (const cb of frames.splice(0)) cb(now);
        await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
        const t1 = performance.now();
        drawStage(now);
        const t2 = performance.now();
        ctx.getImageData(0, 0, 1, 1);
        const paint = performance.now() - t0;
        for (const me of cast) { morph(me, now); drawCompanion(me, now); }
        const t3 = performance.now();
        drawStageFront(now);
        const dt = t2 - t0 + performance.now() - t3;
        ctx.getImageData(0, 0, 1, 1);
        if (pass) times.push({ ms, dt, paint, update: t1 - t0 });
        if (pass === 2 && ((W === 760 && !high) || (W === 2560 && high)) && picks.length && ms + 20 >= picks[0]) {
          const i = 8 - picks.length + (high ? 8 : 0); picks.shift();
          small.drawImage(canvas, i % 4 * 446, Math.floor(i / 4) * 274, 440, 268);
        }
      }
      await run;
    }
    times.sort((a,b) => b.dt - a.dt);
    const worst = times[0], p99 = times[Math.floor(times.length / 100)].dt;
    times.sort((a,b) => b.paint - a.paint);
    results.push({ W, H, count, worst, p99, paintWorst: times[0], paint99: times[5].paint, paint50: times[times.length >> 1].paint });
  }
  return { results, picture: sheet.toDataURL().split(',')[1] };
}
const server = await serve({ csp: "default-src 'self'", rewrite: path => path === '/preview/gallery.html' ? '<!doctype html><title>Timing</title>' : null });
const browser = await launchBrowser({ more: ['--force-device-scale-factor=1'] });
try {
  const tab = await openTarget(browser.cdp);
  await tab.send('Page.navigate', { url: server.base + '/preview/gallery.html' });
  await new Promise(resolve => setTimeout(resolve, 600));
  const result = await tab.send('Runtime.evaluate', { expression: '(' + measure.toString() + ')()', awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
  const { results, picture } = result.result.value;
  for (const row of results) console.log('COST', JSON.stringify(row));
  console.log('PICTURE eclipse-canvas.png');
  for (const line of picture.match(/.{1,2000}/g)) console.log('P:' + line);
} finally { await browser.close(); server.close(); }
