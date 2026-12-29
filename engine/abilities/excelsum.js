// AutoSum: three cells, a marching selection, a sigma, and the total.
import { may, animate, wait, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { happyHop, standHere } from '../acts.js';
import { spoken } from '../speech.js';
import * as fx from '../particles.js';
import { worksheet, selection, excelText, GREEN, GRID, PALE } from './excelparts.js';

// Two numbers settle into a little sheet, their total comes up, and it nods.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes } = p, { rot, target } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const ink = [0, 0, 0];
  const sheet = worksheet(me, { w: 22, h: 22, pixel: 0.45, draw({ ctx, u, box }) {
    box(1, 2, 20, 12, PALE);
    box(1, 15, 20, 1, GRID);
    for (let i = 0; i < ink.length; i++) {
      ctx.save();
      ctx.globalAlpha *= ink[i];
      if (i === 2) box(1, 16, 20, 5, GREEN);
      excelText(ctx, String(i + 1), 15 * u, (i === 2 ? 16 : 3 + 6 * i) * u, u, i === 2 ? '#FFFFFF' : undefined);
      ctx.restore();
    }
  } });
  sheet.open = 1;
  sheet.alpha = 0;
  try {
    p.eyes = 'up';
    await animate(1250, g, t => { sheet.alpha = easeInOut(t); });
    for (let i = 0; i < ink.length; i++) {
      await animate(1050, g, t => { ink[i] = easeInOut(t); });
      await wait(420, g);
    }
    p.eyes = 'closed';
    await animate(1450, g, t => { me.rot = rot + 0.08 * Math.sin(Math.PI * t) ** 2; });
    await animate(1400, g, t => { sheet.alpha = 1 - easeInOut(t); });
  } finally {
    props.delete(sheet);
    p.eyes = eyes;
    Object.assign(me, { rot, target });
  }
}

export default {
  label: 'Adds up',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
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
