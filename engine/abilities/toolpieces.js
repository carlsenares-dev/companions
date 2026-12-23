// A kratt in pieces: its bucket (with its two lights and whatever hat it has on), its broom, its rake, its
// ladle and the two spoons it stands on, taken from its own drawing, so they wear its skin. Each is drawn on
// its own, moved and turned. For its moves (fallapart, breadladder, toolstand, bucketcatch, firetail). Not an
// ability itself.
//
//   const tools = piecesOf(me);              // a prop; it itself isn't drawn meanwhile
//   await tools.fall(g)                      // down they clatter, each where it comes to lie
//   await tools.build(g, WRONG[0])           // together again, in that order (HOME: the right one)
//   tools.done();                            // whole again

import { clockNow } from '../clock.js';
import { animate, clamp, lerp, rand, easeOut, easeInOut } from '../core.js';
import { buildCompanion } from '../rig.js';
import { square } from '../pixels.js';
import { drawingOf } from '../drawings.js';
import { inkAt } from '../ink.js';
import { evilLook } from '../skins.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { designOf, drawTurned } from './weapons.js';

const HEAD = 10;                 // rows of its bucket, the rest is its broom
const DUST = ['#EDE7DF', '#D8CFC2', '#E6BE55'];

// Where the middle of each piece is, from its feet in its pixels, and how it's turned. Right:
export const HOME = { broom: [0, -6, 0], rake: [-6, -5, 0], ladle: [5, -5, 0], legL: [-3, -2, 0], legR: [2, -2, 0], bucket: [0, -14, 0] };
// ...and not quite. Its broom on top, bristles up, like hair:
const HAIR = { bucket: [0, -8, 0], broom: [-1, -15, Math.PI], rake: [-9, -9, 0.5], ladle: [8, -9, -0.5], legL: [-3, -2, 0], legR: [2, -2, 0] };
// Standing on its head, its spoons in the air:
const HEADSTAND = { bucket: [-1, -6, Math.PI], broom: [-1, -13, Math.PI], legL: [-4, -17, Math.PI], legR: [1, -17, Math.PI], rake: [-7, -13, Math.PI], ladle: [5, -13, Math.PI] };
// Its head at arm's length, on the rake, and nothing where it should be:
const ATARM = { broom: [2, -6, 0], legL: [-1, -2, 0], legR: [4, -2, 0], ladle: [7, -5, 0], rake: [-5, -10, 2.75], bucket: [-7, -16, -0.3] };
export const WRONG = [HAIR, HEADSTAND, ATARM];
// How they lie about when it has fallen apart.
const HEAP = { broom: [2, -5, 1.45], rake: [-9, -3, 1.6], ladle: [9, -2, -1.5], legL: [-4, -1, 1.5], legR: [6, -1, -1.4], bucket: [-1, -6, 0.22] };
// Put away for the night: the bucket stands on the ground, and everything else stands in it, handle down.
export const STOWED = { bucket: [0, -5, 0], broom: [0, -12, Math.PI], rake: [4, -12, Math.PI], ladle: [-4, -11, Math.PI], legL: [-2, -10, Math.PI], legR: [2, -9, Math.PI] };
const ORDER = ['legL', 'legR', 'broom', 'rake', 'ladle', 'bucket'];       // put together from the ground up, drawn in this order, too

const centered = px => {
  const cs = px.map(q => q[0]), rs = px.map(q => q[1]);
  const c = Math.round((Math.min(...cs) + Math.max(...cs)) / 2), r = Math.round((Math.min(...rs) + Math.max(...rs)) / 2);
  return px.map(([x, y, t, ink]) => square(x - c, y - r, t, ink));
};
// The squares of its drawing with that key (ink.js), from its row `from` down, or of its mirror image.
const squaresOf = (body, key, { from = 0, flipped = false } = {}) => centered(drawingOf(body, key).slice(from).flatMap((row, r) => [...row].flatMap((_, c) => {
  const at = flipped ? row.length - 1 - c : c;
  return row[at] === '.' ? [] : [square(c, r, '@' + row[at], inkAt(body, key, at, from + r))];
})));

// The pixels of each piece; its lights as `eyes` says.
export function toolArt(me, eyes = 'center', variant = null) {
  const look = me.evil ? evilLook(me.design, me.look) : me.look, design = designOf(me), body = design.body, shape = me.shapes.normal;
  const rig = buildCompanion(design, { ...me.pose, armL: 'none', armR: 'none', legs: 'none', eyes, variant, grip: null, hold: null, nod: 0, sit: false, blink: false,
    outfit: me.outfit, eyeColors: look.eyes, extra: look.extra, view: 'front', face: 1, ...shape }, clockNow());
  const under = -(shape.bh + shape.leg) + HEAD, whole = rig.layers?.length ? rig.layers.filter(l => l.px).flatMap(l => l.px) : rig.px;
  // (Its middle is that of the bucket, not of a hat on it.)
  const bucket = whole.filter(q => q[1] < under).map(([c, r, t, ink]) => square(c, r - under + HEAD / 2, t, ink));
  return { look, bucket, broom: squaresOf(body, 'front', { from: HEAD }), rake: squaresOf(body, 'arm'), ladle: squaresOf(body, 'armR'), legL: squaresOf(body, 'leg'), legR: squaresOf(body, 'leg', { flipped: true }) };
}

const latest = new WeakMap();             // companion -> its pieces now (a move cut short lets go of older ones a moment later)

export function clatter(me, x, y, n = 3) {
  const s = me.s;
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: y - s / 2, vx: rand(-8, 8) * s, vy: -rand(2, 8) * s, g: 46 * s, life: rand(240, 420), size: rand(0.4, 0.8), color: DUST[i % 3], fade: 1 });
}

export function piecesOf(me, from = HOME) {
  const tools = { kind: 'kratt', owner: me, eyes: 'center', variant: null, shake: 0, dx: 0, hop: 0, loose: null, list: {}, order: ORDER, drawFront(now) {
    const art = toolArt(me, tools.eyes, tools.variant), s = me.s, j = tools.shake;
    for (const name of tools.order) {
      const q = tools.list[name], wob = j ? (k => Math.round(Math.sin(now / 17 + k) * j))(name.length * 5 + name.charCodeAt(0)) : 0;
      const along = name === tools.loose ? 0 : tools.dx, up = name === tools.loose ? 0 : tools.hop;     // (all but the loose one go along)
      drawTurned(art[name], me.x + (q.x + along + wob + 0.5) * s, me.y - me.jump + (q.y - up + 0.5) * s, s, q.rot, art.look, now);
    }
  } };
  const place = (name, to) => ({ x: to[name][0], y: to[name][1], rot: to[name][2] });
  for (const name of ORDER) tools.list[name] = place(name, from);
  // Each piece from where it is to its place in `to`, one after the other in `order`, in an arc `high`.
  const move = async (g, to, { ms = 260, gap = 120, high = 5, order = ORDER, land = null } = {}) => {
    const was = Object.fromEntries(order.map(n => [n, tools.list[n]])), done = new Set(), all = gap * (order.length - 1) + ms;
    await animate(all, g, t => order.forEach((name, i) => {
      const u = clamp((t * all - i * gap) / ms, 0, 1), a = was[name], b = place(name, to), e = easeInOut(u);
      if (u <= 0 || done.has(name)) return;
      tools.list[name] = u < 1 ? { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) - 4 * high * u * (1 - u), rot: lerp(a.rot, b.rot, easeOut(u)) } : b;
      if (u >= 1) { done.add(name); land?.(name, b); }
    }));
  };
  tools.move = move;
  tools.fall = g => move(g, HEAP, { ms: 330, gap: 45, high: 3, order: ['ladle', 'rake', 'broom', 'legR', 'legL', 'bucket'], land: (n, q) => clatter(me, me.x + q.x * me.s, me.y, n === 'bucket' ? 7 : 3) });
  tools.build = (g, to = HOME, gap = 170) => move(g, to, { ms: 300, gap, high: 6, land: (n, q) => { if (n === 'bucket') clatter(me, me.x + q.x * me.s, me.y + q.y * me.s, 3); } });
  tools.done = () => { props.delete(tools); if (latest.get(me) === tools) { latest.delete(me); me.alpha = 1; } };
  latest.set(me, tools);
  props.add(tools);
  me.alpha = 0;
  return tools;
}
