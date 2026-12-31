import { animate, wait } from '../core.js';
import { blit, linePx, sprite } from '../pixels.js';
import { props } from '../stage.js';
import { letDown } from './letdown.js';

const half = sprite(`
.CC..CCCCC..CC.
CBBCCBBBBBCCBBC
ABABBBABBBABABA
.ABABABBBABABA.
..AABABABABAA..
....AAAAAAA....
`, { A: '#9D502D', B: '#D78743', C: '#FFCE74' }, -7, -6);

export default {
  label: 'Walnut gondola',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose;
    let full, fold = 0;
    const boat = { owner: me, kind: 'walnut', draw(now) {
      if (!me.rig) return;
      const s = me.s, px = [], w = Math.round(12 * full);
      const top = Math.round((me.rig.hatTop - 9) * (1 - fold)) - Math.round(8 * fold);
      for (const d of [-1, 1]) px.push(...linePx(d * 7, -4, d * w, top + 6, '#B58650'));
      for (let x = -w; x <= w; x++) {
        const c = Math.abs(x), tuck = Math.max(0, c - w + 3);
        for (let r = 0; r <= 4; r++) {
          const line = c === w - 1 || r === 1;
          px.push([x, top + r + tuck, r === 4 ? '#8986AB' : line ? '@R' : '@W']);
        }
      }
      blit(px, me.x - s / 2, me.y, s, now, me.look);
    }, drawFront(now) {
      blit(half.filter(([x]) => Math.abs(x) <= 7 * (1 - fold)), me.x - me.s / 2, me.y, me.s, now);
    } };
    function board(u) {
      props.add(boat);
      full = u;
      boat.alpha = Math.min(1, u * 4);
      Object.assign(p, { eyes: 'center', legs: 'stand', armL: 'side', armR: 'side' });
    }
    return letDown(spot, g, from, {
      opens: 300, sink: 21, sway: [1, 2300],
      leave: g => animate(380, g, board),
      frame({ open }) { if (open) board(open); },
      async lands(g) {
        if (!full) return;
        await animate(380, g, t => { fold = t * t; full = 1 - fold; boat.alpha = 1 - fold; });
        p.armR = 'up';
        await wait(340, g);
      },
      clean: () => props.delete(boat),
    });
  },
};
