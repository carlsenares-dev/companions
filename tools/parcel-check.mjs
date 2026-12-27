// Measure the canvas work on the same scenes at two screen sizes.
import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

async function measure() {
  const { env, startRun } = await import('/engine/core.js');
  const { useClock } = await import('/engine/clock.js');
  const { cast, makeCompanion, arrive, morph, drawCompanion } = await import('/engine/companion.js');
  const { drawStage, drawStageFront } = await import('/engine/stage.js');
  const { initWorld, FLOOR } = await import('/engine/world.js');
  const { loadDesigns } = await import('/engine/designs.js');
  const { default: move } = await import('/engine/abilities/express.js');
  const ids = ['hermes','terminal','clawd','duck','bit','ghost','fox','cat','cerberus'];
  const ds = await loadDesigns(ids);
  const stats = [];
  let now = 100000;
  const frames = [];
  useClock({ now: () => now, frame: cb => frames.push(cb) });
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  for (const [W,H] of [[1920,1080],[2560,1440]]) for (const n of [1,8]) {
    canvas.width = W; canvas.height = H;
    Object.assign(env,{W,H,S:4,ctx});
    initWorld({ snapshot: () => ({viewport:{width:W,height:H},floor:{x1:0,x2:W,y:H-10},surfaces:[],occluders:[]}) });
    const times = [];
    for (let pass = 0; pass < 2; pass++) {
      cast.length = 0;
      for (const [i,id] of ids.slice(0,n+1).entries()) {
        const c = makeCompanion(ds[id],4);
        arrive(c,{ledge:FLOOR,dx:W*(i+1)/(n+2),rest:'stand'}); cast.push(c);
      }
      const [me,...others] = cast;
      let done = false;
      const task = move.ultra(startRun(me),others,()=>true).finally(()=>{done=true;});
      for (let k=0;!done && k<400;k++) {
        now += 32;
        for (const cb of frames.splice(0)) cb(now);
        await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
        const from = performance.now();
        ctx.clearRect(0,0,W,H);
        drawStage(now);
        for (const c of cast) { morph(c,now); drawCompanion(c,now); }
        drawStageFront(now);
        if (pass) times.push(performance.now()-from);
      }
      await task;
    }
    times.sort((a,b)=>a-b);
    stats.push({W,H,n,p95:times[Math.floor(times.length*0.95)],worst:times.at(-1)});
  }
  return stats;
}
const run = args => {
  const {status} = spawnSync(process.execPath,args,{stdio:'inherit'});
  if (status !== 0) throw new Error('Failed: '+args.join(' '));
};
run(['tools/stills.mjs','--only','hermes']);
run(['tools/stills.mjs','--check','--only','hermes']);
for (const name of ['stills.json','stills.png']) {
  console.log('PICTURE '+name);
  for (const line of readFileSync('companions/hermes/'+name).toString('base64').match(/.{1,2000}/g)) console.log('P:'+line);
}
const server = await serve({csp:"default-src 'self' 'unsafe-inline' data: blob:"}), browser = await launchBrowser({});
try {
  const page = await openTarget(browser.cdp);
  const loaded = new Promise(done=>page.on(method=>{if(method==='Page.loadEventFired')done();}));
  await page.send('Page.navigate',{url:server.base+'/companions/hermes/design.json'});
  await loaded;
  const { result, exceptionDetails } = await page.send('Runtime.evaluate',{expression:'('+measure.toString()+')()',awaitPromise:true,returnByValue:true});
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description || exceptionDetails.text);
  console.log('FRAME TIMES '+JSON.stringify(result.value));
} finally { await browser.close(); server.close(); }
