// The little one hangs on to the painted lid with both arms, and the lid carries everybody down.
import { animate, easeOut, wait } from '../core.js';
import { blit } from '../pixels.js';
import { props } from '../stage.js';
import { dollsOf } from './dolls.js';
import { letDown } from './letdown.js';

export default {
  label: 'Half open',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me;
    let dolls;
    const hands = { kind: 'dollHands', owner: me, drawFront(now) {
      const s = me.s, lid = dolls.apart;
      if (!lid || lid.y > -12) return;
      const high = Math.round(-lid.y) - 9;                   // from its shoulders up to the rim
      for (const d of [-1, 1]) {
        const px = [[0, -high - 1, '@f']];                    // (its hand over the rim)
        for (let k = 0; k <= high; k++) px.push([0, -k, '@B']);
        blit(px, me.x + d * 4 * s, me.y - 9 * s, s, now, me.look);
      }
    } };
    function lift(open, swing) {
      if (!dolls) {
        dolls = dollsOf(me, true);
        props.add(hands);
      }
      const [big, little] = dolls.list;
      big.eyes = 'down';
      Object.assign(little, { home: false, behind: 0, y: -2 * open, eyes: swing < 0 ? 'left' : 'right' });
      dolls.apart = { x: swing * 0.5, y: -7 - 9 * open, rot: swing * 0.1 };
    }
    return letDown(spot, g, from, {
      opens: 390, sink: 18, sway: [5, 1800],
      leave: g => animate(390, g, t => lift(easeOut(t), 0)),
      frame({ open, swing }) { if (open) lift(open, swing); },
      async lands(g) {
        if (!dolls) return;
        await animate(350, g, t => lift(1 - 0.9 * t * t, 0));
        await animate(300, g, t => lift(0.1 * (1 - t), Math.sin(2 * Math.PI * t) * (1 - t)));
        dolls.apart = null;
        dolls.list[1].home = true;
        dolls.list[1].behind = null;
        dolls.list[0].eyes = 'center';
        await wait(120, g);
      },
      clean() { props.delete(hands); dolls?.done(); },
    });
  },
};
