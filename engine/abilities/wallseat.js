// The wall goes down. He sits quite still, apart from his shoes.
import { animate, easeOut } from '../core.js';
import { props } from '../stage.js';
import { wallProp, wallUp, rocks } from './humptyparts.js';
import { letDown } from './letdown.js';

const HIGH = 8;

export default {
  label: 'Sits on a wall',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let wall;
    function seat(up) {
      wall ??= wallProp(me, () => me, HIGH);
      wall.up = up;
      const n = Math.round(HIGH * up);
      me.jump = n * me.s;
      p.sit = n >= 2;
    }
    return letDown(spot, g, from, {
      delay: 0, opens: 240, sink: 21,
      leave(g) {
        seat(0);
        return wallUp(g, wall, HIGH, 360);
      },
      frame({ t, u }) {
        seat(easeOut(Math.min(1, t / 260 + u ** 4 + (from ? 1 : 0))));
        p.variant = 'proud'; p.eyes = 'center';
        p.armL = p.armR = 'side';
        p.legs = 'stand';
        p.legsTurn = 0.65 * Math.sin(t / 145);
      },
      async lands(g) {
        seat(1);
        p.legsTurn = 0;
        await rocks(g, -0.13, 420);
        p.eyes = 'down';
        await animate(720, g, t => seat(1 - t * t));
        p.eyes = 'center';
        await rocks(g, 0.08, 250);
      },
      clean: () => props.delete(wall),
    });
  },
};
