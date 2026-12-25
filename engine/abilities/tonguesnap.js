// A frog's tongue: it lets the pest come into reach, opens its mouth, and its tongue shoots out,
// sticks to it and reels it in. Gulp. It blinks, and beams. In a duel the other one doesn't fit in: it's
// stuck in its mouth, kicking, and spat out again.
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
import { grab, has, homeOf, inside, put, sizeOf, throwOut } from './caught.js';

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

// In a duel: reeled in like that, and then it's stuck in its mouth, half of it, and kicks. Two gulps don't help. Ptoo.
async function mouthful(g, mite, dir) {
  const me = g.me, s = me.s, p = me.pose, F = mite.foe, s0 = mite.s, small = Math.max(1, Math.round(s0 * 0.7)), { w, h } = sizeOf(F);
  let home = null, stuck = null;
  try {
    // Where the middle of it is when it's as far in as it goes: a bit before its mouth.
    const lips = () => { const q = mouthOf(me); return { x: q.x + dir * w * 0.22 * small, y: q.y }; };
    const middle = () => F.y - (h / 2) * F.s;
    let from = null;
    await flick(g, { x: mite.x, y: mite.y - 1.5 * s }, {
      stuck() { if (grab(mite)) { home = homeOf(mite); from = { x: F.x, y: middle(), dx: F.x - mite.x }; fx.burst(mite.x, mite.y - 2 * s, s, ['#FFFFFF', ...mite.colors], 6, 9, 0, 240); } },
      reel(k, tip) {
        if (!has(mite)) return;
        const to = lips(), z = k > 0.6 ? small : s0;
        put(mite, { x: k < 1 ? Math.abs(tip.x + from.dx - to.x) < Math.abs(tip.x - to.x) ? to.x : tip.x + from.dx * (1 - k) : to.x, y: lerp(from.y, to.y, k) + (h / 2) * z, s: z, rot: -dir * 0.5 * k });
      },
    });
    if (!has(mite)) { p.eyes = 'wide'; await wait(260, g); return; }
    p.variant = 'mouth';
    let far = 0;
    stuck = inside(me, mite, now => { const q = lips(); return { x: q.x - dir * far * s, y: q.y + Math.round(Math.sin(now / 45)) * 0.5 * s, s: small, rot: -dir * (0.5 + 0.16 * Math.sin(now / 55)), clip: dir > 0 ? { l: mouthOf(me).x - s, t: -1e5, r: 1e5, b: 1e5 } : { l: -1e5, t: -1e5, r: mouthOf(me).x + s, b: 1e5 } }; });
    for (let k = 0; k < 2; k++) {
      p.eyes = 'closed';
      pulse(me, 'sideSquash');
      await animate(100, g, t => { far = 2 * t; });
      p.eyes = 'wide';
      await animate(110, g, t => { far = 2 - 2 * t; });
    }
    pulse(me, 'sideSquash');
    await wait(70, g);
    const q = lips();
    props.delete(stuck);
    fx.burst(q.x, q.y, s, ['#FFFFFF', '#CDEBB8'], 12, 13, 0, 340);
    await throwOut(g, mite, home, { from: { x: q.x, y: q.y, s: small }, s: s0, ms: 400, high: 5 });
    mite.down();
  } finally { if (stuck) props.delete(stuck); }
}

export default {
  label: 'Tongue snap',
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
      if (mite.foe) { await mouthful(g, mite, dir); return; }
      let from = null;
      await flick(g, { x: mite.x, y: mite.y - 1.5 * s }, {
        stuck() { mite.hit = 1; fx.burst(mite.x, mite.y - 2 * s, s, ['#FFFFFF', ...mite.colors], 6, 9, 0, 240); from = { x: mite.x, y: mite.y }; mite.ledge = null; },
        reel(k, tip) { mite.hit = 0; mite.x = lerp(from.x, tip.x, k); mite.y = lerp(from.y, tip.y + 1.5 * s, k); },
      });
      mite.alive = false;                                            // swallowed whole
      props.delete(mite);
      await gulp(g);
      plainLook(me);
      Object.assign(p, { variant: 'beam', eyes: 'closed' });
      await wait(480, g);
    } finally {
      Object.assign(p, { variant: null, eyes: 'center' });
      plainLook(me);
    }
    await wait(120, g);
  },
};
