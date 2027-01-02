// A pest? She points at it, and he has swallowed it before she has said anything. "Drop it." He drops it. It is a little wet.
// In a duel the other one looks out of his mouth, and he shakes it a bit, and has to drop it, too.

import { wait, animate, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { arrive, baseOf } from '../travel.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import { killMite } from '../acts.js';
import * as fx from '../particles.js';
import { ledgeOf, pinned } from './weapons.js';
import { grab, homeOf, stuckIn, throwOut } from './caught.js';
import { wolf, comesUp, goesDown, leaps, mouthOf, wags } from './wolfparts.js';

const DROPS = ['#BFE3F2', '#E4F5FB', '#FFFFFF'];
const wet = (x, y, s) => fx.burst(x, y, s, DROPS, 8, 9, 22, 380);

export default {
  label: 'Drop it',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, { s } = me, dir = Math.sign(mite.x - me.x) || me.face || 1, duel = !!mite.foe, base = me.anchor && baseOf(me.anchor);
    const arm = dir > 0 ? 'armR' : 'armL', here = base || ledgeOf(mite);
    let his = null, it = null;
    try {
      setShape(me, 'normal', 'front');
      Object.assign(p, { eyes: dir > 0 ? 'right' : 'left', [arm]: 'hold' });
      his = here && wolf(g, here, me.x - dir * 10 * s, { face: dir });
      if (!his) return;
      const { c } = his;
      await comesUp(g, his, 1, duel ? 180 : 380);
      if (!duel) await wait(260, g);
      // Over her head, his mouth open.
      const mark = pinned(mite, mite.x), at = () => ({ x: mark().x - dir * 9 * s, y: mark().y });
      await leaps(g, his, at, 11, duel ? 460 : 560, t => { if (t > 0.45) c.pose.variant = 'gape'; });
      const under = ledgeOf(mite) || here, q = under.geom();
      if (q) { his.ledge = under; arrive(c, { ledge: under, dx: c.x - q.x1, rest: 'stand' }); setShape(c, 'side', 'side', dir); }
      c.pose.variant = null;
      p[arm] = 'side';
      if (duel) {
        const home = homeOf(mite);
        if (!grab(mite)) { mite.hit = 0; await wait(260, g); await goesDown(g, his, 220); his = null; return; }
        it = stuckIn(me, mite, () => mouthOf(c), dir);
        c.pose.variant = 'gape';
        const said = say(g, 'Drop it.', 420);
        said.catch(() => {});
        await animate(620, g, t => { c.rot = 0.1 * Math.sin(t * 26); });
        c.rot = 0;
        const m = mouthOf(c);
        wet(m.x, m.y, s);
        props.delete(it); it = null;
        await throwOut(g, mite, home, { from: { x: m.x + dir * 3 * s, y: m.y } });
        await said;
      } else {
        mite.hit = 1; mite.alpha = 0;
        fx.star(mouthOf(c).x, mouthOf(c).y, 340);
        // He has nothing in his mouth. He looks at nothing in particular.
        await wait(420, g);
        c.pose.eyes = 'closed'; await wait(260, g); c.pose.eyes = 'center';
        await say(g, 'Drop it.', 900);
        await wait(320, g);
        c.pose.variant = 'gape';
        const m = mouthOf(c);
        Object.assign(mite, { ledge: null, x: m.x, y: m.y, alpha: 1 });
        wet(m.x, m.y, s);
        // Out of his mouth and down to the ground (c.y: where he stands, also when the window goes somewhere else meanwhile).
        await animate(340, g, t => {
          const from = mouthOf(c);
          mite.x = from.x + dir * 6 * s * t;
          mite.y = from.y + (c.y - from.y) * t * t - 6 * s * t * (1 - t);
        });
        wet(mite.x, mite.y, s);
        c.pose.variant = null;
        await wait(200, g);
        killMite(mite);
        p.eyes = 'closed';
        await wags(g, his, 600);
      }
      mite.hit = 0;
      await goesDown(g, his, duel ? 200 : 340); his = null;
    } finally {
      if (his) props.delete(his);
      if (it) props.delete(it);
      if (mite.alpha === 0 && !mite.foe) mite.alpha = 1;
      if (isCurrent(g)) Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' });
    }
  },
};
