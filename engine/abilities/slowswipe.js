// A sloth's way with a pest, in slow motion. Mostly a swipe: facing you, it raises its long arm on
// the pest's side, ever so slowly, up and out over its head; the bug pays it no mind and wanders off
// a little (that'll never land, surely)... and down sweeps the claw, slowly, slowly, just as the bug
// wanders back under it. Boop. Or it doesn't care at all: it lets the pest come right up, and
// yawns an enormous yawn (bigyawn.js) that blows it away. In a duel the swipe comes down quicker
// (still slow), and the yawn's gust pushes the other back.

import { wait, animate, lerp, chance, easeInOut } from '../core.js';
import { setShape, handPoint, pointOf } from '../companion.js';
import { killMite, miteTo } from '../acts.js';
import * as fx from '../particles.js';
import { yawn } from './bigyawn.js';

const HIGH = 2.7;                    // the arm raised, up and out over its head (radians out from hanging down)
const LOW = 0.4;                     // ...and where the swipe ends: its claw down on the ground beside it
const NEAR = 9;                      // where the pest is when the claw comes down (its pixels from its middle)
const STREAK = ['#FFFFFF', '#F3EDE2'];

const swipe = {
  label: 'A slow-motion swipe',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, duel = !!mite.foe, dir = Math.sign(mite.x - me.x) || 1;
    const slow = duel ? 0.45 : 1, arm = dir > 0 ? 'armR' : 'armL', hand = () => handPoint(me, dir > 0 ? 'R' : 'L');
    // It comes right up (nobody's afraid of a sloth).
    await miteTo(g, mite, me.x + dir * NEAR * s, 900);
    if (!mite.alive) return;
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(300 * slow, g);
    try {
      // Up goes the arm, ever so slowly...
      await animate(1900 * slow, g, t => { p[arm] = HIGH * easeInOut(t); });
      // ...the bug wanders off a little, not bothered...
      const x0 = mite.x;
      if (!duel) await miteTo(g, mite, x0 + dir * 7 * s, 700);
      await wait(350 * slow, g);
      // ...and down it comes, slowly, as the bug wanders right back under it.
      if (!duel) miteTo(g, mite, x0, 1000).catch(() => {});
      await animate(1000 * slow, g, t => {
        p[arm] = lerp(HIGH, LOW, easeInOut(t));
        if (t > 0.2 && t < 0.95) {
          const h = hand();
          fx.emit({ kind: 'square', x: h.x, y: h.y, life: 380, size: 0.6, color: STREAK[Math.floor(t * 10) % 2], fade: 0.7 });
        }
      });
      const h = hand();
      fx.burst(h.x, h.y, s, ['#FFFFFF', ...mite.colors], 7, 7, 10, 380);
      mite.hit = 1;
      killMite(mite);
      // It looks at its claw, quite pleased, and lowers it slowly.
      await wait(600, g);
      await animate(1200 * slow, g, t => { p[arm] = LOW * (1 - easeInOut(t)); });
    } finally { p[arm] = 'side'; }
    p.eyes = 'center';
  },
};

const yawnAway = {
  label: 'A yawn that blows it away',
  async attack(g, mite) {
    const me = g.me, s = me.s, duel = !!mite.foe, dir = Math.sign(mite.x - me.x) || 1;
    // It lets it come right up, not bothered in the least...
    await miteTo(g, mite, me.x + dir * 10 * s, 1100);
    if (!mite.alive) return;
    await wait(500, g);
    // ...and yawns, so hugely that the pest is blown away, tumbling.
    await yawn(g, async () => {
      const mouth = pointOf(me, me.design.body.mouths[0]);
      for (let i = 0; i < 6; i++) {
        fx.emit({ kind: 'square', x: me.x + dir * 5 * s, y: mouth.y + (1 - i % 3) * s, vx: dir * 30 * s, vy: (i % 3 - 1) * 3 * s, life: 500, size: 0.6, color: '#F6F2EA', fade: 0.6 });
      }
      const x0 = mite.x, y0 = mite.y, far = (duel ? 10 : 24) * s;
      mite.ledge = null;
      mite.face = dir;
      await animate(duel ? 450 : 900, g, t => {
        mite.x = x0 + dir * far * t;
        mite.y = y0 - Math.sin(Math.PI * t) * (duel ? 4 : 9) * s;
      });
      mite.hit = 1;
      killMite(mite);
      await wait(500, g);
    });
  },
};

export default {
  label: 'A slow-motion swipe, or a yawn',
  range: 'near',
  moves: [
    { id: 'swipe', move: swipe, duel: 2 },
    { id: 'yawn', move: yawnAway, duel: 1, reach: 30 },
  ],
  showcase: [[swipe.label, swipe.attack], [yawnAway.label, yawnAway.attack]],
  attack: (g, mite) => (chance(0.65) ? swipe : yawnAway).attack(g, mite),
};
