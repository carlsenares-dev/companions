import { clockNow } from '../clock.js';
import { animate, wait, easeInOut } from '../core.js';
import { standHere, setShape, rigOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { pool } from './water.js';
import { LOOKS } from './pond.js';
import { endsOf } from './endsof.js';

function radius(me) {
  const q = endsOf(me);
  return q ? Math.min(11, Math.floor(Math.min(me.x - q.x1, q.x2 - me.x) / me.s - 0.5)) : 0;
}

export default {
  label: 'Puddle blink',
  size: 'small',
  room: me => radius(me) >= 7,
  async idle(g) {
    const { me } = g;
    standHere(me);
    const r = radius(me);
    if (r < 7) return;
    const { pose: p, target, sink, veil, nextBlink } = me, { eyes, blink } = p;
    const water = LOOKS.pond.water;
    const puddle = pool(me, me.x, me.y, water, { look: 'still' }), { draw } = puddle;
    // (Under it in every frame: its window can move, or just be opening.)
    puddle.draw = now => { puddle.x = me.x; puddle.y = me.y - (Math.floor(r * 0.28) + 0.5) * me.s; draw(now); };
    let ripple = 0;
    const edge = { kind: 'ripples', owner: me, alpha: 0, drawFront(now) {
      const px = [];
      for (let c = -r + 2; c <= r - 2; c++) {
        const d = Math.abs(c);
        px.push([c, -2, water[d === ripple || d === ripple + 1 ? 0 : 2]]);
        if (d <= r - 4) px.push([c, -1, water[3]]);
      }
      blit(px, me.x, me.y, me.s, now, null);
    } };
    props.add(edge);
    const dip = k => {
      me.sink = Math.round(k * 5) / me.shape.bh;
      edge.alpha = k;
    };
    try {
      setShape(me, 'normal');
      me.nextBlink = Infinity;
      p.blink = false;
      p.eyes = 'down';
      puddle.alpha = 0;
      await animate(1450, g, t => {
        puddle.alpha = easeInOut(t);
        puddle.r = Math.round(r * puddle.alpha);
      });
      p.eyes = 'center';
      await animate(1800, g, t => dip(easeInOut(t)));
      // Borrow just one lid at a time from the sleeping face.
      p.eyes = 'closed';
      const shut = rigOf(me, clockNow());
      p.eyes = 'center';
      for (const side of [-1, 1]) {
        const lid = shut.px.filter(([c, y]) => side * c > 0 && y >= shut.top + 1 && y <= shut.top + 2);
        await wait(600, g);
        me.veil = rig => [...rig.layers, { px: lid }];
        await animate(1900, g, t => {
          ripple = Math.round(easeInOut(t) * r);
          if (t > 0.5) me.veil = veil;
        });
      }
      await wait(600, g);
      await animate(1650, g, t => dip(1 - easeInOut(t)));
      await animate(1300, g, t => {
        puddle.alpha = 1 - easeInOut(t);
        puddle.r = Math.round(r * puddle.alpha);
      });
    } finally {
      props.delete(edge);
      props.delete(puddle);
      Object.assign(me, { target, sink, veil, nextBlink });
      Object.assign(p, { eyes, blink });
    }
  },
};
