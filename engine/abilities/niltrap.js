// The Lisp Alien and a pest: it swings its flag, and out of it fly two brackets, one down on either
// side of the pest. It runs into the one, turns round, runs into the other, and they close, until
// what's between them is nil: nothing at all. The word floats up, and that was that.
//
// In a duel the brackets stay out of it: a pair never goes around another companion. It throws just
// the closing one, which is shaped like a boomerang and comes back like one. It works from afar, so
// it keeps its distance ("range": "far"). (The brackets: brackets.js.)

import { env, wait, animate, clamp, lerp, easeOut, easeInOut, readable } from '../core.js';
import { handPoint, setShape, pulse } from '../companion.js';
import { miteTo, standHere } from '../acts.js';
import { props } from '../stage.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';
import { around, bracketsProp, drawBracket } from './brackets.js';
import { knockFlying } from './knockback.js';

const TALL = 11;                       // the brackets' height round a pest (its pixels)
const WIDE = 8;                        // how far out they land on either side of it
const REST = 2.4;                      // how its arm holds the flag (as in its design: radians from hanging down)

// The flag swung from `from` to `to` (radians its arm is out from hanging down).
const swing = (g, from, to, ms) => animate(ms, g, t => { g.me.pose.armR = lerp(from, to, easeInOut(t)); });

// What's left between them: "nil", rising off where it was.
function nilProp(me, x, y) {
  const word = { kind: 'nil', owner: me, up: 0, alpha: 1, drawFront() {
    const r = readable(me.s), u = Math.max(1, Math.round(r * 0.9));
    drawText(env.ctx, 'NIL', x - textWidth('NIL', u) / 2, y - (7 + word.up) * me.s - 4.5 * (r - me.s), u, me.look.color('@F', 0, 0, 0));
  } };
  props.add(word);
  return word;
}

async function trap(g, mite, dir) {
  const me = g.me, p = me.pose, s = me.s, pair = bracketsProp(me);
  let word = null;
  try {
    await swing(g, REST, 2.95, 260);
    // One swing each: the far one first, then the one on this side, each in an arc out of the flag.
    const x = mite.x, y = mite.y;
    for (const side of [dir, -dir]) {
      const from = handPoint(me, 'R'), it = side < 0 ? pair.left : pair.right, far = x + side * WIDE * s;
      const throwing = swing(g, 2.95, 1.7, 150);
      throwing.catch(() => {});
      await animate(330, g, t => {
        Object.assign(it, { x: lerp(from.x, far, t), y: lerp(from.y, y, t) - 4 * 9 * s * t * (1 - t), h: lerp(4, TALL, t) });
      });
      fx.burst(far, y - s, s, ['#E9E2D8', '#D8CFC2'], 4, 5, 0, 260);
      await throwing;
      if (side === dir) await swing(g, 1.7, 2.95, 130);
    }
    // It runs into the one, and into the other.
    for (const [side, ms] of [[dir, 260], [-dir, 380], [dir, 300]]) {
      const it = side < 0 ? pair.left : pair.right, at = it.x;
      await miteTo(g, mite, x + side * (WIDE - 4) * s, ms);
      it.x = at + side * s;
      await wait(70, g);
      it.x = at;
    }
    miteTo(g, mite, x, 240).catch(() => {});
    p.eyes = 'wide';
    // Shut they go.
    const size = mite.s;
    await swing(g, 1.7, REST, 200);
    await animate(420, g, t => {
      const gap = lerp(WIDE, 0.5, easeInOut(t));
      around(me, pair, x, y, gap, TALL);
      mite.s = Math.max(1, Math.round(size * clamp(gap / 4, 0.2, 1)));
    });
    mite.alive = false;
    props.delete(mite);
    fx.burst(x, y - 5 * s, s, [...mite.colors.slice(0, 2), '#FFFFFF'], 9, 9, 0, 340);
    word = nilProp(me, x, y);
    // They open again to show it: nothing there.
    await animate(260, g, t => { around(me, pair, x, y, lerp(0.5, 8, easeOut(t)), TALL); });
    p.eyes = 'center';
    pulse(me, 'stretch');
    await wait(520, g);
    await animate(420, g, t => { pair.alpha = 1 - t; word.up = 5 * t; word.alpha = 1 - t * t; });
  } finally {
    props.delete(pair);
    if (word) props.delete(word);
  }
}

// The closing bracket as a boomerang: out to the other one, and back into its hand.
async function boomerang(g, mite, dir) {
  const me = g.me, s = me.s, aim = { x: mite.x, y: mite.y - 5 * mite.s };
  const b = { kind: 'boomerang', owner: me, x: 0, y: 0, turn: 0, drawFront() {
    const ctx = env.ctx, H = 8;
    ctx.save();
    ctx.translate(Math.round(b.x), Math.round(b.y));
    ctx.rotate(b.turn);
    drawBracket(me, 1, -2 * s, H / 2 * s, H);
    ctx.restore();
  } };
  await swing(g, REST, 3, 260);
  const throwing = swing(g, 3, 1.6, 140), from = handPoint(me, 'R'), far = Math.abs(aim.x - from.x);
  throwing.catch(() => {});
  Object.assign(b, from);
  props.add(b);
  try {
    const ms = clamp(far / s * 9, 240, 560);
    await animate(ms, g, t => Object.assign(b, { x: lerp(from.x, aim.x, t), y: lerp(from.y, aim.y, t) - 4 * 5 * s * t * (1 - t), turn: dir * t * Math.PI * 4 }));
    const back = animate(ms * 1.2, g, t => {
      const h = handPoint(me, 'R');
      Object.assign(b, { x: lerp(aim.x, h.x, t), y: lerp(aim.y, h.y, t) - 4 * 9 * s * t * (1 - t), turn: dir * (4 + t * 4) * Math.PI });
    });
    back.catch(() => {});
    await knockFlying(g, mite, dir, { far: 9, high: 7, ms: 520 });
    await back;
  } finally { props.delete(b); }
  await swing(g, 1.6, REST, 160);
}

export default {
  label: 'Puts brackets round a pest until it\'s nil',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    standHere(me);
    setShape(me, 'normal', 'front', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(260, g);
    try { await (mite.foe ? boomerang(g, mite, dir) : trap(g, mite, dir)); }
    finally { Object.assign(p, { armR: 'side', eyes: 'center' }); }
  },
};
