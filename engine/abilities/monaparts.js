// What the Mona Lisa's moves share: her frame with the picture in it, hanging on its nail, and how she gets up there and down
// again. Not an ability itself.
//
// She wears her frame. Where a move takes it off her it's a prop (pictureProp), and she's without it for as long as that is on the
// stage (me.frameAt, monaeyes.js): cut short, it's back round her by itself. The landscape behind her goes with the frame. Hanging
// on the wall herself (hangUp) she's drawn as ever, without her feet, and the landscape is the wall's (me.hungOn): it can be night there.

import { clockNow } from '../clock.js';
import { env, wait, animate, chance, clamp, easeOut, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { evilLook } from '../skins.js';
import { blit, colorOf } from '../pixels.js';
import { props } from '../stage.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { faceOf } from './monaeyes.js';

export const FRAME = 13, UNDER = 2;       // as wide as high (her pixels), and how far above the ground she carries it
const HIGH = 6;                           // how high it hangs, seen from there...
export const highAt = (y, s) => clamp(Math.floor(y / s) - UNDER - FRAME - 4, 0, HIGH);   // ...and as high as there's room for it and its nail, from the ground at y
const HALF = 6;                           // squares from her middle to its left side (as the rig draws one 13 wide: one square less than to the right)

// What's behind her: a sky (1), hills in the haze (2) and nearer ones (3), water (4), a path (6) that winds through the land (5, 8),
// and a bridge that nobody crosses (7). In letters of her drawing, which has as much of it as she leaves free (companions/mona-lisa).
export const LAND = [
  '11111111111',
  '11111111121',
  '12111111222',
  '22211112232',
  '23221122333',
  '33344444433',
  '44444444455',
  '55544555556',
  '56655577766',
  '55566585855',
  '85556688855',
];
const WALL = '#8C8C96', NAIL = '#5B5B66';

// The squares of the frame itself, from its top left corner, in the letters of her drawing.
const RIM = [];
for (let r = 0; r < FRAME; r++) for (let c = 0; c < FRAME; c++) {
  const x = c === 0 || c === FRAME - 1, y = r === 0 || r === FRAME - 1;
  if (x || y) RIM.push([c - HALF, r, x && y ? '@d' : r === 0 || c === 0 ? '@G' : '@g']);
}
const VIEW = LAND.flatMap((row, r) => [...row].map((ch, c) => [c + 1 - HALF, r + 1, '@' + ch]));

// Somebody drawn at (x, y) (where the feet would be), `s` large, from the front or turned, with `letters` of the drawing as others.
export function drawSomebody(o, now, { x, y, s, view = 'front', face = 1, letters = null, legs = 'stand', eyes = 'center' }) {
  const look = o.evil ? evilLook(o.design, o.look) : o.look;
  const { px } = buildCompanion(look.design || o.design, { ...o.pose, sit: false, legs, eyes, armL: 'side', armR: 'side', blink: o.pose.blink, variant: null, hold: null, ...(letters && { swap: letters }),
    outfit: o.outfit, eyeColors: look.eyes, extra: look.extra, view, face, ...(view === 'side' ? o.shapes.side : o.shapes.normal) }, now);
  blit(px, x, y, s, now, look);
}

// Her frame as a thing of its own, or (`bare`) only what is behind her while she hangs there herself. `at()` is where the middle of
// its lower edge is ({ x, y, s }, or null: not there just now). land: how much of the landscape is there (0 to 1, from the top),
// nail (0 to 1), tilt (turned round its top), turn (round its middle), flat (1 upright, 0 lying down), night (0 to 1), there: how much of who is in it (0 to 1), her: { dx, dy, view, face, eyes, variant }, or null for
// a picture with nobody in it, inside: something else that draws itself in there, at the same place (its pixels), front.
export function pictureProp(me, at, more = {}) {
  const o = { kind: 'monapicture', owner: me, at, alpha: 1, land: 1, nail: 0, tilt: 0, turn: 0, flat: 1, night: 0, there: 1, bare: false, front: false, her: null, inside: null, ...more };
  const paint = now => {
    const q = o.at(), { ctx } = env;
    if (!q) return;
    const { s } = q, look = me.evil ? evilLook(me.design, me.look) : me.look, box = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(c * s, r * s, w * s, h * s); };
    ctx.save();
    ctx.translate(Math.round(q.x), Math.round(q.y - FRAME * s * o.flat));
    if (o.nail > 0) { const up = 3 * o.nail; box(0, Math.round(-up), 1, 1, NAIL); for (const k of [1, 2]) if (up > k) for (const d of [-1, 1]) box(d * k, Math.round(-up) + k, 1, 1, WALL); }
    if (o.tilt) ctx.rotate(o.tilt);
    if (o.turn) { const c = FRAME * s / 2; ctx.translate(s / 2, c); ctx.rotate(o.turn); ctx.translate(-s / 2, -c); }
    if (o.flat < 1) ctx.scale(1, Math.max(0.05, o.flat));
    if (o.land > 0 || o.her || o.inside) {
      ctx.save();
      ctx.beginPath(); ctx.rect((1 - HALF) * s, s, LAND.length * s, LAND.length * s); ctx.clip();
      const rows = Math.round(o.land * LAND.length);
      if (rows) box(1 - HALF, 1, LAND.length, rows, colorOf('@2', 0, 0, now, look));     // (so that turned, no light comes through between the squares)
      blit(VIEW.slice(0, rows * LAND.length), 0, 0, s, now, look);
      if (o.night > 0) {
        const a = ctx.globalAlpha;
        ctx.globalAlpha = a * o.night * 0.72; box(1 - HALF, 1, LAND.length, LAND.length, '#141B3C');
        ctx.globalAlpha = a * o.night; for (const [c, r, w, h] of [[-5, 1, 2, 1], [-5, 2, 1, 1], [5, 2, 1, 1], [4, 1, 1, 1], [-5, 5, 1, 1]]) box(c, r, w, h, '#FFE9A8');
        ctx.globalAlpha = a;
      }
      ctx.globalAlpha *= o.there;
      o.inside?.(now, s, box);
      if (o.her) {
        const { dx = 0, dy = 0, view = 'front', face = 1, eyes, variant } = o.her, keep = { view: me.view, face: me.face };
        Object.assign(me, { view, face });                 // (which way her eyes look goes by how she's turned)
        const letters = faceOf(me, { loose: true, hung: true, variant, eyes: eyes || 'center' });
        Object.assign(me, keep);
        drawSomebody(me, now, { x: dx * s, y: (FRAME + UNDER + dy) * s, s, view, face, letters, legs: 'none', eyes });
      }
      ctx.restore();
    }
    if (!o.bare) blit(RIM, 0, 0, s, now, look);
    ctx.restore();
  };
  o.draw = now => { if (!o.front) paint(now); };
  o.drawFront = now => { if (o.front) paint(now); };
  props.add(o);
  return o;
}

// Up on the wall: a jump, a nail, and she hangs there. What it gives has her hang there until comeDown
// (or until it's taken off the stage); `jump` is where her feet would be.
export async function hangUp(g, { sway = 1 } = {}) {
  const me = g.me, p = me.pose, { s } = me, high = highAt(me.y, s);
  setShape(me, 'normal', 'front');
  p.eyes = 'up';
  await wait(260, g);
  pulse(me, 'squash');
  await wait(120, g);
  const wall = pictureProp(me, () => ({ x: me.x, y: me.y - me.jump - UNDER * me.s, s: me.s }), { bare: true, land: 0, layer: -1 });
  try {
    await animate(260, g, t => { me.jump = (high + 1.5 * Math.sin(Math.PI * t)) * s * easeOut(t); });
    me.jump = high * s; me.hungOn = wall; wall.land = 1; p.legs = 'none'; p.eyes = 'center';
    fx.star(me.x + s / 2, me.y - me.jump - (FRAME + UNDER + 3) * s, 380);
    me.rotAround = 'top';
    await animate(560, g, t => { wall.nail = Math.min(1, t * 5); me.rot = wall.tilt = 0.15 * sway * Math.cos(t * 10) * (1 - easeInOut(t)); });
    me.rot = wall.tilt = 0;
  } catch (e) { takeDown(me, wall); throw e; }
  return wall;
}
// Down she jumps, with the frame and all that's in it. Only the nail stays behind.
export async function comeDown(g, wall) {
  const me = g.me, p = me.pose, { s } = me, j = me.jump;
  await animate(220, g, t => { wall.nail = 1 - t; });
  takeDown(me, wall); me.jump = j;
  await animate(200, g, t => { me.jump = j * (1 - t * t); });
  me.jump = 0; p.legs = 'stand';
  pulse(me, 'squash');
  fx.puff(me.x, me.y, s);
  await wait(200, g);
}
// Whatever happens: nobody hangs there any more.
export function takeDown(me, wall) {
  if (wall) props.delete(wall);
  Object.assign(me, { hungOn: null, jump: 0, rot: 0, rotAround: 'feet' });
  me.pose.legs = 'stand';
}

// ---------- with a friend ----------
const AGAIN = 7 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far away it may be (her pixels)

// scene([g, gF]) with a friend on the same surface, now and then (less often, or never, as the screen's pace for getting together
// says; asked to, a Show me, whenever one is about), else scene([g]). met: who keeps when the last one was (metAt): the one who starts
// it, or for a scene that several can start something they share, so that it isn't more often for that.
export async function withFriend(g, scene, fits = () => true, met = g.me) {
  const { me } = g;
  standHere(me);
  if (!me.anchor) return;
  const due = !me.idle || clockNow() - (met.metAt ?? -Infinity) > AGAIN * gatherings().wait;
  if (due && chance(me.idle ? 0.6 : 1)) {
    const far = o => Math.abs(o.x - me.x), friend = cast.filter(o => free(me, o) && sameSurface(me, o) && far(o) < NEAR * me.s).sort((a, b) => far(a) - far(b))[0];
    if (friend && fits(me, friend) && hooks.playWith?.(me, [friend], scene)) { met.metAt = clockNow(); return; }      // together from here
  }
  await scene([g]);
}
