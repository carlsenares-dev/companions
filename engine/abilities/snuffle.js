// Snuffling about, like a hedgehog on its evening rounds: side-on, it puts its nose to the ground
// (its "sniff" look) and snuffles along in little steps, its nose twitching (its "sniff2" look)
// and bits of dust puffing up at it, stops, lifts its head to sniff the air, and snuffles on a bit
// more before it looks up, pleased, with a contented huff.

import { clamp, rand, chance, wait } from '../core.js';
import { setShape, pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { shove } from './weapons.js';

const DUST = ['#E9E2D8', '#D8CFC2', '#C9BFAF'];

// Nose down, a few little snuffling steps toward `to` (screen x).
async function snuffleTo(g, to) {
  const me = g.me, p = me.pose, s = me.s, mouth = me.design.body.side.mouths?.[0] || [me.shapes.side.bw - 1, me.shapes.side.bh - 2];
  p.variant = 'sniff';
  await wait(200, g);
  const steps = 3 + Math.floor(rand(0, 3)), x0 = me.x;
  for (let k = 1; k <= steps; k++) {
    await shove(g, x0 + (to - x0) * k / steps, 260, t => t, t => { p.variant = Math.floor(t * 4) % 2 ? 'sniff2' : 'sniff'; me.bob = -Math.round(Math.sin(Math.PI * t) * 0.6 * s); });
    me.bob = 0;
    const nose = pointOf(me, [mouth[0], mouth[1] + 2]);
    fx.burst(nose.x + me.face * s, nose.y + s, s, DUST, 3, 4, 20, 260);
    for (let i = 0; i < 3; i++) { p.variant = i % 2 ? 'sniff2' : 'sniff'; await wait(90, g); }
  }
  p.variant = null;
}

export default {
  label: 'Sniffs around',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q) return;
    standHere(me);
    const lo = q.x1 + 10 * s, hi = q.x2 - 10 * s;
    const dir = me.x + 14 * s < hi && (chance(0.5) || me.x - 14 * s < lo) ? 1 : -1;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    await snuffleTo(g, clamp(me.x + dir * rand(6, 12) * s, lo, hi));
    // Head up: what's that? A sniff of the air.
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(500, g);
    p.blink = true; await wait(120, g); p.blink = false;
    await wait(300, g);
    if (chance(0.6)) await snuffleTo(g, clamp(me.x + dir * rand(4, 8) * s, lo, hi));
    // A contented huff.
    setShape(me, 'normal', 'front');
    await wait(240, g);
    p.eyes = 'closed';
    for (let i = 0; i < 2; i++) fx.emit({ kind: 'square', x: me.x + (i ? 2 : -2) * s, y: me.y - 3 * s, vx: (i ? 5 : -5) * s, vy: -3 * s, life: 340, size: 0.5, color: '#FFFFFF', fade: 0.8 });
    await wait(500, g);
    p.eyes = 'center';
  },
};
