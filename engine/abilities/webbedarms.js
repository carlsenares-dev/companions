// Four arms tucked under, four stretched out. Air puffs out the webs.
import { animate, easeOut, wait } from '../core.js';
import { pointOf } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { tentacleProp } from './tentacle.js';
import { letDown } from './letdown.js';

export default {
  label: 'Webbed arms',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, arms = [];
    const root = d => pointOf(me, [5.5 + 3 * d, 8]);
    let width = 0, high = 0;
    const web = { owner: me, kind: 'web', draw(now) {
      for (const d of [-1, 1]) {
        const q = root(d), px = [];
        for (let x = -3; x <= width; x++) {
          const u = x / (width || 1);
          const top = -Math.round(high * (1 - Math.max(0, u - 0.2) ** 2 * 0.8));
          for (let y = top; y <= -1; y++) px.push([d * x, y, y === top ? '@h' : y < top + 3 ? '@o' : '@h']);
        }
        blit(px, q.x - me.s / 2, q.y - me.s / 2, me.s, now, me.look);
      }
    } };
    function spread(u, puff) {
      if (!arms.length) {
        props.add(web);
        for (const d of [-1, 1]) for (const up of [0, 1]) {
          const from = () => root(d);
          arms.push(tentacleProp(me, { from, bend: d * (up ? -0.44 : -0.22), to() {
            const q = from();
            return { x: q.x + d * width * me.s, y: q.y - (up ? Math.round(high / 2) : 1) * me.s };
          } }));
        }
      }
      width = Math.round(12 * u);
      high = Math.round((14 + puff + (me.rig ? me.rig.top - me.rig.hatTop : 0)) * u);
      for (const arm of arms) { arm.reach = 1; arm.curl = 1.2 - u * 0.2; }
      me.pose.variant = 'tuck';
    }
    return letDown(spot, g, from, {
      opens: 380, sink: 18, sway: [3, 1750],
      leave(g) { me.pose.variant = 'ball'; me.pose.eyes = 'closed'; return wait(250, g); },
      frame({ t, open }) {
        if (!open) return;
        spread(easeOut(Math.min(open, t / 320)), 2 * Math.sin(t / 165));
        me.pose.eyes = 'down';
      },
      async lands(g) {
        if (width) await animate(340, g, t => spread(1 - t, -5 * t));
      },
      clean() { props.delete(web); for (const arm of arms) props.delete(arm); },
    });
  },
};
