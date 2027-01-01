// A double handful of crumpled notes, tipped out and slurped back over the rim.
import { animate, clamp, easeInOut, lerp, wait } from '../core.js';
import { spotPoint, pulse } from '../companion.js';
import { props } from '../stage.js';
import { paperBall } from './burp.js';
import { bodyPoint } from './snooze.js';
import { letDown } from './letdown.js';

const pile = [[-9, 0], [9, 0], [-6, 0], [6, 0], [-3, 0], [3, 0], [0, 0], [-5, 2], [5, 2], [-2, 2], [2, 2]];

export default {
  label: 'Paper cushion',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, balls = [];
    function papers(out, back = 0) {
      const q = spotPoint(me, spot), s = me.s, lip = bodyPoint(me, [5.5, 2]);
      if (!q) return;
      pile.forEach(([x, h], i) => {
        const a = clamp((out - i * 0.021) / 0.45, 0, 1);
        const b = clamp((back - i * 0.055) / 0.45, 0, 1);
        if (!a || b === 1) return props.delete(balls[i]);
        if (!balls[i]) props.add(balls[i] = paperBall(me, lip.x, lip.y));
        const ball = balls[i];
        const side = Math.sign(x) || 1;
        ball.x = lerp(lip.x, q.x + x * s, a * (1 - b)) + side * 8 * s * Math.sin(b * Math.PI);
        ball.y = lerp(lip.y, q.y - h * s, a * a * (1 - b)) - 10 * s * Math.sin(b * Math.PI);
      });
    }
    return letDown(spot, g, from, {
      sink: 38,
      frame({ u }) {
        const tip = easeInOut(Math.min(1, u * 4));
        const right = easeInOut(clamp((u - 0.53) * 3, 0, 1));
        me.rotAround = 'center';
        me.rot = me.face * Math.PI * (tip + right);
        p.variant = u < 0.22 ? null : u < 0.5 ? 'open' : 'empty';
        p.eyes = u < 0.6 ? 'up' : 'down';
        me.jump = 3 * u * me.s;
        papers(u - 0.23);
      },
      async lands(g) {
        me.jump = 3 * me.s;
        p.eyes = 'closed';
        await animate(280, g, t => {
          me.jump = (3 - 2 * Math.sin(t * Math.PI)) * me.s;
          papers(1);
        });
        p.variant = 'open'; p.eyes = 'up';
        await animate(1140, g, t => {
          me.jump = 3 * (1 - t) * me.s;
          papers(1, t);
        });
        p.variant = null; p.eyes = 'wide';
        pulse(me, 'stretch');
        await wait(180, g);
      },
      clean() { for (const ball of balls) props.delete(ball); },
    });
  },
};
