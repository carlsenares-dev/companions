// The cape swirl: in a puff of smoke it's the vampire (if it was a bat: shapeshift.js), it draws its
// cape up round itself, then twirls on the spot with the cape thrown wide, a whirl of dark wind
// that sweeps the pest off its feet, and stops with a flourish.
//
// The design's looks: "vcloak" (the cape drawn up: its back as it twirls) and "vswirl" (thrown wide).

import { rand, wait } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { shift } from './shapeshift.js';

// One turn of the twirl: facing you with the cape wide, side-on, its back, the other side.
const TURN = [['front', 1, 'vswirl'], ['side', 1, 'vswirl'], ['front', 1, 'vcloak'], ['side', -1, 'vswirl']];

// The whirl of wind around it, in its cape's colors.
function whirl(me, dir) {
  const s = me.s, y = me.y - (me.shape.leg + me.shape.bh / 2) * s, now = 0;
  const colors = ['@W', '@R', '@w'].map(t => me.look.color(t, 0, 0, now));
  for (let i = 0; i < 6; i++) {
    const a = rand(0, Math.PI * 2), r = rand(7, 11) * s;
    fx.emit({ kind: 'square', x: me.x + Math.cos(a) * r, y: y + Math.sin(a) * r * 0.5, vx: -Math.sin(a) * 30 * s * dir, vy: Math.cos(a) * 8 * s,
      life: rand(260, 420), size: rand(0.5, 0.9), color: colors[i % colors.length], shrink: true, fade: 0.9 });
  }
}

export default {
  label: 'Cape swirl',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s;
    await shift(g, 'vampire');
    const dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 14 * s, 550);
    // The cape drawn up...
    p.variant = 'vcloak';
    pulse(me, 'squash');
    await wait(320, g);
    // ...and the twirl, twice round: the wind sweeps the pest away.
    for (let i = 0; i < 2 * TURN.length; i++) {
      const [view, face, look] = TURN[i % TURN.length];
      setShape(me, view === 'side' ? 'side' : 'normal', view, face * dir); snapShape(me);
      p.variant = look;
      whirl(me, dir);
      if (i === 3) mite.hit = 1;
      if (i === 4 && mite.alive && !mite.foe) miteTo(g, mite, mite.x + dir * 6 * s, 240).catch(() => {});
      await wait(75, g);
    }
    mite.hit = 0;
    killMite(mite);
    // The flourish: facing it with the cape wide.
    setShape(me, 'normal', 'front'); snapShape(me);
    p.variant = 'vswirl';
    pulse(me, 'stretch');
    await wait(450, g);
    p.variant = null; p.eyes = 'center';
  },
};
