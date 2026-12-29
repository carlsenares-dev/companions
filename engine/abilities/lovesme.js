// Aphrodite and her rose: she lifts it to her face, shuts her eyes and breathes it in, with a dreamy
// sigh and a heart or two. Then she plays "loves me, loves me not" with it: holding it out, she
// plucks its petals one by one, each fluttering down, a little pink heart for "loves me" and a grey
// one sinking for "loves me not"... down to the last: loves me! Hearts burst out, she hops for joy,
// and with a twinkle her rose is whole again.
//
// It needs block arms and a "rose" among her own items (the one she carries).

import { wait, animate, rand, pick } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { happyHop } from '../acts.js';
import { EMPTY, itemProp, fist } from './weapons.js';
import { floatHeart, heartBurst, petals, petalsOf } from './hearts.js';

const GREY = ['#F2EEF2', '#B9B0BC', '#8E8494'];
// Its petals, plucked in this order (their places from the handle in her hand); the last two stay.
const PLUCKS = [[-1, -4], [1, -4], [-1, -3], [1, -3], [0, -5]];

export default {
  label: 'Loves me?',
  size: 'small',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose;
    if (me.anchor?.rest === 'lean') return;
    setShape(me, 'normal', 'front');
    await wait(150, g);
    let rose = null;
    try {
      // She breathes in its scent, eyes shut, and sighs.
      p.armR = 'reach';
      await wait(300, g);
      p.eyes = 'closed';
      pulse(me, 'stretch');
      await wait(700, g);
      fx.puff(me.x + 4 * s, me.y - 10 * s, s * 0.35, '#FFFFFF');
      floatHeart(me, me.x + 4 * s, me.y - 16 * s, { size: 1 });
      await wait(500, g);
      // She holds it out and plucks its petals: loves me, loves me not...
      Object.assign(p, { armR: 'hold', eyes: 'right' });
      await wait(250, g);
      p.grip = EMPTY;
      rose = itemProp(me, 'rose', { ...fist(me), front: true });
      const stick = () => Object.assign(rose, fist(me));
      for (const [k, [c, r]] of PLUCKS.entries()) {
        await animate(420, g, stick);
        const petal = rose.px.find(([pc, pr]) => pc === c && pr === r);
        rose.px = rose.px.filter(q => q !== petal);
        const at = { x: rose.x + c * s, y: rose.y + r * s };
        fx.emit({ kind: 'square', x: at.x, y: at.y, vx: rand(-4, 4) * s, vy: -rand(2, 5) * s, g: 9 * s, life: 1300, size: 0.8, color: pick(petalsOf(me)), wobble: true, fade: 1 });
        p.armR = 1.35;                                              // a little tug
        const yes = k % 2 === 0, over = { x: me.x + 2 * s, y: me.y - 19 * s };
        if (yes) floatHeart(me, over.x, over.y, { size: 0, vx: 0, vy: -4 });
        else floatHeart(me, over.x, over.y, { size: 0, vx: 0, vy: 3, colors: GREY });
        await animate(120, g, stick);
        p.armR = 'hold';
      }
      // ...loves me!
      await animate(300, g, stick);
      heartBurst(me, me.x, me.y - 18 * s, 8, 14);
      p.eyes = 'closed';
      await happyHop(g, 2);
      // A twinkle, and her rose is whole again.
      fx.star(rose.x, rose.y - 4 * s, 420);
      petals(me, rose.x, rose.y - 4 * s, 4, 2);
      props.delete(rose); rose = null;
      Object.assign(p, { grip: null, eyes: 'center', armR: 'side' });
      await wait(300, g);
    } finally {
      if (rose) props.delete(rose);
      Object.assign(p, { grip: null, armR: 'side', eyes: 'center' });
    }
    await wait(200, g);
  },
};
