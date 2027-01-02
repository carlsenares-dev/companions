// The silk puffs up under the plinth. Each wave sets the gold tassels dancing.
import { animate, easeOut } from '../core.js';
import { sprite, blit } from '../pixels.js';
import { props } from '../stage.js';
import { curl, paw, beckon } from './kobanbeckon.js';
import { glints } from './gilded.js';
import { letDown } from './letdown.js';

const silk = sprite(`
.RRRRRRRRRRRRRRRRRR.
RrrRRRRRRRRRRRRRRrrR
rGGGgGGGgGGGgGGGgGGr
.rrrrrrrrrrrrrrrrrr.
...dddddddddddddd...`, { R: '#EB4640', r: '#BA232E', d: '#841B36', G: '@G', g: '@O' }, -10);

export default {
  label: 'Lucky cushion',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me;
    let wide, wave;
    const cushion = { owner: me, kind: 'silk', draw(now) {
      const px = silk.filter(([x]) => Math.abs(x + 0.5) <= wide);
      for (const d of [-1, 1]) {
        const x = d * wide - (d < 0 ? 1 : 0), tip = x + d * Math.round(wave);
        px.push([x, 2, '@O'], [tip, 3, '@G'], [tip, 4, '@G'], [tip + d, 4, '@O']);
      }
      blit(px.filter(([, r]) => r < Math.round(me.jump / me.s)), me.x, me.y - me.jump, me.s, now, me.look);
    } };
    function puff(t, k = 0) {
      props.add(cushion);
      wide = Math.round(10 * t); wave = k;
      me.jump = t * (5 + k) * me.s;
      paw(me, curl(k));
    }
    return letDown(spot, g, from, {
      sink: 17,
      leave: g => animate(390, g, t => puff(easeOut(t))),
      frame({ t, open }) {
        if (open) puff(open, (1 - Math.cos(t / 145)) / 2);
      },
      async lands(g) {
        if (!wide) return;
        puff(1);
        await animate(370, g, t => puff(1 - t * t));
        props.delete(cushion);
        glints(me.x, me.y - me.s, me.s, 6, 2);
        await beckon(g, 0.8);
      },
      clean: () => props.delete(cushion),
    });
  },
};
