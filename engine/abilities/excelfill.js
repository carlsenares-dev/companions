// The fill handle drags a selection to the new cell, leaving faint auto-filled copies.
import { env, wait, animate, lerp, easeInOut } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { copiesProp } from './superposition.js';
import { selection, GREEN, PALE } from './excelparts.js';

export default {
  label: 'Drags cells',
  size: 'big',
  async travel(spot,g) {
    const me=g.me,p=me.pose,s0=me.s,x0=me.x,y0=me.y;
    let end=spotPoint(me,spot); if(!end)return;
    const s1=spotScale(me,spot),dir=Math.sign(end.x-x0)||1;
    const at=t=>({x:lerp(x0,end.x,easeInOut(t)),y:lerp(y0,end.y,easeInOut(t))-Math.sin(Math.PI*t)*12*s0});
    let progress=0,open=0,fade=1;
    const {bw,bh,leg}=me.shapes.normal,half=bw/2+1;
    const box=()=>({l:me.x-half*me.s,t:me.y-(bh+leg+1)*me.s,r:me.x+half*me.s,b:me.y+me.s});
    const fill={kind:'excelFillHandle',owner:me,drawFront(){
      if(!open)return;
      selectionContext(box(),me.s,open*fade);
    }};
    // Separate drawing helper keeps the body completely untouched by the selection.
    const ghosts=copiesProp(me,()=>[0.2,0.4,0.6,0.8].filter(t=>t<progress-0.05).map(t=>({...at(t),s:s0,alpha:0.24*fade,pose:{eyes:'closed',armL:'side',armR:'side'}})));
    props.add(fill);
    try {
      p.eyes=dir>0?'right':'left'; p.armR='reach';
      await animate(250,g,t=>{open=t;}); await wait(180,g);
      setShape(me,'side','side',dir);
      await animate(1700,g,t=>{
        end=spotPoint(me,spot)||end; progress=t; const q=at(t);
        me.x=q.x;me.y=q.y;me.s=Math.round(lerp(s0,s1,t));
      });
      setShape(me,'normal','front');
      fx.star(me.x+half*me.s,me.y,450);
      await wait(200,g); await animate(300,g,t=>{fade=1-t;});
    } finally {props.delete(fill);props.delete(ghosts);p.armR='side';p.eyes='center';}
  }
};

function selectionContext(box,s,alpha) {
  const ctx=env.ctx;ctx.save();ctx.globalAlpha*=alpha;
  ctx.fillStyle=PALE;ctx.globalAlpha*=0.13;ctx.fillRect(box.l,box.t,box.r-box.l,box.b-box.t);ctx.globalAlpha=alpha;
  selection(ctx,box,Math.max(1,Math.round(s*0.5)),GREEN);
  ctx.restore();
}
