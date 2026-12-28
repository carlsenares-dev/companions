// Sleeping the way a little star does (Spark): it goes to a corner of what it's on (cornerOf in
// cornernap.js; where it is when there's none), settles down a little lower with its eyes shut and
// its glow comes on, a warm halo around it all through its nap that swells and fades as it breathes
// (and it rises and sinks with it), and now and then a speck of sparkle drifts up off it. Waking,
// it shines up bright for a moment.

import { napTint, endDrawing } from './temporary.js';
import { animate, rand, pick, wait, clamp } from '../core.js';
import { aboveHead, pulse, setShape } from '../companion.js';
import { travelTo } from '../travel.js';
import { props } from '../stage.js';
import { clockNow } from '../clock.js';
import * as fx from '../particles.js';
import { cornerOf } from './cornernap.js';
import { glowProp } from './headglow.js';
import { starlightOf } from './starlight.js';
import { RAINBOW, glowing, middleOf as middle } from './twinkle.js';

const GLOW = 1.4;                // how bright and wide its halo is asleep (waking, it flashes up to 1.6)
const REACH = 16;                // how far its halo reaches at power 1, its pixels (it reaches past its points)
const ON = 400;                  // ms its glow takes to come on
const SINK = 1;                  // how much lower it floats asleep, its pixels (it breathes a pixel up and down from there)

const halos = new WeakMap();


export default {
  label: 'Glowing nap',
  sleep: {
    cutShort(me) { endDrawing(me); delete me.nextSpeck; },
    async fallAsleep(g) {
      const me = g.me, corner = cornerOf(me);
      if (corner) await travelTo(corner, g);
      setShape(me, 'normal', 'front');
      me.pose.eyes = 'closed';
      pulse(me, 'squash');
      // Its halo comes on (sleeping turns it up as it breathes). It's lit only while the halo is on
      // stage, so a nap cut short (its things cleared away) leaves it as it was.
      const light = starlightOf(me), halo = glowProp(me, { power: 0, r: REACH, pulse: 0, at: () => middle(me), colors: [light[2], light[3]] });
      halo.on = clockNow();
      halos.set(me, halo);
      const lit = glowing(me, 0.18);
      napTint(me, c => (props.has(halo) ? lit(c) : c));
      await wait(200, g);
    },
    // The halo swells and fades as it breathes, and a speck of sparkle drifts up now and then.
    sleeping(me, now) {
      const halo = halos.get(me);
      if (halo) halo.power = clamp((now - halo.on) / ON, 0, 1) * (GLOW + 0.15 * Math.sin(now / 1100));
      me.bob = Math.round((SINK + 0.5 - 0.5 * Math.sin(now / 1100)) * me.s);
      if (now > (me.nextSpeck || 0)) {
        if (me.nextSpeck) {
          const m = middle(me), s = me.s;
          fx.emit({ kind: 'square', x: m.x + rand(-6, 6) * s, y: m.y + rand(-4, 2) * s, vx: rand(-1, 1) * s, vy: -rand(3, 6) * s,
            life: rand(900, 1400), size: rand(0.35, 0.55), color: pick([starlightOf(me)[1], ...RAINBOW]), shrink: true, fade: 0.8 });
        }
        me.nextSpeck = now + rand(700, 1600);
      }
    },
    zeds: aboveHead,
    async wakeUp(g) {
      const me = g.me, halo = halos.get(me);
      halos.delete(me);
      me.nextSpeck = 0;
      if (!halo) return;
      // It shines up bright, a twinkle, and the light goes back into it.
      const p0 = halo.power;
      await animate(260, g, t => { halo.power = p0 + (1.6 - p0) * t; });
      fx.star(me.x, middle(me).y - 9 * me.s, 500);
      await animate(500, g, t => { halo.power = 1.6 * (1 - t); });
      props.delete(halo);
      endDrawing(me);
    },
  },
};
