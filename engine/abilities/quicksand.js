// A pest and an hourglass (Trickle): it leaps, and when it's down again the pest is inside. So it turns itself over. Now the pest is on
// top of the sand, and sinks, legs and all, and out of the neck it comes in good order: sorted by color, one layer on the other. They
// stay like that until it's turned over the next time.
//
// In a duel it comes down on the other one's head, lid first, and turns over off it.

import { animate, easeInOut, isCurrent, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';
import { killMite, topOf } from '../pests.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { restingX } from './anybody.js';
import { footing, placeOn } from './footing.js';
import { ALL, atAngle, grains, inLayers, keepsHat, setGrains, showing, turnOver, turnedOver, upright } from './runningsand.js';

// The letter of the color in it that is nearest to one of the pest's.
const like = (me, hex) => { const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), a = rgb(hex), off = k => rgb(me.design.body.palette[k]).reduce((sum, v, i) => sum + (v - a[i]) ** 2, 0); return [...'123456'].sort((i, j) => off(i) - off(j))[0]; };
const DUST = ['#E9E2D8', '#D8CFC2'], ORDER = inLayers(['1', '2', '3', '4', '5', '6']);

// It leaps to where `to` is by then, `high` of its pixels, and turns over on the way; `lands`: how high up that is at the end (screen pixels).
// (What they stand on may be moved meanwhile: how far it is counts from where the place it leaves is now, as `stand` goes along by itself.)
async function leap(g, to, { ms, high, dir, lands = () => 0, from = 0 }) {
  const me = g.me, up = grains(me), stand = footing(me), j0 = from;
  await animate(ms, g, t => {
    stand.by((to() - stand.at().x) * t);
    atAngle(g, Math.PI * easeInOut(t), dir, up);
    me.jump = lerp(j0, lands(), t) + 4 * high * me.s * t * (1 - t);
  });
  const jump = me.jump;
  turnedOver(g, up);
  me.jump = jump;
}

export default {
  label: 'Quicksand',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, base = me.anchor && baseOf(me.anchor);
    if (!base?.geom()) return;
    setShape(me, 'normal', 'front');
    await keepsHat(g, async () => {
      try {
        p.eyes = dir > 0 ? 'right' : 'left';
        if (mite.foe) {
          const home = placeOn(base, me.x, me.y);
          await leap(g, () => mite.x, { ms: 360, high: 13, dir, lands: () => topOf(mite).h });
          mite.hit = 1;
          killMite(mite);
          fx.burst(me.x, me.y - me.jump, s, ['#FFDD78', '#F3B736', '#D88F22'], 9, 11, 22, 380);
          p.eyes = 'closed';
          await leap(g, () => restingX(me, base, home().x), { ms: 340, high: 7, dir: -dir, from: me.jump });
          me.jump = 0;
          await wait(80, g);
          return;
        }
        await wait(320, g);
        p.eyes = 'down';
        await animate(150, g, t => { me.rot = -dir * 0.1 * Math.sin(Math.PI * t); });
        await leap(g, () => restingX(me, base, mite.x), { ms: 640, high: 16, dir });
        me.jump = 0;
        for (const d of [-1, 1]) for (const k of [1, 1.7]) fx.emit({ kind: 'square', x: me.x + d * 6 * s, y: me.y - 0.5 * s, vx: d * 8 * k * s, vy: -4 * s, g: 16 * s, life: 280, size: 0.8, color: DUST[k > 1 ? 1 : 0], shrink: true });
        // There it is, inside.
        mite.alive = false;
        props.delete(mite);
        const had = Math.max(4, Math.min(8, grains(me)));
        setGrains(me, had);
        // (`r`: the row of its back, `k`: which of its legs are out.)
        const P = like(me, mite.colors[1] || mite.colors[0]);
        const bug = (r, c, k) => [[r, c - 1, P], [r, c, P], [r, c + 1, P], [r - 1, c, P], [r + 1, c - 1 + k, 'K'], [r + 1, c + k, 'K'], [r - 1, c + (k ? 1 : -1), 'K']];
        p.eyes = 'down';
        await animate(1150, g, t => { const k = Math.floor(t * 9); showing(g, { more: bug(9, 6 + [0, -1, -2, -1, 0, 1, 2, 1, 0, 0][k], k % 2) }); });
        p.eyes = 'center';
        await wait(260, g);
        await turnOver(g, { dir, ms: 620, high: 6 });
        // And now it's up there, and it's sand it stands on.
        const up = ALL - had, left = 5;
        setGrains(me, up);
        p.eyes = 'down';
        for (const [r, ms] of [[3, 520], [4, 480], [5, 480], [6, 340]]) {
          await animate(ms, g, t => {
            const k = Math.floor(t * 4) % 2;
            // (Its legs are in the sand already, and then the rest of it.)
            showing(g, { up, runs: 0, more: bug(r, 6, k).filter(([row]) => row < (r === 3 ? 4 : r + k) && row < 6) });
          });
        }
        p.eyes = 'closed';
        showing(g, { up, runs: 0 });
        await wait(420, g);
        p.eyes = 'down';
        await animate(1700, g, t => {
          const now = Math.round(lerp(up, left, t)), k = ORDER[Math.max(0, ALL - now - 1)] || '6', at = Math.floor(t * 24) % 2;
          showing(g, { up: now, tints: ORDER, thread: now > left ? [7, 8, 9, 10, 11].filter(r => r < 12 - Math.floor(t * 4.4)).map(r => [r, (r + at) % 2 ? k : 't']) : [] });
        });
        setGrains(me, left, ORDER);
        showing(g, null);
        p.eyes = 'closed';
        fx.star(me.x + 7 * s, me.y - 6 * s, 420);
        await wait(760, g);
      } finally {
        if (isCurrent(g)) { upright(g); p.eyes = 'center'; }
      }
    });
  },
};
