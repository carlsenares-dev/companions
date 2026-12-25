// Boxed in (Ninety, the snake): it goes past the pest, no, over it: up, straight on and down behind it, longer and
// longer, and the pest is in a box. In there it runs to one side and to the other. Then it's a dot. Everything is, in the
// end. The snake goes in and eats it, and takes its tail along.
//
// In a duel it's round the other one in no time, who runs to and fro in there and jumps out as the box opens again.

import { wait, animate, isCurrent } from '../core.js';
import { setShape, snapShape } from '../companion.js';
import { miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { grab, homeOf, put, sizeOf, throwOut } from './caught.js';
import { placeOn } from './footing.js';
import { BODY, CELL, EXIT, asLine, corners, dotProp, eaten, headOver, into, outOf, spot, straight } from './snakeline.js';

const HALF = 10, HIGH = 12;      // the box round the pest (its pixels): to either side of its middle, and up
const MS = 95;                   // a square

// In a duel: over there, a bite, and round it as tight as it is big. Which way the snake lies once it's home again.
async function boxOther(g, mite, dir, base, here, line) {
  const me = g.me, s = me.s, F = mite.foe, geo = base.geom(), { w, h } = sizeOf(F), k = F.s / s;
  // The box in whole squares: to either side of its middle, and up.
  const half = Math.ceil((w * k + 5) / (2 * CELL)) * CELL, high = Math.ceil((h * k + 4) / CELL) * CELL;
  const near = Math.max(Math.abs(F.x - me.x) / s - half, Math.abs(EXIT(dir))), lim = Math.abs((dir > 0 ? geo.x2 : geo.x1) - me.x) / s - half - 2;
  const mid = placeOn(base, me.x + dir * Math.min(near + half, lim) * s, me.y), at = (x, y) => spot(mid, dir * x, y - 1.5, s);
  me.moving = true;
  const out = outOf(me, here, dir), there = [...out, ...corners([out.at(-1), at(-half, 0)], s)];
  await line.go(g, there, 32);
  const back = (from, ms) => { line.end = headOver(-dir); line.eyes = dir > 0 ? 'left' : 'right'; return line.go(g, into(from, here, -dir, s), ms, () => { if (line.long > BODY) line.long--; }); };
  if (!grab(mite)) {
    line.eyes = 'wide';
    await wait(220, g);
    await back(there.at(-1), 40);
    return -dir;
  }
  const home = homeOf(mite), off = mid().x - home().x;
  const over = corners([at(-half, 0), at(-half, -high), at(half, -high), at(half, 0)], s);
  // To the one side, to the other side, up against the box.
  let x = 0, inIt = true;
  const run = (async () => { for (let i = 0; inIt; i++) { const x0 = x, x1 = i % 2 ? -2.5 : 2.5; await animate(110, g, t => { x = x0 + (x1 - x0) * t; put(mite, { x: home().x + off * Math.min(1, i + t) + x * s, y: home().y - Math.round(Math.sin(Math.PI * t) * 2) * s, rot: (x1 > 0 ? 1 : -1) * 0.12 }); }); } })();
  run.catch(() => {});
  await line.go(g, over, over.length > 14 ? 16 : 32, n => { line.long = Math.max(line.long, Math.min(BODY + n, over.length)); });
  line.eyes = dir > 0 ? 'left' : 'right';
  await wait(260, g);
  inIt = false;
  await run;
  // Out of the top as it opens, and the snake runs home under it.
  await Promise.all([throwOut(g, mite, () => ({ x: home().x + off, y: home().y }), { ms: 420, high: Math.min(high, 12) + 3 }), back(at(half, 0), 22)]);
  mite.down();
  return -dir;
}

export default {
  label: 'Boxed in',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, base = me.anchor && baseOf(me.anchor);
    if (!base?.geom()) return;
    setShape(me, 'normal', 'front');
    snapShape(me);
    const here = placeOn(base, me.x, me.y);
    let line = null, dot = null, turned;
    try {
      p.eyes = dir > 0 ? 'right' : 'left';
      if (mite.foe) { line = asLine(me, here); turned = await boxOther(g, mite, dir, base, here, line); return; }
      await wait(320, g);
      const geo = base.geom();
      if (!geo) return;
      // The pest's place, in whole squares from here, as far as the ground goes.
      const away = Math.max(HALF + 11, Math.round(Math.abs(mite.x - me.x) / s)), lim = dir > 0 ? geo.x2 : geo.x1;
      const mid = placeOn(base, dir > 0 ? Math.min(me.x + away * s, lim - (HALF + 2) * s) : Math.max(me.x - away * s, lim + (HALF + 2) * s), me.y);
      const at = (x, y) => spot(mid, dir * x, y - 1.5, s), near = at(-HALF, 0), roof = [near, at(-HALF, -HIGH), at(HALF, -HIGH), at(HALF, 0)];
      me.moving = true;
      line = asLine(me, here);
      const out = outOf(me, here, dir);
      const come = miteTo(g, mite, mid().x, 600);
      come.catch(() => {});
      await line.go(g, [...out, ...corners([out.at(-1), near], s)], MS);
      const over = corners(roof, s);
      await line.go(g, over, MS, k => { line.long = Math.max(line.long, Math.min(BODY + k, over.length)); });
      line.eyes = dir > 0 ? 'left' : 'right';
      // To one side, to the other side.
      const x0 = mid().x;
      for (const [x, ms] of [[4, 190], [-4, 300], [4, 260], [0, 160]]) { await miteTo(g, mite, x0 + x * dir * s, ms); await wait(60, g); }
      // A dot.
      const place = at(0, 0), color = mite.colors[0];
      for (let k = 0; k < 2; k++) { mite.hit = 1; await wait(80, g); mite.hit = 0; await wait(80, g); }
      mite.ledge = null; mite.alive = false; props.delete(mite);
      dot = dotProp(me, place, color);
      { const [x, y] = place(); fx.puff(x, y, s); }
      await wait(420, g);
      const home = straight(at(HALF, 0), place, s);
      await line.go(g, home, MS);
      eaten(me, place, [color, '#FFFFFF']);
      props.delete(dot); dot = null;
      line.eyes = 'closed'; await wait(300, g);
      // Home, and its tail comes along.
      line.end = headOver(-dir);
      await line.go(g, into(place, here, -dir, s), MS, () => { if (line.long > BODY) line.long--; });
      turned = -dir;
    } finally {
      if (dot) props.delete(dot);
      line?.done(turned);
      const e = here();
      if (isCurrent(g)) { me.moving = false; p.eyes = 'center'; me.x = e.x; me.y = e.y; }
    }
    await animate(200, g, () => {});
  },
};
