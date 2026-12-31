// The crack runs all the way round. The two halves meet again beside the bunny.
import { animate, easeOut } from '../core.js';
import { blit, linePx } from '../pixels.js';
import { props } from '../stage.js';
import { shellColors, shellBits } from './paintedeggs.js';
import { letDown } from './letdown.js';

const egg = { pattern: 'rainbow' }, paint = shellColors(egg);
const halves = [[], []];
for (let x = -9; x <= 9; x++) {
  const crack = Math.abs(x) % 4;
  const seam = (crack > 2 ? 4 - crack : crack) - 1;
  for (let y = -10; y < 9; y++) {
    if ((x / 10) ** 2 + (y / (y < 0 ? 10.6 : 9)) ** 2 > 1) continue;
    const k = y < seam ? 0 : 1;
    const color = y === seam - 1 || y === seam ? '#854E91' : paint[Math.floor((y + 10) * 6 / 19)];
    halves[k].push([x, y, color]);
  }
}

export default {
  label: 'Eggshell chute',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let gap, drift, aside = 0;
    function draw(now, front) {
      const s = me.s, x = me.x + aside * s, y = me.y - 9 * s;
      const rise = Math.round(gap * Math.max(15, 2 - (me.rig?.hatTop ?? -me.shape.bh)));
      const px = [];
      if (!front) {
        for (const d of [-1, 1]) px.push(...linePx(d * 8, 1, d * 8 + drift, -rise, '#9E638F'));
        for (const [c, r, k] of halves[0]) px.push([c + drift, r - rise, k]);
      } else px.push(...halves[1]);
      blit(px, x - s / 2, y, s, now);
    }
    const shell = { owner: me, kind: 'eggshell', draw: now => draw(now, false), drawFront: now => draw(now, true) };
    function hatch(t, swing = 0) {
      props.add(shell);
      gap = easeOut(t); drift = Math.round(3 * swing);
      aside = -16 * (1 - gap);
      me.jump = (7 * gap + 5 * Math.sin(Math.PI * t)) * me.s;
      p.eyes = t < 1 ? 'up' : 'center';
    }
    return letDown(spot, g, from, {
      opens: 380, sink: 19, sway: [3, 1250],
      leave: g => animate(510, g, hatch),
      frame({ open, swing }) { if (open) hatch(open, swing); },
      async lands(g) {
        if (!props.has(shell)) return;
        me.jump = 7 * me.s;
        p.eyes = 'right';
        await animate(540, g, t => {
          me.jump = (7 * (1 - t) + 6 * Math.sin(t * Math.PI)) * me.s;
          aside = 16 * easeOut(t); gap = 1 - t * t;
        });
        shellBits(egg, me.x + aside * me.s, me.y - 9 * me.s, me.s);
        await animate(190, g, t => { shell.alpha = 1 - t; });
      },
      clean: () => props.delete(shell),
    });
  },
};
