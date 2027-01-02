// One grain is too big (Trickle): a green one gets stuck in the neck, and nothing runs any more. It knocks on the ground, twice. It
// shakes itself. It looks in from above. It holds its breath and pushes, and pop, there it goes. The sand runs, for all of two seconds.
// Then there is a purple one. It doesn't even try: it turns itself over.

import { animate, isCurrent, lerp, wait } from '../core.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { ALL, grains, setGrains, showing, turnOver, upright } from './runningsand.js';

const MID = 6, DUST = ['#E9E2D8', '#D8CFC2'];

// A grain that is too big, by the row its middle is in: round, and long and thin while it squeezes through the neck.
const big = (r, letter) => (r < 8 || r > 9 ? [[r - 1, MID], [r, MID - 1], [r, MID], [r, MID + 1], [r + 1, MID]] : [[r - 2, MID], [r - 1, MID], [r, MID]]).map(at => [...at, letter]);
// It comes down through the sand with the others, as far as the neck, and that's where it stays.
async function sticks(g, letter, up, each) {
  for (const more of [[[5, MID, letter]], [[5, MID - 1, letter], [5, MID, letter], [5, MID + 1, letter], [6, MID, letter]]]) {
    showing(g, { up, more });
    await wait(each, g);
  }
  showing(g, { up, runs: 0, more: big(6, letter) });
}

export default {
  label: 'Stuck grain',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, { veil } = me;
    standHere(me);
    // (It needs something above to be held up.)
    const up = Math.max(grains(me), 12);
    const stuck = (letter, more = {}) => showing(g, { up, runs: 0, more: big(6, letter), ...more });
    try {
      me.veil = () => null;                  // (Nothing else would say that it moves: its usual drawing, drawn as it moves.)
      if (grains(me) < up) { await turnOver(g); setGrains(me, Math.max(grains(me), up)); }
      await sticks(g, '4', up, 420);
      await wait(420, g);
      p.eyes = 'down';
      await wait(900, g);
      // Knock, knock.
      p.eyes = 'closed';
      for (let k = 0; k < 2; k++) {
        await animate(230, g, t => { me.jump = 4 * 3.4 * s * t * (1 - t); });
        me.jump = 0;
        for (const d of [-1, 1]) fx.emit({ kind: 'square', x: me.x + d * 6 * s, y: me.y - 0.5 * s, vx: d * 7 * s, vy: -3 * s, g: 14 * s, life: 240, size: 0.7, color: DUST[k], shrink: true });
        await wait(150, g);
      }
      p.eyes = 'down';
      await wait(620, g);
      // A good shake.
      p.eyes = 'closed';
      await animate(900, g, t => {
        const a = 0.15 * Math.sin(t * Math.PI * 6) * Math.sin(Math.PI * Math.min(1, t * 1.15));
        me.rot = a; me.jump = 5.5 * Math.abs(Math.sin(a)) * s;
      });
      me.rot = me.jump = 0;
      p.eyes = 'down';
      await wait(480, g);
      // It goes and has a look.
      p.variant = 'bare';
      stuck('4', { face: 0.3 }); await wait(130, g);
      stuck('4', { face: 0.6 }); await wait(1150, g);
      stuck('4', { face: 0.3 }); await wait(130, g);
      p.variant = null; stuck('4');
      p.eyes = 'center';
      await wait(260, g);
      // A deep breath, and push.
      p.eyes = 'closed';
      stuck('4', { more: [...big(6, '4'), [4, 3, 'p'], [4, 9, 'p']] });
      await animate(620, g, t => { me.jump = Math.round(Math.sin(t * Math.PI * 9) * 0.5 + 0.5) * 0.5 * s * (t > 0.3 ? 1 : 0); });
      me.jump = 0;
      await animate(420, g, t => { showing(g, { up, runs: 0, more: big(Math.min(11, Math.floor(lerp(7, 12, t))), '4') }); p.eyes = 'down'; });
      fx.star(me.x + s / 2, me.y - 4 * s, 420);
      for (let k = 0; k < 2; k++) { showing(g, { up: up - k * 2, runs: 2.5, more: big(11, '4').filter(([r]) => k < 1 || r > 10) }); await wait(300, g); }
      p.eyes = 'closed';
      showing(g, { up: up - 4, runs: 2 });
      await wait(900, g);
      p.eyes = 'center';
      // And then a purple one.
      await sticks(g, '6', up - 4, 260);
      p.eyes = 'down';
      await wait(560, g);
      p.eyes = 'center';
      await wait(900, g);
      setGrains(me, up - 4);
      await turnOver(g, { ms: 560 });
      p.eyes = 'closed';
      await wait(500, g);
    } finally {
      me.veil = veil;
      if (isCurrent(g)) { upright(g); p.eyes = 'center'; }
    }
  },
};
