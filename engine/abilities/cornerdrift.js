// A screen saver's way of getting about (Corner): straight diagonals only, at one speed, turning
// where it meets an edge and taking on its next color there. The edges are the real ones: the sides
// of the screen, the floor, and the sides of the windows (diagonals.js), so it goes through the empty
// parts of the screen and round what's being worked on, never over it. (Getting somewhere that way:
// cornertrip.js.)
//
// Now and then it just drifts, slowly, for half a minute or so, and settles where it next comes down
// onto something. It lives for the day it hits a corner exactly. It never aims, and nothing helps it:
// a hit is one only when a corner of its own meets both edges within half a pixel of its drawing, at a
// corner that's really there. Then it's confetti, that corner of it stays gold, and everyone who is
// free cheers. A near miss: "So close." Now and then friends stop to watch it drift, as people do, and
// hold their breath with it.

import { clockNow } from '../clock.js';
import { may, during, env, tick, wait, animate, rand, chance, pick, clamp, easeOut, isCurrent } from '../core.js';
import { cast, setShape, resetPose, spotPoint, spotScale, heightOf, fits, pulse } from '../companion.js';
import { arrive } from '../travel.js';
import { FLOOR, castleLeft, discoverLedges, visibleOn, restsOnFloor, openAir } from '../world.js';
import { hooks, standHere, chooseSpot, happyHop } from '../acts.js';
import { activityOf, gatherings } from '../activity.js';
import { airSpot } from '../wander.js';
import { can } from '../catalog.js';
import { props } from '../stage.js';
import { say, saying } from '../speech.js';
import * as fx from '../particles.js';
import { confetti } from './confetti.js';
import { free } from './company.js';
import { edges, inFrontOf, stillInFront, nextTouch, follow } from './diagonals.js';
import { nextColor, lightUp, goldCorner } from './edgecolors.js';
import tilesaver from './tilesaver.js';

const DRIFT = 15;               // its speed drifting, in its pixels a second sideways (and as fast up or down)
const EXACT = 0.5;              // a corner hit: this close to both edges at once (its pixels)
const CLOSE = 3;                // a near miss
const HOLD = 1100;              // how long before a corner it may hit it opens its eyes (ms)
const AT_MOST = 30000;           // a drift never lasts longer than this (ms): with nothing to come down onto by then, it switches off where it is
const AGAIN = 150000;           // it drifts at most once in this long (ms), at normal activity
const WATCH_AGAIN = 6 * 60000;  // ...and friends watch, or come to cheer, at most once in this long
const WATCHERS = 3;             // at most this many watch
const LEAVE = 40;               // drifting off, it's out from before what's behind it within this far (its pixels)
const ROOMY = 9;                // ...and not where it would touch something more often than every so far (its pixels)
const RATTLE = 8;               // meeting more edges than this within a second, it has no room to go on
const SO_CLOSE = [saying('So close.'), saying('Almost.'), saying('Next time.')];

// Its body for diagonals.js, hat and all.
export function bodyOf(me, s = me.s) {
  const w = me.shapes.normal.bw, left = Math.floor(w / 2);
  return { l: left * s, r: (w - left) * s, h: (heightOf(me, 1) - 2) * s };
}
const wearsHat = me => heightOf(me, 1) - 2 > me.shapes.normal.bh;

// ---------- drifting ----------
// It goes on from `f` ({ x, y, to, before }) in straight diagonals, turning at every edge, until
// landing(f, d) says how far on it comes down where it wants to be ('landed'), touched(touch) says
// something, what's around it changed so that it's in front of something now ('covered'), or it's
// `until` (clockNow) and it isn't there yet, or enough() says so ('late'), or there's no room to go
// anywhere any more, edge after edge (the screen got lower than it is: 'stuck').
// edgesNow() are the edges as they are at the moment (a window can move).
export async function glide(g, f, { speed, until, enough = null, edgesNow = edges, landing = null, touched = null, dest = null }) {
  const me = g.me, s = me.s, body = bodyOf(me), touches = [], put = () => {
    me.x = f.x; me.y = f.y;
    if (dest) { dest.ledge.at.x = f.x; dest.ledge.at.y = f.y; }
  };
  for (let last = clockNow(); ;) {
    await tick(g);
    const now = clockNow(), space = edgesNow();
    if (now > until || enough?.()) return 'late';
    let left = Math.min(0.1, (now - last) / 1000) * speed * s;
    last = now;
    f.before = stillInFront(f.before, space.solids, body, f.x, f.y);
    if ([...inFrontOf(space.solids, body, f.x, f.y)].some(id => !f.before.has(id))) return 'covered';
    for (let n = 0; n < 6; n++) {
      const touch = nextTouch(space, body, f.x, f.y, f.to, f.before), d = Math.min(left, touch.d), down = landing?.(f, d);
      // Toward a corner it may hit, its eyes open wide; else they're half shut, on where it's going.
      f.hopes = touch.miss <= (CLOSE + 1) * s && touch.d / (speed * s) * 1000 < HOLD;
      me.pose.eyes = f.hopes ? 'wide' : f.to.x < 0 ? 'left' : 'right';
      const go = down ?? d;
      f.x += f.to.x * go; f.y += f.to.y * go;
      put();
      if (down != null) return 'landed';
      if (touch.d > left) break;
      left -= touch.d;
      f.to = touch.to;
      if (touches.push(now) > RATTLE && now - touches.at(-1 - RATTLE) < 1000) return 'stuck';
      const said = await turnAt(g, f, touch, touched);
      if (said) return said;
      last = Math.max(last, clockNow() - 16);
    }
  }
}

const SIDE = { l: 'r', r: 'l', t: 'b', b: 't' };                  // a window's left side is met by its right one
const sideOf = touch => (touch.wall.q ? SIDE[touch.wall.side] : touch.wall.side);

// At an edge: its next color, and the edge lights up. The second edge of a corner it has just hit
// counts as the same touch.
async function turnAt(g, f, touch, touched) {
  const me = g.me, s = me.s, second = f.inCorner && f.inCorner.miss >= touch.d - 1;
  const close = f.near && !second ? f.near : null;
  if (second) { f.inCorner = null; return null; }
  f.inCorner = f.near = null;
  nextColor(me);
  if (touch.axis === 'xy') { lightUp(me, f.to.x > 0 ? 'l' : 'r'); lightUp(me, f.to.y > 0 ? 't' : 'b'); return touched?.({ kind: 'outside' }); }
  lightUp(me, sideOf(touch));
  const ours = touch.corner && !(touch.corner[0] === 't' && wearsHat(me));   // (under a hat it isn't its own corner up there)
  if (ours && touch.miss <= EXACT * s) {
    f.inCorner = touch;
    lightUp(me, touch.corner[0]); lightUp(me, touch.corner[1]);
    goldCorner(me, touch.corner);
    return touched?.({ kind: 'corner', corner: touch.corner });
  }
  if (close) return touched?.({ kind: 'close' });                  // the second edge, just after the first
  if (touch.miss <= CLOSE * s) f.near = touch;
  return touched?.({ kind: 'edge' });
}

// ---------- the day it hits a corner ----------
// Confetti out of the corner, and its happiest face.
function burstOut(me, corner) {
  const s = me.s, h = me.shape.bh * s, inward = corner[1] === 'l' ? 1 : -1;
  const x = me.x - inward * (me.shape.bw / 2) * s, y = corner[0] === 't' ? me.y - h : me.y, up = corner[0] === 'b';
  for (let k = 0; k < 3; k++) confetti(x + inward * rand(2, 10) * s, up ? y - rand(4, 10) * s : y + rand(2, 8) * s, s, 14);
  fx.star(x + inward * 2 * s, up ? y - 2 * s : y + 2 * s, 900);
}

// By itself: it can't believe it.
export async function celebrate(g, corner, ms = 1700) {
  const me = g.me, p = me.pose;
  burstOut(me, corner);
  p.variant = 'yay';
  await wait(ms, g);
  p.variant = null; p.eyes = 'wide';
}

// Everyone's part: up they look, and hop for joy, confetti over each.
async function cheer(g, me, i) {
  const o = g.me, p = o.pose;
  p.eyes = 'wide';
  await wait(180 + i * 160, g);
  if (o.bbox) confetti(o.x, o.bbox.t, o.s, 12);
  p.eyes = 'closed';
  if (i === 0) say(g, 'YES!', 1500).catch(() => {});
  await happyHop(g, 3);
  p.eyes = lookTo(o, me);
  await wait(500, g);
  p.eyes = 'center';
}

// The party, with every run token, its own first: it's still in its corner.
async function party([g, ...friends], corner) {
  const me = g.me;
  me.moving = true;                                         // (it stays right where it hit it)
  try {
    const cheers = Promise.allSettled(friends.map((gf, i) => cheer(gf, me, i)));
    await celebrate(g, corner, 2200);
    await say(g, 'The corner!', 1800);
    await cheers;
    me.pose.eyes = 'center';
    await wait(700, g);
    await say(g, 'Again.', 1300);
  } finally { me.moving = false; }
}

// ---------- drifting about ----------
const lookTo = (o, me) => {
  const dx = me.x - o.x, dy = me.y - o.y;
  return Math.abs(dx) > Math.abs(dy) * 0.6 ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'center';
};

// A friend watching: its eyes go along, wide when it may hit; it slumps at a near miss and cheers at a hit.
async function watch(g, me, show, i) {
  const o = g.me, p = o.pose;
  await wait(rand(100, 900), g);
  for (let seen = 0; !show.over;) {
    await tick(g);
    if (show.hit) return cheer(g, me, i);
    if (show.misses > seen) {
      seen = show.misses;
      await wait(120 + i * 110, g);
      p.eyes = 'closed'; pulse(o, 'squash');
      if (i === 0) say(g, 'Awww.', 1200).catch(() => {});
      await wait(900, g);
    } else p.eyes = show.hopes() ? 'wide' : lookTo(o, me);
  }
  p.eyes = 'center';
}

// Which way it can drift off from where it is ({ x, y }), or null: out from before whatever is behind
// it soon, and not into a nook where it would rattle about.
function wayOff(me) {
  const s = me.s, body = bodyOf(me), space = edges(), far = 12 * DRIFT * s;
  if (!openAir({ l: me.x, r: me.x, t: me.y - 1, b: me.y - 1 }, { skip: new Set(space.solids.map(q => q.id)) })) return null;
  const before = inFrontOf(space.solids, body, me.x, me.y);
  for (const x of chance(0.5) ? [1, -1] : [-1, 1]) {
    const to = { x, y: -1 };
    let touches = 0, last = null;
    follow(space, body, me.x, me.y, to, far, way => { touches++; last = way; return null; });
    const first = nextTouch(space, body, me.x, me.y, to, before), out = Math.min(first.d, LEAVE * s);
    if (before.size && stillInFront(before, space.solids, body, me.x + x * out, me.y - out).size) continue;
    if ((last.at + last.touch.d) / touches >= ROOMY * s) return to;
  }
  return null;
}

// Where it comes down onto something at (x, y), as a spot it may stay on; else null (it goes on).
function spotAt(me, x, y) {
  const s = me.s;
  for (const ledge of discoverLedges()) {
    const q = ledge.geom();
    if (!q || ledge.kind === 'pill' || ledge.kind === 'text' || q.at || Math.abs(q.y - y) > 2 || x < q.x1 + 7 * s || x > q.x2 - 7 * s) continue;
    if (!fits(me, ledge) || !visibleOn(ledge, x, q.y, s) || (ledge === FLOOR && (!restsOnFloor(x - 7 * s, x + 7 * s) || x > castleLeft() - 7 * s))) continue;
    if (cast.some(o => o !== me && o.alpha > 0 && Math.hypot(o.x - x, o.y - y) < 16 * s)) continue;
    return { ledge, dx: x - q.x1, rest: 'stand' };
  }
  return null;
}

// The edges with the screen's sides at `area`'s ({ l, r, t, b }), for a smaller screen than the real one.
const within = (space, area) => (area ? { ...space, walls: { ...space.walls, ...area, seenL: true, seenR: true } } : space);

// It drifts for `ms`, then settles on the next thing it comes down onto. `to` is the way it sets off;
// `watchers` are the run tokens of friends watching (theirs is a part of the same thing: watched()).
export async function drift(g, { to = wayOff(g.me), ms = rand(14000, 21000), show = null, enough = null, area = null } = {}) {
  const me = g.me, t0 = clockNow(), edgesNow = () => within(edges(), area);
  if (!to || !me.anchor) return;
  standHere(me);
  me.pose.eyes = 'up';
  await wait(500, g);
  const dest = airSpot(me, me.x, me.y), f = { x: me.x, y: me.y, to, before: inFrontOf(edgesNow().solids, bodyOf(me), me.x, me.y) };
  me.dest = dest; me.moving = true; me.anchor = null;
  resetPose(me); setShape(me, 'normal', 'front');
  if (show) show.hopes = () => f.hopes;
  let spot = null, handed = false;
  const over = () => clockNow() - t0 > ms;
  const why = await glide(g, f, { speed: DRIFT, dest, edgesNow, enough, until: t0 + Math.max(ms, AT_MOST),
    // (Down onto what it touches below, once its time is up.)
    landing: (at, d) => {
      if (!over() || at.to.y < 0) return null;
      const touch = nextTouch(edgesNow(), bodyOf(me), at.x, at.y, at.to, at.before);
      if (touch.d > d || touch.axis !== 'y') return null;
      spot = spotAt(me, touch.x, touch.y);
      return spot ? touch.d : null;
    },
    touched: async ({ kind, corner }) => {
      if (kind === 'corner') {
        if (show) { show.hit = true; await celebrate(g, corner, 2200); await say(g, 'The corner!', 1800); show.over = true; return null; }
        // Everyone who is free cheers, unless there was a get-together just now.
        const friends = cast.filter(o => free(me, o)), due = !g.together && clockNow() - (me.companyAt ?? -Infinity) > WATCH_AGAIN * gatherings().wait;
        if (due && friends.length && hooks.playWith?.(me, friends, gs => party(gs, corner))) { me.companyAt = clockNow(); handed = true; return 'handed'; }
        await celebrate(g, corner);
        await say(g, 'The corner!', 1600);
      } else if (kind === 'close') {
        if (show) show.misses++;
        say(g, pick(SO_CLOSE), 1300).catch(() => {});
      } else if (kind === 'outside') say(g, 'Does that count?', 1500).catch(() => {});
      return null;
    } });
  if (handed) return;
  if (show) show.over = true;
  me.pose.eyes = 'center';
  if (why === 'landed') { nextColor(me); lightUp(me, 'b'); arrive(me, spot); return; }
  // Something came in its way, or nothing to come down onto: off it goes, and on again nearby.
  const away = chooseSpot(me, { near: { x: me.x, y: me.y } }) || chooseSpot(me);
  if (!away) { arrive(me, dest); return; }
  await switchOver(g, away);
  arrive(me, away);
}

// Drifting with friends watching, with every run token, its own first. Once one of them is taken away it's
// over for all: it settles somewhere near.
export async function watched([g, ...friends], { to, ms, area } = {}) {
  const me = g.me, show = { misses: 0, hit: false, over: false, hopes: () => false };
  const watching = Promise.allSettled(friends.map((gf, i) => watch(gf, me, show, i)));
  try { await drift(g, { to, ms, area, show, enough: () => !friends.every(isCurrent) }); } finally { show.over = true; }
  await watching;
}

// It switches off where it is, down to a bright line and a dot, and on again at the spot.
export async function switchOver(g, spot) {
  const me = g.me, line = { kind: 'tube', owner: me, w: 0, h: 0, drawFront() {
    if (line.w <= 0) return;
    const w = line.w * me.s, h = Math.max(1, line.h * me.s), y = me.y - (me.shapes.normal.bh / 2) * me.s;
    env.ctx.fillStyle = '#FFFFFF';
    env.ctx.fillRect(Math.round(me.x - w / 2), Math.round(y - h / 2), Math.round(w), Math.round(h));
  } };
  const { bw, bh } = me.shapes.normal;
  // Its picture k (1 whole, 0 gone): it flattens to a line, and the line shrinks to a dot.
  const picture = k => {
    const flat = clamp((k - 0.5) * 2, 0, 1), rows = Math.max(2, Math.round(bh * flat));
    me.shape = { bw, bh: rows, leg: 0 };
    me.target = { ...me.shape, view: 'front', face: me.face };
    me.jump = ((bh - rows) / 2) * me.s;
    me.alpha = k > 0.5 ? 1 : 0;
    Object.assign(line, k > 0.5 ? { w: 0 } : { w: Math.max(1, bw * easeOut(k * 2)) * (k > 0 ? 1 : 0), h: 1 });
  };
  props.add(line);
  try {
    await animate(300, g, t => picture(1 - t));
    await wait(260, g);
    const end = spotPoint(me, spot);
    if (end) { me.x = end.x; me.y = end.y; me.s = spotScale(me, spot); nextColor(me); }
    await animate(340, g, t => picture(t));
  } finally { props.delete(line); me.jump = 0; me.alpha = 1; setShape(me, 'normal', 'front'); }
  await wait(120, g);
}

export default {
  label: 'Screen saver',
  size: 'small',
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.driftedAt ?? -Infinity) > AGAIN * activityOf(me).rest, to = due ? wayOff(me) : null;
    const company = to && !g.together && clockNow() - (me.companyAt ?? -Infinity) > WATCH_AGAIN * gatherings().wait && chance(0.5);
    const friends = company ? cast.filter(o => free(me, o)).sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y)).slice(0, WATCHERS) : [];
    if (friends.length && may(g, 'medium', friends) && hooks.playWith?.(me, friends, gs => watched(gs))) { me.driftedAt = me.companyAt = clockNow(); return; }
    // (Not again so soon, or nowhere to drift: only the little one on its face.)
    if (!to || !may(g, 'medium')) { if (can(me, 'tilesaver')) await during(g, 'tilesaver', () => tilesaver.idle(g)); return; }
    me.driftedAt = clockNow();
    await drift(g, { to });
  },
};
