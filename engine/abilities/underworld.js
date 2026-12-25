// Calling on the underworld, Hades's summons: it raises its bident high, its fire bursting from
// the prongs and its crown blazing, and strikes the ground with it; and the underworld answers.
// Cerberus bursts up out of the earth (cerberuscall.js), Charon comes down the Styx in his boat
// (charon.js), or the shades of the dead rise (shades.js). They deal with the pest and go, never
// the same ones twice running; it watches, and raises its bident when they're done.
//
// In a duel the other doesn't stand and wait for them: they are there at once, and it cheers while
// they go.
//
// It needs block arms and a weapon it carries (weapons.js); the fire is its outfit's (fire.js).

import { tick, wait, animate, rand, weighted } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { fireOf } from './fire.js';
import cerberus from './cerberuscall.js';
import charon from './charon.js';
import shades from './shades.js';

export const CREATURES = [['cerberus', cerberus], ['charon', charon], ['shades', shades]];

export default {
  label: 'Underworld',
  range: 'far',
  // which: the one to call (an id from CREATURES), else any but the last.
  async attack(g, mite, which = null) {
    const me = g.me, s = me.s, p = me.pose, fire = fireOf(me), duel = !!mite.foe;
    const [name, creature] = weighted(CREATURES, ([id]) => (which ? +(id === which) : id === me.lastSummon ? 0 : 1));
    me.lastSummon = name;
    setShape(me, 'normal', 'front');
    await wait(duel ? 40 : 150, g);
    let done = false, fight = null;
    try {
      // Up goes the bident, its prongs blazing, and the flames of its crown leap.
      p.armR = 'up'; p.eyes = 'up';
      setShape(me, 'stretch');
      await wait(duel ? 180 : 260, g);
      const tip = () => { const h = handPoint(me, 'R'); return { x: h.x, y: h.y - 10 * s }; };
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2, q = tip();
        fx.emit({ kind: 'square', x: q.x, y: q.y, vx: Math.cos(a) * 16 * s, vy: Math.sin(a) * 16 * s, life: 420, size: 0.7, color: fire[k % 3], shrink: true, fade: 1 });
      }
      fx.star(tip().x, tip().y, 480);
      await animate(duel ? 160 : 500, g, t => {
        if (me.bbox && Math.random() < 0.7) fx.emit({ kind: 'square', x: me.x + rand(-5, 5) * s, y: me.bbox.t + rand(0, 3) * s, vx: rand(-2, 2) * s, vy: -rand(10, 22) * s,
          life: rand(250, 420), size: rand(0.4, 0.8), color: fire[Math.floor(rand(0, 3))], shrink: true, fade: 1 });
      });
      // Down it strikes on the ground.
      setShape(me, 'normal');
      p.armR = 'side';
      await wait(50, g);
      pulse(me, 'squash');
      const butt = handPoint(me, 'R');
      fx.burst(butt.x, me.y, s, ['#120E1C', '#231D33', ...fire.slice(0, 3)], 14, 12, 10, 420);
      p.eyes = mite.x < me.x ? 'left' : 'right';
      await wait(duel ? 20 : 200, g);
      if (duel) { fight = creature.attack(g, mite).finally(() => { done = true; }); fight.catch(() => {}); }
      // The underworld answers; it watches.
      const watching = (async () => {
        while (!done) { await tick(g); p.eyes = mite.x < me.x - 2 * s ? 'left' : mite.x > me.x + 2 * s ? 'right' : 'center'; }
      })();
      watching.catch(() => {});
      if (duel) { while (!done && mite.alive) await tick(g); }
      else try { await creature.attack(g, mite); } finally { done = true; }
      // In triumph: the bident raised high. (Not if they came for nothing.)
      if (!duel || mite.connected) {
        p.armR = 'up';
        pulse(me, 'stretch');
        fx.star(tip().x, tip().y, 520);
        await wait(duel ? 480 : 600, g);
        p.armR = 'side';
      }
      if (fight) await fight;
    } finally {
      done = true;
      Object.assign(p, { armR: 'side', eyes: 'center' });
    }
    if (mite.alive) killMite(mite);
    setShape(me, 'normal', 'front');
    await wait(duel ? 60 : 180, g);
  },
};
