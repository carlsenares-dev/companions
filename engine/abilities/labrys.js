// The labrys, a war god's double axe: it tosses its spear up, the spear bursts into flame at the
// top of its spin and comes down a great double-headed axe, and it catches it. It crouches with
// the axe raised behind its head, leaps high at the pest, hangs at the top of the leap with the
// axe drawn all the way back, then comes crashing down and buries the axe in the ground where the
// pest is: a blast of dust and fire, the ground cracks wide and everyone near jumps. It wrenches
// the axe free, tosses it up again and catches its spear.
//
// It needs block arms, a spear it carries (its weapon) and a "labrys" among its own items
// (weapons.js); the flash of the swap takes its outfit's fire (fire.js).

import { wait, animate, lerp, clamp, rand, pick, paced, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { EMPTY, weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, itemProp, shove, groundOf } from './weapons.js';
import { fireOf } from './fire.js';
import { slam } from './warleap.js';

const AXE = 'labrys';
const HEAD = 9;                  // from its grip to the middle of the axe's head, its pixels
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];
const RAISED = 2.7, BACK = 3.75, DRAWN = 4.05, STRUCK = 1.12;   // the arm's turn out from hanging (radians, forward)

// The arm turned `out` and what it grips pointing along it, `bend` further forward.
const hold = (me, out, bend = 0) => holdAt(me, out, Math.PI - out + bend);

// One weapon for another, with a flourish: the arm goes up, the weapon is tossed spinning into the
// air, bursts into flame at the top and comes down as the other, into the raised hand. angle: where
// the one in its hand points now (from pointing up, clockwise, as if it faced right).
export async function swap(g, from, to, angle) {
  const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), out0 = typeof p.armR === 'number' ? p.armR : 0;
  p.grip = from;
  await animate(220, g, t => holdAt(me, lerp(out0, RAISED, easeOut(t)), lerp(angle, 0, easeOut(t))));
  // Up it goes, spinning around its middle.
  let px = itemPx(me, from), mid = reachOf(px) / 2;
  const start = along(me, fist(me), 0, mid), top = { x: start.x, y: start.y - 14 * s };
  p.grip = EMPTY;
  const item = itemProp(me, from, { x: 0, y: 0, front: true });
  const place = (c, angle) => Object.assign(item, along(me, c, angle, -mid), { angle });
  try {
    await animate(400, g, t => {
      const k = easeOut(t);
      place({ x: lerp(start.x, top.x, k), y: lerp(start.y, top.y, k) }, k * Math.PI * 4);
      if (Math.random() < 0.4) fx.emit({ kind: 'square', x: item.x, y: item.y, life: 200, size: 0.4, color: '#FFFFFF', fade: 0.7 });
    });
    // A ring of flame bursts out, and it's the other.
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * Math.PI * 2;
      fx.emit({ kind: 'square', x: top.x, y: top.y, vx: Math.cos(a) * 16 * s, vy: Math.sin(a) * 16 * s, life: 420, size: 0.8, color: fire[1 + (k % 3)], shrink: true, fade: 1 });
    }
    fx.burst(top.x, top.y, s, fire.slice(0, 4), 14, 10, 0, 420);
    fx.burst(top.x, top.y, s, ['#FFFFFF', '#FFFFFF', fire[0]], 8, 6, 0, 260);
    fx.star(top.x - 3 * s, top.y - 2 * s, 420); fx.star(top.x + 4 * s, top.y + 3 * s, 360);
    item.px = px = itemPx(me, to); mid = reachOf(px) / 2;
    // Down into its hand.
    await animate(320, g, t => {
      const c = along(me, fist(me), 0, mid), k = t * t;
      place({ x: lerp(top.x, c.x, k), y: lerp(top.y, c.y, k) }, (1 - k) * Math.PI * 2);
    });
  } finally { props.delete(item); }
  p.grip = to;
  hold(me, RAISED);
  const h = fist(me);
  fx.burst(h.x, h.y, s, ['#FFFFFF', '#FFF1C1', '#FFD54A'], 8, 7, 0, 260);
  fx.star(h.x, h.y - 2 * s, 320);
  pulse(me, 'stretch');
  await wait(220, g);
}

export default {
  label: 'Double axe',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, spear = weaponOf(me), fire = fireOf(me), duel = !!mite.foe;
    if (!itemPx(me, AXE).length) return;
    const a0 = carryAngle(me);
    const ground = () => groundOf(mite);
    setShape(me, 'side', 'side', dir);
    await wait(duel ? 80 : 180, g);
    try {
      await swap(duel ? paced(g, 0.55) : g, spear, AXE, a0);
      // Down into a crouch, the axe raised behind its head.
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      p.legs = 'spread';
      await animate(duel ? 240 : 420, g, t => {
        hold(me, lerp(RAISED, BACK, easeInOut(t)));
        me.rot = -dir * 0.06 * easeOut(t);
        if (Math.random() < 0.3) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - rand(0, 1) * s, vx: rand(-4, 4) * s, vy: -rand(2, 6) * s,
          life: rand(300, 480), size: rand(0.5, 0.9), color: pick(DUST), shrink: true, fade: 0.7 });
      });
      // A leap at it: up high, the axe drawn all the way back at the top, where it hangs a moment...
      const high = clamp((me.bbox ? me.bbox.t : me.y - 24 * s) - 3 * s, 8 * s, 30 * s);
      const land = () => (Math.abs(mite.x - me.x) > 11 * s ? mite.x - dir * 10 * s : me.x);   // the axe's head comes down on it
      pulse(me, 'stretch');
      setShape(me, 'side', 'side', dir);
      Object.assign(p, { legs: 'walk', stride: 1.2 });
      fx.burst(me.x, me.y, s, DUST, 12, 10, 20, 460);
      const x0 = me.x, half = () => lerp(x0, land(), 0.75);
      await shove(g, half, duel ? 480 : 760, easeOut, t => {
        me.jump = high * Math.sin(Math.PI / 2 * Math.min(1, t * 1.25));
        hold(me, lerp(BACK, DRAWN, easeOut(t)));
        me.rot = dir * lerp(-0.06, -0.12, t);
        p.tail = 0.5 + 0.7 * t;
      });
      // ...and down it crashes, the axe coming over its head.
      const x1 = me.x;
      me.moving = true;
      await shove(g, () => lerp(x1, land(), 1), duel ? 190 : 240, t => t, t => {
        me.jump = high * (1 - t * t);
        hold(me, lerp(DRAWN, STRUCK, t * t), 0.15 * t);
        me.rot = dir * lerp(-0.12, 0.14, t);
        if (t > 0.4) {
          const q = along(me, fist(me), gripAngle(me), HEAD);
          for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: q.x + rand(-2, 2) * s, y: q.y + rand(-2, 2) * s, life: 160, size: 0.55, color: k ? '#FFFFFF' : fire[1], fade: 0.7 });
        }
      });
      // Impact: the axe bites into the ground on the pest.
      me.jump = 0; p.tail = 0;
      me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
      me.shape = { ...me.shapes.sideSquash };
      Object.assign(p, { legs: 'spread', stride: 0 });
      const head = along(me, fist(me), gripAngle(me), HEAD), at = { x: head.x, y: ground() };
      mite.hit = 1;
      killMite(mite);
      slam(me, at.x, at.y, 2, true);
      fx.burst(at.x, at.y - 2 * s, s, ['#FFFFFF', '#FFFFFF', ...fire.slice(0, 3)], 16, 16, 0, 360);
      fx.star(at.x, at.y - 5 * s, 520); fx.star(at.x - 6 * s, at.y - 2 * s, 380); fx.star(at.x + 6 * s, at.y - 3 * s, 380);
      await wait(90, g);                                   // (a beat of stillness, for the weight of it)
      await animate(duel ? 200 : 360, g, t => { me.bob = Math.round(Math.sin(t * Math.PI * 7) * (1 - t) * 0.8 * s); me.rot = dir * 0.14 * (1 - easeOut(t) * 0.5); });
      me.bob = 0;
      if (!duel) await wait(260, g);
      // It wrenches the axe free and stands.
      p.legs = 'stand';
      setShape(me, 'side', 'side', dir);
      await animate(duel ? 180 : 320, g, t => { hold(me, lerp(STRUCK, RAISED, easeInOut(t)), 0.15 * (1 - t)); me.rot = dir * 0.07 * (1 - t); });
      me.rot = 0;
      if (!duel) await wait(160, g);
      // And back to its spear.
      await swap(duel ? paced(g, 0.35) : g, AXE, spear, Math.PI - RAISED);
      await animate(duel ? 120 : 260, g, t => holdAt(me, lerp(RAISED, 0, easeInOut(t)), lerp(0, a0, easeInOut(t))));
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', legs: 'stand', stride: 0, tail: 0 });
      me.rot = 0; me.jump = 0; me.bob = 0; me.moving = false;
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(duel ? 60 : 180, g);
  },
};
