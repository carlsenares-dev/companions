import { animate, easeInOut, wait } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { blit, sprite } from '../pixels.js';
import { props } from '../stage.js';
import { drawTurned } from './weapons.js';
import { diskPx } from './sunlight.js';
import { roomBeside } from './roombeside.js';

const sun = diskPx(2.4, ['#FFF7BC', '#FFE57B', '#FFC349', '#F6A348', '#EC8D37']);
const spot = me => roomBeside(me, 6, { gap: 0, height: 16, prefer: me.face });

export default {
  label: 'Sunbath',
  size: 'small',
  room: me => !!spot(me),
  async idle(g) {
    const { me } = g;
    standHere(me);
    const side = spot(me)?.side;
    if (!side) return;
    const { pose: p, target } = me, { nod, eyes, patch } = p;
    const { out } = (me.look.design || me.design).body.variants;
    const rows = out.behind[side > 0 ? 1 : 0][2];
    const wing = sprite(rows.join('\n'), { W: '@W', w: '@w', K: '@K' }, side > 0 ? 0 : -7, -2);
    const col = side > 0 ? 10 : 0;
    const open = { col, row: 7, rows: out.art.slice(7).map(row => row.slice(col, col + 3)) };
    let spread = 0, warmth = 0;
    const bath = { kind: 'sunbath', owner: me, alpha: 0, draw(now) {
      const { x, y, s } = me;
      blit(sun, x + (side * (8 + Math.round(warmth * 2)) - 0.5) * s, y - 13 * s, s, now, null);
      drawTurned(wing, x + (side * 4 + 0.5) * s, y - 7 * s, s, side * 0.72 * (1 - spread), me.look, now);
    } };
    props.add(bath);
    try {
      setShape(me, 'normal');
      p.eyes = 'up';
      await animate(1500, g, t => {
        bath.alpha = easeInOut(t);
        me.target.leg = Math.round(2 * (1 - t));
      });
      p.eyes = 'closed';
      await animate(1800, g, t => { spread = easeInOut(t); p.patch = spread > 0.22 ? open : patch; });
      // Follow the sun, even with both eyes shut.
      await animate(4800, g, t => {
        warmth = easeInOut(t);
        p.nod = side * 0.72 * warmth;
        spread = 1 - 0.15 * Math.sin(Math.PI * t);
      });
      await wait(850, g);
      await animate(1700, g, t => { spread = 1 - easeInOut(t); p.nod = side * 0.72 * spread; p.patch = spread > 0.22 ? open : patch; });
      p.eyes = 'up';
      await animate(1400, g, t => { bath.alpha = 1 - easeInOut(t); me.target.leg = Math.round(2 * t); });
    } finally {
      props.delete(bath);
      Object.assign(p, { nod, eyes, patch });
      me.target = target;
    }
  },
};
