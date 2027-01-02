// Polishing his bow (Cupid): facing you, he holds his golden bow up before him and rubs it with his
// other hand, quick little rubs, sparkles flying off it; a glint runs up along it and he holds it up
// high to admire it, eyes shut, pleased as anything. Then he plucks the string: twang, a little
// note floats up, and he lowers it again.

import { wait, animate, lerp, rand, pick, easeOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import * as fx from '../particles.js';
import { loveOf } from './hearts.js';

const SHINE = ['#FFFFFF', '#FFF6C8', '#FFE58A'];
// A little music note (its bottom left at (0, 0)), in his love's color.
const note = color => [[2, -4, color], [2, -3, color], [3, -3, color], [2, -2, color], [0, -1, color], [1, -1, color], [2, -1, color], [0, 0, color], [1, 0, color]];

export default {
  label: 'Shines bow',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    if (!me.anchor) return;
    standHere(me);
    setShape(me, 'normal', 'front');
    await wait(150, g);
    try {
      // The bow up before him, and his other hand comes over to it.
      p.armsFront = true;
      p.eyes = 'down';
      await animate(300, g, t => { p.armR = lerp(0, -1.1, easeOut(t)); p.armL = lerp(0, -0.9, easeOut(t)); });
      const bow = () => handPoint(me, 'R');
      // Quick little rubs, sparkles flying off it.
      for (let k = 0; k < 6; k++) {
        await animate(130, g, t => { p.armL = -0.9 - 0.45 * Math.sin(Math.PI * t); });
        const q = bow();
        fx.emit({ kind: 'square', x: q.x + rand(-1, 3) * s, y: q.y + rand(-2, 3) * s, vx: rand(-5, 5) * s, vy: -rand(2, 7) * s,
          life: rand(260, 420), size: rand(0.35, 0.6), color: pick(SHINE), shrink: true, fade: 0.9 });
      }
      // A glint runs up along it.
      p.armL = 'side';
      for (let k = 0; k < 4; k++) { const q = bow(); fx.star(q.x + 2 * s, q.y + (3 - k * 1.5) * s, 300); await wait(90, g); }
      // Held up high to admire, eyes shut, so pleased.
      p.armsFront = false;
      await animate(260, g, t => { p.armR = lerp(-1.1, Math.PI * 0.85, easeOut(t)); });
      p.eyes = 'closed';
      pulse(me, 'stretch');
      { const q = bow(); fx.star(q.x + s, q.y - 2 * s, 520); }
      await wait(700, g);
      // Twang: a little note floats up.
      p.eyes = 'up';
      await animate(160, g, t => { p.armL = lerp(0, 2.4, t); });
      const q = bow();
      fx.emit({ kind: 'sprite', art: note(loveOf(me)[3]), x: q.x + 3 * s, y: q.y, vx: 3 * s, vy: -8 * s, life: 1000, scale: Math.max(1, Math.round(s * 0.7)), fade: 1 });
      await animate(200, g, t => { p.armR = Math.PI * 0.85 + Math.sin(t * Math.PI * 4) * 0.06 * (1 - t); p.armL = lerp(2.4, 0, t); });
      await wait(300, g);
      await animate(260, g, t => { p.armR = lerp(Math.PI * 0.85, 0, easeOut(t)); });
    } finally {
      Object.assign(p, { armL: 'side', armR: 'side', armsFront: false, eyes: 'center' });
    }
    await wait(200, g);
  },
};
