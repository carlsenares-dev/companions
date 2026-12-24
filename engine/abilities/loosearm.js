// An arm that comes off. It waves to you so heartily that its arm flies off, turning over in the air,
// and lands a little way away. It looks at its empty sleeve, looks at the arm, and begs your pardon.
// The arm gets up on its fingers and comes back by itself, inching along like a caterpillar, hops up
// into its sleeve, and a twist makes it fast again.
//
// looseArm(me) is the arm on its own, a prop drawn as its design draws the right one (so it wears its
// skin): (x, y) is its middle, `rot` how far it's turned from hanging down; on the ground, `crawl` is
// the way its fingers point (-1, 1) and (x, y) is under it. shoulder(me) is where it belongs,
// screwIn(g) the twist. For its other moves too (armerang.js, sixfeetunder.js).

import { env, wait, animate, lerp, clamp, easeOut, easeInOut } from '../core.js';
import { setShape, pointOf, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, square } from '../pixels.js';
import { armOf } from '../arms.js';
import { inkAt } from '../ink.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { roomBeside } from './roombeside.js';
import { designOf } from './weapons.js';

const CLOTH = ['#6B4A6E', '#523754', '#CFC3A8'];     // threads and lint
const INCH = 2.4;                                    // how far it gets with every hump (its pixels)

// Its arm's cells, hanging down, (0, 0) at its middle.
export function armCells(me) {
  const { body } = designOf(me), { rows, width: w, key } = armOf(body.arms, 'R');
  return rows.flatMap((row, k) => [...row].flatMap((ch, j) => (ch === '.' ? [] : [square(j - w / 2, k - rows.length / 2, '@' + ch, inkAt(body, key, j, k))])));
}

// The arm lying on the ground, its fingers toward dir, flat or (humped) with its middle up: the cells
// of a caterpillar's step, (0, 0) at its middle on the ground.
const HUMP = [[-1, 0], [-1, 1], [0, 2], [1, 1], [1, 0]];            // where each of its five parts goes: along, up
function crawling(px, dir, humped) {
  return px.map(([j, k, t, ink]) => {
    const part = Math.round(k + 2.5), [along, up] = humped ? HUMP[part] : [part - 2, 0];
    return square(dir * along - 0.5, -(up + (j < 0 ? 2 : 1)), t, ink);
  });
}

export function looseArm(me, { behind = false } = {}) {
  const px = armCells(me), arm = { kind: 'loosearm', owner: me, x: me.x, y: me.y, rot: 0, crawl: 0, humped: false };
  arm[behind ? 'draw' : 'drawFront'] = now => {
    const ctx = env.ctx, s = me.s;
    if (arm.crawl) { blit(crawling(px, arm.crawl, arm.humped), arm.x, arm.y, s, now, me.look); return; }
    ctx.save();
    ctx.translate(Math.round(arm.x), Math.round(arm.y));
    ctx.rotate(arm.rot);
    blit(px, 0, 0, s, now, me.look);
    ctx.restore();
  };
  props.add(arm);
  return arm;
}

// The middle of its right arm where it belongs, as it stands now.
export const shoulder = me => pointOf(me, me.view === 'side' ? [me.design.body.side.armCol + 0.5, me.design.body.arms.row + 2] : [11.5, me.design.body.arms.row + 2]);

// The arm is back in its sleeve: a couple of twists, and it's fast.
export async function screwIn(g) {
  const me = g.me, p = me.pose, s = me.s;
  p.armR = 'side';
  for (let k = 0; k < 2; k++) {
    const q = shoulder(me);
    fx.burst(q.x, q.y - 2 * s, s, CLOTH, 3, 4, 20 * s, 260);
    await animate(170, g, t => { p.armR = 0.5 * Math.sin(t * Math.PI); });
  }
  p.armR = 'side';
  pulse(me, 'squash');
  const q = shoulder(me);
  fx.star(q.x + s, q.y - 2 * s, 320);
}

export default {
  label: 'Waves until his arm comes off',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const room = me.anchor && roomBeside(me, 14, { gap: 0, prefer: 1 });
    setShape(me, 'normal', 'front');
    // A wave, a bigger one...
    p.variant = 'smile';
    await animate(1300, g, t => { p.armR = 2.3 + 0.55 * (0.5 + t) * Math.sin(t * Math.PI * 9); });
    if (!room) { Object.assign(p, { armR: 'side', variant: null }); return; }
    const ground = () => room.ledge.geom()?.y ?? me.y, side = room.side;
    let arm = null;
    try {
      // ...and off it goes, turning over and over.
      p.armR = 'none';
      arm = looseArm(me);
      const from = { x: me.x + 7 * s, y: me.y - 10 * s }, land = me.x + side * 17 * s;
      fx.burst(from.x, from.y + 3 * s, s, CLOTH, 6, 7, 30 * s, 380);
      p.eyes = side > 0 ? 'right' : 'left';
      await animate(620, g, t => {
        arm.x = lerp(from.x, land, t); arm.y = lerp(from.y, ground() - s, t) - 4 * 7 * s * t * (1 - t);
        arm.rot = lerp(Math.PI, side * Math.PI * 4.5, t);
      });
      Object.assign(arm, { rot: 0, crawl: -side, y: ground() });   // flat on the ground, its fingers toward him
      fx.puff(arm.x, ground() - s, s * 0.6);
      await animate(200, g, t => { arm.y = ground() - Math.sin(t * Math.PI) * 1.5 * s; });
      // He looks at his sleeve, and at the arm.
      p.variant = 'oh'; p.eyes = 'wide';
      await wait(520, g);
      p.eyes = 'down';
      await wait(420, g);
      p.variant = null; p.eyes = 'center';
      await say(g, 'Pardon me!', 900);
      p.eyes = side > 0 ? 'right' : 'left';
      // It comes back on its own, a hump at a time.
      const home = me.x + side * 8 * s, humps = Math.max(2, Math.ceil(Math.abs(arm.x - home) / (INCH * s)));
      const x0 = arm.x;
      for (let k = 0; k < humps; k++) {
        await animate(300, g, t => {
          arm.humped = t > 0.25 && t < 0.7;
          arm.x = lerp(x0, home, (k + easeInOut(t)) / humps); arm.y = ground();
        });
        await wait(60, g);
      }
      // Up into its sleeve.
      p.eyes = 'down';
      const at = shoulder(me), x1 = arm.x;
      arm.crawl = 0;
      await animate(420, g, t => {
        const k = easeOut(t);
        arm.x = lerp(x1, at.x, k); arm.y = lerp(ground() - s, at.y, k) - Math.sin(t * Math.PI) * 5 * s;
        arm.rot = side * (Math.PI / 2) * (1 - clamp(t * 1.2, 0, 1));
      });
      props.delete(arm); arm = null;
      await screwIn(g);
      p.eyes = 'center'; p.variant = 'smile';
      await wait(600, g);
    } finally {
      if (arm) props.delete(arm);
      Object.assign(p, { armR: 'side', variant: null, eyes: 'center' });
    }
  },
};
