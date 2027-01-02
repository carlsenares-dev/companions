// Cut and paste, an editor's way of moving something: it selects itself (a blue selection
// highlight sweeps over it, like dragging the mouse across), snips itself out (Ctrl+X: a pair of
// scissors, and it's gone with the selection), a text cursor blinks where it's going, and it's
// pasted back in there (Ctrl+V: it pops in, still selected for a moment).

import { env, wait, animate, clamp } from '../core.js';
import { spotPoint, spotScale, pulse, resetPose } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';

const SELECTION = '#ADD6FF', CURSOR = '#007ACC';
const SCISSORS = sprite(`
W...W
.W.W.
..W..
.O.O.
O...O
`, { W: '#9AA4B0', O: '#E5534B' }, -2, -2);

// The selection over it, drawn behind it: `sweep` how far across it reaches (0..1), `alpha` how
// strong. It's as big as the companion was when last drawn, around where it stands.
function selection(me) {
  const sel = { kind: 'selection', owner: me, sweep: 0, alpha: 0.6, box: null, draw() {
    const b = sel.box || me.bbox;
    if (!b || sel.sweep <= 0) return;
    const ctx = env.ctx, pad = me.s;
    ctx.globalAlpha = sel.alpha;
    ctx.fillStyle = SELECTION;
    ctx.fillRect(Math.round(b.l - pad), Math.round(b.t - pad), Math.round((b.r - b.l + 2 * pad) * sel.sweep), Math.round(b.b - b.t + 2 * pad));
    ctx.globalAlpha = 1;
  } };
  props.add(sel);
  return sel;
}

export default {
  label: 'Cut and paste',
  size: 'medium',
  async travel(spot, g) {
    const me = g.me, s = me.s, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const sel = selection(me);
    let cursor = null;
    try {
      // Select it: an arm up, and the highlight sweeps across it.
      p.armR = 'up'; p.eyes = 'up';
      await animate(320, g, t => { sel.sweep = t; });
      p.armR = 'side';
      await wait(200, g);
      // Cut: scissors, and it's gone.
      const b = me.bbox ? { ...me.bbox } : null;
      fx.emit({ kind: 'sprite', art: SCISSORS, x: me.x + 8 * s, y: me.y - 10 * s, vy: -2 * s, life: 600, scale: Math.max(1, Math.round(s * 0.9)) });
      sel.box = b;
      await animate(220, g, t => { me.alpha = 1 - t; sel.alpha = 0.6 * (1 - t); });
      me.alpha = 0;
      if (b) fx.burst((b.l + b.r) / 2, (b.t + b.b) / 2, s, [SELECTION, '#FFFFFF', CURSOR], 10, 8, 0, 350);
      props.delete(sel);
      // A cursor blinks where it's going...
      end = spotPoint(me, spot) || end;
      const height = (me.shape.bh + me.shape.leg) * s;
      cursor = { kind: 'cursor', owner: me, on: true, drawFront() {
        if (!cursor.on) return;
        const at = spotPoint(me, spot) || end, w = Math.max(1, Math.round(s * 0.6));
        env.ctx.fillStyle = CURSOR;
        env.ctx.fillRect(Math.round(at.x - w / 2), Math.round(at.y - height), w, Math.round(height));
      } };
      props.add(cursor);
      for (let k = 0; k < 2; k++) { cursor.on = true; await wait(260, g); cursor.on = false; await wait(180, g); }
      props.delete(cursor);
      // ...and it's pasted in there, still selected for a moment.
      end = spotPoint(me, spot) || end;
      me.x = end.x; me.y = end.y; me.s = spotScale(me, spot);
      resetPose(me);
      const pasted = selection(me);
      pasted.sweep = 1;
      pulse(me, 'stretch');
      await animate(200, g, t => { me.alpha = t; });
      me.alpha = 1;
      p.eyes = 'wide';
      await animate(500, g, t => { pasted.alpha = 0.6 * clamp(1.4 * (1 - t), 0, 1); });
      props.delete(pasted);
    } finally {
      props.delete(sel);
      if (cursor) props.delete(cursor);
      me.alpha = 1;
      p.armR = 'side';
    }
    p.eyes = 'center';
  },
};
