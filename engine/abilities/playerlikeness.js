// Its own likeness (the player skins): it puts down a block and builds a small figure of itself on it:
// legs, shirt, head, each flying over as a little cushion and puffing up. It steps back to look. Hm. The
// head is upside down, so it tilts its own to see it the right way up, further and further, until it's
// about to fall over, arms going like mills. Or the head sits crooked, and it pushes it too far, and back
// too far, and there. Now it's delighted, and shows you. And while it looks at you, the figure blinks.
//
// What the figure does then, and whether it's caught at it, changes from time to time. In the end it hops
// into the pocket.

import { clockNow } from '../clock.js';
import { may, env, animate, wait, isCurrent, clamp, lerp, rand, pick, easeInOut, easeOut } from '../core.js';
import { setShape, pulse, handPoint, spotPoint } from '../companion.js';
import { buildCompanion } from '../rig.js';
import { blit, colorOf } from '../pixels.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { another } from './another.js';
import { HIGH, drawBlock, blockWork, kindOf } from './playerblocks.js';
import { bob } from './playerbows.js';
import { roomBeside } from './roombeside.js';
import { sweat } from './scared.js';

const WIDE = 12;                 // the block it stands on and a little air, its pixels
const BACK = 7, LITTLE = 3;      // how far it steps back to look, and the second time
const POP = 150;                 // ms a piece takes to puff up
const DUST = ['#E9E2D8', '#D8CFC2'];

// ---------- the figure ----------
// It as it stands, about half as big, in whole pixels of the screen. at(): where its feet are. It comes in three
// pieces (legs, shirt, head: up to `there` of them); the head may sit `dx` of its pixels to the side and be turned.
function figureProp(me, at) {
  const u = Math.max(1, Math.round(me.s * 0.55)), born = [];
  const fig = { kind: 'likeness', owner: me, u, head: { dx: 0, rot: 0 }, pose: {}, low: 0, hop: 0, size: 1, at,
    add() { born.push(clockNow()); }, tall: () => 16 * u };
  fig.draw = now => {
    const look = me.look, design = look.design || me.design, up = me.shapes.normal, ctx = env.ctx, q = fig.at();
    const shape = fig.low ? { ...me.shapes.squash, leg: Math.max(1, up.leg - 2) } : up;
    const outfit = look.wear?.head && me.outfit.head === 'none' ? { ...me.outfit, head: look.wear.head } : me.outfit;
    const rig = buildCompanion(design, { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', ...fig.pose, ...shape, outfit, eyeColors: look.eyes, extra: look.extra, view: 'front', face: 1 }, now);
    const neck = rig.top + Math.round((design.body.arms?.row ?? design.body.art.length / 2) * shape.bh / up.bh);
    ctx.save();
    ctx.translate(Math.round(q.x), Math.round(q.y - fig.hop)); ctx.scale(fig.size, fig.size);
    [px => px[1] > rig.bottom, px => px[1] >= neck && px[1] <= rig.bottom, px => px[1] < neck].forEach((mine, i) => {
      if (born[i] === undefined) return;
      const t = clamp((now - born[i]) / POP, 0, 1), size = t < 1 ? 0.3 + 0.7 * easeOut(t) + 0.25 * Math.sin(t * Math.PI) : 1;
      const mid = (i === 2 ? (rig.top + neck) / 2 : i ? (neck + rig.bottom + 1) / 2 : 0) * u;
      ctx.save();
      ctx.translate(i === 2 ? fig.head.dx * u : 0, mid);
      ctx.scale(size, size);
      let px = rig.px.filter(mine);
      if (i === 2 && fig.head.rot === Math.PI) px = px.map(([c, r, tag, ink]) => [-1 - c, rig.top + neck - 1 - r, tag, ink]);   // (upside down, as crisp as the rest)
      else if (i === 2 && fig.head.rot) {
        ctx.rotate(fig.head.rot); ctx.translate(0, -mid);
        for (const [c, r, tag, ink] of px) { ctx.fillStyle = colorOf(tag, c, r, now, look, ink); ctx.fillRect(c * u, r * u, u + 0.6, u + 0.6); }   // (each reaches under the next: no seams)
        px = [];
      }
      if (px.length) { ctx.translate(0, -mid); blit(px, 0, 0, u, now, look); }
      ctx.restore();
    });
    ctx.restore();
  };
  props.add(fig);
  return fig;
}

// ---------- building it ----------
// Some small steps to the side, `by` of its pixels, still facing you. (Its place on the surface goes with it.)
async function shuffle(g, by, ms) {
  const me = g.me, p = me.pose, from = me.anchor.dx, steps = Math.max(2, Math.round(Math.abs(by) / 2.4));
  await animate(ms, g, t => {
    if (!me.anchor) return;
    me.anchor = { ...me.anchor, dx: from + by * me.s * t };
    const pt = spotPoint(me, me.anchor), k = t * steps;
    if (pt) { me.x = pt.x; me.y = pt.y; }
    p.legs = Math.floor(k) % 2 ? 'walkB' : 'walkA';
    me.bob = -Math.round(Math.abs(Math.sin(k * Math.PI)) * 0.7 * me.s);
  });
  me.bob = 0; p.legs = 'stand';
}

export async function likeness(g, { wrong = another(g.me, 'playerlikeness', ['upside', 'crooked'], how => how === 'crooked' || may(g, 'medium')), then = pick(['blinks', 'blinks', 'caught', 'bows']) } = {}) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  const spot = roomBeside(me, WIDE, { gap: 2.5 });
  if (!spot) return;
  const { side, ledge, dx } = spot, near = side > 0 ? 'armR' : 'armL', far = side > 0 ? 'armL' : 'armR', there = side > 0 ? 'right' : 'left';
  let at = { x: spot.x, y: me.y };
  const ground = () => { const q = ledge.geom(); if (q) at = { x: q.x1 + dx, y: q.y }; return at; };
  const ends = ledge.geom(), back = clamp((side > 0 ? me.x - ends.x1 : ends.x2 - me.x) / s - 7, 0, BACK);
  const calm = !may(g, 'medium');
  if (calm) { wrong = 'crooked'; then = 'blinks'; }
  const work = blockWork(me, ground, { on: calm ? ledge : null });
  let fig = null, tossed = null;
  try {
    setShape(me, 'normal', 'front');
    p.eyes = there;
    await wait(190, g);
    // Down goes a block to stand it on.
    await animate(130, g, t => { p[near] = 1.5 * t; });
    const block = work.put(0, HIGH);
    for (let k = 0; k < 3; k++) fx.emit({ kind: 'square', x: ground().x + rand(-4, 4) * s, y: at.y, vx: rand(-9, 9) * s, vy: -rand(1, 5) * s, g: 20 * s, life: 240, size: 0.7, color: DUST[k % 2], shrink: true, fade: 0.9 });
    await animate(170, g, t => { p[near] = lerp(1.5, 0.2, t); });
    fig = figureProp(me, () => { const q = ground(); return { x: q.x, y: q.y - (HIGH - work.dip(block)) * s }; });
    // Legs, shirt, and, with a flourish, the head.
    const u = fig.u, places = [-1.5, -5.5, -12];
    for (let i = 0; i < 3; i++) {
      const arm = i === 1 ? far : near;
      if (i === 2) { Object.assign(fig.head, wrong === 'upside' ? { rot: Math.PI } : { dx: pick([-3, 3]) }); pulse(me, 'stretch'); }
      await animate(i === 2 ? 210 : 100, g, t => { p[arm] = lerp(0.2, i === 2 ? 2.6 : 0.7, t); });
      const h = handPoint(me, arm === 'armR' ? 'R' : 'L'), size = [0.42, 0.42, 0.56][i], half = HIGH / 2 * size * s, kind = kindOf(me);
      const flying = { kind: 'likeness', owner: me, drawFront() { drawBlock(me, flying.x, flying.y + half, { size, rot: flying.rot, n: i, kind }); } };
      tossed = flying;
      const fly = t => { const q = fig.at(); Object.assign(flying, { x: lerp(h.x, q.x, t), y: lerp(h.y, q.y + places[i] * u, t) - 4 * (i === 2 ? 9 : 5) * s * t * (1 - t), rot: side * t * Math.PI * (i === 2 ? 4 : 2) }); };
      fly(0);
      props.add(flying);
      await animate(i === 2 ? 330 : 210, g, t => { fly(t); p[arm] = lerp(i === 2 ? 2.6 : 0.7, i === 2 ? 1.2 : 1.7, Math.min(1, t * 3)) * (1 - 0.85 * t); });
      props.delete(flying); tossed = null;
      fig.add(); work.tread(block);
      p[arm] = 'side';
    }
    // A step back, and a good look at it.
    await wait(100, g);
    if (!calm && back > 1) await shuffle(g, -side * back, 130 + back * 36);
    await wait(260, g);
    if (calm) {
      const dx = fig.head.dx;
      await animate(380, g, t => { p[near] = 1.9 * easeInOut(t); me.rot = side * 0.12 * t; });
      await animate(450, g, t => { fig.head.dx = dx * (1 - easeInOut(t)); p[near] = lerp(1.9, 1.4, t); me.rot = side * 0.12 * (1 - t); });
    } else {
      if (wrong === 'upside') await tiltTooFar(g, side);
      else await measure(g, side, near);
      // No, no.
      await animate(290, g, t => { me.rot = 0.07 * Math.sin(t * Math.PI * 4); p.eyes = 'closed'; });
      me.rot = 0; p.eyes = there;
      if (back > 1) await shuffle(g, side * back, 120 + back * 36);
      if (wrong === 'upside') {
        await animate(140, g, t => { p[near] = 1.9 * t; });
        await animate(330, g, t => { fig.head.rot = Math.PI * (1 + easeInOut(t)) + 0.4 * Math.sin(t * Math.PI) * t; p[near] = lerp(1.9, 1.2, t); });
        fig.head.rot = 0;
      } else {
        // Too far. Back: too far. There.
        let from = fig.head.dx;
        for (const to of [-Math.sign(from) * 2, Math.sign(from), 0]) {
          await animate(130, g, t => { p[near] = lerp(1.2, 1.9, t); });
          await animate(110, g, t => { fig.head.dx = Math.round(lerp(from, to, t)); p[near] = lerp(1.9, 1.4, t); });
          from = to;
          await wait(to ? 190 : 60, g);
        }
      }
    }
    work.tread(block);
    { const q = fig.at(); fx.star(q.x + side * 5 * s, q.y - fig.tall() + s, 380); }
    p[near] = 'side';
    await wait(80, g);
    if (!calm) {
      await shuffle(g, -side * Math.min(back, LITTLE), 210);
      await wait(220, g);
      // Yes! And it shows you.
      Object.assign(p, { armL: 'up', armR: 'up', eyes: 'closed' });
      for (let k = 0; k < 2; k++) { await animate(210, g, t => { me.jump = 14 * s * t * (1 - t); }); me.jump = 0; pulse(me, 'squash'); await wait(50, g); }
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
      p[near] = 1.5;
    }
    await wait(380, g);
    await blinks(g, fig);
    await wait(280, g);
    await ENDS[then](g, fig, { near, there, side });
    // Into the pocket with it.
    p.eyes = there; p[near] = 1.2;
    await wait(130, g);
    const from = fig.at(), size = 0.45;
    fig.at = () => from; if (!calm) work.letGo();
    await animate(170, g, t => { fig.low = t < 0.7 ? 1 : 0; });
    fig.pose = { armL: 'up', armR: 'up' };
    if (calm) work.letGo({ shrink: true });
    await animate(380, g, t => { const x = me.x + side * 2 * s, y = me.y - 4 * s; fig.at = () => ({ x: lerp(from.x, x, t), y: lerp(from.y, y, t) }); fig.hop = 4 * 9 * s * t * (1 - t); fig.size = t < 0.6 ? 1 : lerp(1, size, (t - 0.6) / 0.4); p[near] = lerp(1.2, 0.3, t); });
    props.delete(fig);
    if (!calm) fx.star(me.x + side * 3 * s, me.y - 5 * s, 300);
    pulse(me, 'squash');
    Object.assign(p, { eyes: 'center' }); p[near] = 'side';
    await wait(300, g);
  } finally {
    if (calm) work.clear(); else work.letGo();
    for (const prop of [fig, tossed]) if (prop) props.delete(prop);
    if (isCurrent(g)) {
      Object.assign(me, { rot: 0, jump: 0, bob: 0 });
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center', legs: 'stand' });
      setShape(me, 'normal', 'front');
    }
  }
}

// Upside down? It tilts its own head, further, further ... and catches itself just in time.
async function tiltTooFar(g, side) {
  const me = g.me, p = me.pose, away = -side;
  let r = 0;
  for (const to of [0.15, 0.31]) { const from = r; await animate(190, g, t => { me.rot = away * lerp(from, to, easeInOut(t)); }); r = to; await wait(rand(150, 220), g); }
  await animate(260, g, t => { me.rot = away * lerp(0.31, 0.52, t); });
  await animate(820, g, t => {
    me.rot = away * (0.52 + 0.1 * t + 0.035 * Math.sin(t * 34));
    p.armL = 1.7 + Math.sin(t * 32); p.armR = 1.7 + Math.cos(t * 32); p.eyes = 'center';
    p.legs = Math.floor(t * 11) % 2 ? 'walkA' : 'walkB';
  });
  Object.assign(p, { legs: 'stand', armL: 'side', armR: 'side' });
  await animate(170, g, t => { me.rot = away * 0.62 * (1 - easeOut(t)); });
  me.rot = 0;
  pulse(me, 'squash');
  sweat(me);
  await wait(260, g);
}
// Something is off. It measures it with its hand out, from this side and from that.
async function measure(g, side, near) {
  const me = g.me, p = me.pose;
  await animate(150, g, t => { p[near] = 1.57 * t; });
  for (const k of [1, -1]) { const from = me.rot; await animate(170, g, t => { me.rot = lerp(from, side * k * 0.13, easeInOut(t)); }); p.eyes = 'closed'; await wait(90, g); p.eyes = side > 0 ? 'right' : 'left'; await wait(rand(180, 260), g); }
  const from = me.rot;
  await animate(140, g, t => { me.rot = from * (1 - t); });
  p[near] = 'side';
}

async function blinks(g, fig) {
  for (const ms of [120, 150, 120]) { fig.pose = fig.pose.eyes ? {} : { eyes: 'closed' }; await wait(ms, g); }
  fig.pose = {};
}
// The figure waves with the arm away from it.
async function waves(g, fig, side, times) {
  const arm = side > 0 ? 'armR' : 'armL';
  for (let k = 0; k < times; k++) { fig.pose = { [arm]: k % 2 ? 'hold' : 'up' }; await wait(115, g); }
}
const ENDS = {
  // It never knew.
  async blinks(g, fig, { near }) { g.me.pose[near] = 'side'; await wait(300, g); },
  // Did it ...? No. Then it's waving behind its back, and caught at it; so they both wave.
  async caught(g, fig, { near, there, side }) {
    const me = g.me, p = me.pose, mine = near === 'armR' ? 'armL' : 'armR';
    p[near] = 'side'; p.eyes = there;
    await wait(420, g);
    p.eyes = 'center';
    await wait(240, g);
    await waves(g, fig, side, 5);
    p.eyes = there; pulse(me, 'stretch');                    // (it stands there with its arm up)
    await wait(560, g);
    await animate(160, g, t => { p[mine] = 2.7 * t; });
    await Promise.all([waves(g, fig, side, 4), animate(460, g, t => { p[mine] = 2.55 + 0.35 * Math.sin(t * 20); })]);
    p[mine] = 'side'; fig.pose = {};
    await wait(100, g);
  },
  // It bows to it, out of politeness. The figure bows back.
  async bows(g, fig, { near, there }) {
    const me = g.me;
    me.pose[near] = 'side'; me.pose.eyes = there;
    await bob(g, 210);
    await wait(340, g);
    fig.low = 1; await wait(130, g); fig.low = 0;
    await wait(260, g);
    pulse(me, 'stretch');
    fx.star(me.x, me.y - 19 * me.s, 320);
    await wait(360, g);
  },
};

export default {
  label: 'Builds figure',
  size: 'small',
  async idle(g) { await likeness(g); },
};
