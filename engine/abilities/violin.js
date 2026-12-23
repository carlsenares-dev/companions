// Sherlock Holmes plays the violin, at any hour, and not for others. The notes are so bad that they don't float: they drop to
// the ground and lie there. A friend beside him stands it as long as he can. Then, all of a sudden, one that is
// beautiful. And then the string goes.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. concert() is the
// scene with every run token, his own first (alone too), for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, pick, lerp, clamp, easeOut, easeInOut, isCurrent } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import { sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { drawTurned, EMPTY } from './weapons.js';

const AGAIN = 7 * 60000;         // for a friend at most once in this long (ms), at normal activity, whichever of its moves it was
const NEAR = 60;                 // how far off one may stand to have to listen (his pixels)
const WOOD = { r: '#7E2F1C', R: '#D8602A', o: '#F5A35E', k: '#2E1C16', w: '#F4E4C8', h: '#5B3A22' };
// Standing on its end, (0, 0) the middle of the bridge.
const VIOLIN = sprite(`
..h.h..
...h...
..h.h..
...k...
...k...
...k...
...k...
.oRkRr.
oRRkRRr
oRRkRRr
.oRkRr.
..RkR..
.oRkRr.
oRkRkRr
oRwwwRr
oRkRkRr
oRRkRRr
.oRRRr.`, WOOD, -3, -14);
const BAD = ['#4A3A63', '#7A2F48', '#37532F', '#6B4A1E'], FINE = ['#F2B632', '#E5709A', '#5AA9E6'];
const LEAN = 0.5;                // how far its neck leans, past his ear

// The violin across his knee, and its bow (that's how he plays it when he thinks): slide is how far the bow has gone over
// the strings (-1 to 1), broken: a string hangs off it.
function violin(me) {
  const o = { kind: 'violin', owner: me, slide: 0, broken: 0, alpha: 1 };
  o.bridge = () => ({ x: me.x + 1.5 * me.s, y: me.y - me.jump + me.bob - 5 * me.s });
  o.drawFront = now => {
    const s = me.s, ctx = env.ctx, b = o.bridge();
    drawTurned(VIOLIN, b.x, b.y, s, LEAN, null, now);
    // The bow, from side to side over the strings.
    ctx.save();
    ctx.translate(b.x, b.y - 1.5 * s); ctx.rotate(0.16);
    ctx.fillStyle = WOOD.w; ctx.fillRect((-8.5 + 4 * o.slide) * s, 0, 16 * s, 0.6 * s);
    ctx.fillStyle = WOOD.h; ctx.fillRect((-9 + 4 * o.slide) * s, -1.1 * s, 17 * s, 0.7 * s);
    ctx.fillRect((-9 + 4 * o.slide) * s, -1.1 * s, 1.4 * s, 1.9 * s); ctx.fillRect((7 + 4 * o.slide) * s, -1.1 * s, s, 1.7 * s);
    ctx.restore();
    if (o.broken > 0) {
      const top = { x: b.x + Math.sin(LEAN) * 13 * s, y: b.y - Math.cos(LEAN) * 13 * s };
      ctx.save(); ctx.strokeStyle = WOOD.k; ctx.lineWidth = Math.max(1, s * 0.35); ctx.beginPath(); ctx.moveTo(top.x, top.y);
      for (let k = 1; k <= 18; k++) { const c = k * 0.8 + o.broken * 2, r = (1 + k * 0.09) * s; ctx.lineTo(top.x + (1.5 + k * 0.4) * s + Math.cos(c) * r, top.y + Math.sin(c) * r + k * 0.12 * s); }
      ctx.stroke(); ctx.restore();
    }
  };
  props.add(o);
  return o;
}

// The notes that fall: each comes off the strings, drops, bounces once and lies there on its side.
function heap(me) {
  const o = { kind: 'badnotes', owner: me, list: [], alpha: 1 }, base = baseOf(me.anchor), q0 = base.geom();
  o.add = (x, y) => { const vx = rand(9, 30) * (Math.random() < 0.4 ? -1 : 1); o.list.push({ dx: x - q0.x1, up: (me.y - y) / me.s, vx, art: pick(NOTES), color: pick(BAD), t0: clockNow(), side: Math.random() < 0.5 ? 1 : -1 }); };
  o.drawFront = now => {
    const q = base.geom(), s = me.s, u = Math.max(1, Math.round(s * 0.7));
    if (!q) return;
    const ctx = env.ctx; ctx.save(); ctx.globalAlpha *= o.alpha;
    for (const n of o.list) {
      // Up a little, down, once more up, and flat.
      const t = (now - n.t0) / 1000, V = 8, G = 95, t1 = (V + Math.sqrt(V * V + 2 * G * n.up)) / G, t2 = 0.26;
      const h = t < t1 ? n.up + V * t - G * t * t / 2 : t < t1 + t2 ? 3 * 4 * ((t - t1) / t2) * (1 - (t - t1) / t2) : 0, k = Math.min(t, t1 + t2);
      const x = clamp(q.x1 + n.dx + n.vx * k * s, q.x1 + 2 * s, q.x2 - 2 * s), a = n.side * (t < t1 ? 0.3 * t : lerp(0.3, 1.1, clamp((t - t1) / t2, 0, 1)));
      drawTurned(n.art.map(([c, r]) => [c, r, n.color]), x, q.y - h * s - 2 * u, u, a, null, now);
    }
    ctx.restore();
  };
  props.add(o);
  return o;
}

export async function concert([g, fF]) {
  const me = g.me, F = fF?.me, p = me.pose, s = me.s;
  standHere(me); if (F) standHere(F);
  if (!me.anchor || (F && !F.anchor)) return;
  const side = F ? Math.sign(F.x - me.x) || 1 : 1;
  let v = null, notes = null, flat = 0;
  const faint = async (to, ms) => { if (!F) { await wait(ms, g); return; } const a = flat; F.rotAround = 'feet'; await animate(ms, g, t => { flat = lerp(a, to, t * t); F.rot = side * flat * 1.5; F.jump = flat * F.shapes.normal.bw * F.s * 0.35; }); };
  // One stroke of the bow, and what comes of it.
  const stroke = async (to, ms, n = 2) => {
    const a = v.slide, t0 = v.bridge();
    for (let k = 0; k < n; k++) notes.add(t0.x + rand(0, 4) * s, t0.y - 2 * s);
    if (F && flat < 0.1) F.pose.eyes = 'closed';
    await animate(ms, g, t => {
      v.slide = lerp(a, to, t); p.armL = 0.7 - 0.25 * v.slide;
      me.rot = 0.05 * v.slide + 0.012 * Math.sin(clockNow() / 24);
      if (F && flat < 0.1) F.rot = 0.05 * Math.sin(clockNow() / 26);
    });
    if (F && flat < 0.1) F.rot = 0;
  };
  try {
    setShape(me, 'normal', 'front');
    Object.assign(p, { grip: EMPTY, armR: 2.0, armL: 0.75, armsFront: true });
    v = violin(me); notes = heap(me);
    p.eyes = 'center'; await wait(450, g);
    p.eyes = 'closed'; me.rotAround = 'feet';
    if (F) F.pose.eyes = side > 0 ? 'left' : 'right';
    await wait(400, g);
    for (const [to, ms, n] of [[1, 420, 2], [-1, 560, 3], [0.4, 220, 1], [-0.6, 220, 1], [1, 700, 3]]) { await stroke(to, ms, n); await wait(70, g); }
    if (F) { F.pose.eyes = 'wide'; }
    await wait(300, g);
    for (const [to, ms, n] of [[-1, 300, 2], [1, 260, 2], [-1, 240, 2], [1, 900, 4]]) await stroke(to, ms, n);
    if (F) { F.pose.eyes = 'closed'; await faint(1, 480); fx.puff(F.x + side * 5 * F.s, F.y, F.s); }
    await wait(500, g);
    // And now.
    p.eyes = 'closed';
    let next = 0;
    const lift = F ? faintUp(fF, () => flat, v => { flat = v; }, side) : null;
    lift?.catch(() => {});
    await animate(2300, g, t => {
      v.slide = lerp(1, -1, easeInOut(t)); p.armL = 0.7 - 0.25 * v.slide; me.rot = 0.05 * Math.sin(t * Math.PI * 2);
      if (clockNow() > next) {
        next = clockNow() + 330; const b = v.bridge();
        fx.emit({ kind: 'sprite', art: pick(NOTES).map(([c, r]) => [c, r, pick(FINE)]), x: b.x + rand(0, 6) * s, y: b.y - 3 * s, vx: rand(-1, 5) * s, vy: -7 * s, life: 1500, scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
        fx.star(b.x + rand(-6, 12) * s, b.y - rand(4, 14) * s, 520);
      }
    });
    await lift;
    if (F) { F.pose.eyes = side > 0 ? 'left' : 'right'; fx.heart(F.x, F.y - (F.shape.bh + F.shape.leg + 2) * F.s, F.s); }
    p.eyes = 'center';
    await wait(420, g);
    // Ping.
    p.eyes = 'closed';
    await animate(140, g, t => { v.slide = lerp(-1, 0.6, easeOut(t)); p.armL = 0.7 - 0.25 * v.slide; });
    v.broken = 0.01;
    for (let k = 0; k < 4; k++) notes.add(v.bridge().x + rand(0, 6) * s, v.bridge().y - 3 * s);
    p.eyes = 'wide'; pulse(me, 'stretch');
    if (F) { F.pose.eyes = 'wide'; pulse(F, 'stretch'); }
    animate(700, g, t => { v.broken = 0.01 + (1 - t) * Math.sin(t * 30) * 0.4; }).catch(() => {});
    await wait(650, g);
    if (F) { F.pose.eyes = 'closed'; await faint(1, 380); fx.puff(F.x + side * 5 * F.s, F.y, F.s); }
    await wait(500, g);
    p.eyes = 'right'; await wait(450, g); p.eyes = 'center';
    await say(g, 'The violin is out of tune.', 1300);
    animate(500, g, t => { notes.alpha = 1 - t; }).catch(() => {});
    await wait(500, g);
    if (F) await faintUp(fF, () => flat, v => { flat = v; }, side, 500);
  } finally {
    for (const o of [v, notes]) if (o) props.delete(o);
    if (isCurrent(g)) { me.rot = 0; Object.assign(p, { grip: null, armR: 'side', armL: 'side', armsFront: false, eyes: 'center' }); }
    if (F && isCurrent(fF)) { F.rot = 0; F.jump = 0; F.pose.eyes = 'center'; }
  }
}
// The friend gets up again.
async function faintUp(fF, get, set, side, ms = 1300) {
  const F = fF.me, a = get();
  await wait(ms > 600 ? 500 : 0, fF);
  F.pose.eyes = 'center';
  await animate(ms, fF, t => { const f = a * (1 - easeInOut(t)); set(f); F.rot = side * f * 1.5; F.jump = f * F.shapes.normal.bw * F.s * 0.35; });
  F.rot = 0; F.jump = 0;
}

export default {
  label: 'Plays the violin',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor || !baseOf(me.anchor).geom()) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait;
    const F = due && cast.filter(o => free(me, o) && sameSurface(me, o) && Math.abs(o.x - me.x) < NEAR * me.s && Math.abs(o.x - me.x) > 17 * me.s).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0];
    if (F && hooks.playWith?.(me, [F], concert)) { me.metAt = clockNow(); return; }     // together from here
    await concert([g]);
  },
};
