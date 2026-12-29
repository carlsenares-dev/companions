// Looking for an owner (Dusk). It tries on one friend after another: it slinks under them, comes up
// in their outline, looks itself over, and goes down again. "Too tall." "Too wide." Each of them looks
// at it a bit puzzled. And in the end it stands there in the outline of what it's looking for, a
// whole window, three buttons and all, for as long as it can remember it. Then the window closes,
// once more.
//
// The friends need the host's hooks.playWith (runtime/index.js), and only what every companion has
// (their eyes). tryingOn() is the whole round with every run token (Dusk's first); on its own it only
// remembers.

import { clockNow } from '../clock.js';
import { wait, animate, chance, isCurrent, easeOut, easeInOut } from '../core.js';
import { cast, setShape } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say, saying } from '../speech.js';
import { free, sameSurface } from './company.js';
import { windowOutline, eyesAt, WINDOW } from './shadowcast.js';
import { lieFlat, getUp, slipIn, slipOut, sideOf } from './mimic.js';

const AGAIN = 4 * 60000;         // friends at most once in this long (ms), at normal activity
const NEAR = 170;                // how far away they can be (its pixels)
const MOST = 3;

const TALL = saying('Too tall.'), WIDE = saying('Too wide.'), SMALL = saying('Too small.'), NO = saying('Not quite.');
// What's wrong with them, as a window. (Not the same twice.)
function verdict(o, said) {
  const { bw, bh, leg } = o.shapes.normal, w = bw, h = bh + leg;
  const all = [h > w * 1.1 && TALL, w > h * 1.5 && WIDE, w < 16 && SMALL, NO, SMALL].filter(Boolean);
  return all.find(v => !said.includes(v)) || NO;
}

// The nearest place along what it lies on with room for the window, clear of everyone standing there;
// null when it's there already, or there is none.
function roomFor(me) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s, half = (WINDOW.w / 2 + 2) * s;
  if (!q) return null;
  const lo = q.x1 + half, hi = (base === FLOOR ? castleLeft() : q.x2) - half;
  const others = cast.filter(o => o !== me && sameSurface(me, o)), clear = x => x >= lo && x <= hi && others.every(o => Math.abs(o.x - x) > half + (o.shapes.normal.bw / 2) * o.s);
  if (clear(me.x)) return null;
  for (let d = 4; d <= 90; d += 4) for (const x of [me.x + d * s, me.x - d * s]) if (clear(x)) return { ledge: base, dx: x - q.x1, rest: 'stand' };
  return null;
}

// The window, as it remembers it, where there's room for it; and then it closes.
export async function remember(g) {
  const me = g.me, p = me.pose, s = me.s, q = me.anchor && baseOf(me.anchor).geom();
  if (!q) return;
  // Room for it: a little along, when it's near an end.
  const lo = q.x1 + (WINDOW.w / 2 + 2) * s, hi = (baseOf(me.anchor) === FLOOR ? castleLeft() : q.x2) - (WINDOW.w / 2 + 2) * s;
  if (hi > lo && (me.x < lo || me.x > hi)) await travelTo({ ledge: baseOf(me.anchor), dx: Math.min(hi, Math.max(lo, me.x)) - q.x1, rest: 'stand' }, g, 'walk');
  let win = null;
  try {
    p.eyes = 'up'; await wait(500, g);
    p.eyes = 'closed'; await wait(450, g);
    await lieFlat(g);
    win = { kind: 'lostWindow', owner: me, k: 0, alpha: 1, eyes: 0, look: 0, draw(now) {
      const spots = windowOutline(me, now, { x: me.x, y: me.y, k: win.k, alpha: win.alpha });
      eyesAt(me, spots, { open: win.eyes, dx: win.look, alpha: win.alpha });
    } };
    props.add(win);
    me.alpha = 0;
    await animate(700, g, t => { win.k = easeOut(t); });
    win.k = 1;
    await wait(250, g);
    await animate(200, g, t => { win.eyes = t; });
    for (const look of [-1, 1, 0]) { win.look = look; await wait(520, g); }
    // Yes. This was it.
    win.eyes = 0.3;
    await wait(1100, g);
    win.eyes = 1.4;
    await wait(200, g);
    // And closed.
    await animate(170, g, t => { win.k = 1 - easeInOut(t); });
    props.delete(win); win = null;
    me.alpha = 1;
    await wait(500, g);
    await getUp(g);
    p.eyes = 'up';
    await wait(900, g);
    p.eyes = 'down';
    await wait(600, g);
  } finally {
    if (win) props.delete(win);
    if (isCurrent(g)) { me.alpha = 1; Object.assign(p, { variant: null, eyes: 'center' }); setShape(me, 'normal', 'front'); }
  }
}

export async function tryingOn([g, ...friends]) {
  const me = g.me, p = me.pose, said = [];
  standHere(me);
  for (const f of friends) standHere(f.me);
  let shadow = null;
  try {
    for (const f of friends) {
      const o = f.me;
      if (!isCurrent(f) || !o.anchor || !me.anchor) continue;
      const side = sideOf(me, o, Math.sign(me.x - o.x) || 1);
      o.pose.eyes = me.x < o.x ? 'left' : 'right';
      shadow = await slipIn(g, o, side);
      if (!shadow) continue;
      if (isCurrent(f)) o.pose.eyes = side > 0 ? 'right' : 'left';
      // It looks itself over.
      for (const e of ['down', 'left', 'right']) if (isCurrent(f)) { shadow.look = e; await wait(420, g); }
      if (isCurrent(f)) { shadow.look = 'center'; shadow.eyes = 0.3; await wait(420, g); }
      if (!isCurrent(f)) {                                     // (called away: it doesn't go along, and gets up where it lies)
        props.delete(shadow); shadow = null;
        me.alpha = 1;
        await getUp(g);
        continue;
      }
      await slipOut(g, o, shadow);
      shadow = null;
      const text = verdict(o, said);
      said.push(text);
      await say(g, text, 900);
      if (isCurrent(f)) o.pose.eyes = 'center';
    }
    // On to a free bit of ground, and there it thinks of its window.
    const spot = roomFor(me);
    if (spot) await travelTo(spot, g, 'walk');
    for (const f of friends) if (isCurrent(f)) f.me.pose.eyes = f.me.x < me.x ? 'right' : 'left';
    await remember(g);
  } finally {
    if (shadow) props.delete(shadow);
    if (isCurrent(g)) { me.alpha = 1; Object.assign(p, { variant: null, eyes: 'center' }); setShape(me, 'normal', 'front'); }
    for (const f of friends) if (isCurrent(f)) f.me.pose.eyes = 'center';
  }
}

export default {
  label: 'Looks for owner',
  size: 'medium',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Friends only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (a Show me), whenever some are about.
    const due = !me.idle || clockNow() - (me.triedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due && chance(me.idle ? 0.5 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, MOST) : [];
    if (friends.length && hooks.playWith?.(me, friends, tryingOn)) { me.triedAt = clockNow(); return; }   // together from here
    await remember(g);
  },
};
