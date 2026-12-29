// Washing its food, as raccoons do (the raccoon): a little pond fills up beside it in its ring of
// pebbles, and it squats down at the edge, an apple in its little hands. In it goes, and it rubs and
// rubs it in the water, drops flying, then holds it up dripping and shiny (a twinkle), turns to you
// and munches it bite by bite down to the core. The pond drains away again.

import { may, env, wait, animate, lerp, clamp, chance, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere, lookAround } from '../acts.js';
import { props } from '../stage.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { pawsOf } from './pebble.js';
import { pond, rise, sink, pondRoom, walkOver, waterOf, waterLine } from './pond.js';
import { drops } from './water.js';
import { APPLE, crumbs } from './snack.js';

const R = 6;                     // the pond's size: the water reaches this far either side of its middle
const DIP = 0.55;                // its arm out and down into the water (radians forward from hanging down)
const UP = 2.3;                  // ...and held up high
const HOLD = -1.15;              // both hands at its chest, holding it (seen from the front)

// It turns the apple between its paws, rubs it clean, inspects it and eats it.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes, variant, armsFront, armL, armR } = p, { target, view, face } = me;
  if (!me.anchor) return;
  const shape = { ...me.shape };
  setShape(me, 'normal', 'front');
  const food = { kind: 'apple', owner: me, alpha: 0, bites: 0, turn: 0, lift: 0, drawFront(now) {
    const s = me.s, at = pawsOf(me), ctx = env.ctx;
    ctx.save();
    ctx.translate(at.x, Math.min(at.y + (1 - food.lift) * s, me.y)); ctx.rotate(food.turn);
    ctx.scale(1 - Math.abs(food.turn) * 0.45, 1);
    blit(APPLE[food.bites], 0, 0, s, now, null);
    ctx.restore();
  } };
  props.add(food);
  try {
    p.eyes = 'down';
    await wait(650, g);
    p.armsFront = true;
    await animate(950, g, t => {
      const q = easeInOut(t);
      food.alpha = q; food.turn = 0.24 * q;
      p.armL = p.armR = HOLD * q;
    });
    for (const turn of [-0.28, 0.28, -0.24]) {
      const from = food.turn;
      await animate(1000, g, t => {
        food.turn = lerp(from, turn, easeInOut(t));
        p.armL = HOLD + food.turn; p.armR = HOLD - food.turn;
      });
    }
    for (const side of [-1, 1]) {
      const from = food.turn;
      p.eyes = side < 0 ? 'left' : 'right';
      await animate(750, g, t => { food.turn = lerp(from, side * 0.35, easeInOut(t)); });
      await wait(500, g);
    }
    await animate(800, g, t => { food.turn = 0.35 * (1 - easeInOut(t)); food.lift = 1.65 * easeInOut(t); });
    p.eyes = 'closed';
    for (let b = 1; b < APPLE.length; b++) {
      p.variant = 'munch';
      await wait(430, g);
      food.bites = b; p.variant = null;
      await wait(420, g);
    }
    await animate(900, g, t => {
      const q = 1 - easeInOut(t);
      food.alpha = q; food.lift = 1.65 * q;
      p.armL = p.armR = HOLD * q;
    });
  } finally {
    props.delete(food);
    Object.assign(me, { target, shape, view, face });
    Object.assign(p, { eyes, variant, armsFront, armL, armR });
  }
}

export default {
  label: 'Washes food',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const first = chance(0.5) ? 1 : -1;
    let side = 0, room = null;
    for (const k of [first, -first]) if (!room && (room = pondRoom(me, R, me.x + k * (R + 10) * s))) side = Math.sign(room.x - me.x) || k;
    if (!room && !me.idle && me.anchor && baseOf(me.anchor) !== FLOOR) {
      const q = FLOOR.geom();
      await travelTo({ ledge: FLOOR, dx: clamp(me.x, q.x1 + 30 * s, Math.max(q.x1 + 30 * s, castleLeft() - 30 * s)) - q.x1, rest: 'stand' }, g);
      for (const k of [first, -first]) if (!room && (room = pondRoom(me, R, me.x + k * (R + 10) * s))) side = Math.sign(room.x - me.x) || k;
    }
    if (!room) { await lookAround(g); return; }
    const water = pond(me, room.ledge, room.x, { r: R, look: 'pond' });
    let food = null;
    try {
      await rise(g, water);
      // To the edge, squatting down facing the water, an apple in its hands.
      if (!(await walkOver(g, room.ledge, room.x - side * (R + 6) * s))) return;
      turnTo(me, side);
      await wait(250, g);
      food = { kind: 'apple', owner: me, bites: 0, shine: false };
      food.drawFront = now => {
        const at = me.view === 'side' ? handPoint(me, 'R') : pawsOf(me);
        blit(APPLE[food.bites], at.x, Math.min(at.y + 3 * s, me.y), s, now, null);
      };
      props.add(food);
      fx.star(handPoint(me, 'R').x, handPoint(me, 'R').y - 2 * s, 360);
      setShape(me, 'sideSquash', 'side', side);
      await wait(300, g);
      // In the water it goes: rub, rub, rub.
      const line = waterLine(water), colors = waterOf(water);
      await animate(300, g, t => { p.armR = DIP * easeOut(t); });
      for (let k = 0; k < 8; k++) {
        await animate(130, g, t => { p.armR = DIP + (k % 2 ? -0.18 : 0.18) * Math.sin(Math.PI * t); });
        const h = handPoint(me, 'R');
        if (k % 2 === 0) drops(me, h.x, Math.min(h.y, line), colors, { n: 3, speed: 14, life: 420 });
        pulse(me, 'sideSquash');
      }
      // Up it comes, dripping and shiny.
      setShape(me, 'side', 'side', side);
      await animate(380, g, t => { p.armR = lerp(DIP, UP, easeOut(t)); });
      const h = handPoint(me, 'R');
      drops(me, h.x, h.y + 2 * s, colors, { n: 4, speed: 8, up: 0.2, life: 500 });
      fx.star(h.x + 2 * s, h.y - 2 * s, 420);
      p.eyes = 'up';
      await wait(600, g);
      // Facing you, it munches it down to the core.
      setShape(me, 'normal', 'front');
      Object.assign(p, { armsFront: true, armL: HOLD, armR: HOLD, eyes: 'center' });
      await wait(250, g);
      for (let b = 1; b < APPLE.length; b++) {
        for (let k = 0; k < 2; k++) {
          p.variant = 'munch';
          crumbs(me.x, me.y - 5 * s, s, 'apple', 3);
          await wait(200, g);
          p.variant = null;
          await wait(170, g);
        }
        food.bites = b;
      }
      p.eyes = 'closed';
      await wait(400, g);
      props.delete(food); food = null;
      fx.heart(me.x, me.y - 14 * s, s);
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side' });
      await wait(300, g);
      await sink(g, water);
    } finally {
      if (food) props.delete(food);
      props.delete(water);
      Object.assign(p, { variant: null, armsFront: false, armL: 'side', armR: 'side', eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
  },
};
