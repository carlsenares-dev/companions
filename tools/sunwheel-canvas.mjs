import { serve, launchBrowser, openTarget } from '../web/test/harness.mjs';

async function measure() {
  const { loadDesigns } = await import('/engine/designs.js');
  const { env, startRun } = await import('/engine/core.js');
  const { useClock } = await import('/engine/clock.js');
  const { initWorld, FLOOR } = await import('/engine/world.js');
  const { cast, makeCompanion, morph, drawCompanion, arrive } = await import('/engine/companion.js');
  const { drawStage, drawStageFront, props } = await import('/engine/stage.js');
  const { duel, duelOn } = await import('/engine/fights.js');
  const { ability } = await import('/engine/abilities.js');
  const fx = await import('/engine/particles.js');
  const designs = await loadDesigns(['apollo', 'terminal', 'duck', 'bit']);
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const sheet = document.createElement('canvas'), out = sheet.getContext('2d');
  sheet.width = 6 * 250; sheet.height = 4 * 180;
  const results = [];
  let now = 0, squares = 0;
  const rect = ctx.fillRect.bind(ctx);
  ctx.fillRect = (...args) => { squares++; rect(...args); };
  for (const [W, H, S] of [[1920,1080,4], [2560,1440,5], [960,540,5]]) for (const n of [1,8]) {
    const floor = H - 24, fight = W === 960, evil = fight && n === 8;
    canvas.width = W; canvas.height = H;
    Object.assign(env, { W, H, S, ctx, unit: 1, MIN_S: 1, MAX_S: 8 });
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: floor, x1: 0, x2: W }, surfaces: [], occluders: [] }) });
    const add = (id, x) => {
      const me = makeCompanion(designs[id], S);
      arrive(me, { ledge: FLOOR, dx: x, rest: 'stand' });
      return me;
    };
    const a = add('apollo', W * .3), b = add('bit', W * .65);
    const list = fight || n === 1 ? [b] : Array.from({ length: n }, (_, i) => add(['terminal', 'duck', 'bit'][i%3], W * (i + .5)/8));
    cast.splice(0, cast.length, a, ...list);
    const frames = [], timers = [];
    useClock({ now: () => now, frame: cb => frames.push(cb), later: (cb, ms = 0) => timers.push({ cb, at: now + ms }) });
    if (evil) b.evil = { until: Infinity, chased: new Set() };
    const times = [];
    let done = false, hit, max = 0, seated = false, popped = false, roll = 0;
    const run = (fight ? duel(startRun(a), startRun(b), { shown: true, hits: [1, 9] }) : ability('sunwheel').ultra(startRun(a), list, () => true)).finally(() => done = true);
    const D = duelOn();
    if (fight) D.f.get(a).stands = true;
    const picks = [0, 240, 380, 440, 520, 600, 740, 1000, 1450, 1850, 2000, 2190];
    for (let ms = 0; !done && ms < 30000; ms += 20) {
      now += 20;
      ctx.fillStyle = '#ece5df'; rect(0, 0, W, H);
      ctx.getImageData(0, 0, 1, 1);
      squares = 0;
      const t0 = performance.now();
      for (const timer of timers.filter(e => e.at <= now)) { timers.splice(timers.indexOf(timer), 1); timer.cb(); }
      for (const cb of frames.splice(0)) cb(now);
      for (let i = 0; i < 20; i++) await Promise.resolve();
      for (const me of cast) morph(me, now);
      if (fight) D.apart(now);
      drawStage(now);
      const back = performance.now() - t0;
      for (const me of cast) drawCompanion(me, now);
      const t1 = performance.now();
      drawStageFront(now);
      const dt = performance.now() - t1 + back;
      fx.draw(now);
      ctx.getImageData(0, 0, 1, 1);
      times.push({ ms, dt, total: performance.now() - t0 });
      max = Math.max(max, squares);
      if (fight && D.ultra?.struck.has(b)) {
        hit ??= now;
        roll = Math.max(roll, Math.abs(b.rot));
        seated ||= b.pose.sit && D.f.get(b).down;
        popped ||= b.alpha === 0;
        if (picks.length && now - hit >= picks[0]) {
          const i = 12 - picks.length + (evil ? 12 : 0); picks.shift();
          const x = b.alpha ? b.x : [...props].find(o => o.kind === 'sunwheel')?.list[0].x ?? b.x;
          out.drawImage(canvas, x - 125, floor - 159, 250, 180, i%6*250, Math.floor(i/6)*180, 250, 180);
        }
      }
    }
    if (!done) throw new Error('did not finish');
    await run;
    const stats = field => {
      const all = times.map(t => t[field]).sort((a,b) => a-b);
      return [0.5, 0.99, 1].map(q => all[Math.floor((all.length-1)*q)]);
    };
    results.push(fight ? { evil, hit, seated, popped, roll, back: b.alpha, left: !!b.evil, picks } :
      { W, H, n, max, dt: stats('dt'), total: stats('total') });
    props.clear(); fx.clear();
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
  console.log('PICTURE sunwheel-duels.png');
  for (const line of picture.match(/.{1,2000}/g)) console.log('P:' + line);
} finally { await browser.close(); server.close(); }
