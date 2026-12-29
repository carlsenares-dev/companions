// The smell of fresh coffee (Mocha): two strands of scent twine up off the mug and drift across the
// screen to whoever's asleep, right under the nose. It sniffs, and it's awake, with a heart. With
// nobody asleep, the scent finds a friend who's free: over it comes, following its nose, takes a long
// sniff and hops for joy, and Mocha is quietly proud. Alone, the scent rises over the mug and Mocha
// enjoys it by itself.
//
// Waking and calling others is something together, so it's paced for the screen (gatherings).
// sniffed() is the visit itself, with both run tokens (Mocha's first), for the gallery.

import { modeOf } from '../modes.js';
import { bystander } from '../records.js';
import { clockNow } from '../clock.js';
import { env, may, wait, animate, tick, stoppable, clamp, lerp, rand, easeInOut } from '../core.js';
import { cast, setShape } from '../companion.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { travelTo } from '../travel.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { bezier } from './water.js';
import { recipient } from './recipient.js';
import { free, beside, sameSurface } from './company.js';
import { brim, brew, puffs, steamInks } from './mugparts.js';

const AGAIN = 4 * 60000;             // at most once in this long (ms) with others, at normal activity
const SPEED = 75;                    // how fast the scent drifts, its pixels per second
const TWINE = 2;                     // how far the strands swing either way, its pixels

// Under a companion's nose, in any look.
const noseOf = o => ({ x: o.x + (o.view === 'side' ? o.face * o.shape.bw * 0.3 * o.s : 0), y: o.bbox ? lerp(o.bbox.t, o.bbox.b, 0.5) : o.y - o.shape.bh * o.s / 2 });

// Two strands of scent along path(t) (screen points, live), shown from `from` to `to` (0..1, live).
function scentProp(me, path, length, low = false) {
  const scent = { kind: 'scent', owner: me, from: 0, to: 0, alpha: 1, drawFront(now) {
    const a = clamp(scent.from, 0, 1), b = clamp(scent.to, 0, 1);
    if (b - a < 0.005) return;
    const ctx = env.ctx, base = ctx.globalAlpha, s = me.s, n = Math.ceil(length() / s * 1.6), seen = new Set(), inks = [brew(me)[0], steamInks(me)[0]];
    if (low) {
      ctx.fillStyle = blendHex(inks[0], '#835847', 0.7);
      for (let i = Math.ceil(a * n); i <= b * n; i++) {
        const q = path(i / n), c = Math.round((q.x - me.x) / s), r = Math.round((q.y - me.y) / s);
        const key = c * 100003 + r;
        if (seen.has(key)) continue;
        seen.add(key);
        ctx.fillRect(Math.round(me.x) + c * s, Math.round(me.y) + r * s, s, s);
      }
      return;
    }
    for (let i = Math.floor(a * n); i <= b * n; i++) {
      const t = i / n, p = path(t), q = path(Math.min(1, t + 0.01)), o = path(Math.max(0, t - 0.01)), len = Math.hypot(q.x - o.x, q.y - o.y) || 1;
      const thin = Math.min(1, (t - a) * n / 8 + 0.15, (b - t) * n / 8 + 0.15);
      [1, -1].forEach((way, k) => {
        const off = way * TWINE * Math.sin(i * 0.28 - now / 260) * Math.min(1, thin * 1.4);
        const c = Math.round((p.x - (q.y - o.y) / len * off * s) / s), r = Math.round((p.y + (q.x - o.x) / len * off * s) / s), key = c * 100003 + r;
        if (seen.has(key)) return;
        seen.add(key);
        ctx.globalAlpha = base * 0.8 * Math.ceil(thin * 4) / 4;
        ctx.fillStyle = inks[k];
        ctx.fillRect(c * s, r * s, s, s);
      });
    }
    ctx.globalAlpha = base;
  } };
  props.add(scent);
  return scent;
}

// From the mug up and over to under someone's nose.
function scentTo(me, o) {
  const path = t => {
    const a = brim(me), n = noseOf(o), up = 14 * me.s, dir = Math.sign(n.x - a.x) || 1;
    return bezier(a, { x: a.x + dir * 6 * me.s, y: a.y - up }, { x: lerp(a.x, n.x, 0.75), y: Math.min(a.y, n.y) - up }, n, t);
  };
  const far = () => { const a = brim(me), n = noseOf(o); return Math.hypot(n.x - a.x, n.y - a.y) + 16 * me.s; };
  const scent = scentProp(me, path, far);
  scent.ms = clamp(far() / (SPEED * me.s) * 1000, 700, 3200);
  return scent;
}

// Little sniffs of it going up someone's nose.
function sniffs(me, o) {
  const at = noseOf(o), c = brew(me)[0];
  for (let i = 0; i < 4; i++) fx.emit({ kind: 'square', x: at.x + rand(-4, 4) * me.s, y: at.y + rand(1, 4) * me.s, vx: 0, vy: -rand(4, 8) * me.s, life: rand(300, 500), size: 0.8, color: c, shrink: true, fade: 0.8 });
}

// The scent finds a sleeper, and it wakes.
export async function wakes(g, o) {
  if (!bystander(o, 'wake')) return;
  const here = recipient(o);
  if (!here() || !o.sleeping) return;
  g = stoppable(g, () => !here() || !bystander(o, 'wake'));
  const me = g.me, p = me.pose;
  p.eyes = o.x > me.x ? 'right' : 'left';
  const scent = scentTo(me, o);
  try {
    await animate(scent.ms, g, t => { scent.to = t; });
    for (let k = 0; k < 3 && o.sleeping; k++) { sniffs(me, o); await wait(420, g); }
    if (o.sleeping && o.alpha > 0 && bystander(o, 'wake')) o.wakeRequest ||= modeOf(o) ? 'noise' : true;
    await animate(500, g, t => { scent.from = t; });
    for (const t0 = clockNow(); o.sleeping && clockNow() - t0 < 3000;) await tick(g);
    if (!o.sleeping && o.alpha > 0) {
      fx.heart(o.x, (o.bbox ? o.bbox.t : o.y - o.shape.bh * o.s) - 3 * o.s, o.s);
      p.eyes = 'closed';
      puffs(me, 5);
      await wait(900, g);
    }
  } finally { props.delete(scent); p.eyes = 'center'; }
}

// A friend follows its nose over for a sniff.
export async function sniffed(g, gO) {
  const me = g.me, o = gO.me, p = me.pose;
  standHere(me); standHere(o);
  if (!me.anchor) return;
  const side = Math.sign(o.x - me.x) || 1, scent = scentTo(me, o);
  try {
    p.eyes = side > 0 ? 'right' : 'left';
    await animate(scent.ms, g, t => { scent.to = t; });
    o.pose.eyes = 'wide';
    sniffs(me, o);
    await wait(500, g);
    o.pose.eyes = 'closed';
    sniffs(me, o);
    await wait(600, g);
    await travelTo(beside(me, side), gO);
    if (!sameSurface(me, o)) return;
    o.pose.eyes = 'closed'; p.eyes = 'center';
    for (let k = 0; k < 2; k++) { sniffs(me, o); await wait(450, g); }
    await animate(350, g, t => { scent.from = t; });
    p.eyes = 'closed';
    puffs(me, 4);
    fx.heart(o.x, (o.bbox ? o.bbox.t : o.y - o.shape.bh * o.s) - 3 * o.s, o.s);
    o.pose.eyes = 'center';
    await happyHop(gO, 2);
    await wait(300, g);
  } finally { props.delete(scent); p.eyes = 'center'; o.pose.eyes = 'center'; }
}

// Alone: it rises in a lazy S over the mug, and Mocha breathes it in.
async function forItself(g) {
  const me = g.me, p = me.pose, s = me.s;
  const path = t => { const a = brim(me); return { x: a.x + Math.sin(t * Math.PI * 1.6) * 7 * t * s, y: a.y - 20 * t * s }; };
  const scent = scentProp(me, path, () => 28 * s);
  try {
    p.eyes = 'up';
    await animate(1500, g, t => { scent.to = t; });
    p.eyes = 'closed';
    await wait(900, g);
    await animate(1100, g, t => { scent.from = t; });
    await wait(250, g);
  } finally { props.delete(scent); p.eyes = 'center'; }
}

// A low curl of scent rises while Mocha savors it with its eyes closed.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const { eyes, pace } = p;
  if (!me.anchor) return;
  const path = t => {
    const a = brim(me), s = me.s;
    return { x: a.x + 3 * s * Math.sin(t * Math.PI * 1.7), y: a.y - (1 + 8 * t) * s };
  };
  const curl = scentProp(me, path, () => 16 * me.s, true);
  curl.alpha = 0;
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'up'; p.pace = 0;
    await animate(2350, g, t => { curl.to = easeInOut(t); curl.alpha = Math.min(1, t * 1.7); });
    p.eyes = 'closed';
    await wait(2350, g);
    await animate(2200, g, t => { curl.from = easeInOut(t); curl.alpha = 1 - t; });
  } finally {
    props.delete(curl);
    Object.assign(p, { eyes, pace });
  }
}

export default {
  label: 'Coffee smell',
  size: ['small', 'big'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.aromaAt ?? -Infinity) > AGAIN * gatherings().wait;
    const near = (a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y);
    const asleep = due && cast.filter(o => o !== me && o.sleeping && o.alpha > 0.5 && !o.atHome && bystander(o, 'wake')).sort(near)[0];
    standHere(me);
    setShape(me, 'normal', 'front');
    if (due) {
      if (asleep && !may(g, 'big', [asleep])) return quiet(g);
      if (asleep) { me.aromaAt = clockNow(); await wakes(g, asleep); return; }
      const friend = cast.filter(o => free(me, o)).sort(near)[0];
      if (friend && hooks.playWith?.(me, [friend], ([a, b]) => sniffed(a, b))) { me.aromaAt = clockNow(); return; }
    }
    await forItself(g);
  },
};
