// ##### means the column is too narrow. It drags it wider; #REF! needs the missing cell back.
import { wait, animate, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { spoken } from '../speech.js';
import * as fx from '../particles.js';
import { worksheet, excelText, selection, GREEN, PALE, GRID } from './excelparts.js';
import { drawIcon } from './badge.js';
// Concise localized warnings need up to 31 font pixels, plus the cell's inset.
const NARROW = 33, WIDE = 37;
export default {
  label: 'Fixes errors',
  size: 'medium',
  async idle(g) {
    const me=g.me,p=me.pose;
    standHere(me); setShape(me,'normal','front');
    let width=NARROW, phase=0, fixed=false;
    const sheet=worksheet(me,{w:WIDE+4,h:19,draw({ctx,u,box}){
      const w=Math.round(width);
      box(2,4,w,7,phase===1?'#FFE7D9':PALE); box(w+2,3,1,15,GREEN);
      excelText(ctx, phase===0 ? spoken('#####') : phase===1 ? spoken('#REF!') : '12345',3*u,5*u,u,phase===1?'#B74734':GREEN);
      box(2,12,7,6,fixed?PALE:'#FFE7D9'); box(2,11,7,1,GRID);
      if(phase===1&&!fixed) { box(3,12,2,1,'#D86E4B'); box(3,12,1,2,'#D86E4B'); }
      if(fixed) { excelText(ctx,'1',4*u,12*u,u); drawIcon(ctx,'check',29*u,12*u,u,GREEN); }
      selection(ctx,{l:2*u,t:4*u,r:(w+2)*u,b:11*u},u);
    }});
    try {
      p.eyes='up'; p.armR='head'; await animate(220,g,t=>{sheet.open=t;}); await wait(800,g);
      p.armR='reach'; await animate(650,g,t=>{width=lerp(NARROW,WIDE,t);}); phase=2;
      await wait(700,g); phase=1; p.eyes='wide'; await wait(650,g);
      p.armL='hold'; p.armR='hold'; await wait(400,g); fixed=true; phase=2;
      fx.star(me.x, (me.bbox?.t??me.y-12*me.s)-3*me.s,450);
      p.eyes='closed'; p.armL='side'; p.armR='up'; await wait(1000,g);
      await animate(220,g,t=>{sheet.alpha=1-t;});
    } finally {props.delete(sheet); p.armL=p.armR='side'; p.eyes='center';}
  }
};
