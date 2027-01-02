// A throne of cloud: it waves its hand and a white cloud billows up behind and under it, a seat
// with a high back. It leans its thunderbolt against the cloud, climbs up and sits enthroned, legs
// hanging, and strokes its beard, looking out over its domain this way and that, lightning
// flickering now and then in the throne's back. Then it gets down, takes its bolt again, and the
// throne melts away.
//
// He needs block arms and the thunderbolt he carries (weapons.js) for that; somebody painted just sits there and looks
// about, on a cloud as large as it takes.

import { wait, animate, lerp, rand, pick, easeOut, easeInOut, may } from '../core.js';
import { setShape, pulse, standHere } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { EMPTY, weaponOf, itemProp, onSurface } from './weapons.js';
import { blit, sprite } from '../pixels.js';
import { cloud, crackle, lightningOf, WHITE_CLOUD } from './lightning.js';
import { fitted, painted } from './anybody.js';

const HIGH = 5;                         // how high it sits, its pixels, for a body 19 to 23 high
const STROKE = [-1.05, -1.45];          // its arm's turn, hand at its beard and drawn down it (radians)

// A small cloud, a little bluer than the throne: its puffs show on both sides of him.
const SEAT = sprite(`
..LLL.........LLL..
.LMMML..LLL..LMMML.
LMMMMMLLMMMLLMMMMML
MMMMMMMMMMMMMMMMMMM
SMMMMSSMMMMMSSMMMMS
.SUUSSSUUUUUSSSUUS.
`, { L: '#FFFFFF', M: '#E8EEF9', S: '#CAD6EB', U: '#A8B8D6' });

// A little cloud seats him just off the ground while he smooths his beard.
async function quiet(g) {
  standHere(g.me);
  const { me } = g, { pose: p, target, jump } = me, { sit, eyes, armL, armsFront } = p;
  const { leg } = me.shapes.normal;
  const seat = { kind: 'cloud', owner: me, alpha: 0, draw(now) {
    blit(SEAT, me.x - 9.5 * me.s, me.y - 6 * me.s, me.s, now, null);
  } };
  const lift = k => {
    seat.alpha = k;
    me.jump = (leg + 3 * k) * me.s;
  };
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'down';
    await wait(800, g);
    props.add(seat);
    p.sit = true; lift(0);
    await animate(1800, g, t => lift(easeInOut(t)));
    p.armsFront = true;
    await animate(1300, g, t => { p.armL = STROKE[1] * easeInOut(t); });
    p.eyes = 'closed';
    await animate(1800, g, t => { p.armL = lerp(STROKE[1], STROKE[0], easeInOut(t)); });
    await wait(1200, g);
    await animate(1200, g, t => { p.armL = STROKE[0] * (1 - easeInOut(t)); });
    p.eyes = 'center';
    await animate(1800, g, t => lift(1 - easeInOut(t)));
  } finally {
    props.delete(seat);
    Object.assign(p, { sit, eyes, armL, armsFront });
    me.jump = jump; me.target = target;
  }
}

export default {
  label: 'Cloud throne',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, s = me.s, p = me.pose, colors = lightningOf(me), base = { x: me.x, y: me.y };
    setShape(me, 'normal', 'front');
    await wait(150, g);
    const { bw, bh, leg } = me.shapes.normal, wide = n => fitted(n, bw, 13, 18), tall = n => fitted(n, bh + leg, 19, 23), high = tall(HIGH), bolt = !painted(me);
    let back = null, seat = null, leaning = null, spark = null;
    try {
      // A wave of its hand, and the cloud billows up behind and under it.
      p.armL = 'up'; p.eyes = 'up';
      back = cloud(me, { x: base.x, y: base.y, w: wide(30), h: tall(22), colors: WHITE_CLOUD, grow: 0, front: false });
      seat = cloud(me, { x: base.x, y: base.y + s, w: wide(26), h: tall(7), colors: WHITE_CLOUD, grow: 0 });
      await animate(700, g, t => {
        const k = easeOut(t);
        back.grow = k; seat.grow = k;
        if (Math.random() < 0.6) fx.emit({ kind: 'square', x: base.x + rand(-1, 1) * wide(11) * s, y: base.y - rand(0, 8) * s, vx: rand(-3, 3) * s, vy: -rand(4, 9) * s, life: 500, size: rand(1, 1.8), color: pick(WHITE_CLOUD), shrink: true, fade: 0.7 });
      });
      p.armL = 'side';
      // Its bolt leaned against the cloud beside it, crackling softly.
      if (bolt) {
        p.grip = EMPTY;
        const at = onSurface(me, base.x + 8 * s);
        leaning = itemProp(me, weaponOf(me), { x: at, y: base.y - 3 * s, angle: 0.25 });
        spark = crackle(me, () => ({ x: leaning.x, y: leaning.y - 2 * s }), { r: 2, every: 140, colors, sparks: 0.1 });
      }
      // Up it climbs, and sits enthroned.
      await animate(300, g, t => { me.jump = high * s * Math.sin(Math.PI / 2 * t) + 3 * s * Math.sin(Math.PI * t); });
      Object.assign(p, { sit: true, eyes: 'center' });
      me.jump = high * s;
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
      await animate(260, g, t => { me.jump = high * s * (1 - t * t); });
      me.jump = 0;
      pulse(me, 'squash');
      spark?.stop(); spark = null;
      if (leaning) props.delete(leaning);
      leaning = null;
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
