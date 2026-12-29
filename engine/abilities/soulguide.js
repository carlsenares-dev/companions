// Psychopompos: the guide of souls. Three shy wisps gather round his staff, follow its light
// in single file, and go safely into a little shadow doorway. Hades's souls, gently handled.
import { wait, animate, lerp } from '../core.js';
import { setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import { soulsProp, shadowPool, soulBurst } from './souls.js';
import { roomFor } from './hermesparts.js';
import { sparkle } from './starlight.js';

export default {
  label: 'Guides souls',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    const room = await roomFor(g, 12);
    if (!room) { await say(g, 'Safe travels.', 900); return; }
    const s = me.s, { bh, leg } = me.shapes.normal, over = bh + leg + 7;   // the souls gather over his head, however tall he is
    const souls = soulsProp(me, 3), gate = shadowPool(me, room.x, me.y, { ledge: room.ledge });
    try {
      setShape(me, 'normal', 'front');
      p.armR = 'hold'; p.eyes = room.side > 0 ? 'right' : 'left';
      await animate(600, g, t => {
        souls.souls.forEach((o, i) => Object.assign(o, { alpha: t, x: me.x + (i - 1) * 5 * s, y: me.y - (over + i * 3 - t * 8) * s }));
      });
      await say(g, 'This way.', 750);
      await animate(300, g, t => { gate.w = 5 * t; });
      sparkle(me, room.x, me.y - s, 5, 4);
      const starts = souls.souls.map(o => ({ x: o.x, y: o.y }));
      await animate(2300, g, t => {
        const geo = room.ledge.geom(); if (!geo) return;
        const x = geo.x1 + room.dx;
        souls.souls.forEach((o, i) => {
          const k = Math.max(0, Math.min(1, t * 1.6 - i * 0.22));
          o.x = lerp(starts[i].x, x, k);
          o.y = lerp(starts[i].y, geo.y, k) - Math.sin(k * Math.PI) * 4 * s;
          o.alpha = k > 0.85 ? (1 - k) / 0.15 : 1;
        });
      });
      soulBurst(me, room.x, me.y, 4);
      await animate(350, g, t => { gate.w = 5 * (1 - t); });
      p.armL = 'up';
      await say(g, 'Safe travels.', 900);
    } finally {
      props.delete(souls); props.delete(gate);
      Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    }
  },
};
