// Washing its food, as raccoons do (the raccoon): a little pond fills up beside it in its ring of
// pebbles, and it squats down at the edge, an apple in its little hands. In it goes, and it rubs and
// rubs it in the water, drops flying, then holds it up dripping and shiny (a twinkle), turns to you
// and munches it bite by bite down to the core. The pond drains away again.

import { wait, animate, lerp, clamp, chance, easeOut } from '../core.js';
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

export default {
  label: 'Washes food',
  size: 'medium',
  async idle(g) {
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
