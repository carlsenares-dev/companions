import { animate, easeInOut, lerp, wait } from '../core.js';
import { setShape, snapShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import { floatIn, floatOut } from './backfloat.js';
import { screenShift } from './endsof.js';
import { footing } from './footing.js';
import { pawsOf, thing } from './pebble.js';

export default {
  label: 'Pebble roll',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const { target } = me, { eyes, legs, variant, sit } = p;
    const foot = footing(me), shift = screenShift(me, 15, 4), face = Math.sign(shift) || me.face;
    let stone;
    try {
      if (shift) await animate(650, g, t => foot.by(Math.round(shift * easeInOut(t)) * me.s));
      await floatIn(g, null, face);
      if (!me.anchor) return;
      stone = thing(me);
      stone.held = false;
      stone.alpha = 0;
      const place = across => {
        const q = pawsOf(me);
        stone.x = q.x + face * Math.round(across) * me.s;
        stone.y = q.y;
      };
      p.eyes = 'down';
      await animate(1250, g, t => {
        place(lerp(-1, 0, easeInOut(t)));
        stone.alpha = easeInOut(t);
      });
      for (let k = 0; k < 2; k++) {
        await animate(2450, g, t => {
          place(Math.sin(Math.PI * t));
          stone.spin = face * 2 * Math.PI * easeInOut(t);
        });
      }
      // A last half-turn to leave the smooth side up.
      await animate(1400, g, t => {
        place(0);
        stone.spin = face * Math.PI * easeInOut(t);
      });
      p.eyes = 'sleep';
      await wait(650, g);
      await animate(1300, g, t => {
        place(lerp(0, -1, easeInOut(t)));
        stone.alpha = 1 - easeInOut(t);
      });
      await floatOut(g, null);
      setShape(me, 'normal', 'front');
      await animate(650, g, t => { if (shift) foot.by(Math.round(shift * (1 - easeInOut(t))) * me.s); });
    } finally {
      if (stone) props.delete(stone);
      foot.restore();
      Object.assign(p, { eyes, legs, variant, sit });
      me.target = target;
      snapShape(me);
    }
  },
};
