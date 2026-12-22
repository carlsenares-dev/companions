// Gone cold, and a refill (Mocha): coffee doesn't stay hot. After a while its steam thins to one last
// wisp and stops, and so does its good mood: it glowers, it shivers, it says so. Then a pot tips over
// it from above and pours, its eyes go wide, the steam billows up again, and it's the happiest mug on
// the screen. It goes cold again some minutes later (or when asked to).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, easeOut, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { stream } from './water.js';
import { billow, brew, brim, hopDrop, puffs } from './mugparts.js';

const COOLS = 7 * 60000;             // how long a cup stays hot (ms)
const TILT = 0.75;                   // how far the pot tips to pour (radians)

// An enamel coffee pot, its spout to the left, its middle at (0, 0).
const POT = sprite(`
......k......
....lEEEe....
...lEEEEEe...
E..llllllehh.
lE.EEEEEEe.hh
.lEEEEEEEe..h
..EEEEEEEe..h
..lEEEEEEEehh
..lEEEEEEEee.
..EEEEEEEEee.
..deeeeeeeed.
`, { E: '#4F958C', l: '#86C4B6', e: '#38706B', d: '#28524F', h: '#2E3238', k: '#2E3238' }, -6, -5);
const MIRRORED = POT.map(([c, r, t]) => [-c, r, t]);
const SPOUT = [-6, -2.5];

// The pot at (x, y), on the mug's right (side 1) or left, tipped `tilt` (0..1) toward it.
function potProp(me, side) {
  const pot = { kind: 'pot', owner: me, x: 0, y: 0, tilt: 0, alpha: 0,
    angle: () => -side * TILT * pot.tilt,
    spout() {
      const a = pot.angle(), x = side * SPOUT[0] * me.s, y = SPOUT[1] * me.s;
      return { x: pot.x + x * Math.cos(a) - y * Math.sin(a), y: pot.y + x * Math.sin(a) + y * Math.cos(a) };
    },
    drawFront(now) { drawTurned(side > 0 ? POT : MIRRORED, pot.x, pot.y, me.s, pot.angle(), null, now); } };
  props.add(pot);
  return pot;
}

export default {
  label: 'Goes cold and grumpy, and gets a refill',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    me.filledAt ??= clockNow();
    if (!me.anchor || (me.idle && clockNow() - me.filledAt < COOLS)) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    me.rotAround = 'feet';
    let pot = null, pour = null;
    try {
      // One last wisp, and it's gone.
      p.variant = 'thin'; p.eyes = 'up';
      await wait(1000, g);
      p.variant = 'still';
      puffs(me, 1, { spread: 0, rise: 6 });
      await wait(700, g);
      // Cold. It isn't happy about it.
      p.variant = 'cold'; p.eyes = 'center';
      await wait(500, g);
      await animate(450, g, t => { me.rot = 0.035 * Math.sin(t * Math.PI * 10); });
      me.rot = 0;
      await say(g, 'Brrr.', 1300);
      await wait(500, g);
      // A pot comes down beside it, tips, and pours.
      const side = me.x > env.W - 34 * s ? -1 : 1;
      pot = potProp(me, side);
      const over = () => { const b = brim(me); return { x: b.x + side * 9 * s, y: b.y - 13 * s }; };
      await animate(650, g, t => { const o = over(), k = easeOut(t); pot.alpha = Math.min(1, t * 2); pot.x = o.x + side * 8 * s * (1 - k); pot.y = o.y - 16 * s * (1 - k); });
      p.eyes = 'up';
      await animate(380, g, t => { pot.tilt = easeInOut(t); });
      pour = stream(me, t => { const a = pot.spout(), b = brim(me); return { x: lerp(a.x, b.x, Math.sqrt(t)), y: lerp(a.y, b.y, t) }; }, brew(me), { w: 1.6, front: true });
      await animate(220, g, t => { pour.to = t; });
      p.variant = 'still'; p.eyes = 'wide';
      let next = 0;
      await animate(1500, g, t => {
        if (t < 0.35) p.variant = 'thin'; else billow(me);
        if (clockNow() > next) { next = clockNow() + 170; hopDrop(me, 0, 2.5); }
      });
      await Promise.all([animate(220, g, t => { pour.from = t; billow(me); }), animate(300, g, t => { pot.tilt = 1 - easeInOut(t); })]);
      props.delete(pour); pour = null;
      me.filledAt = clockNow();
      // Hot, full, happy; the pot goes its way.
      p.eyes = 'closed';
      const x0 = pot.x, y0 = pot.y;
      await animate(550, g, t => { billow(me); pot.x = x0 + side * 8 * s * t * t; pot.y = y0 - 18 * s * t * t; pot.alpha = 1 - t * t; });
      props.delete(pot); pot = null;
      puffs(me, 8, { spread: 6, rise: 12 });
      fx.heart(me.x, brim(me).y - 6 * s, s);
      p.variant = null;
      await happyHop(g, 2);
      await wait(300, g);
    } finally {
      for (const o of [pot, pour]) if (o) props.delete(o);
      me.rot = 0;
      Object.assign(p, { variant: null, eyes: 'center' });
    }
  },
};
