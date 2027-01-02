// Oiling its squeaky wheel, a little robot's upkeep (Beep): it rocks back and forth on its wheel and
// it squeaks, stiff, at every turn ("squeak!", its face wincing); it stops, out comes a little oil
// can, two squirts of oil arc onto the hub, and the can goes away. Now it rocks smooth and quiet,
// and it waves at you, pleased.

import { wait, animate, rand } from '../core.js';
import { setShape, pointOf, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';

// The oil can in its right hand, by its handle ([0, 0]): a green can, its long spout pointing in and
// down, toward the wheel, its tip at SPOUT.
const CAN = [[0, 0, '#2E4D2C'], [1, 0, '#2E4D2C'], [0, 1, '#7DB078'], [1, 1, '#5E8C5A'], [2, 1, '#4A7547'], [0, 2, '#5E8C5A'], [1, 2, '#5E8C5A'],
  [2, 2, '#4A7547'], [0, 3, '#4A7547'], [1, 3, '#4A7547'], [2, 3, '#3F6B3C'], [-1, 2, '#C9CED6'], [-2, 3, '#C9CED6'], [-3, 4, '#E8EEF3']];
const SPOUT = [-3, 4];
const OIL = ['#C9A227', '#8C6A12', '#E8C55A'];
const ROCK = 0.09;               // how far it rocks either way (radians)

// Little squeak marks flying off its wheel.
function squeak(me) {
  const q = pointOf(me, [5, 11]), s = me.s;
  for (const dx of [-1, 1]) fx.emit({ kind: 'square', x: q.x + dx * 3 * s, y: q.y - 2 * s, vx: dx * 9 * s, vy: -6 * s, life: 220, size: 0.45, color: '#FFFFFF', shrink: true, fade: 1 });
}

// Rocking back and forth on its wheel, `n` times; stiff: it sticks at each turn and squeaks.
async function rock(g, n, stiff) {
  const me = g.me;
  for (let k = 0; k < n; k++) {
    const side = k % 2 ? -1 : 1;
    await animate(stiff ? 260 : 380, g, t => { me.rot = side * ROCK * Math.sin(Math.PI * (stiff ? Math.min(1, t * 1.6) : t)); });
    if (stiff) { squeak(me); me.rot = 0; await wait(140, g); }
  }
  me.rot = 0;
}

export default {
  label: 'Oils wheel',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    setShape(me, 'normal', 'front');
    me.rotAround = 'feet';
    let can = null;
    try {
      // Squeak, squeak: it winces.
      await rock(g, 2, true);
      p.variant = 'ouch';
      await say(g, 'squeak!', 700);
      await rock(g, 1, true);
      await wait(250, g);
      // The oil can, and two squirts onto the hub.
      p.variant = null;
      p.eyes = 'down';
      can = { kind: 'oilCan', owner: me, drawFront(now) { const h = handPoint(me, 'R'); blit(CAN, h.x - s / 2, h.y - s / 2, s, now, null); } };
      props.add(can);
      await wait(400, g);
      for (let k = 0; k < 2; k++) {
        const h = handPoint(me, 'R'), tip = { x: h.x + SPOUT[0] * s, y: h.y + SPOUT[1] * s }, hub = pointOf(me, [6, 11]);
        for (let i = 0; i < 5; i++) {
          const life = rand(330, 420), T = life / 1000;
          fx.emit({ kind: 'square', x: tip.x, y: tip.y, vx: (hub.x - tip.x) / T, vy: (hub.y - tip.y) / T - 0.5 * 60 * s * T,
            g: 60 * s, life, size: rand(0.55, 0.75), color: OIL[i % OIL.length], fade: 1 });
        }
        await wait(450, g);
      }
      props.delete(can); can = null;
      fx.star(pointOf(me, [7, 10]).x, pointOf(me, [7, 10]).y, 360);
      // Smooth and quiet now, and a happy wave.
      p.eyes = 'center';
      p.variant = 'happy';
      await rock(g, 2, false);
      for (let k = 0; k < 3; k++) {
        await animate(220, g, t => { p.armR = Math.PI * (0.72 + 0.12 * Math.sin(t * Math.PI)); });
      }
      p.armR = 'side';
      await wait(400, g);
    } finally {
      if (can) props.delete(can);
      p.variant = null;
      p.armR = 'side';
      p.eyes = 'center';
      me.rot = 0;
    }
  },
};
