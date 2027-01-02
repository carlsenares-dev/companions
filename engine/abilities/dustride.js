// The feather end comes round in front of his boots. Two strokes and the sill shines.
import { animate, env, easeOut } from '../core.js';
import { sprite } from '../pixels.js';
import { props } from '../stage.js';
import { burst, star } from '../particles.js';
import { drawTurned } from './weapons.js';
import { letDown } from './letdown.js';

const plume = sprite(`
....hhHH..
..hhHHHHh..
.XHHHxxhHHh
XXXhhHHHHh..
.xxXxhhHHHH
...xxhhhxx.
.....xxx`, { h: '@h', H: '#FCFAEA', x: '@x', X: '@X' }, -1, -3);

// It gets narrower toward its end, by whole pixels: a few shapes, each made once. Together its columns tell them apart.
const tufts = new Map();
function tuftOf(narrow) {
  let key = 0;
  for (let c = 1; c <= 6; c++) key += Math.round(c * narrow);
  if (!tufts.has(key)) tufts.set(key, plume.map(([x, y, color]) => [Math.round((x - 5) * narrow), y, color]));
  return tufts.get(key);
}

export default {
  label: 'Duster ride',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let angle = 0, slide = 0, sweep = 0;
    function draw(now, front) {
      if ((Math.sin(angle) > 0) !== front) return;
      const ctx = env.ctx, s = me.s, dx = Math.cos(angle);
      ctx.save();
      ctx.translate(Math.round(me.x + (slide + sweep) * s), Math.round(me.y - me.jump - (p.legs === 'stand' ? 4 : 2) * s));
      ctx.globalAlpha = 1 - Math.max(0, slide) / 18;
      ctx.scale(dx < 0 ? -1 : 1, 1);
      ctx.rotate(0.19 * Math.sin(angle));
      const n = Math.round(9 * Math.abs(dx));
      ctx.fillStyle = '#91522C'; ctx.fillRect((-n - 2) * s, 0, (2 * n + 4) * s, 2 * s);
      ctx.fillStyle = '#E5A559'; ctx.fillRect((-n - 1) * s, 0, (2 * n + 3) * s, s);
      // Seen end on, the tuft stays round as it crosses the handle.
      drawTurned(tuftOf(0.65 + 0.35 * Math.abs(dx)), (Math.round(14 * Math.abs(dx)) + 0.5) * s, s / 2, s, 0, me.look, now);   // (in one piece: square by square its seams would show)
      ctx.restore();
    }
    const brush = { owner: me, kind: 'duster', draw: now => draw(now, false), drawFront: now => draw(now, true) };
    return letDown(spot, g, from, {
      sink: 23, sway: [3, 2500],
      frame({ t, open, left, fell }) {
        if (!open) return;
        props.add(brush);
        slide = -20 * (1 - easeOut(fell ? open : Math.min(1, t / 340)));
        angle = t / 490;
        me.jump = Math.min(2, left / 2) * me.s;
        p.legs = 'spread'; p.eyes = Math.cos(angle) > 0 ? 'right' : 'left';
      },
      async lands(g) {
        if (!props.has(brush)) return;
        const a = angle;
        await animate(280, g, t => { angle = a * (1 - t) + Math.round(a / (2 * Math.PI)) * 2 * Math.PI * t; });
        angle = 0; p.eyes = 'down';
        for (let i = 0; i < 2; i++) {
          await animate(280, g, t => { sweep = -6 * Math.sin(t * Math.PI); me.rot = sweep * 0.02; p.armR = 0.8 + sweep / 6; });
          burst(me.x + 17 * me.s, me.y - me.s, me.s, ['#B9B2A6', '#A39B8D'], 5, 6, 0, 250);
        }
        p.variant = 'smile';
        await animate(300, g, t => { slide = 18 * t; angle = -t; });
        star(me.x + 11 * me.s, me.y - 2 * me.s, 340);
      },
      clean: () => props.delete(brush),
    });
  },
};
