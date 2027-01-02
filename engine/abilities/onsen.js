// Soaking in a hot spring, the capybara's favorite thing: a ring of stones builds up round it,
// warm water wells up and fills it, and it steps in and settles down up to its chin, eyes shut in
// bliss, the hot spring sign floating up in the steam. A yuzu drops out of nowhere onto its head,
// boing, and it doesn't so much as blink. It soaks a good while, a contented sigh of steam now and
// then; then the yuzu rolls off into the water, the water drains, it shakes itself dry and the
// stones go. With no room for the spring where it is, it doesn't bother.
//
// In the snow it does the same: the flakes pile up on its head, higher and higher, one sits on its nose, and it doesn't bat an eye. In the end the pile
// is too much for itself.
//
// The spring is pond.js's; soakIn, soakOut and springSign are for its other moves too (the otter
// joining it in the water: handhold.js), and so is its sigh (unbothered.js).

import { clockNow } from '../clock.js';
import { tick, wait, animate, rand, lerp, easeOut } from '../core.js';
import { setShape, snapShape, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { pond, pondRoom, walkOver, rise, sink, inWater, lineRows, waterLine, waterOf, shakeDry } from './pond.js';
import { splash, ripple } from './water.js';
import { headTop } from './ontop.js';
import { standHere } from '../acts.js';
import { fitted, ownLookOf, ownPart } from './anybody.js';
import { flakeFalls, lumpPx, snowOn, snowUnder } from './insnow.js';

const R = 15;                    // the spring's size: how far its water reaches either side (its pixels), for a body 15 to 18 wide
const SOAK = [7000, 10000];      // how long it soaks (ms)
const PILE = [[5, 2, 0, 0], [8, 3, 0, 0], [11, 4, 0, 0], [8, 3, 1, 3], [5, 3, 0, 5]];   // what lies on its head, a lump more with each flake: [how wide, how high, how far to the side, how far up]
const FLAKE = [[0, -1], [-1, 0], [0, 0], [1, 0], [0, 1]].map(([c, r]) => [c, r, '#FFFFFF']);

// A yuzu, 5 wide, its feet on row 0: a round yellow fruit with a darker side and a leaf on top.
const YUZU = [
  [1, -4, '#4E8F2E'], [2, -4, '#6DBE45'],
  [1, -3, '#FBDB6A'], [2, -3, '#F7C531'], [3, -3, '#F7C531'],
  [0, -2, '#FBDB6A'], [1, -2, '#F7C531'], [2, -2, '#F7C531'], [3, -2, '#F7C531'], [4, -2, '#E8A923'],
  [1, -1, '#E8A923'], [2, -1, '#E8A923'], [3, -1, '#D48E1A'],
].map(([c, r, col]) => [c - 2, r, col]);

// A yuzu that drops from above onto its head and sits there (in front of it), wobbling a little
// when it lands. falling: where it is while it falls ({ x, y } on screen), null once it sits.
export function yuzuProp(me) {
  const o = { kind: 'yuzu', owner: me, falling: null, wobble: 0, alpha: 1 };
  o.drawFront = now => {
    if (me.alpha <= 0) return;
    const at = o.falling || headTop(me), tilt = o.wobble ? Math.round(Math.sin(now / 50) * o.wobble) : 0;
    blit(YUZU, at.x - me.s / 2 + tilt * me.s, at.y, me.s, now, null);
  };
  props.add(o);
  return o;
}

// The yuzu drops out of nowhere onto its head: boing, a wobble, a twinkle.
export async function dropYuzu(g, yuzu) {
  const me = g.me, s = me.s, top = headTop(me), y0 = top.y - 40 * s;
  await animate(520, g, t => { const q = headTop(me); yuzu.falling = { x: q.x, y: lerp(y0, q.y, t * t) }; });
  yuzu.falling = null;
  fx.star(top.x + 3 * s, top.y - 5 * s, 420);
  yuzu.wobble = 1;
  await wait(260, g);
  yuzu.wobble = 0;
}

// It rolls off its head to one side, drops and plops into the water.
async function rollOff(g, yuzu, prop) {
  const me = g.me, s = me.s, dir = Math.random() < 0.5 ? -1 : 1, top = headTop(me), x0 = top.x, y0 = top.y, line = waterLine(prop);
  await animate(560, g, t => {
    const x = x0 + dir * 9 * s * t, y = t < 0.35 ? y0 - 2 * s * Math.sin(Math.PI * t / 0.35) : lerp(y0, line + s, ((t - 0.35) / 0.65) ** 2);
    yuzu.falling = { x, y };
  });
  props.delete(yuzu);
  splash(me, yuzu.falling.x, line, waterOf(prop), 0.4);
  ripple(me, yuzu.falling.x, line, waterOf(prop), 6);
}

// How much of it is under water when it sits in there up to its chin: all below its nose.
function toChin({ design: { body }, shapes: { normal: { bh } } }, prop) {
  const nose = ownPart(body, 'nose');
  return Math.min(lineRows(prop), nose ? bh - 1 - nose[1] : Math.round(fitted(4, bh, 8, 19)));
}

// Into the spring: a little hop in with a splash, and it settles down to its chin, eyes shut.
export async function soakIn(g, prop) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'normal', 'front');
  await animate(320, g, t => { me.jump = Math.sin(Math.PI * t) * 4 * s; });
  Object.assign(p, { legs: 'none', variant: 'bliss' });
  splash(me, me.x, waterLine(prop), waterOf(prop), 0.8);
  const h = inWater(me, prop, toChin(me, prop));
  await animate(700, g, t => { me.jump = lerp(3 * s, h, easeOut(t)); });
  me.jump = h;
  return h;
}

// Up out of the water onto its feet again (the water drains round it).
export async function soakOut(g, prop) {
  const me = g.me, p = me.pose, h0 = me.jump;
  await animate(380, g, t => { me.jump = lerp(h0, 0, t); });
  me.jump = 0;
  Object.assign(p, { legs: 'stand', variant: null });
  await sink(g, prop);
}

// A contented sigh: a little cloud from its nose (its design's front "nose").
export function sigh(me) {
  const s = me.s, body = me.design.body, q = pointOf(me, ownPart(body, 'nose') || [body.art[0].length / 2, body.art.length * 0.7]);
  for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: q.x + rand(-2, 2) * s, y: q.y - rand(0, 2) * s, vx: rand(-3, 3) * s, vy: -rand(4, 7) * s,
    life: rand(600, 900), size: rand(0.6, 1), color: '#FFFFFF', fade: 0.6, shrink: true });
}

// The hot spring sign, three wisps of steam over a bowl, floating up.
const SIGN = [
  [0, 0, '#E8574E'], [0, -1, '#E8574E'], [1, -2, '#E8574E'], [1, -3, '#E8574E'], [0, -4, '#E8574E'],
  [3, 0, '#E8574E'], [3, -1, '#E8574E'], [4, -2, '#E8574E'], [4, -3, '#E8574E'], [3, -4, '#E8574E'],
  [6, 0, '#E8574E'], [6, -1, '#E8574E'], [7, -2, '#E8574E'], [7, -3, '#E8574E'], [6, -4, '#E8574E'],
  [-1, 2, '#E8574E'], [0, 3, '#E8574E'], [1, 4, '#E8574E'], [2, 4, '#E8574E'], [3, 4, '#E8574E'], [4, 4, '#E8574E'], [5, 4, '#E8574E'], [6, 3, '#E8574E'], [7, 2, '#E8574E'],
].map(([c, r, col]) => [c - 3, r - 4, col]);
export const springSign = (me, x, y) => fx.emit({ kind: 'sprite', art: SIGN, x, y, vy: -5 * me.s, life: 1600, scale: Math.max(1, Math.round(me.s * 0.5)), wobble: true });

export default {
  label: 'Hot bath',
  snowSize: 'medium',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);                                            // up off an edge it sat on: it stands in the spring
    const r = Math.round(fitted(R, me.shapes.normal.bw, 15, 18));
    const room = pondRoom(me, r);
    if (!room) return;
    // Over to where the spring fits, facing you.
    if (!await walkOver(g, room.ledge, room.x)) return;
    setShape(me, 'normal', 'front');
    snapShape(me);
    let prop = null, yuzu = null;
    try {
      prop = pond(me, room.ledge, me.x, { r, look: 'spring' });
      const water = waterOf(prop);
      await rise(g, prop);
      await wait(300, g);
      const h = await soakIn(g, prop);
      if (!ownLookOf(me, 'bliss')) p.eyes = 'closed';
      springSign(me, me.x, me.bbox ? me.bbox.t - 4 * s : me.y - 16 * s);
      await wait(900, g);
      yuzu = yuzuProp(me);
      await dropYuzu(g, yuzu);
      // It soaks, bobbing ever so slightly, sighing now and then.
      const end = clockNow() + rand(...SOAK);
      let nextSigh = clockNow() + rand(1500, 3000);
      while (clockNow() < end) {
        await tick(g);
        const now = clockNow();
        me.jump = h + (Math.sin(now / 900) > 0.6 ? s : 0);
        if (now > nextSigh) { nextSigh = now + rand(2500, 4000); sigh(me); }
      }
      me.jump = h;
      await rollOff(g, yuzu, prop);
      yuzu = null;
      await wait(400, g);
      Object.assign(p, { variant: null, eyes: 'center' });
      await soakOut(g, prop);
      prop = null;
      await shakeDry(g, water);
    } finally {
      if (prop) props.delete(prop);
      if (yuzu) props.delete(yuzu);
    }
  },
  async snow(g) {
    const { me } = g, { s, pose: p } = me, snow = snowUnder(g), { bw, bh } = me.shapes.normal, r = Math.round(fitted(R, bw, 15, 18)), room = snow && pondRoom(me, r);
    if (!room || Math.abs(room.x - me.x) > 1) return false;
    setShape(me, 'normal', 'front');
    snapShape(me);
    const prop = pond(me, room.ledge, me.x, { r, look: 'spring' }), water = waterOf(prop), wide = (r + 2) * s;
    const nose = () => { const { x, y } = pointOf(me, ownPart(me.design.body, 'nose') || [bw / 2, bh * 0.7]); return { x, y: y - 2 * s }; };
    const pile = { side: 0, down: 0, nose: false };
    let high = 0, on = null;
    try {
      // The spring melts the snow it comes up in.
      const comes = rise(g, prop);
      comes.catch(() => {});
      await animate(900, g, t => { snow.dig(me.x - wide * t, me.x + wide * t, { to: 1.2 }); });
      await comes;
      const h = await soakIn(g, prop);
      if (!ownLookOf(me, 'bliss')) p.eyes = 'closed';
      on = snowOn(me, () => {
        const { x, y } = headTop(me), n = nose();
        return [...PILE.slice(high > 2 ? 2 : Math.max(0, high - 1), high).map(([w, rows, c, up]) => [lumpPx(w, rows), x + (c + pile.side) * s, y + s / 2 + (pile.down - up) * s]), ...(pile.nose ? [[FLAKE, n.x - s / 2, n.y - s / 2]] : [])];
      });
      // One flake after the other, and there it sits.
      const flakes = PILE.map(async (_, k) => {
        await wait(480 * k, g);
        await flakeFalls(g, () => { const { x, y } = headTop(me); return { x: x + (k % 2 ? 2 : -2) * s, y: y - 2 * s }; }, { ms: 900, high: 20 });
        high = k + 1;
      });
      for (const flake of flakes) flake.catch(() => {});
      await animate(3100, g, t => { me.jump = h + (Math.sin(t * 7) > 0.6 ? s : 0); });
      await Promise.all(flakes);
      me.jump = h;
      await flakeFalls(g, nose, { ms: 1000, high: 22 });
      pile.nose = true;
      await wait(900, g);
      sigh(me);
      pile.nose = false;
      await wait(500, g);
      // Too high: the pile goes over, plop.
      const dir = me.face < 0 ? -1 : 1, deep = (waterLine(prop) - headTop(me).y) / s;
      await animate(520, g, t => { pile.side = dir * 11 * t; pile.down = deep * t * t * t; });
      props.delete(on); on = null;
      splash(me, me.x + dir * 11 * s, waterLine(prop), water, 0.8);
      ripple(me, me.x + dir * 11 * s, waterLine(prop), water, 7);
      Object.assign(p, { variant: null, eyes: dir > 0 ? 'right' : 'left' });
      await wait(550, g);
      p.eyes = 'center';
      await soakOut(g, prop);
      await shakeDry(g, water);
    } finally {
      props.delete(prop);
      if (on) props.delete(on);
      Object.assign(me, { jump: 0, rot: 0 });
      Object.assign(p, { variant: null, eyes: 'center', legs: 'stand' });
    }
    setShape(me, 'normal', 'front');
  },
};
