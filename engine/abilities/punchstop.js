// A fistful of air just short of the floor. The recoil buys a soft landing.
import { wait, clamp, easeOut } from '../core.js';
import { props } from '../stage.js';
import { turnTo } from './jump.js';
import { flash, punchArm, shoulder } from './flashpunch.js';
import { letDown, fallen, fallTime } from './letdown.js';

export default {
  label: 'Punch brake',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let arm, ring, hit, age;
    return letDown(spot, g, from, {
      flight({ height, pace }) {
        turnTo(me, me.face);
        const gap = Math.min(4, height / 2), stop = height - gap;
        hit = fallTime(stop, pace);
        return { duration: hit + 0.46, at(t) {
          age = t - hit;
          const u = Math.max(0, (age - 0.1) / 0.36);
          const down = age < 0 ? fallen(t, pace) : stop + gap * u * u - 10 * u * (1 - u);
          return { down, open: 1, across: easeOut(Math.min(1, t / (hit || 1))),
            rot: me.face * 0.38 * clamp(-age * 6, 0, 1) };
        } };
      },
      frame() {
        me.rotAround = 'center';
        p.eyes = me.face > 0 ? 'right' : 'left';
        p.variant = age < -0.38 ? null : age < 0 ? 'cock' : age < 0.1 ? 'armless' : null;
        if (age >= 0 && !ring) {
          const at = shoulder(me);
          at.y = me.y + 3 * me.s;
          arm = punchArm(me, at);
          props.add(arm);
          ring = flash(me, at.x, at.y, 0.82);
          ring.draw = ring.drawFront; delete ring.drawFront;
        }
        if (age >= 0.1) props.delete(arm);
      },
      async lands(g) {
        turnTo(me, 0); p.variant = 'in'; await wait(190, g);
        p.variant = 'out'; await wait(180, g);
      },
      clean() { props.delete(arm); props.delete(ring); turnTo(me, 0); },
    });
  },
};
