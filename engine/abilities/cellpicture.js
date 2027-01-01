import { animate, wait, easeInOut, clamp } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { props } from '../stage.js';
import { worksheet, GRID, PALE, INK } from './excelparts.js';

// Start at the point. The two last squares give it away.
const cells = [[2, 3], [3, 2], [2, 2], [1, 2], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [3, 0], [1, 0]];

export default {
  label: 'Cell art',
  size: 'small',
  idle: async g => {
    const { me } = g;
    standHere(me);
    const { target, pose: p } = me, { eyes } = p;
    let filled = 0;
    const sheet = worksheet(me, { w: 12, h: 11, whole: true, draw({ ctx, box }) {
      box(0, 2, 12, 9, GRID);
      box(0, 10, 12, 1, INK);
      for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) {
        box(1 + 2 * c, 2 + 2 * r, 2, 2, (c + r) % 2 ? PALE : '#FFFFFF');
      }
      cells.forEach(([c, r], i) => {
        ctx.save();
        ctx.globalAlpha *= easeInOut(clamp((filled - i) / 1.6, 0, 1));
        box(1 + 2 * c, 2 + 2 * r, 2, 2, r > 1 ? '#C83055' : '#F24E68');
        ctx.restore();
      });
    } });
    sheet.open = 1;
    sheet.alpha = 0;
    try {
      setShape(me, 'normal');
      p.eyes = 'up';
      await animate(1100, g, t => { sheet.alpha = easeInOut(t); });
      await animate(5800, g, t => { filled = t * (cells.length + 0.6); });
      await wait(1400, g);
      p.eyes = 'closed';
      await wait(1800, g);
      p.eyes = 'up';
      await animate(1300, g, t => { sheet.alpha = 1 - easeInOut(t); });
    } finally {
      props.delete(sheet);
      p.eyes = eyes;
      me.target = target;
    }
  },
};
