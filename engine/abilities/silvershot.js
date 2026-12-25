// A single perfect shot: she turns side-on, the bow comes off her back, and she raises it and draws
// slowly. A moment of stillness, a glint runs along the arrowhead, and she looses: the arrow streaks
// straight to the pest with a thin line of silver behind it, and one arrow is all it takes. It
// sticks in the ground there, quivering. She holds the pose a breath, then lowers the bow.
//
// It needs her bow and arrow (archery.js).

import { wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { killMite } from '../acts.js';
import { takeBow, putAway, swing, aimAt, drawBow, loose, fly, arrowTip, markOf, lodge, streak, lower } from './archery.js';
import { moonOf, glint, flare } from './moonlight.js';

export default {
  label: 'A single perfect shot',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, dir = Math.sign(mite.x - me.x) || 1, light = moonOf(me);
    let arrow = null;
    try {
      await takeBow(g, dir);
      await swing(g, aimAt(me, markOf(mite)), 280);
      await drawBow(g, 460);
      me.pose.armR = aimAt(me, markOf(mite));
      // Stillness, and a glint along the arrowhead.
      const tip = arrowTip(me);
      glint(me, tip.x, tip.y, { arm: 2, life: 460 });
      await wait(480, g);
      arrow = await loose(g);
      streak(me, tip, arrow, light[1]);
      await fly(g, arrow, () => markOf(mite), { speed: 360 });
      const hit = markOf(mite);
      mite.hit = 1;
      flare(me, hit.x, hit.y, light, { n: 10, speed: 11, arm: 2 });
      killMite(mite);
      lodge(me, arrow, mite);
      arrow = null;
      await wait(420, g);                                   // she holds the pose a breath
      await lower(g);
    } finally {
      if (arrow) props.delete(arrow);
      putAway(me);
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
