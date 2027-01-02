import { animate, clamp, easeInOut, env, wait } from '../core.js';
import { blendHex } from '../color.js';
import { pointOf, setShape } from '../companion.js';
import { inkAt } from '../ink.js';
import { layOver, takeOff } from '../look-over.js';
import { props } from '../stage.js';
import { drawTurned } from './weapons.js';

export default {
  label: 'Antler shine',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { sit, eyes } = p, { target } = me;
    const body = (me.look.design || me.design).body, art = body.legs.art;
    const foot = art.flatMap((row, r) => [...row].flatMap((ch, c) =>
      ch === '.' ? [] : [[c - 1, -5 + r, '@' + ch, inkAt(body, 'leg', c, r)]]));
    const arm = [...foot, [-1, -3, '@f'], [0, -3, '@F'], [-1, -2, '@f'], [0, -2, '@F'], [0, -1, '@F'], [0, 0, '@F']];
    const shine = [0, 0];
    const antlers = { make(own) {
      return Object.assign(Object.create(own), { moves: true, color(tag, c, r, now, ink) {
        const color = own.color(tag, c, r, now, ink);
        if ((ink && ink !== '.') || !['@A', '@a'].includes(tag) || color.length !== 7) return color;
        return blendHex(color, tag === '@A' ? '#FFF3D1' : '#D9B987', 0.62 * shine[c < 0 ? 0 : 1]);
      } });
    } };
    let side = -1, angle = 0;
    const paw = { kind: 'antlerpaw', owner: me, alpha: 0, drawFront(now) {
      const q = pointOf(me, [side < 0 ? 1 : 11, 6]), s = me.s;
      const room = (side < 0 ? q.x : env.W - q.x) / s;
      const turn = clamp(angle, -Math.max(0, room - 1) / 5, Math.max(0, room - 1) / 5);
      const px = side < 0 ? arm : arm.map(([c, r, tag, ink]) => [-c, r, tag, ink]);
      drawTurned(px, q.x, q.y, s, side * turn, me.look, now);
    } };
    try {
      p.sit = false;
      setShape(me, 'normal', 'front');
      layOver(me, antlers);
      props.add(paw);
      p.eyes = 'left';
      await wait(850, g);
      p.eyes = 'right';
      await wait(850, g);
      p.eyes = 'up';
      for (const [i, dir] of [[0, -1], [1, 1]]) {
        side = dir;
        await animate(2900, g, t => {
          const k = easeInOut(t), rub = Math.sin(2 * Math.PI * k) ** 2;
          angle = 0.65 * (1 - Math.sin(Math.PI * k)) - 0.32 * rub;
          paw.alpha = easeInOut(clamp(Math.min(t * 3, (1 - t) * 3), 0, 1));
          shine[i] = k;
        });
      }
      p.eyes = 'closed';
      await wait(850, g);
      await animate(1250, g, t => { shine[0] = shine[1] = 1 - easeInOut(t); });
      await wait(500, g);
    } finally {
      props.delete(paw);
      takeOff(me, antlers);
      Object.assign(p, { sit, eyes });
      me.target = target;
    }
  },
};
