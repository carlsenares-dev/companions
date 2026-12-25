// Fighting with a loop of tape (Mixtape): it pulls a length out of itself, swings a loop of it over
// its head and throws it at the pest from where it stands. It draws tight round it, the reels
// whirl and wind it in, and as the tape comes off the pest is spun like a top and goes flying.

import { wait, animate, lerp, clamp, easeInOut, easeOut } from '../core.js';
import { handPoint, pulse } from '../companion.js';
import { props } from '../stage.js';
import { runReels, drawTape } from './tapereels.js';
import { knockFlying } from './knockback.js';

const heightOf = mite => (mite.foe ? (mite.foe.shape.bh + mite.foe.shape.leg) * mite.foe.s : 6 * mite.s);

// The tape from its hand to a loop at (x, y), rx by ry of its pixels. `slack` lets it hang.
function lassoProp(me, arm) {
  const rope = { kind: 'tapelasso', owner: me, x: 0, y: 0, rx: 0, ry: 0, slack: 0, turns: 1, drawFront(now) {
    const s = me.s, hand = handPoint(me, arm), side = Math.sign(rope.x - hand.x) || 1, pts = [[hand.x, hand.y]];
    const to = [rope.x - side * rope.rx * s, rope.y];
    for (let i = 1; i <= 12; i++) { const u = i / 12; pts.push([lerp(hand.x, to[0], u), lerp(hand.y, to[1], u) + rope.slack * s * Math.sin(Math.PI * u)]); }
    drawTape(me, pts, now);
    for (let k = 0; k < rope.turns; k++) {
      const loop = [], y = rope.y + (k - (rope.turns - 1) / 2) * 2 * s;
      for (let i = 0; i <= 24; i++) { const a = i / 24 * 2 * Math.PI; loop.push([rope.x - side * Math.cos(a) * rope.rx * s, y + Math.sin(a) * rope.ry * s]); }
      drawTape(me, loop, now);
    }
  } };
  props.add(rope);
  return rope;
}

export default {
  label: 'Catches pests with a loop of tape',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, half = me.shapes.normal.bw / 2, high = me.shapes.normal.bh + me.shapes.normal.leg, side = Math.sign(mite.x - me.x) || 1, arm = side > 0 ? 'R' : 'L', hand = side > 0 ? 'armR' : 'armL';
    const reels = runReels(g, side * 6);
    let rope = null;
    try {
      p.eyes = side > 0 ? 'right' : 'left';
      p[hand] = 'up';
      rope = lassoProp(me, arm);
      // Round and round over its head.
      await animate(mite.foe ? 620 : 950, g, t => {
        const a = t * 5 * Math.PI;
        Object.assign(rope, { x: me.x + (side * 3 + Math.cos(a) * 5) * s, y: me.y - me.jump - (high + 7 + Math.sin(a)) * s, rx: lerp(1, 5, Math.min(1, t * 2)), ry: 1.6 });
        me.rot = -side * 0.05 * Math.sin(a);
      });
      me.rot = 0;
      // Out it goes, opening over the pest...
      const x0 = rope.x, y0 = rope.y, aim = { x: mite.x, y: mite.y - heightOf(mite) * 0.45 }, dist = Math.hypot(aim.x - x0, aim.y - y0);
      p[hand] = 'side';
      pulse(me, 'stretch');
      reels.rate = side * 22;
      await animate(clamp(dist / s * 7, 200, 420), g, t => {
        Object.assign(rope, { x: lerp(x0, aim.x, t), y: lerp(y0, aim.y, t) - Math.sin(Math.PI * t) * 5 * s, slack: 2 * Math.sin(Math.PI * t) });
      });
      // ...and tight.
      const wide = clamp(mite.foe ? mite.foe.shape.bw * mite.foe.s / s / 2 + 1 : 4 * mite.s / s, 3, 12);
      mite.hit = 1;
      Object.assign(rope, { rx: wide, ry: 1, turns: 2, slack: 0 });
      await wait(140, g);
      mite.ledge = null;
      // The reels wind it in, heels against the pull.
      p.legs = 'spread';
      reels.rate = -side * 28;
      const from = mite.x, ground = mite.y, to = me.x + side * (half + 2 + wide) * s, far = Math.abs(from - me.x) > Math.abs(to - me.x);
      await animate(far ? clamp(Math.abs(from - to) / s * 14, 260, 700) : 160, g, t => {
        mite.x = far ? lerp(from, to, easeInOut(t)) : from;
        mite.y = ground - Math.abs(Math.sin(t * 9)) * 1.2 * s;
        mite.hit = t < 0.3 ? 1 : 0;
        Object.assign(rope, { x: mite.x, y: mite.y - heightOf(mite) * 0.45 });
        me.rot = -side * 0.12 * Math.sin(Math.PI * Math.min(1, t * 1.2));
      });
      mite.y = ground;
      // Off comes the tape, and the pest spins.
      reels.rate = -side * 36;
      await animate(300, g, t => {
        mite.face = Math.floor(t * 10) % 2 ? 1 : -1;
        Object.assign(rope, { rx: wide * (1 - easeOut(t)) + 0.5, turns: t < 0.5 ? 2 : 1, x: lerp(mite.x, me.x + side * (half - 1) * s, t) });
      });
      props.delete(rope); rope = null;
      p.legs = 'stand';
      me.rot = 0;
      await knockFlying(g, mite, side, { far: 20, high: 9, ms: 560 });
      reels.rate = 0;
      p.eyes = 'closed';
      await wait(260, g);
    } finally {
      reels.stop();
      if (rope) props.delete(rope);
      me.rot = 0;
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    }
  },
};
