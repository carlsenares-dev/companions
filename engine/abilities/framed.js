// A picture of a friend (Ninety, the snake): round a friend it goes, along the ground, up, over the top and down again,
// four right angles, and there's a frame. The friend looks at it, and strikes a pose. A frame has to be closed, though,
// and there's only one way for a snake to do that. Ow.
//
// With nobody about it frames whatever is there, and looks at that.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its size, its eyes, a
// hop). frame() is the scene with their run tokens, its own first; false when there's no room.

import { clockNow } from '../clock.js';
import { may, animate, easeInOut, env, wait, chance, isCurrent, still } from '../core.js';
import { cast, heightOf, onScreen, reachOf, setShape, snapShape } from '../companion.js';
import { baseOf, travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface, beside } from './company.js';
import { placeOn } from './footing.js';
import { BODY, CELL, asLine, corners, headOver, into, outOf, spot, stepOf, turnedNow } from './snakeline.js';

const AGAIN = 7 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far it goes for one (its pixels)

export async function frame([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor) return false;
  const base = baseOf(me.anchor);
  if (F) {
    standHere(F);
    const next = beside(F, Math.sign(me.x - F.x) || 1, me);
    if (next) await travelTo(next, g, 'walk');
    if (!sameSurface(me, F)) return false;
    still(g);
  }
  const q = base.geom();
  if (!q) return false;
  // The frame, in whole squares: how far to either side of its middle, and how high.
  const half = F ? Math.ceil(((reachOf(F) * F.s) / s + 3) / CELL) * CELL : 2 * CELL, high = F ? Math.ceil((heightOf(F) / s + 2) / CELL) * CELL : 3 * CELL;
  const dirs = F ? [Math.sign(F.x - me.x) || 1] : chance(0.5) ? [1, -1] : [-1, 1];
  const [lo, hi] = onScreen(me, s, q.x1, q.x2), mid = d => (F ? F.x : me.x + d * (half + 10.5) * s);
  const dir = dirs.find(d => mid(d) - (half + 2) * s >= lo - 8 * s && mid(d) + (half + 2) * s <= hi + 8 * s && mid(d) + (half + 2) * s < env.W && mid(d) - (half + 2) * s > 0);
  if (!dir || me.y - (high + 8) * s < 0) return false;
  setShape(me, 'normal', 'front');
  snapShape(me);
  const here = placeOn(base, me.x, me.y), middle = placeOn(base, mid(dir), me.y), to = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right';
  const at = (x, y) => spot(middle, dir * x, y - 1.5, s), all = { near: at(-half, 0), far: at(half, 0), over: at(half, -high), top: at(-half, -high) };
  let line = null, ok = false;
  try {
    p.eyes = to; await wait(360, g);
    me.moving = true;
    line = asLine(me, here);
    const out = outOf(me, here, dir), way = corners([out.at(-1), all.near], s), round = corners([all.near, all.far, all.over, all.top, all.near], s), ms = stepOf(round.length, 3600, 60, 130);
    await line.go(g, [...out, ...way], ms);
    if (F) { setShape(F, 'normal', 'front'); F.pose.eyes = back; }
    // Round, and longer with every square, so that its tail stays where the frame began.
    const looks = [to, 'up', back, back], side = Math.max(1, Math.floor(round.length / 4));
    await line.go(g, round.slice(0, -1), ms, k => { line.long = Math.max(line.long, Math.min(BODY + k, round.length - 1)); if (gF && isCurrent(gF)) F.pose.eyes = looks[Math.min(3, Math.floor(k / side))]; });
    line.long = Math.min(line.long, round.length - 2);
    line.eyes = 'center'; await wait(260, g);
    { const [x, y] = all.over(); fx.star(x, y, 520); }
    if (F) {
      F.pose.eyes = 'closed';
      await happyHop(gF, 1);
      F.pose.eyes = 'center'; await wait(700, gF);
    } else await wait(700, g);
    line.eyes = 'closed'; await say(g, 'Ninety degrees.', 1000);
    // And now it only has to be closed.
    await line.go(g, round.slice(-1), ms);
    if (F) F.pose.eyes = 'wide';
    await line.crash(g);
    line.eyes = 'down'; await wait(700, g);
    if (F) F.pose.eyes = back;
    line.eyes = F ? to : 'center'; await wait(420, g);
    line.eyes = 'down'; await wait(300, g);
    // Home again, to where it stood.
    line.end = headOver(-dir);
    await line.go(g, into(all.near, here, -dir, s), ms);
    ok = true;
  } finally {
    line?.done(ok && -dir);
    me.moving = false;
    if (isCurrent(g)) p.eyes = 'center';
    if (gF && isCurrent(gF)) { F.pose.eyes = 'center'; F.jump = 0; }
  }
  const e = here();
  me.x = e.x; me.y = e.y;
  if (F) { p.eyes = to; F.pose.eyes = 'closed'; await wait(500, g); F.pose.eyes = 'center'; }
  p.eyes = 'center';
  return true;
}

// Its tail draws a little square around its head and unwinds the way it came.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const { target, tint } = me, { pace, eyes } = p;
  const dir = turnedNow(me) ? -1 : 1, here = () => me;
  setShape(me, 'normal', 'front');
  snapShape(me);
  p.pace = 0;
  const line = asLine(me, here), neck = line.way.slice(3, BODY);
  const at = ([x, y]) => spot(here, 0.5 + dir * x, y, me.s);
  const path = [[6, -1.5], [-6, -1.5], [-6, -13.5], [6, -13.5], [6, -5.5]].map(q => () => q);
  const tail = corners(path, 1);
  line.end = headOver(dir);
  const curl = (length, lower) => {
    const n = Math.floor(length / CELL), rest = Math.round(length - n * CELL);
    const way = tail.slice(0, n).map(q => q());
    if (rest && n < tail.length) {
      const [x, y] = way.at(-1) || path[0](), [u, v] = tail[n]();
      way.push([x + Math.sign(u - x) * rest, y + Math.sign(v - y) * rest]);
    }
    line.way = [...way.reverse().map(at), ...neck, at([2, -9.5 + Math.round(3 * lower)])];
    line.head = line.long = line.way.length - 1;
  };
  try {
    line.eyes = dir > 0 ? 'left' : 'right';
    await animate(1200, g, t => curl(12 - 8 * easeInOut(t), easeInOut(t)));
    await animate(5100, g, t => {
      curl(4 + 40 * t, 1);
      if (t > 0.35) line.eyes = t < 0.65 ? 'up' : dir > 0 ? 'right' : 'left';
    });
    line.eyes = 'center';
    await wait(2400, g);
    await animate(4000, g, t => curl(44 - 32 * t, 1 - easeInOut(t)));
  } finally {
    line.done();
    Object.assign(me, { target, tint });
    Object.assign(p, { pace, eyes });
  }
}

export default {
  label: 'Frames friend',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friend = cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
      if (friend && hooks.playWith?.(me, [friend], frame)) { me.metAt = clockNow(); return; }
    }
    await frame([g]);
  },
};
