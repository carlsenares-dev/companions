// Dealing with pests the raccoon's way. Mostly it catches the pest and eats it like a snack: it crouches,
// wiggles, pounces, and sits up with the pest held in both little hands, munching away, crumbs
// flying, until it's gone; a pat on the tummy. Or a scratch flurry (scratchflurry.js), or a banana
// peel to slip on (bananapeel.js), tossed in its way. In a duel (fights.js) it scratches up close
// or tosses the peel from afar; nobody gets eaten.

import { wait, animate, lerp, weighted, easeOut } from '../core.js';
import { setShape, pulse, pointOf } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { groundOf } from './weapons.js';
import scratchflurry from './scratchflurry.js';
import bananapeel from './bananapeel.js';

const HOLD = -1.15;              // both hands brought in to its chest, holding (radians out from hanging down)

const munch = {
  label: 'Catches it and eats it like a snack',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || me.face || 1;
    if (mite.foe) return scratchflurry.attack(g, mite);           // (nobody gets eaten in a duel)
    let held = null;
    await miteTo(g, mite, me.x + dir * 16 * s, 800);
    if (!mite.alive) return;
    turnTo(me, dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    try {
      // A crouch and a wiggle...
      setShape(me, 'sideSquash', 'side', dir);
      me.rotAround = 'feet';
      await animate(500, g, t => { me.rot = 0.05 * Math.sin(t * Math.PI * 6); });
      me.rot = 0;
      // ...and a pounce, right onto it.
      const x0 = me.x, to = mite.x - dir * 2 * s, ground = groundOf(mite);
      setShape(me, 'side', 'side', dir);
      await animate(380, g, t => { me.x = lerp(x0, to, t); me.jump = 9 * s * Math.sin(Math.PI * t); });
      me.jump = 0;
      pulse(me, 'sideSquash');
      fx.burst(me.x, ground - s, s, ['#EDE7DF', '#D8CFC2'], 5, 6, 10, 260);
      // Sitting up with it in both hands (in front of it now).
      mite.ledge = null;
      held = mite.draw;
      mite.drawFront = held; mite.draw = null;
      setShape(me, 'normal', 'front');
      p.armsFront = true;
      p.armL = p.armR = HOLD;
      const paws = () => pointOf(me, me.design.body.paws || [7, 12]);
      const follow = () => { const q = paws(); mite.x = q.x; mite.y = q.y + 2 * s; };
      await animate(250, g, follow);
      // Munch, munch, munch: bits flying, the pest getting smaller.
      for (let k = 0; k < 5; k++) {
        p.variant = 'munch';
        follow();
        const m = pointOf(me, me.design.body.mouths?.[0] || [7, 9]);
        fx.burst(m.x, m.y + s, s, mite.colors, 3, 6, 40, 300);
        await animate(200, g, follow);
        p.variant = null;
        await animate(180, g, follow);
        if (k === 3) mite.alpha = 0.5;
      }
      mite.alive = false;
      props.delete(mite);
      p.armL = p.armR = 'side';
      p.armsFront = false;
      // All gone: a pat on the tummy.
      p.eyes = 'closed';
      p.armsFront = true;
      for (let k = 0; k < 2; k++) {
        await animate(160, g, t => { p.armR = -0.6 * t; });
        pulse(me, 'squash');
        await animate(160, g, t => { p.armR = -0.6 * (1 - t); });
      }
      fx.heart(me.x, me.y - 16 * s, s);
      await wait(400, g);
    } finally {
      if (held) { mite.draw = held; mite.drawFront = null; }
      if (mite.alive && !mite.ledge) killMite(mite);              // (cut short with it in its hands: it's done for)
      Object.assign(p, { variant: null, armsFront: false, armL: 'side', armR: 'side', eyes: 'center' });
      me.rot = 0; me.jump = 0;
    }
  },
};

const MOVES = [
  { id: 'munch', move: munch, near: 3, far: 2, duel: 0 },
  { id: 'scratch', move: scratchflurry, near: 2, far: 1, duel: 2 },
  { id: 'peel', move: bananapeel, near: 1, far: 2, duel: 1.5, reach: 44 },
];
const FAR = 20;

export default {
  label: 'Munches it, scratches, or a banana peel',
  range: 'near',
  moves: MOVES.filter(m => m.duel > 0),
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
