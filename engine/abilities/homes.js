// The hermit crab's homes (Lodger): which one it lives in, going inside and shutting the door, and a
// home on its own (put down on the ground, dropping in, tumbling along, on somebody's head). It wears
// its home as a form (pose.form, as in shapeshift.js: null is its own shell, "bare" is no home at
// all), so it keeps it through everything it does. Every home is drawn with its lodger wearing it
// (front and side), shut with the big claw as its door ("cup-in"), with the lodger looking out
// ("cup-peek") and empty ("cup-empty"). Not an ability itself: what its moves share.

import { wait, animate, clamp } from '../core.js';
import { setShape, snapShape, pulse } from '../companion.js';
import { hopTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { designOf, drawTurned } from './weapons.js';
import { inkAt, inked } from '../ink.js';

const SHELL = 'shell';                                      // its own shell: no form at all
export const HOMES = [SHELL, 'cup', 'dice', 'can', 'cottage'];
export const TREASURE = 'gold';                             // a golden shell, a rare find
export const HOME_W = 13, HOME_H = 11;                      // every home's size, its pixels
export const DUST = ['#E9E2D8', '#D8CFC2'];

export const homeOf = me => (me.pose.form && me.pose.form !== 'bare' ? me.pose.form : SHELL);
export const moveInto = (me, home) => { me.pose.form = home === SHELL ? null : home; };
// The name of a look of the home it's in: 'in' (shut), 'peek', 'empty'.
export const partOf = (home, part) => (home === SHELL ? part : `${home}-${part}`);

// Letters of its drawing drawn as others for now, on top of the ones already swapped (pose.swap); one as itself is as drawn again.
export const swap = (me, letters) => {
  const now = Object.entries({ ...me.pose.swap, ...letters }).filter(([k, as]) => k !== as);
  me.pose.swap = now.length ? Object.fromEntries(now) : null;
};

// The dice throws a new number every time its lodger has been inside. Its spots are the letters 1 to
// 7 (left and right at the top, in the middle and at the bottom, and the one in the center).
const SPOTS = ['7', '16', '167', '1256', '12567', '123456'];
export function rollDice(me) {
  const lit = SPOTS[Math.floor(Math.random() * SPOTS.length)];
  swap(me, Object.fromEntries([...'1234567'].map(k => [k, lit.includes(k) ? '1' : 'O'])));
}

// ---------- going inside ----------
// One of its home's looks, standing on the ground, at once.
export function showHome(me, part) {
  const name = partOf(homeOf(me), part), art = me.design.body.variants[name].art;
  me.pose.variant = name;
  me.target = { bw: art[0].length, bh: art.length, leg: 0, view: 'front', face: me.face };
  snapShape(me);
}

export const dust = (me, x = me.x, y = me.y, n = 6) => fx.burst(x, y, me.s, DUST, n, 5, 0, 300);

// In it goes: it ducks, its home comes down over it, and the big claw shuts the door. quick: in a fright.
export async function goIn(g, { quick = false } = {}) {
  const me = g.me, p = me.pose;
  Object.assign(p, { sit: false, armL: 'side', armR: 'side' });
  if (me.view !== 'front') { setShape(me, 'normal', 'front'); await wait(quick ? 60 : 180, g); }
  pulse(me, 'squash');
  await wait(quick ? 40 : 130, g);
  showHome(me, 'peek');
  dust(me);
  await wait(quick ? 60 : 420, g);
  showHome(me, 'in');
  await wait(quick ? 80 : 220, g);
}

// And out again: a look out of the door for `peek` ms (with a blink), then up it gets, home and all.
export async function comeOut(g, { peek = 600 } = {}) {
  const me = g.me, p = me.pose;
  if (peek) {
    showHome(me, 'peek');
    for (const eyes of ['left', 'right']) { p.eyes = eyes; await wait(peek * 0.4, g); }
    p.eyes = 'center';
    p.blink = true; await wait(110, g); p.blink = false;
    await wait(peek * 0.2, g);
  }
  if (homeOf(me) === 'dice') rollDice(me);
  p.variant = null;
  setShape(me, 'normal', 'front');
  snapShape(me);
  pulse(me, 'stretch');
  await wait(180, g);
}

// Its home rocks where it stands (`amount` radians, `times` to and fro), dying down.
export async function rockHome(g, ms, { amount = 0.07, times = 4 } = {}) {
  const me = g.me;
  me.rotAround = 'feet';
  try { await animate(ms, g, t => { me.rot = amount * Math.sin(t * Math.PI * 2 * times) * (1 - t * 0.6); }); } finally { me.rot = 0; }
}

// ---------- a home on its own ----------
// Its pixels, (0, 0) at the middle of its bottom edge (its lowest row is -1), in the crab's colors.
const arts = new WeakMap();
export function homePx(me, home) {
  const look = partOf(home, 'empty'), worn = designOf(me), design = worn.body.variants?.[look] ? worn : me.design, { body } = design;   // (an outfit may have no looks)
  let mine = arts.get(design);
  if (!mine) arts.set(design, (mine = {}));
  return (mine[home] ??= body.variants[look].art.flatMap((row, r, rows) =>
    [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - (row.length >> 1), r - rows.length, '@' + ch, inkAt(body, `front.${look}`, c, r)]]))));
}

// The same with its door walled up: a home worn as a hat, so there's no dark doorway in a friend's face.
const WALL = { shell: '@S', gold: '@A', cup: '@q', dice: '@O', can: '@J', cottage: '@N' };
export const shutPx = (me, home) => homePx(me, home).map(([c, r, t, ink]) => (t === '@D' ? [c, r, WALL[home], inked(ink, false)] : [c, r, t, ink]));

// A home as a thing of its own at (x, y) (its bottom's middle), turned `rot` around its middle.
// front: drawn over the companions. px: something else in its place.
export function homeProp(me, home, x, y, { front = false, px = homePx(me, home) } = {}) {
  const o = { kind: 'home', owner: me, home, x, y, s: me.s, rot: 0, alpha: 1, px };
  const mid = Math.round(HOME_H / 2), turned = px.map(([c, r, t, ink]) => [c, r + mid, t, ink]);
  const draw = now => (Math.abs(o.rot) < 0.001 ? blit(px, o.x, o.y, o.s, now, me.look) : drawTurned(turned, o.x + o.s / 2, o.y - mid * o.s + o.s / 2, o.s, o.rot, me.look, now));
  if (front) o.drawFront = draw; else o.draw = draw;
  props.add(o);
  return o;
}

// It drops in from above and bounces once.
export async function dropIn(g, o, { from = 26, ms = 380 } = {}) {
  const y = o.y, h = from * o.s;
  await animate(ms, g, t => { o.y = y - h * (1 - t * t); o.alpha = Math.min(1, t * 3); });
  dust(g.me, o.x, y);
  await animate(200, g, t => { o.y = y - 3 * o.s * 4 * t * (1 - t); });
  o.y = y;
}

// Gone in a puff.
export function vanish(me, o) {
  if (!o || !props.has(o)) return;
  props.delete(o);
  fx.puff(o.x, o.y - 4 * me.s, me.s);
}

// ---------- getting about in the middle of a move ----------
// Where it stands: its surface and how far along it it may go, or null.
export function roomOf(me) {
  const base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null, q = base?.geom();
  return q ? { base, lo: q.x1 + 9 * me.s, hi: (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) - 9 * me.s } : null;
}
// A small hop along it to x; its spot goes along.
export async function hopOver(g, x) {
  const me = g.me, room = roomOf(me);
  if (!room) return;
  const dx = clamp(x, room.lo, room.hi) - room.base.geom().x1;
  me.moving = true;
  try { await hopTo(() => { const q = room.base.geom(); return q && { x: q.x1 + dx, y: q.y }; }, g); } finally { me.moving = false; }
  if (me.anchor) me.anchor = { ...me.anchor, dx };
}
