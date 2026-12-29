// Through a pipe (Termi): it types a |, which grows into a tall bar beside it, and walks through. What comes out
// on the other side has been through whatever the line says. SORT: all its pixels in order, the bright ones on top,
// and where is its face? Quickly back. TAC: the same, only from the bottom up, on its head, its legs in the air.
// Back again. CAT: a cat. It likes that, and stays one for a while after the pipe is gone.
//
// Where there's no room for a pipe beside it, the pipe goes over Termi instead. While it's there, Termi is drawn
// here (piped), one half of it from before the pipe and one from behind it.

import { may, wait, tick, animate, clockNow, isCurrent, lerp, rand, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { blit, colorOf } from '../pixels.js';
import { buildCompanion } from '../rig.js';
import { blendHex, lightness } from '../color.js';
import { evilLook } from '../skins.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { designOf } from './weapons.js';
import { restingX } from './anybody.js';
import { roomBeside } from './roombeside.js';
import { standIn } from './standin.js';
import { commandLine, putAway } from './commandline.js';
import { footing } from './footing.js';

const AGAIN = 5 * 60000;                               // ms before it does this again on its own
const HIGH = 15, REACH = 10;                           // the pipe: how high, and how far from it Termi stands (its pixels)
const LIMBS = new Set(['@arms', '@legs', '@feet']);
const EAR = [[0, -2], [0, -1], [1, -1], [2, -1]], NOSE = '#FF9DB0';

// ---------- what comes out ----------
// Each takes its pixels as they are ([column, row, color, ...]) and gives them as they come out.
const lightOf = (look, [tag, ink]) => lightness(colorOf(tag, 0, 0, 0, look, ink));
export const PIPES = {
  // The body's colors in order, the brightest first; arms and legs stay where they are.
  SORT(px, look) {
    const body = px.filter(q => !LIMBS.has(q[2])), last = new Map(body.map(q => [`${q[0]},${q[1]}`, q]));      // (what's on top on each square)
    const cells = [...last.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]), inks = cells.map(([, , ...ink]) => ink).sort((a, b) => lightOf(look, b) - lightOf(look, a));
    return [...px.filter(q => LIMBS.has(q[2])), ...cells.map(([c, r], i) => [c, r, ...inks[i]])];
  },
  // The bottom line first.
  TAC(px) {
    const top = Math.min(...px.map(q => q[1]));
    return px.map(([c, r, ...ink]) => [c, top - 1 - r, ...ink]);
  },
  // Two ears, whiskers, a nose and a tail.
  CAT(px, look, now, rig) {
    const { L0, R0, top } = rig, swish = Math.round(Math.sin(now / 420) * 1.4), out = [];
    for (const [c, r] of EAR) out.push([L0 + 1 + c, top + r, '@L'], [R0 - 1 - c, top + r, '@L']);
    const tail = [[1, 6], [2, 6], [3, 5], [3, 4], [3 + Math.sign(swish), 3], [3 + swish, 2]].map(([c, r]) => [R0 + c, top + r, '@L']);
    const mid = (L0 + R0 + 1) / 2, whisk = [[1, 3], [2, 3], [1, 5], [2, 5]].flatMap(([c, r]) => [[L0 - c, top + r, '@arms'], [R0 + c, top + r, '@arms']]);
    return [...tail, ...out, ...px.filter(q => q[2] !== '@arms'), ...whisk, [Math.floor(mid) - 1, top + 4, NOSE], [Math.floor(mid), top + 4, NOSE]];
  },
};

// Termi as the pipe leaves it. pipe: { x (its middle from the left end of what it's on, null: no pipe), k (0..1, how far it has grown) }; as:
// what the line says (a key of PIPES, or null). What's to `side` of the pipe has been through it; without one, all of it.
export function piped(me, side, local = false) {
  const set = { kind: 'piped', owner: me, as: null, x: null, k: 0, high: HIGH, base: null, drawFront(now) {
    set.hide();
    const look = me.evil ? evilLook(me.design, me.look) : me.look, s = me.s, Y = me.y - me.jump + me.bob, q = set.base?.geom(), bar = local ? Math.round(me.x) + set.x * s : q && set.x !== null ? q.x1 + set.x : null;
    const rig = buildCompanion(designOf(me), { ...me.pose, outfit: me.outfit, eyeColors: look.eyes, extra: look.extra, view: me.view, face: me.face, ...me.shape }, now);
    const px = rig.layers?.length ? rig.layers.flatMap(l => l.px || []) : rig.px, X = Math.round(me.x);
    const through = c => bar === null || (X + (c + 0.5) * s - bar) * side > 0;
    blit(px.filter(q => !set.as || !through(q[0])), X, Y, s, now, look);
    if (set.as === 'CAT' && me.bbox && through(0)) me.bbox = { ...me.bbox, t: me.bbox.t - 2 * s };      // (what it says goes over its ears)
    if (set.as) {
      const body = local ? px.filter(q => q[2][0] === '@') : px;
      blit(PIPES[set.as](body, look, now, rig).filter(q => through(q[0])), X, Y, s, now, look);
      if (local) blit(px.filter(q => q[2][0] !== '@' && through(q[0])), X, Y, s, now, look);
    }
    // The pipe: a stroke as on a dark screen, up from the ground.
    if (bar !== null && set.k > 0) {
      const n = Math.round(set.high * set.k), rows = [];
      const bright = local ? blendHex(look.color('@P', 0, 0, now), '#705B88', 0.6) : '@P';
      for (let r = 1; r <= n; r++) for (let c = -1; c <= 1; c++) rows.push([c, -r, c || r === 1 || r === n ? '@D' : bright]);
      blit(rows, local ? bar : Math.round(bar - s / 2), local ? me.y : q.y, s, now, look);
    }
  } };
  return standIn(me, set);
}

// A short pipe sorts its pixels on the way across and puts them back on the return.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const eyes = p.eyes, tint = me.tint;
  if (!me.anchor) return;
  const q = me.anchor.ledge.geom(), side = q && me.x - q.x1 > q.x2 - me.x ? -1 : 1;
  const pipe = piped(me, side, true);
  const sweep = (from, to) => animate(2800, g, t => { pipe.x = Math.round(lerp(from, to, easeInOut(t))); });
  try {
    setShape(me, 'normal', 'front');
    pipe.x = 8 * side; pipe.high = 11; pipe.as = 'SORT';
    p.eyes = side > 0 ? 'right' : 'left';
    await animate(1250, g, t => { pipe.k = easeInOut(t); });
    await sweep(8 * side, -9 * side);
    p.eyes = 'down';
    await wait(2150, g);
    await sweep(-9 * side, 8 * side);
    await animate(1250, g, t => { pipe.k = 1 - easeInOut(t); });
  } finally {
    pipe.done();
    me.tint = tint;
    p.eyes = eyes;
  }
}

export default {
  label: 'Magic pipe',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose;
    if (me.idle && clockNow() - (me.pipedAt ?? -Infinity) < AGAIN) return;
    standHere(me);
    if (!me.anchor) return;
    me.pipedAt = clockNow();
    setShape(me, 'normal', 'front');
    const base = baseOf(me.anchor), s = me.s, x1 = () => base.geom()?.x1, dx0 = me.x - x1();
    const room = roomBeside(me, 2 * REACH + 4, { gap: 0 }), side = room?.side ?? 1;
    const barDx = dx0 + side * (room ? REACH : 8) * s, farDx = room ? dx0 + side * 2 * REACH * s : dx0;
    const line = commandLine(me);
    let set = null, through = false;
    // Walks to dx along the surface; the pipe stays where it is.
    const stroll = async to => {
      const from = me.x - x1(), t0 = clockNow(), ms = Math.abs(to - from) / (23 * s) * 1000;
      p.eyes = to > from ? 'right' : 'left';
      me.moving = true;
      for (let t = 0; t < 1;) {
        await tick(g);
        const q = base.geom();
        if (!q) return;
        t = Math.min(1, (clockNow() - t0) / ms);
        const step = Math.floor((clockNow() - t0) / 110) % 2;
        me.x = q.x1 + lerp(from, to, t); me.y = q.y;
        p.legs = step ? 'walkB' : 'walkA'; me.bob = step ? -Math.max(1, Math.round(s * 0.4)) : 0;
      }
      p.legs = 'stand'; me.bob = 0; p.eyes = 'center';
      if (me.anchor) me.anchor = { ...me.anchor, dx: to };
      me.moving = false;
    };
    // The pipe goes over it, or back.
    const sweep = async back => {
      p.eyes = 'wide';
      await animate(700, g, t => { set.x = dx0 + side * lerp(8, -8, back ? 1 - t : t) * s; });
    };
    const go = async () => { through = !through; await (room ? stroll(through ? farDx : dx0) : sweep(!through)); };
    const type = async text => { p.eyes = 'up'; line.write(''); await wait(130, g); set.as = text; await line.type(g, text, 95); await line.enter(g); p.eyes = 'center'; };
    try {
      p.eyes = 'up';
      await line.open(g);
      await line.type(g, '|');
      await wait(200, g);
      await line.enter(g);
      set = piped(me, side);
      set.base = base;
      if (!room) set.high = 11;                         // (under the line, which stays over its head)
      set.x = barDx;
      line.write('');
      // Up it comes, and the line goes over it.
      const over = () => { const q = base.geom(); return { x: q ? q.x1 + set.x : me.x, y: (q?.y ?? me.y) - (HIGH + 1) * s }; };
      const own = () => ({ x: me.x, y: me.y - (me.shapes.normal.bh + me.shapes.normal.leg + 2) * s });
      let glide = 0;
      if (room) line.at = () => { const a = own(), b = over(); return { x: lerp(a.x, b.x, glide), y: lerp(a.y, b.y, glide) }; };
      await animate(320, g, t => { set.k = t; glide = t; });
      if (room) line.at = over;
      await wait(150, g);

      await type('SORT');
      await go();
      // Where's its face?
      await wait(350, g);
      for (const [l, r] of [['up', 'side'], ['side', 'up'], ['hold', 'hold']]) { p.armL = l; p.armR = r; await wait(230, g); }
      p.armL = p.armR = 'side';
      await go();

      await type('TAC');
      await go();
      p.eyes = 'wide';
      for (let k = 0; k < 6; k++) { p.legs = k % 2 ? 'walkB' : 'walkA'; await wait(130, g); }
      p.legs = 'stand';
      await go();

      await type('CAT');
      await go();
      p.eyes = 'down';
      await wait(450, g);
      p.eyes = 'center';
      await line.close(g);
      await say(g, 'Meow?', 900);
      // It'll stay like this.
      await animate(260, g, t => { set.k = 1 - t; });
      set.x = null;
      p.eyes = 'closed';
      for (let k = 0; k < 4; k++) { pulse(me, k % 2 ? 'normal' : 'squash'); await wait(230, g); }
      p.eyes = 'center';
      await wait(700, g);
      p.eyes = 'left'; await wait(300, g);
      p.eyes = 'right'; await wait(300, g);
      p.eyes = 'closed';
      await wait(400, g);
      // Off with it: a good shake.
      const stood = footing(me), shake = t => stood.by(Math.round(Math.sin(t * Math.PI * 7) * (1 - t) * 1.6) * s);
      await animate(260, g, t => shake(t / 2));
      set.as = null;
      for (let i = 0; i < 10; i++) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s, y: me.y - rand(5, 12) * s, vx: rand(-13, 13) * s, vy: -rand(4, 14) * s, g: 46 * s, life: rand(350, 650), size: 0.9, color: me.look.color(i % 2 ? '@L' : '@P', 0, 0, 0), shrink: true });
      await animate(260, g, t => shake(0.5 + t / 2));
      stood.by(0);
      p.eyes = 'center';
      await wait(400, g);
    } finally {
      set?.done();
      putAway(g, line);
      if (isCurrent(g)) {
        me.moving = false; me.bob = 0;
        const q = base.geom();
        if (q && me.anchor) { me.x = restingX(me, base, me.x); me.anchor = { ...me.anchor, dx: me.x - q.x1 }; }
        Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center', legs: 'stand' });
        setShape(me, 'normal', 'front');
      }
    }
  },
};
