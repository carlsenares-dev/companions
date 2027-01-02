// Saves, closes the workbook flat and sleeps. The rigid body turns as one piece.
import { napTint, endDrawing } from './temporary.js';
import { wait, animate, lerp, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { drawPill, unitOf } from './badge.js';
import { groundLift } from './roll.js';
import { dim } from './sleepmode.js';
import { env } from '../core.js';
import { GREEN } from './excelparts.js';
const naps=new WeakMap();
const turn=(g,from,to,ms)=>animate(ms,g,t=>{const me=g.me;me.rot=lerp(from,to,easeInOut(t));me.jump=groundLift(me,me.rot)*me.s;});

export default {
  label:'Save and close',
  sleep: {
    cutShort: endDrawing,
    async fallAsleep(g){
      const me=g.me,p=me.pose;
      setShape(me,'normal','front');p.sit=false;p.armL=p.armR='side';p.eyes='closed';me.rotAround='center';
      const nap={kind:'excelSaved',redraw:'still',owner:me,level:0,saved:true,drawFront(){if(nap.saved)drawPill(env.ctx,{x:me.x,y:(me.bbox?.t??me.y-12*me.s)-me.s,u:unitOf(me.s),color:GREEN,icon:'check'});}};
      naps.set(me,nap);props.add(nap);napTint(me, c=>props.has(nap)?dim(c,nap.level):c);
      p.armR='hold';await wait(650,g);p.armR='side';nap.saved=false;
      await turn(g,0,Math.PI/2,550);
      await animate(300,g,t=>{nap.level=t;});
    },
    zeds:me=>({x:me.x+4*me.s,y:(me.bbox?.t??me.y-12*me.s)+2*me.s}),
    async wakeUp(g){
      const me=g.me,nap=naps.get(me);
      if(nap)await animate(200,g,t=>{nap.level=1-t;});
      await turn(g,me.rot,0,420);me.rot=0;me.jump=0;me.rotAround='feet';endDrawing(me);
      if(nap)props.delete(nap);naps.delete(me);me.pose.eyes='wide';await wait(180,g);
    }
  }
};
