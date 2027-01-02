import { animate, easeInOut, env, wait } from '../core.js';
import { groundLift, setShape, standingReach } from '../companion.js';
import { footing } from './footing.js';

export default {
  label: 'Belly wiggle',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, { eyes, sit, legTurns } = p;
    const { rot, rotAround, jump, shape, target, view, face } = me, before = { ...shape };
    if (!me.anchor) return;
    const foot = footing(me), dir = face || 1;
    const room = Math.min(me.x, env.W - me.x) / me.s;
    const shift = Math.max(0, Math.ceil(Math.max(15, standingReach(me) + 3) - room));
    const inward = me.x < env.W / 2 ? 1 : -1;
    const step = k => { if (shift && me.anchor) foot.by(inward * Math.round(shift * k) * me.s); };
    const roll = angle => {
      me.rot = -dir * angle;
      me.jump = Math.ceil(groundLift(me, me.rot, { dressed: true }) * me.s);
    };
    try {
      p.sit = false;
      setShape(me, 'side', 'side', dir);
      await animate(950, g, t => step(easeInOut(t)));
      me.rotAround = 'center';
      await animate(1950, g, t => roll(Math.PI * easeInOut(t)));
      p.eyes = 'closed';
      await animate(4750, g, t => {
        const stretch = Math.sin(Math.PI * t);
        const wiggle = Math.sin(Math.PI * 4 * t);
        roll(Math.PI + 0.12 * wiggle * stretch);
        p.legTurns = [0.85 * wiggle * stretch, -0.85 * wiggle * stretch];
      });
      await wait(850, g);
      p.eyes = eyes;
      await animate(1950, g, t => roll(Math.PI * (1 - easeInOut(t))));
      me.rotAround = rotAround;
      me.jump = jump;
      setShape(me, 'normal', view, face);
      await animate(650, g, t => step(1 - easeInOut(t)));
    } finally {
      foot.restore();
      Object.assign(p, { eyes, sit, legTurns });
      Object.assign(me, { rot, rotAround, jump, shape: before, target, view, face });
    }
  },
};
