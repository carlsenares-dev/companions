// Nobody home (Lodger): something startles it, or nothing does, and in it goes. For a while there's
// only a home standing there. Then an eye comes up behind the roof on its stalk, looks this way and
// that, and is gone; up it comes on the other side; then both. Nothing. Out it gets, as if nothing
// had happened.

import { env, wait, animate, lerp, chance, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { standHere } from '../acts.js';
import { HOME_H, goIn, comeOut } from './homes.js';

const UP = 5;                    // how far an eye comes up over the roof, its pixels

// An eye on its stalk behind its home, `at` pixels from the middle, `up` (0..1) of the way out,
// looking `look` (-1, 0, 1).
function eyeProp(me, at) {
  const eye = { kind: 'eye', owner: me, up: 0, look: 0, shut: false, draw(now) {
    if (eye.up <= 0) return;
    const s = me.s, x = me.x + at * s, y = me.y - (HOME_H + UP) * s + (1 - eye.up) * (UP + 1) * s;
    const box = (c, r, w, h, tag) => { env.ctx.fillStyle = me.look.color(tag, 0, 0, now); env.ctx.fillRect(Math.round(x + c * s), Math.round(y + r * s), w * s, h * s); };
    box(-1, 0, 3, 4, '@C'); box(0, 4, 1, HOME_H - 3, '@c');
    const c = eye.look > 0 ? 0 : -1;
    if (eye.shut) box(c, 2, 2, 1, 'E');
    else { box(c, 1, 2, 3, 'E'); env.ctx.fillStyle = '#FFFFFF'; env.ctx.fillRect(Math.round(x + c * s), Math.round(y + s), s, s); }
  } };
  props.add(eye);
  return eye;
}

// Up they come, look about, and go back down.
async function lookOut(g, eyes, looks) {
  await animate(260, g, t => { for (const e of eyes) e.up = easeOut(t); });
  for (const look of looks) { for (const e of eyes) e.look = look; await wait(330, g); }
  for (const e of eyes) e.shut = true;
  await wait(110, g);
  for (const e of eyes) e.shut = false;
  await wait(150, g);
  await animate(120, g, t => { for (const e of eyes) e.up = lerp(1, 0, t); });
}

export default {
  label: 'Nobody home',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    if (!me.anchor) return;
    standHere(me);
    p.eyes = 'wide';
    await animate(170, g, t => { me.jump = 4 * 2 * me.s * t * (1 - t); });
    me.jump = 0;
    const eyes = [];
    try {
      await goIn(g, { quick: true });
      await wait(900, g);
      eyes.push(eyeProp(me, -3), eyeProp(me, 3));
      const first = chance(0.5) ? 0 : 1;
      await lookOut(g, [eyes[first]], [-1, 1]);
      await wait(420, g);
      await lookOut(g, [eyes[1 - first]], [1, -1]);
      await wait(320, g);
      await lookOut(g, eyes, [-1, 1, -1]);
      await wait(300, g);
      await comeOut(g, { peek: 0 });
      p.eyes = 'center';
      await wait(200, g);
    } finally {
      for (const e of eyes) props.delete(e);
      Object.assign(p, { variant: null, eyes: 'center' });
      setShape(me, 'normal', 'front');
      me.jump = 0;
    }
  },
};
