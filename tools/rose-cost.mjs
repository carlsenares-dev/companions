import { serve, launchBrowser, openTarget } from '../web/test/harness.mjs';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
const source = readFileSync('engine/abilities/roselance.js');
console.log('ROSE BYTES', source.length, 'gzip', gzipSync(source).length);

async function measure() {
  const { useClock } = await import('/engine/clock.js');
  const { env, startRun } = await import('/engine/core.js');
  const { registerDesigns, loadAbilities, ability } = await import('/engine/abilities.js');
  const { makeCompanion, arrive, morph, snapShape, drawCompanion, cast } = await import('/engine/companion.js');
  const { drawStage, drawStageFront } = await import('/engine/stage.js');
  const { initWorld, FLOOR } = await import('/engine/world.js');
  const ids = ['aphrodite', 'ares', 'zeus', 'bit', 'byte', 'duck', 'terminal', 'clawd', 'chrome', 'cat'];
  const designs = Object.fromEntries(await Promise.all(ids.map(async id => [id, await (await fetch('/companions/' + id + '/design.json')).json()])));
  registerDesigns(designs);
  await loadAbilities(designs);
  const rows = [];
  let now = 0, queue = [];
  useClock({ now: () => now, frame: cb => queue.push(cb), later() {} });
  for (const [W, H, S] of [[1920,1080,4], [2560,1440,5]]) for (const n of [1,8]) {
    const trials = [];
    for (let trial = 0; trial < 3; trial++) {
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    Object.assign(env, { W, H, S, ctx });
    initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, floor: { x1: 0, x2: W, y: H-40 }, surfaces: [], occluders: [] }) });
    const party = ids.slice(0, n+2).map((id, i) => {
      const me = makeCompanion(designs[id], S);
      arrive(me, { ledge: FLOOR, dx: W * [.32,.23,.72,.05,.12,.43,.53,.62,.84,.94][i], rest: 'stand' });
      snapShape(me);
      return me;
    });
    cast.splice(0, cast.length, ...party);
    const [p, a, ...targets] = party;
    let done = false;
    const began = now;
    const play = ability('roselance').together.play(startRun(p),startRun(a),targets,() => true).finally(() => done = true);
    const samples = [];
    while (!done && now - began < 8000) {
      now += 16;
      const t = performance.now();
      for (const fn of queue.splice(0)) fn(now);
      for (let i=0;i<8;i++) await Promise.resolve();
      const ran = performance.now() - t;
      for (const c of party) morph(c,now);
      ctx.clearRect(0,0,W,H);
      const back = performance.now();
      drawStage(now);
      const sky = performance.now() - back;
      for (const c of party) drawCompanion(c,now);
      const front = performance.now();
      drawStageFront(now);
      samples.push([ran + sky + performance.now() - front,now-began]);
      if (samples.length % 24 === 0) await new Promise(resolve => setTimeout(resolve, 0));
    }
    await play;
    trials.push(samples);
    }
    const typical = trials[0].map(([,ms],i) => [trials.map(q => q[i][0]).sort((a,b) => a-b)[1],ms]);
    const worst = frames => frames.slice().sort((a,b) => b[0]-a[0])[0];
    rows.push({W,H,n,frames:typical.length,worst:trials.map(worst), worstMedian:worst(typical)});
  }
  return rows;
}

const server = await serve({csp:"default-src 'self'", rewrite: path => path === '/preview/gallery.html' ? '<!doctype html><title>Timing</title>' : null});
const browser = await launchBrowser();
try {
  const page = await openTarget(browser.cdp);
  const loaded = new Promise(resolve => page.on(m => { if (m === 'Page.loadEventFired') resolve(); }));
  await page.send('Page.navigate', {url: server.base+'/preview/gallery.html'});
  await loaded;
  const {result,exceptionDetails} = await page.send('Runtime.evaluate', {expression:'('+measure.toString()+')()',awaitPromise:true,returnByValue:true});
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  console.log('ROSE ATTACK TIMES',JSON.stringify(result.value));
} finally { await browser.close(); server.close(); }
