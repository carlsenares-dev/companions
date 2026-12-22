// We're only made of wood (Matryoshka): out they come, and stand in a row. The big one looks the other way, and
// behind its back they begin to hop about. It looks round: four wooden dolls, in a row. It looks away, and up
// they climb, onto each other's heads. It looks round: a tower, but a wooden one. It looks away and round again
// at once, and catches them upside down and lying about, and not one of them moves. Only Pip has to look. Then
// down comes Pip, clonk, and they all have a laugh and go back in.

import { clockNow } from '../clock.js';
import { wait, animate, isCurrent } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { dollsOf, score, PIP, SPOT, tallOf } from './dolls.js';
import { sideForRow, knocked, allUp, allDown } from './nestopen.js';

export default {
  label: 'The small ones play while it looks away',
  async idle(g) {
    const me = g.me, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    setShape(me, 'normal', 'front');
    const side = sideForRow(me), to = side > 0 ? 'right' : 'left', away = side > 0 ? 'left' : 'right';
    const set = dollsOf(me), { list } = set, [big, one, two, pip] = list, small = [one, two, pip];
    // It looks round at them, and they are dolls. For ms.
    const caught = async (ms, wide = 0) => {
      for (const q of small) q.eyes = 'center';
      big.eyes = 'center'; await wait(70, g);
      big.eyes = to; await wait(ms * 0.6, g);
      if (wide) { big.eyes = 'wide'; await wait(wide, g); }
      big.eyes = 'closed'; await wait(130, g);
      big.eyes = to; await wait(ms * 0.4, g);
    };
    const offIt = async ms => { big.eyes = 'center'; await wait(90, g); big.eyes = away; await wait(ms, g); };
    try {
      if (!side) {                         // no room for a row: a look inside, and nobody has been moving there either
        await knocked(g, set, 1);
        await score(g, allUp(set));
        big.eyes = 'down'; await wait(700, g);
        await score(g, allDown(set));
        big.eyes = 'center'; await wait(200, g);
        return;
      }
      big.eyes = to;
      await score(g, set.allOut(side));
      await caught(500);

      // Its back is turned: they hop about, each to its own beat.
      await offIt(260);
      const t0 = clockNow();
      for (const q of small) q.eyes = 'closed';
      await animate(1500, g, () => small.forEach((q, i) => {
        const a = (clockNow() - t0) / [230, 190, 140][i];
        q.y = -[3, 4, 7][i] * Math.abs(Math.sin(a)); q.rot = 0.16 * Math.sin(a) * (i % 2 ? -1 : 1);
        q.x = side * SPOT[i + 1] + Math.sin(a / 2) * [1, 1.5, 3][i];
      }));
      // Dolls. In a row.
      small.forEach((q, i) => Object.assign(q, { x: side * SPOT[i + 1], y: 0, rot: 0 }));
      await caught(900);

      // Onto each other's heads.
      await offIt(200);
      const x = side * SPOT[1];
      two.eyes = pip.eyes = 'up';
      await score(g, [set.leap(2, 0, x, -tallOf(1), { high: 5, ms: 330 }), set.leap(PIP, 280, side * SPOT[2], 0, { high: 2, ms: 180 }), set.leap(PIP, 500, x, -tallOf(1) - tallOf(2), { high: 5, ms: 420 })]);
      await animate(320, g, t => { const w = Math.sin(t * Math.PI * 3) * (1 - t); one.rot = 0.04 * w; two.x = x + 1.5 * w; pip.x = x + 3 * w; });
      one.rot = 0; two.x = pip.x = x;
      await caught(1000, 450);

      // Off with them, and this time it's back at once.
      await offIt(120);
      two.eyes = pip.eyes = 'closed';
      const lies = side * (SPOT[1] + 2), flat = side * (SPOT[1] - 6), half = side * Math.PI / 2;
      await score(g, [set.leap(2, 0, lies, -11 - tallOf(2), { high: 5, ms: 400, spin: side * Math.PI }), set.leap(PIP, 60, lies, -11 - tallOf(2) - tallOf(PIP), { high: 6, ms: 460, spin: side * Math.PI * 3 }),
        [40, 260, u => { one.rot = half * u * u; one.x = x + (flat - x) * u; one.y = -5 * Math.sin(u * Math.PI / 2); }]]);
      // One lies on its side, on that one stands the next on its head, and on that one Pip, upside down, too.
      await caught(1300, 700);
      big.eyes = to;
      await wait(500, g);
      // Pip looks. Did that work?
      pip.eyes = 'left'; await wait(260, g); pip.eyes = 'right'; await wait(260, g); pip.eyes = 'center'; await wait(160, g);
      big.eyes = 'wide'; await wait(420, g);
      await score(g, [set.leap(PIP, 0, lies + side * 13, 0, { high: 3, ms: 460, spin: side * Math.PI * 4 }), set.rattle(0, 460, 160, 0.03)]);
      pip.rot = 0;
      fx.puff(set.screen(pip).x, me.y - s, s);
      pip.eyes = 'wide';
      await wait(250, g);
      // A good laugh.
      big.eyes = 'closed';
      await score(g, [set.hops(0, 0, 4, 2, 150), set.leap(2, 60, side * SPOT[2], 0, { high: 4, ms: 340 }), [60, 300, u => { one.rot = half * (1 - u); one.x = x + (flat - x) * (1 - u); one.y = -5 * (1 - u); }],
        set.leap(PIP, 120, side * SPOT[PIP], 0, { high: 4, ms: 300 })]);
      two.rot = 0;
      for (const q of small) q.eyes = 'closed';
      await score(g, [1, 2, 3].map(i => set.hops(i, 40 * i, 3, 2, 150)));
      for (const q of small) q.eyes = 'center';
      big.eyes = to;
      await wait(200, g);
      await score(g, set.allIn());
      big.eyes = 'center';
      await wait(250, g);
    } finally {
      set.done();
      if (isCurrent(g)) me.pose.eyes = 'center';
    }
  },
};
