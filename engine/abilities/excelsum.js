// AutoSum: three cells, a marching selection, a sigma, and the total.
import { animate, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { happyHop, standHere } from '../acts.js';
import { spoken } from '../speech.js';
import * as fx from '../particles.js';
import { worksheet, selection, excelText, GREEN, GRID, PALE } from './excelparts.js';

export default {
  label: 'Adds up',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me); setShape(me, 'normal', 'front');
    let count = 0, total = false;
    // SUMME/SOMME need 55 font pixels; reserve the same room in every language so the
    // measured English envelope also covers the supported localized formulas.
    const sheet = worksheet(me, { w: 58, h: 18, draw({ ctx, u, box }) {
      excelText(ctx, spoken('=SUM(A1:C1)'), 2*u, 3*u, u);
      for (let c = 0; c < 3; c++) {
        box(2+c*9, 10, 8, 7, c < count ? PALE : '#F9FFFB');
        box(1+c*9, 10, 1, 7, GRID);
        if (c < count) excelText(ctx, String(c+1), (4+c*9)*u, 11*u, u);
      }
      if (count) selection(ctx, { l:u, t:9*u, r:(2+9*count)*u, b:18*u }, u);
      if (total) { box(30, 10, 9, 7, GREEN); excelText(ctx, '6', 33*u, 11*u, u, '#FFFFFF'); }
    } });
    try {
      p.eyes = 'up'; p.armR = 'hold';
      await animate(220, g, t => { sheet.open = t; });
      for (let i = 0; i < 3; i++) { count++; p.armR = i%2 ? 'side' : 'up'; await wait(430, g); }
      p.armR = 'reach'; await wait(400, g); total = true;
      fx.star(me.x + 6*me.s, (me.bbox?.t ?? me.y-12*me.s) - 3*me.s, 500);
      await happyHop(g, 1); await wait(900, g);
      await animate(220, g, t => { sheet.alpha = 1-t; });
    } finally { props.delete(sheet); p.armR = 'side'; p.eyes = 'center'; }
  }
};
