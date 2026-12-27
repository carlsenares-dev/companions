// Draw Night Watch in a real canvas and time the prop, including first use.
import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';
async function measure() {
  const { env, startRun } = await import('/engine/core.js');
  const { registerDesigns, loadAbilities, ability } = await import('/engine/abilities.js');
  const { useClock } = await import('/engine/clock.js');
  const { makeCompanion, arrive, cast, drawCompanion, morph } = await import('/engine/companion.js');
  const { FLOOR, initWorld } = await import('/engine/world.js');
  const { drawStage, drawStageFront } = await import('/engine/stage.js');
  const designs = {};
  for (const id of ['athena','duck','terminal','clawd']) designs[id] = await (await fetch('/companions/' + id + '/design.json')).json();
  registerDesigns(designs); await loadAbilities(designs);
  const out = [], work = document.createElement('canvas'), ctx = work.getContext('2d');
  for (const W of [1920,2560]) for (const n of [1,8]) {
    const H = W * 9 / 16, S = 4;
    Object.assign(work,{width:W,height:H});
    Object.assign(env,{W,H,S,ctx});
    const frames = [], costs = [];
    let now = 0, done = false;
    useClock({now:()=>now, frame:cb=>frames.push(cb)});
    initWorld({snapshot:()=>({viewport:{width:W,height:H},floor:{y:H-40,x1:0,x2:W},surfaces:[],occluders:[]})});
    cast.length = 0;
    for (let i=0;i<=n;i++) {
      const o=makeCompanion(designs[i?['duck','terminal','clawd'][i%3]:'athena'],S);
      arrive(o,{ledge:FLOOR,dx:W*(i?i===1?0.76:i*0.1:0.31),rest:'stand'}); cast.push(o);
    }
    const cold=performance.now();
    ctx.clearRect(0,0,W,H);
    for (const o of cast) drawCompanion(o,now);
    const init=performance.now()-cold;
    await new Promise(resolve=>requestAnimationFrame(resolve));
    const play = ability('owlfall').ultra(startRun(cast[0]),cast.slice(1),()=>{}).then(()=>{done=true;});
    while (!done && now<11000) {
      now+=32;
      for(const f of frames.splice(0)) f(now);
      for(let i=0;i<8;i++) await Promise.resolve();
      ctx.clearRect(0,0,W,H);
      const a=performance.now();
      drawStage(now);
      const b=performance.now();
      for(const o of cast) { morph(o, now); drawCompanion(o,now); }
      const c=performance.now();
      drawStageFront(now);
      costs.push([performance.now()-c+b-a,now]);
      if(now%512===0) await new Promise(resolve=>requestAnimationFrame(resolve));
    }
    await play;
    costs.sort((a,b)=>a[0]-b[0]);
    out.push({W,n, init, peak:costs.at(-1), p99:costs[Math.floor(costs.length*0.99)]});
  }
  return out;
}
const server=await serve({csp:"default-src 'self' 'unsafe-inline' data: blob:"}), browser=await launchBrowser({});
try {
  const page=await openTarget(browser.cdp);
  const loaded=new Promise(done=>page.on(method=>{if(method==='Page.loadEventFired')done();}));
  await page.send('Page.navigate',{url:server.base+'/companions/index.json'});
  await loaded;
  const {result,exceptionDetails}=await page.send('Runtime.evaluate',{expression:'('+measure.toString()+')()',awaitPromise:true,returnByValue:true});
  if(exceptionDetails)throw Error(exceptionDetails.exception?.description??exceptionDetails.text);
  console.log('Draw costs',JSON.stringify(result.value));
} finally { await browser.close(); server.close(); }
