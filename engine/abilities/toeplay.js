import { animate, easeInOut, wait } from '../core.js';
import { groundLift, setShape, snapShape, standHere } from '../companion.js';
import { screenShift } from './endsof.js';
import { footing } from './footing.js';

export default {
  label: 'Toe play',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const { target, rot, rotAround, jump } = me;
    const { eyes, armR, legTurns, tail } = p;
    const foot = footing(me), shift = screenShift(me, 15, 4);
    const roll = angle => {
      me.rot = angle;
      me.jump = Math.ceil(groundLift(me, angle) * me.s - 0.0001);
    };
    try {
      if (shift) await animate(650, g, t => foot.by(Math.round(shift * easeInOut(t)) * me.s));
      setShape(me, 'side', 'side', Math.sign(shift) || me.face);
      await wait(550, g);
      me.rotAround = 'center';
      await animate(1650, g, t => roll(-me.face * Math.PI * easeInOut(t)));
      p.eyes = 'down';
      await animate(5200, g, t => {
        const reach = 0.5 - 0.5 * Math.cos(4 * Math.PI * t);
        p.legTurns = [0.2 * reach, -0.75 * reach];
        p.armR = 0.25 + 0.65 * reach;
        p.tail = 0.12 * reach;
        roll(-me.face * (Math.PI - 0.09 * reach));
      });
      p.eyes = 'sleep';
      await wait(650, g);
      await animate(1600, g, t => roll(-me.face * Math.PI * (1 - easeInOut(t))));
      if (shift) {
        setShape(me, 'normal', 'front');
        await animate(650, g, t => foot.by(Math.round(shift * (1 - easeInOut(t))) * me.s));
      }
    } finally {
      foot.restore();
      Object.assign(p, { eyes, armR, legTurns, tail });
      Object.assign(me, { target, rot, rotAround, jump });
      snapShape(me);
    }
  },
};
