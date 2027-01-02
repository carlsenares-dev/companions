// Getting up and down like a raccoon. Up the side of a window it scrambles, belly to the wall and little
// hands gripping (the climb of climb.js, at a scramble: only a real window side that shows).
// Down, it goes to the end of what it's on, swings itself over and hangs from the edge by its hands a
// moment, legs dangling, and lets go, landing on its feet with a bounce. Whoever has no arms to hang by
// (Ziggy) leaps down instead (leapdown.js). With no wall to climb, or far across, it goes by trash can
// (trashcan.js) if it may, else the general way up, or a hop.

import { env, wait, animate, lerp, clamp, easeInOut } from '../core.js';
import { setShape, spotPoint, spotScale, pulse, handPoint } from '../companion.js';
import { travelTo, walkOn, hopTo, baseOf, arrive, groundFor, upInstead } from '../travel.js';
import { surfaceBelow, showsAt, FLOOR } from '../world.js';
import { can, ownTravel } from '../catalog.js';
import { armsKind } from '../arms.js';
import * as fx from '../particles.js';
import climb, { wallUp } from './climb.js';
import leapdown from './leapdown.js';
import trashcan from './trashcan.js';

const SPEED = 18;                // up a wall, its pixels a second: a scramble
const DUST = ['#E9E2D8', '#D8CFC2'];
const hasArms = me => armsKind(me.design.body) !== 'none';

// Another way there: by trash can, or the general way up, or a hop.
async function otherwise(spot, g, from) {
  const me = g.me, end = spotPoint(me, spot);
  if (!end) return;
  if (ownTravel(me.design).includes('trashcan') && can(me, 'trashcan')) return trashcan.travel(spot, g, from);
  if (end.y < me.y - 12 * me.s) return upInstead(spot, g, from);
  await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
}

// The end of `from` to drop from, toward the spot: its side (1 right, -1 left), or 0 when that end
// doesn't show or would leave it hanging off the screen.
function edgeToward(me, from, end) {
  const q = from.geom(), s = me.s, half = (me.shapes.normal.bw / 2) * s;
  if (!q || from === FLOOR) return 0;
  const dir = end.x > q.x2 ? 1 : end.x < q.x1 ? -1 : end.x - q.x1 < q.x2 - end.x ? -1 : 1;
  for (const d of [dir, -dir]) {
    const x = d > 0 ? q.x2 : q.x1, out = x + d * half;
    if (out - half >= 0 && out + half <= env.W && showsAt(from, x - d, q.y + 1)) return d;
  }
  return 0;
}

// Off the end of `from`: over the edge, hanging by its hands a moment, and down. True once it's
// down on something (its anchor), false if it couldn't.
async function hangDrop(spot, g, from) {
  const me = g.me, p = me.pose, s = me.s, end = spotPoint(me, spot), dir = end && edgeToward(me, from, end);
  if (!dir) return false;
  const half = (me.shapes.normal.bw / 2) * s, edgeX = () => { const q = from.geom(); return q && (dir > 0 ? q.x2 : q.x1); };
  if (!(await walkOn(from, edgeX() - dir * (half - 2 * s), g, { stayTurned: true }))) return false;
  // Over the edge, turned to you, hanging by both hands.
  setShape(me, 'normal', 'front');
  p.eyes = 'down';
  await wait(220, g);
  Object.assign(p, { armL: 'up', armR: 'up' });
  await wait(60, g);
  const q0 = from.geom();
  if (!q0) return false;
  const reach = me.y - handPoint(me, 'R').y, x0 = me.x, y0 = me.y;
  const hangAt = () => { const q = from.geom(), x = edgeX(); return q && x != null ? { x: x + dir * (half - s), y: q.y + reach } : null; };
  me.anchor = null; me.moving = true;
  await animate(380, g, t => { const h = hangAt() || { x: x0, y: y0 }; me.x = lerp(x0, h.x, easeInOut(t)); me.y = lerp(y0, h.y, easeInOut(t)); });
  // Dangling, legs kicking a little, a look down...
  p.legs = 'kick';
  me.rotAround = 'top';
  await animate(700, g, t => {
    const h = hangAt();
    if (h) { me.x = h.x; me.y = h.y; }
    me.rot = dir * 0.08 * Math.sin(t * Math.PI * 2);
  });
  me.rot = 0; me.rotAround = 'feet';
  // ...and it lets go.
  p.legs = 'spread';
  const below = groundFor(me, me.x, me.y - 2), land = below.g, x1 = me.x, y1 = me.y;
  const x = clamp(end.x, land.x1 + 6 * s, Math.max(land.x1 + 6 * s, land.x2 - 6 * s));
  const tx = below.ledge.id === baseOf(spot).id ? x : x1;
  const T = clamp(Math.sqrt(2 * Math.max(1, land.y - y1) / (300 * s)) * 1000, 160, 900);
  await animate(T, g, t => { me.x = lerp(x1, tx, t); me.y = y1 + (land.y - y1) * t * t; });
  Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center' });
  pulse(me, 'squash');
  fx.burst(me.x, land.y, s, DUST, 6, 5, 0, 300);
  arrive(me, { ledge: below.ledge, dx: me.x - land.x1, rest: 'stand' });
  me.moving = true;
  await wait(160, g);
  return true;
}

export default {
  label: 'Climbs walls',
  size: 'medium',
  withoutWall: 'trashcan',
  goes(me, spot, from) {
    const end = spotPoint(me, spot), start = from?.geom() ? from : surfaceBelow(me.x, me.y - 1).ledge, target = baseOf(spot);
    if (!end) return false;
    return end.y < me.y - 6 * me.s ? wallUp(me, start, target)?.top.id === target.id : end.y > me.y + 10 * me.s && hasArms(me) && !!edgeToward(me, start, end);
  },
  async travel(spot, g, from) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    me.scrambles = (me.scrambles || 0) + 1;
    try {
      const start = from?.geom() ? from : surfaceBelow(me.x, me.y - 1).ledge, target = baseOf(spot), s = me.s;
      const tries = me.scrambles <= 3, up = end.y < me.y - 6 * s, down = end.y > me.y + 10 * s;
      if (tries && up && wallUp(me, start, target)) { await climb.travel(spot, g, start, { speed: SPEED, drop: SPEED, otherwise }); return; }
      if (down && !hasArms(me)) { await leapdown.travel(spot, g, start); return; }
      if (tries && down && (await hangDrop(spot, g, start))) {
        if (me.anchor && baseOf(me.anchor).id === target.id) { await walkOn(target, spotPoint(me, spot)?.x ?? me.x, g); return; }
        if (spotPoint(me, spot)) await travelTo(spot, g);       // from where it landed it finds its way
        return;
      }
      await otherwise(spot, g, start);
    } finally {
      me.scrambles--;
      me.rot = 0; me.rotAround = 'feet';
    }
  },
};
