// Things a player skin wears that are made of pieces: its armor (playerarmor.js) and what it finds in
// the kitchen (playerkitchen.js). A set is data, drawn here on the body the way outfits.js draws
// clothes, so it goes along with everything the body does. A piece can be left out, and drawn on its
// own through the air: that's how a set goes on and comes off (playerdressing.js).
//
//   { id, label, high, hatOn, colors: { letter: color }, pieces: [{ id, way, head, front: [part, ...], side: [part, ...] }] }
//
// high: how many rows it reaches above the head. way: how the piece goes on (playerdressing.js).
// head: true for what goes on the head. A hat it wears takes its place, or sits on it at row hatOn, if
// the set has one. open: true for what others don't sit on when they sit on its head, but in the middle of.
// colors: '#rrggbb', or one of its wearer's own main colors (maincolors.js): 'main', 'second', 'bright',
// '~main' darker, '+main' lighter, so every skin recolors them too; 'vivid' (with ~ or + too) is the
// first of them that isn't close to black or white.
// A part is a drawing: { on, at: [col, row], art: [rows], back, when, hang }. on is where it sits:
//   'body'   at a column and row of the drawing it's worn on (8 wide; head rows 0 to 7, chest 8 to 12),
//            stretched and squashed as that is; it may stick out on every side.
//   'arm'    on each arm, from its upper outer corner, and turns with it ("side": the near one).
//   'leg'    on each leg, the same.
// back: behind the body. when: only drawn while that word is in `show` ('awake', 'asleep', ...). What
// shows just now, and other colors for some letters, come from what the set does (playerarmorlives.js).
// hang: { at: [col, row], ... } makes it a piece of its own that turns round that point (radians):
//   sway    along with how fast it moves     flare   up and out as it falls, and as it lands
//   wind    a little, all the time           with    so much of its arm's turn ("arm": 'L' or 'R')
//   pair    once more on the other side, mirrored
//
// The body has to be the skin import's (the "player" plan, engine/plans.js): 8 wide, a big head on a short body.

import { clockNow } from '../clock.js';
import { env, clamp, rand } from '../core.js';
import { toLab } from '../color.js';
import { mainColors } from '../maincolors.js';
import { evilLook } from '../skins.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { surfaceBelow } from '../world.js';
import * as fx from '../particles.js';

const W = 8, HEAD = 8, CHEST = 5, LEGS = 3, TALL = HEAD + CHEST + LEGS;

// Its wearer's own colors. One it doesn't have (all in one color) is a shade of its main one.
const NONE = { second: '~main', bright: '+main' };
const BLACK = 0.28, WHITE = 0.9, TAWNY = { '~': '#8A4A20', '': '#B96A2C', '+': '#DB934A' };      // (how light: OKLab; and for a skin that's black all over)
export const colorOf = (design, name) => { const k = mainColors(design)[name]; return k ? design.body.palette?.[k] || design.body[k]?.color || null : null; };
function vivid(design) {
  return ['main', 'second', 'bright'].find(name => { const hex = colorOf(design, name); const light = hex && toLab(hex)[0]; return light > BLACK && light < WHITE; });
}
function tagOf(design, color) {
  if (color[0] === '#') return color;
  const role = '~+'.includes(color[0]) ? color[0] : '', asked = color.slice(role.length), name = asked === 'vivid' ? vivid(design) : asked;
  if (!name) return TAWNY[role];
  const k = mainColors(design)[name];
  return k ? '@' + role + k : tagOf(design, NONE[name] || 'main');
}
const lookOf = me => (me.evil ? evilLook(me.design, me.look) : me.look);

// ---------- on the body ----------
// Which row of the drawing shows at each row of the head now (pressed flatter or stretched, as
// rig.js does it: its hair goes first, side-on its chin).
const rowsOf = (n, side) => (n === HEAD ? null : Array.from({ length: n }, (_, r) => (n > HEAD ? Math.min(r, HEAD - 1) : side ? (r < n - 1 ? r : HEAD - 1) : r + HEAD - n)));
const AWAKE = ['awake'], REACH = 14;                // how far a set may stick out (its pixels)

// Draws the pieces that are on. b: what clothes get (outfits.js), with the design, its limbs and the
// time. on(id): whether that piece is on ('L' or 'R': only that one of a pair); hung: how the hanging
// ones swing now (swinging()). Returns the highest row they reach, and says in b.seat where something
// sits in the middle of its head (between the horns of the moon).
export function drawWorn(set, b, { on = () => true, hung = null, show = AWAKE, colors = null } = {}) {
  const { put, putUnder, limbs, L0, R0, top, bottom, ar, side, now, design } = b, bw = R0 - L0 + 1, swing = hung || { sway: 0, flare: 0 };
  const head = rowsOf(ar - top, side), chest = bottom - ar + 1, tags = {};
  let high = top, half = true, open = false;                        // (half: which of a pair; open: see above)
  const reaches = (r, c0, w) => { high = Math.min(high, r); if (!open && c0 < 1 && c0 + w > -1) b.seat = Math.min(b.seat ?? top, r); };
  const tag = ch => (tags[ch] ||= tagOf(design, colors?.[ch] || set.colors[ch]));
  const colAt = c => (c < L0 ? c - L0 : c > R0 ? c - R0 - 1 + W : Math.floor((c - L0 + 0.5) * W / bw));
  const rowAt = r => (r < top ? r - top : r < ar ? (head ? head[r - top] : r - top) : r <= bottom ? HEAD + Math.floor((r - ar + 0.5) * CHEST / chest) : HEAD + CHEST + r - bottom - 1);
  const xOf = c => (c <= 0 ? L0 + c : c >= W ? R0 + 1 + c - W : L0 + c * bw / W);
  const yOf = r => (r <= 0 ? top + r : r < HEAD ? top + r * (ar - top) / HEAD : r <= HEAD + CHEST ? ar + (r - HEAD) * chest / CHEST : bottom + 1 + r - HEAD - CHEST);
  const onBody = ({ at: [c0, r0], art, back }) => {
    for (let r = top - REACH; r <= bottom + REACH; r++) {
      const row = art[rowAt(r) - r0];
      if (row) for (let c = L0 - REACH; c <= R0 + REACH; c++) { const ch = row[colAt(c) - c0]; if (ch && ch !== '.') { (back ? putUnder : put)(c, r, tag(ch)); if (r < top && !back) reaches(r, c, 1); } }
    }
  };
  // A rigid piece turning round its joint: its upper left corner is (ox, oy) from there.
  const rigid = (art, pivot, ox, oy, angle, layer, flip = false) => {
    const w = art[0].length, px = [];
    art.forEach((row, k) => [...row].forEach((ch, j) => { if (ch !== '.') px.push([flip ? w - 1 - j : j, k, tag(ch)]); }));
    return { kind: 'worn', w, n: art.length, px, pivot, ox: flip ? -ox - w : ox, oy, angle, layer };
  };
  const onLimb = ({ at: [c0, r0], art, on: which }) => {
    const mine = limbs.filter(l => l.kind === which);
    mine.forEach((l, i) => {
      if (half !== true && !side && (l.which || (i >= mine.length / 2 ? 'R' : 'L')) !== half) return;
      const flip = !side && (which === 'arm' ? l.which === 'R' : i >= mine.length / 2);
      limbs.splice(limbs.indexOf(l) + 1, 0, flip ? rigid(art, l.pivot, -(l.ox + l.w) + c0, l.oy + r0, l.angle, l.layer, true) : rigid(art, l.pivot, l.ox + c0, l.oy + r0, l.angle, l.layer));
    });
  };
  const hanging = ({ hang, at: [c0, r0], art, back }) => {
    const add = flip => {
      const f = flip ? -1 : 1, which = flip ? { L: 'R', R: 'L' }[hang.arm] : hang.arm, arm = which && limbs.find(l => l.kind === 'arm' && (side || l.which === which));
      const angle = f * (hang.flare || 0) * swing.flare + (hang.sway || 0) * swing.sway + (hang.wind || 0) * Math.sin(now / 700 + c0 + f)
        + (arm ? (hang.with || 0) * Math.atan2(Math.sin(arm.angle), Math.cos(arm.angle)) : 0);
      const piece = rigid(art, [xOf(flip ? W - hang.at[0] : hang.at[0]), yOf(hang.at[1])], c0 - hang.at[0], r0 - hang.at[1], angle, back ? 'back' : 'front', flip);
      if (back) limbs.unshift(piece); else limbs.push(piece);
      if (!back) art.forEach((row, k) => { const first = row.search(/[^.]/), r = Math.round(piece.pivot[1]) + piece.oy + k; if (first >= 0 && r < top) for (let j = first; j < row.length; j++) if (row[j] !== '.') reaches(r, Math.round(piece.pivot[0] + piece.ox) + (flip ? row.length - 1 - j : j), 1); });
    };
    if (half !== 'R' || !hang.pair || side) add(false);
    if (hang.pair && !side && half !== 'L') add(true);
  };
  for (const piece of set.pieces) {
    if (!(half = on(piece.id))) continue;
    open = !!piece.open;
    for (const part of (side ? piece.side : piece.front) || []) if (!part.when || show.includes(part.when)) (part.hang ? hanging : part.on === 'body' ? onBody : onLimb)(part);
  }
  return high;
}

// How what hangs on it swings now, from how it has moved since it was last drawn: sway (-1 to 1, along
// with its speed, seen the way it faces) and flare (up to 1 as it falls), each on a soft spring.
const SPRING = 190, DAMP = 9;
const swings = new WeakMap();
export function swinging(me, now) {
  const x = me.x / me.s, y = (me.y - me.jump + me.bob) / me.s;
  let q = swings.get(me);
  if (!q || now < q.t || now - q.t > 250) { q = { t: now, x, y, sway: 0, flare: 0, vs: 0, vf: 0, fell: 0, landed: 0 }; swings.set(me, q); return q; }
  const dt = (now - q.t) / 1000;
  if (dt < 0.004) return q;
  const vx = clamp((x - q.x) / dt, -200, 200) * (me.view === 'side' ? me.face : 1), vy = clamp((y - q.y) / dt, -200, 200);
  q.landed = q.fell > 30 && vy < 4 ? q.fell : 0;                      // (how fast it was as it came down just now)
  q.fell = Math.max(0, vy);
  const step = Math.min(dt, 0.034), to = { sway: clamp(vx / 60, -1, 1), flare: clamp(vy / 60, -0.25, 1) };
  for (const [k, v] of [['sway', 'vs'], ['flare', 'vf']]) { q[v] += ((to[k] - q[k]) * SPRING - q[v] * DAMP) * step; q[k] = clamp(q[k] + q[v] * step, -1.2, 1.2); }
  Object.assign(q, { t: now, x, y });
  return q;
}
// A push for what hangs on it, as when it throws up its shoulders.
export function shaken(me, { flare = 0, sway = 0 }) { const q = swings.get(me); if (q) { q.vf += flare; q.vs += sway; } }

// ---------- a piece on its own ----------
// Its cells as it's worn, seen from the front: [col, row, color] in the drawing's columns and rows.
const flat = new WeakMap();
function cellsOf(piece, show = AWAKE) {
  if (!flat.has(piece)) flat.set(piece, new Map());
  const made = flat.get(piece), key = show.join();
  if (!made.has(key)) {
    const cells = [], add = (art, c0, r0, flip = false) => art.forEach((row, k) => [...row].forEach((ch, j) => { if (ch !== '.') cells.push([flip ? W - 1 - (c0 + j) : c0 + j, r0 + k, ch]); }));
    for (const { on, at: [c, r], art, hang, when } of piece.front) {
      if (when && !show.includes(when)) continue;
      const [c0, r0] = on === 'arm' ? [c - 2, r + HEAD] : on === 'leg' ? [c, r + HEAD + CHEST] : [c, r];
      add(art, c0, r0);
      if (on !== 'body' || hang?.pair) add(art, c0, r0, true);
    }
    const cs = cells.map(q => q[0]), rs = cells.map(q => q[1]);
    made.set(key, { cells, c0: Math.min(...cs), c1: Math.max(...cs) + 1, r0: Math.min(...rs), r1: Math.max(...rs) + 1 });
  }
  return made.get(key);
}
export const pieceOf = (set, id) => set.pieces.find(p => p.id === id);
// The middle of a piece as it's worn, from its wearer's feet (its pixels, up is negative), and its size;
// side: of its left (-1) or right (1) half only.
const halfOf = (cells, side) => (side ? cells.filter(([c]) => (c < W / 2) === (side < 0)) : cells);
export function placeOf(piece, side = 0, show = AWAKE) {
  const { cells, r0, r1 } = cellsOf(piece, show), cs = halfOf(cells, side).map(q => q[0]), c0 = Math.min(...cs), c1 = Math.max(...cs) + 1;
  return { x: (c0 + c1) / 2 - W / 2, y: (r0 + r1) / 2 - TALL, w: c1 - c0, h: r1 - r0 };
}
// Draws it with its middle at (x, y) on screen, turned by rot, size times as big. side: only its left
// (-1) or right (1) half. show: the words for the parts drawn, as for drawWorn.
const spare = document.createElement('canvas'), pen = spare.getContext('2d');
export function drawPiece(me, set, piece, x, y, { rot = 0, size = 1, alpha = 1, side = 0, show = AWAKE, colors = null } = {}) {
  const ctx = env.ctx, s = me.s, { cells, c0, c1, r0, r1 } = cellsOf(piece, show), look = lookOf(me), design = look.design || me.design;
  const px = halfOf(cells, side).map(([c, r, ch]) => [c, r, tagOf(design, colors?.[ch] || set.colors[ch])]);
  const mx = placeOf(piece, side, show).x + W / 2, my = (r0 + r1) / 2;
  const a = ctx.globalAlpha;
  ctx.globalAlpha = a * alpha;
  if (!rot && size === 1) blit(px, Math.round(x - mx * s), Math.round(y - my * s), s, clockNow(), look);
  else {
    const dpr = window.devicePixelRatio || 1, w = c1 - c0, h = r1 - r0;
    spare.width = Math.ceil(w * s * dpr); spare.height = Math.ceil(h * s * dpr);
    pen.setTransform(dpr, 0, 0, dpr, 0, 0);
    pen.clearRect(0, 0, w * s, h * s);
    blit(px, -c0 * s, -r0 * s, s, clockNow(), look, null, pen);
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(rot); ctx.scale(size, size);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(spare, (c0 - mx) * s, (r0 - my) * s, w * s, h * s);
    ctx.restore();
  }
  ctx.globalAlpha = a;
}

// A piece that has come off: it flies away from where it was worn (its pixels per second), falls,
// clatters on what's below, lies there a moment and is gone. It belongs to nobody, so it also ends well
// when its wearer is picked up in the middle.
const G = 230, LIES = 650, FADES = 260;
const GREY = ['#FFFFFF', '#E9E2D8', '#D8CFC2'];
export function comesOff(me, set, id, { vx = rand(-26, 26), vy = -rand(30, 58), spin = rand(-7, 7), lies = LIES, side = 0, show = AWAKE, colors = null } = {}) {
  const piece = pieceOf(set, id), s = me.s, at = placeOf(piece, side, show), hold = { ...me, x: 0, y: 0 };
  const q = { kind: 'loosepiece', owner: null, x: me.x + at.x * s, y: me.y - me.jump + me.bob + at.y * s, vx: vx * s, vy: vy * s, rot: 0, still: 0, born: clockNow() };
  const ground = surfaceBelow(q.x, Math.min(q.y, me.y - 3 * s))?.g.y ?? me.y, low = Math.min(at.h, at.w) / 2;
  let last = clockNow(), hits = 0;
  q.drawFront = now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!q.still) {
      q.vy += G * s * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.rot += spin * dt;
      if (q.y >= ground - low * s && q.vy > 0) {
        q.y = ground - low * s; q.vy *= -0.38; q.vx *= 0.55; spin *= -0.5;
        fx.burst(q.x, ground, s, GREY, 3, 5, 0, 220);
        if (++hits > 2 || Math.abs(q.vy) < 14 * s) { q.still = now; q.rot = Math.round(q.rot / Math.PI) * Math.PI; q.y = ground - at.h / 2 * s; }
      }
    }
    const gone = q.still ? (now - q.still - lies) / FADES : now - q.born > 6000 ? 1 : 0;
    if (gone >= 1) { fx.puff(q.x, q.y, s); props.delete(q); return; }
    drawPiece(hold, set, piece, q.x, q.y, { rot: q.rot, alpha: gone > 0 ? 1 - gone : 1, side, show, colors });
  };
  props.add(q);
  return q;
}
