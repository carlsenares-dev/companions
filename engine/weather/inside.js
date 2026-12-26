// How somebody sits in a snowball (ride.js, stuck.js): the middle of their body about in the middle of the ball, all of them under the snow but an opening round their face, and out of it whatever is longer than the ball is: hands,
// feet, a hat, ears, a tail. Where the face is their design tells: its eyes, and its mouth where it names one ("mouths"). A snail's eyes are too far from its mouth for one opening: they look out over the ball, on their stalks.
//
// The ball is drawn in front of everybody (balllook.js), with its light where that is, however far it has rolled. Then, for each one in it, what shows in the opening: a little of the snow behind them, and they themselves once more, cut out to it.
// So nothing of a face is ever covered, and the opening turns with whom it belongs to. Where it is and what it looks like is found once for each look somebody has, nothing of that in a frame. The numbers are `inside` in snow.js.
//
// All places here are in their own pixels from the place of their feet, as they stand; R is the ball's radius in those.
import { env, clamp, hash, lerp } from '../core.js';
import { armsKind } from '../arms.js';
import { placesOn } from '../block-shape.js';
import { canSee } from '../clickable.js';
import { drawCompanion, resetPose, rigOf } from '../companion.js';
import { acrossOf, discsFor, drawnRadius, onPixels, roundOf } from './balllook.js';

const TURN = 2 * Math.PI, QUARTER = Math.PI / 2;
const FAR = 6;                                             // a mouth so far under the eyes has no room in one opening with them
const BESIDE = 0.9;                                        // eyes on stalks stay so far away from the ball
const EYES = { pupil: [2, 2], notch: [1, 1], none: [2, 3] };             // how large an eye of each style is (rig.js); the others say so themselves

// It as it stands there, in that pose, from the front. (Not itself: nobody sees this.)
function standing(me, pose = {}, more = {}, now = 0) {
  const one = { ...me, pose: { ...me.pose }, shape: { ...me.shapes.normal }, view: 'front', gaze: null, jump: 0, bob: 0, sink: 0, moving: true, ...more };
  resetPose(one);
  Object.assign(one.pose, pose);
  return rigOf(one, now);
}
const NOTHING_ON = { outfit: { body: 'none', head: 'none' } }, NO_LIMBS = { legs: 'none', armL: 'none', armR: 'none' };

const isTurned = me => (me.look.design || me.design).body.faces === 'right' && me.face < 0;

// ---------- where its face is ----------
// Eyes that are part of the drawing are as large as they are drawn there: the letters that are others while they are shut. Where a design says they are (`places`) is only somewhere in each.
// (Of those of many heads these are the ones nearest to the two in `at`.)
function drawnEyes(art, shuts, places, at) {
  const far = ([c, r], some) => Math.min(...some.map(([x, y]) => Math.hypot(c - x, r - y))), squares = art.flatMap((row, r) => [...row].flatMap((ch, c) => (Object.hasOwn(shuts, ch) ? [[c, r]] : [])));
  return squares.filter(q => far(q, at) === far(q, places));
}
// Its eyes and its mouth: { l, r, t, b, mouth: { x, y } or null }. Of many heads it's the one in the middle.
function faceOf(me, rig) {
  const { body } = me.look.design || me.design, { bw, bh } = me.shapes.normal, block = body.kind !== 'art', other = body.variants?.[me.pose.form], { style = 'pupil', w = 2, h = 3, closed = {} } = body.eyes ?? {};
  let places = block ? placesOn(bw, bh, false).eyes : other?.eyes ?? body.eyes?.at ?? [];
  if (!places.length) places = [[Math.floor(bw / 2) - 3, Math.floor(bh / 3)], [Math.floor(bw / 2) + 1, Math.floor(bh / 3)]];
  const at = places.length >= 6 ? places.slice(places.length / 2 - 1, places.length / 2 + 1) : places, [wide, high] = block ? EYES.notch : EYES[style] ?? [w, style === 'block' ? 1 : h];
  const parts = [...at.map(([c, r]) => [c, r, wide, high]), ...(!block && style === 'none' ? drawnEyes(other?.art ?? body.art, closed, places, at).map(([c, r]) => [c, r, 1, 1]) : [])];
  const l = rig.L0 + Math.min(...parts.map(q => q[0])), r = rig.L0 + Math.max(...parts.map(q => q[0] + q[2])), t = rig.top + Math.min(...parts.map(q => q[1])), b = rig.top + Math.max(...parts.map(q => q[1] + q[3])), mid = (l + r) / 2, faces = body.faces === 'right';
  const far = ([c]) => Math.abs(rig.L0 + c + 0.5 - mid), own = other?.eyes ? null : (body.mouths ?? []).toSorted((p, q) => far(p) - far(q))[0];
  // (Seen from the side, with one eye, its mouth is in front of that and a little lower.)
  const cell = own ?? (faces && at.length === 1 ? [at[0][0] + 4, at[0][1] + 4] : null), mouth = cell && { x: rig.L0 + cell[0] + 0.5, y: rig.top + cell[1] + 0.5 };
  return isTurned(me) ? { l: -r, r: -l, t, b, mouth: mouth && { x: -mouth.x, y: mouth.y } } : { l, r, t, b, mouth };
}

// ---------- where its body is ----------
// Of these squares those that are in a piece `n` across: no ears, no horns, no thin tail.
function thick(cells, n) {
  const has = new Set(cells.map(([c, r]) => `${c},${r}`)), all = Array.from({ length: n * n }, (_, i) => [i % n, Math.floor(i / n)]), out = new Set();
  for (const [c, r] of cells) if (all.every(([x, y]) => has.has(`${c + x},${r + y}`))) for (const [x, y] of all) out.add(`${c + x},${r + y}`);
  return cells.filter(([c, r]) => out.has(`${c},${r}`));
}
// The smallest circle round them, all but a share of `spare`: { x, y, r }. Found roughly first, then to half a square.
function around(cells, spare) {
  const pts = cells.map(([c, r]) => [c + 0.5, r + 0.5]), leave = Math.floor(spare * pts.length), xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  let best = { x: 0, y: 0, r: Infinity };
  const tries = (x0, x1, y0, y1, step) => {
    for (let x = x0; x <= x1; x += step) for (let y = y0; y <= y1; y += step) {
      const r = pts.map(([a, b]) => (a - x) ** 2 + (b - y) ** 2).sort((a, b) => b - a)[leave];
      if (r < best.r) best = { x, y, r };
    }
  };
  tries(Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), 2);
  const { x, y } = best;
  tries(x - 2, x + 2, y - 2, y + 2, 0.5);
  return { x: best.x, y: best.y, r: Math.sqrt(best.r) + 0.6 };
}

// How it sits in there: r, how large the ball round it alone is; x, y, what of it is in the middle of that; face: { x, y, wide, high }, the opening's middle and how far that reaches; size: how far it does all in all; stalks: eyes that stay out of any ball, or null; over: how far the top of it is over the middle; legs: what they do as it struggles.
const kept = new WeakMap();
export function insideOf(me, { inside: own }) {
  const { look, face, pose: { form }, shapes: { normal: { bw, bh } }, outfit } = me, was = kept.get(me), key = [face, form, bw, bh, outfit?.head, outfit?.body].join();
  if (was?.look === look && was.key === key) return was.it;
  const rig = standing(me, NO_LIMBS, NOTHING_ON), cells = rig.layers.filter(l => l.px && !l.of).slice(1).flatMap(l => l.px).filter(canSee(look, 0));
  const it = sitsIn(cells.length ? cells : rig.px, faceOf(me, rig), rig.bottom + 1, own);
  it.over = it.y - Math.min(...standing(me).px.map(([, r]) => r));
  // (Legs as a spider's kick far down: the ball would jump with every kick. Those stay as they are.)
  const low = (legs, now) => Math.max(...standing(me, { legs, armL: 'none', armR: 'none' }, NOTHING_ON, now).px.map(([, r]) => r)), stands = low('stand', 0);
  it.legs = Array.from({ length: 12 }, (_, i) => low('kick', 50 * i)).every(r => r <= stands + 1) ? 'kick' : 'stand';
  it.seed = me.design.id.length + me.design.id.charCodeAt(0);
  it.last = null;
  kept.set(me, { look, key, it });
  return it;
}
function sitsIn(cells, { mouth, ...eyes }, hips, { most, room, least, edge, shows }) {
  const solid = [[4, 0.72], [3, 0.6]].map(([n, share]) => [thick(cells, n), share]).find(([some, share]) => some.length >= share * cells.length)?.[0], core = solid ?? cells;
  // (What is only a wire, as a paper clip is, sticks out of it more.)
  const body = around(core, solid ? 0.03 : 0.3), low = Math.max(...core.map(([, r]) => r)) + 1, w = eyes.r - eyes.l;
  const toEyes = Math.hypot(Math.max(eyes.l - body.x, 0, body.x - eyes.r), Math.max(eyes.t - body.y, 0, body.y - eyes.b)), stalks = mouth && mouth.y - eyes.b > FAR && toEyes > 0.6 * body.r;
  if (mouth && !stalks && mouth.y - eyes.b > FAR) mouth = null;
  const box = stalks ? { l: mouth.x - 2, r: mouth.x + 2, t: mouth.y - 2, b: mouth.y + 1.3 }
    : mouth ? { l: Math.min(eyes.l, mouth.x - 1), r: Math.max(eyes.r, mouth.x + 1), t: eyes.t, b: Math.max(eyes.b + 0.5, mouth.y + 1.2) }
    : { ...eyes, b: Math.max(eyes.b + 0.5, Math.min(low - 1, eyes.t + Math.max(eyes.b - eyes.t + 3, 0.8 * w))) };
  const wide = Math.max((box.r - box.l) / 2, least) + edge, high = Math.max((box.b - box.t) / 2, least) + edge, face = { x: (box.l + box.r) / 2, y: (box.t + box.b) / 2, wide, high }, size = 0.35 * Math.min(wide, high) + 0.65 * Math.max(wide, high);
  let r = Math.min(most, body.r + room), { x, y } = body;
  // (One that is thin below, a skeleton: it goes in there down to where its legs begin, not only with its head.)
  const down = Math.min(most - r, Math.max(0, hips - shows - y - r) / 2);
  r += down; y += down;
  // The opening is in the ball, too: that is a little larger for it, and further over there.
  const dx = face.x - x, dy = face.y - y, off = Math.hypot(dx, dy), lacks = off + size + 0.4 - r;
  if (lacks > 0 && off > 0) { const more = Math.min(lacks / 2, most - r); r += more; x += dx / off * (lacks - more); y += dy / off * (lacks - more); }
  // (The nearest of its eyes, and which way the ball is from there: they stay out of one of any size.)
  let over = null;
  if (stalks) {
    const near = { x: clamp(x, eyes.l, eyes.r), y: clamp(y, eyes.t, eyes.b) }, far = Math.hypot(x - near.x, y - near.y);
    r = Math.min(r, far - 0.4);
    over = { ...near, across: (x - near.x) / far, down: (y - near.y) / far };
  }
  return { r, x, y, face, size, eyes, mouth, stalks: over };
}
// What of it is in the middle of a ball of R: its own middle, or with its face at the rim, its head outwards (`out`: 0 to 1), as with others in there. (`gives`: pressed down by so much, it is as much wider.)
export function middleOf({ x, y, face, size, eyes, stalks }, R, out, gives = 0) {
  if (!stalks) {
    // (In one smaller than it needs, its face is in there all the same, and more of the rest of it sticks out.)
    const dx = face.x - x, dy = face.y - y, off = Math.hypot(dx, dy), over = clamp((off + size + 0.4 - R) / (off || 1), 0, 1);
    return { x: lerp(x + over * dx, face.x, out), y: lerp(y + over * dy, face.y + Math.max(0, R - size - 0.6), out) };
  }
  const far = R + BESIDE + gives / 2;
  return { x: lerp(stalks.x + stalks.across * far, (eyes.l + eyes.r) / 2, out), y: lerp(stalks.y + stalks.down * far, eyes.b + far, out) };
}

// ---------- what comes out of it ----------
// Its hands and feet are held so far away from it that they come out: apart (companion.js), for a middle of the ball and its R as above; and what its arms do for that (`arms`: null has none, 'names' the ones that are only up or to the side, or angles).
// lumps: where something comes out, [angle, radius], and a little snow lies up against it. `gives`: so far the ball is pressed down, and its feet go back into it.
export function limbsOf(me, it, { x, y }, R, { out, gives = 0, legs: withLegs = true }) {
  const key = [x, y, R, gives, withLegs].map(n => Math.round(4 * n)).join();
  if (it.last?.key === key) return it.last;
  const rimAt = far => Math.sqrt(Math.max(0, R * R - far * far)), kind = armsKind((me.look.design || me.design).body), apart = { L: 0, R: 0, legs: 0 }, arms = { L: null, R: null };
  if (kind !== 'none') {
    const rig = standing(me, { legs: 'none', armL: 'hold', armR: 'hold' }, NOTHING_ON), thin = kind === 'stick';
    // (One drawn facing right that looks the other way has its left arm on the right.)
    const turned = isTurned(me) ? -1 : 1;
    for (const [k, side] of [['L', -turned], ['R', turned]]) {
      const px = thin ? [[rig.hand[k][0] + (side < 0 ? 1 : -1), rig.hand[k][1]]] : rig.layers.filter(l => (l.of ?? l.limb)?.kind === 'arm' && (l.of ?? l.limb).which === k).flatMap(l => l.px ?? []);
      if (!px.length) continue;
      const row = (Math.min(...px.map(q => q[1])) + Math.max(...px.map(q => q[1])) + 1) / 2, end = side < 0 ? Math.min(...px.map(q => q[0])) : Math.max(...px.map(q => q[0])) + 1;
      apart[k] = Math.max(0, Math.round(side * x + rimAt(row - y) + out - side * end));
      arms[k] = thin ? 'names' : QUARTER - clamp(Math.atan2(row - y, R), -0.5, 0.5);
    }
  }
  if (withLegs) {
    const has = new Set(standing(me, NO_LIMBS, NOTHING_ON).px.map(([c, r]) => `${c},${r}`)), legs = standing(me, { armL: 'none', armR: 'none' }, NOTHING_ON).px.filter(([c, r]) => !has.has(`${c},${r}`));
    if (legs.length) {
      const top = Math.min(...legs.map(q => q[1])), end = Math.max(...legs.map(q => q[1])) + 1, soles = legs.filter(q => q[1] === end - 1).map(q => Math.abs(q[0] + 0.5 - x));
      const rim = y + rimAt(Math.min(soles.reduce((a, b) => a + b) / soles.length, 0.8 * R));
      apart.legs = Math.max(0, Math.min(Math.round(rim + out - end), Math.round(rim + 0.4 - top)) - Math.round(gives));       // (never so far that they are away from the ball)
    }
  }
  const seen = new Set(standing(me, { apart, ...names(arms) }).px.filter(canSee(me.look, 0)).map(([c, r]) => `${c},${r}`));
  return (it.last = { key, apart, arms, lumps: lumpsOf(seen, x, y, R) });
}
const names = arms => ({ armL: arms.L === 'names' ? 'side' : arms.L ?? 'side', armR: arms.R === 'names' ? 'side' : arms.R ?? 'side' });
function lumpsOf(has, x, y, R) {
  const n = 96, lumps = [], at = k => (k + n) % n, comes = Array.from({ length: n }, (_, k) => [0.5, 1.2].some(d => has.has(`${Math.floor(x + (R + d) * Math.cos(k / n * TURN))},${Math.floor(y + (R + d) * Math.sin(k / n * TURN))}`)));
  for (let k = 0; k < n; k++) {
    if (!comes[k] || comes[at(k - 1)]) continue;
    let m = 1;
    while (m < n && comes[at(k + m)]) m++;
    const parts = Math.max(1, Math.round(m / n * TURN * R / 3.2));
    for (let i = 0; i <= parts; i++) lumps.push([(k + i / parts * (m - 1)) / n * TURN, hash(k, i, 3) < 0.5 ? 0.9 : 1.3]);
  }
  return lumps;
}
// Its arms as they are held in there, each raised by so much of the way (0 to 1), as far as it has got `there`.
export function armsOut(pose, { arms }, up, there) {
  for (const k of ['L', 'R']) if (arms[k] !== null) pose[`arm${k}`] = arms[k] === 'names' ? (up[k] > 0.5 ? 'up' : 'side') : there * (arms[k] + 0.7 * up[k]);
}

// ---------- how that is drawn ----------
// Which rows of fine pixels (f of its own large) are open, and from where to where in each: softly round, a little uneven.
const rowsKept = new WeakMap();
function rowsOf(it, f) {
  const was = rowsKept.get(it);
  if (was?.f === f) return was.rows;
  const { face: { x, y, wide, high }, seed } = it, rows = [];
  const open = (dx, dy) => { const a = Math.atan2(dy, dx), more = 0.22 * Math.sin(3 * a + seed) + 0.2 * Math.sin(5 * a + 2 * seed); return Math.abs(dx / (wide + more)) ** 2.6 + Math.abs(dy / (high + more)) ** 2.6 <= 1; };
  for (let r = Math.floor((y - high - 1) / f); r <= (y + high + 1) / f; r++) {
    let from = null, to = null;
    for (let c = Math.floor((x - wide - 1) / f); c <= (x + wide + 1) / f; c++) if (open((c + 0.5) * f - x, (r + 0.5) * f - y)) { from ??= c; to = c + 1; }
    if (from !== null) rows.push([r, from, to]);
  }
  rowsKept.set(it, { f, rows });
  return rows;
}
// Goes along the outline of such rows, each `u` high, from (dx, dy).
function outline(ctx, rows, u, dx = 0, dy = 0) {
  rows.forEach(([r, , to], i) => { ctx[i ? 'lineTo' : 'moveTo'](to * u + dx, r * u + dy); ctx.lineTo(to * u + dx, (r + 1) * u + dy); });
  for (let i = rows.length - 1; i >= 0; i--) { const [r, from] = rows[i]; ctx.lineTo(from * u + dx, (r + 1) * u + dy); ctx.lineTo(from * u + dx, r * u + dy); }
  ctx.closePath();
}
// The same for a whole ball, `across` fine pixels wide. (Kept: there are as many as a ball has sizes.)
const discs = new Map();
function discRows(across) {
  if (!discs.has(across)) {
    const inside = roundOf(across), rows = [];
    for (let r = 0; r < across; r++) { let c = 0; while (!inside(c, r)) c++; rows.push([r, c, across - c]); }
    discs.set(across, rows);
  }
  return discs.get(across);
}

// The opening of one of them in a ball of `r` units with its middle at (x, y), as far `open` as that is by now (0 to 1), in front of the ball.
export function drawOpening(me, it, now, { x, y, r }, open, { colors: { top, shade, ball: { inside: { snow, shades } } }, mounds: { fine } }) {
  if (open <= 0) return;
  const { ctx, S } = env, { s, rot } = me, u = S / fine, X = Math.round(me.x), Y = Math.round(me.y - me.jump), { face } = it, cos = Math.cos(rot), sin = Math.sin(rot), rows = rowsOf(it, u / s), { hit, bbox } = me;
  ctx.save();
  // (One that reaches over the rim ends there: whoever is in it goes on behind the ball.)
  const off = Math.hypot(X + (face.x * cos - face.y * sin) * s - x, Y + (face.x * sin + face.y * cos) * s - y);
  if (off + it.size * s > drawnRadius(r)) { const R = drawnRadius(r); ctx.beginPath(); outline(ctx, discRows(acrossOf(r) * fine), u, x - R, y - R); ctx.clip(); }
  ctx.translate(X, Y); ctx.rotate(rot);
  if (open < 1) { ctx.translate(face.x * s, face.y * s); ctx.scale(open, open); ctx.translate(-face.x * s, -face.y * s); }
  ctx.beginPath(); outline(ctx, rows, u); ctx.clip();
  ctx.fillStyle = snow; ctx.fill();
  if (open < 1) { ctx.translate(face.x * s, face.y * s); ctx.scale(1 / open, 1 / open); ctx.translate(-face.x * s, -face.y * s); }
  ctx.rotate(-rot); ctx.translate(-X, -Y);
  drawCompanion(me, now);
  Object.assign(me, { hit, bbox });                      // (what takes a press is how it was drawn before)
  ctx.translate(X, Y); ctx.rotate(rot);
  // The snow round it is thick: its edge throws a shade, from where the light is.
  const far = 1e4;
  for (const [across, down, color] of shades) {
    ctx.beginPath(); ctx.rect(-far, -far, 2 * far, 2 * far);
    outline(ctx, rows, u, (across * cos + down * sin) * S, (down * cos - across * sin) * S);
    ctx.fillStyle = color; ctx.fill('evenodd');
  }
  // Two crumbs of it are on them, beside their eyes and mouth.
  const side = it.seed % 2 ? 1 : -1;
  for (const [across, down, w, h] of [[0.72 * side, 0.6, 3, 2], [-0.3 * side, -0.88, 2, 1]]) {
    const c = Math.round((face.x + across * face.wide) * s / u) * u, q = Math.round((face.y + down * face.high) * s / u) * u;
    ctx.fillStyle = shade; ctx.fillRect(c - u, q, w * u, h * u);
    ctx.fillStyle = top; ctx.fillRect(c - u, q - u, w * u, h * u);
  }
  ctx.restore();
}
// The snow up against what comes out of a ball there: behind the ball, in front of them. `angle`: how far the ball has rolled.
export function drawLumps(me, lumps, { x, y, r, angle }, kind) {
  const { S } = env, { mounds: { fine }, inside: { lumps: own } } = kind, disc = discsFor(kind), R = drawnRadius(r);
  for (const [at, size] of lumps) {
    const n = Math.max(2, Math.round(2 * own * size * me.s / S)), half = n * S / 2, far = R - 0.35 * half;
    disc(n, n * fine, onPixels(x + far * Math.cos(at + me.rot), half) - half, onPixels(y + far * Math.sin(at + me.rot), half) - half, angle);
  }
}
