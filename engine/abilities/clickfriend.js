// Clicking on a friend, as you do (Cursor): it glides over beside a friend on screen, turns into
// the pointing hand, a target sight closes in on the friend, and click: the friend gives a happy
// hop with hearts, as when you click it. A friend no bigger than it, it may pick up instead: the
// hand closes on the top of its head, the friend dangles from it, legs kicking, as when you drag
// it, is carried a little way and back, and gently set down where it was. On its own a friend
// only now and then; with nobody about it points and clicks at the air and looks around.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, chance, still } from '../core.js';
import { cast, heightOf, spotPoint, pulse, applyRest } from '../companion.js';
import { gatherings } from '../activity.js';
import { travelTo, arrive, baseOf } from '../travel.js';
import { visibleOn } from '../world.js';
import { props } from '../stage.js';
import { hooks, clicked, dragged, lookAround } from '../acts.js';
import { become, asArrow, clickRing } from './cursorshapes.js';

const AGAIN = 2 * 60000;         // on its own, a friend at most once in this long (ms), at normal activity
const SIGHT = '#3D7FE0';

// Others it could click: on screen, standing about (not on the move, carried, asleep or hanging).
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && o.anchor.rest !== 'hang' && !o.moving && !o.held && !o.sleeping && !o.atHome;

// A spot beside the friend on what the friend stands on, on its side; null when there's none.
function besideOf(C, F) {
  const base = baseOf(F.anchor), geo = base.geom(), s = C.s;
  if (!geo) return null;
  const gap = (F.bbox ? (F.bbox.r - F.bbox.l) / 2 : (F.shape.bw / 2) * F.s) + (C.shapes.normal.bw / 2 + 2) * s;
  for (const side of [Math.sign(C.x - F.x) || 1, -(Math.sign(C.x - F.x) || 1)]) {
    const x = F.x + side * gap;
    if (x >= geo.x1 + 7 * s && x <= geo.x2 - 7 * s && visibleOn(base, x, geo.y, s)) return { ledge: base, dx: x - geo.x1, rest: 'stand' };
  }
  return null;
}

// A target sight closing in on (x, y) over ms, in front of everyone.
async function sight(g, x, y, ms) {
  const me = g.me, sightProp = { kind: 'sight', owner: me, r: 9, drawFront() {
    const ctx = env.ctx, k = Math.max(1, Math.round(me.s / 2)), r = Math.round(sightProp.r * me.s);
    ctx.fillStyle = SIGHT;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(x + dx * (r + i * k)) - (dy ? k / 2 : 0), Math.round(y + dy * (r + i * k)) - (dx ? k / 2 : 0), k, k);
    }
  } };
  props.add(sightProp);
  try { await animate(ms, g, t => { sightProp.r = lerp(9, 2, t); }); } finally { props.delete(sightProp); }
}

// Its tip turned toward x (a smooth turn of the whole drawing).
async function pointAt(g, x, on = true) {
  const me = g.me, r0 = me.rot, r1 = on ? (Math.sign(x - me.x) || 1) * 0.3 : 0;
  me.rotAround = 'center';
  await animate(200, g, t => { me.rot = lerp(r0, r1, t); });
  if (!on) me.rotAround = 'feet';
}

// `how`: 'click' or 'lift' (a small one only), else its own choice.
export async function clickOn(gC, gF, how = null) {
  const C = gC.me, F = gF.me, s = C.s, home = { ...F.anchor };
  const spot = besideOf(C, F);
  if (spot) await travelTo(spot, gC);
  still(gF);                                                     // (it may be on to something else by now)
  if (!C.anchor || !F.anchor) return;
  const head = () => ({ x: F.x, y: F.bbox ? F.bbox.t : F.y - heightOf(F) });
  C.pose.eyes = F.x < C.x ? 'left' : 'right';
  F.pose.eyes = C.x < F.x ? 'left' : 'right';
  const small = heightOf(F) <= heightOf(C) && (F.shape.bw * F.s) <= (C.shapes.normal.bw + 4) * C.s;
  if (small && (how ? how === 'lift' : chance(0.4))) {
    // Picked up by the top of its head, carried a little way and back, and set down where it was.
    become(C, 'grab');
    const top = head(), ptr = { x: top.x, y: top.y, down: true }, cHome = { ...C.anchor }, dir = Math.sign(F.x - C.x) || 1;
    C.anchor = null; C.moving = true;
    const hold = () => { C.x = ptr.x; C.y = ptr.y + 1 * s; };
    const carried = dragged(gF, ptr, async () => { arrive(F, home); pulse(F, 'squash'); });
    carried.catch(() => {});
    try {
      await animate(250, gC, t => { C.x = lerp(C.x, ptr.x, t); C.y = lerp(C.y, ptr.y + s, t); });
      const x0 = ptr.x, y0 = ptr.y;
      await animate(700, gC, t => { ptr.x = x0 + dir * 14 * s * Math.sin(Math.PI * t); ptr.y = y0 - 5 * s * Math.sin(Math.PI * t); hold(); });
      ptr.x = x0; ptr.y = y0; hold();
      await wait(150, gC);
    } finally { ptr.down = false; }
    await carried;
    // Back down to where it stood.
    const back = spotPoint(C, cHome), x1 = C.x, y1 = C.y;
    if (back) await animate(300, gC, t => { C.x = lerp(x1, back.x, t); C.y = lerp(y1, back.y, t); });
    asArrow(C);
    arrive(C, cHome);
    await clicked(gF);
    return;
  }
  // The pointing hand, a sight on it, and click.
  become(C, 'point');
  await wait(200, gC);
  await pointAt(gC, F.x);
  const at = head();
  await sight(gC, at.x, at.y + 3 * s, 500);
  pulse(C, 'squash');
  clickRing(at.x, at.y + 3 * s, s);
  await Promise.all([clicked(gF), (async () => { await wait(300, gC); await pointAt(gC, F.x, false); })()]);
  asArrow(C);
  await wait(200, gC);
  applyRest(F, F.anchor || home);
}

export default {
  label: 'Clicks on friends',
  async idle(g) {
    // On its own a friend only now and then (less often, or never, as the screen's pace for getting
    // together says); asked to (Show me), it always looks for one.
    const me = g.me, due = !me.idle || clockNow() - (me.clickedAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (!me.anchor) return;
    const friend = due && cast.filter(o => free(me, o) && besideOf(me, o)).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (friend && hooks.playWith?.(me, [friend], ([gC, gF]) => clickOn(gC, gF))) { me.clickedAt = clockNow(); return; }
    // Nobody to click: a click at the air beside it, and a look around.
    become(me, 'point');
    await wait(250, g);
    const x = me.x + (chance(0.5) ? 1 : -1) * 12 * me.s;
    await pointAt(g, x);
    clickRing(x, me.y - 14 * me.s, me.s);
    await wait(300, g);
    await pointAt(g, x, false);
    asArrow(me);
    await lookAround(g);
  },
};
