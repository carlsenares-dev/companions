// Its nose for truffles: the pig goes along side-on, its snout to the ground, sniffing, until it
// stops dead and its curly tail shoots out straight like a pointing hound's. There's something down
// there! It digs with its snout, earth flying, and up it comes: mostly a truffle, eaten on the spot
// with its eyes shut; sometimes an old boot (tossed over its shoulder), a gold coin that glitters, or
// a lost pixel that blinks, thanks it and hops off.

import { may, env, wait, animate, clamp, lerp, rand, chance, pick, weighted, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { shove } from './weapons.js';
import { bodyPoint } from './snooze.js';
import { DUST } from './farmhop.js';

const EARTH = ['#7A5236', '#93674A', '#5E3E29'];
const COLORS = { T: '#4A342C', t: '#6B4E40', w: '#A88A70', B: '#7B5A45', b: '#5A4032', L: '#C9A877', S: '#3A2C26',
  G: '#F6C644', g: '#C78A1F', W: '#FFF6D0', P: '#4DB4F5', p: '#2A86D0', H: '#BFE6FF', K: '#1E2430' };
const item = rows => sprite(rows.join('\n'), COLORS, -Math.floor(rows[0].length / 2), -rows.length);
const FINDS = [
  { id: 'truffle', w: 6, px: item(['.tTT.', 'tTwTT', 'TTTtT', '.TwT.']) },
  { id: 'boot', w: 2, px: item(['LLL...', 'BBb...', 'BBb...', 'BBBBB.', 'BBBBBb', 'SSS.SS']) },
  { id: 'coin', w: 2, px: item(['.GGG.', 'GWGGg', 'GWGGg', 'GGGGg', '.ggg.']) },
  { id: 'pixel', w: 1, px: item(['HPPP', 'PKPK', 'PPPP', 'pppp']) },
];

// The little heap of earth where it digs, `n` of its pixels high.
function heapProp(me, spot) {
  const h = { kind: 'earth', owner: me, alpha: 1, n: 0, draw() {
    const q = spot(), s = me.s, ctx = env.ctx, n = Math.round(h.n);
    for (let r = 0; r < n; r++) {
      const half = 4 - r * 1.5;
      for (let c = -Math.ceil(half); c < half; c++) {
        ctx.fillStyle = EARTH[(c * 5 + r * 3 + 60) % 3];
        ctx.fillRect(Math.round(q.x) + c * s, Math.round(q.y) - (r + 1) * s, s, s);
      }
    }
  } };
  props.add(h);
  return h;
}

// Snout down and along to x, a sniff at every step.
async function sniffTo(g, x) {
  const me = g.me, p = me.pose, s = me.s, x0 = me.x, steps = Math.max(1, Math.round(Math.abs(x - x0) / (4 * s)));
  for (let k = 1; k <= steps; k++) {
    p.legs = 'walk';
    await shove(g, x0 + (x - x0) * k / steps, 300, t => t, t => { p.stride = (k - 1 + t) * Math.PI; p.nod = 0.85 + 0.15 * Math.cos(t * Math.PI * 4); });
    const nose = snout(me);
    for (let i = 0; i < 2; i++) fx.emit({ kind: 'square', x: nose.x + me.face * rand(0, 2) * s, y: me.y - s, vx: me.face * rand(1, 4) * s, vy: -rand(2, 5) * s, life: 260, size: 0.45, color: pick(DUST), fade: 0.9 });
    p.legs = 'stand';
    await wait(rand(60, 160), g);
  }
}
// Where its snout is with its head down, on the ground just in front of it.
const snout = me => ({ x: me.x + me.face * (me.shape.bw / 2 + 1) * me.s, y: me.y });

export default {
  label: 'Finds truffles',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q) return;
    const reach = (me.shapes.side.bw / 2 + 9) * s, lo = q.x1 + reach, hi = q.x2 - reach;
    const dir = me.x + 8 * s < hi && (chance(0.5) || me.x - 8 * s < lo) ? 1 : -1;
    setShape(me, 'side', 'side', dir);
    await wait(280, g);
    let heap = null, thing = null;
    try {
      await animate(300, g, t => { p.nod = easeInOut(t); });
      await sniffTo(g, clamp(me.x + dir * rand(8, 15) * s, Math.min(lo, me.x), Math.max(hi, me.x)));
      // There! Its tail shoots out straight.
      p.variant = 'tailout'; p.eyes = 'wide';
      pulse(me, 'sideSquash');
      fx.star(me.x - dir * (me.shape.bw / 2 + 2) * s, me.y - 9 * s, 420);
      await wait(650, g);
      // It digs.
      p.eyes = dir > 0 ? 'right' : 'left';
      const at = snout(me).x + dir * s - q.x1, spot = () => { const l = base.geom() || q; return { x: l.x1 + at, y: l.y }; };
      heap = heapProp(me, spot);
      for (let k = 0; k < 4; k++) {
        await animate(210, g, t => { p.nod = 1 - 0.35 * Math.sin(Math.PI * t); me.bob = -Math.round(Math.sin(Math.PI * t) * 0.6) * s; });
        heap.n = Math.min(3, k + 1);
        const h = spot();
        for (let i = 0; i < 5; i++) fx.emit({ kind: 'square', x: h.x, y: h.y - s, vx: -dir * rand(2, 14) * s, vy: -rand(8, 18) * s, g: 60 * s, life: rand(350, 600), size: rand(0.5, 0.8), color: pick(EARTH), fade: 1 });
      }
      me.bob = 0;
      // Up it comes, out of the earth, and lies in front of it.
      let find = weighted(FINDS, f => f.w);
      if (find.id !== 'truffle' && !may(g, 'medium')) find = FINDS[0];
      thing = { kind: 'find', owner: me, alpha: 1, lift: 0, dx: 0, rot: 0, drawFront(now) {
        const h = spot(), ctx = env.ctx, X = Math.round(h.x + thing.dx * s), Y = Math.round(h.y - (heap ? Math.round(heap.n) - 1 : 0) * s - thing.lift * s);
        ctx.save();
        ctx.globalAlpha = thing.alpha;
        if (thing.rot) { ctx.translate(X, Y - 3 * s); ctx.rotate(thing.rot); ctx.translate(-X, -(Y - 3 * s)); }
        blit(find.px, X, Y, s, now, null);
        ctx.restore();
      } };
      props.add(thing);
      p.variant = null;
      await animate(420, g, t => { thing.lift = 9 * 4 * t * (1 - t); p.nod = 1 - easeOut(t); });
      thing.lift = 0;
      await REACT[find.id](g, thing, dir, spot);
      props.delete(thing);
      thing = null;
      await animate(300, g, t => { heap.n = 3 * (1 - t); });
    } finally {
      if (heap) props.delete(heap);
      if (thing) props.delete(thing);
      me.bob = 0;
      Object.assign(p, { nod: 0, legs: 'stand', stride: 0, tail: 0, variant: null, eyes: 'center' });
    }
    setShape(me, 'normal', 'front');
    await wait(220, g);
  },
};

// Its tail wags.
const wag = (p, t, n = 4) => { p.tail = 0.3 * Math.sin(t * Math.PI * 2 * n) * (1 - t * 0.5); };

const REACT = {
  // A truffle! Down in one, chewed with its eyes shut.
  async truffle(g, thing, dir) {
    const me = g.me, p = me.pose, s = me.s;
    await animate(500, g, t => wag(p, t));
    await animate(200, g, t => { p.nod = 0.75 * t; });
    thing.alpha = 0;
    await animate(200, g, t => { p.nod = 0.75 * (1 - t); });
    p.eyes = 'closed';
    for (let k = 0; k < 4; k++) {
      pulse(me, 'sideSquash');
      const m = bodyPoint(me, me.design.body.side.mouths[0]);
      for (let i = 0; i < 2; i++) fx.emit({ kind: 'square', x: m.x, y: m.y, vx: dir * rand(-2, 6) * s, vy: -rand(2, 6) * s, g: 50 * s, life: 340, size: 0.45, color: pick(['#4A342C', '#A88A70']), fade: 1 });
      await wait(230, g);
    }
    fx.heart(me.x + dir * 5 * s, me.y - 13 * s, s);
    await animate(700, g, t => wag(p, t, 5));
  },
  // An old boot. A sniff, and over its shoulder with it.
  async boot(g, thing, dir) {
    const me = g.me, p = me.pose, s = me.s;
    await wait(350, g);
    await animate(260, g, t => { p.nod = 0.6 * t; });
    p.eyes = 'closed';
    await animate(420, g, t => { me.rot = -dir * 0.05 * Math.sin(t * Math.PI * 4) * (1 - t); });
    me.rot = 0; p.eyes = 'center';
    await animate(620, g, t => {
      p.nod = Math.max(0, 0.6 - 3 * t);
      thing.dx = lerp(0, -dir * 30, t); thing.lift = 4 * 20 * t * (1 - t); thing.rot = -dir * t * 9; thing.alpha = Math.min(1, (1 - t) * 4);
    });
    fx.burst(me.x - dir * 19 * s, me.y, s, DUST, 5, 5, 0, 300);
    await wait(300, g);
  },
  // A gold coin: it can't eat it, but look at it glitter.
  async coin(g, thing, dir, spot) {
    const me = g.me, p = me.pose, s = me.s;
    p.eyes = 'wide';
    for (let k = 0; k < 4; k++) { const h = spot(); fx.star(h.x + rand(-4, 4) * s, h.y - rand(3, 9) * s, 420); await wait(200, g); }
    await animate(700, g, t => { wag(p, t); thing.lift = 12 * easeOut(Math.min(1, t * 1.6)); thing.alpha = t < 0.7 ? 1 : (1 - t) / 0.3; });
    const h = spot();
    fx.burst(h.x, h.y - 14 * s, s, ['#FFF6D0', '#F6C644', '#FFFFFF'], 12, 10, 10, 520);
    await wait(300, g);
  },
  // A lost pixel: it blinks in the light, jumps for joy, and hops off.
  async pixel(g, thing, dir) {
    const me = g.me, p = me.pose, s = me.s;
    p.eyes = 'wide';
    await wait(400, g);
    for (let k = 0; k < 2; k++) await animate(220, g, t => { thing.lift = 4 * 3 * t * (1 - t); });
    fx.heart(me.x + dir * 11 * s, me.y - 9 * s, s);
    p.eyes = dir > 0 ? 'right' : 'left';
    for (let k = 0; k < 4; k++) await animate(260, g, t => { wag(p, t, 1); thing.dx = dir * 5 * (k + t); thing.lift = 4 * 4 * t * (1 - t); if (k === 3) thing.alpha = 1 - t; });
  },
};
