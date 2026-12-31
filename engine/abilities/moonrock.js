// The horns of the moon rock her to sleep. Her bell swings the other way.
import { animate, easeOut } from '../core.js';
import { props } from '../stage.js';
import { moonProp, motes } from './moonlight.js';
import { letDown } from './letdown.js';

export default {
  label: 'Moon cradle',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let moon;
    function cradle(open, rock) {
      moon ??= moonProp(me, { r: 12, phase: 0.21 });
      const s = me.s;
      me.rotAround = 'feet';
      me.rot = rock;
      me.jump = 5 * s * open;
      Object.assign(moon, { s, alpha: open, glow: open * 0.5,
        x: me.x + Math.sin(rock) * 7 * s, y: me.y - (from ? 12 : 21 * open - 9) * s,
        tilt: rock - Math.PI / 2 });
      p.variant = rock > 0.07 ? 'bellL' : rock < -0.07 ? 'bellR' : null;
    }
    return letDown(spot, g, from, {
      opens: 460, sink: 18, sway: [2, 1940],
      leave: g => animate(490, g, t => cradle(easeOut(t), 0)),
      frame({ open, swing, left }) {
        if (!open) return;
        cradle(open, swing * 0.31);
        p.eyes = open < 1 ? 'wide' : left > 8 ? 'closed' : 'down';
      },
      async lands(g) {
        if (!moon) return;
        cradle(1, 0);
        p.variant = null; p.eyes = 'up';
        await animate(690, g, t => {
          me.jump = 5 * me.s * (1 - easeOut(t));
          moon.x = me.x + 13 * me.s * easeOut(t);
          moon.y = me.y - (12 + 14 * t * t) * me.s;
          moon.r = Math.round(12 - 9 * t);
          moon.tilt = (t - 1) * Math.PI / 2;
          moon.alpha = Math.min(1, (1 - t) * 4);
        });
        motes(me, moon.x, moon.y, moon.light);
      },
      clean: () => props.delete(moon),
    });
  },
};
