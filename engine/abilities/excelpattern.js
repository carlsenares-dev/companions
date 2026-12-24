// Flash Fill recognizes the pattern: a circle, diamond, star; then the next rows fill at once.
import { wait, animate } from '../core.js';
import { standHere, happyHop } from '../acts.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { worksheet, selection, GRID, PALE } from './excelparts.js';
const MOTIFS = [['.##.','####','####','.##.'], ['..#..','.###.','#####','.###.','..#..'], ['..#..','#####','.###.','#####','#...#']];
const COLORS = ['#E7B637', '#6F8DDD', '#D979A3'];
export default {
  label: 'Finds the pattern with Flash Fill',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me); setShape(me, 'normal', 'front');
    let cells = 0, flash = 0;
    const sheet = worksheet(me, { w: 29, h: 24, draw({ctx,u,box}) {
      for (let r=0;r<3;r++) for(let c=0;c<3;c++) {
        box(1+c*9, 3+r*7, 9, 7, r ? PALE : '#FFFFFF');
        box(1+c*9, 3+r*7, 1, 7, GRID); box(1+c*9, 3+r*7, 9, 1, GRID);
        if(r*3+c >= cells) continue;
        const art=MOTIFS[c];
        art.forEach((row,y)=>[...row].forEach((ch,x)=>{ if(ch==='#') box(3+c*9+x, 4+r*7+y, 1, 1, COLORS[c]); }));
      }
      if(cells) selection(ctx,{l:u,t:3*u,r:28*u,b:(3+7*Math.ceil(cells/3))*u},u);
      if(flash) { ctx.globalAlpha *= flash; box(1,3,27,21,'#FFF1A3'); }
    } });
    try {
      p.eyes='up'; await animate(220,g,t=>{sheet.open=t;});
      for(let i=0;i<3;i++){ cells++; p.armR='hold'; await wait(400,g); p.armR='side'; }
      p.armR='head'; await wait(700,g); p.eyes='wide'; p.armR='up';
      fx.star(me.x, (me.bbox?.t??me.y-18*me.s)-7*me.s,500);
      cells=9; await animate(240,g,t=>{flash=0.65*(1-t);});
      await happyHop(g,1); await wait(1100,g);
      await animate(200,g,t=>{sheet.alpha=1-t;});
    } finally { props.delete(sheet); p.armR='side'; p.eyes='center'; }
  }
};
