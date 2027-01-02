// Uses if present: front look "twitch" (now and then while it sleeps).
//
// Digging, to get somewhere far and to sleep. The earth loosens on the surface around it, it shakes
// and sinks in with crumbs flying, its hands holding on to the edge until they go under too, and at
// the other end it pulls itself back up by its hands. To sleep it digs in up to its chin and stays
// there, a rim of earth around it.
//
// me.sink (0..1) is how far it's in the ground: it's drawn lower and cut off at the surface.

import { clockNow } from '../clock.js';
import { animate, wait, easeInOut, easeOut, lerp, clamp, rand, pick, hash } from '../core.js';
import { spotPoint, spotScale } from '../companion.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { armOf } from '../arms.js';
import { armsOf, overHead } from './anybody.js';
import { DIRT } from './burrow.js';

const RIM = 4;                 // how far the loose earth reaches past its body each way, in its pixels
const CHIN = 0.55;             // how far it digs in to sleep, when its drawing doesn't say where its eyes are

// The loose earth on the surface around it, `k` (0..1) of its full size, drawn this frame, only as
// far as the surface (ground, a ledge) goes. Its pattern stays put.
function earth(me, k, ground) {
  const s = me.s, full = Math.round(me.shape.bw / 2) + RIM, w = Math.round(full * k), px = [], geo = ground?.geom();
  if (w < 1) return;
  for (let c = -w; c < w; c++) {
    if (geo && (me.x + c * s < geo.x1 || me.x + (c + 1) * s > geo.x2)) continue;
    const h = hash(c, 7, 3), edge = Math.abs(c + 0.5) > w - 2;
    px.push([c, 0, DIRT[edge || h < 0.45 ? 2 : 1]]);
    if (!edge && hash(c, 2, 9) < 0.4) px.push([c, -1, DIRT[h < 0.3 ? 0 : 1]]);   // little heaps of it
  }
  fx.emit({ kind: 'sprite', art: px, x: me.x, y: me.y - s, life: 14, scale: s, fade: 1 });
}

// The earth loosening (from 0 to 1) or settling again, over ms.
const spread = (g, ground, from, to, ms) => animate(ms, g, t => earth(g.me, lerp(from, to, easeOut(t)), ground));
const groundOf = me => (me.anchor ? baseOf(me.anchor) : null);

// How far it digs in to sleep: up to just below its eyes, wherever its drawing has them.
function chin(me) {
  const eyes = me.design.body.eyes?.at, high = me.shape.bh + me.shape.leg;
  if (!eyes?.length) return CHIN;
  return clamp(1 - (Math.max(...eyes.map(([, r]) => r)) + 4) / high, 0.15, CHIN);
}

// Its block arms' angles out (radians from hanging down), { armL, armR }, that keep its hands on the surface while
// it's dug in: hanging while it stands, out flat when its shoulders reach the ground, up when
// they're below it, until they can't reach any more. Null without block arms.
function rimArms(me) {
  if (armsOf(me) !== 'block') return null;
  const sh = me.shape, H = me.design.body.art.length, below = me.sink * (sh.bh + sh.leg);
  return Object.fromEntries(['L', 'R'].map(which => {
    const { row, width: w, length } = armOf(me.design.body.arms, which);
    const shoulder = sh.leg + sh.bh - Math.round(row * sh.bh / H) - w / 2;      // its shoulder's height above its feet
    return ['arm' + which, Math.acos(clamp((shoulder - below - 1.2) / (length - w / 2), -1, 1))];   // its hand just above the surface
  }));
}

// Sinking in (or rising out) from me.sink to `to` over ms, shaking, crumbs flying from the edges,
// the loose earth around it, its hands on the ground beside it as it goes.
async function dig(g, ground, to, ms) {
  const me = g.me, s = me.s, from = me.sink || 0, x0 = me.x, side0 = me.shape.bw / 2;
  let next = 0;
  try {
    await animate(ms, g, t => {
      me.sink = lerp(from, to, easeInOut(t));
      me.x = x0 + (Math.floor(t * 30) % 2 ? 0.5 : -0.5) * s * (1 - Math.abs(2 * t - 1) * 0.5);   // it shakes as it digs
      const arms = rimArms(me);
      if (arms) Object.assign(me.pose, arms);
      earth(me, 1, ground);
      const now = clockNow();
      if (now > next) {
        next = now + 50;
        for (const side of [-1, 1]) {
          fx.emit({ kind: 'square', x: me.x + side * rand(side0 - 1, side0 + 3) * s, y: me.y - s, vx: side * rand(4, 12) * s, vy: -rand(14, 26) * s, g: 90 * s,
            life: rand(380, 560), size: rand(0.5, 0.9), color: pick(DIRT), fade: 1 });
        }
      }
    });
  } finally { me.x = x0; }
  me.sink = to;
}

export default {
  label: 'Digs in',
  size: 'medium',
  async travel(spot, g, from) {
    const me = g.me, p = me.pose, there = baseOf(spot);
    if (!spotPoint(me, spot)) return;
    try {
      // Down: the earth loosens, it sinks in, its hands on the edge going last.
      await spread(g, from, 0, 1, 380);
      await dig(g, from, 1, 1500);
      me.alpha = 0;
      await spread(g, from, 1, 0, 300);
      await wait(250, g);
      const end = spotPoint(me, spot);
      if (end) { me.x = end.x; me.y = end.y; me.s = spotScale(me, spot); }
      // Up: the earth loosens there, its head and hands break out and it pulls itself up.
      await spread(g, there, 0, 1, 380);
      me.alpha = 1;
      await dig(g, there, 0, 1600);
      p.armL = p.armR = 'side';
      await spread(g, there, 1, 0, 420);
    } finally { Object.assign(me, { alpha: 1, sink: 0 }); }
  },
  sleep: {
    zeds: overHead,                                   // from the top of its head, sticking out of the ground
    async fallAsleep(g) {
      const me = g.me;
      me.pose.sit = false;                            // on its feet first, even on an edge
      await spread(g, groundOf(me), 0, 1, 380);
      await dig(g, groundOf(me), chin(me), 1100);
    },
    // Asleep in the ground: the earth stays around it, and now and then it twitches.
    sleeping(me, now) {
      earth(me, 1, groundOf(me));
      if (!me.design.body.variants?.twitch) return;
      const k = Math.floor(now / 140);
      me.pose.variant = hash(Math.floor(k / 4), 5, 1) < 0.08 && k % 2 ? 'twitch' : null;
    },
    async wakeUp(g) {
      const p = g.me.pose, ground = groundOf(g.me);
      if (p.variant === 'twitch') p.variant = null;
      await dig(g, ground, 0, 1100);
      p.armL = p.armR = 'side';
      await spread(g, ground, 1, 0, 380);
    },
  },
};
