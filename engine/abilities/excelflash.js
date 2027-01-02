// Flash Fill carries the pattern between cells. A little lightning-shaped fill marker.
import { env, wait, animate, lerp } from '../core.js';
import { spotPoint, spotScale, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { selection, GREEN, PALE } from './excelparts.js';
const BOLT=sprite('..Y.\n.YY.\nYYY.\n.YY.\n.Y..',{Y:'#F4C449'},-2,-3);
export default {
  label: 'Flash Fill',
  size: 'big',
  async travel(spot,g) {
    const me=g.me,p=me.pose,s0=me.s,x0=me.x,y0=me.y;
    let end=spotPoint(me,spot);if(!end)return;
    const s1=spotScale(me,spot); let progress=0,fade=1;
    const mark={kind:'excelFlashFill',owner:me,drawFront(now){
      const ctx=env.ctx,u=Math.max(1,Math.round(s0*0.5));
      ctx.save();ctx.globalAlpha*=fade;
      for(let i=0;i<5;i++) {
        const t=i/4,q={x:lerp(x0,end.x,t),y:lerp(y0,end.y,t)},s=i===4?s1:s0;
        ctx.fillStyle=progress>=t?PALE:'#F5FAF7';
        ctx.fillRect(Math.round(q.x-4*s),Math.round(q.y-5*s),8*s,5*s);
        selection(ctx,{l:q.x-4*s,t:q.y-5*s,r:q.x+4*s,b:q.y},u,GREEN,i===4);
        if(progress>=t)blit(BOLT,q.x,q.y-2*s,u,now,null);
      }
      ctx.restore();
    }};
    props.add(mark);
    try {
      p.armR='up';p.eyes='wide';await wait(280,g);
      await animate(180,g,t=>{me.alpha=1-t;});
      await animate(700,g,t=>{end=spotPoint(me,spot)||end;progress=t;});
      end=spotPoint(me,spot)||end;me.x=end.x;me.y=end.y;me.s=s1;
      setShape(me,'normal','front');
      fx.burst(me.x,me.y-6*me.s,me.s,[GREEN,PALE,'#F4C449'],10,8,0,380);
      await animate(200,g,t=>{me.alpha=t;});await wait(180,g);
      await animate(250,g,t=>{fade=1-t;});
    } finally {props.delete(mark);me.alpha=1;p.armR='side';p.eyes='center';}
  }
};
