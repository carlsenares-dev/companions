// The seesaw (Gopher), its way to somewhere far, up, down or across. A mound of earth, a plank over it, and it stands
// on the low end. Out of it hops another one, onto the other end: now it's level, and they look at each other. That
// needs one more. The third jumps down onto the second, and Gopher flies, round and round, to where it wants to be.
// The two that stay behind cheer, and are gone.
//
// All of that stands on the surface it leaves, inside its ends. Where there's no room for a seesaw it burrows.

import { may, env, tick, wait, animate, clamp, lerp, easeInOut, easeOut, isCurrent } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, spotPoint, spotScale } from '../companion.js';
import { ability } from '../abilities.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { moundOf, crumbs } from './burrow.js';
import { drawTurned } from './weapons.js';
import { folkOf, leapTo, POP } from './gopherfolk.js';
import { onSpot, placeOn, settingOff } from './footing.js';

const ARM = 13;                  // from the middle of the plank to where each of them stands on it (its pixels)
const HALF = 17;                 // half the plank
const HIGH = 4;                  // how high its middle is over the ground
const TILT = Math.asin((HIGH - 1) / HALF);      // as far as it goes: one end on the ground
const DUST = ['#E9E2D8', '#D8CFC2'];
const PLANK = Array.from({ length: HALF * 2 }, (_, i) => [[i - HALF, -1, i % 7 === 3 ? '#B98650' : '#D7A469'], [i - HALF, 0, i % 7 === 3 ? '#8A5A32' : '#A8743F']]).flat();

// Where the middle of the seesaw goes, on the surface it leaves: `dir` the way it flies. It stands on the end nearer to
// its goal, so nobody is in its way, or on the other one where that has no room; null for none.
function roomOn(me, q, base, dir) {
  if (!q || q.at || base?.kind === 'text' || base?.kind === 'chair') return null;
  const s = me.s, lo = Math.max(q.x1, 0) + (HALF + 1) * s, hi = Math.min(q.x2, env.W) - (HALF + 1) * s;
  if (lo > hi) return null;
  // (It can hop a bit to the side for it.)
  for (const side of [dir, -dir]) { const x = me.x - side * ARM * s, at = clamp(x, lo, hi); if (Math.abs(at - x) < 14 * s) return { x: at, side }; }
  return null;
}

export default {
  label: 'Seesaw',
  size: 'medium',
  async travel(spot, g, start) {
    const me = g.me, s = me.s, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - me.x) || 1, place = roomOn(me, start?.geom(), start, dir);
    if (!place || !may(g, 'big')) { await ability('burrow').travel(spot, g, start); return; }
    const { side } = place, dx = place.x - start.geom().x1;       // it stands at its `side` of the middle
    let tilt = 0, up = 0, gone = false;
    // The middle on the ground, where the surface is now (null when it's gone).
    const mid = () => { const q = start.geom(); return q ? { x: q.x1 + dx, y: q.y } : null; };
    // Where it stands itself: at its end of the plank once it's up there.
    const stood = placeOn(start, me.x, me.y), stands = () => { const m = riders.has(me) && mid(); return m ? { x: m.x + side * ARM * s, y: m.y } : stood(); };
    // How high the plank is at x pixels from its middle, over the ground.
    const plankAt = x => (HIGH + 1) * up - Math.sin(tilt) * x;
    const mound = moundOf(me), folk = folkOf(g, { at: mid });
    Object.assign(mound, { rows: 4 });
    const plank = { kind: 'seesaw', owner: me, alpha: 1, drawFront(now) {
      const m = mid();
      mound.w = m && !gone ? 9 * up : 0;
      if (!m || gone || up <= 0) return;
      mound.x = m.x; mound.y = m.y;
      drawTurned(PLANK, m.x + s / 2, m.y - (HIGH + 0.5) * up * s, s, tilt, null, now);
    } };
    props.add(plank);
    // Down on its side: sin(tilt) * side > 0.
    const low = TILT * side;
    const riders = new Set();                            // who goes up and down with the plank: { f } or it (me)
    const seated = () => {
      const m = mid();
      if (!m) return;
      for (const r of riders) {
        if (r === me) Object.assign(me, stands(), { jump: plankAt(side * ARM) * s });
        else r.up = plankAt(r.x);
      }
    };
    try {
      let two = null, three = null;
      await settingOff(g, start, stands, async g => {
        // Earth, a plank, and up on it.
        setShape(me, 'normal', 'front');
        p.eyes = side < 0 ? 'right' : 'left';
        crumbs(mid().x, mid().y, s, 8, 0.8);
        tilt = low;
        await animate(260, g, t => { up = easeOut(t); });
        await animate(280, g, t => { const m = mid(); if (m) me.x = lerp(stood().x, m.x + side * ARM * s, t); me.jump = (plankAt(side * ARM) * t + 4 * 4 * t * (1 - t)) * s; });
        riders.add(me); seated();
        // One more of it hops off it, onto the other end.
        two = folk.add({ x: side * ARM, up: plankAt(side * ARM), on: false });
        folk.pop(two);
        two.c.pose.eyes = side > 0 ? 'left' : 'right';
        const goal = { x: -side * ARM, up: 2 * (HIGH + 1) - plankAt(side * ARM) };
        await leapTo(g, two, goal, { high: 9, ms: 460 });
        two.c.pose.eyes = side < 0 ? 'left' : 'right';
        riders.add(two);
        // Level. That's one too few.
        await animate(520, g, t => { tilt = low * (1 - easeInOut(Math.min(1, t * 1.6))) + low * 0.25 * Math.sin(t * Math.PI * 3) * (1 - t); seated(); });
        await animate(420, g, seated);
        p.eyes = two.c.pose.eyes = 'up';
        await animate(260, g, seated);
        // Here it comes, from above.
        three = folk.add({ x: -side * ARM, up: 62, eyes: 'down', on: true });
        Object.assign(three.c.pose, { armL: 'up', armR: 'up', legs: 'spread' });
        await animate(430, g, t => { three.up = lerp(62, plankAt(-side * ARM) + 12, t * t); seated(); });
      });
      // Off!
      p.eyes = 'wide'; two.c.pose.eyes = 'closed';
      riders.delete(me);
      const a = { x: me.x, y: me.y - me.jump }, s1 = spotScale(me, spot);
      fx.burst(a.x, a.y, s, DUST, 9, 9, 0, 340);
      for (let i = 0; i < 5; i++) fx.emit({ kind: 'square', x: a.x + (i - 2) * 2.4 * s, y: a.y - 2 * s, vx: 0, vy: -(30 + i % 2 * 16) * s, g: 20 * s, life: 300, size: 0.5, color: '#CFE8F2', fade: 1 });
      Object.assign(p, { legs: 'kick', armL: 'up', armR: 'up' });
      setShape(two.c, 'squash');
      me.rotAround = 'center'; me.jump = 0;
      end = spotPoint(me, spot) || end;
      const far = Math.hypot(end.x - a.x, end.y - a.y), turns = clamp(Math.round(far / (110 * s)), 1, 3), ms = clamp(far / s * 5, 760, 1500);
      const rest = left(g, folk, two, three, () => { gone = true; });
      rest.catch(() => { gone = true; });
      const t0 = clockNow();
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        // Down with a bang on the other end.
        const k = clamp((clockNow() - t0) / 110, 0, 1);
        tilt = lerp(0, -low, k); seated(); three.up = onTop(two, three);
        // An arc, quicker down than up.
        const top = Math.min(a.y, end.y) - clamp(far * 0.18, 12 * s, 34 * s), u = Math.sqrt(a.y - top), d = Math.sqrt(end.y - top), v = t * (u + d) - u;
        me.x = lerp(a.x, end.x, t); me.y = top + v * v; me.s = Math.round(lerp(s, s1, clamp((t - 0.3) / 0.4, 0, 1)));
        me.rot = dir * turns * 2 * Math.PI * easeInOut(clamp(t / 0.9, 0, 1));
        if (t > 0.55) p.legs = 'spread';
      });
      Object.assign(me, { x: end.x, y: end.y, s: s1, rot: 0, rotAround: 'feet' });
      Object.assign(p, { legs: 'stand', eyes: 'closed' });
      fx.burst(me.x, me.y, me.s, DUST, 8, 6, 0, 340);
      setShape(me, 'squash');
      const there = onSpot(g, spot);
      await wait(160, there);
      setShape(me, 'normal');
      // There! It waves to them.
      p.eyes = dir > 0 ? 'left' : 'right'; p.armL = 'side'; p.armR = 'up';
      await wait(420, there);
      while (!gone) await tick(there);
      await rest;
    } finally {
      folk.done();
      props.delete(plank); props.delete(mound);
      if (isCurrent(g)) { Object.assign(me, { rot: 0, jump: 0, rotAround: 'feet' }); Object.assign(p, { eyes: 'center', legs: 'stand', armL: 'side', armR: 'side' }); setShape(me, 'normal', 'front'); }
    }
  },
};

// How high the third is, on the second's head.
const onTop = (two, three) => two.up + (two.c.shape.bh + two.c.shape.leg) + (three.hop || 0);

// The two that stay watch it fly, cheer, and are gone, the third first.
async function left(g, folk, two, three, over) {
  await wait(260, g);
  setShape(two.c, 'normal');
  two.c.pose.eyes = three.c.pose.eyes = 'up';
  Object.assign(three.c.pose, { legs: 'stand' });
  await wait(420, g);
  two.c.pose.armL = two.c.pose.armR = 'up';
  two.c.pose.eyes = three.c.pose.eyes = 'closed';
  const t0 = clockNow();
  // (The one on top hops, the one below only has its arms free for that.)
  three.c.pose.armL = three.c.pose.armR = 'up';
  while (clockNow() - t0 < 460) { three.hop = 3.5 * Math.abs(Math.sin((clockNow() - t0) / 460 * Math.PI * 2)); three.up = onTop(two, three); await tick(g); }
  folk.pop(three, false);
  await wait(130, g);
  folk.pop(two, false);
  await wait(90, g);
  fx.burst(two.c.x, two.c.y - 2 * two.c.s, two.c.s, POP, 6, 6, 0, 260);
  over();
}
