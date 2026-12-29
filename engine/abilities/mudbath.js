// A mud bath, a pig's idea of heaven: a puddle of mud wells up under it, it jumps, and SPLAT. It
// lies down in it and wallows from side to side, bubbles going blub, its eyes shut; then it stands
// up brown to the ears, very proud of itself, and shakes until the mud flies and it's pink again.
//
// The pig's design draws the look "muddy", front and side. One without it gets spots of mud all over.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, rand, pick, chance, lerp, hash, easeInOut, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { fitted, ownLookOf } from './anybody.js';

const MUD = ['#7A5036', '#8C6043', '#A5775A'];
const WIDE = 32;                 // the puddle, its pixels, for a body 15 to 18 wide

// The puddle: a flat pool, its back edge behind the pig and its front over its feet, with a bubble
// now and then. `grown` 0..1.
function puddleProp(me, base, width = null) {
  const q = base.geom(), m = { kind: 'mud', owner: me, ledge: base, dx: me.x - q.x1, x: me.x, y: q.y, grown: 0, bubbles: [] };
  const wide = width ?? Math.round(fitted(WIDE, me.shapes.normal.bw, 15, 18)), at = c => Math.round(c * wide / WIDE);
  // A row of it, no further than its surface goes.
  const row = (r, w, color) => {
    const s = me.s, half = Math.round(w * m.grown / 2) * s, g = width ? null : base.geom(), x = Math.round(width ? me.x : m.x);
    const l = g ? Math.max(x - half, Math.round(g.x1)) : x - half, end = g ? Math.min(x + half, Math.round(g.x2)) : x + half;
    if (end > l) { env.ctx.fillStyle = color; env.ctx.fillRect(l, Math.round(width ? me.y : m.y) + r * s, end - l, s); }
  };
  m.draw = () => { row(-2, wide - 6, MUD[0]); };
  m.drawFront = now => {
    row(-1, wide, MUD[0]);
    if (width) {
      for (let i = 1; i <= m.depth; i++) row(-1 - i, wide - (i === m.depth ? 4 : 2), i === m.depth ? MUD[2] : MUD[1]);
      return;
    }
    if (m.grown > 0.9) { const s = me.s; env.ctx.fillStyle = MUD[2]; for (const c of [-13, -12, 9, 10, 11]) env.ctx.fillRect(Math.round(m.x) + at(c) * s, Math.round(m.y) - s, s, s); }
    for (const b of m.bubbles) {                                  // blub: it swells and pops
      const t = (now - b.at) / 520;
      if (t > 1) continue;
      const n = t < 0.4 ? 1 : 2, s = me.s;
      env.ctx.fillStyle = MUD[1]; env.ctx.fillRect(Math.round(m.x) + at(b.c) * s, Math.round(m.y) - (1 + n) * s, n * s, n * s);
      env.ctx.fillStyle = '#C79C80'; env.ctx.fillRect(Math.round(m.x) + at(b.c) * s, Math.round(m.y) - (1 + n) * s, s, s);
    }
  };
  props.add(m);
  return m;
}

// Spots of mud all over one that has no drawing of it muddy, `on` (0..1) of them, turned with it. Its eyes stay free.
function spotsProp(me) {
  const spots = { kind: 'mudspots', owner: me, on: 0, alpha: 1, drawFront() {
    const { rig, s } = me, ctx = env.ctx;
    if (!rig || spots.on <= 0) return;
    const n = Math.max(2, Math.round(me.shapes.normal.bw / 7));
    const pivot = me.rotAround === 'center' ? (rig.top + rig.bottom + 1) * s / 2 : 0;
    const eyes = new Set(rig.px.filter(([, , tag]) => tag[0] !== '@').map(([c, r]) => `${c},${r}`));   // (drawn on in colors of their own)
    ctx.save();
    ctx.translate(Math.round(me.x), Math.round(me.y - me.jump + me.bob + pivot));
    ctx.rotate(me.rot);
    for (const [c, r, tag] of rig.px) {
      // Patches of a few pixels, closer together toward its feet.
      const low = (r - rig.top) / (rig.bottom - rig.top + 1), k = hash(Math.floor(c / n), Math.floor(r / n), 17);
      if (tag[0] !== '@' || eyes.has(`${c},${r}`) || k > (0.22 + 0.5 * low) * spots.on) continue;
      ctx.fillStyle = MUD[Math.floor(k * 97) % 2];
      ctx.fillRect(c * s, r * s - pivot, s, s);
    }
    ctx.restore();
  } };
  props.add(spots);
  return spots;
}

// Mud flying, n bits of it.
function splat(me, n, power, x = me.x) {
  const s = me.s, half = fitted(8, me.shapes.normal.bw, 15, 18);
  for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: x + rand(-half, half) * s, y: me.y - rand(1, 6) * s, vx: rand(-1, 1) * power * s, vy: -rand(0.4, 1.1) * power * s,
    g: 60 * s, life: rand(380, 680), size: rand(0.6, 1.1), color: pick(MUD), fade: 1 });
}

// The mud comes up to its belly and it sinks a little deeper with a sigh.
async function soak(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { target, sink } = me, { eyes } = p, shape = { ...me.shape };
  const base = me.anchor && baseOf(me.anchor);
  if (!base?.geom()) return;
  setShape(me, 'normal');
  const { bw, bh, leg } = me.shapes.normal, mud = puddleProp(me, base, bw + 4);
  mud.depth = 0;
  const settle = t => { mud.depth = Math.round(2 * t); me.sink = Math.round(t) / (bh + leg); };
  try {
    p.eyes = 'down';
    await animate(1400, g, t => { mud.grown = t; });
    p.eyes = 'closed';
    await animate(1800, g, settle);
    await wait(1200, g);
    await animate(1600, g, t => {
      me.sink = (1 + Math.round(2 * t)) / (bh + leg);
      me.target.bh = bh + Math.round(Math.sin(Math.PI * t));
    });
    await wait(1800, g);
    await animate(2400, g, t => {
      mud.depth = Math.round(2 * (1 - t));
      me.sink = Math.round(3 * (1 - t)) / (bh + leg);
    });
    p.eyes = 'center';
    await animate(1400, g, t => { mud.grown = 1 - t; });
  } finally {
    props.delete(mud);
    Object.assign(me, { target, sink, shape });
    p.eyes = eyes;
  }
}

export default {
  label: 'Mud bath',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return soak(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor);
    if (!base?.geom()) return;
    setShape(me, 'normal', 'front');
    const mud = puddleProp(me, base), face = chance(0.5) ? 1 : -1, { bh, leg } = me.shapes.normal, tall = bh + leg;
    const spots = ownLookOf(me, 'muddy') ? null : spotsProp(me);
    try {
      // Mud! It wells up, and it can hardly wait.
      p.eyes = 'down';
      await animate(700, g, t => { mud.grown = easeOut(t); });
      p.eyes = 'wide';
      for (let k = 0; k < 2; k++) { await animate(180, g, t => { me.jump = 4 * 1.5 * s * t * (1 - t); }); me.jump = 0; await wait(50, g); }
      // Up, and SPLAT.
      setShape(me, 'side', 'side', face);
      await animate(560, g, t => { me.jump = 4 * fitted(13, tall, 14, 100) * s * t * (1 - t); if (t > 0.5) p.legs = 'spread'; });
      me.jump = 0;
      Object.assign(p, { legs: 'none', variant: 'muddy', eyes: 'closed' });
      setShape(me, 'sideLie', 'side', face);
      pulse(me, 'sideLie');
      if (spots) spots.on = 1;
      splat(me, 26, 20);
      await wait(500, g);
      // It wallows, this side and that, in no hurry at all.
      const blub = () => { mud.bubbles = mud.bubbles.slice(-4); mud.bubbles.push({ c: Math.round(rand(9, 14)) * (chance(0.5) ? 1 : -1), at: clockNow() }); };
      for (let k = 0; k < 3; k++) {
        blub();
        await animate(760, g, t => { me.rot = 0.13 * Math.sin(t * 2 * Math.PI); if (chance(0.12)) splat(me, 1, 9); });
        me.rot = 0;
        await wait(260, g);
      }
      fx.heart(me.x + face * 6 * s, me.y - (tall - 2) * s, s);
      blub();
      await wait(900, g);
      // Up it gets, brown to the ears and very proud.
      Object.assign(p, { legs: 'stand', eyes: 'center' });
      setShape(me, 'normal', 'front');
      await wait(850, g);
      fx.star(me.x + 7 * s, me.y - (tall - 2) * s, 480);
      p.eyes = 'closed';
      await wait(500, g);
      // And shakes.
      await animate(620, g, t => {
        me.rot = 0.12 * Math.sin(t * Math.PI * 12) * Math.sin(Math.PI * t);
        if (chance(0.8)) splat(me, 2, lerp(16, 10, t));
        if (t > 0.75) p.variant = null;
        if (spots) spots.on = 1 - t;
      });
      me.rot = 0; p.variant = null; p.eyes = 'center';
      await animate(500, g, t => { mud.grown = 1 - easeInOut(t); });
    } finally {
      props.delete(mud);
      if (spots) props.delete(spots);
      me.rot = 0; me.jump = 0;
      Object.assign(p, { legs: 'stand', eyes: 'center' });
      if (p.variant === 'muddy') p.variant = null;
    }
    await wait(200, g);
  },
};
