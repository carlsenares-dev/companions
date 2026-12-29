// The alarm, an alarm clock's big moment: its hammer rattles between its bells, the clock shakes
// and jitters along with the noise, rings of sound fly off its bells, and every companion asleep
// on screen starts awake. Then it slaps its own top and it stops.
//
// On its own it rings on the hour (its hands show the real time) or when someone else on screen is
// asleep, and never again within RING_AGAIN; asked to (the menu's ▶, the gallery), it rings right
// away. It sleeps like an alarm clock too: it winds down and ticks quietly, and on the hour it
// wakes up ringing. A pest gets rung at until it can't stand it and runs off.
//
// The design draws the ringing as two looks, "ringL" and "ringR" (the hammer striking one bell,
// then the other), shown in turn; without them it still shakes.

import { modeOf } from '../modes.js';
import { clockNow } from '../clock.js';
import { open, close, bystander } from '../records.js';
import { admit, during, wait, animate, rand, chance, clamp, lerp, easeOut } from '../core.js';
import { cast, pointOf, setShape, sitsToSleep } from '../companion.js';
import { BANG } from '../props.js';
import { props } from '../stage.js';
import { baseOf } from '../travel.js';
import * as fx from '../particles.js';
import { miteTo, killMite } from '../acts.js';
import { soundWaves } from './bassdrop.js';

const RING_AGAIN = 10 * 60 * 1000;      // ms before it rings on its own again
const RING = 2400;                       // ms it rings
const STRIKE = 55;                       // ms per strike of the hammer
const SOUND = ['#FFC93C', '#FFF4C2'];

// Its bells: the top corners of its drawing, where the rings of sound start.
function bells(me) {
  const W = me.design.body.art[0].length;
  return [[-1, pointOf(me, [2, 1])], [1, pointOf(me, [W - 3, 1])]];
}

// Is it time to ring on its own: on the hour, or with someone else asleep (not too soon again)?
function due(me) {
  if (clockNow() < (me.nextRing ?? -Infinity)) return false;
  return new Date(Date.now()).getMinutes() < 2 || cast.some(o => o !== me && o.sleeping && o.alpha > 0);
}

// The hammer rattling for ms: the looks in turn, the clock shaking, rings of sound flying off the
// bells now and then at `aim` (a point to ring at; else up and away from each bell).
async function rattle(g, ms, aim = null) {
  const me = g.me, s = me.s, p = me.pose, looks = me.design.body.variants || {};
  let k = 0, next = 0, nextSound = 0;
  me.rotAround = 'feet';
  try {
    await animate(ms, g, () => {
      const now = clockNow();
      if (now >= next) {                                          // a strike: the other bell
        next = now + STRIKE; k++;
        const look = k % 2 ? 'ringL' : 'ringR';
        p.variant = looks[look] ? look : null;
        me.rot = (k % 2 ? 1 : -1) * 0.05;
        me.jump = chance(0.3) ? s : 0;
      }
      if (now >= nextSound) {
        nextSound = now + (aim ? 240 : 300);
        for (const [side, at] of bells(me)) {
          if (aim && Math.sign(aim.x - me.x) !== side) continue;
          const to = aim || { x: at.x + side * 9 * s, y: at.y - 4 * s };
          soundWaves(g, at, to, { colors: SOUND, n: 1, ms: aim ? 320 : 380, size: aim ? [1.5, 4] : [1, 3] }).catch(() => {});
        }
      }
    });
  } finally {
    p.variant = null; me.rot = 0; me.jump = 0;
  }
}

// Rings: everyone asleep on screen wakes up, startled, and at the end it slaps it off.
export async function ring(g) {
  const me = g.me, s = me.s, p = me.pose;
  me.nextRing = clockNow() + RING_AGAIN;
  for (const o of cast) {
    if (o === me || !o.sleeping || o.alpha <= 0 || !bystander(o, 'wake')) continue;
    o.wakeRequest ||= modeOf(o) ? 'noise' : true;
    fx.emit({ kind: 'sprite', art: BANG, x: o.x, y: (o.bbox ? o.bbox.t : o.y - 14 * o.s) - 4 * o.s, vy: -3 * o.s, life: 800, scale: Math.max(1, Math.round(o.s * 0.8)) });
  }
  p.eyes = 'wide';
  // Standing, it jitters along a little with the noise, like a real one on a table.
  const base = me.anchor?.rest === 'stand' ? baseOf(me.anchor) : null, geo = base?.geom();
  const x0 = me.x, drift = geo ? clamp(rand(-4, 4) * s, geo.x1 + 8 * s - x0, geo.x2 - 8 * s - x0) : 0;
  me.moving = !!geo;
  try {
    await Promise.all([rattle(g, RING), geo && animate(RING, g, t => { me.x = x0 + drift * t + (Math.floor(t * 40) % 2 ? 0.5 : -0.5) * s; })]);
  } finally {
    me.moving = false;
    const q = base?.geom();
    if (q) { me.x = x0 + drift; if (me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 }; }
  }
  // It slaps its top, and it's quiet again.
  p.armR = 'up'; await wait(160, g);
  fx.star(me.x, (me.bbox ? me.bbox.t : me.y - 14 * s) - s, 400);
  await wait(250, g);
  p.armR = 'side'; p.eyes = 'center';
}

const alarms = new WeakMap();

export default {
  label: 'Rings alarm',
  size: 'big',
  range: 'far',
  async idle(g) {
    const me = g.me;
    if (!me.anchor) return;
    // Waiting around on its own it rings only when it's due; asked to, it rings right away.
    if (me.idle && !due(me)) return;
    setShape(me, 'normal', 'front');
    await ring(g);
    await wait(300, g);
  },
  sleep: {
    // It winds down like a wind-up toy running out: a few wobbles, slower and smaller, then still.
    async fallAsleep(g) {
      const me = g.me;
      sitsToSleep(me);
      me.alarmDue = false;
      alarms.delete(me);
      me.pose.eyes = 'closed';
      me.rotAround = 'feet';
      try {
        await animate(1500, g, t => { me.rot = 0.08 * (1 - t) * Math.sin(lerp(0, 5, easeOut(t)) * Math.PI); });
      } finally { me.rot = 0; }
    },
    // It ticks quietly, a tiny tick by one bell and then the other, every second. On the hour its
    // alarm goes off and wakes it.
    sleeping(me) {
      const second = Math.floor(Date.now() / 1000);
      if (second !== me.lastTick) {
        me.lastTick = second;
        const [, at] = bells(me)[second % 2];
        fx.emit({ kind: 'square', x: at.x, y: at.y - 2 * me.s, vy: -3 * me.s, life: 300, size: 0.5, color: '#C9CED6', fade: 0.7 });
      }
      if (!me.alarmDue && due(me) && new Date(Date.now()).getMinutes() < 2) {
        const alarm = admit(me, { id: 'alarm', turn: true });
        if (alarm) {
          // Two clocks can hear the same hour before either wakes.
          const record = alarm.size && open([{ me, n: me.gen }], alarm);
          alarms.set(me, { alarm, record });
          me.alarmDue = true; me.wakeRequest = true;
        }
      }
    },
    zeds: me => ({ x: me.x + 5 * me.s, y: (me.bbox ? me.bbox.t : me.y - 14 * me.s) + 2 * me.s }),
    async wakeUp(g) {
      if (!g.me.alarmDue) return;
      const { alarm, record } = alarms.get(g.me) ?? {};
      alarms.delete(g.me);
      g.me.alarmDue = false;
      if (record) {
        try { await ring(g); } finally { close(record, g); }
      } else if (alarm) await during(g, alarm, ring);
    },
  },
  // Rung at: the pest comes closer, the alarm goes off right at it, and rings of sound pound
  // it until it can't stand it any more: it turns tail, scuttles off and burrows away.
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    p.eyes = dir > 0 ? 'right' : 'left';
    await miteTo(g, mite, me.x + dir * 20 * s, 600);
    await wait(200, g);
    await Promise.all([rattle(g, 1800, { x: mite.x, y: mite.y - 2 * s }), (async () => {   // it rattles the pest
      await wait(450, g);
      await animate(1200, g, t => { mite.hit = Math.floor(t * 12) % 2; mite.dx += (Math.floor(t * 30) % 2 ? 0.4 : -0.4) * s; });
      mite.hit = 0;
    })()]);
    p.eyes = 'wide';
    const off = miteTo(g, mite, mite.x + dir * 30 * s, 650).catch(() => {});
    if (mite.foe) { await off; killMite(mite); p.eyes = 'center'; return; }   // in a duel (fights.js) it's only driven back
    await animate(650, g, t => { mite.alpha = t < 0.5 ? 1 : 2 * (1 - t); });
    await off;
    fx.puff(mite.x, mite.y - 2 * s, s, '#7A6A5A');
    mite.alive = false;
    props.delete(mite);
    p.eyes = 'center';
  },
};
