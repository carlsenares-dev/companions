// The tail loses speed and the hindquarters drop first.
import { animate, wait } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { rotorProp } from './curlytail.js';
import { letDown } from './letdown.js';

export default {
  label: 'Tail first',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let rotor;
    function spin(turns) {
      setShape(me, 'side', 'side');
      p.variant = 'bare';
      (rotor ??= rotorProp(me)).spin = turns;
    }
    return letDown(spot, g, from, {
      opens: 400, sink: 18, sway: [3, 1500],
      async leave(g) {
        setShape(me, 'side', 'side');
        await animate(280, g, t => { p.tail = 0.5 * Math.sin(t * Math.PI * 6); });
        await animate(300, g, t => spin(1 + 8 * t));
      },
      frame({ open, left, t }) {
        if (!open) return;
        const turning = Math.min(1, left / 22) * open;
        spin(10 * Math.sqrt(turning));
        me.rotAround = 'center';
        me.rot = me.face * (0.43 * turning - 0.42 * Math.max(0, 1 - left / 6));
        // It checks its descent, then drops the last few pixels all at once.
        me.bob = -Math.round(3 * me.s * Math.min(1, left / 2) * Math.max(0, 1 - left / 14) ** 2);
        Object.assign(p, { legs: 'walk', stride: t / 85, eyes: left < 4 ? 'closed' : 'down' });
      },
      async lands(g) {
        if (!rotor) return;
        props.delete(rotor);
        Object.assign(p, { variant: 'tailout', eyes: 'wide', sit: true, legs: 'none' });   // on its bottom (legs that hang would be in the ground)
        pulse(me, 'sideSquash');
        await wait(120, g);
        p.variant = 'tailhalf'; await wait(90, g);
        p.variant = null;
        await animate(230, g, t => { p.tail = 0.45 * Math.sin(4 * Math.PI * t) * (1 - t); });
        p.sit = false; p.legs = 'stand';
        setShape(me, 'normal');
        await wait(160, g);
      },
      clean: () => props.delete(rotor),
    });
  },
};
