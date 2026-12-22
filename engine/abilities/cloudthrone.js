// A throne of cloud: it waves its hand and a white cloud billows up behind and under it, a seat
// with a high back. It leans its thunderbolt against the cloud, climbs up and sits enthroned, legs
// hanging, and strokes its beard, looking out over its domain this way and that, lightning
// flickering now and then in the throne's back. Then it gets down, takes its bolt again, and the
// throne melts away.
//
// It needs block arms and a thunderbolt it carries (weapons.js).

import { wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { EMPTY, weaponOf, itemProp, onSurface } from './weapons.js';
import { cloud, crackle, lightningOf, WHITE_CLOUD } from './lightning.js';

const HIGH = 5;                         // how high it sits, its pixels
const STROKE = [-1.05, -1.45];          // its arm's turn, hand at its beard and drawn down it (radians)

export default {
  label: 'Sits on a cloud throne',
  async idle(g) {
    const me = g.me, s = me.s, p = me.pose, colors = lightningOf(me), base = { x: me.x, y: me.y };
    setShape(me, 'normal', 'front');
    await wait(150, g);
    let back = null, seat = null, leaning = null, spark = null;
    try {
      // A wave of its hand, and the cloud billows up behind and under it.
      p.armL = 'up'; p.eyes = 'up';
      back = cloud(me, { x: base.x, y: base.y, w: 30, h: 22, colors: WHITE_CLOUD, grow: 0, front: false });
      seat = cloud(me, { x: base.x, y: base.y + s, w: 26, h: 7, colors: WHITE_CLOUD, grow: 0 });
      await animate(700, g, t => {
        const k = easeOut(t);
        back.grow = k; seat.grow = k;
        if (Math.random() < 0.6) fx.emit({ kind: 'square', x: base.x + rand(-11, 11) * s, y: base.y - rand(0, 8) * s, vx: rand(-3, 3) * s, vy: -rand(4, 9) * s, life: 500, size: rand(1, 1.8), color: pick(WHITE_CLOUD), shrink: true, fade: 0.7 });
      });
      p.armL = 'side';
      // Its bolt leaned against the cloud beside it, crackling softly.
      p.grip = EMPTY;
      const at = onSurface(me, base.x + 9 * s);
      leaning = itemProp(me, weaponOf(me), { x: at, y: base.y - 5 * s, angle: 0.25 });
      spark = crackle(me, () => ({ x: leaning.x, y: leaning.y - 3 * s }), { r: 2, every: 140, colors, sparks: 0.1 });
      // Up it climbs, and sits enthroned.
      await animate(300, g, t => { me.jump = HIGH * s * Math.sin(Math.PI / 2 * t) + 3 * s * Math.sin(Math.PI * t); });
      Object.assign(p, { sit: true, eyes: 'center' });
      me.jump = HIGH * s;
      pulse(me, 'squash');
      await wait(500, g);
      // It strokes its beard, looking out over its domain.
      p.armR = STROKE[0];
      const looks = ['left', 'center', 'right', 'center', 'left'];
      for (let k = 0; k < 6; k++) {
        if (k % 2 === 0) p.eyes = looks[k / 2];
        await animate(420, g, t => { p.armR = lerp(STROKE[0], STROKE[1], easeInOut(t)); });
        await animate(260, g, t => { p.armR = lerp(STROKE[1], STROKE[0], easeInOut(t)); });
        if (Math.random() < 0.4) back.flicker = 0.25; else back.flicker = 0;
        await wait(rand(150, 420), g);
      }
      back.flicker = 0;
      Object.assign(p, { armR: 'side', eyes: 'center' });
      await wait(400, g);
      // Down it gets, takes its bolt, and the throne melts away.
      p.sit = false;
      await animate(260, g, t => { me.jump = HIGH * s * (1 - t * t); });
      me.jump = 0;
      pulse(me, 'squash');
      spark.stop(); spark = null;
      props.delete(leaning); leaning = null;
      p.grip = null;
      const b = back, c = seat;
      back = seat = null;
      animate(800, g, t => { for (const q of [b, c]) Object.assign(q, { alpha: 1 - t, grow: 1 + t * 0.2 }); })
        .then(() => { props.delete(b); props.delete(c); }, () => { props.delete(b); props.delete(c); });
      await wait(400, g);
    } finally {
      spark?.stop();
      for (const q of [back, seat, leaning]) if (q) props.delete(q);
      Object.assign(p, { sit: false, grip: null, armR: 'side', armL: 'side', eyes: 'center' });
      me.jump = 0;
    }
  },
};
