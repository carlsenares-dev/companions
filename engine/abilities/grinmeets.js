// "If he smiled much more, the ends of his mouth might meet behind, and then I don't know what would happen to his head. I'm afraid it would come
// off!" (Alice). He smiles much more. It comes off, and somebody looks out who lives in there. He hasn't noticed.

import { wait, animate, lerp, easeInOut, easeOut, isCurrent } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { say } from '../speech.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { OPENED, composed, inShell, rocks } from './humptyparts.js';

// His mouth, wider and wider: rows 8 to 10 of his drawing.
const GRINS = [
  ['PSSSSSSSSP', 'mSSSSSSSSm', 'sSmmmmmmSs'],
  ['mSSSSSSSSm', 'mmSSSSSSmm', 'smmmmmmmms'],
  ['PSSSSSSSSP', 'mSSSSSSSSm', 'mmmmmmmmmm'],
  ['PSSSSSSSSP', 'SSSSSSSSSS', 'mmmmmmmmmm'],
];
const CHICK = sprite(`
...Y..
.YYYY.
YYYYYY
YYYYYY
YYYYYY
yYYYYy`, { Y: '#FFD84F', y: '#E9AE2E' }, -3, -6);

export default {
  label: 'Smiles too much',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, { s } = me;
    standHere(me);
    let shell = null;
    try {
      setShape(me, 'normal', 'front');
      p.eyes = 'left'; await wait(300, g); p.eyes = 'right'; await wait(300, g); p.eyes = 'center';
      // Wider. And wider.
      for (const [k, rows] of GRINS.entries()) {
        p.patch = { col: 0, row: 8, rows };
        pulse(me, 'squash');
        fx.star(me.x + (k % 2 ? 4 : -4) * s, me.y - 9 * s, 260);
        await wait(k < 3 ? 430 : 320, g);
      }
      p.eyes = 'closed';
      await rocks(g, 0.07, 240); await rocks(g, -0.07, 240);
      // They have met.
      shell = inShell(me, OPENED);
      fx.burst(me.x, me.y - 7 * s, s, ['#FFFFFF', '#FFE07A'], 8, 13, 0, 320);
      const { lid } = shell.off, chick = { up: 0, eyes: 0, shut: false };
      // (Behind the rim of the lower half, so that it stands in there.)
      shell.between = (ctx, now) => {
        if (chick.up <= 0) return;
        const x = Math.round(me.x), rim = Math.round(me.y - me.jump) - 6 * s, y = rim - Math.round((chick.up - 6) * s);
        ctx.save(); ctx.beginPath(); ctx.rect(x - 9 * s, rim - 40 * s, 18 * s, 40 * s); ctx.clip();
        blit([...CHICK, ...(chick.shut ? [] : [[-2 + chick.eyes, -4, '#3B2620'], [1 + chick.eyes, -4, '#3B2620']]), [-1 + chick.eyes, -3, '#F08A2E'], [chick.eyes, -3, '#F08A2E']], x, y, s, now, null);
        ctx.restore();
      };
      const opens = turn => { const c = 5 * Math.cos(turn), n = 5 * Math.sin(turn); Object.assign(lid, { x: c + n - 5, y: n - c + 5, rot: turn }); };      // (as a lid does, about its lower left corner)
      await animate(260, g, t => opens(-0.16 * easeOut(t)));
      await wait(160, g);
      await animate(520, g, t => opens(-0.16 - 1.14 * easeInOut(t)));
      p.eyes = 'center'; await wait(420, g);
      const comes = to => { const a = chick.up; return animate(240, g, t => { chick.up = lerp(a, to, easeOut(t)); }); };
      await comes(3.4); await wait(340, g);
      await comes(6);
      for (const [look, ms] of [[-1, 420], [1, 420], [0, 520]]) { chick.eyes = look; await wait(ms, g); }
      chick.shut = true; await wait(130, g); chick.shut = false; await wait(420, g);
      // It has seen enough.
      await animate(170, g, t => { chick.up = 6 * (1 - t); });
      chick.up = 0;
      await wait(200, g);
      await animate(380, g, t => opens(-1.3 * (1 - t * t)));
      shell.done(); shell = null;
      pulse(me, 'squash');
      fx.burst(me.x, me.y - 7 * s, s, ['#FFFFFF'], 6, 10, 0, 260);
      for (const rows of [GRINS[2], GRINS[0]]) { p.patch = { col: 0, row: 8, rows }; await wait(150, g); }
      p.patch = null;
      await wait(420, g);
      p.eyes = 'left'; await wait(320, g); p.eyes = 'right'; await wait(320, g); p.eyes = 'center';
      p.variant = 'proud';
      await say(g, 'What?', 950);
    } finally {
      shell?.done();
      if (isCurrent(g)) composed(me); else p.patch = null;
    }
  },
};
