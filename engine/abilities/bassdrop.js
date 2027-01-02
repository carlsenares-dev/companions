// A bass drop, Spotify's way with a pest: headphones on, it turns to it and builds up while
// the pest comes closer: it bobs faster and faster, its sound waves pulsing with it, eyes shut,
// arms going up. Then the drop: a jump, a heavy landing, and a wave of sound rolls along the
// ground and sends the pest flying, tumbling high up and away until it's gone in a puff.
//
// soundWaves (rings of sound rolling from one point to another) is shared: the alarm clock rings
// at pests with it. The design's looks "phones" and "phonesBeat" are the headphones (see
// listen.js); without them it builds up all the same.

import { clockNow } from '../clock.js';
import { env, wait, animate, tick, lerp, easeOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { killMite, miteTo } from '../acts.js';
import { noteUp } from './listen.js';
import { upTo } from './heavyblow.js';

const GREEN = ['#1ED760', '#B9F6CF'];
const DUST = ['#E9E2D8', '#CFC6B8', '#FFFFFF'];
const BUILD = 1300;                                  // ms of building up

// One ring of sound: an arc of radius r (its pixels) bulging toward dir (1 right, -1 left), as
// pixels around (0, 0), in colors [edge, inner line].
const arcs = new Map();
function arcArt(r, dir, [edge, inner]) {
  const key = `${r}:${dir}:${edge}:${inner}`;
  if (!arcs.has(key)) {
    const px = [], R = Math.ceil(r) + 1;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      if (Math.abs(Math.atan2(y, x * dir)) > 0.95) continue;        // only the front of the ring
      const d = Math.hypot(x, y);
      if (Math.abs(d - r) <= 0.5) px.push([x, y, edge]);
      else if (r >= 2.5 && Math.abs(d - (r - 1)) <= 0.4) px.push([x, y, inner]);
    }
    arcs.set(key, px);
  }
  return arcs.get(key);
}

// Rings of sound rolling from `from` to `to`, n of them, one every `gap` ms, each taking `ms` to
// get there and growing from size[0] to size[1] on the way, drawn in front of everyone.
// onArrive() runs when the first one gets there; it resolves when the last one is gone.
export async function soundWaves(g, from, to, { colors = GREEN, n = 3, ms = 360, gap = 110, size = [1.5, 4.5], onArrive = () => {} } = {}) {
  const me = g.me, dir = Math.sign(to.x - from.x) || 1, t0 = clockNow();
  // Where each ring is at `now`, and how see-through, or null before it starts and once it's gone.
  const ringAt = (i, now) => {
    const t = (now - t0 - i * gap) / ms;
    if (t < 0 || t >= 1.15) return null;                              // a little past it, then gone
    const k = Math.min(1, t), r = Math.round(lerp(size[0], size[1], easeOut(k)) * 2) / 2;
    return { r, x: lerp(from.x, to.x, k) + (t > 1 ? (t - 1) * dir * 20 * me.s : 0), y: lerp(from.y, to.y, k), alpha: t < 0.7 ? 1 : (1.15 - t) / 0.45 };
  };
  const rings = { kind: 'sound', owner: me, drawFront(now) {
    const s = me.s, ctx = env.ctx;
    for (let i = 0; i < n; i++) {
      const at = ringAt(i, now);
      if (!at) continue;
      ctx.globalAlpha = at.alpha;
      blit(arcArt(at.r, dir, colors), at.x - s / 2, at.y - s / 2, s, now, null);
    }
    ctx.globalAlpha = 1;
  } };
  props.add(rings);
  try {
    let arrived = false;
    while (clockNow() - t0 < (n - 1) * gap + 1.15 * ms) {
      await tick(g);
      if (!arrived && clockNow() - t0 >= ms) { arrived = true; onArrive(); }
    }
    if (!arrived) onArrive();
  } finally {
    props.delete(rings);
  }
}

// The pest sent flying: high up and away, tumbling, and gone in a puff at the top.
async function launched(g, mite, dir) {
  const s = mite.s, x0 = mite.x, y0 = mite.y, high = upTo(mite, 18);
  mite.ledge = null;                                               // it leaves the ground
  await animate(700, g, t => {
    mite.x = x0 + dir * 16 * s * t; mite.y = y0 - high * s * easeOut(t);
    mite.face = Math.floor(t * 14) % 2 ? 1 : -1;                   // tumbling
    mite.hit = t < 0.25 ? 1 : 0;
  });
  killMite(mite);
}

const has = (me, look) => !!me.design.body.variants?.[look];

export default {
  label: 'Bass drop',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    const on = has(me, 'phones') ? 'phones' : null, beat = has(me, 'phonesBeat') ? 'phonesBeat' : on;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    let flight = null;
    try {
      // Headphones on.
      if (on) { p.armR = 'up'; await wait(220, g); p.variant = on; p.armR = 'side'; await wait(160, g); }
      // The build-up, faster and faster (its beat's phase runs on as the tempo climbs), while the
      // pest comes closer.
      miteTo(g, mite, me.x + dir * 22 * s, 900).catch(() => {});
      const T = BUILD / 1000, slow = 2.5, fast = 11;
      let last = 0;
      await animate(BUILD, g, t => {
        const phase = T * (slow * t + (fast - slow) * t * t * t / 3), f = phase % 1;
        p.variant = f < 0.4 ? beat : on;
        me.bob = f < 0.3 ? Math.max(1, Math.round(s * 0.6)) : 0;
        p.eyes = t > 0.25 && t < 0.85 ? 'closed' : dir > 0 ? 'right' : 'left';
        if (t > 0.55) p.armL = p.armR = 'up';
        if (Math.floor(phase / 2) !== last) { last = Math.floor(phase / 2); noteUp(me, GREEN[last % 2], 0.5); }
      });
      me.bob = 0; p.variant = beat; p.eyes = 'wide';
      // The drop: a crouch, a jump, and down hard.
      pulse(me, 'squash'); await wait(110, g);
      await animate(380, g, t => { me.jump = 4 * 6 * s * t * (1 - t); });
      me.jump = 0;
      pulse(me, 'squash');
      Object.assign(p, { armL: 'down', armR: 'down', variant: on });
      fx.burst(me.x, me.y, s, DUST, 10, 9, 20, 380);
      const from = { x: me.x + dir * 6 * s, y: me.y - 3 * s }, to = { x: mite.x, y: mite.y - 2 * s };
      await soundWaves(g, from, to, {
        n: 3, onArrive: () => {
          fx.burst(to.x, to.y, s, ['#FFFFFF', ...GREEN], 12, 10, 0, 360);
          flight = launched(g, mite, dir);
          flight.catch(() => {});                                  // awaited below; cut short, it just stops
        },
      });
      await flight;
      await wait(250, g);
      // Headphones off, satisfied.
      if (on) { p.armR = 'up'; await wait(220, g); p.variant = null; }
    } finally {
      Object.assign(p, { variant: null, armL: 'side', armR: 'side' });
      me.bob = 0; me.jump = 0;
    }
    if (mite.alive) killMite(mite);
    p.eyes = 'center';
    await wait(150, g);
  },
};
