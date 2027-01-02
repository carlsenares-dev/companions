import { animate, easeOut, env } from '../core.js';
import { pointOf } from '../companion.js';
import { sprite } from '../pixels.js';
import { inkAt } from '../ink.js';
import { props } from '../stage.js';
import { wagFront } from './headtilt.js';
import { drawTurned } from './weapons.js';
import { letDown } from './letdown.js';

export default {
  label: 'Floppy ears',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, { body } = me.look.design || me.design, { art } = body;
    const ear = sprite(`
.EE.
.EEe
EEEe
EEEe
EEEe
EEee
.ee.
`, { E: art.some(row => row.startsWith('E')) ? '@E' : '@F', e: '@e' }, -2, -1)
      .map(px => [...px.slice(0, 3), inkAt(body, 'front', px[2] === '@e' ? 1 : 0, 3)]);
    const rows = art.slice(0, 7).map(() => ({ 0: '.', 1: '.', 11: '.', 12: '.' }));
    rows[9] = { 6: 'T' };
    let angle;
    const ears = { owner: me, kind: 'ears', draw(now) {
      const ctx = env.ctx;
      for (const d of [-1, 1]) {
        const q = pointOf(me, [6 + d * 4, 2]);
        ctx.save();
        ctx.translate(Math.round(q.x), Math.round(q.y));
        ctx.scale(-d, 1); ctx.rotate(angle);
        drawTurned(ear, me.s / 2, me.s / 2, me.s, 0, me.look, now);   // (in one piece: square by square its seams would show)
        ctx.restore();
      }
    } };
    function lift(k, beat) {
      props.add(ears);
      angle = 0.21 + k * (1.98 + 0.62 * beat);
      p.patch = { col: 0, row: 0, rows };
      p.variant = beat > 0 ? 'pantwag' : 'pant';
    }
    return letDown(spot, g, from, {
      opens: 300, sink: 23, sway: [3, 1100],
      async leave(g) { await animate(310, g, t => lift(easeOut(t), 0)); },
      frame({ t, open }) {
        if (!open) return;
        lift(open, Math.sin(t / 72));
        p.legs = 'walk'; p.stride = t / 62;
      },
      async lands(g) {
        if (!props.has(ears)) return;
        await animate(300, g, t => lift(1 - t * t, 0));
        props.delete(ears); p.patch = null;
        await wagFront(g, 520, ['pant', 'pantwag']);
      },
      clean: () => props.delete(ears),
    });
  },
};
