// Zeus calls a storm and wakes Frankenstein's Monster with it: three bolts go into his seams, and with each of them he is bigger and wider
// awake. Then the slow one is the fastest on the screen. He leaps up into the cloud, takes all of it in both hands and brings it down on
// the other one, through to the ground. That's the end of the storm, and he is as small as before. He looks at his hands.
//
// Everything is drawn from the time `t` alone (hash, not Math.random), by one prop, so nothing is left of it once that is gone.

import { animate, clamp, easeInOut, easeOut, env, hash, isCurrent, lerp, still } from '../core.js';
import { baseOf, cast, pointOf, setShape, spanOf } from '../companion.js';
import { ceiling } from '../world.js';
import { clockNow } from '../clock.js';
import { blendHex } from '../color.js';
import { props } from '../stage.js';
import { footing } from './footing.js';
import { lightningOf } from './lightning.js';
import { STORM_CLOUD } from './cloud.js';
import { boltTip } from './thunderbolt.js';
import { carryAngle, holdAt, weaponOf } from './weapons.js';

const BOLTS = [900, 1620, 2340], CLAIM = 2760, LEAP = 2980, IN = 3130, GRAB = 3520, BACK = 3730, HIT = 4100, BURST = 4220, TOSS = 4380, DOWN = 5120, REST = 5360, END = 6600;
const SHRINK = [HIT + 280, HIT + 640], HOP = [HIT + 700, HIT + 1040];
const TAU = Math.PI * 2;
const part = (t, a, b) => clamp((t - a) / (b - a), 0, 1);
const slide = (t, a, b) => easeInOut(part(t, a, b));
const arc = k => 4 * k * (1 - k);
const mix = (a, b, k) => ({ x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k) });
const wide = me => Math.max(...spanOf(me).map(Math.abs)) * me.s;

// ---------- lightning ----------
// The cells of `u` screen pixels a jagged way from a to b goes through, `jag` cells to either side. seed: which one.
function jagged(a, b, u, jag, seed, each = 5) {
  const dx = (b.x - a.x) / u, dy = (b.y - a.y) / u, far = Math.hypot(dx, dy) || 1, n = Math.max(2, Math.round(far / each)), cells = [];
  const at = i => {
    const k = i / n, off = i && i < n ? ((i + seed) % 2 ? 1 : -1) * jag * (0.35 + 0.65 * hash(i, seed, 3)) * Math.min(1, 5 * k, 5 * (1 - k)) : 0;
    return [a.x / u + dx * k - dy / far * off, a.y / u + dy * k + dx / far * off];
  };
  for (let i = 0, [x, y] = at(0); i < n; i++) {
    const [x1, y1] = at(i + 1), steps = Math.max(1, Math.round(Math.max(Math.abs(x1 - x), Math.abs(y1 - y))));
    for (let k = 0; k < steps; k++) cells.push([Math.round(lerp(x, x1, k / steps)), Math.round(lerp(y, y1, k / steps))]);
    [x, y] = [x1, y1];
  }
  return cells;
}
// Ways like that, each { cells, w } (w(k): how thick it is at k of its length, 0 to 3), one over the other: the glow, the color, and the white core.
function lightning(ways, u, [white, pale, main, glow], alpha = 1) {
  const { ctx } = env, a = ctx.globalAlpha;
  for (const [ring, color, seen] of [[3, glow, 0.45], [2, main, 1], [1, pale, 1], [0, white, 1]]) {
    ctx.beginPath();
    for (const { cells, w } of ways) cells.forEach(([c, r], i) => {
      const k = Math.round(ring - 3 + w(i / cells.length));
      if (k < 0 || i % (k + 1)) return;       // (squares that thick overlap)
      ctx.rect((c - k) * u, (r - k) * u, (2 * k + 1) * u, (2 * k + 1) * u);
    });
    ctx.globalAlpha = a * alpha * seen;
    ctx.fillStyle = color;
    ctx.fill();
  }
  ctx.globalAlpha = a;
}
const sharp = w => k => w * (1 - k ** 3);       // (to a point)
const even = w => () => w;

// ---------- the storm ----------
// Its puffs: where each of them is in the sky, in his hands and pressed flat (in halves of the cloud's width and height), and how big.
const PUFFS = Array.from({ length: 13 }, (_, i) => {
  const k = i / 12 * 2 - 1, turn = i * 2.4, far = Math.sqrt((i + 0.5) / 13);
  return { sky: [k * 0.84, 0.3 - 0.5 * (1 - k * k) * (0.5 + hash(i, 2, 7))], held: [Math.cos(turn) * far * 0.72, Math.sin(turn) * far * 0.66],
    r: 0.42 + 0.34 * (1 - k * k) + 0.14 * hash(i, 5, 1), held_r: 0.5 + 0.14 * hash(i, 8, 1) };
});
// Round shapes as one, in whole squares: each row's pieces, joined where they meet. low: nothing under that.
function discs(list, u, color, dy = 0, size = 1, low = Infinity) {
  const { ctx } = env, rows = new Map();
  for (const { x, y, r } of list) {
    const c = Math.round(x / u), m = Math.round((y + dy * r) / u), R = Math.round(r * size / u);
    for (let j = -R; j <= R; j++) {
      if ((m + j + 1) * u > low) break;
      const half = Math.floor(Math.sqrt((R + 0.4) ** 2 - j * j));
      if (!rows.has(m + j)) rows.set(m + j, []);
      rows.get(m + j).push([c - half, c + half + 1]);
    }
  }
  ctx.beginPath();
  for (const [row, pieces] of rows) {
    pieces.sort((a, b) => a[0] - b[0]);
    let [from, to] = pieces[0];
    for (const [l, r] of pieces) {
      if (l > to) { ctx.rect(from * u, row * u, (to - from) * u, u); [from, to] = [l, r]; } else to = Math.max(to, r);
    }
    ctx.rect(from * u, row * u, (to - from) * u, u);
  }
  ctx.fillStyle = color;
  ctx.fill();
}
// Lit from above, and from inside where lightning is at work in it: lively, how much of it is (0 to 1). live: and that shows through.
function cloud(list, u, ink, t, lively, live = false, low = Infinity) {
  const [top, main, shade, dark] = ink.cloud, beat = Math.floor(t / 110), works = list.filter((_, i) => hash(i, beat, 4) < lively);
  discs(list, u, dark, 0, 1, low);
  discs(list, u, shade, -0.14, 0.9, low);
  discs(works, u, ink.lit[2], -0.1, 0.86, low);
  discs(list, u, main, -0.3, 0.72, low);
  discs(works, u, ink.lit[1], -0.24, 0.66, low);
  discs(list, u, top, -0.52, 0.42, low);
  discs(works, u, ink.lit[0], -0.34, 0.36, low);
  if (live) lightning(works.slice(1).map((q, i) => ({ cells: jagged(works[i], q, u, 2, beat + i, 3), w: even(1.5) })), u, ink.bolt);
}

// ---------- the scene ----------
function inksOf(z) {
  const bolt = lightningOf(z), [white, pale, main, glow, deep] = bolt;
  const night = blendHex('#0A0D1C', deep, 0.2);
  return { bolt, white, pale, main, glow, deep, night, cloud: STORM_CLOUD.map((c, i) => blendHex(c, deep, 0.1 + 0.05 * i)),
    lit: [blendHex(glow, white, 0.6), blendHex(STORM_CLOUD[0], glow, 0.6), blendHex(STORM_CLOUD[2], glow, 0.45)] };
}

async function play(g, gF, targets, strike) {
  const m = g.me, z = gF.me, foe = targets[0], dir = Math.sign(foe.x - m.x) || 1, s0 = m.s, u = Math.max(1, Math.round(s0));
  const him = footing(m), ink = inksOf(z), runs = [m, z].map(o => [o, o.gen]), foeRun = foe.gen, { bw, bh, leg } = m.shapes.normal, rows = bh + leg;
  const there = () => foe.gen === foeRun && !foe.held && cast.includes(foe);
  const roof = ceiling() ?? 0, level = him.at().y, room = level - roof;
  // How big he gets: twice himself, or as far as it goes under the top of the screen.
  const big = clamp(Math.floor((room - 2 * s0) / (rows + 1)), s0, 2 * s0), sizes = [1, 2, 3].map(k => Math.round(lerp(s0, big, k / 3)));
  // The cloud in the sky, in his hands and around the other one (half its width, half its height).
  const thick = clamp(room * 0.2, 4 * s0, 15 * s0), sky = { w: Math.min(clamp(env.W * 0.24, 30 * s0, 60 * s0), 4.2 * thick), h: thick };
  const held = { w: Math.max(19 * s0, 1.1 * wide(foe)), h: clamp(room * 0.17, 4 * s0, 15 * s0) };
  const high = Math.max(roof + Math.min(sky.h * 0.8, room * 0.14), level - Math.max(62 * s0, room * 0.62));
  const aside = him.at().x, hang = clamp(aside + dir * 4 * s0, Math.min(sky.w, env.W / 2), Math.max(env.W - sky.w, env.W / 2));
  let t = 0, its = null, struck = false, hit = null, landed = null, mine = null, ends = 0, home = m.anchor, put = s0;
  const hits = [];

  const headOf = () => ({ x: m.x, y: m.y - m.jump - rows * m.s });
  // (Behind his head, down to both his hands.)
  const arms = 0.84 * rows * big + 0.55 * held.h;
  const carried = () => ({ x: m.x + Math.sin(m.rot) * arms, y: m.y - Math.cos(m.rot) * arms });

  // Where his feet are from the leap to the blow: up into the cloud, back for a run-up, and down on the other one.
  function flight() {
    const at = him.at(), low = its?.at() ?? foe, top = Math.min(at.y, roof + arms + 1.4 * held.h);
    const up = { x: hang, y: Math.min(at.y, Math.max(top, high + arms)) };
    const near = low.x - dir * (wide(foe) + 0.42 * bw * big), edge = Math.min(held.w + 8 * s0, env.W / 2);
    // (Over Zeus, or with no room for that, as far as to him.)
    const above = at.y - top > 16 * z.s, run = above ? 34 * s0 : clamp(Math.abs(z.x - at.x) - wide(z) - bw / 2 * big - 2 * s0, 0, 34 * s0);
    const back = { x: above ? clamp(at.x - dir * run, edge, env.W - edge) : at.x - dir * run, y: top };
    if (t < IN) return mix(at, up, easeOut(part(t, LEAP, IN)));
    if (t < GRAB) { const k = part(t, IN, GRAB); return { x: up.x + Math.sin(k * 26) * 2.2 * s0 * (1 - k), y: up.y + Math.sin(k * 19) * 1.2 * s0 }; }
    if (t < BACK) return mix(up, back, easeInOut(part(t, GRAB, BACK)));
    const k = part(t, BACK, HIT) ** 1.7, over = { x: near + dir * 2 * s0, y: top }, end = { x: near, y: low.y };
    return mix(mix(back, over, k), mix(over, end, k), k);
  }

  // ---------- Zeus ----------
  function calls() {
    const p = z.pose, a0 = carryAngle(z), last = BOLTS[2];
    if (t < last + 420) {
      setShape(z, 'side', 'side', dir);
      p.grip = weaponOf(z);
      const up = slide(t, 220, 640), down = Math.max(...BOLTS.map(at => slide(t, at - 110, at) * (1 - slide(t, at + 250, at + 480))));
      holdAt(z, lerp(lerp(0, 2.95, up), 1.35, down), lerp(lerp(a0, -0.1, up), 1.25, down));
      z.rot = dir * (-0.07 * up + 0.2 * down);
      z.jump = 2.5 * z.s * Math.max(...BOLTS.map(at => arc(part(t, at - 160, at + 60))));
      p.eyes = t < 300 ? 'center' : down > 0.4 ? 'center' : 'up';
      return;
    }
    // It was his storm. He looks after it, and then at the empty sky.
    setShape(z, 'normal', 'front', dir);
    const lowered = slide(t, last + 420, last + 700), shock = t > HIT ? 1 - slide(t, HIT + 80, HIT + 420) : 0;
    if (lowered < 1) { p.grip = weaponOf(z); holdAt(z, lerp(2.95, 0, lowered), lerp(-0.1, a0, lowered)); } else Object.assign(p, { grip: null, wrist: 0, armR: 'side' });
    z.rot = -dir * 0.16 * shock;
    z.jump = 4 * z.s * (arc(part(t, IN, IN + 260)) + arc(part(t, HIT, HIT + 300)));
    p.eyes = t < IN ? 'up' : t < HIT + 260 ? 'wide' : t < HIT + 1150 ? 'up' : t < HIT + 1500 ? 'center' : 'closed';
    if (t > HIT + 1400) p.armR = -1.05 - 0.4 * (0.5 - 0.5 * Math.cos((t - HIT - 1400) / 190)) * slide(t, HIT + 1400, HIT + 1550);      // (his beard)
  }

  // ---------- the Monster ----------
  function glow() {
    const k = Math.max(0, ...BOLTS.map((at, i) => (t >= at ? [0.45, 0.75, 1][i] : 0)));
    return k * (1 - part(t, HIT + 120, SHRINK[1] + 260));
  }
  const since = () => { const at = BOLTS.findLast(at => t >= at); return at === undefined ? Infinity : t - at; };
  const flare = () => 1 - part(since(), 90, 320);
  // Struck he is dark, and his seams are light. Then he is pale all over, and then himself again, with his seams still lit.
  const seam = m.look.color('@x', 0, 0, clockNow()), mending = () => blendHex(ink.main, ink.white, 0.3 + 0.7 * flare());
  const shine = c => {
    if (c[0] !== '#' || c.length > 7) return c;
    const k = glow(), dark = since() < 90;
    if (c === seam && k > 0) return blendHex(c, mending(), Math.min(1, k * (0.8 + 0.2 * Math.sin(t / 37)) + flare()));
    return dark ? blendHex(c, ink.night, 0.82) : blendHex(c, flare() > 0.4 ? ink.pale : ink.glow, Math.max(0.14 * k, 0.8 * flare()));
  };
  // The long seam down his face, where his two halves meet.
  const SEAM = [[8, 2], [8, 3], [7, 4], [6, 5], [6, 6], [6, 7], [7, 8], [6, 9]];
  function seams() {
    const k = Math.min(1, glow() + (glow() && flare())), { ctx } = env, cos = Math.cos(m.rot), sin = Math.sin(m.rot);
    if (!k) return;
    ctx.fillStyle = mending();
    ctx.globalAlpha = k * (0.75 + 0.25 * Math.sin(t / 31));
    for (const cell of SEAM) {
      const q = pointOf(m, cell), x = q.x - m.x, y = q.y - m.y;
      ctx.fillRect(Math.round(m.x + x * cos - y * sin - m.s / 2), Math.round(m.y + x * sin + y * cos - m.s / 2), m.s, m.s);
    }
    ctx.globalAlpha = 1;
  }

  function wakes() {
    const p = m.pose, n = BOLTS.filter(at => t >= at).length, jolt = n && flare(), past = since();
    m.tint = shine;
    p.armsFront = false;
    p.variant = null;
    if (t < LEAP) {
      const grows = n ? part(past, 0, 130) : 0;
      put = m.s = n ? Math.round(lerp(n > 1 ? sizes[n - 2] : s0, sizes[n - 1], grows)) : s0;
      const half = (bw / 2 + 1) * m.s;
      him.by(clamp(aside, half, env.W - half) - aside);
      setShape(m, t > LEAP - 190 ? 'squash' : 'normal', 'front', dir);
      m.jump = n ? m.s * 2.2 * arc(part(past, 0, 260)) : 0;
      m.rot = jolt ? (Math.floor(t / 40) % 2 ? 0.07 : -0.07) * jolt : n === 3 ? 0.012 * (Math.floor(t / 33) % 2 ? 1 : -1) : 0;
      m.rotAround = 'feet';
      const stiff = n ? lerp(2.3, [0.35, 0.7, 1.1][n - 1], slide(past, 260, 520)) : 0;
      p.armL = p.armR = n ? stiff : 'side';
      p.eyes = !n ? (t < 420 ? (dir > 0 ? 'left' : 'right') : 'up') : jolt > 0.1 ? 'wide' : n < 3 ? (past < 560 ? 'down' : 'up') : t < CLAIM ? 'wide' : 'up';
      if (n && jolt > 0.1) p.variant = 'oh';
      return;
    }
    if (t < HIT) {
      const q = flight();
      home = m.anchor ?? home;
      Object.assign(m, { anchor: null, moving: true, jump: 0, x: q.x, y: q.y });
      put = m.s = big;
      setShape(m, t < IN ? 'stretch' : 'normal', 'front', dir);
      m.rotAround = 'feet';
      m.rot = t < GRAB ? 0 : dir * (-0.3 * slide(t, GRAB, BACK) + 0.62 * part(t, BACK, HIT) ** 1.4);
      p.armL = p.armR = Math.PI;
      p.legs = 'spread';
      p.eyes = t < GRAB ? 'up' : dir > 0 ? 'right' : 'left';
      return;
    }
    const low = its?.at() ?? foe, back = slide(t, ...HOP);
    if (!landed) landed = { x: m.x, y: low.y };
    // Both arms down on it, until all of it has gone out of them.
    const over = 1 - slide(t, SHRINK[0], SHRINK[1]);
    if (t < HOP[1]) {
      const at = him.at();
      Object.assign(m, { anchor: null, moving: true, x: lerp(landed.x, at.x + ends, back), y: lerp(landed.y, at.y, back), jump: 5 * s0 * arc(back) });
      put = m.s = Math.round(lerp(big, s0, part(t, ...SHRINK)));
      setShape(m, over > 0.6 ? 'squash' : 'normal', 'front', dir);
      m.rot = dir * 0.3 * over;
      p.armsFront = over > 0;
      const near = dir > 0 ? 'armR' : 'armL', far = dir > 0 ? 'armL' : 'armR';
      p[near] = lerp(0.1, 1.15, over); p[far] = lerp(0.1, -1.35, over);
      p.legs = 'stand';
      p.eyes = over > 0.3 ? 'closed' : 'wide';
      return;
    }
    if (!m.anchor) { m.anchor = home; m.moving = false; him.by(ends); }
    put = m.s = s0;
    Object.assign(m, { jump: 0, rot: 0 });
    setShape(m, 'normal', 'front', dir);
    // His hands. One, the other. Then whom he has hit with them. He didn't mean to.
    const e = t - HOP[1], looks = e > 120 && e < 920;
    p.variant = e > 120 ? 'oh' : null;
    p.armL = p.armR = looks ? 2.1 : 'side';
    p.eyes = e < 120 ? 'wide' : e < 520 ? (dir > 0 ? 'left' : 'right') : e < 1210 ? (dir > 0 ? 'right' : 'left') : 'down';
  }

  // ---------- the other one ----------
  // It looks after him: up, back, and up again. Then it's too late.
  function watches() {
    if (!its) {
      if (!there() || t < CLAIM) return;
      strike.claim?.(foe);
      its = footing(foe);
    }
    if (!there() || t >= HIT) return;
    setShape(foe, t > HIT - 130 ? 'squash' : 'normal', 'front', -dir);
    foe.rotAround = 'feet';
    foe.rot = dir * (0.06 + 0.1 * slide(t, BACK, HIT)) + (Math.floor(t / 45) % 2 ? 0.02 : -0.02);
    Object.assign(foe.pose, { armL: 'up', armR: 'up', eyes: t < GRAB ? 'up' : t < BACK + 120 ? (dir > 0 ? 'left' : 'right') : 'wide' });
  }
  const tossed = { high: 0, far: 0, turns: true };
  function lands() {
    struck = true;
    const low = its?.at() ?? { x: foe.x, y: foe.y }, tall = (foe.shapes.normal.bh + foe.shapes.normal.leg) * foe.s;
    hit = { x: low.x, y: low.y };
    for (const o of targets) if (strike(o)) hits.push({ o, gen: o.gen });
    if (hits[0]?.o !== foe || !there()) return;
    const geo = foe.anchor && baseOf(foe.anchor).geom();
    const edge = geo ? (dir > 0 ? Math.min(env.W, geo.x2) : Math.max(0, geo.x1)) : foe.x;
    tossed.far = clamp(dir * (edge - foe.x) - wide(foe) - foe.s, 0, 14 * foe.s);
    tossed.high = clamp(low.y - roof - tall - 2 * foe.s, 2 * foe.s, Math.max(40 * foe.s, 0.32 * room));
    mine = c => (c[0] !== '#' || c.length > 7 ? c : t < HIT + 90 ? ink.night : t < HIT + 180 ? blendHex(c, ink.pale, 0.85) : t < HIT + 270 ? blendHex(c, ink.night, 0.8) : blendHex(c, ink.night, 0.35 * (1 - part(t, HIT + 270, DOWN))));
    tossed.turns = tossed.high > 0.6 * tall;       // (with no room for that it only rocks)
    // (He ends up with as much room to it as they had.)
    const end = its.at().x + dir * tossed.far, at = him.at().x, need = (wide(foe) / foe.s + 1) * foe.s + (wide(m) / m.s + 1) * s0 + 25 * env.S;
    ends = dir * Math.max(0, Math.min(dir * (m.x - at), dir * (end - at) - need));
  }
  function falls() {
    if (!hits.length || hits[0].o !== foe || !there() || !foe.anchor && !foe.moving) return;
    const n = foe.shapes.normal, fly = part(t, TOSS, DOWN), again = part(t, DOWN, REST);
    its.by(dir * tossed.far * (0.82 * fly + 0.18 * easeOut(again)));
    foe.moving = t < REST;
    foe.y = its.at().y - tossed.high * arc(fly) - 0.16 * tossed.high * arc(again);
    foe.jump = 0;
    foe.tint = t < DOWN ? mine : foe.tint === mine ? null : foe.tint;
    Object.assign(foe.pose, { eyes: 'closed', armL: t < DOWN ? 'up' : 'side', armR: t < DOWN ? 'up' : 'side', legs: t < TOSS ? 'none' : t < DOWN ? 'spread' : 'stand', sit: t >= DOWN && !pops });
    if (t < TOSS) {
      foe.shape = { bw: n.bw + 4, bh: Math.max(2, Math.round(n.bh * 0.35)), leg: 0 };
      foe.nextMorph = clockNow() + 60;
      foe.rot = 0;
    } else {
      setShape(foe, t > DOWN && t < DOWN + 110 ? 'squash' : 'normal', 'front', -dir);
      foe.rotAround = 'center';
      foe.rot = fly < 1 ? dir * (tossed.turns ? TAU * easeOut(fly) : 0.3 * Math.sin(fly * TAU)) : dir * 0.16 * arc(again);
    }
  }
  const pops = [foe, m, z].some(o => o.evil);

  // ---------- drawing ----------
  // Each puff on screen now.
  function puffs() {
    if (t < 200) return [];
    const grow = easeOut(part(t, 200, 860)), grab = slide(t, IN, GRAB), from = { x: hang, y: high };
    let at = from, w = sky.w * grow, h = sky.h * (0.4 + 0.6 * grow), k = grab;
    if (t >= IN) { const own = carried(); at = mix(from, own, slide(t, IN, IN + 220)); w = lerp(sky.w, held.w, grab); h = lerp(sky.h, held.h, grab); }
    if (t >= BACK) {
      // From over his head forward, and down on it: over it until the blow, and then right through to the ground.
      const q = hit ?? its?.at() ?? foe, tall = (foe.shapes.normal.bh + foe.shapes.normal.leg) * foe.s, x = q.x + dir * 5 * s0, on = q.y - tall * 0.5 - held.h * 0.2;
      if (t < HIT) {
        at = mix(carried(), { x, y: q.y - tall - held.h * 1.5 }, part(t, HIT - 170, HIT - 16) ** 1.5);
        at.y = Math.min(at.y, q.y - tall - held.h * 1.5 + 2 * Math.max(0, Math.abs(at.x - q.x) - held.w - wide(foe)));
      } else {
        const press = easeOut(part(t, HIT, BURST));
        at = { x, y: lerp(on, q.y - held.h * 0.3, press) };
        w = held.w * (1 + 0.7 * press); h = held.h * (1 - 0.62 * press);
      }
    }
    const shake = t > IN && t < GRAB ? Math.sin(t / 17) * 1.5 * s0 : 0;
    return PUFFS.map((p, i) => {
      const x = lerp(p.sky[0], p.held[0], k), y = lerp(p.sky[1], p.held[1], k), churn = Math.sin(t / 300 + i * 1.9) * 0.04;
      return { x: at.x + (x + churn) * w + shake, y: at.y + y * h, r: lerp(p.r * sky.h * grow, p.held_r * Math.min(held.w, held.h * 1.5), k) * (t >= HIT ? 1 - 0.45 * part(t, HIT, BURST) : 1) };
    });
  }
  // Out to both sides along the ground, every puff by itself.
  function blown() {
    const k = part(t, BURST, HIT + 1100);
    if (k >= 1) return [];
    return PUFFS.map((p, i) => {
      const side = i % 2 ? 1 : -1, far = (10 + 36 * hash(i, 3, 3)) * s0, lift = (3 + 13 * hash(i, 4, 9)) * s0;
      return { x: hit.x + side * (held.w * 0.5 + far * easeOut(k)), y: hit.y - 2 * s0 - lift * Math.sin(k * 2.2), r: 5.5 * s0 * (0.6 + 0.6 * hash(i, 1, 6)) * (1 - k) };
    });
  }

  function dims() {
    const { ctx, W } = env, k = slide(t, 150, 900) * (1 - part(t, HIT + 340, HIT + 760));
    if (k > 0) {
      const bands = 14, h = him.at().y / bands;
      ctx.fillStyle = ink.night;
      for (let i = 0; i < bands; i++) {
        ctx.globalAlpha = k * (0.33 - 0.2 * i / bands);
        ctx.fillRect(0, Math.round(h * i), W, Math.round(h * (i + 1)) - Math.round(h * i));
      }
    }
    ctx.globalAlpha = 1;
  }
  // (How thick the squares of the lightning are: coarser on a long way.)
  const grain = Math.max(2, Math.round(s0 * 0.8), Math.round(room / 250));
  // From his own thunderbolt up into the cloud, and out of that into the Monster.
  function strikes() {
    for (const [i, at] of BOLTS.entries()) {
      if (t < at - 150 || t > at + 330) continue;
      const beat = Math.floor(t / 55), fade = 1 - part(t, at + 200, at + 330), tip = boltTip(z, 0.9);
      if (t < at + 40) lightning([{ cells: jagged(tip, { x: hang - dir * sky.w * 0.5, y: high + sky.h * 0.3 }, grain, 3, beat), w: even(1.6) }], grain, ink.bolt, t < at ? 1 : 0.5);
      if (t < at) continue;
      const head = headOf(), from = { x: hang + (i - 1) * sky.w * 0.34, y: high + sky.h * 0.5 }, end = mix(from, { x: head.x, y: head.y + 3 * m.s }, easeOut(part(t, at, at + 50)));
      const ways = [{ cells: jagged(from, end, grain, 4.5, beat + i, 7), w: even(2 + i * 0.5) }];
      if (i) ways.push({ cells: jagged({ x: from.x + sky.w * 0.3, y: from.y }, end, grain, 5, beat + 9, 6), w: even(1.4) });
      if (i > 1) ways.push({ cells: jagged({ x: from.x - sky.w * 0.9, y: from.y }, end, grain, 5, beat + 21, 6), w: even(1.4) });
      lightning(ways, grain, ink.bolt, fade);
    }
  }
  // Behind him: he stands dark in front of it.
  function flares() {
    for (const [i, at] of BOLTS.entries()) if (t >= at && t < at + 300) star(m.x, m.y - m.jump - rows * m.s * 0.5, (15 + 5 * i) * s0 * (1 - 0.35 * part(t, at, at + 300)), 0.9 * (1 - part(t, at + 80, at + 300)));
  }
  function star(x, y, r, alpha) {
    if (alpha <= 0 || r < u) return;
    const { ctx } = env, a = ctx.globalAlpha;
    for (const [k, color, seen] of [[1, ink.glow, 0.36], [0.68, ink.pale, 0.9], [0.4, ink.white, 1]]) { ctx.globalAlpha = a * alpha * seen; discs([{ x, y, r: r * k }], u, color, 0, 1, him.at().y + 1); }
    ctx.globalAlpha = a;
  }
  // What he is charged with crawls over him.
  function crackles() {
    const k = t < HIT ? glow() : 0;
    if (!k) return;
    const beat = Math.floor(t / 60), ways = [], middle = { x: m.x, y: m.y - m.jump - rows * m.s / 2 };
    for (let i = 0; i < 2 + 2 * k; i++) {
      const a = TAU * hash(i, beat, 1), b = a + 0.7 + 1.1 * hash(i, beat, 2), R = (q, far) => ({ x: middle.x + Math.cos(q) * bw * 0.62 * m.s * far, y: middle.y + Math.sin(q) * rows * 0.58 * m.s * far });
      ways.push({ cells: jagged(R(a, 1), R(b, 1.15), grain, 1.6, beat + i, 3), w: even(1) });
    }
    lightning(ways, grain, ink.bolt, 0.9);
  }
  // The way he has come, as lightning.
  function trail() {
    if (t < LEAP || t > HIT + 110) return;
    const now = t, ways = [], mid = q => ({ x: q.x, y: q.y - rows * big * 0.45 }), points = [];
    for (let back = 0; back <= 300; back += 25) {
      t = Math.min(now, HIT - 1) - back;
      if (t < LEAP) break;
      points.push(mid(flight()));
    }
    t = now;
    points.forEach((q, i) => { if (i && Math.hypot(q.x - points[i - 1].x, q.y - points[i - 1].y) > 2 * s0) ways.push({ cells: jagged(points[i - 1], q, grain, 2.5, i + Math.floor(now / 50), 4), w: even(3.4 * (1 - i / points.length)) }); });
    if (ways.length) lightning(ways, grain, ink.bolt, 1 - part(now, HIT, HIT + 110));
  }
  // All of it goes off at once: up in a crown behind them, and away along the ground.
  function bursts() {
    const h = t - HIT;
    if (h < 0 || h > 760) return;
    const full = hits[0]?.o === foe ? 1 : 0.5, mid = { x: hit.x, y: hit.y - 5 * s0 }, far = full * Math.min(env.W * 0.46, Math.max(hit.y - roof, 60 * s0) * 0.94, 130 * s0);
    const beat = Math.floor(h / 150), out = easeOut(part(h, 0, 110)), fade = 1 - part(h, 400, 720), ways = [], U = Math.max(grain, Math.round(far / 58));
    star(mid.x, mid.y, 36 * s0 * full * (0.45 + 0.55 * out), 0.95 * (1 - part(h, 180, 470)));
    for (let i = 0; i < 9; i++) {
      const a = Math.PI * (1 + (i + 0.5 + 0.5 * (hash(i, 1, 2) - 0.5)) / 9), r = far * out * (0.72 + 0.28 * hash(i, 7, 2)) * (i % 2 ? 0.74 : 1);
      const tip = { x: mid.x + Math.cos(a) * r * 1.15, y: Math.max(roof, mid.y + Math.sin(a) * r) }, fork = mix(mid, tip, 0.45), turn = i % 2 ? 0.5 : -0.5;
      ways.push({ cells: jagged(mid, tip, U, 3.6, i + 9 * beat, 6), w: sharp(4) });
      if (out === 1 && i % 2 === 0) ways.push({ cells: jagged(fork, { x: fork.x + Math.cos(a + turn) * r * 0.4, y: Math.max(roof, fork.y + Math.sin(a + turn) * r * 0.4) }, U, 2, i + 3 * beat, 4), w: sharp(2.2) });
    }
    // (Along what it stands on, to its ends.)
    const geo = foe.anchor && baseOf(foe.anchor).geom(), run = easeOut(part(h, 0, 340)), y = hit.y - 3 * U;
    for (const [i, x] of [Math.max(0, geo?.x1 ?? 0), Math.min(env.W, geo?.x2 ?? env.W)].entries()) {
      ways.push({ cells: jagged({ x: hit.x, y }, { x: lerp(hit.x, clamp(x, hit.x - far * 1.6, hit.x + far * 1.6), run), y }, U, 2, i + 5 * beat, 4), w: sharp(3) });
    }
    lightning(ways, U, ink.bolt, fade);
  }
  // And over to whoever has looked on and was hit as well.
  function leaps() {
    const h = t - HIT;
    if (h < 0 || h > 420) return;
    for (const [i, { o, gen }] of hits.entries()) {
      if (o === foe || o.gen !== gen || o.held) continue;
      const from = { x: hit.x, y: hit.y - 5 * s0 }, to = { x: o.x, y: o.y - o.jump - (o.shape.bh + o.shape.leg) * o.s * 0.6 };
      lightning([{ cells: jagged(from, mix(from, to, easeOut(part(h, 0, 120))), grain, 4.5, i + Math.floor(h / 80), 7), w: even(1.8) }], grain, ink.bolt, 1 - part(h, 240, 420));
    }
  }
  // Smoke off his head and his hands, and off the other one.
  function smokes() {
    if (t < HIT + 400) return;
    const { ctx } = env, from = [[m, 0, -rows], [m, -bw / 2 - 1, -5], [m, bw / 2 + 1, -5], [m, -3, -rows]];
    if (hits[0]?.o === foe && there() && t > DOWN) from.push([foe, 0, -foe.shape.bh - foe.shape.leg], [foe, 2, -foe.shape.bh - foe.shape.leg]);
    from.forEach(([o, c, r], i) => {
      for (let j = 0; j < 3; j++) {
        const k = ((t - HIT) / 900 + i * 0.37 + j / 3) % 1, s = o.s;
        ctx.globalAlpha = 0.8 * (1 - k) * part(t, HIT + 400, HIT + 800) * (1 - part(t, END - 250, END));
        ctx.fillStyle = ['#85808C', '#67636C', '#A29EA8'][(i + j) % 3];
        const big = Math.round(s * (1 + 1.6 * k));
        ctx.fillRect(Math.round(o.x + (c + Math.sin(k * 5 + i) * 1.3) * s), Math.round(o.y - o.jump + (r - 1 - 8 * k) * s), big, big);
      }
    });
    ctx.globalAlpha = 1;
  }

  const ok = () => isCurrent(g) && isCurrent(gF);
  const scene = { kind: 'wholestorm', owner: m, aboveFloor: true, get t() { return t; },
    draw() {
      if (!ok()) return;
      dims();
      flares();
      trail();
      if (t < HIT - 60) cloud(puffs(), u, ink, t, t > IN ? 0.4 : since() < 160 ? 0.75 : 0.14, t > IN);
      bursts();
      if (t >= BURST) cloud(blown(), u, ink, t, 0.12, false, hit.y + 1);
    },
    drawFront() {
      if (!ok()) return;
      strikes();
      seams();
      crackles();
      if (t >= HIT - 60 && t < BURST) cloud(puffs(), u, ink, t, 0.5, true, (its?.at() ?? foe).y + 1);
      leaps();
      smokes();
    } };
  props.add(scene);
  try {
    await animate(END, g, k => {
      still(gF);
      t = k * END;
      calls();
      watches();
      wakes();
      if (t >= HIT && !struck) lands();
      falls();
    });
  } finally {
    props.delete(scene);
    if (m.tint === shine) m.tint = null;
    if (mine && foe.tint === mine) foe.tint = null;
    if (m.s === put) m.s = s0;
    for (const [o, gen] of runs) if (o.gen === gen) o.jump = 0;       // (a hop just begun: too little for anybody else to see to)
  }
}

export default { label: 'The whole storm', together: { stand: 'beside', thrown: true, play } };
