import { animate, chance, easeOut, wait } from '../core.js';
import { props } from '../stage.js';
import { copiesProp, snapInto, STATE } from './superposition.js';
import { letDown } from './letdown.js';

export default {
  label: 'Two ways down',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, veil = me.veil;
    let twins, width = 0, choice;
    function join() {
      props.delete(twins);
      me.veil = veil;
    }
    return letDown(spot, g, from, {
      opens: 270, sink: 28,
      frame({ open, t, left }) {
        if (!open) return;
        if (!twins) {
          me.veil = () => [];
          twins = copiesProp(me, () => STATE.map((swap, i) => ({
            x: me.x + (i ? 1 : -1) * width * me.s,
            alpha: choice == null ? 0.76 : +(choice === i),
            pose: { swap, eyes: i ? 'left' : 'right' },
          })));
        }
        width = easeOut(Math.min(open, t / 470)) * (8 + Math.min(4, left / 3) * Math.sin(t / 540) ** 2);
      },
      async lands(g) {
        if (!twins) return;
        choice = chance(0.5) ? 0 : 1;
        const side = width;
        await animate(150, g, t => { width = side * (1 - t * t); });
        join();
        await snapInto(g, { state: choice, hold: () => wait(280, g) });
      },
      clean: join,
    });
  },
};
