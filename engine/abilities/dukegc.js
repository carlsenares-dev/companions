// Java's garbage collector, with a real broom. Every pest and the duel stand-in use the same sweep.
import { wait, animate, clamp, lerp } from '../core.js';
import { setShape, handPoint } from '../companion.js';
import { miteTo, killMite } from '../acts.js';
import { baseOf, walkOn } from '../travel.js';
import { props } from '../stage.js';
import { broomProp } from './dukeprops.js';
import * as fx from '../particles.js';

async function collect(g, mite) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1;
  const base = me.anchor && baseOf(me.anchor), q = base?.geom();
  me.moving = true;
  let broom;
  try {
    if (q && Math.abs(mite.y - me.y) < 8 * s) {
      const x = clamp(mite.x - dir * 11 * s, q.x1 + 8 * s, q.x2 - 8 * s);
      await walkOn(base, x, g, { stayTurned: true });
    }
    setShape(me, 'side', 'side', dir);
    p.armR = 0.7;
    await miteTo(g, mite, me.x + dir * 11 * s, 350);
    await wait(180, g);
    broom = broomProp(me, () => handPoint(me, 'R'));
    broom.angle = -dir * 0.65;
    await wait(300, g);
    await animate(260, g, t => { broom.angle = dir * lerp(-0.65, -0.05, t); p.armR = lerp(0.7, 1.2, t); });
    // The blow is judged here in a duel, before any movement takes hold of the other fighter.
    mite.hit = 1;
    const x0 = mite.x, y0 = mite.y;
    fx.burst(x0, y0 - 2 * s, s, ['#EBCB73', '#FFFFFF', ...mite.colors], 9, 8, 25, 350);
    mite.ledge = null;
    await animate(460, g, t => {
      mite.x = x0 + dir * 16 * s * t; mite.y = y0 - Math.sin(t * Math.PI) * 6 * s;
      broom.angle = dir * (0.05 + t * 0.7);
    });
    mite.hit = 0;
    killMite(mite);
    await wait(250, g);
  } finally {
    if (broom) props.delete(broom);
    me.moving = false;
    p.armR = 'side';
    const geo = base?.geom();
    if (geo && me.anchor) me.anchor = { ...me.anchor, dx: me.x - geo.x1 };
  }
  setShape(me, 'normal', 'front');
  await wait(180, g);
}

export default {
  label: 'Garbage-collects pests',
  attack: collect,
  moves: [{ id: 'sweep', move: { label: 'Sweeps with his broom', attack: collect }, duel: 1, reach: 19 }]
};
