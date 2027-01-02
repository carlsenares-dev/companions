// Fighting by typing (Termi), a different move each time. What it types, happens.
//   Row of spikes   ^^^^: with every ^ one comes out of the ground, each larger than the one before, all the way over to the pest, and
//                   the last one throws it up.
//   Enter key       SUDO BONK. And then the key for it, larger than Termi: over its head with it, a leap, and down on the pest. All along
//                   the ground the other keys jump up.
//   Letter ram      PUSH: out of its line the letters come, as large as Termi, and as one train they run into the pest and push it along.
// (Commands: the same in every language.)
//
// In a duel it fights up close ("range": "near"). The letters and a longer row of spikes still land from afar (reach), and Enter is its
// big one.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, weighted, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { lightness } from '../color.js';
import * as fx from '../particles.js';
import { popIn } from './badge.js';
import { commandLine, cursorAway, letterPx, putAway } from './commandline.js';
import { grab, homeOf } from './caught.js';
import { knockFlying } from './knockback.js';
import { ledgeOf } from './weapons.js';
import { restingX } from './anybody.js';
import { DUST, apartBy, brokenOff, clearOf, dust, headroom, itself, looks, missed, picture, pressed, sentOff, sideOf, stamp, staysHere, tallness, upTo, whereIs } from './heavyblow.js';

const FAR = 20;                                // a pest further off than this (its pixels) is far
const AFAR = 64;                               // how far apart the letters and the spikes still land in a duel (screen-size pixels)
const colorsOf = me => Object.fromEntries(['L', 'D', 'P'].map(tag => [tag, me.look.color('@' + tag, 0, 0, clockNow())]));
function atRest(g, line) {
  const { me } = g;
  putAway(g, line);
  Object.assign(me, { moving: false, jump: 0, rot: 0, rotAround: 'feet' });
  Object.assign(me.pose, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
  setShape(me, 'normal', 'front');
}
// Its line, and it opens at once.
function openLine(me) {
  cursorAway(me, true);
  return commandLine(me);
}
const opens = (g, line) => animate(80, g, t => { line.k = t; });
// So many squares of a drawing shown, from the ground up at y.
function outOfGround(y, fn) {
  const { ctx } = env;
  ctx.save();
  ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, y + 1e5); ctx.clip();
  try { fn(); } finally { ctx.restore(); }
}

// ---------- the row of spikes ----------
// A ^ so high and so thick, its foot at (0, 0), its point in the middle.
function spikeCells(high, thick = 4) {
  const cells = [];
  for (let r = 0; r < high; r++) for (let i = 0; i < thick; i++) {
    const c = r - i, tag = i === 0 ? '@P' : i === thick - 1 ? '@~L' : '@L';
    if (c < 0) continue;
    cells.push([c, r - high, tag]); if (c) cells.push([-c, r - high, tag]);
  }
  return cells;
}
const UP = 90, STAYS = 90, DOWN = 170;         // ms one takes to come out, is there, and takes to go
const spikes = {
  label: 'Row of spikes',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = sideOf(me, mite), ground = me.y, foe = itself(mite);
    p.eyes = looks(dir);
    await miteTo(g, mite, me.x + dir * 24 * s, 480);
    const row = [], field = { kind: 'spikes', owner: me, drawFront(now) {
      for (const q of row) {
        const t = now - q.at;
        if (t < 0 || t > UP + STAYS + DOWN) continue;
        const k = t < UP ? easeOut(t / UP) : t < UP + STAYS ? 1 : 1 - ((t - UP - STAYS) / DOWN) ** 2;
        outOfGround(q.y, () => stamp(q.art, q.x - q.u / 2, q.y + Math.round((1 - k) * (q.high + 1)) * q.u));
      }
    } };
    let line = null;
    try {
      line = openLine(me);
      await opens(g, line);
      props.add(field);
      // It hits the keys, and with every ^ there is one more of them.
      const from = me.x + dir * (me.shapes.normal.bw / 2 + 3) * s, it = whereIs(mite), gap = Math.abs(it.x - from), last = Math.round(clamp(Math.max(it.h * 1.15, it.w * 0.65) / s + 2, 15, Math.min(28, it.y / s - 1)));
      const n = clamp(Math.round(gap / (9 * s)) + 1, 2, 7), each = clamp(300 / n, 50, 90);
      let flight = null;
      for (let i = 1; i <= n; i++) {
        const now = whereIs(mite), end = i === n, off = missed(mite, foe), high = off ? 5 : end ? last : Math.round(lerp(4, last * 0.72, i / n));
        line.write('^'.repeat(i));
        p.armL = i % 2 ? 'down' : 'up'; p.armR = i % 2 ? 'up' : 'down';
        pulse(me, 'squash');
        const at = { x: end ? now.x : lerp(from, now.x, (i - 1) / (n - 1)), y: end ? now.y : ground };
        // (Whoever is out of its way has only small ones beside them, none under them.)
        const { x, y } = off ? clearOf(foe, at, { l: -high * s, r: high * s, t: -high * s, b: 0 }, 2 * s) : at;
        if (y === at.y) {
          row.push({ x, y, high, u: s, at: clockNow(), art: picture(spikeCells(high, end && !off ? 7 : 4), s, me.look) });
          fx.burst(x, y - s, s, DUST, 4, 10, 20, 300);
        }
        await wait(end ? 45 : each, g);
      }
      // That was the last one: up it goes.
      const hit = whereIs(mite), { L, P } = colorsOf(me);
      if (missed(mite, foe)) mite.hit = 1;
      else {
        flight = knockFlying(g, mite, dir, { far: 11, high: upTo(mite, 24), ms: 720, turns: 1 });
        fx.burst(hit.x, hit.y - hit.h * 0.6, s, [L, P, '#FFFFFF'], 20, 24, 24, 460);
        dust(hit.x, hit.y, s, 5);
      }
      p.armL = p.armR = 'up'; p.eyes = 'wide';
      setShape(me, 'stretch');
      await wait(240, g);
      p.armL = p.armR = 'side'; p.eyes = looks(dir);
      setShape(me, 'normal', 'front');
      await flight;
      await line.close(g);
    } catch (e) { brokenOff(g, foe, dir); throw e; } finally {
      props.delete(field);
      atRest(g, line);
    }
  },
};

// ---------- the Enter key ----------
// The key, its foot's middle at (0, 0): wide above, with a step at its lower left, and the arrow on it. `ink`: what its arrow is drawn in.
const KEY_W = 19, KEY_H = 18, LITTLE = 0.6;   // (so large it is when it misses)
function keyCells(ink) {
  const has = (c, r) => c >= 0 && r >= 0 && c < KEY_W && r < KEY_H && (c >= 5 || r < 12) && !([0, KEY_W - 1].includes(c) && r === 0) && !(c === 0 && r === 11) && !([5, KEY_W - 1].includes(c) && r === KEY_H - 1);
  const arrow = (c, r) => (c >= 13 && c <= 14 && r >= 2 && r <= 7) || (c >= 7 && c <= 14 && r >= 6 && r <= 7) || (c >= 5 && c <= 8 && Math.abs(r - 6.5) < c - 4 && c <= 7);
  const cells = [];
  for (let r = 0; r < KEY_H; r++) for (let c = 0; c < KEY_W; c++) {
    if (!has(c, r)) continue;
    const rim = !has(c - 1, r) || !has(c + 1, r) || !has(c, r - 1) || !has(c, r + 1), side = !has(c, r + 2) || !has(c, r + 3) || !has(c, r + 4);
    cells.push([c - Math.floor(KEY_W / 2), r - KEY_H, arrow(c, r) ? ink : rim ? '@D' : side ? '@~L' : r === 1 ? '@+L' : '@L']);
  }
  return cells;
}
// One of the others, with a letter on it.
function smallKey(letter, ink) {
  const cells = [], on = new Set(letterPx(letter).map(([c, r]) => `${c + 3},${r + 1}`));
  for (let r = 0; r < 9; r++) for (let c = 0; c < 9; c++) {
    if ((c === 0 || c === 8) && (r === 0 || r === 8)) continue;
    const rim = c === 0 || c === 8 || r === 0 || r === 8;
    cells.push([c - 4, r - 9, on.has(`${c},${r}`) ? ink : rim ? '@D' : r >= 7 ? '@~L' : '@L']);
  }
  return cells;
}
const SIDES = { [-1]: 'GFDSA', 1: 'HJKLP' };   // the keys to the left and to the right of it, the nearest first
const enter = {
  label: 'Enter key',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = sideOf(me, mite), base = me.anchor && baseOf(me.anchor), colors = colorsOf(me), foe = itself(mite);
    p.eyes = looks(dir);
    await miteTo(g, mite, me.x + dir * 24 * s, 520);
    const shade = lightness(colors.L), ink = Math.abs(lightness(colors.D) - shade) > Math.abs(lightness(colors.P) - shade) ? '@D' : '@P';
    const it = whereIs(mite), tall0 = tallness(me), room = Math.floor((me.y - tall0 + 2 * s) / KEY_H);   // (so large there is room for it over its head)
    const u = Math.max(Math.ceil(0.6 * s), Math.min(room, Math.round(clamp(it.w / 15, s, 1.7 * s)))), art = picture(keyCells(ink), u, me.look), wide = KEY_W * u, tall = KEY_H * u;
    const key = { kind: 'enterKey', owner: me, x: me.x, y: 0, k: 0, angle: 0, gone: 0, drawFront() {
      const ctx = env.ctx;
      ctx.save();
      ctx.translate(Math.round(key.x), Math.round(key.y - tall / 2)); ctx.rotate(key.angle);
      stamp(art, -u / 2, tall / 2, { k: key.k, alpha: 1 - key.gone });
      ctx.restore();
    } };
    const wave = [], board = { kind: 'keyboard', owner: me, draw(now) {
      for (const q of wave) {
        const t = (now - q.at) / q.ms;
        if (t < 0 || t > 1) continue;
        outOfGround(q.y, () => stamp(q.art, q.x - s / 2, q.y + Math.round((9 - q.high * Math.sin(Math.PI * t) ** 0.7) * s)));
      }
    } };
    const head = () => Math.max(me.y - me.jump - tall0, tall + s + 1);
    let line = null;
    try {
      line = openLine(me);
      await opens(g, line);
      await line.type(g, 'SUDO BONK', 42);
      p.eyes = 'up';
      await wait(110, g);
      // And now Enter. Where is it? Here, out of the line: up over its head with it.
      props.add(key); props.add(board);
      setShape(me, 'squash'); p.eyes = 'up';
      await animate(150, g, t => { key.k = popIn(t); key.x = me.x; key.y = head() - s; line.k = 1 - t; if (t > 0.3) { p.armL = p.armR = 'up'; } });
      key.k = 1;
      await wait(70, g);
      line.done();
      // A leap, all the way to where it can bring it down on the other one...
      me.moving = true;
      const x0 = me.x, near = () => { const q = whereIs(mite), way = q.x - dir * (foe ? apartBy(me, foe) : q.w / 2 + (me.shapes.normal.bw / 2 + 2) * s); return dir > 0 ? Math.max(x0, way) : Math.min(x0, way); };
      setShape(me, 'stretch'); p.eyes = 'wide'; p.legs = 'spread';
      const up = Math.min(15 * s, Math.max(4 * s, me.y - tall0 - tall - 2 * s), headroom(me));
      me.rotAround = 'center';
      await animate(300, g, t => {
        me.x = lerp(x0, near(), t); me.jump = up * easeOut(t);
        me.rot = -dir * 0.22 * t;
        key.x = me.x - dir * 4 * s * t; key.y = head() - s; key.angle = -dir * 0.3 * t;
      });
      // ...and down with it, as far as it goes.
      const a = { x: key.x, y: key.y };
      let flat = null, struck = false, aside = null;
      p.eyes = looks(dir);
      await animate(150, g, t => {
        const q = whereIs(mite), k = t * t;
        // (Out of the way: a smaller one comes down beside the other, or stops over its head.)
        if (missed(mite, foe)) {
          key.k = lerp(1, LITTLE, easeOut(t));
          aside = clearOf(foe, q, { l: -wide / 2 * LITTLE, r: wide / 2 * LITTLE, t: -tall * LITTLE, b: 0 }, 3 * s, mite.way);
          Object.assign(q, aside);
        }
        me.x = near(); me.jump = up * (1 - k); me.rot = lerp(-dir * 0.22, dir * 0.3, k);
        key.x = lerp(a.x, q.x, Math.sin(t * Math.PI / 2)); key.y = lerp(a.y, q.y - (flat?.high ?? 0), k); key.angle = lerp(-dir * 0.3, 0, k);
        if (t > 0.5) { p.armL = p.armR = 'hold'; }
        if (!struck && (t >= 1 || key.y >= q.y - q.h)) { struck = true; flat = pressed(mite); }
        flat?.hold();
      });
      // Bonk. The whole keyboard jumps.
      const q = whereIs(mite), off = !!foe && !flat, y = off ? aside?.y ?? q.y : q.y, x = key.x, geo = base?.geom(), on = at => !geo || (at > geo.x1 + 4 * s && at < geo.x2 - 4 * s);
      key.y = y - (flat?.high ?? 0); key.angle = 0;
      me.jump = 0; p.legs = 'stand';
      setShape(me, 'squash'); pulse(me, 'squash');
      if (!off) for (const way of [-1, 1]) [...SIDES[way]].forEach((letter, i) => {
        const at = x + way * (wide / 2 + (5 + 9.5 * i) * s);
        if (on(at)) wave.push({ x: at, y, at: clockNow() + 45 * i, ms: 340, high: 15 - 1.6 * i, art: picture(smallKey(letter, ink), s, me.look) });
      });
      if (!off) {
        dust(x - wide / 2, y, s, 5); dust(x + wide / 2, y, s, 5);
        fx.burst(x, y - tall, s, [colors.L, colors.P, '#FFD84A', '#FFFFFF'], 28, 32, 30, 600);
      } else if (y >= q.y) dust(x, y, s, 3);
      const low = key.y;
      await animate(off ? 180 : 340, g, t => {
        flat?.hold();
        key.y = low - Math.abs(Math.sin(Math.PI * clamp(t * 3, 0, 2) )) * (t < 0.34 ? 3 : 1) * s;
        me.rot = dir * 0.3 * (1 - easeOut(clamp(t * 1.5, 0, 1)));
      });
      // The key goes as it came, and out pops the other one.
      if (!foe) killMite(mite);
      const flies = flat?.up(g, dir * 15 * s);
      flies?.catch(() => {});
      p.armL = p.armR = 'side'; p.eyes = 'closed'; me.rot = 0;
      setShape(me, 'normal', 'front');
      const from = key.y;
      await animate(260, g, t => { key.y = from - 12 * s * easeOut(t); key.gone = t * t; key.angle = dir * 0.25 * t; });
      props.delete(key);
      await flies;
      await wait(120, g);
    } catch (e) { brokenOff(g, foe, dir); throw e; } finally {
      props.delete(key); props.delete(board);
      atRest(g, line);
      if (base?.geom()) me.x = restingX(me, base, me.x);
      staysHere(me, base);
    }
  },
};

// ---------- the letters ----------
// One of them, large, on a piece of its own screen: its middle at (0, 0).
const TILE_W = 9, TILE_H = 14, WORD = 'PUSH';
function tileCells(letter) {
  const cells = [], on = new Set(letterPx(letter).map(([c, r]) => `${c},${r}`));
  for (let r = 0; r < TILE_H; r++) for (let c = 0; c < TILE_W; c++) {
    if ((c === 0 || c === TILE_W - 1) && (r === 0 || r === TILE_H - 1)) continue;
    const q = c >= 2 && r >= 3 ? `${(c - 2) >> 1},${(r - 3) >> 1}` : '';
    cells.push([c - (TILE_W >> 1), r - (TILE_H >> 1), r < 2 ? '@L' : on.has(q) ? '@P' : '@D']);
  }
  return cells;
}
// The rails: level from `a` ({ x, y }) as far as x1, then down in a slope that's level again at x2, y2, and on along the ground.
// at(d): where one is after `d` screen pixels on them ({ x, y, tilt }); long: how far it is to x2. (Before a it's level, too.)
function railsOf(a, dir, x1, x2, y2) {
  const parts = 24, from = Math.abs(x1 - a.x), points = [{ d: from, x: x1, y: a.y }];
  for (let i = 1; i <= parts; i++) {
    const t = i / parts, x = lerp(x1, x2, t), y = lerp(a.y, y2, easeInOut(t)), q = points.at(-1);
    points.push({ d: q.d + Math.hypot(x - q.x, y - q.y), x, y });
  }
  const long = points.at(-1).d;
  return { long, at(d) {
    if (d <= from) return { x: a.x + dir * d, y: a.y, tilt: 0 };
    if (d >= long) return { x: x2 + dir * (d - long), y: y2, tilt: 0 };
    const i = points.findIndex(q => q.d > d), p = points[i - 1], q = points[i], t = (d - p.d) / (q.d - p.d);
    return { x: lerp(p.x, q.x, t), y: lerp(p.y, q.y, t), tilt: clamp(Math.atan2(q.y - p.y, Math.abs(q.x - p.x)), 0, 1) * dir };
  } };
}
const ram = {
  label: 'Letter ram',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = sideOf(me, mite), base = me.anchor && baseOf(me.anchor), { L, P } = colorsOf(me), foe = itself(mite);
    p.eyes = looks(dir);
    await miteTo(g, mite, me.x + dir * 34 * s, 480);
    // The first one over there is the end of the word when it goes to the right, and its beginning to the left: so it can be read.
    const order = dir > 0 ? [...WORD].reverse() : [...WORD], u = Math.max(1, Math.round(s)), step = (TILE_W + 0.5) * u, now = clockNow();
    const cars = order.map((letter, i) => ({ art: picture(tileCells(letter), u, me.look), i, x: me.x, y: 0, angle: 0, k: 0, off: null }));
    const train = { kind: 'letterRam', owner: me, drawFront(now) {
      for (const q of cars) {
        const t = q.off ? (now - q.off.at) / 1000 : 0, gone = t / 0.6;
        if (q.k <= 0 || gone >= 1) continue;
        const ctx = env.ctx, o = q.off ?? { vx: 0, vy: 0, turn: 0 };
        ctx.save();
        ctx.translate(Math.round(q.x + o.vx * t), Math.round(q.y + o.vy * t + 50 * s * t * t)); ctx.rotate(q.angle + o.turn * t);
        stamp(q.art, -u / 2, 0, { k: q.k, alpha: 1 - gone * gone });
        ctx.restore();
      }
    } };
    let line = null;
    try {
      line = openLine(me);
      await opens(g, line);
      await line.type(g, WORD, 55);
      await wait(60, g);
      // Enter: out of the line they come, in a row over its head...
      p.armL = p.armR = 'down';
      setShape(me, 'squash');
      const it = whereIs(mite), half = TILE_W / 2 * u, top = Math.max(TILE_H / 2 * u + s, me.y - tallness(me) - (TILE_H / 2 + 2) * u), hits = it.x - dir * (it.w * 0.45 + half);
      // (Its front: over Termi's head, or as far back as the slope needs; near the edge of the screen further on, so the word can be read.)
      const over = me.x + dir * Math.min(1.5 * step, Math.max(-2 * step, Math.abs(hits - me.x) - 11 * s) * Math.sign((hits - me.x) * dir || 1));
      const behind = (dir > 0 ? over : env.W - over) - 3 * step - half - s, steep = Math.max(0, (hits - over) * dir - 4 * s);
      const front = over + dir * clamp(-behind, 0, steep);
      const level = it.y - TILE_H / 2 * u, rails = railsOf({ x: front, y: Math.min(top, level) }, dir, front + dir * s, hits - dir * s, level);
      let size = 1;   // (smaller, and closer together, once there is nobody to hit any more)
      const onRails = d => { for (const q of cars) { const at = rails.at(d - q.i * step * size); q.x = at.x; q.y = at.y + (1 - size) * TILE_H / 2 * u; q.angle = at.tilt; if (size < 1) q.k = size; } };
      props.add(train);
      await animate(150, g, t => { onRails(0); line.k = 1 - t; for (const q of cars) { q.x = lerp(me.x, q.x, easeOut(t)); q.k = popIn(t); } });
      for (const q of cars) q.k = 1;
      setShape(me, 'stretch'); p.armL = p.armR = 'up'; p.eyes = 'wide';
      await animate(130, g, t => onRails(-4 * s * Math.sin(Math.PI / 2 * t)));
      // ...and off they go, down on the other one, the whole word as one train.
      setShape(me, 'normal', 'front'); p.armL = p.armR = 'hold'; p.eyes = looks(dir);
      // (They stop short of whoever got out of the way, and run on under one that leaps over them.)
      const near = (q, air) => { const b = foe.bbox, w = half * size + air, h = TILE_H / 2 * u * size; return !!b && q.x + w >= b.l && q.x - w <= b.r && q.y + h >= b.t && q.y - h <= b.b; };
      let long = rails.long + s, met = null, stops = null;
      await animate(clamp(long / s * 6, 170, 330), g, t => {
        if (stops !== null) return;
        const d = lerp(-4 * s, long, t * t);
        if (missed(mite, foe)) size = lerp(size, LITTLE, Math.max(0.25, t));
        onRails(d);
        if (!missed(mite, foe) || mite.way === 'over' || !cars.some(q => near(q, 2 * s))) return;
        for (stops = d; stops > -4 * s && cars.some(q => near(q, 2 * s)); stops -= s) onRails(stops);
      });
      // They have to get to it. Has it gone a step further, they still do; has it gone for good, they don't.
      const meets = d => { if (met === null && near(cars[0], 1)) met = d; };
      if (foe && !missed(mite, foe)) {
        meets(long);
        if (met === null) await animate(90, g, t => { if (met === null) { const d = long + 7 * s * t; onRails(d); meets(d); } });
        if (met === null) mite.freeze();
        long = met ?? long + 7 * s;
      }
      // It pushes, all the way, as far as there is ground. (With nobody there it comes to grief by itself.)
      const ledge = ledgeOf(mite), geo = base?.geom(), got = !foe || (met !== null && grab(mite)), home = got && foe && homeOf(mite), x0 = mite.x, front0 = cars[0].x;
      const room = geo ? Math.max(0, (dir > 0 ? geo.x2 - x0 : x0 - geo.x1) - it.w / 2) : Infinity, far = got ? Math.min(17 * s, room) : 0;
      if (foe && !got) mite.hit = 1;
      if (!foe) { mite.hit = 1; mite.ledge = null; }
      if (got) {
        fx.burst(front0 + dir * half, level, s, [L, P, '#FFFFFF'], 18, 26, 20, 400);
        fx.star(front0 + dir * half, level - 3 * s, 380);
        pulse(me, 'stretch');
      }
      await animate(got ? 300 : 90, g, t => {
        const d = far * easeOut(t), bump = (got ? 1.6 : 0.8) * s * Math.sin(Math.PI * Math.min(1, t * 2.5));
        onRails((stops ?? long) + d);
        for (const q of cars) q.x -= dir * bump * (WORD.length - q.i) * (got ? 0 : 1) - dir * bump * q.i * (got ? 1 : 0);      // (they run up against each other)
        if (!got) return;
        mite.x = x0 + dir * d;
        if (foe) { mite.still = true; Object.assign(foe, { rot: dir * 0.22, rotAround: 'feet' }); Object.assign(foe.pose, { armL: 'up', armR: 'up', eyes: 'wide', legs: 'spread' }); }
        if (Math.random() < 0.6) fx.emit({ kind: 'square', x: cars[0].x + dir * rand(0, 6) * s, y: it.y - s, vx: -dir * rand(4, 16) * s, vy: -rand(2, 9) * s, g: 26 * s, life: 320, size: rand(0.7, 1.2), color: DUST[Math.random() * 3 | 0], shrink: true, fade: 0.95 });
      });
      // And off: the other one goes flying, and the word falls to pieces (with nobody hit, back the way it came).
      const at = clockNow();
      for (const q of cars) q.off = { at, vx: dir * (got ? 20 - 11 * q.i : -6 - 7 * q.i) * s, vy: -(got ? 30 + 5 * (q.i % 2) + 3 * q.i : 12 + 4 * (q.i % 2)) * s, turn: dir * (got && !(q.i % 2) ? 5 : -4) };
      let flight = null;
      if (got) {
        fx.burst(whereIs(mite).x, level, s, [L, P, '#FFD84A', '#FFFFFF'], 28, 32, 28, 560);
        if (foe) {
          const q = foe, tall = q.shape.bh + q.shape.leg;
          flight = sentOff(g, mite, home, ledge, dir * (far + 15 * s), { ms: 600, high: 13, from: { x: q.x, y: q.y - tall / 2 * q.s, s: mite.s, rot: q.rot } });
          flight.catch(() => {});
        } else { mite.hit = 0; flight = knockFlying(g, mite, dir, { far: 15, high: 13, ms: 600, turns: 1 }); }
        p.armL = p.armR = 'up'; p.eyes = 'wide';
      }
      await wait(300, g);
      p.armL = p.armR = 'side'; p.eyes = looks(dir);
      await (flight ?? wait(260, g));
      await wait(60, g);
    } catch (e) { brokenOff(g, foe, dir); throw e; } finally {
      props.delete(train);
      atRest(g, line);
    }
  },
};

// Each move: how likely it is on a pest close by (near) and further off (far), and in a duel.
export const MOVES = [
  { id: 'spikes', move: spikes, near: 4, far: 1.5, duel: 2, reach: AFAR },
  { id: 'enter', move: enter, near: 1.6, far: 1, duel: 1.6, power: 2 },
  { id: 'push', move: ram, near: 1, far: 3.5, duel: 1.8, reach: AFAR },
];

export default {
  label: 'Typed attacks',
  range: 'near',
  moves: MOVES,
  showcase: MOVES.map(m => [m.move.label, m.move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > FAR * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
