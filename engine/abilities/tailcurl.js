// Curling up under its tail, the way a fox sleeps: arms and legs tucked in, it wraps its tail
// around its front (its design's "curl" look, drawn at its own size), eyes shut. Its fire burns
// low: now and then an ember glows up from the tip of its tail and drifts off. Waking, the fire
// flares up all over it and it unfurls. On an edge it sits down to sleep; on the floor it stays
// on its feet.
//
// The "curl" look can say where its tail's tip is ("tip": [col, row] in that drawing); without
// it the embers come from the middle of its front.

import { wait, rand, pick } from '../core.js';
import { applyRest, setShape, snapShape } from '../companion.js';
import { FLOOR } from '../world.js';
import * as fx from '../particles.js';
import { flareUp } from './flare.js';
import { FIRE } from './fireroll.js';

const curlOf = me => me.design.body.variants?.curl;

// Where [col, row] of the curled-up drawing is on screen, at the pixel's middle.
function curledPoint(me, [col, row]) {
  const sh = me.shape, bottom = me.pose.sit ? -1 : -(sh.leg + 1), top = bottom - sh.bh + 1;
  return { x: me.x + (-Math.floor(sh.bw / 2) + col + 0.5) * me.s, y: me.y - me.jump + (top + row + 0.5) * me.s };
}

export default {
  label: 'Curls up under its tail',
  sleep: {
    async fallAsleep(g) {
      const me = g.me, p = me.pose, curl = curlOf(me);
      if (me.anchor?.rest === 'stand' && me.anchor.ledge !== FLOOR) { me.anchor.rest = 'sit'; applyRest(me, me.anchor); }
      if (!curl) return;
      Object.assign(p, { variant: 'curl', legs: 'none', armL: 'none', armR: 'none', eyes: 'closed' });
      me.target = { bw: curl.art[0].length, bh: curl.art.length, leg: 0, view: 'front', face: me.face };
      snapShape(me);
      fx.puff(me.x, me.y - 2 * me.s, me.s);
      await wait(350, g);
    },
    // Embers glowing up from its tail now and then, like a fire banked for the night.
    sleeping(me, now) {
      const curl = curlOf(me);
      if (!curl || now < (me.nextEmber || 0)) return;
      me.nextEmber = now + rand(700, 1500);
      const tip = curl.tip || [curl.art[0].length / 2, curl.art.length / 2], at = curledPoint(me, tip), s = me.s;
      fx.emit({ kind: 'square', x: at.x + rand(-1, 1) * s, y: at.y, vx: rand(-2, 2) * s, vy: -rand(4, 7) * s,
        life: rand(700, 1100), size: rand(0.7, 1), color: pick(FIRE.slice(0, 3)), shrink: true, fade: 1, redraw: 'drift' });
    },
    zeds: me => ({ x: me.x + 2 * me.s, y: (me.bbox ? me.bbox.t : me.y - 12 * me.s) + 2 * me.s }),
    async wakeUp(g) {
      const me = g.me, p = me.pose;
      if (!curlOf(me)) return;
      // Its fire flares up and it unfurls in the middle of it.
      const flare = flareUp(g, 800);
      flare.catch(() => {});                                      // awaited below; cut short, it just stops
      await wait(250, g);
      Object.assign(p, { variant: null, legs: 'stand', armL: 'side', armR: 'side' });
      setShape(me, 'normal', 'front');
      snapShape(me);
      await flare;
    },
  },
};
