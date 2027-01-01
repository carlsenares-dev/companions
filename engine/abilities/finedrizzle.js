import { animate, wait, easeInOut, lerp, clamp } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { endsOf } from './endsof.js';
import { dome } from './umbrellaspin.js';

const drops = [-4, 2, 5, -2, 0, -5, 3, 1, -3, 5, -1, 4, -5, 2, -3, 4];
const pale = '#9EDAF8', blue = '#397DBC';

function room(me) {
  const q = endsOf(me);
  return !!q && Math.min(me.x - q.x1, q.x2 - me.x) >= 10 * me.s && Math.min(me.y, q.base.geom()?.room ?? Infinity) >= 26 * me.s;
}

export default {
  label: 'Fine drizzle',
  size: 'small',
  room,
  async idle(g) {
    const { me } = g;
    standHere(me);
    if (!room(me)) return;
    const { target, pose: p } = me, { eyes } = p;
    const { normal, squash } = me.shapes;
    let time = 0;
    const rain = { kind: 'drizzle', owner: me, alpha: 0, draw(now) {
      const px = [];
      drops.forEach((c, i) => {
        const t = (time - 400 * i) / 1350;
        if (t <= 0 || t >= 1) return;
        const y = Math.round(lerp(-24, -15 + dome(c), t));
        px.push([c, y - 1, pale], [c, y, blue]);
      });
      blit(px, me.x, me.y, me.s, now, null);
    }, drawFront(now) {
      const px = [];
      // A bead runs down each rib. The last one hangs on.
      for (const i of [2, 5, 9, 12, 15]) {
        const age = time - i * 400 - 1350;
        if (age < 0) continue;
        const side = Math.sign(drops[i]), hang = i === 15 ? 1050 : 240;
        const run = clamp(age / 750, 0, 1);
        const fall = Math.max(0, (age - 750 - hang) / 570);
        const x = side * Math.round(lerp(Math.abs(drops[i]), 8, run));
        const y = Math.round(-15 + dome(x) + 4 * run + 6 * fall ** 2);
        if (y < 0) px.push([x, y - 1, pale], [x, y, blue]);
      }
      blit(px, me.x, me.y, me.s, now, null);
    } };
    const open = k => {
      me.target.bw = Math.round(lerp(normal.bw, squash.bw, k));
      me.target.bh = Math.round(lerp(normal.bh, squash.bh, k));
    };
    props.add(rain);
    try {
      setShape(me, 'normal');
      p.eyes = 'up';
      await animate(10100, g, t => {
        time = 10100 * t;
        rain.alpha = easeInOut(Math.min(1, time / 950, (10100 - time) / 900));
        open(easeInOut(Math.min(1, time / 1750)));
        if (time > 1150) p.eyes = 'closed';
        if (time > 8850) p.eyes = 'right';
      });
      await wait(400, g);
      await animate(1550, g, t => open(1 - easeInOut(t)));
    } finally {
      props.delete(rain);
      p.eyes = eyes;
      me.target = target;
    }
  },
};
