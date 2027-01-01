import { animate, wait, easeInOut } from '../core.js';
import { standHere, setShape, handPoint } from '../companion.js';
import { layOver, takeOff } from '../look-over.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { endsOf } from './endsof.js';

const grit = sprite('FFFF\nSsSs\ndddd', {
  F: '#E8C499', S: '#AD6451', s: '#D68B62', d: '#793F3A',
}, -2, -1);

const cross = { make(under, base) {
  const design = under.design || base, { body } = design;
  const at = body.eyes.at.map(([x, y], i) => [x + (i ? -1 : 1), y]);
  return Object.assign(Object.create(under), { design: { ...design, body: { ...body, eyes: { ...body.eyes, at } } } });
} };

const room = me => {
  const q = endsOf(me);
  return !!q && q.x2 - me.x >= 10.5 * me.s;
};

export default {
  label: 'Sands nose',
  size: 'small',
  room,
  async idle(g) {
    const { me } = g;
    standHere(me);
    if (!room(me)) return;
    const { pose: p, target } = me, { armR, eyes, armsFront } = p;
    const paper = { kind: 'sandpaper', owner: me, alpha: 0, drawFront(now) {
      const { x, y } = handPoint(me, 'R');
      blit(grit, x - me.s / 2, y - me.s / 2, me.s, now, null);
    } };
    props.add(paper);
    try {
      setShape(me, 'normal');
      p.eyes = 'down';
      p.armsFront = true;
      await animate(950, g, t => { paper.alpha = easeInOut(t); });
      await animate(1550, g, t => { p.armR = 2.4 * easeInOut(t); });
      p.eyes = 'right';
      await animate(4500, g, t => { p.armR = 2.4 + 0.62 * Math.sin(3 * Math.PI * t) ** 2; });
      await animate(1500, g, t => { p.armR = 2.4 * (1 - easeInOut(t)); });
      p.eyes = 'closed';
      layOver(me, cross);
      await wait(340, g);
      p.eyes = 'center';
      await animate(1300, g, t => { paper.alpha = 1 - easeInOut(t); });
      await wait(850, g);
      p.eyes = 'closed';
      await wait(350, g);
    } finally {
      props.delete(paper);
      takeOff(me, cross);
      Object.assign(p, { armR, eyes, armsFront });
      me.target = target;
    }
  },
};
