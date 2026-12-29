// Aphrodite admires herself in her hand mirror (her own sign, the circle and handle of the mirror, ♀).
// Side-on, she swaps her rose for a golden hand mirror with a twinkle and holds it up before her
// face. A shine runs across the glass; she tilts her head this way and that, pleased, and blows a
// kiss at her reflection, a little heart popping off the glass; then the mirror is gone again in a
// twinkle and her rose is back in her hand.
//
// It needs block arms and a "mirror" among her own items, its glass in letters M and m.

import { wait, animate, lerp, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import * as fx from '../particles.js';
import { holdAt, carryAngle, gripAngle, fist, along } from './weapons.js';
import { floatHeart } from './hearts.js';

const UP = 1.95, TILT = 0.85;   // her arm's turn up from hanging, and the mirror's lean forward: held up before her face
const GLASS = 4;             // from her fist to the middle of the glass (its pixels)

export default {
  label: 'Looks in mirror',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.random() < 0.5 ? 1 : -1;
    if (me.anchor?.rest === 'lean') return;
    setShape(me, 'side', 'side', dir);
    await wait(220, g);
    const a0 = carryAngle(me), glass = () => along(me, fist(me), gripAngle(me), GLASS);
    try {
      // Her rose becomes a golden hand mirror, and up it comes before her face.
      fx.star(me.x + dir * 5 * s, me.y - 6 * s, 380);
      p.grip = 'mirror';
      await animate(380, g, t => holdAt(me, lerp(0, UP, easeOut(t)), lerp(a0, TILT, easeOut(t))));
      p.eyes = dir > 0 ? 'right' : 'left';
      // A shine runs across the glass.
      await wait(300, g);
      fx.star(glass().x, glass().y, 420);
      await wait(400, g);
      // She tilts her head this way and that, pleased.
      me.rotAround = 'feet';
      await animate(700, g, t => { me.rot = Math.sin(t * Math.PI * 2) * 0.06; });
      me.rot = 0;
      p.eyes = 'closed';
      await wait(350, g);
      p.eyes = dir > 0 ? 'right' : 'left';
      // A kiss for her reflection.
      pulse(me, 'sideSquash');
      floatHeart(me, glass().x, glass().y - 2 * s, { size: 1, vx: -dir * 1.5 });
      await wait(700, g);
      await animate(320, g, t => holdAt(me, lerp(UP, 0, easeInOut(t)), lerp(TILT, a0, easeInOut(t))));
      fx.star(me.x + dir * 5 * s, me.y - 6 * s, 380);
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(200, g);
  },
};
