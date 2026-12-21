// Into the basket, as Krampus does with the naughty: side-on, he lets the pest come, lunges and
// grabs it, and flings it up over his head and his horns into the wicker basket on his back. The
// basket jolts and shakes (it's kicking in there), he grins and stomps off a few steps with his
// catch, chain clanking. In a duel the other is stuffed in the same way and taken away for a moment.
//
// stuffIn() is the grab and the fling on their own, for anything with a place and a size (a pest,
// the duel's stand-in, or a companion: Krampus carrying off the evil one Santa's list found,
// rounds.js); basketPoint() is where the basket's mouth is ("basket": [col, row] in his design's
// body and side view).

import { wait, animate, lerp, clamp, rand, pick, chance, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { miteTo } from '../acts.js';
import { EMPTY, shove } from './weapons.js';
import { bodyPoint } from './snooze.js';
import { clank } from './chainrattle.js';

const REACH = 1.45;              // his arm held out to grab (radians out from hanging, forward)
const OVER = 3.9;                // ... and flung up and back over his shoulder
const DUST = ['#E9E2D8', '#D8CFC2'];

// The mouth of the basket on his back on screen, front or side-on, turned with him.
export function basketPoint(me) {
  const body = me.design.body, side = me.view === 'side' && body.side;
  return bodyPoint(me, (side ? body.side.basket : body.basket) || [0, 0]);
}

// The basket jolts and shakes a while (ms): something is kicking in there. Bits of it (colors) and
// dust fly out of the top now and then.
export async function kicking(g, ms, colors) {
  const me = g.me, s = me.s;
  me.rotAround = 'feet';
  try {
    await animate(ms, g, t => {
      me.rot = (Math.floor(t * ms / 90) % 2 ? 1 : -1) * 0.035 * (1 - t * 0.5);
      if (Math.random() < 0.12) {
        const b = basketPoint(me);
        fx.emit({ kind: 'square', x: b.x + rand(-2, 2) * s, y: b.y, vx: rand(-6, 6) * s, vy: -rand(5, 10) * s, g: 50 * s, life: 340, size: 0.55, color: pick([...colors, ...DUST]), fade: 1 });
      }
    });
  } finally { me.rot = 0; }
}

// He grabs `thing` (anything with x, y, s and alpha: its middle, its size) in front of him, side-on
// toward dir, and flings it up over his head into his basket, where it's gone from view (alpha 0).
// onGrab() runs as he gets hold of it; false from it means he missed (it got away), and he stops
// there. Returns whether it's in.
export async function stuffIn(g, thing, dir, { onGrab = () => true, spin = 0 } = {}) {
  const me = g.me, s = me.s, p = me.pose, s0 = thing.s;
  setShape(me, 'side', 'side', dir);
  const keep = p.grip;
  p.grip = EMPTY;                                            // (his switches tucked away a moment)
  try {
    // A lunge, and he's got it.
    pulse(me, 'sideSquash');
    await wait(110, g);
    p.armR = REACH;
    await shove(g, me.x + dir * 2 * s, 120);
    if (onGrab() === false) {
      await wait(250, g);
      return false;
    }
    // Up and over his head, into the basket.
    const from = { x: thing.x, y: thing.y }, high = 14 * s;
    await animate(460, g, t => {
      p.armR = lerp(REACH, OVER, easeOut(t));
      const to = basketPoint(me), k = easeOut(t);
      thing.x = lerp(from.x, to.x, k);
      thing.y = lerp(from.y, to.y, k) - 4 * high * k * (1 - k);
      thing.s = Math.max(1, Math.round(lerp(s0, s0 * 0.5, t)));
      if (spin) thing.rot = spin * t * Math.PI * 2;
    });
    thing.alpha = 0;
    if (spin) thing.rot = 0;
    const b = basketPoint(me);
    fx.burst(b.x, b.y, s, DUST, 6, 6, 20, 300);
    pulse(me, 'sideSquash');
    clank(me, { notes: 1, links: 2 });
    p.armR = 'side';
    return true;
  } finally {
    p.grip = keep;
    if (p.armR !== 'side') p.armR = 'side';
  }
}

export default {
  label: 'Stuffs it into his basket',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(200, g);
    await miteTo(g, mite, me.x + dir * 11 * s, 600);
    // Grabbed (in a duel, if the other is still there), flung in, and it's taken away.
    const caught = await stuffIn(g, mite, dir, { onGrab: () => {
      mite.hit = 1;
      mite.ledge = null;
      return !mite.foe || mite.mode === 'held';
    } });
    mite.hit = 0;
    if (!caught) { p.eyes = 'center'; return; }
    await kicking(g, mite.foe ? 500 : 800, mite.colors.slice(0, 2));
    mite.alive = false;                                      // (carried off: in a duel, for a moment)
    if (!mite.foe) {
      props.delete(mite);
      // Off he stomps with his catch, grinning.
      const q = me.anchor && baseOf(me.anchor)?.geom();
      p.eyes = 'closed';
      const x = q ? clamp(me.x + dir * rand(14, 22) * s, q.x1 + 10 * s, q.x2 - 10 * s) : me.x;
      if (q && Math.abs(x - me.x) > 4 * s) await travelTo({ ledge: baseOf(me.anchor), dx: x - q.x1, rest: 'stand' }, g, 'walk');
      setShape(me, 'normal', 'front');
      p.eyes = chance(0.5) ? 'closed' : 'center';
      clank(me, { notes: 1, links: 2 });
      await wait(400, g);
    }
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
  },
};
