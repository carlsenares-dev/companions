// Voxel's cube (Voxel): a front face, with its top and its side going back at 45 degrees, up and to
// the right (its drawing). Its moves share what's here. Not an ability itself.
//
// Rolling over an edge: the front face turns about the edge it rolls over, as a smooth rotation of
// the whole drawing (its "flat" look: the front face alone), and its top and side are drawn behind
// it as they'd show on a cube turned that far, seen from the same place (depthProp): whichever of
// the turned face's edges face up and to the right show the cube's depth there, lit like its top
// where they face up and shaded like its side where they face right. At a quarter turn it's a
// cube standing the right way up again, one width further on.
//
// Little voxels (littleCube): small cubes of its own kind, in its colors, for stairs and things it
// builds.

import { clockNow } from '../clock.js';
import { env, tick, clamp } from '../core.js';
import { hoverBob } from '../companion.js';
import { blendHex, mixHex } from '../color.js';
import { props } from '../stage.js';
import { evilLook } from '../skins.js';
import { inkAt } from '../ink.js';

export const lookOf = me => (me.evil ? evilLook(me.design, me.look) : me.look);

// Its cube in its drawing: the front face's size (F) and how far back it goes (D), its pixels.
export function cubeOf(me) {
  const art = (me.look.design || me.design).body.art, W = art[0].length, last = art[art.length - 1];
  const F = last.replace(/\.+$/, '').length;
  return { F, D: W - F, W };
}

// The color of a whole face of it (the top, the side), in its look now: that of the letter its drawing has at (c, r), or
// the paint that most of the squares with that letter have. A single painted square doesn't color the face.
function colorAt(me, look, c, r, now) {
  const { body } = me.look.design || me.design, ch = body.art[r]?.[c], ink = inkAt(body, 'front', c, r);
  if (!ch || ch === '.') return look.color('@' + me.design.body.main, c, r, now);
  if (ink === undefined) return look.color('@' + ch, c, r, now);
  const inks = body.art.flatMap((row, y) => [...row].flatMap((letter, x) => (letter === ch ? [inkAt(body, 'front', x, y)] : []))), count = new Map();
  for (const one of inks) count.set(one, (count.get(one) || 0) + 1);
  return look.color('@' + ch, c, r, now, [...count.keys()].find(one => count.get(one) > inks.length / 2) ?? '.');
}

// Where its front face's corners are on screen as it's drawn now (turned by me.rot about its feet,
// the way companion.js turns it): top left, top right, bottom right, bottom left.
export function frontCorners(me) {
  const { F } = cubeOf(me), s = me.s, L0 = -Math.floor(me.shape.bw / 2);
  const ox = Math.round(me.x), oy = Math.round(me.y - me.jump + me.bob + hoverBob(me, clockNow()));
  const cos = Math.cos(me.rot), sin = Math.sin(me.rot);
  return [[L0, -F], [L0 + F, -F], [L0 + F, 0], [L0, 0]].map(([c, r]) => {
    const x = c * s, y = r * s;
    return { x: ox + x * cos - y * sin, y: oy + x * sin + y * cos };
  });
}

// The depth of a box seen the way Voxel's cube is: behind the four corners `q` (going round
// clockwise on screen), `k` screen pixels back, up and to the right; lit like `top` where it faces
// up and shaded like `side` where it faces right.
export function extrude(ctx, q, k, top, side) {
  if (k <= 0) return;
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], ex = b.x - a.x, ey = b.y - a.y, len = Math.hypot(ex, ey) || 1;
    const nx = ey / len, ny = -ex / len;                     // the edge's outward normal
    if (nx - ny <= 0.001) continue;                          // it faces away from where the depth shows
    const up = Math.max(0, -ny), right = Math.max(0, nx);
    ctx.fillStyle = blendHex(side, top, (up * up) / (up * up + right * right || 1));
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(b.x + k, b.y - k); ctx.lineTo(a.x + k, a.y - k);
    ctx.closePath(); ctx.fill();
  }
}

// Its top and side drawn behind its (turned) front face, as on a cube turned that far; `depth`
// (0..1) of the way back (it can go flat).
export function drawDepth(me, now, depth = 1, ctx = env.ctx) {
  const { F, D, W } = cubeOf(me), look = lookOf(me), tint = c => (me.tint ? me.tint(c) : c);
  const top = colorAt(me, look, Math.round(W / 2), 1, now), side = colorAt(me, look, W - 2, D + Math.round(F / 2), now);
  const base = ctx.globalAlpha;
  ctx.globalAlpha = base * me.alpha;
  extrude(ctx, frontCorners(me), depth * D * me.s, tint(top), tint(side));
  ctx.globalAlpha = base;
}

// While it's on stage, its depth is drawn behind it each frame (and its front face alone in front).
// (`depth`: how far back it goes, 0..1, can change meanwhile.)
export function depthProp(me) {
  const prop = { kind: 'voxelDepth', owner: me, depth: 1, draw: now => drawDepth(me, now, prop.depth) };
  props.add(prop);
  me.pose.variant = 'flat';
  prop.done = () => { props.delete(prop); if (me.pose.variant === 'flat') me.pose.variant = null; };
  return prop;
}

// Turned by `rot` about its front face's bottom corner on `side` (-1 left, 1 right), that corner
// kept at (x, y) where it was when it stood upright with its feet at (x0, y).
export function onEdge(me, side, rot, x0, y) {
  const { F } = cubeOf(me), L0 = -Math.floor(me.shape.bw / 2), c = (side > 0 ? L0 + F : L0) * me.s;
  me.rotAround = 'feet';
  me.rot = rot;
  me.x = x0 + c * (1 - Math.cos(rot));
  me.y = y;
  me.jump = c * Math.sin(rot);
}

// Turned by `rot` about the middle of its front face, that middle kept where it is when it stands
// upright with its feet at (x, y): a cube tumbling through the air. (me.jump on top of that lifts it.)
export function spinAt(me, rot, x, y) {
  const { F } = cubeOf(me), s = me.s, L0 = -Math.floor(me.shape.bw / 2);
  const px = (L0 + F / 2) * s, py = -(F / 2) * s, cos = Math.cos(rot), sin = Math.sin(rot);
  me.rotAround = 'feet';
  me.rot = rot;
  me.x = x + px - (px * cos - py * sin);
  me.y = y;
  me.jump = px * sin + py * cos - py;
}

// One roll over its bottom edge toward dir (1 right, -1 left), in ms, staying on `ledge` (its feet
// kept where the ledge is now, as windows move). Ends upright one front face further on. False if
// the ledge went away.
export async function rollOver(g, dir, ms, ledge) {
  const me = g.me, { F } = cubeOf(me), depth = depthProp(me);
  let geo = ledge?.geom();
  const dx0 = me.x - (geo?.x1 ?? 0);
  try {
    for (const t0 = clockNow(); ;) {
      await tick(g);
      const t = Math.min(1, (clockNow() - t0) / ms);
      geo = ledge ? ledge.geom() : { x1: 0, y: me.y };
      if (!geo) return false;
      // Slow to tip, quicker as it falls over, like a box pushed over its edge.
      const u = t * t * (3 - 2 * t) * 0.35 + t * t * 0.65;
      onEdge(me, dir, dir * (Math.PI / 2) * clamp(u, 0, 1), geo.x1 + dx0, geo.y);
      if (t >= 1) break;
    }
    me.rot = 0; me.jump = 0;
    me.x = geo.x1 + dx0 + dir * F * me.s;
    return true;
  } finally {
    depth.done();
    me.rot = 0; me.jump = 0; me.rotAround = 'feet';
  }
}

// A little cube of `n` pixels (front n - 1, depth 1), its pixels from its top left, in tags (body
// letters like '@T', or colors) for its top, front (and the front's lit left edge), side and bottom
// row, with a shine.
export function cubePixels(n, { top, front, edge = front, side, bottom, shine = '#FFFFFF' }) {
  const px = [], f = n - 1;
  for (let c = 1; c <= f; c++) px.push([c, 0, top]);
  for (let r = 1; r < n; r++) for (let c = 0; c < f; c++) px.push([c, r, r === n - 1 ? bottom : r === 1 && c === 0 ? shine : c === 0 ? edge : front]);
  for (let r = 1; r < n - 1; r++) px.push([f, r, side]);
  return px;
}

// A little voxel of its own kind, in its colors (its drawing's letters for its top, front and side).
export function littleCube(me, n = 5) {
  const art = (me.look.design || me.design).body.art, { F, D, W } = cubeOf(me), main = me.design.body.main;
  const at = (c, r) => { const ch = art[r]?.[c]; return '@' + (ch && ch !== '.' ? ch : main); };
  return cubePixels(n, { top: at(Math.round(W / 2), 1), front: at(Math.round(F / 2), D + F - 2), edge: at(0, D + F - 2), side: at(W - 2, D + Math.round(F / 2)),
    bottom: at(Math.round(F / 2), D + F - 1) });
}

// A little cube in one color: its top lighter, its side and bottom darker (and a shine, white if not told).
export const coloredCube = (n, hex, shine) => cubePixels(n, { shine, top: mixHex(hex, 1.35), front: hex, edge: mixHex(hex, 1.12), side: mixHex(hex, 0.78), bottom: mixHex(hex, 0.85) });
