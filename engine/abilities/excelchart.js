// Office colleagues compare heights; Clippy jumps, so its column shoots up for a moment.
import { clockNow } from '../clock.js';
import { wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { standHere, hooks, lookAround } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { drawCopy } from './superposition.js';
import { worksheet, excelText, GRID } from './excelparts.js';

const AGAIN=3*60000;

export function column(box, x, base, h, color = '#21A366', shine = '#61CF91') {
  box(x-3,base-h,7,h,color); box(x-3,base-h,2,h,shine);
}

async function chart(g, friend=null) {
  const E=g.me, F=friend?.me, p=E.pose;
  standHere(E); setShape(E,'normal','front');
  if(F) {standHere(F); setShape(F,'normal','front');}
  let rise=0, extra=0;
  const members=F?[E,F]:[E], heights=members.map(o=>o.shapes.normal.bh+o.shapes.normal.leg);
  const sheet=worksheet(E,{w:36,h:34,draw({ctx,u,box,now}){
    for(let i=0;i<4;i++)box(2,6+i*5,32,1,GRID);
    for(let i=0;i<members.length;i++) {
      const x=F?8+i*17:18, h=Math.round((heights[i]*0.45+(i?extra:0))*rise), color=i?'#9999CC':'#21A366';
      column(box,x,25,h,color,i?'#CCCCFF':'#61CF91');
      excelText(ctx,String(heights[i]+Math.round(i?extra*2:0)),(x-3)*u,(19-h)*u,u,color);
      drawCopy(members[i],now,{x:x*u,y:33*u,s:Math.max(1,Math.round(u*0.42)),pose:{sit:false,armL:'side',armR:'side',eyes:'center'},shape:members[i].shapes.normal});
    }
    box(2,25,32,1,'#7A9B87');
  }});
  try {
    p.eyes='up'; p.armR='reach';
    if(F) F.pose.eyes=F.x>E.x?'left':'right';
    await animate(260,g,t=>{sheet.open=t;});
    await animate(800,g,t=>{rise=t;}); await wait(650,g);
    if(F) {
      F.pose.armL=F.pose.armR='up';
      await animate(800,friend,t=>{F.jump=6*F.s*Math.sin(Math.PI*t);extra=8*Math.sin(Math.PI*t);});
      F.jump=0; extra=0;
      p.armL='head'; F.pose.eyes='closed';
      fx.heart(F.x,F.y-20*F.s,F.s);
    } else {p.armL='head'; await wait(600,g);}
    await wait(950,g); await animate(240,g,t=>{sheet.alpha=1-t;});
  } finally {
    props.delete(sheet); p.armL=p.armR='side'; p.eyes='center';
    if(F) {F.jump=0; F.pose.armL=F.pose.armR='side'; F.pose.eyes='center';}
  }
}

export async function chartWith(gE,gF) {
  const E=gE.me,F=gF.me;
  standHere(E); standHere(F);
  if(!E.anchor) return;
  const spot=beside(E,Math.sign(F.x-E.x)||1);
  if(!spot) return;
  await travelTo(spot,gF,'walk');
  if(!sameSurface(E,F)) return;
  await chart(gE,gF);
}

export default {
  label: 'Makes chart', partners:['clippy'],
  size: 'medium',
  async idle(g) {
    const me=g.me;
    const due=!me.idle||clockNow()-(me.excelChartAt??-Infinity)>AGAIN*gatherings().wait;
    const friend=due&&!g.together?await friendNow(g,'clippy'):null;
    if(friend&&hooks.playWith?.(me,[friend],([a,b])=>chartWith(a,b))) {me.excelChartAt=clockNow();return;}
    if(due) await chart(g); else await lookAround(g);
  }
};
