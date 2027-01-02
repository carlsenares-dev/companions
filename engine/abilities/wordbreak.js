// A page break: its document folds shut here and the next page opens over there.
// The icon shrinks by whole columns with the closing/opening page.
import { env, wait, animate } from '../core.js';
import { spotPoint, spotScale, pulse, setShape } from '../companion.js';
import { props } from '../stage.js';
import { drawText } from '../pixelfont.js';
import * as fx from '../particles.js';
import { sizeTo, caretProp } from './glyphlooks.js';
import { drawPage, ALL, INK } from './wordpage.js';

const PAGE_W = 16, PAGE_H = 17;            // the page it stands on, in its pixels

export default {
  label: 'Page break',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s0 = me.s;
    let end = spotPoint(me, spot);
    if (!end) return;
    setShape(me, 'normal', 'front');
    const W = me.shapes.normal.bw, H = me.shapes.normal.bh;
    const page = { kind: 'wordPageBreak', owner: me, x: me.x, y: me.y, s: s0, open: 0, number: 1, split: false, draw() {
      const ctx = env.ctx, u = page.s, w = Math.max(1, Math.round(PAGE_W * page.open));
      if (page.open <= 0) return;
      ctx.save(); ctx.translate(Math.round(page.x - w * u / 2), Math.round(page.y - PAGE_H * u));
      ctx.beginPath(); ctx.rect(0, 0, w * u, (PAGE_H + 1) * u); ctx.clip();
      drawPage(ctx, 0, 0, u, { typed: ALL, greet: false, w: PAGE_W, h: PAGE_H, first: 5 });
      ctx.restore();
      drawText(ctx, String(page.number), page.x + 4 * u, page.y - 5 * u, u, INK);
      if (page.split) {
        ctx.fillStyle = '#3F82D7';
        for (let i = -8; i < 8; i += 2) ctx.fillRect(Math.round(page.x + i * u), Math.round(page.y - 6 * u), u, u);
      }
    } };
    props.add(page);
    let caret = null;
    try {
      me.pose.eyes = 'down'; me.pose.armR = 'up';
      await animate(280, g, t => { page.open = t; });
      me.pose.armR = 'side'; page.split = true;
      await wait(350, g);
      // The whole page closes along its spine, taking Word with it.
      await animate(400, g, t => {
        page.open = 1 - t;
        sizeTo(me, Math.max(1, Math.round(W * (1 - t))), H);
      });
      me.alpha = 0;
      await wait(180, g);
      end = spotPoint(me, spot) || end;
      const s1 = spotScale(me, spot);
      Object.assign(me, { x: end.x, y: end.y, s: s1 });
      Object.assign(page, { x: end.x, y: end.y, s: s1, number: 2, split: false });
      caret = caretProp(me, end.x, end.y, H);
      await wait(400, g);
      // The next page unfolds, Word upright on it again.
      me.alpha = 1; me.pose.eyes = 'wide'; caret.steady = true;
      await animate(420, g, t => {
        end = spotPoint(me, spot) || end;
        me.x = page.x = end.x; me.y = page.y = end.y;
        page.open = t; sizeTo(me, Math.max(1, Math.round(W * t)), H);
      });
      props.delete(caret); caret = null;
      pulse(me, 'stretch');
      fx.star(me.x + 6 * me.s, me.y - 12 * me.s, 450);
      await wait(320, g);
      await animate(280, g, t => { page.open = 1 - t; });
    } finally {
      props.delete(page); if (caret) props.delete(caret);
      me.alpha = 1; sizeTo(me, W, H); me.pose.eyes = 'center'; me.pose.armR = 'side';
    }
  },
};
