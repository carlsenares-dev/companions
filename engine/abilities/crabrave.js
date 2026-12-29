// The crab rave: a crab's dance (Ferris). Claws pumping up and down in turn to a beat, a bounce on
// every beat, a little shuffle from side to side, eyes shut while it feels it, and music notes
// popping out around it in party colors. Its claws are block arms raised at rest ("rest" in its
// arms), so they pump from there.

import { clockNow } from '../clock.js';
import { may, tick, wait, clamp, animate, easeInOut, lerp } from '../core.js';
import { standHere } from '../acts.js';
import { PARTY_COLORS } from '../game-art.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';

const BEAT = 330;                // ms per beat (about 180 BPM: a rave)
const BEATS = 16;
const PUMP = 0.95;               // how far each claw drops on its beat (radians)
const SHUFFLE = 2;               // how far it shuffles to each side (its pixels)

// Eyes shut, it sways and lifts one claw at a time to its own beat.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const rest = typeof me.design.body.arms?.rest === 'number' ? me.design.body.arms.rest : Math.PI;
  const low = rest - 0.64;
  const claws = a => { p.armL = p.armR = a; };
  try {
    await animate(800, g, t => { claws(lerp(rest, low, easeInOut(t))); });
    p.eyes = 'closed';
    for (let k = 0; k < 6; k++) {
      const arm = k % 2 ? 'armR' : 'armL';
      await animate(1600, g, t => {
        const lift = Math.sin(Math.PI * t) ** 2;
        p[arm] = lerp(low, rest, lift);
        me.rot = (k % 2 ? 1 : -1) * 0.09 * lift;
        me.jump = Math.abs(me.rot) * 11 * me.s;
      });
    }
    await animate(900, g, t => { claws(lerp(low, rest, easeInOut(t))); });
  } finally {
    Object.assign(me, { rot: 0, jump: 0 });
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  }
}

export default {
  label: 'Crab dance',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, a = me.anchor;
    if (a?.rest !== 'stand' || a.dx === undefined) return;
    const arms = me.design.body.arms, rest = typeof arms?.rest === 'number' ? arms.rest : Math.PI;
    const t0 = clockNow();
    let last = -1, off = 0;
    const shuffle = to => { a.dx += to - off; off = to; };     // (from its place, wherever its window takes that meanwhile)
    try {
      for (;;) {
        await tick(g);
        const k = (clockNow() - t0) / BEAT, beat = Math.floor(k), f = k - beat, s = me.s;
        if (beat >= BEATS) break;
        // Claws in turn: one drops and comes back up on each beat.
        const drop = PUMP * Math.sin(Math.PI * clamp(f / 0.8, 0, 1));
        p.armL = rest - (beat % 2 ? 0 : drop);
        p.armR = rest - (beat % 2 ? drop : 0);
        me.jump = s * Math.sin(Math.PI * f);
        shuffle(SHUFFLE * s * Math.sin(Math.PI * k / 2));
        if (beat !== last) {
          last = beat;
          p.legs = beat % 2 ? 'walkA' : 'walkB';
          p.eyes = beat % 8 >= 4 ? 'closed' : 'center';
          // A note pops out above it on every other beat, on alternating sides.
          if (beat % 2 === 0) {
            const side = beat % 4 ? 1 : -1, color = PARTY_COLORS[(beat / 2) % PARTY_COLORS.length];
            const art = NOTES[(beat / 2) % 2].map(([c, r]) => [c, r, color]);
            fx.emit({ kind: 'sprite', art, x: me.x + side * 9 * s, y: me.y - 13 * s, vx: side * 3 * s, vy: -8 * s, life: 1200,
              scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
          }
        }
      }
    } finally {
      me.jump = 0; shuffle(0);
      Object.assign(p, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center' });
    }
    fx.heart(me.x, me.y - 12 * me.s, me.s);
    await wait(400, g);
  },
};
