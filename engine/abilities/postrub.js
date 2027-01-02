import { animate, easeInOut, env, lerp, wait } from '../core.js';
import { groundLift, setShape } from '../companion.js';
import { props } from '../stage.js';
import { blit, mirror, sprite } from '../pixels.js';
import { endsOf } from './endsof.js';

const POST = sprite([
  '.LLLL.',
  'LLLHHH',
  'LLHbbd',
  'LbHbbd',
  'LbHdbd',
  'LbHdbd',
  'LbHbbd',
  'LdHbbd',
  'LdHdbd',
  'LdHdbd',
  'LbHbbd',
  'Lbbddd',
  '.ddddd',
].join('\n'), { L: '#CE9E67', H: '#B7814D', b: '#95653D', d: '#71472E' }, -3, -13);

export default {
  label: 'Back scratch',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    const shape = { ...me.shape }, { target, view, face, rot, rotAround, jump } = me;
    const { eyes, blink, tail, sit } = p;
    const space = endsOf(me), left = space ? (me.x - space.x1) / me.s : 0, right = space ? (space.x2 - me.x) / me.s : 0;
    const margin = 13 * me.s;
    const side = me.x < margin ? 1 : env.W - me.x < margin ? -1 : left === right ? -(face || 1) : left > right ? -1 : 1;
    const offset = Math.max(4, Math.min(7, Math.floor((side < 0 ? left : right) - 3)));
    let height = 0;
    const post = { kind: 'scratching post', owner: me, draw(now) {
      const px = POST.filter(([, r]) => r >= -height);
      blit(side < 0 ? px : mirror(px), me.x + side * offset * me.s, me.y, me.s, now, null);
    } };
    props.add(post);
    const rub = amount => {
      me.rot = lerp(rot, -side * 0.13, amount);
      me.jump = jump + Math.max(0, Math.ceil(groundLift(me, me.rot))) * me.s;
      me.target = { ...me.target, bh: me.shapes.side.bh + Math.round(2 * amount) };
      p.tail = lerp(tail || 0, -0.5, amount);
    };
    try {
      setShape(me, 'side', 'side', -side);
      p.sit = false;
      p.eyes = side < 0 ? 'left' : 'right';
      me.rotAround = 'center';
      await animate(1750, g, t => {
        height = Math.round(13 * easeInOut(t));
        rub(0.35 * t);
      });
      p.eyes = 'closed';
      p.blink = false;
      await animate(6400, g, t => rub(0.35 + 0.65 * Math.sin(3 * Math.PI * t) ** 2));
      await wait(850, g);
      p.eyes = 'center';
      await animate(1650, g, t => {
        const k = easeInOut(t);
        height = Math.round(13 * (1 - k));
        rub(0.35 * (1 - k));
      });
    } finally {
      props.delete(post);
      Object.assign(p, { eyes, blink, tail, sit });
      Object.assign(me, { target, shape, view, face, rot, rotAround, jump });
    }
  },
};
