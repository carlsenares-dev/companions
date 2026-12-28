import { serve, launchBrowser, openTarget, sleep } from '../web/test/harness.mjs';
import { spawnSync } from 'node:child_process';
const server = await serve({ csp: "default-src 'self'" }), browser = await launchBrowser();
async function measure() {
  const [clock, core, world, stage, fx, comp, abilities] = await Promise.all(['clock','core','world','stage','particles','companion','abilities'].map(n=>import('/engine/'+n+'.js')));
  const ids = ['clawd','bit','duck','chrome','terminal','cerberus','ghost','ferris','cat'];
  const ds = Object.fromEntries(await Promise.all(ids.map(async id => [id,await (await fetch('/companions/'+id+'/design.json')).json()])));
  abilities.registerDesigns(ds);
  const rows = [];
  for (const name of ['ultracode','ultrathink']) {
    const move = (await import('/engine/abilities/'+name+'.js')).default;
    for (const [W,H,S] of [[1920,1080,4],[2560,1440,5]]) for (const count of [1,8]) {
      const canvas = Object.assign(document.createElement('canvas'),{width:W,height:H}), ctx = canvas.getContext('2d');
      Object.assign(core.env,{W,H,S,ctx,unit:1,dpr:1,MIN_S:1,MAX_S:8});
      world.initWorld({snapshot:()=>({viewport:{width:W,height:H},floor:{y:H-6,x1:0,x2:W},surfaces:[],occluders:[]})});
      let now=1000, done=false, error;
      const frames=[], timers=[], samples=[];
      clock.useClock({now:()=>now, frame:cb=>frames.push(cb), later:(cb,ms=0)=>timers.push({cb,at:now+ms})});
      stage.props.clear(); fx.clear();
      const cast = ids.slice(0,count+1).map((id,i)=>{
        const me=comp.makeCompanion(ds[id],S);
        comp.arrive(me,{ledge:world.FLOOR,dx:W*(!i?0.36:count===1?0.75:(i-0.5)/8),rest:'stand'}); comp.snapShape(me);
        return me;
      });
      comp.cast.splice(0,comp.cast.length,...cast);
      const draw = ()=>{ctx.clearRect(0,0,W,H); stage.drawStage(now); for(const me of cast) comp.drawCompanion(me,now); stage.drawStageFront(now); fx.draw(now);};
      draw();
      for(let i=0;!done && i<900;i++){
        const start=performance.now();
        if (!i) move.ultra(core.startRun(cast[0]),cast.slice(1),()=>true).then(()=>done=true,e=>{error=e;done=true;});
        now+=16;
        for(const t of timers.filter(t=>t.at<=now)){timers.splice(timers.indexOf(t),1);t.cb();}
        for(const cb of frames.splice(0)) cb(now);
        for(let j=0;j<12;j++) await Promise.resolve();
        for(const me of cast) comp.morph(me,now);
        draw();
        samples.push(performance.now()-start);
        if(i%30===0) await new Promise(r=>setTimeout(r,0));
      }
      if(error||!done) throw error||Error('did not finish');
      const peak = samples.indexOf(Math.max(...samples));
        samples.sort((a,b)=>a-b);
      rows.push({name,W,count,peak,frames:samples.length,median:samples[Math.floor(samples.length/2)],p99:samples[Math.floor(samples.length*.99)],max:samples.at(-1)});
    }
  }
  return rows;
}
try {
  const page=await openTarget(browser.cdp);
  await page.send('Page.navigate',{url:server.base+'/companions/clawd/design.json'});
  await sleep(600);
  for (let pass = 0; pass < 2; pass++) {
  const r=await page.send('Runtime.evaluate',{expression:'('+measure.toString()+')()',awaitPromise:true,returnByValue:true});
  if(r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
  console.table(r.result.value);
  }
} finally { await browser.close(); server.close(); }
for (const args of [['tools/fights/times.mjs','clawd'],['tools/stills.mjs','--only','clawd'],['tools/stills.mjs','--check','--only','clawd']]) {
  if(spawnSync(process.execPath,args,{stdio:'inherit'}).status) process.exitCode=1;
}
spawnSync('git',['hash-object','companions/clawd/stills.json','companions/clawd/stills.png'],{stdio:'inherit'});
