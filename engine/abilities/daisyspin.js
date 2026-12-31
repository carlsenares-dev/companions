// His daisy grows a little, lies down flat and spins: petals round a yellow middle, seen a bit from above.
import { animate } from '../core.js';
import { pointOf } from '../companion.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { letDown } from './letdown.js';

export default {
  label: 'Daisy rotor',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let angle = 0, speed = 0, last = 0, loose = 0;
    const flower = { kind: 'daisy', owner: me, drawFront(now) {
      const s = me.s, root = pointOf(me, [6, 3]);
      const y = Math.min(root.y - 2 * s, me.y + (me.rig.hatTop - 2) * s);
      const px = [];
      for (let k = 1; k < (root.y - y) / s; k++) px.push([0, k, '@l']);
      const petals = [], wide = 1 + 5 * speed, high = 1 + speed;
      for (let i = 0; i < 6; i++) {
        const a = angle + i * Math.PI / 3;
        for (let j = 1; j <= Math.ceil(wide); j++) petals.push([Math.round(j / Math.ceil(wide) * wide * Math.cos(a)), Math.round(j / Math.ceil(wide) * high * Math.sin(a))]);
      }
      for (const [x, r] of petals) px.push([x, r + 1, '#A99BB0']);
      for (const [x, r] of petals) px.push([x, r, '@w']);
      for (let x = -Math.round(speed); x <= Math.round(speed); x++) px.push([x, 0, '@y']);
      if (loose < 1) {
        const x = Math.round(7 * loose + 2 * Math.sin(loose * 9)), r = 1 + Math.round((me.y - y - 3 * s) / s * loose);
        px.push([x, r + 1, '#968699'], [x, r, '@w']);
      }
      blit(px, root.x - s / 2, y - s / 2, s, now, me.look);
    } };
    function spin(t, rate) {
      if (!props.has(flower)) {
        props.add(flower);
        p.patch = { col: 5, row: 0, rows: ['...', '...', '...'] };
      }
      p.eyes = 'up'; p.armL = p.armR = 0.08;
      angle += Math.max(0, t - last) * rate * 0.014;
      last = t; speed = rate;
    }
    return letDown(spot, g, from, {
      opens: 480,
      async leave(g) { await animate(500, g, t => spin(500 * t, t * t)); last = 0; },
      frame({ t, open }) { if (open) spin(t, open * open); },
      async lands(g) {
        if (!props.has(flower)) return;
        last = 0;
        await animate(300, g, t => spin(t * 300, 1 - t));
        p.eyes = 'right';
        await animate(480, g, t => { loose = t; });
      },
      clean: () => props.delete(flower),
    });
  },
};
