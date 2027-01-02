// What Humpty Dumpty's moves share (greatfall, paysextra, grinmeets, kingshorse, offthewall, eggcup): the wall that comes up under him, himself in
// pieces, the cracks in him, and the King's men, who are soldiers of toast. Not an ability itself.

import { env, animate, hash, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { ceiling } from '../world.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { designOf, drawTurned } from './weapons.js';
import { turnedAbout } from './whaleparts.js';

export const TALL = 17;                    // how high he is with his legs (his pixels)
export const DUST = ['#E9E2D8', '#D8CFC2'];

// As he stands when a move is over or cut short.
export function composed(me) {
  Object.assign(me, { rot: 0, rotAround: 'feet', jump: 0, bob: 0, sink: 0 });
  Object.assign(me.pose, { variant: null, patch: null, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand', sit: false });
  setShape(me, 'normal', 'front');
}

// ---------- the wall ----------
const HIGH = 13, WIDE = 15;                // its size (his pixels)
const BRICK = ['#8F8A9C', '#7F7A8E', '#9E99AB'], MORTAR = '#C6C1CF', TOP = ['#DAD6E2', '#B3AEBF'];      // (of stone: before red bricks nobody would see his trousers)
// How high a wall can be here so that he still has room on it: 0 when that isn't worth it.
export function wallRoom(me) { const n = Math.min(HIGH, Math.floor((me.y - (ceiling() ?? 0)) / me.s) - TALL - 1); return n >= 6 ? n : 0; }
// The wall, standing at at() ({ x, y } on screen), `high`: `up` how much of it has come out of the ground, `hop` how high it is off it (his pixels).
export function wallProp(me, at, high = HIGH, wide = WIDE) {
  const o = { kind: 'humptywall', owner: me, up: 0, hop: 0, alpha: 1 };
  o.draw = () => {
    const n = Math.round(high * o.up), { s } = me, { ctx } = env, q = at(), x0 = Math.round(q.x) - Math.floor(wide / 2) * s, y0 = Math.round(q.y) - n * s - Math.round(o.hop * s);
    const sq = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(x0 + c * s, y0 + r * s, w * s, h * s); };
    for (let r = 0; r < n; r++) {
      if (r < 2) { sq(-1, r, wide + 2, 1, TOP[r]); continue; }
      const row = (r - 2) % 3, course = Math.floor((r - 2) / 3);
      sq(0, r, wide, 1, MORTAR);
      if (row < 2) for (let c = course % 2 ? -2 : 0, k = 0; c < wide; c += 5, k++) { const a = Math.max(0, c), b = Math.min(wide, c + 4); if (b > a) sq(a, r, b - a, 1, BRICK[Math.floor(hash(k, course, 7) * 3)]); }
    }
  };
  props.add(o);
  return o;
}
// Up it comes, and he on it: sitting there.
export async function wallUp(g, wall, high, ms = 520) {
  const me = g.me;
  await animate(ms, g, t => { wall.up = easeOut(t); const n = Math.round(high * wall.up); me.jump = n * me.s; me.pose.sit = n >= 2; if (t < 0.8 && Math.random() < 0.3) fx.burst(me.x, me.y, me.s, BRICK, 1, 9, 26, 300); });
}
export const wallDown = (g, wall, ms = 380) => animate(ms, g, t => { wall.up = 1 - t * t; });

// ---------- himself in pieces ----------
// Rows of his drawing from the top. `cuts` says which piece has which ([from, to]).
export const BROKEN = { cap: [0, 3], face: [4, 10], seat: [11, 16] }, OPENED = { lid: [0, 9], seat: [10, 16] };
// He himself isn't seen as long as this is there (but he can be clicked, and speaks), only his pieces, each with off[piece]: how far it is from its place
// (x, y, his pixels) and how it is turned round its middle (rot). between(ctx, now): what is drawn behind the last piece, in front of the others.
export function inShell(me, cuts = BROKEN) {
  const names = Object.keys(cuts), zigzag = 'cap' in cuts;
  let light = null;
  const unseen = c => (props.has(o) ? '#00000000' : c), hide = () => { if (me.tint !== unseen) { light = me.tint; me.tint = unseen; } };
  const pieceOf = (c, r) => (zigzag && r === 3 && c % 2 ? 'face' : names.find((n, k) => r <= cuts[n][1] || k === names.length - 1));
  const o = { kind: 'shell', owner: me, eyes: null, between: null, alpha: 1, off: Object.fromEntries(names.map(n => [n, { x: 0, y: 0, rot: 0 }])), drawFront(now) {
    hide();
    const look = me.evil ? evilLook(me.design, me.look) : me.look, { s } = me, X = me.x, Y = me.y - me.jump, parts = Object.fromEntries(names.map(n => [n, []]));
    const rig = buildCompanion(designOf(me), { ...me.pose, breath: false, nod: 0, eyes: o.eyes || me.pose.eyes, outfit: me.outfit, eyeColors: look.eyes, extra: look.extra, view: 'front', face: 1, ...me.shapes.normal }, now);
    for (const q of rig.px) parts[pieceOf(q[0] + 5, q[1] + TALL)].push(q);
    names.forEach((name, k) => {
      const { x, y, rot } = o.off[name], [a, b] = cuts[name], mid = (a + b + 1) / 2 - TALL;
      if (k === names.length - 1) o.between?.(env.ctx, now);
      turnedAbout(X + x * s, Y + (y + mid) * s, 13 * s, rot, (cx, cy) => blit(parts[name], cx, cy - mid * s, s, now, look, light));
    });
  } };
  o.done = () => { props.delete(o); if (me.tint === unseen) me.tint = light; };
  props.add(o);
  hide();
  return o;
}
// Where a piece is when he has tipped over his feet by `rot`, these `up` over the ground (his pixels), and where it lies when it is on the ground, turned by `rot`: how far its middle is from its place then.
export function tipped(cuts, name, rot, up) {
  const [a, b] = cuts[name], high = TALL - (a + b + 1) / 2;
  return { x: high * Math.sin(rot), y: high * (1 - Math.cos(rot)) - up, rot };
}
export function lying(cuts, name, x, rot) {
  const [a, b] = cuts[name], high = (b - a + 1) / 2, wide = name === 'seat' ? 7 : 5, over = Math.abs(Math.sin(rot)) * wide + Math.abs(Math.cos(rot)) * high;
  return { x, y: TALL - (a + b + 1) / 2 - over, rot };
}
// The crack down his forehead, as a pose.patch, so that it turns and squashes along with him: `left` of it still shows (0 to 1). (Where a row has
// nothing, his drawing shows.)
const CRACK = [['b'], [, 'b'], [, 'b'], ['b'], [, 'b'], [, , 'b'], [, , 'b'], [, 'b']];
export const cracked = left => (left > 0 ? { col: 4, row: 0, rows: CRACK.slice(0, Math.ceil(CRACK.length * left)) } : null);
export const shellBits = (me, x, y, n = 12) => fx.burst(x, y, me.s, ['L', 'S', 's'].map(k => me.look.color('@' + k, 0, 0, 0)), n, 17, 34, 520);

// ---------- the King's men ----------
const TOAST = sprite(`
.CCC.
CYYTC
CTTTC
CTTTC
CTTTC
CRRRC
CTTTC
CCCCC`, { C: '#A8672F', T: '#F0C987', Y: '#FFE07A', R: '#C8324A' }, -2, -9);
export const CRUMBS = ['#A8672F', '#F0C987', '#D79B4E'];
// A soldier of toast at at() ({ x, y }: under his feet): `up` how far he has come out of the ground (0 to 1), `hop` how high he is off it (his
// pixels), `eyes` where he looks, `lean` (radians).
export function toastProp(me, at) {
  const o = { kind: 'toast', owner: me, up: 0, hop: 0, eyes: 'center', lean: 0, alpha: 1 };
  o.drawFront = now => {
    if (o.up <= 0) return;
    const q = at(), { s } = me, { ctx } = env, y = q.y + (Math.round(10 * (1 - o.up)) - o.hop) * s, dx = { left: -1, right: 1 }[o.eyes] || 0, dy = o.eyes === 'down' ? 1 : 0;
    const face = o.eyes === 'closed' ? [] : [[-1 + dx, -6 + dy, '#3B2620'], [1 + dx, -6 + dy, '#3B2620']], legs = [[-1, -1, '#6B3F1E'], [1, -1, '#6B3F1E']];
    ctx.save(); ctx.beginPath(); ctx.rect(q.x - 30 * s, q.y - 80 * s, 60 * s, 80 * s); ctx.clip();
    drawTurned([...TOAST, ...face, ...legs], q.x, y - s / 2, s, o.lean, null, now);
    ctx.restore();
  };
  props.add(o);
  return o;
}
// He pops up, as toast does; and goes down again.
export async function popsUp(g, o, ms = 420) { await animate(ms, g, t => { o.up = Math.min(1, t * 3); o.hop = 32 * t * (1 - t); o.lean = 0.3 * Math.sin(t * Math.PI * 2) * (1 - t); }); Object.assign(o, { up: 1, hop: 0, lean: 0 }); }
export const popsDown = (g, o, ms = 260) => animate(ms, g, t => { o.up = 1 - t * t; });

// He rocks on his seat: once over to `by` (radians) and back.
export const rocks = (g, by, ms) => animate(ms, g, t => { g.me.rot = by * Math.sin(Math.PI * t); });
export const thud = (me, n = 8) => { pulse(me, 'squash'); fx.burst(me.x, me.y, me.s, DUST, n, 9, 0, 320); };
