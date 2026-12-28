// Uses if present: no looks, points or letters (with block arms, "weapon" in its moves: the item it swings, one of its "items", its "grip" at the handle, or a shared one).
//
// A sword swing: it turns side-on to the pest with the sword in its hand and lets the pest come,
// then raises the sword over its head and brings it down in one quick chop, leaning into it, the
// blade leaving a white sweep behind. The arm stays one rigid block that turns at the shoulder and
// the sword turns with it (pose.grip). The first chop knocks the pest back, the second finishes it.
// In a duel it is one chop.
//
// Turning the sword with the arm takes block arms: the plain sword, or the design's "weapon", drawn
// pointing up from its handle. With any other arms it fights with the plain sword the way everyone
// does (acts.js).

import { wait, animate, easeOut, lerp } from '../core.js';
import { setShape } from '../companion.js';
import * as fx from '../particles.js';
import { killMite, miteTo, attackWith } from '../acts.js';
import { along, fist, gripAngle, itemPx, reachOf } from './weapons.js';
import { armsOf, inFront } from './anybody.js';

// The arm's angle out from hanging down (radians, toward the front), and the wrist's turn, which
// tilts the blade down toward the front so it lands on the ground in front of it.
const READY = 0.5, RAISED = 3.0, STRIKE = 0.2, WRIST = Math.PI / 4;
const LEAN = 0.07;             // how far it leans back to raise the sword, and into the chop
const SWEEP = ['#FFFFFF', '#F1F4F7', '#DDE3EA'];

// Turns the arm (and leans the body) from one angle to another over ms, `ease` shaping the speed.
async function armTo(g, [from, lean0], [to, lean1], ms, ease, onFrame) {
  const me = g.me, dir = me.target.face;
  await animate(ms, g, t => {
    const k = ease(t);
    me.pose.armR = lerp(from, to, k); me.rot = dir * lerp(lean0, lean1, k);
    onFrame?.();
  });
}

export default {
  label: 'Weapon swing',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1;
    if (armsOf(me) !== 'block') return attackWith('sword')(g, mite);
    const own = me.design.moves?.weapon, sword = own && itemPx(me, own).length ? own : 'swordUp';
    const blade = reachOf(itemPx(me, sword)), tip = () => me.rig && along(me, fist(me), gripAngle(me), blade);
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    const ready = [READY, 0], raised = [RAISED, -LEAN], strike = [STRIKE, LEAN], close = me.x + dir * inFront(me, 7) * s;
    try {
      // Out comes the sword, held ready, and the pest comes at it.
      Object.assign(p, { holdArm: 'R', grip: sword, wrist: WRIST });
      await armTo(g, [0, 0], ready, 160, easeOut);
      await miteTo(g, mite, close, 650);
      // (In a duel once: the other one is knocked away by it or has got out of its way, and nobody is there for a second one.)
      for (let k = 0; k < (mite.foe ? 1 : 2) && mite.alive; k++) {
        await armTo(g, ready, raised, 170, easeOut);                       // up over its head...
        await wait(70, g);
        let last = tip();
        await armTo(g, raised, strike, 110, t => t * t, () => {           // ...and down, faster and faster
          const q = tip();
          if (!q || !last || me.pose.armR > 2) { last = q; return; }
          // The sweep: a white trail along the path of the tip, in front of it.
          const n = Math.ceil(Math.hypot(q.x - last.x, q.y - last.y) / (0.6 * s));
          for (let i = 1; i <= n; i++) {
            fx.emit({ kind: 'square', x: lerp(last.x, q.x, i / n), y: lerp(last.y, q.y, i / n), life: 200, size: 0.55, color: SWEEP[i % SWEEP.length], fade: 0.9 });
          }
          last = q;
        });
        mite.hit = 1;
        fx.burst(mite.x, mite.y - 2 * s, s, ['#FFFFFF', '#E9E2D8'], 6, 7, 40, 300);
        if (k === 0) {
          await miteTo(g, mite, mite.x + dir * 5 * s, 160);                // knocked back
          mite.hit = 0;
          await armTo(g, strike, ready, 180, easeOut);
          if (mite.foe) break;
          await wait(140, g);
          await miteTo(g, mite, close, 300);                                // and it comes back for more
        } else {
          await wait(180, g);
          killMite(mite);
          await armTo(g, strike, ready, 220, easeOut);
        }
      }
      await wait(mite.foe ? 60 : 200, g);
    } finally {
      Object.assign(p, { grip: null, wrist: 0, armR: 'side' });            // the sword goes away
      me.rot = 0;
    }
    setShape(me, 'normal', 'front');
    await wait(180, g);
  },
};
