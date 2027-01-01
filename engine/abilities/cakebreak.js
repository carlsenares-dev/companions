import { animate, wait, easeInOut, lerp } from '../core.js';
import { standHere, setShape, handPoint } from '../companion.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { EMPTY, itemPx } from './weapons.js';
import { cakeProp } from './bigeyes.js';
import { wolfIn } from './wolfparts.js';
import { endsOf } from './endsof.js';

function room(me) {
  const q = endsOf(me);
  return !!q && me.x - q.x1 >= 15 * me.s && q.x2 - me.x >= 8 * me.s;
}

export default {
  label: 'Cake break',
  size: 'small',
  room,
  async idle(g) {
    const { me } = g;
    standHere(me);
    if (!room(me)) return;
    const { target, pose: p } = me, { armL, armR, grip, holdArm, eyes, armsFront } = p;
    const paw = sprite('.T.T.\nTGTGT\n.GGGg\n.GGgg\n.gGGg\n.gGGg\n.gGGg\n.gGGg', wolfIn(me.chosen?.skin).body.palette);
    const basket = itemPx(me, 'basket'), spare = itemPx(me, 'cake');
    let placed = 0, reach = 0, taken = false, cake;
    const picnic = { kind: 'picnic', owner: me, drawFront(now) {
      const { x, y, s } = me, h = handPoint(me, 'L');
      const put = (px, dx, dy) => blit(px.filter(([, r]) => r + dy < 0), x + dx * s, y + dy * s, s, now, me.look);
      const bx = Math.round(lerp((h.x - x) / s, -7, placed));
      const by = Math.min(-3, Math.round(lerp((h.y - y) / s, -3, placed)));
      const left = -15 + Math.round(4 * reach), up = 2 - Math.round(8 * reach);
      if (!taken) put(spare, bx - 1, by + 1 - Math.round(3 * placed));
      put(basket, bx, by);
      put(paw, left, up);
      if (taken) put(spare, left + 3, up + 1);
    } };
    const lower = k => {
      placed = k;
      p.armL = 0.85 * k;
      me.target.leg = 2 - Math.round(k);
    };
    try {
      setShape(me, 'normal');
      p.eyes = 'down';
      await wait(550, g);
      Object.assign(p, { holdArm: 'L', grip: EMPTY, armsFront: true });
      props.add(picnic);
      await animate(1500, g, t => lower(easeInOut(t)));
      cake = cakeProp(me, () => {
        const h = handPoint(me, 'R');
        return { x: h.x - me.s / 2, y: Math.min(h.y + me.s / 2, me.y - me.s) };
      }, 1);
      cake.alpha = 0;
      await animate(1250, g, t => { cake.alpha = easeInOut(t); p.armR = -1.35 * cake.alpha; });
      const bite = async () => {
        await animate(900, g, t => { p.armR = -1.35 - 1.2 * easeInOut(t); });
        p.eyes = 'closed';
        cake.bites += 2;
        await wait(400, g);
        await animate(850, g, t => { p.armR = -2.55 + 1.2 * easeInOut(t); });
      };
      await bite();
      await animate(1450, g, t => { reach = easeInOut(t); });
      p.eyes = 'left';
      await wait(700, g);
      taken = true;
      await animate(1800, g, t => { reach = 1 - easeInOut(t); });
      await bite();
      await animate(1550, g, t => {
        const k = easeInOut(t);
        p.armR = -1.35 * (1 - k);
        lower(1 - k);
      });
    } finally {
      props.delete(picnic);
      props.delete(cake);
      Object.assign(p, { armL, armR, grip, holdArm, eyes, armsFront });
      me.target = target;
    }
  },
};
