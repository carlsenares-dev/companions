// Select a bad cell, then Delete. Snapshot the aim: a moving duelist can dodge the selection.
import { env, wait, animate, onPixel } from '../core.js';
import { setShape } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { props } from '../stage.js';
import { drawPill, unitOf } from './badge.js';
import * as fx from '../particles.js';
import { selection, GREEN, PALE } from './excelparts.js';

export default {
  label:'Delete cell', range:'far',
  async attack(g,mite) {
    const me=g.me,p=me.pose,s=me.s,dir=Math.sign(mite.x-me.x)||1;
    setShape(me,'normal','front');p.eyes=dir>0?'right':'left';
    await miteTo(g,mite,me.x+dir*25*s,350);
    const foe=mite.foe;
    // A duel's stand-in aims at the near side of the foe's middle, rather than its feet.
    const x=mite.x+(foe?dir*Math.max(0,foe.shape.bw/2-2)*foe.s:0);
    const y=mite.y+(foe?Math.max(0,(foe.shape.bh+foe.shape.leg)/2-2)*foe.s:0);
    const h=foe?(foe.shapes.normal.bh+foe.shapes.normal.leg+2)*foe.s:8*s;
    const half=foe?(foe.shapes.normal.bw/2+2)*foe.s:6*s;
    let open=0,cleared=false,fade=1;
    const cell={kind:'excelBadCell',owner:me,drawFront(){
      const ctx=env.ctx,u=unitOf(s),box={l:onPixel(x-half),t:onPixel(y-h),r:onPixel(x+half),b:onPixel(y+s)};
      // (Whoever hops out of it: the selection is as much smaller, so that it has nothing of that one.)
      if (foe?.bbox && mite.mode==='off') {
        const aside=Math.sign(foe.x-x)||dir,into=aside>0?box.r-foe.bbox.l+s:foe.bbox.r+s-box.l,by=onPixel(Math.min(half*0.7,Math.max(0,into)));
        if (aside>0) box.r-=by; else box.l+=by;
      }
      ctx.save();ctx.globalAlpha*=open*fade;
      ctx.fillStyle=cleared?PALE:'#DCF1E344';ctx.fillRect(box.l,box.t,box.r-box.l,box.b-box.t);
      selection(ctx,box,u,GREEN);
      drawPill(ctx,{x:onPixel((box.l+box.r)/2),y:y-h-2*s,u,color:cleared?GREEN:'#F9FFFB',edge:GREEN,icon:cleared?'check':'cross',ink:cleared?'#FFFFFF':GREEN});
      ctx.restore();
    }};
    props.add(cell);
    try {
      p.armR='reach';await animate(280,g,t=>{open=t;});await wait(450,g);
      p.armR='up';await wait(200,g);p.armR='hold';
      // Exactly one blow, with no grip or disappearance imposed on the stand-in first.
      killMite(mite);cleared=true;
      fx.burst(x,y-h/2,s,mite.colors||[GREEN,PALE],12,8,0,400);
      await wait(350,g);await animate(240,g,t=>{fade=1-t;});
    } finally {props.delete(cell);p.armR='side';p.eyes='center';}
  }
};
