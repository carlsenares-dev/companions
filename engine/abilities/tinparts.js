// The Tin Woodman's things, for his moves: the axe he never uses on anybody, his oil can, the funnel he wears for a hat, the rust that
// comes where he has wept, and the heart behind the plate on his chest. Not an ability itself.

import { animate, clamp, clockNow, easeInOut, env, lerp, rand, wait } from '../core.js';
import { props } from '../stage.js';
import { blit, square } from '../pixels.js';
import { inkAt } from '../ink.js';
import { hatOn } from '../outfits.js';
import { pointOf } from '../companion.js';
import * as fx from '../particles.js';
import { designOf, drawTurned, EMPTY, itemPx } from './weapons.js';

// ---------- rust ----------
// Letters of his drawing that look like the tin around them until he rusts: his cheeks, then his jaw and the rim, then all over.
// (pose.swap, which outlives a move: whoever rusts him takes it off again with rust(me, 0).)
const RUSTS = [null, { q: 'Q' }, { q: 'Q', d: 'R', z: 'R' }, { q: 'Q', d: 'R', z: 'R', g: 'Q', u: 'Q', v: 'R' }];
export const RUSTED = RUSTS.length - 1;
export function rust(me, n) { me.pose.swap = RUSTS[clamp(n, 0, RUSTED)]; }

// ---------- his heart ----------
// How far it shines through the plate: 0 (nothing to be seen of it) to GLOWS.
const HEARTS = [null, { h: '3' }, { h: '1', V: '3' }, { h: '2', V: '3' }, { h: 'H', V: '3' }];
export const GLOWS = HEARTS.length - 1;
export function glow(me, n) { me.pose.swap = HEARTS[clamp(Math.round(n), 0, GLOWS)]; }
// The plate open: nothing but dark in there.
export function openPlate(me) { me.pose.swap = { h: 'i', V: 'i' }; }
// Where it is, on screen.
export const chest = me => pointOf(me, me.view === 'side' ? [7, 12] : [6, 12]);

// ---------- the axe ----------
// Out of his hand, for a move that needs it: it stands beside him, on `side` of him (1: right), its handle on the ground.
// stands(k): how far it is on that way.
const HELD = { x: 7, y: -4 }, STOOD = { x: 9, y: -3 };
export function lay(me) { Object.assign(me.pose, { grip: EMPTY, wrist: 0, armR: 'side' }); }
export function shoulder(me) { Object.assign(me.pose, { grip: null, wrist: 0, armR: 'side' }); }
// The side of him where that fits on the screen.
export const besideHim = me => (me.x + 14 * me.s < env.W ? 1 : -1);
export function axeProp(me, side = besideHim(me)) {
  const px = itemPx(me, 'axe').map(([c, r, ...ink]) => [c, Math.floor(r), ...ink]), left = px.map(([c, ...rest]) => [-1 - c, ...rest]);
  const o = { kind: 'axe', redraw: 'still', owner: me, side, x: HELD.x, y: HELD.y,
    // (On his left it gets there behind his back.)
    stands(k) {
      const over = side > 0 ? 1 : clamp(k / 0.6, 0, 1), down = side > 0 ? k : clamp((k - 0.6) / 0.4, 0, 1);
      o.x = Math.round(side * (side > 0 ? lerp(HELD.x, STOOD.x, k) : over < 1 ? lerp(-HELD.x, HELD.x, over) : lerp(HELD.x, STOOD.x, down)));
      o.y = Math.round(lerp(HELD.y, STOOD.y, down));
    },
    draw(now) { blit(o.x > 0 ? px : left, me.x + o.x * me.s, me.y + o.y * me.s, me.s, now, me.look); } };
  lay(me);
  props.add(o);
  return o;
}
const takes = axe => (axe.side > 0 ? 220 : 420);
export async function putsDown(g, axe) {
  await animate(takes(axe), g, t => axe.stands(easeInOut(t)));
  await wait(120, g);
}
export async function picksUp(g, axe) {
  await animate(takes(axe), g, t => axe.stands(1 - easeInOut(t)));
  props.delete(axe);
  shoulder(g.me);
  await wait(120, g);
}
// From the side it lies over his shoulder. There it stays, held by his other hand, while the one that is seen does something else. raise(k):
// how far he has raised it over his head (0 to 1).
export function axeOver(me) {
  const px = itemPx(me, 'axe'), left = px.map(([c, r, ...ink]) => [-c, r, ...ink]);
  const o = { kind: 'axe', redraw: 'still', owner: me, up: 0, shakes: 0,
    raise(k, shakes = 0) { o.up = k; o.shakes = shakes; me.pose.armR = k ? lerp(0.4, 2.5, k) : 'side'; },
    draw(now) {
      const way = me.face < 0 ? -1 : 1, s = me.s, k = o.up;
      drawTurned(way < 0 ? left : px, me.x + way * lerp(-1.5, 3, k) * s, me.y - me.jump + me.bob + lerp(-4, -13, k) * s, s, way * (lerp(OVER, -0.5, k) + o.shakes) + me.rot, me.look, now);
    } };
  lay(me);
  props.add(o);
  return o;
}
export const OVER = -1.05;                       // how far it leans back over his shoulder, from upright

// ---------- the oil can ----------
// Its handle at x, y (his pixels from his feet), its spout pointing toward `way` and turned by `angle` from there. tip(): where that ends, on screen.
const SPOUT = [6, -2];
export function canProp(me) {
  const px = itemPx(me, 'can'), left = px.map(([c, r, ...ink]) => [-c, r, ...ink]);
  const o = { kind: 'oilcan', owner: me, x: 0, y: 0, angle: 0, way: 1, hidden: false,
    at() { return { x: me.x + o.x * me.s, y: me.y - me.jump + o.y * me.s }; },
    tip() { const q = o.at(), c = o.way * SPOUT[0], r = SPOUT[1], a = o.way * o.angle, s = me.s; return { x: q.x + (c * Math.cos(a) - r * Math.sin(a)) * s, y: q.y + (c * Math.sin(a) + r * Math.cos(a)) * s }; },
    drawFront(now) {
      if (o.hidden) return;
      const q = o.at();
      drawTurned(o.way < 0 ? left : px, q.x, q.y, me.s, o.way * o.angle, me.look, now);
    } };
  props.add(o);
  return o;
}
export const OIL = ['#F2B632', '#FFE08A', '#D9982A'];
// A drop of oil from the spout onto to() ({ x, y } on screen), and the glint where it lands. (to() is asked all the way: the drop goes along
// when he does, and ends where the glint is.)
export async function drip(g, can, to) {
  const me = g.me, a = can.tip(), b = to(), fall = Math.max(me.s, b.y - a.y), ms = clamp(Math.sqrt(fall / me.s) * 75, 110, 330);
  const o = { kind: 'oildrop', owner: me, t: 0, drawFront() {
    const q = to(), { s } = me;
    env.ctx.fillStyle = OIL[0];
    env.ctx.fillRect(Math.round(q.x + (a.x - b.x) * (1 - o.t) - s / 2), Math.round(q.y - fall * (1 - o.t * o.t) - s / 2), s, s);
  } };
  props.add(o);
  try { await animate(ms, g, t => { o.t = t; }); } finally { props.delete(o); }
  const q = to();
  fx.star(q.x, q.y, 380, { color: OIL[1] });
}
// Two little strokes beside a joint that wants some.
export function squeaks(me, x, y) {
  for (const way of [-1, 1]) for (const up of [0, 1]) fx.emit({ kind: 'square', x: x + way * (2.5 + up) * me.s, y: y - (1 + up) * me.s, vx: way * 5 * me.s, vy: -4 * me.s, life: 260, size: 0.6, color: '#7C93AD', fade: 1 });
}

// ---------- a tear ----------
const TEARS = ['#6FC3F2', '#3F9BDB'];
// It rolls down from one of his eyes (0, 1) and drops to the ground.
export function tear(me, eye, life = 620) {
  const { body } = designOf(me), at = me.view === 'side' ? body.side.eyes[0] : body.eyes.at[eye], q = pointOf(me, [at[0] + 0.5, at[1] + 2]), T = life / 1000;
  fx.emit({ kind: 'square', x: q.x, y: q.y, g: 2 * Math.max(0, me.y - q.y) / (T * T), life, size: 1, color: TEARS[eye % 2], fade: 1 });
}

// ---------- the funnel ----------
// Whether it is on his head: another hat he wears (chosen for him, or his skin's) takes its place, and then no move takes anything off.
export const hasFunnel = me => hatOn(me, me.look.wear) === 'none';
export const BARE = 'bare';                      // his look without it
export const HEAD = -12;                         // how high the middle of its rim is on his head (his pixels from his feet)
// Its squares as they are drawn on him (the top six rows, where nothing else is), with what somebody painted on them. (0, 0) is the
// middle of its rim.
const funnels = new WeakMap();
function funnel(me) {
  const { body } = designOf(me), { art } = body;
  let made = funnels.get(body);
  if (made?.art !== art || made.ink !== body.ink) {
    const px = [];
    for (let r = 0; r < 6; r++) for (let c = 0; c < art[r].length; c++) if (art[r][c] !== '.') px.push(square(c - 6, r - 5, '@' + art[r][c], inkAt(body, 'front', c, r)));
    funnels.set(body, made = { art, ink: body.ink, px });
  }
  return made.px;
}
// It by itself: the middle of its rim so many of his pixels from him (it goes where he goes), or at at() ({ x, y } on screen), turned by
// `angle`. Is it the one he wears, it's gone as soon as another hat is chosen for him meanwhile; is it one from behind his back, as soon
// as he has his own on again.
export function funnelProp(me) {
  const his = hasFunnel(me), o = { kind: 'funnel', owner: me, x: 0, y: HEAD, at: null, angle: 0, hidden: false, behind: false,
    get shows() { return !o.hidden && hasFunnel(me) === his; },
    draw(now) { if (o.behind) o.paint(now); }, drawFront(now) { if (!o.behind) o.paint(now); },
    paint(now) {
      if (!o.shows) return;
      const s = me.s, { x, y } = o.at?.() ?? { x: me.x + o.x * s, y: me.y - me.jump + o.y * s };
      if (o.angle) drawTurned(funnel(me), x + s / 2, y + s / 2, s, o.angle, me.look, now); else blit(funnel(me), x, y, s, now, me.look);
    } };
  props.add(o);
  return o;
}

// ---------- what somebody is stuffed with ----------
// A little of it trickles out at at() ({ x, y } on screen) down to the ground, `n` bits of it.
export const SAWDUST = ['#E3BE82', '#C99A5B', '#F2DAA8'];
export function trickles(me, at, n = 1, colors = SAWDUST) {
  const q = at();
  for (let i = 0; i < n; i++) {
    const life = rand(420, 560), T = life / 1000;
    fx.emit({ kind: 'square', x: q.x + rand(-0.6, 0.6) * me.s, y: q.y, vx: rand(-2, 2) * me.s, g: 2 * Math.max(me.s, me.y - q.y) / (T * T), life, size: rand(0.6, 0.9), color: colors[Math.floor(clockNow() / 90 + i) % colors.length], fade: 1 });
  }
}
