// Burn-in (Corner): a screen saver that sits still too long does what it's there to prevent. It
// nods off with its eyes open, and its picture sets into the screen behind it. It starts, hops
// aside, and there it still is, faintly. "Oops." So it does its job: back and forth over it in low
// diagonals until nothing is left to see.

import { env, wait, animate } from '../core.js';
import { setShape } from '../companion.js';
import { blit } from '../pixels.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { throughPoints, nextColor, lightUp } from './edgecolors.js';

const FAINT = 0.34;              // how much of it stays on the screen
const PASSES = 3;                // how often it goes over it

export default {
  label: 'Wipes screen',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor) return;
    standHere(me);
    const room = roomBeside(me, me.shapes.normal.bw, { gap: 4 });
    if (!room) return;
    setShape(me, 'normal', 'front');
    p.eyes = 'center';
    await wait(900, g);
    // It has been here a while: its picture sets in.
    const x0 = me.x, left = () => room.ledge.geom()?.x1 ?? null, dx0 = x0 - left(), px = me.rig?.px || [], swap = me.look;
    const ghost = { kind: 'burnin', owner: me, alpha: 0, draw(now) {
      const q = room.ledge.geom();
      if (!q || ghost.alpha <= 0) return;
      const ctx = env.ctx, a = ctx.globalAlpha;
      ctx.globalAlpha = a * ghost.alpha;
      blit(px, q.x1 + dx0, q.y, s, now, swap);
      ctx.globalAlpha = a;
    } };
    props.add(ghost);
    // One low diagonal over to `x` (up and down again), along its surface.
    const over = async x => {
      const q = room.ledge.geom(), d = x - me.x, high = Math.abs(d) / 2;
      if (!q) return;
      p.eyes = d < 0 ? 'left' : 'right';
      await throughPoints(g, [{ x: me.x + d / 2, y: q.y - high }, { x, y: q.y }], 26, {
        moved: () => { const now = room.ledge.geom(); return now && { x: now.x1 - q.x1, y: now.y - q.y }; } });
      nextColor(me); lightUp(me, 'b', { bright: 0.7 });
    };
    try {
      await animate(1500, g, t => { ghost.alpha = FAINT * t; });
      p.eyes = 'wide';
      await wait(450, g);
      me.moving = true;
      const aside = x0 + room.side * (me.shapes.normal.bw + 4) * s;
      await over(aside);
      p.eyes = room.side > 0 ? 'left' : 'right';
      await wait(500, g);
      await say(g, 'Oops.', 1200);
      for (let k = 1; k <= PASSES; k++) {
        const faint = ghost.alpha;
        const wiping = animate(520, g, t => { ghost.alpha = faint - (FAINT / PASSES) * t; });
        wiping.catch(() => {});
        await over(k % 2 ? x0 : aside);
        await wiping;
        for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: x0 + (i - 1.5) * 3 * s, y: me.y - (3 + (i % 2) * 3) * s, vy: -4 * s, life: 380, size: 0.45, color: '#FFFFFF', fade: 0.8 });
        await wait(160, g);
      }
    } finally {
      props.delete(ghost);
      me.moving = false;
      const q = room.ledge.geom();
      if (q && me.anchor) { me.y = q.y; me.anchor = { ...me.anchor, dx: me.x - q.x1 }; }
    }
    p.eyes = 'center';
    await wait(300, g);
  },
};
