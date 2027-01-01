import { animate, wait, easeInOut, lerp } from '../core.js';
import { standHere, setShape, pointIn } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { blendHex } from '../color.js';
import { inkAt, inked } from '../ink.js';
import { UNDYED, pose } from './bluedye.js';
import { drawTurned } from './weapons.js';

// The same legs, turned in front of his bib. What is painted on one washes off with the dye.
function paw(me, index, angle, bare, now) {
  const { s, look } = me, { body } = look.design || me.design, { legs } = body;
  const q = pointIn(me, [legs.cols[index], 12], me.design.body.variants.throne.art);
  const px = legs.art.flatMap((row, r) => [...row].map((letter, c) => {
    const ink = inkAt(body, 'leg', c, r), own = look.color('@' + letter, c, r, now, ink);
    return [c, r, r && bare ? blendHex(own, look.color('@' + UNDYED[r === 2 ? 'I' : 'i'], c, r, now, inked(ink, false)), bare) : own];
  }));
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const x = q.x + (1 - cos - sin) * s / 2;
  const y = q.y + (1 + cos - sin) * s / 2;
  const lift = Math.max(0, 3 * cos + Math.abs(sin) - 3);
  drawTurned(px, x, y - Math.ceil(lift * s), s, angle, null, now);
}

export default {
  label: 'Brown spot',
  size: 'small',
  idle: async g => {
    const { me } = g;
    standHere(me);
    const { pose: p, target, shape, view } = me, { eyes, legs, variant } = p;
    const wash = { kind: 'paws', owner: me, right: 0, left: 0, lick: 0, bare: 0, drawFront(now) {
      paw(me, 1, wash.right, wash.bare, now);
      paw(me, 0, wash.left, 0, now);
      if (wash.lick) {
        const q = pointIn(me, me.design.body.mouths[0], me.design.body.variants.throne.art);
        const tongue = [[0, 1, '#F17A85'], [1, 1, '#CE4860'], [0, 2, '#CE4860'], [1, 2, '#CE4860']];
        blit(tongue.slice(0, wash.lick * 2), q.x - me.s / 2, q.y - me.s / 2, me.s, now);
      }
    } };
    try {
      setShape(me, 'normal');
      p.eyes = 'down';
      await wait(600, g);
      pose(me, 'throne');
      props.add(wash);
      await animate(1500, g, t => { wash.right = 2.42 * easeInOut(t); });
      p.eyes = 'closed';
      for (let i = 0; i < 2; i++) {
        await animate(1450, g, t => {
          wash.lick = Math.round(2 * Math.sin(Math.PI * t));
          wash.right = 2.42 + 0.22 * Math.sin(Math.PI * t);
          wash.bare = (i + easeInOut(t)) / 2;
        });
      }
      p.eyes = 'down';
      await animate(950, g, t => { wash.right = lerp(2.42, 1.65, easeInOut(t)); });
      await wait(950, g);
      for (const gaze of ['left', 'right', 'down']) { p.eyes = gaze; await wait(450, g); }
      await animate(950, g, t => { wash.left = -1.65 * easeInOut(t); });
      await animate(900, g, t => { wash.bare = 1 - easeInOut(t); });
      p.eyes = 'closed';
      await wait(800, g);
      await animate(1550, g, t => { wash.right = 1.65 * (1 - easeInOut(t)); wash.left = -wash.right; });
    } finally {
      props.delete(wash);
      Object.assign(p, { eyes, legs, variant });
      Object.assign(me, { target, shape, view });
    }
  },
};
