import { animate, wait, easeInOut } from '../core.js';
import { standHere, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { waterOf, wave } from './water.js';
import { endsOf } from './endsof.js';

const beach = sprite('.........ssssss.....\n......ssSsssssssSS..\n...sssSSssSssSsssss.\n.ddddSSddSSddddSSddd',
  { s: '#F6D38A', S: '#DDA353', d: '#B97C46' }, -11, -4);

function room(me) {
  const q = endsOf(me);
  return !!q && me.x - q.x1 >= 11 * me.s && q.x2 - me.x >= 11 * me.s;
}

export default {
  label: 'Seaside',
  size: 'small',
  room,
  async idle(g) {
    const { me } = g;
    standHere(me);
    if (!room(me)) return;
    const { pose: p, target, sink } = me, { eyes, legTurns, armL } = p;
    const shore = { kind: 'beach', owner: me, alpha: 0, draw(now) {
      blit(beach, me.x, me.y, me.s, now, null);
    } };
    props.add(shore);
    const surf = wave(me, me.x, me.y, 1, waterOf(me), { still: true });
    const tide = (reach, depth) => {
      surf.len = Math.round(reach);
      surf.x = me.x + (surf.len - 11) * me.s;
      surf.y = me.y;
      surf.h = depth;
    };
    const sit = k => {
      p.legTurns = [1.32 * k, -1.32 * k];
      p.armL = 0.75 * k;
      me.sink = Math.max(Number.EPSILON, Math.round(k) / 15);
    };
    try {
      setShape(me, 'normal');
      p.eyes = 'down';
      sit(0);
      await animate(1400, g, t => { surf.alpha = shore.alpha = easeInOut(t); tide(6, 3 * shore.alpha); });
      await animate(1300, g, t => sit(easeInOut(t)));
      p.eyes = 'closed';
      // The last one gets his robe wet.
      for (const high of [false, false, true]) {
        await animate(2600, g, t => {
          const k = Math.sin(Math.PI * t) ** 2;
          tide(6 + k * (high ? 12 : 9), 3 + (high ? k : 0));
          if (high && t > 0.35) p.eyes = 'down';
        });
      }
      await wait(350, g);
      await animate(1200, g, t => sit(1 - easeInOut(t)));
      await animate(1200, g, t => { surf.alpha = shore.alpha = 1 - easeInOut(t); tide(6, 3 * shore.alpha); });
    } finally {
      props.delete(surf);
      props.delete(shore);
      Object.assign(p, { eyes, legTurns, armL });
      Object.assign(me, { target, sink });
    }
  },
};
