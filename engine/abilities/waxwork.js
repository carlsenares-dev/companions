// Moves with the wax in a lamp (Lull): a move takes hold of it (takeWax), says where each blob should float to,
// where its two eyes are and what shape the wax takes on, and gives it back (giveBack); slow as wax is, it eases
// from the one to the other, and from and to the way it drifts by itself. For eyesapart, waxportrait, lookintoit,
// waxslosh, waxlift, waxstare and waxcool. Where the wax is on its glass is worked out in waxblobs.js. Not an
// ability itself.

import { clockNow } from '../clock.js';
import { wait, isCurrent } from '../core.js';
import { buildCompanion } from '../rig.js';
import { bounds } from '../pixels.js';
import { props } from '../stage.js';
import { lightness, blendHex } from '../color.js';
import { designOf } from './weapons.js';
import { CELLS, SPAN, TOP, COLS, MID, drift, waxLetters, faceOn, letterOf } from './waxblobs.js';

const INDEX = new Map(CELLS.map(([c, r], i) => [r * COLS + c, i]));
const LOOKS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const MOUTHS = { smile: [[-1, 0], [1, 0], [0, 1]], flat: [[-1, 0], [0, 0], [1, 0]], oh: [[0, 0], [0, 1]], grin: [[-2, 0], [-1, 1], [0, 1], [1, 1], [2, 0]], none: [] };

// Its wax in this run's hands. What a move sets:
//   aim(blob, i, now)  where blob i should be: `blob` is where it would drift to (none for one more than it has)
//   ms                 how slowly it gets there
//   eyes               'face' (on the big blob, as its pose says), 'none', or a list of single eyes, each on a blob
//                      of its own: { blob, look, shut }
//   mouth, mouthOn     one of MOUTHS, and the blob it's on
//   shape, k           a shape the wax takes on, and how far it has (0..1)
//   push               how far all of it is pushed aside, in its pixels on the screen (sloshing)
export function takeWax(g, set = {}) {
  const me = g.me, now = clockNow();
  const q = { me, blobs: drift(now), at: now, aim: b => b, ms: 260, eyes: 'face', mouth: 'smile', mouthOn: 0, shape: null, k: 0, push: { x: 0, y: 0 }, ...set };
  q.swap = () => (isCurrent(g) ? drawn(q) : null);
  me.pose.variant = 'live';
  me.pose.swap = q.swap;
  // (A host that draws only when something changes would see the wax set off late, after each moment it lay still: with this
  // thing of its own on stage it goes on.)
  q.flows = { kind: 'wax', owner: me, draw() {} };
  props.add(q.flows);
  return q;
}
export function giveBack(q) {
  const p = q.me.pose;
  props.delete(q.flows);
  if (p.swap === q.swap) { p.swap = null; if (p.variant === 'live') p.variant = null; }
}
// It drifts by itself again, and once it's back where it would be, the move lets go of it.
export async function drifting(g, q, ms = 700) {
  Object.assign(q, { aim: b => b, eyes: 'face', mouth: 'smile', mouthOn: 0, push: { x: 0, y: 0 }, shape: null, k: 0, ms: 160 });
  await wait(ms, g);
  giveBack(q);
}

// What its glass would show at a time that comes, as a text.
export const waxAt = (q, now) => Object.values(drawn({ ...q, blobs: q.blobs.map(b => ({ ...b })) }, now)).join('');

// The letters of its glass, read as it's drawn.
function drawn(q, now = clockNow()) {
  const { me } = q, own = drift(now), ease = 1 - Math.exp(-Math.min(400, now - q.at) / q.ms);
  q.at = now;
  for (let i = 0; i < Math.max(own.length, q.more ?? 0); i++) {
    const to = q.aim(own[i], i, now) || own[i], b = q.blobs[i] ??= { ...to };
    for (const key of ['x', 'y', 'r', 'w']) b[key] = (b[key] ?? 1) + ((to[key] ?? 1) - (b[key] ?? 1)) * ease;
  }
  // Facing left its drawing is mirrored, so what goes left on the screen goes right in it.
  const turned = me.view === 'side', flip = turned && me.face < 0 ? -1 : 1;
  const blobs = q.blobs.map(b => ({ ...b, x: b.x + q.push.x * flip, y: b.y + q.push.y }));
  const letters = waxLetters(blobs, q.shape, q.k);
  const put = (c, r, ch, only = null) => {
    const i = INDEX.get(r * COLS + c), s = SPAN[r - TOP];
    if (i !== undefined && c > s[0] && c < s[1] && (!only || only.test(letters[i]))) letters[i] = ch;
  };
  const eye = (c, r, look, shut) => {
    const [dx, dy] = LOOKS[look] || [0, 0];
    if (shut) { put(c, r + 1, 'K'); put(c + 1, r + 1, 'K'); return; }
    for (let k = look === 'wide' ? -1 : 0; k < 2; k++) for (const d of [0, 1]) put(c + dx * flip + d, r + dy + k, d === 0 && k === (look === 'wide' ? -1 : 0) ? 'Z' : 'K');
  };
  const p = me.pose, shut = p.blink || p.eyes === 'closed' || p.eyes === 'sleep';
  if (q.eyes === 'face' && q.k < 0.5) {
    const f = faceOn(blobs[0], turned ? 1 : 0), look = p.eyes === 'center' && me.gaze ? me.gaze : p.eyes;
    for (const [c, r] of f.eyes) eye(c, r, look, shut);
    for (const d of [-3, 3]) put(f.mouth[0] + d, f.mouth[1], 'P', /[LWD]/);
  } else if (Array.isArray(q.eyes)) for (const e of q.eyes) { const b = blobs[e.blob]; eye(Math.round(b.x - 0.5), Math.round(b.y - 0.6), e.look, e.shut); }
  if (q.eyes !== 'none' && q.k < 0.5) {
    const b = blobs[q.mouthOn], f = faceOn(b, turned ? 1 : 0);
    for (const [dc, dr] of MOUTHS[q.mouth]) put(f.mouth[0] + dc, f.mouth[1] + dr, 'M');
  }
  const swap = {};
  letters.forEach((ch, i) => { swap[letterOf(i)] = ch; });
  return swap;
}

// ---------- its light ----------
// A color with its light turned down by `level` (0..1): not black, but the blue of a room at night.
const NIGHT = '#3F3B86', LEAST = 0.7;
export const unlit = (color, level) => (level > 0 && /^#[0-9a-f]{6}$/i.test(color) ? blendHex(color, NIGHT, LEAST * level) : color);
// ...and all of it, for as long as this thing of its own is on stage (a move cut short leaves it lit again).
export function lightDown(me) {
  const dark = { kind: 'lightdown', redraw: 'still', owner: me, level: 0, draw() {} };
  props.add(dark);
  me.tint = c => (props.has(dark) ? unlit(c, dark.level) : c);
  return dark;
}
export function lightUp(me, dark) { props.delete(dark); me.tint = null; }

// ---------- somebody made of wax ----------
const WIDE = 7, HIGH = 8, FLOOR_ROW = TOP + SPAN.length - 1;    // the room there is for them
// A companion as wax would show it: small enough for the glass, in three shades, its eyes and other dark spots
// left open. A shape for takeWax's `shape`; `melt` (0..1) lets it run down, one column sooner than the next. Null for
// one with nothing to see (every pixel of it erased in an editor).
export function likeness(F) {
  const design = designOf(F), look = F.look, now = clockNow();
  const { px } = buildCompanion(design, { ...F.pose, variant: null, swap: null, armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', blink: false, sit: false, nod: 0, breath: false, hold: null, grip: null,
    glasses: false, outfit: { head: 'none', body: 'none' }, eyeColors: look.eyes, extra: null, view: 'front', face: 1, ...F.shapes.normal }, now);
  if (!px.length) return null;
  const b = bounds(px), w = b.c1 - b.c0 + 1, h = b.r1 - b.r0 + 1, scale = Math.max(1, w / WIDE, h / HIGH);
  const W = Math.round(w / scale), H = Math.round(h / scale), light = new Map(), eyes = new Set();
  const eyeDef = design.body.eyes || {}, dark = new Set(['E', look.eyes?.iris, eyeDef.iris, eyeDef.style === 'bead' ? eyeDef.color : null].filter(Boolean));
  for (const [c, r, tag, ink] of px) {
    if (dark.has(tag)) eyes.add(c + ',' + r); else eyes.delete(c + ',' + r);
    const color = tag[0] === '#' ? tag : look.color(tag, c, r, now, ink);
    light.set(c + ',' + r, /^#[0-9a-f]{6}$/i.test(color) ? lightness(color) : 0.5);
  }
  const all = [...light.values()].sort((x, y) => x - y), low = all[Math.floor(all.length * 0.3)], top = all[Math.floor(all.length * 0.75)];
  const tones = Array.from({ length: H }, (_, r) => Array.from({ length: W }, (_, c) => {
    const at = (x, y) => `${b.c0 + Math.min(w - 1, Math.floor((c + x) * scale))},${b.r0 + Math.min(h - 1, Math.floor((r + y) * scale))}`, v = light.get(at(0.5, 0.5));
    if (eyes.has(at(0.3, 0.3)) || eyes.has(at(0.7, 0.7))) return 0;                    // (an eye shows, however small they get)
    if (v === undefined) return 0;
    return v < 0.3 && top > 0.42 ? 0 : v < low - 0.04 ? 1 : v > top + 0.04 ? 3 : 2;
  }));
  const left = Math.round(MID - (W - 1) / 2), up = FLOOR_ROW - H + 1;
  const run = tones[0].map((_, c) => 0.55 + 0.45 * Math.abs(Math.sin(c * 2.4 + 1)));      // how fast each column goes
  const shape = (c, r) => {
    const m = shape.melt, x = c - left, y = r - up;
    if (x < 0 || x >= W || y < 0 || y > H - 1) return m > 0.5 && y > H - 3 - (m - 0.5) * 4 && Math.abs(c - MID) < 2.5 + m * 2 ? 2 : 0;
    // Each column gets shorter from the top, and what was in it slides down.
    const gone = Math.pow(m, 1.5) * H * run[x], from = Math.round(H - 1 - (H - 1 - y) * H / Math.max(1, H - gone));
    return from < 0 ? 0 : tones[from][x] || (m > 0.45 ? 2 : 0);
  };
  return Object.assign(shape, { melt: 0 });
}

// A point of its glass on the screen (as it stands there upright): column and row of its drawing.
export const glassPoint = (me, c, r) => ({ x: me.x + (c - MID) * me.s * (me.view === 'side' ? me.face : 1), y: me.y - me.jump + me.bob - (me.shape.bh + me.shape.leg - r - 0.5) * me.s });
export const waxColor = (me, ch = 'W') => me.look.color('@' + ch, 0, 0, clockNow());
