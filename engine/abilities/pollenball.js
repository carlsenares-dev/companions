import { env, animate, wait, easeInOut, lerp } from '../core.js';
import { standHere, setShape, pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { endsOf } from './endsof.js';
import { drawTurned } from './weapons.js';

const ball = sprite(`
.DDD.
DFFYD
DYDYd
dYDDd
.ddd.
`, { D: '@D', d: '@d', F: '#FFF19C', Y: '#FFD94D' }, -2, -2);

export default {
  label: 'Pollen ball',
  size: 'small',
  idle: async g => {
    const { me } = g;
    standHere(me);
    const { pose: p, steady, target } = me, { eyes, pace, patch } = p;
    const { art, mouths } = (me.look.design || me.design).body;
    const room = endsOf(me);
    const wide = room && Math.min(me.x - room.x1, room.x2 - me.x) >= 10 * me.s;
    const joint = wide ? 7 : 6, fold = wide ? 3.05 : 2.55;
    const wings = [[], []];
    const rows = art.map((row, r) => [...row].map((ch, c) => {
      if (ch !== 'w' && ch !== 'v') return ch;
      const right = c > 7;
      wings[+right].push([c - (right ? 12 : 2), r - joint, '@' + ch]);
      return '.';
    }));
    const dust = { kind: 'pollen', owner: me, fold: 0, gather: 0, roll: 0, sniff: 0, alpha: 0, drawFront(now) {
      const { s, look } = me;
      const mouth = pointOf(me, mouths[0]);
      const x = mouth.x + Math.round(1.5 * Math.sin(dust.roll)) * s;
      const y = mouth.y + (4 - Math.round(dust.sniff)) * s;
      const grains = ball.map(([c, r, color], i) => {
        const side = c ? Math.sign(c) : i % 2 ? 1 : -1;
        return [Math.round(lerp(side * (2 + i % 3), c, dust.gather)),
          Math.round(lerp(-4 + i % 2, r, dust.gather)), color];
      });
      drawTurned(grains, x, y, s, dust.roll, look, now);
    } };
    const brush = { nose: 0, kind: 'brush', owner: me, drawFront(now) {
      wings.forEach((wing, i) => {
        const q = pointOf(me, [i ? 12 : 2, joint]);
        drawTurned(wing, q.x, q.y, me.s, (i ? 1 : -1) * dust.fold, me.look, now);
      });
      if (brush.nose > 0) {
        const q = pointOf(me, mouths[0]);
        const { ctx } = env;
        ctx.save();
        ctx.globalAlpha *= brush.nose;
        blit([[0, -1, '@D'], [0, 0, '@d']], q.x - me.s / 2, q.y - me.s / 2, me.s, now, me.look);
        ctx.restore();
      }
    } };
    try {
      setShape(me, 'normal');
      me.steady = true;
      p.pace = 0;
      p.eyes = 'down';
      p.patch = { col: 0, row: 0, rows };
      props.add(brush);
      props.add(dust);
      await animate(1100, g, t => { dust.alpha = easeInOut(t); });
      await animate(2500, g, t => {
        dust.fold = fold * easeInOut(t);
        dust.gather = easeInOut(t);
      });
      await animate(3600, g, t => {
        dust.roll = Math.sin(2 * Math.PI * t);
        dust.fold = fold + 0.35 * dust.roll ** 2;
      });
      p.eyes = 'closed';
      for (let i = 0; i < 2; i++) {
        await animate(1450, g, t => {
          dust.sniff = Math.sin(Math.PI * t);
          dust.fold = fold + 0.35 * dust.sniff;
          if (i === 1) brush.nose = easeInOut(t);
        });
      }
      await wait(450, g);
      await animate(1200, g, t => { dust.alpha = 1 - easeInOut(t); });
      p.eyes = 'down';
      await animate(1300, g, t => {
        brush.nose = 1 - easeInOut(t);
        dust.fold = fold * brush.nose;
      });
    } finally {
      props.delete(dust);
      props.delete(brush);
      Object.assign(me, { steady, target });
      Object.assign(p, { eyes, pace, patch });
    }
  },
};
