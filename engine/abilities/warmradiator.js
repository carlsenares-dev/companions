import { animate, easeInOut, env, lerp, wait } from '../core.js';
import { groundLift } from '../companion.js';
import { blendHex } from '../color.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { wear } from './inchworm.js';

const RADIATOR = sprite([
  '.LLLLLLLLLLL.',
  'LsssssssssssL',
  'LsFsFsFsFsFsL',
  'LsFsFsFsFsFsH',
  'HsFsFsFsFsFsH',
  'HsFsFsFsFsFsH',
  'HLHLHLHLHLHLH',
  '.HHHHHHHHHHH.',
  '..HH.....HH..',
].join('\n'), { L: '#B9C9CB', s: '#6E858A', F: '#D5DBD6', H: '#6D7476' }, -6, -9);

export default {
  label: 'Warms up',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, margin = 14 * me.s;
    const nearEdge = Math.min(me.x, env.W - me.x) < margin;
    const dir = me.x < margin ? -1 : env.W - me.x < margin ? 1 : me.face || 1;
    const reach = -dir * (nearEdge ? 0.24 : 0.48);
    const shape = { ...me.shape }, { target, view, face, rot, rotAround, jump } = me;
    const { eyes, variant, blink, sit } = p;
    let shown = 0, warmth = 0;
    const radiator = { kind: 'radiator', owner: me, draw(now) {
      const px = RADIATOR.filter(([, r]) => r >= -shown).map(([c, r, color]) => [
        c, r, color === '#D5DBD6' ? blendHex(color, '#EFAD7F', warmth) : color,
      ]);
      blit(px, me.x, me.y, me.s, now, null);
    } };
    props.add(radiator);
    const lean = (angle, lift) => {
      me.rot = angle;
      me.jump = jump + (Math.max(0, Math.ceil(groundLift(me, angle))) + lift) * me.s;
    };
    try {
      wear(me, null, 'front', dir);
      p.sit = false;
      p.eyes = 'down';
      me.rotAround = 'center';
      await animate(1950, g, t => {
        const k = easeInOut(t);
        shown = Math.round(9 * k);
        lean(lerp(rot, reach, k), Math.round(4 * k));
      });
      wear(me, 'drape', 'front', dir);
      p.eyes = 'closed';
      p.blink = false;
      await animate(1250, g, t => lean(-dir * 0.18 * (1 - easeInOut(t)), Math.round(2 * (1 - t))));
      await animate(4600, g, t => {
        warmth = easeInOut(t) * 0.8;
        lean(dir * 0.045 * Math.sin(Math.PI * 2 * t), 0);
      });
      await wait(800, g);
      p.eyes = 'center';
      await animate(650, g, t => lean(-dir * 0.18 * easeInOut(t), Math.round(2 * t)));
      wear(me, null, 'front', dir);
      await animate(1950, g, t => {
        const k = easeInOut(t);
        warmth = 0.8 * (1 - k);
        shown = Math.round(9 * (1 - k));
        lean(lerp(reach, rot, k), Math.round(4 * (1 - k)));
      });
    } finally {
      props.delete(radiator);
      Object.assign(p, { eyes, variant, blink, sit });
      Object.assign(me, { target, shape, view, face, rot, rotAround, jump });
    }
  },
};
