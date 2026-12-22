// Its ribs are a xylophone (a skeleton), and it plays them: left hand, right hand, up the bars and
// down again, each one lighting up as it's struck and its note floating off in its color. It sways
// along, sings a bit of it, and finishes with a run and both hands in the air.
//
// strike(g, k, hand) is one stroke on bar k (0 the top one), play(g, tune) a whole tune: a list of
// bars, null for a rest. For its other moves (ribriff.js, dansemacabre.js).

import { wait, animate, pick, easeOut } from '../core.js';
import { setShape, pointOf, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { BARS, LIT, note, barColor } from './bonepieces.js';

const REACH = [1.5, 1.22, 0.92, 0.55];       // how far an arm turns in to put its hand on each bar
const LIFT = 0.42;                           // ...and how far back off it before the stroke
const TUNES = [
  [3, 2, 1, 0, 1, 2, 3, null, 3, 1, 2, 0, null, 0],
  [0, 0, 2, 2, 1, 1, 3, null, 2, 1, 0, 1, 3, 3],
  [3, null, 3, 2, 1, null, 1, 0, 0, 1, 2, 3, null, 0],
];

// Where bar k is on screen.
export const barAt = (me, k) => pointOf(me, [(me.view === 'side' ? 6 : 5), 10 + 2 * k]);

// Lights bar k up for a moment; the bars that are lit are in me.lit, read as it's drawn.
export function lightBar(me, k, on) {
  (me.lit ??= new Set())[on ? 'add' : 'delete'](k);
  me.pose.swap = me.lit.size ? Object.fromEntries([...me.lit].map(i => [BARS[i], LIT[i]])) : null;
}
export function unlight(me) { me.lit = null; me.pose.swap = null; }

export async function strike(g, k, hand, ms = 210) {
  const me = g.me, p = me.pose, arm = 'arm' + hand, side = me.view === 'side', turn = side ? 1 : -1, s = me.s;
  p.armsFront = true;
  await animate(ms * 0.45, g, t => { p[arm] = turn * (REACH[k] - LIFT * easeOut(t)); });
  p[arm] = turn * REACH[k];
  lightBar(me, k, true);
  const q = barAt(me, k), out = side ? me.face : hand === 'L' ? -1 : 1;
  note(me, k, q.x + out * 5 * s, q.y - s, { vx: out * 4 });
  fx.emit({ kind: 'square', x: q.x + out * 2 * s, y: q.y, vx: 0, vy: -3 * s, life: 160, size: 0.8, color: '#FFFFFF', fade: 1 });
  me.bob = Math.round(0.4 * s);
  await wait(ms * 0.2, g);
  me.bob = 0;
  await wait(ms * 0.35, g);
  lightBar(me, k, false);
}

export async function play(g, tune, ms = 230) {
  const me = g.me, p = me.pose;
  let hand = 'L';
  me.rotAround = 'feet';
  for (const [i, k] of tune.entries()) {
    me.rot = (i % 4 < 2 ? 1 : -1) * 0.05;
    p.eyes = i % 6 < 3 ? 'closed' : 'down';
    p.variant = i % 7 > 4 ? 'sing' : null;
    if (k === null) { await wait(ms, g); continue; }
    await strike(g, k, hand, ms);
    hand = hand === 'L' ? 'R' : 'L';
  }
  me.rot = 0; p.variant = null;
}

// Hands off the bars, everything as it was.
export function handsDown(me) {
  unlight(me);
  me.rot = 0; me.bob = 0;
  Object.assign(me.pose, { armsFront: false, armL: 'side', armR: 'side', variant: null, eyes: 'center' });
}

export default {
  label: 'Plays its ribs',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(160, g);
    try {
      await play(g, pick(TUNES));
      // A run down all of them, and ta-da.
      for (let k = 0; k < 4; k++) await strike(g, k, k % 2 ? 'R' : 'L', 110);
      Object.assign(p, { armsFront: false, armL: 'up', armR: 'up', eyes: 'center', variant: 'sing' });
      pulse(me, 'stretch');
      for (let k = 0; k < 4; k++) {
        lightBar(me, k, true);
        const a = -Math.PI / 2 + (k - 1.5) * 0.55, color = barColor(me, k);
        fx.emit({ kind: 'square', x: me.x + Math.cos(a) * 6 * s, y: me.y - 18 * s, vx: Math.cos(a) * 9 * s, vy: Math.sin(a) * 9 * s, g: 12 * s, life: 700, size: 1, color, fade: 1 });
      }
      await wait(900, g);
    } finally { handsDown(me); }
  },
};
