// How the Scarecrow walks: as if every joint of his were string. His head nods, his arm swings after him, his legs go higher than he means
// them to. Before long he falls over them, full length. It never hurts him, and he gets up delighted. (When he is in a hurry, me.hurry,
// he hasn't the time for it.)

import { clockNow } from '../clock.js';
import { chance, clamp, easeInOut, rand, tick, wait } from '../core.js';
import { pulse, setShape } from '../companion.js';
import { falls, sheds, springsUp } from './strawparts.js';

const STEP = 3.5, MS = 225;                      // how long a step is (his pixels), and how long it takes
const ROOM = 6;                                  // so many steps are still before him when he falls: he lies that far ahead

export default {
  label: 'Flops along',
  async walk(ledge, toX, g, { stayTurned } = {}) {
    const me = g.me, p = me.pose, from = ledge.geom(), dir = Math.sign(toX - me.x);
    if (!from) return false;
    if (!dir) return true;
    const goal = toX - from.x1, turned = () => { setShape(me, 'side', 'side', dir); p.legs = 'walk'; p.eyes = dir > 0 ? 'right' : 'left'; };
    let dx = me.x - from.x1, gone = false;
    // So many milliseconds on that surface, wherever it goes: false when it has gone.
    const turn = async (ms, fn) => {
      const start = clockNow();
      for (let t = 0; t < 1 && !gone;) {
        await tick(g);
        const q = ledge.geom();
        if (!q) { gone = true; return; }
        t = Math.min(1, (clockNow() - start) / (ms * (g.tempo ?? 1)));
        fn(t);
        me.x = q.x1 + dx; me.y = q.y;
      }
    };
    try {
      turned();
      p.stride = 0;
      await turn(150, () => {});
      const steps = Math.max(1, Math.round(Math.abs(goal - dx) / (STEP * me.s))), each = (goal - dx) / steps;
      let trips = chance(0.8) ? Math.floor(rand(4, 8)) : 18;
      for (let i = 0; i < steps && !gone; i++) {
        const a = dx;
        await turn(me.hurry ? 120 : MS, t => {
          const k = easeInOut(t), at = Math.PI * (i + k), swing = Math.sin(at);
          dx = a + each * k;
          p.stride = at;
          // (One leg goes up too far, and his arm and his head come after.)
          const high = Math.sin(Math.PI * t) * 0.75;
          p.legTurns = i % 2 ? [-high * 0.2, high] : [high, -high * 0.2];
          p.armR = 0.95 * Math.sin(at - 1.1);
          p.nod = 0.45 + 0.45 * Math.sin(2 * at - 1.4);
          me.rot = dir * (0.02 + 0.11 * swing);
          me.bob = -Math.round(1.4 * Math.sin(Math.PI * t)) * me.s;
        });
        me.bob = 0;
        if (i % 2 === 0) pulse(me, 'sideSquash');
        if (me.hurry || i < trips || steps - i - 1 < ROOM || gone) continue;
        // Left over right. There he goes.
        p.legTurns = [0.7, -0.5]; p.nod = 0; p.armR = 2.2;
        await falls(me, dir, turn);
        await turn(430, () => {});
        if (gone) break;
        p.armR = 'side';
        await springsUp(me, dir, turn);
        if (gone) break;
        turned();
        await turn(140, () => {});
        trips = i + Math.floor(rand(15, 26));
      }
      Object.assign(p, { legs: 'stand', stride: 0, legTurns: null, nod: 0, armR: 'side' });
      Object.assign(me, { rot: 0, bob: 0, jump: 0 });
      if (gone) return false;
      if (!stayTurned) { p.eyes = 'center'; setShape(me, 'normal', 'front'); await wait(160, g); }
      return true;
    } finally {
      Object.assign(p, { legs: 'stand', stride: 0, legTurns: null, nod: 0, armL: 'side', armR: 'side', eyes: 'center' });
      Object.assign(me, { rot: 0, bob: 0, jump: 0 });
    }
  },
};
