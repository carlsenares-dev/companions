// Counting sheep, done by the sheep: a little fence goes up and over it hops, one, two, three, a
// number popping up for each, back and forth and slower every time, its eyes drooping, until it nods
// off standing up in the middle of the count, and wakes with a start.
//
// With the pig or the cow free on the same screen, they line up behind it now and then and are counted
// too: the pig boings over on its curly tail, the cow clears it as if it were the moon and lands with a
// thump that makes everyone hop. Then all of them yawn, and the one who did the counting is asleep first.
//
// Together it needs the host's hooks.playWith (runtime/index.js). countAll() is the whole of it with
// every run token (the sheep's first), for the gallery; fenceProp() and number() are for its other
// moves (the pest that's counted out: countout.js, the dream in woolnap.js).

import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, easeOut, easeInOut, isCurrent, readable } from '../core.js';
import { cast, setShape, pulse, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { drawText, textWidth } from '../pixelfont.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { turnTo } from './jump.js';
import { leap } from './farmhop.js';
import { springUp, bounceTo, springOff } from './tailspring.js';
import { ding } from './cowbell.js';

const AGAIN = 5 * 60000;         // they line up for it at most once in this long (ms), at normal activity
const BEFORE = 24, AFTER = 18;   // the room each of them takes in the line, side-on, and behind the fence, facing you (the sheep's pixels)
const TIGHT = 0.8;               // how much closer they stand, at most, where there's less room than that
const HALF = 6;                  // from the fence's middle to where a jump over it may start or end
const WOOD = { a: '#D3A56C', b: '#A97B49', c: '#8C6238' };

const FENCE = sprite(`
.a....a..
aab..aab.
aaaaaaaaa
aab..aab.
aaaaaaaaa
aac..aac.`, WOOD, -4, -6);

// The fence on `ledge` at x (its middle): it comes up out of the ground (up, 0..1).
export function fenceProp(me, ledge, x) {
  const q = ledge.geom(), f = { kind: 'fence', owner: me, ledge, dx: x - q.x1, x, y: q.y, up: 0, draw(now) {
    const n = Math.round((1 - f.up) * 6), s = me.s;
    blit(FENCE.filter(([, r]) => r + n < 0).map(([c, r, color]) => [c, r + n, color]), f.x - s / 2, f.y, s, now, null);
  } };
  props.add(f);
  return f;
}

// A number that pops up at (x, y) and floats off.
export function number(me, n, x, y, color = '#6F7BC8') {
  const t0 = clockNow(), prop = { kind: 'tally', owner: me, drawFront(now) {
    const t = (now - t0) / 1100;
    if (t >= 1) { props.delete(prop); return; }
    const r = readable(), k = Math.max(1, Math.round(r * (t < 0.1 ? 1.4 : 1))), ctx = env.ctx, a = ctx.globalAlpha, w = textWidth(String(n)) * k;
    ctx.globalAlpha = a * (t > 0.65 ? (1 - t) / 0.35 : 1);
    drawText(ctx, String(n), Math.round(x - w / 2), Math.round(y - 5 * (r - env.S) - easeOut(t) * 7 * me.s), k, color);
    ctx.globalAlpha = a;
  } };
  props.add(prop);
}

// Over the head of one that has just landed.
export const landed = me => me.y - (me.shape.bh + me.shape.leg + 7) * me.s;

// Asleep on its feet for ms: its eyes shut, its head sinking, a z now and then.
async function nodOff(g, ms) {
  const me = g.me, p = me.pose, s = me.s;
  p.eyes = 'closed';
  const t0 = clockNow();
  let next = t0 + 300;
  await animate(ms, g, t => {
    me.rot = 0.05 * Math.sin(t * Math.PI * 2.5);
    if (clockNow() > next) { next += 700; fx.zed(me.x + 5 * s, me.y - (me.shape.bh + me.shape.leg + 1) * s, s); }
  });
  me.rot = 0;
}

export default {
  label: 'Counts sheep',
  size: 'medium',
  // Who it does this with (Show me brings one on screen when none is: runtime/showme.js).
  roomForPair: (me, friend) => lineUp(me, [friend]),
  partners: ['pig', 'cow'],
  async idle(g) {
    const me = g.me;
    const due = !me.idle || clockNow() - (me.countedAt ?? -Infinity) > AGAIN * gatherings().wait;   // (asked to, a Show me: always)
    if (due) {
      const friends = ['pig', 'cow'].map(id => cast.find(o => o.design.id === id && free(me, o))).filter(Boolean);
      const line = [friends, friends.slice(0, 1), friends.slice(1)].find(f => lineUp(me, f));      // (both, or one where there's less room)
      if (line && hooks.playWith?.(me, line, countAll)) { me.countedAt = clockNow(); return; }     // together from here
    }
    await alone(g);
  },
};

// By itself: over the fence and back, three times.
async function alone(g) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q) return;
  const gap = me.shapes.side.bw / 2 + HALF, room = 2 * gap + me.shapes.side.bw / 2 + 2;
  const right = (base === FLOOR ? castleLeft() : q.x2) - me.x, left = me.x - q.x1;
  const dir = right > room * s ? 1 : left > room * s ? -1 : 0;
  if (!dir) return;                                          // no room for a fence here
  const a = me.x - q.x1, b = a + dir * 2 * gap * s, at = d => () => (base.geom() || q).x1 + d;
  setShape(me, 'side', 'side', dir);
  const fence = fenceProp(me, base, me.x + dir * gap * s);
  try {
    await animate(380, g, t => { fence.up = easeOut(t); });
    await wait(250, g);
    for (let n = 1; n <= 3; n++) {
      const to = n % 2 ? b : a;
      setShape(me, 'side', 'side', n % 2 ? dir : -dir);
      await wait(180 + n * 130, g);
      pulse(me, 'sideSquash');
      await wait(110, g);
      if (n === 3) p.eyes = 'closed';
      await leap(g, at(to), { over: 14 - n * 1.5, ms: 480 + n * 110 });
      number(me, n, me.x, landed(me));
      pulse(me, 'sideSquash');
      p.eyes = n === 1 ? 'center' : 'closed';
      await wait(200 + n * 120, g);
    }
    // Nodding off in the middle of the count...
    setShape(me, 'normal', 'front');
    await nodOff(g, 2400);
    // ...huh? What? Four!
    p.eyes = 'wide';
    pulse(me, 'stretch');
    await say(g, 'Four?', 800);
    p.eyes = 'center';
    await animate(300, g, t => { fence.up = 1 - easeInOut(t); });
  } finally { props.delete(fence); me.rot = 0; p.eyes = 'center'; setShape(me, 'normal', 'front'); }
}

// Where the line goes on its surface: the fence, with a place for each of them before it and after it.
// Null when there's no room, or one of them doesn't fit there.
function lineUp(me, friends) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  if (!q || !friends.length || !friends.every(o => fits(o, base))) return null;
  const s = me.s, n = friends.length + 1, end = base === FLOOR ? castleLeft() : q.x2;
  const k = Math.min(1, ((end - q.x1) / s - 2 * HALF - 4) / (n * (BEFORE + AFTER)));
  if (k < TIGHT) return null;
  // They come from their side of it.
  const dir = friends.reduce((sum, o) => sum + Math.sign(me.x - o.x), 0) < 0 ? -1 : 1;
  const room = slot => (HALF + 2 + n * slot * k) * s, [left, right] = dir > 0 ? [BEFORE, AFTER] : [AFTER, BEFORE];
  const fence = clamp(me.x + dir * (HALF + BEFORE * k / 2) * s, q.x1 + room(left), Math.max(q.x1 + room(left), end - room(right))) - q.x1;
  // place(-1) is just before the fence, place(0) just after it.
  const place = i => fence + (i < 0 ? -dir * (HALF - (i + 0.5) * BEFORE * k) : dir * (HALF + (i + 0.5) * AFTER * k)) * s;
  if (!canMakeRoom([me, ...friends, { x: q.x1 + place(-1), y: q.y }, { x: q.x1 + place(0), y: q.y }], 14 * s)) return null;
  return { base, dir, fence, place };
}

// Over the fence, each in its own way, from just before it to just after it (x, read live).
const OVER = {
  async pig(g, x) {
    const spring = await springUp(g);
    try { await bounceTo(g, spring, x, { over: 17, ms: 720, wind: 220 }); await springOff(g, spring); } finally { props.delete(spring); }
  },
  async cow(g, x) {
    const me = g.me, p = me.pose;
    p.legs = 'spread';
    ding(me, 2);
    await leap(g, x, { over: 26, ms: 1100, tilt: 0.24, dust: 12, onAir: () => { p.tail = 1; } });
    Object.assign(p, { tail: 0, legs: 'stand' });
  },
  async sheep(g, x) { await leap(g, x, { over: 13, ms: 580 }); },
};

// The whole of it: the sheep's run token first, then its friends'.
export async function countAll([gS, ...gF]) {
  const S = gS.me, all = [gS, ...gF], s = S.s;
  for (const g of all) standHere(g.me);
  const line = lineUp(S, gF.map(g => g.me));
  if (!line) return;
  const { base, dir, place } = line, q0 = base.geom(), here = () => all.filter(g => isCurrent(g) && g.me.anchor && baseOf(g.me.anchor).id === base.id);   // (not walking just now)
  if (hooks.makeRoom?.([...all.map(g => g.me), { x: q0.x1 + place(-1), y: q0.y }, { x: q0.x1 + place(0), y: q0.y }], 14 * s) === false) return;
  // They line up behind it.
  await Promise.all(all.map(async (g, i) => {
    await wait(i * 260, g);
    await travelTo({ ledge: base, dx: place(-1 - i), rest: 'stand' }, g, 'walk');
    if (g.me.anchor) turnTo(g.me, dir);
  }));
  if (!here().includes(gS) || !base.geom()) return;           // (what they stood on is gone)
  const fence = fenceProp(S, base, q0.x1 + line.fence);
  try {
    await animate(380, gS, t => { fence.up = easeOut(t); });
    await wait(300, gS);
    // Over they go, one after the other, and each on to the end, so the next one has room.
    let n = 0;
    const settled = [];
    for (const g of all) {
      if (!here().includes(g)) continue;
      const me = g.me, walkOnTo = d => travelTo({ ledge: base, dx: d, rest: 'stand' }, g, 'walk');
      if (n) { await wait(350, g); await walkOnTo(place(-1)); turnTo(me, dir); await wait(200, g); }
      n++;
      pulse(me, 'sideSquash');
      await wait(130, g);
      await (OVER[me.design.id] || OVER.sheep)(g, () => (base.geom() || q0).x1 + place(0));
      number(S, n, me.x, landed(me));
      if (me.design.id === 'cow') {                          // thump: everyone hops
        for (const o of here()) if (o !== g) animate(260, o, t => { o.me.jump = 4 * 2.5 * s * t * (1 - t); }).then(() => { o.me.jump = 0; }).catch(() => {});
        await wait(280, g);
      }
      const first = n === 1, on = walkOnTo(place(all.length - n)).then(() => {
        setShape(me, 'normal', 'front');
        me.pose.eyes = !first ? 'closed' : dir > 0 ? 'left' : 'right';     // (the one counting keeps an eye on them)
      });
      on.catch(() => {});                                    // awaited below
      settled.push(on);
    }
    await Promise.all(settled);
    // All yawning, and the one who counted is asleep first.
    for (const g of here()) { setShape(g.me, 'normal', 'front'); g.me.pose.eyes = 'closed'; pulse(g.me, 'stretch'); }
    await wait(500, gS);
    const doze = nodOff(gS, 2600);
    doze.catch(() => {});                                    // awaited below
    await wait(900, gS);
    for (const g of here()) if (g !== gS) g.me.pose.eyes = S.x < g.me.x ? 'left' : 'right';
    await wait(500, gS);
    fx.heart(S.x, S.y - (S.shape.bh + S.shape.leg + 3) * s, s);
    await doze;
    await animate(300, gS, t => { fence.up = 1 - easeInOut(t); });
  } finally {
    props.delete(fence);
    for (const g of all) if (isCurrent(g)) { g.me.pose.eyes = 'center'; g.me.rot = 0; }
  }
}
