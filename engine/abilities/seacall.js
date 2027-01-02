// Calling on the creatures of the sea: it raises its trident high and a ring of water bursts from
// the prongs, and the sea answers. Its hippocampi burst out of a wave behind it (hippocampi.js);
// or it drives the prongs into the ground before it, a stream of sea water runs off along the
// ground to the pest, and there the deep opens and the kraken rises out of it (kraken.js), or a
// school of sharks circles the pest (sharks.js). They fight for it a moment and go, never the same
// ones twice running; it watches, and raises its trident in triumph.
//
// In a duel the other doesn't stand and wait for them: the sea answers at once, while the trident is
// still coming down, and it cheers while they go.
//
// It needs block arms and a trident (or a spear) it carries (weapons.js); the water is its
// outfit's sea (water.js).

import { tick, wait, animate, lerp, weighted, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { weaponOf, itemPx, reachOf, gripAngle, holdAt, carryAngle, fist, along, groundOf } from './weapons.js';
import { waterOf, splash, stream, drops } from './water.js';
import hippocampi from './hippocampi.js';
import kraken from './kraken.js';
import sharks from './sharks.js';

const RAISED = 2.25, UP = 0.3, STRUCK = 1.1;   // its arm raised high and the trident pointing up (radians), and the arm down striking the ground

// Who answers, and from where.
export const CREATURES = [['hippocampi', hippocampi, 'wave'], ['kraken', kraken, 'deep'], ['sharks', sharks, 'deep']];

export default {
  label: 'Sea creatures',
  range: 'far',
  // which: the one to call (an id from CREATURES), else any but the last.
  async attack(g, mite, which = null) {
    const me = g.me, s = me.s, p = me.pose, water = waterOf(me), weapon = weaponOf(me), reach = reachOf(itemPx(me, weapon));
    const [name, creature, from] = weighted(CREATURES, ([id]) => (which ? +(id === which) : id === me.lastSummon ? 0 : 1));
    me.lastSummon = name;
    const dir = Math.sign(mite.x - me.x) || 1, a0 = carryAngle(me), duel = !!mite.foe;
    const tip = () => along(me, fist(me), gripAngle(me), reach);
    setShape(me, 'side', 'side', dir);
    await wait(duel ? 80 : 180, g);
    let done = false, run = null, fight = null;
    const come = () => { fight = creature.attack(g, mite).finally(() => { done = true; }); fight.catch(() => {}); };
    try {
      // It draws itself up, raises its trident high to the sky, and a ring of water bursts from it.
      p.grip = weapon; p.eyes = 'up';
      setShape(me, 'stretch', 'side', dir);
      await animate(duel ? 240 : 420, g, t => holdAt(me, lerp(0, RAISED, easeInOut(t)), lerp(a0, UP, easeInOut(t))));
      await wait(duel ? 60 : 200, g);
      pulse(me, 'sideSquash');
      setShape(me, 'side', 'side', dir);
      const q = tip();
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        fx.emit({ kind: 'square', x: q.x, y: q.y, vx: Math.cos(a) * 16 * s, vy: Math.sin(a) * 16 * s, life: 400, size: 0.75, color: water[k % 3], shrink: true, fade: 1 });
      }
      drops(me, q.x, q.y, water, { n: 8, speed: 18, up: 0.5 });
      fx.star(q.x, q.y, 480);
      if (from === 'wave') {
        // The sea behind it answers: it sweeps the trident down at the pest.
        if (duel) come();
        await wait(duel ? 160 : 300, g);
        await animate(220, g, t => holdAt(me, lerp(RAISED, 1.0, easeOut(t)), lerp(UP, Math.PI / 2, easeOut(t))));
      } else {
        // The deep answers: the prongs into the ground before it, and a stream of sea water runs
        // off along the ground to the pest.
        await wait(duel ? 20 : 300, g);
        await animate(150, g, t => holdAt(me, lerp(RAISED, STRUCK, t * t), lerp(UP, Math.PI - 0.55, t * t)));
        const point = { x: tip().x, y: me.y };
        splash(me, point.x, point.y, water, 0.8);
        pulse(me, 'sideSquash');
        const y = groundOf(mite), x0 = point.x;
        run = stream(me, t => ({ x: lerp(x0, mite.x, t), y: lerp(me.y, y, t) - 0.5 * s }), water, { w: 1.5 });
        await animate(duel ? 180 : 380, g, t => { run.to = easeOut(t); });
        animate(duel ? 260 : 500, g, t => { if (run) run.from = t; }).catch(() => {});
        if (duel) come(); else await wait(120, g);
      }
      // They come and fight for it, and it watches, trident at the ready.
      const held = { out: p.armR, a: gripAngle(me) * dir };
      await animate(260, g, t => holdAt(me, lerp(held.out, 0.5, t), lerp(held.a, Math.PI / 2 - 0.2, t)));
      if (run) { props.delete(run); run = null; }
      const watching = (async () => {
        while (!done) { await tick(g); p.eyes = mite.x < me.x - 2 * s ? 'left' : mite.x > me.x + 2 * s ? 'right' : 'up'; }
      })();
      watching.catch(() => {});
      if (duel) { while (!done && mite.alive && !mite.missed) await tick(g); }
      else try { await creature.attack(g, mite); } finally { done = true; }
      // In triumph: the trident raised high. (Not if they went for nothing.)
      const won = !duel || mite.connected;
      if (won) {
        await animate(duel ? 160 : 220, g, t => holdAt(me, lerp(0.5, RAISED, easeOut(t)), lerp(Math.PI / 2 - 0.2, UP, easeOut(t))));
        pulse(me, 'stretch');
        fx.star(tip().x, tip().y - s, 520);
        drops(me, tip().x, tip().y, water, { n: 6, speed: 14 });
        await wait(duel ? 240 : 520, g);
      }
      await animate(duel ? 180 : 240, g, t => holdAt(me, lerp(won ? RAISED : 0.5, 0, easeInOut(t)), lerp(won ? UP : Math.PI / 2 - 0.2, a0, easeInOut(t))));
      if (fight) await fight;
    } finally {
      done = true;
      if (run) props.delete(run);
      Object.assign(p, { grip: null, wrist: 0, armR: 'side', eyes: 'center' });
    }
    if (mite.alive && !mite.missed) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(duel ? 100 : 180, g);
  },
};
