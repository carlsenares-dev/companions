// Ultracode, Clawd's last resort in a fight (fights.js calls ultra). It types one word and presses Enter.
// Up it goes, twice its size and in all colors, and puts its sunglasses on. Ring after ring its little ones pop up
// round it, until there are a hundred of them, turning. They stop. They salute. Clawd points, and down they all come,
// one behind the other, in long arcs onto whoever it is for, and heap up on them. For a moment it's quiet under
// there. Then the spark that turns over its head while it thinks (noodling.js) opens as high as the screen, and every ray of it
// carries its little ones off. Done, and ticked off. They all fly home into Clawd as it comes down. But for one, who is late.
//
// ultra(g, targets, strike): targets are the companions it's for, strike(target) is called as the spark opens on
// each (at nearly the same moment, however many there are: each gets its share of the little ones).
//
// The little ones are one drawing each way they stand and for each color (sheetOf), and the spark is one for each step
// it opens (sparkOf): made once, put down as often as it takes. Where everyone is follows from the time alone (crowd),
// the script only says what comes next.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, density, readable, hash, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { takeOff } from '../look-over.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { blendHex } from '../color.js';
import { drawText, textWidth } from '../pixelfont.js';
import * as fx from '../particles.js';
import { popIn, drawPill, drawIcon } from './badge.js';
import { coat } from './paintover.js';
import { sized, TINY } from './crabparts.js';
import { footing } from './footing.js';
import { slam } from './warleap.js';
import { inStep, holds, clash } from './godsclash.js';

const WORD = 'ULTRACODE';                      // (the same in every language: it's what one types)
const MANY = 120, RINGS = 4;                   // how many little ones there are, and in how many rings
const BEATS = [330, 290, 250, 330];            // ms from one ring to the next
const FLY = 640, STREAM = 460;                 // ms one takes down to its place, and from the first to leave to the last
const HOME = 560;                              // ms one takes back
const LUNGE = 190;                             // ms their ball takes over to another god's big attack (godsclash.js)
const RAINBOW = ['#FF5D5D', '#FF8A3D', '#FFB52E', '#FFD93B', '#B8E04A', '#5FD16B', '#35CFA5', '#3FC3EE', '#4C8DFF', '#7B6CFF', '#B45CF5', '#F25CC0'];
const HUES = RAINBOW.length, OWN = HUES;       // (OWN: its own colors)
const LIGHT = '#FFF1C2', GOLD = '#FFD25A';
const BACK = '#26211E', EDGE = '#4A403A', INK = '#F0936F', DONE = '#7FE0A2', TICK = '#2FA45B';
const hueOf = i => ((Math.floor(i) % HUES) + HUES) % HUES;
const heightOf = c => (c.shape.bh + c.shape.leg) * c.s;
const curve = (a, b, c, t) => (1 - t) * (1 - t) * a + 2 * t * (1 - t) * b + t * t * c;

// ---------- the little ones' drawings ----------
const POSES = {
  stand: {}, salute: { armR: 'head' }, fly: { armL: 'up', armR: 'up', legs: 'spread' }, cheer: { armL: 'up', armR: 'up', eyes: 'wide' },
  left: { armL: 'up', legs: 'walkA' }, right: { armR: 'up', legs: 'walkB' },
};
const NAMES = Object.keys(POSES), WIDE = 14, HIGH = 9;                   // a drawing's place on the sheet, in their pixels
// All of them on one sheet: a column for each way they stand, a row for each color, and the last row in its own skin.
function sheetOf(me, u) {
  const sheet = document.createElement('canvas'), ctx = sheet.getContext('2d'), dpr = density(), now = clockNow();
  const look = me.evil ? evilLook(me.design, me.look) : me.look;
  sheet.width = NAMES.length * WIDE * u * dpr; sheet.height = (HUES + 1) * HIGH * u * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  NAMES.forEach((name, i) => {
    const { px } = buildCompanion(look.design || me.design, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', face: 1, view: 'front', sit: false,
      outfit: { body: 'none', head: 'none' }, extra: look.extra, eyeColors: look.eyes, ...TINY, ...POSES[name] }, now);
    const body = px.filter(([, , tag]) => tag[0] === '@'), face = px.filter(([, , tag]) => tag[0] !== '@');
    for (let hue = 0; hue <= HUES; hue++) {
      const x = (i * WIDE + WIDE / 2) * u, y = (hue + 1) * HIGH * u;
      blit(body, x, y, u, now, look, hue < HUES ? color => blendHex(color.slice(0, 7), RAINBOW[hue], 0.82) : null, ctx);
      blit(face, x, y, u, now, look, null, ctx);
    }
  });
  const w = WIDE * u, h = HIGH * u;
  return (name, hue, x, y) => env.ctx.drawImage(sheet, NAMES.indexOf(name) * w * dpr, hue * h * dpr, w * dpr, h * dpr, Math.round(x) - w / 2, Math.round(y) - h, w, h);
}

// ---------- the word ----------
// What it types, on a dark strip over its head: letter by letter (typed), all colors once it's whole, and with a
// tick in front of it when it's done.
function typing(me) {
  const w = textWidth(WORD) + 14, h = 9;
  const strip = { typed: 0, sent: Infinity, done: Infinity, gone: Infinity, draw(now) {
    const b = me.bbox, k = 1 - clamp((now - strip.gone) / 200, 0, 1);
    if (!b || k <= 0) return;
    const ctx = env.ctx, u = Math.max(2, Math.round(readable() * 0.7)), hit = clamp(1 - (now - strip.sent) / 220, 0, 1), up = now >= strip.sent ? Math.round(hit * 3) : 0;
    const over = b.t - (h + 3) * u >= 2, x = Math.round(clamp((b.l + b.r) / 2 - w * u / 2, 2, Math.max(2, env.W - w * u - 2))), y = Math.round(over ? b.t - (h + 3 + up) * u : b.b + 3 * u);
    const box = (c, r, cw, ch, fill) => { ctx.fillStyle = fill; ctx.fillRect(x + c * u, y + r * u, cw * u, ch * u); }, a = ctx.globalAlpha;
    ctx.globalAlpha = a * k;
    box(1, 0, w - 2, h, EDGE); box(0, 1, w, h - 2, EDGE); box(1, 1, w - 2, h - 2, BACK);
    if (now >= strip.done) drawIcon(ctx, 'check', x + 2 * u, y + 2 * u, u, DONE);
    else for (const [c, r] of [[0, 0], [1, 1], [2, 2], [1, 3], [0, 4]]) box(3 + c, 2 + r, 1, 1, INK);
    let c = 8;
    const whole = strip.typed >= WORD.length;
    [...WORD].slice(0, strip.typed).forEach((ch, i) => {
      drawText(ctx, ch, x + c * u, y + 2 * u, u, whole ? RAINBOW[hueOf(i * 1.3 - now / 70)] : '#FFE1D2');
      c += textWidth(ch) + 1;
    });
    if (now < strip.sent && (!whole || now % 260 < 130)) box(c, 2, 3, 5, INK);
    ctx.globalAlpha = a;
  } };
  return strip;
}

// ---------- the spark ----------
// The spark, `far` screen pixels to the end of its longest rays: each ray in a color of its own and lighter toward the heart (`gold`: all of
// them gold), and short gold ones between them. put(x, y, i) puts frame i of it down with its heart at (x, y). Every frame is painted once, a
// pixel for a square, when it's needed first or before that (put.ahead(), one a call), and put down large.
const STEP = 2 * Math.PI / HUES, LONG = [[1, 0.7, 0.84], [0.92, 0.82, 0.74]], TINTS = [0.85, 0.6, 0.35];
// Its frames, [how far it is open, how much of its rays is gone again from the heart outward, which of them are the long ones].
const FRAMES = [[0.35, 0, 0], [0.65, 0, 0], [0.88, 0, 0], [1, 0, 0], [1, 0, 1], ...[1, 2, 3, 4, 5].map(k => [1, k / 6, 0])], OPEN = 3, GOING = 5;
function sparkOf(far, gold = false) {
  const cell = Math.max(1, Math.round((far > 56 * env.S ? 2 : 1) * env.S)), n = Math.round(far / cell), side = 2 * n + 1, thick = Math.max(1, n * 0.057), made = [];
  const colors = RAINBOW.map(c => (gold ? GOLD : c)), tints = colors.map(c => TINTS.map(k => blendHex(c, LIGHT, k)));
  const colorAt = (c, r, [open, gone, odd]) => {
    const d = Math.hypot(c, r), a = Math.atan2(r, c) / STEP, j = Math.round(a), hue = hueOf(j), end = n * open * LONG[odd][hue % 3];
    const along = d * Math.cos((a - j) * STEP), off = d * Math.abs(Math.sin((a - j) * STEP)), v = (a - Math.floor(a) - 0.5) * STEP;      // (v: from the middle between two)
    if (!gone && d < n * 0.13 * open) return LIGHT;
    if (off <= thick && along <= end && along >= end * gone) return off < thick * 0.5 && along < end * 0.9 ? tints[hue][Math.floor(along / end / 0.301)] : colors[hue];
    return !gone && d * Math.abs(Math.sin(v)) < thick * 0.4 && d < n * open * (odd ? 0.4 : 0.48) ? GOLD : null;
  };
  const frame = i => {
    if (made[i]) return made[i];
    const sheet = made[i] = document.createElement('canvas'), ctx = sheet.getContext('2d');
    sheet.width = sheet.height = side;
    // (A row at a time, and in it what is of one color at once.)
    for (let r = -n; r <= n; r++) for (let c = -n, from = c, was = null; c <= n + 1; c++) {
      const color = c > n ? null : colorAt(c, r, FRAMES[i]);
      if (color === was) continue;
      if (was) { ctx.fillStyle = was; ctx.fillRect(from + n, r + n, c - from, 1); }
      from = c; was = color;
    }
    return sheet;
  };
  const put = (x, y, i) => env.ctx.drawImage(frame(i), Math.round(x - side * cell / 2), Math.round(y - side * cell / 2), side * cell, side * cell);
  put.ahead = () => { const i = FRAMES.findIndex((_, k) => !made[k]); if (i >= 0) frame(i); };
  return put;
}

// ---------- all of it together ----------
function crowd(me, foes) {
  const s = me.s, u = Math.max(2, Math.round(s)), wide = Math.min(0.46 * env.H, 0.46 * env.W, 110 * s), near = Math.min(27 * s, wide * 0.5), share = Math.max(0.46, foes.length ** -0.4);
  const put = sheetOf(me, u), strip = typing(me), list = [], radii = Array.from({ length: RINGS }, (_, k) => lerp(near, wide - 4 * u, k / (RINGS - 1)));
  const middle = () => ({ x: me.x, y: me.y - me.jump + me.bob - heightOf(me) / 2 });
  // Each foe has a wedge of the rings, the one that is to its side anyway.
  const angle = foe => Math.atan2(foe.y - me.y + 60 * s, foe.x - me.x), hits = [...foes].sort((a, b) => angle(a) - angle(b)).map(foe => ({ foe, at: Infinity }));
  radii.forEach((r, ring) => {
    const n = Math.min(Math.round(MANY * r / radii.reduce((sum, v) => sum + v, 0)), Math.floor(2 * Math.PI * r / (9 * u)));
    for (let i = 0; i < n; i++) {
      const part = (i / n) * hits.length;
      list.push({ ring, r, a: (i / n) * 2 * Math.PI - Math.PI, i, hit: hits[Math.floor(part)], delay: (part % 1) * STREAM + ring * 45, lag: (i % 4) * 28 });
    }
  });
  // Their places in the heap, row by row from the ground: it covers whoever it is, and is no higher than there is room.
  // (Against another god's big attack they make a ball instead, on Clawd's side of it, and that goes for it: `lunge`.)
  const meeting = foes[0]?.meeting;
  for (const hit of hits) {
    const mine = hit.mine = list.filter(k => k.hit === hit).sort((a, b) => a.delay - b.delay), { foe } = hit, W = foe.shape.bw * foe.s + 6 * s, H = heightOf(foe) + 3 * s, w = 7 * u, h = 4 * u;
    if (meeting) {
      const across = Math.sqrt(mine.length * w * h * 1.5 * 4 / Math.PI), rows = Math.round(across / h);
      Object.assign(hit, { wide: across, high: across });
      for (let i = 0, row = 0; i < mine.length; row++) {
        const n = Math.max(1, Math.round(across * Math.sqrt(Math.max(0.04, 1 - (2 * (row + 0.5) / rows - 1) ** 2)) / w));
        for (let at = 0; at < n && i < mine.length; at++, i++) Object.assign(mine[i], { row, dx: (at - (n - 1) / 2) * w + (hash(i, row, 3) - 0.5) * u, dy: across / 2 - row * h });
      }
      continue;
    }
    const all = mine.length * w * h * 1.3, tall = clamp(Math.sqrt(all * H / W), Math.min(H, 5 * h), Math.max(5 * h, foe.y - 8 * u));
    hit.wide = Math.max(W, all / tall); hit.high = 0;                        // (on a very small screen there are too few for everyone)
    for (let i = 0, row = 0; i < mine.length; row++) {
      const n = Math.max(1, Math.round(hit.wide * Math.sqrt(Math.max(0.04, 1 - (row * h / tall) ** 2)) / w));
      for (let at = 0; at < n && i < mine.length; at++, i++) Object.assign(mine[i], { row, dx: (at - (n - 1) / 2) * w + (hash(i, row, 3) - 0.5) * u, dy: -row * h });
      hit.high = (row + 1) * h;
    }
  }
  const far = 0.52 * env.H * share, spark = sparkOf(far), halo = sparkOf(1.3 * near, true), glow = sparkOf(Math.max(...hits.map(hit => Math.min(hit.wide / 2, hit.high))) + 14 * s, true);
  const S = { kind: 'ultracode', owner: me, alpha: 1, strip, hits, u, wide, share, middle, turn: 0, dark: 0, light: 0, shake: 0, ringAt: radii.map(() => Infinity), saluteAt: Infinity, goAt: Infinity, hitAt: Infinity, homeAt: Infinity, late: null, lunge: 0 };
  // The place of one in the heap on its foe, who may still be backing away.
  const aside = meeting ? Math.sign(me.x - foes[0].x) || 1 : 0, off = ({ wide: w }) => aside * w * lerp(1.15, 0.42, S.lunge);
  const over = hit => { const { foe, wide: w } = hit; return clamp(foe.x + (aside && off(hit)), Math.min(w / 2, env.W / 2), Math.max(env.W - w / 2, env.W / 2)); }, heap = ({ hit, dx, dy }) => ({ x: over(hit) + dx, y: hit.foe.y - (hit.foe.jump || 0) + dy });
  const inRing = (k, now) => {
    const q = middle(), t = clamp((now - S.ringAt[k.ring] - k.lag) / 280, 0, 1), a = k.a + (k.ring % 2 ? -1 : 1) * S.turn;
    return { x: q.x + Math.cos(a) * k.r * popIn(t), y: q.y + Math.sin(a) * k.r * popIn(t) + 2 * u, t };
  };
  const down = (k, q, t) => { const e = t ** 1.5; return { x: curve(k.from.x, lerp(k.from.x, q.x, 0.8), q.x, e), y: curve(k.from.y, Math.max(-0.15 * env.H, Math.min(k.from.y, q.y) - 0.35 * env.H), q.y, e) }; };
  // Where one is now, how it stands and in what color: null while it isn't there. (front: before everyone.)
  const placed = (k, now) => {
    if (now < S.ringAt[k.ring] + k.lag) return null;
    if (now < S.goAt + k.delay) {
      const { x, y, t } = inRing(k, now);
      return { x, y, pose: now >= S.saluteAt ? 'salute' : t < 1 ? 'cheer' : 'stand', hue: hueOf(k.a / STEP + k.ring * 2 - now / 110) };
    }
    if (now < S.hitAt) {
      const t = (now - S.goAt - k.delay) / FLY, q = heap(k), hue = hueOf(k.row * 1.5);
      k.from ??= inRing(k, now);
      if (t < 1) return { ...down(k, q, t), pose: 'fly', hue, t, to: q, front: t > 0.75 };
      return { x: q.x + (hash(k.i, k.ring, Math.floor(now / 50)) - 0.5) * 3 * u * S.shake, y: q.y, pose: Math.floor(now / 90 + k.i) % 2 ? 'left' : 'right', hue, front: true };
    }
    // Off along a ray, a moment up there, and home.
    if (!k.out) {
      const i = k.hit.mine.indexOf(k), ray = i % HUES, d = far * LONG[0][ray % 3] * lerp(0.25, 1, (Math.floor(i / HUES) + 1) / Math.ceil(k.hit.mine.length / HUES));
      Object.assign(k, { ray, at: heap(k), back: hash(i, 5, 7) * 480, out: { x: clamp(k.hit.x + Math.cos(ray * STEP) * d, 5 * u, env.W - 5 * u), y: clamp(k.hit.y + Math.sin(ray * STEP) * d + 2 * u, 6 * u, env.H - 2 * u) } });
    }
    const t = clamp((now - S.hitAt) / 540, 0, 1), v = (now - S.homeAt - k.back) / HOME, e = easeInOut(clamp(v, 0, 1)), q = middle();
    if (v >= 1) return null;
    if (v < 0) return { x: lerp(k.at.x, k.out.x, easeOut(t)), y: lerp(k.at.y, k.out.y, easeOut(t)) + Math.sin(now / 170 + k.i) * u * t, pose: 'cheer', hue: k.ray, front: true };
    return { x: curve(k.out.x, lerp(k.out.x, q.x, 0.3), q.x, e), y: curve(k.out.y, Math.min(k.out.y, q.y) - 10 * s, q.y + 2 * u, e), pose: 'fly', hue: v > 0.35 ? OWN : k.ray, front: v < 0.8 };
  };
  // The spark on a foe, behind everybody: up from where it stands, so that all of it fits on the screen and a ray still ends on it.
  function bang(hit, now) {
    const t = now - hit.at, up = easeOut(Math.min(1, t / 160)), i = t < 126 ? Math.floor(t / 42) : t < 620 ? OPEN + Math.floor(t / 170) % 2 : GOING + Math.floor((t - 620) / 85);
    if (t >= 0 && i < FRAMES.length) spark(lerp(hit.foe.x, hit.x, up), lerp(hit.from, hit.y, up), i);
  }
  // Another thing done: a tick over where it was.
  function tick({ foe, from, at }, now, a) {
    const t = now - at - 640, v = Math.max(2, Math.round(1.3 * env.S)), gone = clamp((t - 1100) / 260, 0, 1);
    if (t < 0 || gone >= 1) return;
    env.ctx.globalAlpha = a * (1 - gone);
    drawPill(env.ctx, { x: clamp(foe.x, 7 * v, env.W - 7 * v), y: Math.max(11 * v, from - (10 + gone * 4) * env.S), u: v, color: TICK, icon: 'check', k: popIn(clamp(t / 200, 0, 1)), edge: '#FFFFFF' });
  }
  // (To and fro once in 340 ms: no more than three times a second, it's as high as the screen.)
  const frameFor = (k, beat) => (k < 1 ? Math.floor(k * OPEN) : OPEN + Math.floor(beat) % 2);          // (a spark that opens and stays: `k` of the way)
  const paint = front => now => {
    const ctx = env.ctx, a = ctx.globalAlpha, smooth = ctx.imageSmoothingEnabled, c = middle();
    ctx.imageSmoothingEnabled = false;
    if (!front) {
      if (S.dark > 0) { ctx.globalAlpha = a * (meeting ? 0.14 : 0.28) * S.dark; ctx.fillStyle = '#17122B'; ctx.fillRect(0, 0, env.W, env.H); }
      ctx.globalAlpha = a * 0.75;
      if (S.light > 0) halo(c.x, c.y, frameFor(S.light, now / 170));
      ctx.globalAlpha = a;
      for (const hit of hits) bang(hit, now);
    } else if (S.shake > 0) for (const hit of hits) glow(over(hit), hit.foe.y - (meeting ? 0 : hit.high * 0.4), frameFor(S.shake, now / 170));
    for (const k of list) {
      const q = placed(k, now);
      if (!q || !!q.front !== front) continue;
      if (q.to) for (let j = 4; j > 0; j--) {                                              // (its trail, a square a step)
        const v = q.t - 0.032 * j, w = Math.round((4.4 - 0.8 * j) * u);
        if (v <= 0) continue;
        const b = down(k, q.to, v);
        ctx.globalAlpha = a * (0.85 - 0.16 * j); ctx.fillStyle = RAINBOW[q.hue];
        ctx.fillRect(Math.round(b.x - w / 2), Math.round(b.y - 2 * u - w / 2), w, w);
      }
      ctx.globalAlpha = a;
      put(q.pose, q.hue, q.x, q.y);
    }
    if (S.late && !S.late.behind === front) put(S.late.pose, OWN, S.late.x, S.late.y);
    if (front) {
      for (const hit of hits) tick(hit, now, a);
      ctx.globalAlpha = a;
      strip.draw(now);
    }
    ctx.imageSmoothingEnabled = smooth; ctx.globalAlpha = a;
  };
  // Where the spark opens for each of them, once they are all under there. (Many of them: every other one a little higher.)
  S.aim = () => hits.forEach((hit, i) => {
    const { foe } = hit, from = foe.y - (foe.jump || 0) - heightOf(foe) / 2, r = 0.92 * far;
    Object.assign(hit, { from, x: clamp(foe.x, r * 0.6, env.W - r * 0.6), y: clamp(from, r, env.H - r) - (hits.length > 2 && i % 2 ? 0.7 * r : 0) });
  });
  return Object.assign(S, { ahead: spark.ahead, draw: paint(false), drawFront: paint(true) });
}

export default {
  label: 'Ultracode',
  meets: { lands: 6440, colors: () => ['#FFF1C2', '#FFC36B', '#F0936F', '#D97757', '#A8503A'], piece: ['.22222.', '2242422', '.22222.', '.2.2.2.'], clash },
  async ultra(g, targets, strike) {
    const me = g.me, s = me.s, big = 2 * s, p = me.pose, foes = targets.filter(Boolean), first = foes[0], own = me.anchor ? footing(me) : null;
    if (!first) return;
    const toward = () => (first.x < me.x ? 'left' : 'right');
    setShape(me, 'normal', 'front');
    const S = crowd(me, foes), { strip } = S;
    let paint = null;
    props.add(S);
    try {
      p.eyes = toward();
      await wait(260, g);
      // It types, a claw at a time. The whole word. And Enter.
      p.eyes = 'down';
      for (let i = 1; i <= WORD.length; i++) {
        strip.typed = i;
        p.armL = i % 2 ? 'down' : 'hold'; p.armR = i % 2 ? 'hold' : 'down';
        me.bob = i % 2 ? 0 : -Math.round(s / 3);
        await wait(82, g);
      }
      me.bob = 0; p.armL = 'side'; p.armR = 'up'; p.eyes = 'center';
      await wait(300, g);
      p.armR = 'down';
      pulse(me, 'squash');
      strip.sent = clockNow();
      fx.burst(me.x, me.y - heightOf(me), s, RAINBOW, 24, 22, 0, 520);
      await wait(180, g);
      // Off the ground, in all colors, to where there's room all round it. And its sunglasses.
      paint = coat(me, 'rainbow', 12000);
      me.moving = true;
      p.eyes = 'closed'; p.armL = p.armR = 'up'; p.legs = 'none';
      sized(me, 12, 4, 0);
      const mid = 2 * big, to = Math.max(16 * s, Math.min(me.y - mid - 10 * s, 0.47 * env.H)), high = Math.max(4 * s, me.y - mid - to);
      const aside = clamp(me.x, Math.min(0.75 * S.wide, env.W / 2), Math.max(env.W - 0.75 * S.wide, env.W / 2)) - me.x;
      let up = 0, last = clockNow(), speed = 0.0006;
      const hover = () => {
        const now = clockNow();
        own?.by(Math.round(aside * up));
        me.s = Math.round(lerp(s, big, clamp(up * 1.5 - 0.25, 0, 1)));
        me.jump = Math.round(high * up + Math.sin(now / 260) * s * up);
        S.turn += speed * (now - last); last = now;
      };
      await animate(1050, g, t => {
        up = easeInOut(t); paint.progress = Math.min(1, t * 1.8); S.dark = t; S.light = clamp(t * 2 - 1, 0, 1);
        me.rot = 0.04 * Math.sin(t * 60) * t;
        hover();
        if (Math.random() < 0.7) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * s, y: me.y - me.jump + rand(0, 3) * s, vy: rand(6, 16) * s, life: rand(300, 520), size: rand(0.5, 0.9), color: RAINBOW[hueOf(rand(0, HUES))], shrink: true, fade: 1 });
      });
      me.rot = 0;
      p.glasses = true;
      fx.star(me.x + 4 * s, S.middle().y - s, 420, { color: '#FFFFFF' });
      await animate(240, g, hover);
      // Ring after ring of little ones.
      for (const [k, ms] of BEATS.entries()) {
        S.ringAt[k] = clockNow();
        p.armL = p.armR = k % 2 ? 'reach' : 'up';
        pulse(me, 'stretch');
        fx.burst(me.x, S.middle().y, s, RAINBOW, 10, 20 + 8 * k, 0, 300);
        await animate(ms, g, hover);
      }
      await animate(260, g, hover);
      // They stand still, and salute. So does Clawd.
      speed = 0;
      S.saluteAt = clockNow();
      p.armL = 'side'; p.armR = 'head';
      await animate(420, g, () => { hover(); S.ahead(); });
      // Off with them.
      const arm = toward() === 'left' ? 'armL' : 'armR';
      p.armL = p.armR = 'side'; p[arm] = 'hold';
      S.goAt = clockNow();
      await animate(STREAM + 45 * RINGS + FLY, g, hover);
      // All of them on it. It trembles, and light comes out from under them.
      await animate(380, g, t => { hover(); S.shake = t; });
      // Against another god's big attack: all of them at it, at once.
      if (first.meeting) {
        await animate(await inStep(first, LUNGE, g, hover), g, t => { hover(); S.lunge = t * t; });
        strike(first);
        await holds(g, hover);
      }
      // And the spark opens.
      S.aim();
      const t0 = S.hitAt = clockNow();
      S.shake = 0;
      p.armL = p.armR = 'up';
      let struck = 0;
      const strikes = () => {
        while (struck < S.hits.length && clockNow() - t0 >= struck * 35) {
          const hit = S.hits[struck++];
          hit.at = clockNow();
          slam(me, hit.foe.x, hit.foe.y, Math.max(0.5, S.share));
          for (let k = 0; k < Math.round(34 * S.share); k++) fx.emit({ kind: 'square', x: hit.x, y: hit.y, vx: rand(-34, 34) * s, vy: -rand(14, 64) * s, g: 62 * s, life: rand(900, 1500), size: rand(0.7, 1.2), color: RAINBOW[k % HUES], fade: 1 });
          strike(hit.foe);
        }
      };
      strikes();
      strip.done = t0;
      await animate(1020, g, t => { hover(); strikes(); S.dark = 1 - t; S.light = Math.max(0, 1 - 2 * t); });
      // Home they come, and down it goes.
      S.homeAt = clockNow();
      paint.fadeFrom = clockNow() - 500;
      p.armL = p.armR = 'reach';
      await animate(1080, g, t => { up = 1 - easeInOut(t); hover(); if (Math.random() < 0.25) fx.star(me.x + rand(-7, 7) * s, S.middle().y + rand(-4, 4) * s, 380, { color: GOLD }); });
      own?.by(0);
      Object.assign(me, { s, jump: 0, moving: false });
      Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side' });
      setShape(me, 'normal', 'front');
      pulse(me, 'squash');
      fx.puff(me.x, me.y, s);
      strip.gone = clockNow() + 100;
      await wait(260, g);
      p.glasses = false; p.eyes = 'center';
      await wait(200, g);
      // One is late. It comes down onto Clawd's head, and salutes.
      const side = toward() === 'left' ? -1 : 1, head = () => me.y - heightOf(me);
      p.eyes = toward();
      await animate(520, g, t => { S.late = { pose: 'fly', x: me.x + side * 34 * s * (1 - t), y: head() - 30 * s * (1 - t) * (1 - t) - 5 * s * Math.sin(Math.PI * t) }; });
      pulse(me, 'squash');
      p.eyes = 'up';
      S.late.pose = 'salute';
      await animate(560, g, () => { S.late.y = head(); });
      S.late.behind = true;                                  // (and in it goes)
      await animate(180, g, t => { S.late.y = head() + t * 4 * S.u; });
      S.late = null;
      p.eyes = 'closed';
      fx.star(me.x, head(), 420, { color: GOLD });
      await wait(240, g);
    } finally {
      props.delete(S);
      if (paint) takeOff(me, paint);
      own?.by(0);                                            // (where it stood, if nobody has put it anywhere else)
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', glasses: false });
      Object.assign(me, { s, rot: 0, jump: 0, bob: 0, moving: false });
    }
    setShape(me, 'normal', 'front');
  },
};
