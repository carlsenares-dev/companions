import { animate, easeOut } from '../core.js';
import { handPoint } from '../companion.js';
import { props } from '../stage.js';
import { DRAWN, UP } from './archery.js';
import { bareArrow, endOf, ropeProp, arc } from './robinparts.js';
import { letDown } from './letdown.js';

export default {
  label: 'Arrow slide',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, hand = () => handPoint(me, 'L');
    let arrow, rope, path;
    function aim() {
      Object.assign(p, { eyes: 'up', holdArm: 'L', grip: DRAWN, wrist: 1.8, armL: 1.65 });
    }
    function shoot(k) {
      p.grip = k < 0.35 ? UP : null;
      p.wrist = p.grip ? 1.8 : 0;
      p.eyes = k < 1 ? 'up' : 'down';
      p.armL = 1.65 + 0.6 * k;
      if (!arrow) {
        const h = hand(), top = { x: h.x - 6 * me.s, y: 0 };
        arrow = bareArrow(me, { ...h, angle: -0.12 });
        arrow.y -= arrow.len * me.s;
        path = arc(arrow, () => top);
        rope = ropeProp(me, () => endOf(me, arrow), hand);
      }
      Object.assign(arrow, path(k));
    }
    return letDown(spot, g, from, {
      delay: 70, opens: 460, sink: 43,
      async leave(g) {
        aim();
        await animate(320, g, t => { p.armL = 1.35 + t * 0.3; });
        await animate(350, g, shoot);
      },
      frame({ open, left, t }) {
        if (!arrow && open < 0.28) return aim();
        shoot((open - 0.28) / 0.72);
        p.armR = 1.35;
        p.legs = left < 6 ? 'stand' : 'kick';
        me.rot = (0.28 + 0.05 * Math.sin(t / 100)) * open * Math.min(1, left / 8);
      },
      async lands(g) {
        p.grip = null; p.wrist = 0;
        if (!rope) return;
        p.variant = 'wink';
        await animate(460, g, t => {
          p.armL = 2.25 * (1 - easeOut(t));
          rope.shown = 1 - t;
          arrow.y = -arrow.len * me.s * t * t;
        });
      },
      clean() { props.delete(rope); props.delete(arrow); },
    });
  },
};
