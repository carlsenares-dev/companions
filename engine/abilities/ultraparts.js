// What Clawd's ultracode (ultracode.js) puts on the screen, each drawn once and put down as often as it takes: its little ones in all their
// poses (crewSheet), lines of code (codeLines), a small terminal window (windowPicture), the spark it thinks with (sparkOf), and the giant
// its little ones make (giantOf). And the ways out of either of its big attacks (waysOut). Not an ability itself.
//
// Every picture has one pixel for a square and is put on the screen enlarged, so it is small however large the screen is.

import { env, clamp, rand, hash, easeInOut } from '../core.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { blit, colorOf } from '../pixels.js';
import { blendHex } from '../color.js';
import { emit } from '../particles.js';
import { props } from '../stage.js';
import { floorY } from '../world.js';
import { clockNow } from '../clock.js';
import { TINY } from './crabparts.js';

export const RAINBOW = ['#FF5D5D', '#FF8A3D', '#FFB52E', '#FFD93B', '#B8E04A', '#5FD16B', '#35CFA5', '#3FC3EE', '#4C8DFF', '#7B6CFF', '#B45CF5', '#F25CC0'];
export const LIGHT = '#FFF1C2', GOLD = '#FFD25A', BACK = '#26211E', EDGE = '#5A4E47', INK = '#F0936F', DONE = '#7FE0A2';
const HUES = RAINBOW.length;
export const hueOf = i => ((Math.floor(i) % HUES) + HUES) % HUES;

// Beside whoever it is for, for one that gets away (clear in miss.js): on a window only away from Clawd, and on one in the upper part of the
// screen low over it, since a leap would go out over the top.
export function waysOut(me, foe) {
  const side = Math.sign(foe.x - me.x) || 1, base = floorY();
  return foe.y < base ? [{ side, low: foe.y < 0.55 * base }] : [{ side }, { side: -side }];
}

// A landing shakes the ground only. A second reaction could touch somebody whose blow was refused.
export function impact(me, x, y, power) {
  const s = me.s, start = clockNow(), wide = Math.ceil(8 * power);
  const mark = (kind, ms, paint) => {
    const prop = { kind, owner: me, aboveFloor: true, alpha: 1, draw(now) {
      const t = (now - start) / ms;
      if (t >= 1) { props.delete(prop); return; }
      const { ctx } = env;
      ctx.globalAlpha = 0.85 * (1 - t * t);
      paint(ctx, t);
    } };
    props.add(prop);
  };
  // Two forks under the point of contact, and a ripple in the colors of the beam.
  mark('cracks', 1500 * Math.sqrt(power), ctx => {
    ctx.fillStyle = '#3E3229';
    for (const d of [-1, 1]) for (let i = 0; i < wide; i++) {
      const px = Math.round(x + d * i * s), py = Math.round(y - s + Math.floor(i / 3) * s);
      ctx.fillRect(px, py, s, Math.ceil(s / 2));
      if (i === 3) ctx.fillRect(px, py, Math.ceil(s / 2), 2 * s);
    }
  });
  mark('shockwave', 500, (ctx, t) => {
    const n = Math.ceil(36 * power), r = (2 + 22 * power * t * (2 - t)) * s;
    for (let i = 0; i < n; i++) {
      const a = i * Math.PI * 2 / n;
      ctx.fillStyle = i % 3 ? LIGHT : RAINBOW[hueOf(i)];
      ctx.fillRect(Math.round(x + r * Math.cos(a)), Math.round(y - s + 0.22 * r * Math.sin(a)), s, Math.ceil(0.6 * s));
    }
  });
}

// The sparks belong to Clawd even at the other end of the screen.
export function scatter(owner, x, y, s, colors, n, speed, life) {
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2), v = rand(0.4, 1) * speed * s;
    emit({ kind: 'square', owner, aboveFloor: true, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rand(0.7, 1.1) * life, size: rand(0.5, 0.9), color: colors[i % colors.length], shrink: true, fade: 1 });
  }
}

function canvasOf(w, h) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d') };
}
const looks = me => (me.evil ? evilLook(me.design, me.look) : me.look);

// ---------- the little ones ----------
const POSES = {
  stand: {}, salute: { armR: 'head' }, cheer: { armL: 'up', armR: 'up', eyes: 'wide' }, laugh: { armL: 'up', armR: 'up', eyes: 'closed', legs: 'spread' },
  fly: { armL: 'up', armR: 'up', legs: 'spread' }, runA: { armL: 'up', legs: 'walkA' }, runB: { armR: 'up', legs: 'walkB' },
  typeA: { armL: 'down', armR: 'hold', eyes: 'down' }, typeB: { armL: 'hold', armR: 'down', eyes: 'down' },
  ram: { armL: 'hold', armR: 'hold', legs: 'spread' }, sat: { eyes: 'closed', legs: 'none' },
};
const NAMES = Object.keys(POSES), WIDE = 18, HIGH = 10;                  // (a drawing's place on the sheet)
// What each of them has on, in a color of its own, by the row it is in: a scarf or a cap. One has nothing (PLAIN), and one is as dark as an
// eye (DARK: the giant's eyes are made of those).
const SCARF = Array.from({ length: 8 }, (_, c) => [c - 4, -2]).concat([[1, -1], [2, -1]]), CAP = [-3, -2, -1, 0, 1, 2].map(c => [c, -5]).concat([-1, 0].map(c => [c, -6]));
const THINGS = [['#3FA7F5', SCARF], ['#FFD23F', CAP], ['#3CCB7F', SCARF], ['#F25CC0', CAP], ['#8E6CFF', SCARF], ['#35CFC5', CAP], ['#FFE680', SCARF], ['#F4F1EA', CAP]];
export const DRESSED = THINGS.length, PLAIN = DRESSED, DARK = DRESSED + 1;
export const thingColor = row => THINGS[row % DRESSED][0];

export function crewSheet(me, now) {
  const { canvas, ctx } = canvasOf(NAMES.length * WIDE, (DARK + 1) * HIGH), look = looks(me), eye = look.color('E', 0, 0, now);
  NAMES.forEach((name, i) => {
    const { px } = buildCompanion(look.design || me.design, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', face: 1, view: 'front', sit: false,
      outfit: { body: 'none', head: 'none' }, extra: look.extra, eyeColors: look.eyes, ...TINY, ...POSES[name] }, now);
    const x = i * WIDE + WIDE / 2, body = px.filter(([, , tag]) => tag[0] === '@'), face = px.filter(([, , tag]) => tag[0] !== '@');
    for (let row = 0; row <= DARK; row++) {
      const y = (row + 1) * HIGH, dark = row === DARK;
      blit(body, x, y, 1, now, look, dark ? c => blendHex(c.slice(0, 7), eye, 0.86) : null, ctx);
      if (THINGS[row]) blit(THINGS[row][1].map(([c, r]) => [c, r, THINGS[row][0]]), x, y, 1, now, null, null, ctx);
      blit(face, x, y, 1, now, look, dark ? () => '#8A5A48' : null, ctx);
    }
  });
  const from = (name, row) => [canvas, NAMES.indexOf(name) * WIDE, row * HIGH, WIDE, HIGH];
  // One with its feet at (x, y), a square of it `u` screen pixels.
  const put = (name, row, x, y, u) => env.ctx.drawImage(...from(name, row), Math.round(x) - WIDE / 2 * u, Math.round(y) - HIGH * u, WIDE * u, HIGH * u);
  return Object.assign(put, { into: (to, name, row, x, y) => to.drawImage(...from(name, row), x - WIDE / 2, y - HIGH, WIDE, HIGH) });
}

// ---------- lines of code ----------
// As in an editor, each word only a block of its color: nothing one could read.
const LONG = 220, LINES = 24, CODE = ['#FF7A8A', '#FFB86B', '#FFE27A', '#8DE58A', '#5FD8E8', '#7DA8FF', '#C58CFF', '#FF8AD0', '#E8E3DA'];
export function codeLines() {
  const { canvas, ctx } = canvasOf(LONG, LINES);
  for (let r = 0; r < LINES; r++) for (let c = 0, k = 0; c < LONG - 12; k++) {
    const w = 2 + Math.floor(hash(r, k, 1) * 9);
    ctx.fillStyle = CODE[Math.floor(hash(r, k, 2) * CODE.length)];
    ctx.fillRect(c, r, w, 1);
    c += w + (hash(r, k, 3) < 0.12 ? 9 : 1);
  }
  // Across the whole screen, every line at its own speed: `gone` is how far the slowest has come (screen pixels).
  return Object.assign((gone, u) => {
    const ctx = env.ctx, n = Math.ceil(env.H / (4 * u)), long = LONG * u;
    for (let i = 0; i < n; i++) {
      const on = gone * (1 + 1.3 * hash(i, 4, 4)) - 0.9 * long * hash(i, 5, 6);             // (they come in one after the other)
      if (on > 0) ctx.drawImage(canvas, 0, i % LINES, LONG, 1, Math.round(on % (env.W + long) - long), (4 * i + 1) * u, long, u);
    }
  }, { piece: (r, c, w, x, y, u) => env.ctx.drawImage(canvas, c, r % LINES, w, 1, x, y, w * u, u) });
}

// ---------- a window ----------
// A small terminal, WINDOW.w by WINDOW.h squares: its bar on top with the three dots, room for some code, a desk one of them types at, and what is
// left to do. (fill: 0 to 1, of the bar at the bottom.)
export const WINDOW = { w: 28, h: 21, desk: 16 };
export function windowPicture() {
  const { canvas, ctx } = canvasOf(WINDOW.w, WINDOW.h), { w, h, desk } = WINDOW, box = (c, r, cw, ch, fill) => { ctx.fillStyle = fill; ctx.fillRect(c, r, cw, ch); };
  box(1, 0, w - 2, h, EDGE); box(0, 1, w, h - 2, EDGE); box(1, 3, w - 2, h - 4, BACK);
  ['#FF6B5E', '#FFC94A', '#5FD16B'].forEach((color, i) => box(2 + 2 * i, 1, 1, 1, color));
  box(1, desk, w - 2, 1, '#4A3F39');
  box(3, desk + 2, w - 6, 2, '#3B332E');
  return canvas;
}

// ---------- the spark ----------
// The spark, `far` screen pixels to the end of its longest rays: each ray in a color of its own and lighter toward the heart (`gold`: all of
// them gold), and short gold ones between them. put(x, y, i) puts frame i of it down with its heart at (x, y).
const STEP = 2 * Math.PI / HUES, RAYS = [[1, 0.7, 0.84], [0.92, 0.82, 0.74]], TINTS = [0.85, 0.6, 0.35];
// Its frames, [how far it is open, how much of its rays is gone again from the heart outward, which of them are the long ones].
const FRAMES = [[0.35, 0, 0], [0.65, 0, 0], [0.88, 0, 0], [1, 0, 0], [1, 0, 1], ...[1, 2, 3, 4, 5].map(k => [1, k / 6, 0])];
export const OPEN = 3, GOING = 5, SPARKS = FRAMES.length;
export function sparkOf(far, gold = false) {
  const cell = Math.max(1, Math.round((far > 56 * env.S ? 2 : 1) * env.S)), n = Math.round(far / cell), side = 2 * n + 1, thick = Math.max(1, n * 0.057), made = [];
  const colors = RAINBOW.map(c => (gold ? GOLD : c)), tints = colors.map(c => TINTS.map(k => blendHex(c, LIGHT, k)));
  const colorAt = (c, r, [open, gone, odd]) => {
    const d = Math.hypot(c, r), a = Math.atan2(r, c) / STEP, j = Math.round(a), hue = hueOf(j), end = n * open * RAYS[odd][hue % 3];
    const along = d * Math.cos((a - j) * STEP), off = d * Math.abs(Math.sin((a - j) * STEP)), v = (a - Math.floor(a) - 0.5) * STEP;      // (v: from the middle between two)
    if (!gone && d < n * 0.13 * open) return LIGHT;
    if (off <= thick && along <= end && along >= end * gone) return off < thick * 0.5 && along < end * 0.9 ? tints[hue][Math.floor(along / end / 0.301)] : colors[hue];
    return !gone && d * Math.abs(Math.sin(v)) < thick * 0.4 && d < n * open * (odd ? 0.4 : 0.48) ? GOLD : null;
  };
  const frame = i => {
    if (made[i]) return made[i];
    const { canvas, ctx } = canvasOf(side, side);
    // (A row at a time, and in it what is of one color at once.)
    for (let r = -n; r <= n; r++) for (let c = -n, from = c, was = null; c <= n + 1; c++) {
      const color = c > n ? null : colorAt(c, r, FRAMES[i]);
      if (color === was) continue;
      if (was) { ctx.fillStyle = was; ctx.fillRect(from + n, r + n, c - from, 1); }
      from = c; was = color;
    }
    return made[i] = canvas;
  };
  const put = (x, y, i) => env.ctx.drawImage(frame(i), Math.round(x - side * cell / 2), Math.round(y - side * cell / 2), side * cell, side * cell);
  put.ahead = () => { const i = FRAMES.findIndex((_, k) => !made[k]); if (i >= 0) frame(i); };      // (one a call)
  return put;
}

// ---------- the giant ----------
// Clawd, as high as there is room, and each bit of it is a little one that stands on the head of the next. Measured in its own large squares, G
// screen pixels each: 8 wide, 5 high, on legs 1.6 long, its arms 3.3 long. It is one picture for its body and one for an arm. The little
// ones come onto them a row at a time (grow), and come off again in pieces (crumble). What light there is comes from above: from its brow down
// to its chest it gets darker (SHADE of the way to DUSK), and whoever is before it there stands out (`chest`: its color there, from afar).
export const GIANT = { w: 8, h: 5, leg: 1.6, arm: 3.3, shoulder: 2.4 };
const TILE = { w: 10, h: 4 }, EYES = [1.75, 6.25], LOOKS = [1.05, 2.65], LEGS = [1, 2.6, 5.4, 7], PIECE = { c: 4, r: 4 }, SHADE = 0.2, DUSK = '#17122B';
export function giantOf(me, sheet, G, now) {
  const u = Math.max(1, Math.round(G / 28)), look = looks(me), tall = GIANT.h + GIANT.leg, eye = look.color('E', 0, 0, now);
  const cols = 2 * Math.round(GIANT.w * G / (TILE.w * u) / 2), rows = Math.round(tall * G / (TILE.h * u)), w = cols * TILE.w, h = rows * TILE.h;
  const shade = k => blendHex(colorOf('@body', 0, 0, now, look).slice(0, 7), eye, k), under = shade(0.34), dark = blendHex(eye, '#000000', 0.2);
  const body = canvasOf(w + 4, h), armCols = Math.max(3, Math.round(GIANT.arm * G / (TILE.w * u))), armRows = Math.max(2, Math.round(G / (TILE.h * u))), arm = canvasOf(armCols * TILE.w + 4, armRows * TILE.h);
  for (const { ctx } of [body, arm]) ctx.imageSmoothingEnabled = false;
  // What is at a tile: 'B' its body, 'L' a leg, 'E' an eye, '-' the line a closed one is.
  const at = (c, r) => {
    const x = (c + 0.5) / cols * GIANT.w, y = (r + 0.5) / rows * tall, side = Math.min(x, GIANT.w - x);
    if (y > GIANT.h) return LEGS.some(mid => Math.abs(side - mid) < 0.42) ? 'L' : null;
    if (Math.abs(side - EYES[0]) > 0.52 || y < LOOKS[0] || y > LOOKS[1]) return 'B';
    return Math.abs(y - (LOOKS[0] + LOOKS[1]) / 2) < tall / rows * 0.75 ? '-' : 'E';
  };
  const shadeAt = r => SHADE * easeInOut(clamp(((r + 0.5) / rows * tall - 0.6) / 2, 0, 1));
  const stamp = ({ ctx }, c, r, isDark, base = under) => {
    ctx.fillStyle = isDark ? dark : base;
    ctx.fillRect(c * TILE.w + 2, r * TILE.h, TILE.w, TILE.h);
    // (Now and then one of them has its scarf on, the rest is Clawd's own color: so it is one Clawd, from afar.)
    sheet.into(ctx, ['stand', 'cheer', 'stand', 'salute'][Math.floor(hash(c, r, 6) * 4)], isDark ? DARK : hash(c, r, 5) < 0.1 ? 2 * Math.floor(hash(c, r, 8) * DRESSED / 2) : PLAIN, (c + 0.5) * TILE.w + 2, (r + 1) * TILE.h);
    // (Each a shade of its own, so that one sees where one ends and the next begins.)
    const tone = hash(c, r, 12), over = (color, k) => { ctx.globalAlpha = k; ctx.fillStyle = color; ctx.fillRect(c * TILE.w + 2, r * TILE.h, TILE.w, TILE.h); ctx.globalAlpha = 1; };
    if (isDark) return;
    if (tone <= 0.3 || tone >= 0.7) over(tone < 0.5 ? '#000000' : '#FFFFFF', 0.11);
    if (ctx === body.ctx && shadeAt(r) > 0) over(DUSK, shadeAt(r));
  };
  // In the order they come: from the feet up, each row from the outside in, some a little ahead.
  const todo = [], eyes = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const what = at(c, r);
    if (!what) continue;
    todo.push({ c, r, dark: what === '-', due: (rows - 1 - r + 1.7 * hash(c, r, 2)) / (rows + 1.7) });
    if (what === 'E') eyes.push({ c, r, off: Math.abs((r + 0.5) / rows * tall - (LOOKS[0] + LOOKS[1]) / 2) / (LOOKS[1] - LOOKS[0]) * 2 });
  }
  todo.sort((a, b) => a.due - b.due); eyes.sort((a, b) => a.off - b.off);
  for (let r = armRows - 1; r >= 0; r--) for (let c = 0; c < armCols; c++) stamp(arm, c, r, false, shade(0.22));
  // (An arm is before its body, which has the same color: so it is a little lighter, and throws a shadow on it.)
  const shadow = canvasOf(1, 1);
  shadow.ctx.fillStyle = eye; shadow.ctx.fillRect(0, 0, 1, 1);
  arm.ctx.globalAlpha = 0.2; arm.ctx.fillStyle = '#FFE9C8'; arm.ctx.fillRect(2, 0, armCols * TILE.w, armRows * TILE.h); arm.ctx.globalAlpha = 1;
  const giant = {
    u, G, chest: blendHex(shade(0.2), DUSK, SHADE), count: todo.length + 2 * armCols * armRows, w: w * u, h: h * u, long: armCols * TILE.w * u, thick: armRows * TILE.h * u, top: 0,
    // As much of it as there is by now (0 to 1), and how far its eyes are open.
    grow(k) {
      while (todo.length && todo[0].due <= k) { const { c, r, dark: line } = todo.shift(); stamp(body, c, r, line); giant.top = Math.max(giant.top, (rows - r) * TILE.h * u); }
    },
    look(k) { while (eyes.length && eyes[0].off <= k) { const { c, r } = eyes.shift(); stamp(body, c, r, true); } },
    // Its body with the middle of its feet at (x, y); `legs`: false while it has them tucked in.
    draw(x, y, legs = true) {
      const n = legs ? h : Math.round(GIANT.h / tall * rows) * TILE.h;
      env.ctx.drawImage(body.canvas, 0, 0, w + 4, n, Math.round(x - (w + 4) * u / 2), Math.round(y - h * u), (w + 4) * u, n * u);
    },
    // An arm from its shoulder at (x, y), `turn` from straight up toward its other side (radians), on its left (-1) or right (1). k: how much of it there is. shade: how dark its shadow is.
    arm(x, y, side, turn, k = 1, shade = 0.5) {
      const n = Math.ceil(armCols * k) * TILE.w + 4, ctx = env.ctx;
      if (k <= 0) return;
      const a = ctx.globalAlpha, off = Math.round(0.17 * G);
      for (const [drop, picture, alpha] of [[off, shadow.canvas, shade], [0, arm.canvas, 1]]) {
          if (!alpha) continue;
        ctx.save();
        ctx.globalAlpha = a * alpha;
        ctx.translate(Math.round(x), Math.round(y) + drop); ctx.scale(side, 1); ctx.rotate(-Math.PI / 2 - turn);
        ctx.drawImage(picture, 0, 0, drop ? 1 : n, drop ? 1 : armRows * TILE.h, -giant.thick / 2, -giant.thick / 2, n * u, giant.thick);
        ctx.restore();
      }
    },
    // The pieces it comes apart in, from the top down: where each one's middle is, from the middle of its feet, and when it goes (0 to 1). crumble(k) takes away those that are due.
    pieces: [],
    crumble(k) {
      for (const p of giant.pieces) if (!p.gone && p.due <= k) { p.gone = true; body.ctx.clearRect(p.c * TILE.w + (p.c ? 2 : 0), p.r * TILE.h, PIECE.c * TILE.w + 4, PIECE.r * TILE.h); }
    },
  };
  for (let r = 0; r < rows; r += PIECE.r) for (let c = 0; c < cols; c += PIECE.c) {
    if (!at(Math.min(cols - 1, c + 1), Math.min(rows - 1, r + 1)) && !at(Math.min(cols - 1, c + 2), Math.min(rows - 1, r + 2))) { giant.pieces.push({ c, r, due: 0.8 * r / rows, empty: true }); continue; }
    giant.pieces.push({ c, r, due: clamp(0.8 * r / rows + 0.2 * hash(c, r, 9), 0, 1), x: ((c + PIECE.c / 2) - cols / 2) * TILE.w * u, y: -(rows - r - PIECE.r / 2) * TILE.h * u });
  }
  return giant;
}
