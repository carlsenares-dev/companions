import { animate, easeInOut, env, lerp, wait } from '../core.js';
import { handPoint } from '../companion.js';
import { blit } from '../pixels.js';
import { itemArt } from '../rig.js';
import { props } from '../stage.js';
import { endsOf } from './endsof.js';
import { designOf, EMPTY } from './weapons.js';

export default {
  label: 'Flag lean',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { armR, grip, variant } = p;
    const { rot, rotAround, jump } = me;
    const dir = me.face || 1;
    const flag = itemArt(designOf(me), 'flag').px;
    const reverse = itemArt(designOf(me), 'flag', true).px;
    let plant = 0, plantedX, breeze = 0;
    const pole = { kind: 'planted flag', owner: me, drawFront(now) {
      const s = me.s, h = handPoint(me, 'R');
      const x = plantedX === undefined ? h.x - s / 2 : me.x + plantedX * s;
      const y = me.y + Math.round((h.y - s / 2 - me.y) / s) * s;
      const side = x + dir * 7 * s >= env.W || x + dir * 6 * s < 0 ? -dir : dir;
      const art = side < 0 ? reverse : flag;
      const cloth = art.map(([c, r, color]) => [
        c * side, r + Math.round(Math.sin(breeze - c / 2) * Math.min(c / 4, 1) * Math.sin(Math.PI * plant / 2)), color,
      ]);
      const floor = endsOf(me);
      const fits = floor && floor.base.kind !== 'text' && x >= floor.x1 && x + s <= floor.x2;
      const depth = fits ? Math.max(2, Math.round((me.y - y) / s * plant)) : 2;
      for (let r = 2; r < depth; r++) cloth.push([0, r, r === depth - 1 ? '@o' : '@O']);
      blit(cloth, x, y, s, now, me.look);
    } };
    try {
      await wait(600, g);
      p.grip = EMPTY;
      props.add(pole);
      await animate(1950, g, t => {
        plant = easeInOut(t);
        p.armR = lerp(2.4, 1.65, plant);
      });
      plantedX = Math.round((handPoint(me, 'R').x - me.x - me.s / 2) / me.s);
      p.variant = 'shut3';
      me.rotAround = 'feet';
      await animate(5550, g, t => {
        const lean = Math.sin(Math.PI * t) ** 2;
        me.rot = dir * 0.09 * lean;
        me.jump = me.s * 0.8 * lean;
        breeze = t * Math.PI * 3;
        if (t > 0.65) p.variant = 'shut4';
      });
      p.variant = variant;
      plantedX = undefined;
      await animate(1800, g, t => {
        plant = 1 - easeInOut(t);
        p.armR = lerp(2.4, 1.65, plant);
      });
      props.delete(pole);
      Object.assign(p, { armR, grip });
      await wait(450, g);
    } finally {
      props.delete(pole);
      Object.assign(p, { armR, grip, variant });
      Object.assign(me, { rot, rotAround, jump });
    }
  },
};
