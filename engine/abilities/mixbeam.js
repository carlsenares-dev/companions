// Fighting with light, as only three can (RGB). One light alone does nothing to anybody, and two only make another color. So they
// split up, and the one they're after can look at one of them only: each throws its own light at it from somewhere else, where
// two of them meet it's yellow, cyan or magenta, and with the third it's white. That is the blow: the white opens up into the
// three lights and all they make together, far bigger than anything before it, and the other one's colors come apart for a
// moment, too. Then they find back together where they stood.
//
// The ways there differ, by chance and by where the other one is:
//   from apart      one stays, one leaps past the other, one goes up over it and hangs there, and is the last
//   as a tower      they climb on each other (two high, or none, where there's no room above), and whoever lands throws its light into
//                   the same spot
//   right through   up close: each is light itself for a moment and goes right through the other, from three sides
// Who takes which part is by chance, too.
//
// In a duel it keeps its distance ("range": "far"). If the other one has got away, the three meet where it was, or over the head of
// one that ducks: with nothing there they only cross, thin as they are, and go on past each other into nowhere.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, paced, weighted, easeOut, easeInOut } from '../core.js';
import { rigOf, putAt } from '../companion.js';
import { killMite } from '../acts.js';
import { baseOf } from '../travel.js';
import { floorY } from '../world.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { squish, turn } from './bounce.js';
import { trio, homeDx, hatRows, WEARER, lookOf, lightColor } from './rgbbars.js';
import { beam, spot, drawLight } from './mixedlight.js';

const FAR = 24;                  // a pest further off than this (its pixels) is far
const TALL = 10, MID = 5;        // a bar's height and its middle (its pixels)
const PEST_PACE = 0.72;          // with a pest they're quicker than they could be. In a duel the fight says how quick (its tempo)
// ms from the blow until they're one again, how long the light opens up for, and for how long it's white all over the other one (always as long: it's what there is to see).
const AFTER = 900, OPENS = 640, WHITE = 90, RAYS = 9;

const part = (t, from, ms) => clamp((t - from) / ms, 0, 1);
const toward = (a, b) => { const x = b.x - a.x, y = b.y - a.y, long = Math.hypot(x, y) || 1; return { x: x / long, y: y / long, long }; };
const on = (a, d, far) => ({ x: a.x + d.x * far, y: a.y + d.y * far });
const between = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const shuffled = list => { for (let k = list.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [list[k], list[j]] = [list[j], list[k]]; } return list; };

// The middle of the pest, or of the other one in a duel (where it was, once it has got away), and how far it reaches from there.
function bodyOf(mite) {
  const box = mite.foe?.bbox;
  return box ? { x: (box.l + box.r) / 2, y: (box.t + box.b) / 2, w: (box.r - box.l) / 2, h: (box.b - box.t) / 2 } : { x: mite.x, y: mite.y - 2.5 * mite.s, w: 4 * mite.s, h: 3 * mite.s };
}

// How large the spot of one light is on somebody of that size (its pixels), and how much of that is left where nobody is any more.
const spotOf = (c, s) => clamp(Math.max(c.w, c.h) / s * 0.8, 5, 13);
const MISSED = 0.55;

// ---------- where they go ----------
// Where the two that leave stand (their feet), with all of them on the screen: `past` the other one, on the ground if there is
// some, else up in the air there, and `over` it, or wherever the three are as far round it as can be. top: how near the top of the
// screen they can stand.
export function posts(me, mite, dir, top = (TALL + 2) * me.s) {
  const s = me.s, c = bodyOf(mite), g = (mite.foe ? mite.foe.anchor && baseOf(mite.foe.anchor) : mite.ledge)?.geom();
  const fits = ({ x, y }) => x >= 4 * s && x <= env.W - 4 * s && y >= top && y <= floorY();
  const round = (angle, far) => { const a = angle * Math.PI / 180; return { x: c.x + dir * Math.cos(a) * (c.w + far * s), y: c.y - Math.sin(a) * (c.h + far * s) + MID * s }; };
  const ground = [17, 13, 9].map(far => g && { x: c.x + dir * (c.w + far * s), y: g.y, ground: true }).find(p => p && p.x > g.x1 + 2 * s && p.x < g.x2 - 2 * s && fits(p));
  const past = ground || [25, 45, 65, -25].map(a => round(a, 15)).find(fits) || { x: clamp(c.x + dir * (c.w + 9 * s), 4 * s, env.W - 4 * s), y: clamp(c.y - 8 * s, top, floorY()) };
  const angle = p => Math.atan2(p.y - MID * s - c.y, p.x - c.x), apart = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const others = [angle({ x: me.x, y: me.y }), angle(past)];
  const over = [95, 75, 115, 60, 130, 45, 150, -50, -120].flatMap((a, k) => [22, 15].map(far => ({ p: round(a, far), k }))).filter(({ p }) => fits(p))
    .map(({ p, k }) => ({ p, good: Math.min(1.2, ...others.map(a => apart(angle(p), a))) - 0.04 * k })).sort((a, b) => b.good - a.good)[0]?.p;
  return { past, over: over ?? { x: clamp(c.x, 4 * s, env.W - 4 * s), y: clamp(c.y - c.h - 12 * s, top, floorY()) } };
}
// How high a leap from a to b goes over the straight line: so much by its length, at least `least` (over somebody's head), and never out of the screen.
const riseOf = (a, b, s, top, least = 0) => clamp(Math.max(least, Math.hypot(b.x - a.x, b.y - a.y) * 0.24), 8 * s, Math.max(8 * s, Math.min(70 * s, (a.y + b.y) / 2 - top)));
const arc = (a, b, rise, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) - 4 * rise * t * (1 - t) });

// ---------- the ways there ----------
// Each says how long it is until the blow (`blow`, ms at its own pace), and gives `step(t)`: how the three are t ms after it began. X is
// what they share: bars (in the order of their parts), s, dir, top, home(b), put(b, place, look), body(), fire(b, how far), streak().

// From apart. The third is late: the other two look up to where it hangs.
function fromApart(X) {
  const { me, s, dir, top, bars: [stays, leaps, hangs] } = X, { past, over } = posts(me, X.mite, dir, top);
  const LEAVE = [200, 280], FIRE = [640, 1150, 1700], rise = riseOf(X.home(leaps), past, s, top, 2 * X.body().h + 16 * s);
  return t => {
    const c = X.body(), shot = k => easeOut(part(t, FIRE[k], 240)), kick = k => Math.sin(Math.PI * part(t, FIRE[k], 420)) * 1.6 * s;
    const look = b => (Math.abs(c.x - b.x) < 3 * s ? 'down' : c.x > b.x ? 'right' : 'left'), waiting = t > FIRE[1] + 250 && t < FIRE[2] + 120;
    // One stays where it stood...
    const h = X.home(stays);
    X.put(stays, { x: h.x - dir * kick(0), y: h.y }, { k: t < LEAVE[0] ? 1 : 0, rot: -dir * 0.12 * shot(0), eyes: waiting ? 'up' : look(stays) });
    // ...one leaps over the other's head and lands behind it...
    const a = X.home(leaps), u = part(t, LEAVE[1], 820), landed = t - LEAVE[1] - 820;
    X.put(leaps, u < 1 ? arc(a, past, rise, easeInOut(u) * 0.35 + u * 0.65) : { x: past.x + dir * kick(1), y: past.y },
      { k: u <= 0 ? 1 : u < 1 ? -1 : landed < 130 && past.ground ? 2 : 0, rot: u < 1 ? dir * 2 * Math.PI * easeInOut(part(u, 0.2, 0.7)) : dir * 0.12 * shot(1), eyes: u < 1 ? 'wide' : waiting ? 'up' : look(leaps), trail: u > 0 && u < 1 });
    // ...and one goes up, slower and slower, until it hangs over it.
    const b = X.home(hangs), v = part(t, LEAVE[0], 1450);
    const p = { x: lerp(b.x, over.x, easeInOut(v)), y: lerp(b.y, over.y, easeOut(v)) };
    X.put(hangs, { x: p.x, y: p.y + Math.sin(t / 130) * 0.5 * s * v - kick(2) }, { k: v <= 0 ? 1 : v < 0.8 ? -1 : 0, eyes: v < 0.75 ? 'wide' : look(hangs), trail: v > 0 && v < 0.85 });
    [stays, leaps, hangs].forEach((bar, k) => X.fire(bar, shot(k)));
  };
}

// As a tower: on top of the one that stays where it stands, and each light comes from higher up. With less room above it's two high, or
// nobody climbs: whoever doesn't hops where it stands.
function asTower(X) {
  const { s, dir, top, bars } = X, LAND = [300, 820, 1420], FIRE = LAND.map(t => t + 130), GO = [0, 330, 830], foot = X.home(bars[0]);
  const high = [3, 2].find(n => foot.y > top + ((n - 1) * TALL + 6) * s) ?? 1, level = [0, high === 3 ? 1 : 0, high - 1], stacked = k => !k || level[k] > 0;
  return t => {
    const shot = k => easeOut(part(t, FIRE[k], 240)), kick = bars.reduce((n, _, k) => n + Math.sin(Math.PI * part(t, FIRE[k], 380)), 0);
    let up = 0;
    bars.forEach((b, k) => {
      const h = X.home(b), u = part(t, GO[k], LAND[k] - GO[k]), pressed = bars.some((_, j) => (j === k || (j > k && stacked(j) && stacked(k))) && t > LAND[j] && t < LAND[j] + 120);
      // (It leans back a little more with every light it throws, the top most of all.)
      const place = stacked(k) ? { x: foot.x - dir * Math.round(kick * level[k] * 0.8) * s, y: h.y - up * s } : h;
      const rise = level[k] ? riseOf(h, place, s, top, (6 + 3 * k) * s) : clamp(h.y - top, 0, 5 * s);
      const at = k ? arc(h, place, rise, u) : h;
      const squash = pressed ? 1 : k && u > 0 && u < 1 ? -1 : t < 120 ? 1 : 0;
      X.put(b, at, { k: squash, rot: k === 2 && level[k] && u < 1 ? dir * 2 * Math.PI * easeInOut(u) : 0, eyes: k && u < 1 ? (u > 0 ? 'wide' : level[k] ? 'up' : 'open') : high > 1 && t > FIRE[1] + 240 && t < LAND[2] ? 'up' : dir > 0 ? 'right' : 'left', trail: k && u > 0 && u < 1 });
      if (stacked(k)) up += TALL - squash;
      X.fire(b, shot(k));
    });
  };
}

// Right through: two leap up to the left and right of it, and then each in turn is light from where it is, through the other
// one, to the far side of it. What is left of their ways crosses on it.
function rightThrough(X) {
  const { me, s, dir, top, bars } = X, { past } = posts(me, X.mite, dir, top), GO = [800, 1030, 1260], FLY = 150;
  const inside = p => ({ x: clamp(p.x, 4 * s, env.W - 4 * s), y: clamp(p.y, top, floorY()) });
  const c0 = X.body(), high = side => inside({ x: c0.x + side * (c0.w + 9 * s), y: c0.y - c0.h - 10 * s }), low = (side, more) => inside({ x: c0.x + side * (c0.w + more * s), y: past.ground ? past.y : c0.y + c0.h });
  const from = [null, high(-dir), high(dir)], to = [past.ground ? { ...past, x: inside({ x: past.x + dir * 4 * s, y: past.y }).x } : past, low(dir, 5), low(-dir, 6)];
  return t => {
    const c = X.body();
    bars.forEach((b, k) => {
      const h = X.home(b), a = from[k] ?? h, u = part(t, 180 + 60 * k, 520), v = part(t, GO[k], FLY), there = t - GO[k] - FLY;
      const at = from[k] ? { x: lerp(h.x, a.x, easeInOut(u)), y: lerp(h.y, a.y, easeOut(u)) } : h, mid = q => ({ x: q.x, y: q.y - MID * s });
      if (v <= 0) X.put(b, at, { k: u <= 0 || !k ? 1 : u < 1 ? -1 : 0, eyes: 'cross', glow: k ? u : part(t, 300, 400), trail: k && u > 0 && u < 1 });
      // (On its way it's nothing but light.)
      else if (v < 1) X.put(b, v < 0.5 ? a : to[k], { alpha: 0 });
      else X.put(b, to[k], { k: there < 110 ? 2 : 0, eyes: 'shut', glow: 1 });
      if (v > 0) X.streak(b, [mid(a), c, mid(to[k])], v);
    });
  };
}

const WAYS = { beam: { way: fromApart, blow: 2250 }, tower: { way: asTower, blow: 2150 }, flash: { way: rightThrough, blow: 1680 } };

// ---------- the blow ----------
// All at once it's white, far over the other one's head, with rays of all three in every direction, and then the white opens up:
// three rounds of light that were one part from each other, one up and two to the sides, and between them is all that two of them
// make. At the end they're rings. ms since the blow. sides: which light goes left, which right, and which up.
function opened(c, [left, right, up], s, ms, big) {
  const t = ms / OPENS, r = (lerp(8, 19, 1 - (1 - part(ms, 0, 90)) ** 3) + 5 * easeOut(part(ms, 90, 400))) * big, d = 17 * (1 - (1 - part(ms, -25, OPENS)) ** 2.2) * big, hole = t < 0.42 ? 0 : r * 0.97 * part(t, 0.42, 0.58) ** 0.8;
  const shapes = [[left, -0.87, 0.18], [right, 0.87, 0.18], [up, 0, -1.3]].map(([i, x, y]) => spot(i, { x: c.x + x * d * s, y: c.y + y * d * s }, r, hole, hole < 0.6 * r)), gone = part(ms, 30, 190);
  if (gone < 1) for (let k = 0; k < RAYS; k++) {
    const a = Math.PI * (-0.06 + 1.12 * k / (RAYS - 1)), way = { x: Math.cos(a), y: -Math.sin(a) }, far = (k % 2 ? 33 : 40) * big * easeOut(part(ms, -20, 120));
    shapes.push(beam([right, up, left][Math.floor(k * 3 / RAYS)], on(c, way, lerp(0, far * 0.8, gone) * s), on(c, way, far * s), 2.6 * (1 - gone), 0.9));
  }
  return shapes;
}

// The other one's own colors come apart: red, green and blue copies of it, as it is at the moment, to its sides behind it, shaking until they're together.
function comesApart(foe, me, look) {
  const from = clockNow(), prop = { kind: 'apart', owner: me, draw(now) {
    const t = (now - from) / 520;
    if (t >= 1 || foe.alpha < 0.5) return;
    const { ctx } = env, a = ctx.globalAlpha, rig = rigOf(foe, now), at = putAt(foe, rig, foe.x, foe.y - foe.jump + foe.bob), far = (1 - t) * 4.5;
    for (const [lights, x, y] of [[1, -1, 0], [4, 1, 0], [2, 0, -0.8]]) {
      const shake = Math.round(far * (0.75 + 0.25 * Math.cos(now / 28 + lights))), color = lightColor(look, lights, now);
      ctx.save();
      ctx.globalAlpha = a * 0.85 * foe.alpha;
      ctx.translate(at.x + x * shake * foe.s, at.pivot + Math.round(y * shake) * foe.s);
      if (foe.rot) ctx.rotate(foe.rot);
      blit(rig.px, 0, at.y - at.pivot, foe.s, now, foe.look, () => color);
      ctx.restore();
    }
  } };
  props.add(prop);
  return prop;
}

// What flies off: pixels as a screen has them, a red, a green and a blue stripe side by side, and sparks of every color they make.
function bits(c, s, look, mite) {
  const now = clockNow(), stripes = [1, 2, 4].map(lights => lightColor(look, lights, now)), pixel = [0, 1, 2].flatMap(y => stripes.map((color, x) => [x, y, color]));
  for (let k = 0; k < 9; k++) {
    const a = -Math.PI * (0.08 + 0.84 * (k + rand(0.2, 0.8)) / 9), v = rand(44, 74) * s;
    fx.emit({ kind: 'sprite', art: pixel, x: c.x, y: c.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 110 * s, life: rand(520, 760), scale: s, fade: 1 });
  }
  fx.burst(c.x, c.y, s, [...[7, 3, 5, 6].map(lights => lightColor(look, lights, now)), ...(mite.foe ? [] : mite.colors)], 18, 44, 0, 480);
}

// ---------- all of it ----------
async function attack(g, mite, { way, blow }) {
  const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, foe = mite.foe, q = foe ? g : paced(g, PEST_PACE);
  turn(me, 0);
  p.eyes = dir > 0 ? 'right' : 'left';
  // (What opens is over everybody for a moment, and then behind them: one sees who it throws back.)
  const shapes = [], wide = [], light = { kind: 'mixBeam', owner: me, alpha: 1, over: true, draw(now) { if (!light.over) drawLight(wide, s, lookOf(me), now); },
    drawFront(now) { if (light.over) drawLight(wide, s, lookOf(me), now); drawLight(shapes, s, lookOf(me), now); } };
  props.add(light);                                             // (before the bars: each stands in front of its own light)
  const t = trio(me), bars = shuffled([...t.bars]), hat = hatRows(me, clockNow()), top = (TALL + 2 + hat) * s;
  if (hat && way === asTower) bars.sort((a, b) => (a.i === WEARER) - (b.i === WEARER));       // (the one with a hat on goes on top)
  let who = foe, split = null, close = 0;                    // (close: how near the three spots on the other one are to being one, 0 to 1)
  const X = {
    me, mite, s, dir, top, bars,
    // What they aim at. gone: it has got away, 0 to 1. Whoever ducks is down there still, so they go over its head, all of the spot (and
    // in front of it, as far as they come from below: else they'd go through it on their way there).
    body() {
      const c = bodyOf(mite);
      c.gone = mite.mode === 'off' ? easeInOut(part(clockNow(), mite.goneAt, 140)) : 0;
      if (mite.mode !== 'off') who = mite.foe;
      else if (mite.way === 'under') {
        const clear = (spotOf(c, s) * MISSED + 3) * s, below = part(toward(c, { x: me.x, y: me.y - MID * s }).y, 0.2, 0.3);
        c.y = lerp(c.y, Math.min(c.y, mite.y, who.bbox.t) - clear, c.gone);
        c.x -= dir * (c.w + clear) * below * c.gone;
      }
      return c;
    },
    home: b => ({ x: me.x + homeDx(me, b.i) * s, y: me.y - me.jump }),
    put(b, { x, y }, { trail = false, ...how } = {}) {
      Object.assign(b, { free: true, x, y, s, k: 0, rot: 0, glow: 0, alpha: 1 }, how);
      // (Its light lags behind it as it flies.)
      const now = clockNow();
      b.was = (b.was ?? []).filter(w => now - w.at < 170);
      if (trail) b.was.push({ x, y: y - MID * s, at: now });
      for (let k = 1; k < b.was.length; k++) shapes.push(beam(b.i, b.was[k - 1], b.was[k], 1.7 * (1 - (now - b.was[k - 1].at) / 170), 1.7 * (1 - (now - b.was[k].at) / 170)));
    },
    // Its light, so far on its way to the other one (0 to 1), where it's a spot as large as that one is.
    fire(b, far) {
      if (far <= 0) return;
      b.glow = Math.max(b.glow, far);
      const c = X.body(), from = { x: b.x, y: b.y - MID * s }, back = toward(c, from), size = spotOf(c, s), swell = lerp(1 + 0.45 * close, MISSED, c.gone);
      const end = on(c, back, size * 0.55 * s * (1 - close)), wide = size * 0.5 * swell + 0.4 * Math.sin(clockNow() / 45 + b.i * 2), head = between(from, end, far);
      shapes.push(beam(b.i, from, head, 1.4 * swell, lerp(1.4, wide, far)), spot(b.i, head, lerp(2, size * swell, far * far)));
    },
    // ...and where it went through the other one as light itself.
    streak(b, [from, c, to], far) {
      const wide = 2.6 * lerp(1 + 0.7 * close, 1, c.gone), here = far < 0.5 ? between(from, c, far * 2) : between(c, to, far * 2 - 1);
      shapes.push(beam(b.i, from, far < 0.5 ? here : c, 0.9, wide));
      if (far > 0.5) shapes.push(beam(b.i, c, here, wide, wide));
      if (far < 1) shapes.push(spot(b.i, here, 4));
      else if (close) shapes.push(spot(b.i, c, lerp(7, spotOf(c, s) * MISSED, c.gone) * close));
    },
  };
  try {
    const step = way(X);
    await animate(blow, q, u => { shapes.length = 0; close = easeInOut(part(u * blow, blow - 330, 330)); step(u * blow); });
    // White. That's the blow, if there is anybody.
    const c = X.body(), at = bars.map(b => ({ x: b.x, y: b.y })), from = at.map(a => toward(c, { x: a.x, y: a.y - MID * s })), before = [...shapes];
    mite.hit = 1;
    const struck = !foe || !!mite.connected, look = lookOf(me), from0 = clockNow();
    if (!foe) killMite(mite);
    if (struck) {
      bits(c, s, look, mite);
      if (foe) split = comesApart(foe, me, look);
    } else fx.star(c.x, c.y, 380, { color: lightColor(look, 7, from0), core: lightColor(look, 7, from0, true) });
    // Which of them goes to which side: on past the other one, the way it came.
    const order = bars.map((b, k) => ({ i: b.i, x: -from[k].x })).sort((a, b) => a.x - b.x), sides = [order[0].i, order[2].i, order[1].i];
    const big = foe ? clamp(Math.max(c.w, c.h) / s / 8, 0.9, 1.5) : 0.65, leave = [150, 60, 110], fly = 430, homes = bars.map(X.home), rises = at.map((a, k) => riseOf(a, homes[k], s, top, a.y < homes[k].y - 6 * s || Math.abs(a.x - homes[k].x) < 10 * s ? 0 : 2 * c.h + 14 * s));
    // (As long as it takes, however quick the fight is: this is what there is to see.)
    await animate(AFTER, paced(g, () => 1 / (g.tempo ?? 1)), u => {
      const ms = u * AFTER;
      shapes.length = wide.length = 0;
      light.over = ms < WHITE;
      if (ms > 260) mite.hit = 0;
      // They're thrown back by it, and then it's home, each on its own way.
      bars.forEach((b, k) => {
        const h = X.home(b), v = part(ms, leave[k], fly), away = Math.hypot(at[k].x - h.x, at[k].y - h.y) > 3 * s;
        const kick = on(at[k], from[k], 3 * s * easeOut(part(ms, 0, 90))), landed = ms - leave[k] - fly;
        if (!v) X.put(b, kick, { k: 1, eyes: struck ? 'shut' : 'wide' });
        else if (v < 1 && away) X.put(b, arc(kick, h, rises[k], v), { k: -1, rot: k ? Math.sign(h.x - at[k].x || 1) * 2 * Math.PI * easeInOut(v) : 0, eyes: 'wide', trail: true });
        else X.put(b, h, { k: v >= 1 && landed < 90 ? 1 : 0, eyes: struck ? 'open' : dir > 0 ? 'right' : 'left' });
        // (All there: white for a moment, as they are together.)
        const white = struck ? part(ms, 620, 30) * (1 - part(ms, 720, 130)) : 0;
        Object.assign(b, { mix: white > 0.5 ? 'white' : null, glow: Math.max(b.glow, white) });
        if (white) b.eyes = 'shut';
        if (v >= 1 && away && !b.home) { b.home = true; fx.burst(h.x, h.y - 2 * s, s, [lightColor(look, 1 << b.i, clockNow()), lightColor(look, 7, clockNow())], 6, 7, 0, 260); }
      });
      if (struck) {
        // The last of their light goes into it, and it opens.
        const gone = part(ms, 0, 110);
        if (gone < 1) for (const q of before) if (q.b) shapes.push(beam(q.i, between(q.a, q.b, gone), q.b, q.wa, q.wb));
        if (ms < OPENS) wide.push(...opened(c, sides, s, ms, big));
      } else {
        // Nobody there: they cross and go on, thinner and thinner. (What comes down on one that ducks ends over its head.)
        const o = part(ms, 0, 260), past = k => (mite.way === 'under' && from[k].y < -0.3 ? 0 : 1);
        if (o < 1) for (const [k, b] of bars.entries()) shapes.push(beam(b.i, on(c, from[k], lerp(Math.min(from[k].long, 14 * s), -12 * s * past(k), easeOut(o))), on(c, from[k], lerp(-4, -34, easeOut(o)) * past(k) * s), 2.6 * (1 - o), 1.4 * (1 - o)));
      }
    });
  } finally {
    mite.hit = 0;
    props.delete(light);
    if (split) props.delete(split);
    t.end();
    squish(me, 0);
    p.eyes = 'center';
  }
  // One again.
  squish(me, 1);
  await wait(80, g);
  squish(me, 0);
  await wait(160, g);
}

const move = (label, way) => ({ label, attack: (g, mite) => attack(g, mite, way) });

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel (where it lands from as far as it's thrown: reach).
export const MOVES = [
  { id: 'beam', move: move('Light beam', WAYS.beam), near: 2, far: 4, duel: 3, reach: 80 },
  { id: 'flash', move: move('Bright flash', WAYS.flash), near: 4, far: 1, duel: 1.5, reach: 80 },
  { id: 'tower', move: move('Tower of light', WAYS.tower), near: 1, far: 3, duel: 3, reach: 80 },
];

export default {
  label: 'Light attacks',
  range: 'far',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
