// A frog's tongue: it lets the pest come into reach, opens its mouth, and its tongue shoots out,
// sticks to it and reels it in. Gulp. It blinks, and beams.
//
// Its design draws the open mouth as the side look "mouth" (the tongue comes out of its cell
// "tongue": [col, row]). The tongue takes the design's colors t (at the mouth) and its tip a lighter one.
// flick() is one snap of the tongue, for its other moves.

import { wait, animate, lerp } from '../core.js';
import { pointOf, pulse } from '../companion.js';
import { blit, linePx } from '../pixels.js';
import { blendHex } from '../color.js';
import { props } from '../stage.js';
import { miteTo } from '../acts.js';
import * as fx from '../particles.js';
import { plainLook } from './ownlook.js';

// Where its tongue comes out, on screen.
const mouthOf = me => pointOf(me, me.design.body.side.tongue || [me.design.body.side.art[0].length - 2, 6]);

// Its tongue shoots out to at (a point on screen) and comes back in. stuck() as it gets there;
// reel(k) on its way back, k 0..1 (1: in its mouth), with where its tip is. Side-on already.
export async function flick(g, at, { stuck = () => {}, reel = () => {}, out = 90, hold = 80, back = 230 } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  p.variant = 'mouth';
  await wait(90, g);
  const m = mouthOf(me), tip = { ...m };
  const tongue = { kind: 'tongue', owner: me, drawFront(now) {
    const n = Math.round((tip.x - m.x) / s), dy = Math.round((tip.y - m.y) / s), base = me.look.color('@t', 0, 0, now), light = blendHex(base, '#FFFFFF', 0.3);
    const px = linePx(0, 0, n, dy, base), [ec, er] = px[px.length - 1];
    px.push([ec, er, light], [ec, er - 1, light], [ec, er + 1, base]);      // its sticky tip is a little wider
    blit(px, m.x - s / 2, m.y - s / 2, s, now, null);
  } };
  props.add(tongue);
  try {
    await animate(out, g, t => { tip.x = lerp(m.x, at.x, t); tip.y = lerp(m.y, at.y, t); });
    stuck();
    await wait(hold, g);
    await animate(back, g, t => { const k = t * t; tip.x = lerp(at.x, m.x, k); tip.y = lerp(at.y, m.y, k); reel(k, tip); });
  } finally { props.delete(tongue); if (p.variant === 'mouth') p.variant = null; }
}

// Down it goes: a gulp, side-on, and eyes shut.
export async function gulp(g) {
  const me = g.me, p = me.pose;
  p.eyes = 'closed';
  for (let k = 0; k < 2; k++) { pulse(me, 'sideSquash'); await wait(170, g); }
}

export default {
  label: 'Snaps it up with its tongue',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    plainLook(me, dir);
    try {
      p.eyes = 'wide';
      await wait(220, g);
      await miteTo(g, mite, me.x + dir * 17 * s, 550);             // it lets it come into reach
      p.eyes = 'center';
      pulse(me, 'sideSquash');
      await wait(200, g);
      let from = null;
      await flick(g, { x: mite.x, y: mite.y - 1.5 * s }, {
        stuck() { mite.hit = 1; fx.burst(mite.x, mite.y - 2 * s, s, ['#FFFFFF', ...mite.colors], 6, 9, 0, 240); from = { x: mite.x, y: mite.y }; mite.ledge = null; },
        reel(k, tip) { mite.hit = 0; mite.x = lerp(from.x, tip.x, k); mite.y = lerp(from.y, tip.y + 1.5 * s, k); },
      });
      mite.alive = false;                                            // swallowed whole
      props.delete(mite);
      await gulp(g);
      plainLook(me);
      if (mite.foe) {                                                // too big to keep down: up it comes again
        Object.assign(p, { variant: 'gape', eyes: 'wide' });
        fx.burst(me.x, me.y - 5 * s, s, ['#FFFFFF', '#CDEBB8'], 9, 12, 0, 340);
        await wait(300, g);
      } else {
        Object.assign(p, { variant: 'beam', eyes: 'closed' });
        await wait(480, g);
      }
    } finally {
      Object.assign(p, { variant: null, eyes: 'center' });
      plainLook(me);
    }
    await wait(120, g);
  },
};
