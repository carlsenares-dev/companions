// Squeaking, like a rubber duck: every little jump (a hop up onto something, a happy hop when it's
// clicked) starts with a squeeze, it squashes down and squeaks, and it lands with another little
// squeeze and squeak. A squeak is a puff of air out of its bill (white dashes) and a note floating
// up. squeak() is for its other moves too.
//
// Its bill is the design's "beak" ([col, row] in its front drawing) and the side view's first
// "mouths". One without a bill squeaks out of its top.

import { clamp, lerp, rand, pick, wait, animate } from '../core.js';
import { pulse, setShape, pointOf } from '../companion.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { ownPart } from './anybody.js';

const NOTE_COLORS = ['#FFB13D', '#FF7A3E', '#FFD23F'];

// A squeak out of its bill, `loud` times as strong (1 is a happy squeak).
export function squeak(me, loud = 1) {
  const s = me.s, side = me.view === 'side', { body } = me.design, at = side ? ownPart(body.side, 'mouths')?.[0] : ownPart(body, 'beak');
  const bill = at ? pointOf(me, at) : { x: me.x, y: me.y - me.jump - (me.shape.bh + me.shape.leg) * s }, dir = side ? me.face : 0;
  // Out of the bill: forward from the side, a fan up and out from the front.
  for (let i = 0; i < Math.round(5 * loud); i++) {
    const a = (dir > 0 ? 0 : dir < 0 ? Math.PI : (i % 2 ? -0.35 : -Math.PI + 0.35)) + rand(-0.6, 0.6);
    fx.emit({ kind: 'square', x: bill.x + Math.cos(a) * 2 * s, y: bill.y + Math.sin(a) * 2 * s, vx: Math.cos(a) * 14 * s * loud, vy: Math.sin(a) * 14 * s * loud,
      life: 200 + 80 * loud, size: 0.45, color: '#FFFFFF', fade: 0.95 });
  }
  const color = pick(NOTE_COLORS), art = NOTES[Math.floor(rand(0, NOTES.length))].map(([c, r]) => [c, r, color]);
  fx.emit({ kind: 'sprite', art, x: bill.x + (dir || (Math.random() < 0.5 ? -1 : 1)) * 3 * s, y: bill.y - 4 * s, vx: (dir || rand(-1, 1)) * 3 * s, vy: -8 * s,
    life: 900, scale: Math.max(1, Math.round(s * 0.5 * Math.min(1.6, loud))), wobble: true });
}

// A squeeze: squashed for a moment, squeaking.
export async function squeeze(g, loud = 1) {
  const me = g.me;
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  squeak(me, loud);
  await wait(110, g);
}

export default {
  label: 'Squeaks',
  // A small jump to target() (read live), like the engine's own hop but squeaking: the same arc,
  // stepping to the destination's size on the way.
  async hop(target, g, toScale = g.me.s) {
    const me = g.me;
    let end = target();
    if (!end) return false;
    await squeeze(g);
    end = target() || end;
    const x0 = me.x, y0 = me.y, s0 = me.s, dist = Math.hypot(end.x - x0, end.y - y0);
    const height = clamp(dist * 0.3, 3 * s0, 14 * s0) + Math.max(0, y0 - end.y) * 0.3;
    setShape(me, 'stretch');
    await animate(clamp(dist * 1.4, 330, 720), g, t => {
      end = target() || end;
      me.x = lerp(x0, end.x, t); me.y = lerp(y0, end.y, t);
      me.jump = 4 * height * t * (1 - t);
      if (t > 0.45) setShape(me, 'normal');
      me.s = Math.round(lerp(s0, toScale, clamp((t - 0.35) / 0.3, 0, 1)));
    });
    me.jump = 0;
    await squeeze(g, 0.6);
    return true;
  },
};
