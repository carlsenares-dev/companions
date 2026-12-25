// A pest! The little mine goes under a tile and waits. The pest comes along, over the tile next door: 1. It could think about that
// now. It doesn't.
//
// In a duel there's no time for tiles: it sends an even smaller one over.

import { env, wait, animate, lerp, easeOut, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { miteTo, killMite } from '../acts.js';
import { props } from '../stage.js';
import { knockFlying } from './knockback.js';
import { TALL, tileRow, level, HIDDEN, drawSmall, lamp } from './tiles.js';
import { kaboom, smoulder } from './kaboom.js';
import { groundOf } from './weapons.js';

// In a duel: the small one rolls over to the other's feet, and goes off there.
async function sendSmall(g, mite, dir) {
  const me = g.me, s = me.s;
  let k = 0, bang = null;
  const from = () => ({ x: me.x + dir * 8 * s, y: me.y }), at = () => { const a = from(); return { x: lerp(a.x, mite.x - dir * 2 * s, k), y: lerp(a.y, groundOf(mite), k) }; };
  const small = { kind: 'smallmine', owner: me, alpha: 1, drawFront(now) {
    const q = at(), ctx = env.ctx; ctx.save(); ctx.translate(q.x, q.y - 3.5 * s); ctx.rotate(dir * k * 7); drawSmall(-s / 2, 3.5 * s, s, now); ctx.restore();
  } };
  try {
    props.add(small);
    await animate(340, g, t => { k = t; });
    props.delete(small);
    const q = at();
    bang = kaboom(me, () => ({ x: q.x, y: q.y - 4 * s }), { size: 12, ground: () => q.y });
    mite.hit = 1; killMite(mite);
    await wait(260, g);
  } finally { props.delete(small); if (bang) props.delete(bang); }
}

export default {
  label: 'Waits until it steps on it',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, base = me.anchor && baseOf(me.anchor);
    let row = null, bang = null;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      if (mite.foe || !base?.geom()) { p.variant = 'grin'; pulse(me, 'squash'); await sendSmall(g, mite, dir); return; }
      row = tileRow(me, base, me.x, dir, 2, [0]);
      row.small = false;
      await wait(260, g);
      // Down behind the tile.
      row.rise(0); row.rise(1);
      await animate(420, g, t => level(me, HIDDEN * t + 9 * 4 * t * (1 - t)));
      level(me, HIDDEN);
      await wait(120, g);
      await miteTo(g, mite, row.at(1).x + dir * 9 * s, 700);
      if (!mite.alive) return;
      // Up on the first one, and it turns over.
      const face = mite.face, hop = async (x0, h0, k) => {
        mite.ledge = null;
        await animate(300, g, t => { const q = row.at(k), a = x0(); mite.x = lerp(a, q.x, t); mite.y = q.y - (lerp(h0, row.top(k), t) + 5 * 4 * t * (1 - t)) * s; });
        row.tiles[k].press = 1; mite.y = row.at(k).y - row.top(k) * s; await wait(90, g); row.tiles[k].press = 0; mite.y = row.at(k).y - row.top(k) * s;
      };
      await hop(() => row.at(1).x + dir * 9 * s, 0, 1);
      row.open(1);
      await wait(420, g);
      mite.face = -face; await wait(260, g); mite.face = face; await wait(320, g);
      await hop(() => row.at(1).x, TALL, 0);
      // Click.
      row.tiles[0].press = 1; mite.y = row.at(0).y - row.top(0) * s;
      await wait(480, g);
      mite.face = -face; lamp(me, true); await wait(170, g);
      row.tiles[0].gone = true;
      const q = row.at(0);
      bang = kaboom(me, () => ({ x: q.x, y: q.y - 6 * s }), { size: 16, shards: 12 });
      const flight = knockFlying(g, mite, dir, { far: 34, high: 24, ms: 900 });
      p.variant = 'blush'; p.eyes = 'closed';
      await animate(320, g, t => level(me, HIDDEN * (1 - easeOut(t)) + 9 * Math.sin(t * Math.PI)));
      level(me, 0); lamp(me, false);
      p.eyes = dir > 0 ? 'right' : 'left';
      for (let k = 0; k < 3; k++) { smoulder(me); await wait(130, g); }
      await flight;
      p.eyes = 'center';
      await wait(row.drop(), g);
      await wait(260, g);
    } finally {
      for (const o of [row, bang]) if (o) props.delete(o);
      lamp(me, false);
      if (isCurrent(g)) { level(me, 0); Object.assign(p, { variant: null, eyes: 'center' }); }
    }
  },
};
