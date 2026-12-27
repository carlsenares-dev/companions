import { serve, launchBrowser, openTarget } from '../web/test/harness.mjs';

async function measure() {
  const { useClock } = await import('/engine/clock.js');
  const { env, startRun } = await import('/engine/core.js');
  const { initWorld, FLOOR } = await import('/engine/world.js');
  const { cast, makeCompanion, arrive, drawCompanion } = await import('/engine/companion.js');
  const { loadAbilities, ability } = await import('/engine/abilities.js');
  const { drawStage, drawStageFront } = await import('/engine/stage.js');
  const ids = ['bit','byte','ares','cat','clawd','duck','bee','zeus','spark','terminal'];
  const designs = {};
  for (const id of ids) designs[id] = await (await fetch('/companions/'+id+'/design.json')).json();
  await loadAbilities(designs);
  const out = [];
  for (const [W,H] of [[1920,1080],[2560,1440]]) for (const count of [1,8]) {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    Object.assign(env, { W,H,ctx,S:5 });
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { y: H-40, x1: 0, x2: W }, surfaces: [], occluders: [] }) });
    let now = 100000;
    const frames = [];
    useClock({ now: () => now, frame: cb => frames.push(cb) });
    const data = [], stage = [], effect = [], spikes = [];
    for (let pass = 0; pass < 3; pass++) {
      cast.length = 0;
      for (const [i,id] of ids.slice(0,count+2).entries()) {
        const me = makeCompanion(designs[id], 5);
        arrive(me, { ledge: FLOOR, dx: W*[.28,.14,.71,.05,.38,.45,.53,.60,.82,.93][i], rest: 'stand' });
        cast.push(me);
        drawCompanion(me,now);
      }
      const [bit,byte,...targets] = cast;
      // The characters have already been on screen in a fight before the attack begins.
      for (let i = 0; i < 30; i++) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        now += 16;
        ctx.clearRect(0,0,W,H);
        drawStage(now);
        for (const me of cast) drawCompanion(me,now);
        drawStageFront(now);
      }
      const run = ability('overflow').together.play(startRun(bit),startRun(byte),targets,() => true);
      const samples = [];
      for (let t = 0; t < 6800; t += 16) {
        await new Promise(resolve => requestAnimationFrame(resolve));
        now += 16;
        ctx.clearRect(0,0,W,H);
        const start = performance.now();
        for (const cb of frames.splice(0)) cb(now);
        await Promise.resolve();
        await Promise.resolve();
        const moved = performance.now();
        drawStage(now);
        const drawn = performance.now();
        for (const me of cast) drawCompanion(me,now);
        drawStageFront(now);
        const end = performance.now();
        samples.push(end-start);
        stage.push(drawn-moved);
        effect.push(drawn-start);
        if (end-start >= 5) spikes.push({ pass,t,move:moved-start,stage:drawn-moved,cast:end-drawn });
      }
      await run;
      data.push(samples);
    }
    const sorted = data.flat().sort((a,b) => a-b);
    const slowest = Math.max(...data[0].map((x,i) => Math.min(...data.map(row => row[i]))));
    out.push({ W,H,count, worst: sorted.at(-1), worstStage:Math.max(...stage), worstEffect:Math.max(...effect), p99: sorted[Math.floor(sorted.length*.99)], slowestRepeated: slowest, spikes });
  }
  return out;
}
const server = await serve({ csp: "default-src 'self'", rewrite: path => path === '/preview/gallery.html' ? '<!doctype html><body></body>' : null });
const browser = await launchBrowser();
try {
  const page = await openTarget(browser.cdp);
  const loaded = new Promise(resolve => page.on(method => { if (method === 'Page.loadEventFired') resolve(); }));
  await page.send('Page.navigate',{ url: server.base+'/preview/gallery.html' });
  await loaded;
  const r = await page.send('Runtime.evaluate',{ expression: '('+measure.toString()+')()', awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception.description);
  console.log(JSON.stringify(r.result.value));
  await page.close();
} finally { await browser.close(); server.close(); }
