// Colors nobody else can see (Kapow). It stops in front of something quite ordinary, a grey pebble or a friend, and
// can't believe its eyes, either of them. "What a color!" The friend looks itself up and down. And for a moment
// everyone can see it as Kapow does.
//
// The friend needs the host's hooks.playWith (runtime/index.js); its colors are a coat() (paintover.js), which fades by
// itself and changes none of its settings. admire is the meeting with both run tokens (Kapow's first).

import { clockNow } from '../clock.js';
import { env, wait, animate, rand, chance, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import { SKINS, skinsFor } from '../skins.js';
import * as fx from '../particles.js';
import { turnTo } from './jump.js';
import { coat } from './paintover.js';
import { RAINBOW } from './flashpunch.js';
import { friendNear, nextTo, pebbleProp } from './gentlefive.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const HOLD = 3600;               // how long everyone sees it, ms

// Its eyes going over something, up and down it (its stalks bending a little), for ms.
const study = (g, ms) => animate(ms, g, t => { g.me.rot = g.me.face * 0.07 * Math.sin(t * 4 * Math.PI); });
// The most colorful coat a friend can wear and doesn't yet, or null.
const coatFor = F => ['rainbow', 'aurora', 'galaxy', 'sparkle'].find(k => SKINS[k] && skinsFor(F.design).includes(k) && (F.look.coat?.own || F.look).key !== k) || null;
const glitter = (x, y, w, h, s) => fx.star(x + rand(-w, w) * s, y - rand(0, h) * s, rand(380, 700), { color: RAINBOW[Math.floor(rand(0, 7))] });

export async function admire([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, q = F.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const at = (o, x) => { o.pose.eyes = x < o.x ? 'left' : 'right'; };
  try {
    if (!(await nextTo(g, F))) return;
    turnTo(me, Math.sign(F.x - me.x) || 1);
    at(me, F.x); at(F, me.x);
    await study(g, 900);
    await say(g, 'What a color!', 1000);
    // Where? What?
    q.eyes = 'down'; await wait(480, gF);
    q.eyes = me.x < F.x ? 'right' : 'left'; await wait(380, gF);
    at(F, me.x); await wait(420, gF);
    // There!
    const key = coatFor(F), paint = key && coat(F, key, HOLD);
    q.eyes = 'wide';
    await animate(800, g, t => { if (paint) paint.progress = t; if (Math.random() < 0.35) glitter(F.x, F.y, F.shape.bw / 2 + 2, F.shape.bh + 2, F.s); });
    pulse(F, 'stretch');
    let hop = 0;
    await animate(2200, g, t => {
      if (Math.random() < 0.2) glitter(F.x, F.y, F.shape.bw / 2 + 3, F.shape.bh + 3, F.s);
      if (t > hop) { hop += 0.34; pulse(F, 'squash'); q.eyes = hop < 0.5 ? 'down' : hop < 0.8 ? 'up' : 'closed'; }
    });
    if (F.bbox) fx.heart(F.x, F.bbox.t - 2 * F.s, F.s);
    at(F, me.x);
    p.eyes = 'closed';
    await wait(700, g);
  } finally {
    if (isCurrent(g)) { p.eyes = 'center'; me.rot = 0; }
    if (isCurrent(gF)) q.eyes = 'center';
  }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

// A pebble, then.
async function pebbles(g) {
  const me = g.me, p = me.pose, s = me.s, geo = baseOf(me.anchor).geom();
  if (!geo) return;
  const dir = [1, -1].find(k => me.x + k * 14 * s > Math.max(geo.x1, 0) + 3 * s && me.x + k * 14 * s < Math.min(geo.x2, env.W) - 3 * s) || 1;
  let pebble = null;
  try {
    turnTo(me, dir);
    pebble = pebbleProp(me, me.x + dir * 14 * s, me.y);
    await animate(300, g, t => { pebble.alpha = t; });
    p.eyes = dir > 0 ? 'right' : 'left';
    await study(g, 1000);
    await say(g, 'What a color!', 1000);
    // As it sees it: every color there is going over it, and light all round.
    const seen = clockNow();
    pebble.tint = (c, r, now) => ((c + r) / 6 < (now - seen) / 500 ? RAINBOW[Math.floor(now / 90 + c * 0.8 + r * 1.3) % 7] : null);
    await animate(2600, g, () => { if (Math.random() < 0.3) glitter(pebble.x, pebble.y, 5, 7, s); });
    p.eyes = 'closed'; await wait(200, g);
    pebble.tint = null;
    p.eyes = 'center';
    await wait(700, g);
    await animate(400, g, t => { pebble.alpha = 1 - t; });
  } finally {
    if (pebble) props.delete(pebble);
    p.eyes = 'center';
    me.rot = 0;
  }
  setShape(me, 'normal', 'front');
  await wait(220, g);
}

export default {
  label: 'Sees colors nobody else sees',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.colorsAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? friendNear(me) : null;
    if (friend && hooks.playWith?.(me, [friend], admire)) { me.colorsAt = clockNow(); return; }   // together from here
    await pebbles(g);
  },
};
