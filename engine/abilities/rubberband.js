// Rubber-banding, the way Lag gets about, as in a game with a bad connection: a faint copy of it is
// always on time and strolls ahead, smoothly, and Lag itself comes after it at four pictures a
// second, falling further and further behind. Every few steps it gets stuck with one leg in the air,
// goes to coarse squares under a little loading ring while the copy walks on, and jumps to where it
// should have been; or it runs ahead of itself and is pulled back. The copy is there first, and
// looks round for it. (The copy has to be seen beside it all the way: a stutter with nothing smooth
// next to it looks like a slow computer, not like Lag.) For a far trip the copy leaps over at once and waits there, and Lag
// comes after it in a few jumps along the same arc, now and then back into the middle of it once
// more. Small hops go the same way, only a few pictures of them.
//
// It never leaves its way: every place it shows up at is one the copy goes through, between where it
// started and where it's going, and it ends exactly there.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, lerp, chance } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { arcHeight } from './bounce.js';
import { stick, unstick, upToDate, onTime, leftBehind, FAINT } from './lagparts.js';

const PICTURE = 250;             // ms from one picture of its walk to the next
const SPEED = 12;                // its pixels a second
const STUCK = [650, 950];        // how long it's stuck for on a walk
const BEHIND = 700;              // how late it is at most, ms, and how much later with every picture
const LATER = 130;
const DUST = ['#EDE7DF', '#D8CFC2'];
const strideOf = (me, d) => d / (1.7 * me.s);

// What goes wrong on a walk of `len` of its pixels, and how far along each: 'stuck', or now and then
// 'ahead' (it runs ahead and is pulled back), never first. Short walks only stutter.
function hitches(len, hurry) {
  const list = [];
  if (hurry) return list;
  for (let at = 8 + 5 * Math.random(); at < len - 5; at += 24 + 11 * Math.random()) {
    list.push({ kind: list.length && list.at(-1).kind === 'stuck' && chance(0.4) ? 'ahead' : 'stuck', at });
  }
  return list;
}

const thud = me => fx.burst(me.x, me.y - me.s * 0.5, me.s, DUST, 5, 5, 0, 280);

export default {
  label: 'Lags behind',
  size: 'big',

  async walk(ledge, toX, g, { stayTurned = false } = {}) {
    const me = g.me, p = me.pose, s = me.s;
    let geo = ledge.geom();
    if (!geo) return false;
    const from = me.x - geo.x1, goal = toX - geo.x1, dir = Math.sign(goal - from), len = Math.abs(goal - from);
    if (!dir) return true;
    const quick = (me.hurry ? 2 : 1) * (me.design.moves?.pace ?? 1), speed = SPEED * s * quick / 1000, picture = PICTURE / quick;
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    const t0 = clockNow(), onTheWay = now => clamp((now - t0) * speed, 0, len);   // where it should be
    const wrong = hitches(len / s, me.hurry);
    let shown = 0, next = t0, behind = 0, until = 0, ring = null, ahead = false;
    const show = d => { shown = d; p.stride = strideOf(me, d); };
    const copy = onTime(me, now => {
      const d = onTheWay(now), q = ledge.geom();
      if (!q || Math.abs(d - shown) <= s) return null;
      const waits = now - t0 - len / speed;                  // there already: where is it?
      return { x: q.x1 + from + dir * d, y: q.y, face: waits > 200 ? -dir : dir, pose: { legs: waits < 0 ? 'walk' : 'stand', stride: strideOf(me, d) } };
    }), trail = leftBehind(me);
    p.legs = 'walk'; p.eyes = 'center';
    try {
      for (;;) {
        await tick(g);
        geo = ledge.geom();
        if (!geo) return false;
        const now = clockNow(), d = onTheWay(now);
        if (ring) {
          if (now >= until) {                                // it's back: at once to where it should have been
            const was = ring; ring = null;
            trail.leave();
            show(d); behind = 0;
            me.x = geo.x1 + from + dir * shown; me.y = geo.y;
            thud(me); pulse(me, 'sideSquash');
            await unstick(g, was);
            next = clockNow() + picture;
          }
        } else if (ahead && now >= next) {                   // pulled back to where it is
          ahead = false;
          trail.leave();
          show(d); behind = 0; p.eyes = 'wide';
          pulse(me, 'sideSquash');
          next = now + 2 * picture;
        } else if (now >= next) {
          next = now + picture;
          behind = Math.min(BEHIND / quick, behind + LATER / quick);
          const late = Math.max(shown, onTheWay(now - behind));
          p.eyes = 'center';
          if (wrong.length && late >= wrong[0].at * s) {
            if (wrong.shift().kind === 'stuck') {
              show(late);
              p.stride = Math.PI / 2;                        // one leg in the air
              ring = stick(g);
              until = now + lerp(...STUCK, Math.random());
            } else {
              ahead = true;
              trail.leave();
              show(Math.min(len, d + 8 * s));
              next = now + 1.4 * picture;
            }
          } else show(late);
        }
        me.x = geo.x1 + from + dir * shown; me.y = geo.y;
        if (shown >= len && d >= len && !ring && !ahead) break;
      }
      Object.assign(p, { variant: null, eyes: 'center', legs: 'stand', stride: 0 });
      if (!stayTurned) { setShape(me, 'normal', 'front'); await wait(160, g); }
      return true;
    } finally {
      props.delete(copy);
      props.delete(trail);
      if (ring) props.delete(ring);
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },

  // A small jump: the copy hops, and it shows up at a few places of the same hop.
  async hop(target, g, toScale = g.me.s) {
    const me = g.me, p = me.pose, x0 = me.x, y0 = me.y, s0 = me.s;
    let end = target();
    if (!end) return false;
    const dist = Math.hypot(end.x - x0, end.y - y0), dir = Math.abs(end.x - x0) > 2 * s0 ? Math.sign(end.x - x0) : 0;
    if (dir) setShape(me, 'side', 'side', dir);
    pulse(me, 'squash'); await wait(100, g);
    const height = arcHeight(end.y - y0, clamp(dist * 0.4, 4 * s0, 12 * s0)), ms = clamp(dist * 1.5, 420, 760);
    const n = Math.round(ms / 125), t0 = clockNow();
    const at = t => ({ x: lerp(x0, end.x, t), y: lerp(y0, end.y, t), up: 4 * height * t * (1 - t) });
    const copy = onTime(me, now => {
      const q = at(Math.min(1, (now - t0) / ms));
      return { x: q.x, y: q.y - q.up, s: s0, pose: { legs: 'walkB' } };
    });
    p.legs = 'walkB';
    try {
      await animate(ms, g, t => {
        end = target() || end;
        const k = t >= 1 ? 1 : Math.floor(t * n) / n, q = at(k);
        me.x = q.x; me.y = q.y; me.jump = q.up;
        me.s = k > 0.5 ? toScale : s0;
      });
    } finally { props.delete(copy); }
    Object.assign(me, { x: end.x, y: end.y, jump: 0, s: toScale });
    p.legs = 'stand';
    pulse(me, dir ? 'sideSquash' : 'squash'); await wait(110, g);
    if (dir) setShape(me, 'normal', 'front');
    return true;
  },

  async travel(spot, g) {
    const me = g.me, p = me.pose, s = me.s, x0 = me.x, y0 = me.y;
    let end = spotPoint(me, spot);
    if (!end) return;
    const dir = Math.sign(end.x - x0) || 1, dist = Math.hypot(end.x - x0, end.y - y0), toScale = spotScale(me, spot);
    const height = arcHeight(end.y - y0, clamp(dist * 0.12, 8 * s, 16 * s)), ms = clamp(dist / (55 * s), 0.7, 1.5) * 1000;
    const at = t => ({ x: lerp(x0, end.x, t), y: lerp(y0, end.y, t) - 4 * height * t * (1 - t) });
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    pulse(me, 'sideSquash');
    await wait(120, g);
    // Off the copy goes, and there it stays, stuck.
    const t0 = clockNow(), trail = leftBehind(me);
    let ring = stick(g), here = false, alpha = FAINT;
    const copy = onTime(me, now => {
      const t = Math.min(1, (now - t0) / ms), q = at(t), waits = t >= 1;
      return here ? null : { x: q.x, y: q.y, s: t < 0.5 ? s : toScale, alpha, face: waits && Math.floor((now - t0 - ms) / 260) > 0 ? -dir : dir, pose: { legs: waits ? 'stand' : 'walkB' } };
    });
    const place = t => {
      trail.leave();
      const q = at(t);
      Object.assign(me, { x: q.x, y: q.y, s: t < 0.5 ? s : toScale });
    };
    p.legs = 'walkB';
    try {
      // The copy leaps over, lands, and looks back for it.
      await animate(ms + 620, g, () => { end = spotPoint(me, spot) || end; });
      // After it, in a few jumps along the same way.
      await unstick(g, ring); ring = null;
      for (const t of [0.22, 0.5, 0.78]) { place(t); await wait(115, g); }
      place(1); here = true;
      thud(me); pulse(me, 'sideSquash');
      await wait(260, g);
      if (chance(0.5)) {                                     // no: back in the middle of it, and down once more
        p.eyes = 'wide';
        place(0.62); ring = stick(g);
        await wait(420, g);
        await unstick(g, ring); ring = null;
        place(1);
        thud(me); pulse(me, 'sideSquash');
        await wait(200, g);
      }
    } finally {
      props.delete(copy);
      if (ring) props.delete(ring);
      Object.assign(p, { variant: null, eyes: 'center', legs: 'stand' });
    }
    end = spotPoint(me, spot) || end;
    Object.assign(me, { x: end.x, y: end.y, s: toScale });
    upToDate(me);
    setShape(me, 'normal', 'front');
    await wait(220, g);
    props.delete(trail);
  },
};
