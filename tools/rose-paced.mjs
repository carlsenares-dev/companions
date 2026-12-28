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
    const canvas = document.createElement('canvas');
    document.body.replaceChildren(canvas);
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
    // The party is on screen before the duel. Include the cost of starting
    // the move in its first frame and yield to Chrome between frames.
    for (let i=0;i<20;i++) {
      await new Promise(requestAnimationFrame);
      now += 16;
      ctx.clearRect(0,0,W,H);
      for (const c of party) { morph(c,now); drawCompanion(c,now); }
    }
    const began = now;
    let play;
    const samples = [];
    while (!done && now - began < 8000) {
      await new Promise(requestAnimationFrame);
      now += 16;
      const t = performance.now();
      if (!play) play = ability('roselance').together.play(startRun(p),startRun(a),targets,() => true).finally(() => done = true);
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
      const last = performance.now() - front;
      samples.push({total: ran + sky + last, at: now - began, ran, sky, front: last});
    }
    if (!done) throw Error('unfinished');
    await play;
    rows.push({W,H,n,frames:samples.length, first:samples[0], worst:samples.sort((a,b)=>b.total-a.total)[0], over:samples.filter(x=>x.total>=5)});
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
