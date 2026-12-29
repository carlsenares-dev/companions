// Munching a leaf, slowly: side-on, it looks up as a leaf comes fluttering down, reaches out ever so
// slowly and catches it in its claws (just), brings it up to its mouth and munches it bite by bite,
// chewing and chewing, green bits flying, the leaf getting smaller (its design's "items" "leaf",
// "leaf2", "leaf3"). Halfway through, now and then, it nods off with the leaf at its mouth, wakes
// with a start, and munches on.

import { clockNow } from '../clock.js';
import { wait, animate, chance, lerp, easeInOut } from '../core.js';
import { setShape, pointOf, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import * as fx from '../particles.js';

const BITES = ['leaf', 'leaf2', 'leaf3', null];
const MOUTH = 1.75;                  // its arm up at its mouth, side-on (radians forward from hanging down)
const REACH = 2.1;                   // ...and reaching up for it
const WRIST = 0.55;                  // the leaf held upright there
const BITS = ['#7DBF4E', '#4E8F33', '#A6D86E'];
const LEAF = sprite(['.gg', 'gGg', 'gG.', 'w..'].join('\n'), { g: '#7DBF4E', G: '#4E8F33', w: '#7A5534' }, -1, -4);

// A leaf fluttering down to `to()` (read every frame) over ms, swaying to and fro on the way.
async function flutterDown(g, to, ms) {
  const me = g.me, t0 = clockNow(), start = to(), leaf = { kind: 'leaf', owner: me, x: start.x, y: start.y - 60 * me.s };
  leaf.draw = now => blit(LEAF, leaf.x, leaf.y, me.s, now, null);
  props.add(leaf);
  try {
    await animate(ms, g, t => {
      const end = to();
      leaf.x = end.x + Math.sin((clockNow() - t0) / 260) * 5 * me.s * (1 - t);
      leaf.y = lerp(end.y - 60 * me.s, end.y, t);
    });
  } finally { props.delete(leaf); }
}

export default {
  label: 'Eats leaf',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'side', 'side', Math.random() < 0.5 ? 1 : -1);
    await wait(400, g);
    try {
      // A leaf comes fluttering down; it looks up and reaches out for it, very slowly.
      p.eyes = 'up';
      const catching = animate(2600, g, t => { p.armR = REACH * easeInOut(t); });
      catching.catch(() => {});
      await flutterDown(g, () => handPoint(me, 'R'), 2600);
      await catching;
      Object.assign(p, { grip: 'leaf', wrist: WRIST, eyes: 'center' });
      await wait(500, g);
      await animate(900, g, t => { p.armR = lerp(REACH, MOUTH, easeInOut(t)); });
      // Bite by bite, chewing slowly; halfway through it may nod off.
      const doze = !me.idle || chance(0.6), mouth = me.design.body.side.mouths[0];
      for (let b = 1; b < BITES.length; b++) {
        for (let c = 0; c < 4; c++) {
          p.variant = 'chew';
          if (c === 0) { const m = pointOf(me, mouth); fx.burst(m.x, m.y, s, BITS, 4, 4, 6, 400); }
          await wait(380, g);
          p.variant = null;
          await wait(380, g);
        }
        p.grip = BITES[b];
        if (b === 2 && doze) {
          p.eyes = 'closed';
          let z = false;
          await animate(2200, g, t => {
            p.armR = MOUTH - 0.45 * easeInOut(Math.min(1, t * 2));      // the leaf sinks as it dozes
            if (t > 0.5 && !z) { z = true; fx.zed(me.x + me.face * 4 * s, me.y - 15 * s, s); }
          });
          p.eyes = 'wide';
          p.armR = MOUTH;
          await wait(500, g);
          p.eyes = 'center';
        }
      }
      // All gone: a contented moment.
      p.eyes = 'closed';
      await animate(1200, g, t => { p.armR = MOUTH * (1 - easeInOut(t)); });
      await wait(600, g);
    } finally { Object.assign(p, { grip: null, wrist: 0, armR: 'side', variant: null }); }
    p.eyes = 'center';
    setShape(me, 'normal', 'front');
  },
};
