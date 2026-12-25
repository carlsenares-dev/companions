// The Spartoi, the sown men: the warriors that sprang up out of the ground where the teeth of the
// dragon of Ares were sown. The ground cracks open around the pest, glowing, and they burst up out
// of the earth on both sides of it, small hoplites in the companion's own image, spears at the
// ready; they drive their spears into it one after another, raise them high, and sink back into
// the ground.
//
// They're the companion itself, drawn small (its own design and look, so they wear its outfit:
// legionaries for Mars), and need what its spear thrust needs (thrust.js): block arms and a spear.

import { wait, animate, lerp, clamp, rand, pick, easeOut, easeInOut } from '../core.js';
import { makeCompanion, drawCompanion } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, onSurfaceOf, pinned } from './weapons.js';
import { fireOf } from './fire.js';
import { farSide } from './water.js';

const AT = [-1, 1, 2];           // where they rise around the pest, in steps of SPACING (toward the companion: -)
const SPACING = 9;               // its pixels
const DIRT = ['#8C7B6B', '#6E5F51', '#A89584', '#C4B9AA'];
const READY = 0.35, BACK = -0.3, LUNGE = 1.0;   // their arms' turn out from hanging (as thrust.js)
const LEVEL = Math.PI / 2 + 0.12;

export default {
  label: 'The Spartoi',
  async attack(g, mite) {
    const me = g.me, s = me.s, dir = Math.sign(mite.x - me.x) || 1, fire = fireOf(me), weapon = weaponOf(me), duel = !!mite.foe;
    const small = Math.max(1, Math.round(s * 0.6)), reach = reachOf(itemPx(me, weapon));
    // The warriors, still under the ground where they'll rise around it (and stay).
    const men = AT.map(k => {
      const c = makeCompanion(me.design, small);
      c.look = me.look; c.view = 'side'; c.shape = { ...c.shapes.side }; c.sink = 1; c.alpha = 1;
      c.spot = pinned(mite, onSurfaceOf(mite, (k > 0 ? farSide(mite, dir) : mite.x) + k * dir * SPACING * s, 4 * s));
      Object.assign(c, c.spot());
      c.face = Math.sign(mite.x - c.x) || -k;
      c.pose.grip = weapon;
      return c;
    });
    const hold = holdAt, a0 = carryAngle(me);
    men.forEach(c => hold(c, 0, a0));
    const army = { kind: 'spartoi', owner: me, alpha: 1, draw(now) { for (const c of men) drawCompanion(c, now); } };
    props.add(army);
    // Keeps them where they rose (a window may move), facing it.
    const stand = () => men.forEach(c => { Object.assign(c, c.spot()); c.face = Math.sign(mite.x - c.x) || c.face; });
    try {
      // The ground cracks open, glowing, and they burst up out of it one after another.
      for (const c of men) {
        for (let k = 0; k < 6; k++) fx.emit({ kind: 'square', x: c.x + rand(-4, 4) * s, y: c.y - rand(0, 1) * s, life: rand(260, 420), size: rand(0.4, 0.7), color: pick(fire.slice(1, 4)), fade: 1 });
      }
      await wait(duel ? 60 : 260, g);
      await animate(duel ? 560 : 900, g, t => {
        stand();
        men.forEach((c, i) => {
          const k = clamp((t - i * 0.18) / 0.55, 0, 1);
          if (k > 0 && c.sink === 1) {                        // it breaks the surface: dirt flies
            fx.burst(c.x, c.y, s, DIRT, 10, 9, 40, 420);
            fx.burst(c.x, c.y, s, fire.slice(0, 3), 5, 6, 20, 300);
          }
          c.sink = 1 - easeOut(k);
          hold(c, lerp(0, READY, k), lerp(a0, LEVEL, k));
        });
      });
      // Spears levelled, a beat, and they drive them in one after another.
      await wait(duel ? 60 : 200, g);
      for (const [i, c] of men.entries()) {
        const last = i === men.length - 1;
        await animate(150, g, t => { stand(); hold(c, lerp(READY, BACK, easeOut(t)), LEVEL); });
        await animate(90, g, t => { stand(); hold(c, lerp(BACK, LUNGE, t * t), LEVEL); });
        const tip = along(c, fist(c), gripAngle(c), reach);
        fx.burst(tip.x, tip.y, s, ['#FFFFFF', '#FFE9A8', ...mite.colors.slice(0, 2)], 8, 8, 30, 300);
        fx.star(tip.x, tip.y - s, 280);
        mite.hit = 1;
        if (last) killMite(mite);
        await animate(duel ? 60 : 160, g, t => { stand(); hold(c, lerp(LUNGE, READY, easeInOut(t)), LEVEL); });
        mite.hit = 0;
      }
      if (mite.alive) killMite(mite);
      // Spears raised high, and back down into the ground they go.
      await animate(duel ? 160 : 260, g, t => men.forEach(c => hold(c, lerp(READY, 2.9, easeOut(t)), lerp(LEVEL, 0, easeOut(t)))));
      await wait(duel ? 120 : 420, g);
      await animate(duel ? 460 : 700, g, t => men.forEach((c, i) => {
        const k = clamp((t - i * 0.12) / 0.7, 0, 1);
        if (k > 0 && c.sink === 0) fx.burst(c.x, c.y, s, DIRT, 6, 6, 40, 360);
        c.sink = k * k;
      }));
    } finally { props.delete(army); }
  },
};
