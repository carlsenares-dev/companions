import { env, animate, easeInOut, wait } from '../core.js';
import { setShape, snapShape, standHere } from '../companion.js';
import { inkAt } from '../ink.js';
import { props } from '../stage.js';
import { onFeet, strike } from './catposes.js';
import { screenShift } from './endsof.js';
import { footing } from './footing.js';
import { sunbeam } from './sunlight.js';

export default {
  label: 'Warm patch',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const { target } = me, { eyes, legs, variant, patch } = p;
    const foot = footing(me), shift = screenShift(me, 12, 3), face = Math.sign(shift) || me.face;
    const beam = sunbeam(me, () => ({ x: me.x, y: me.y }), { w: 24, patch: 15 });
    const light = k => {
      beam.alpha = k;
      if (shift) foot.by(Math.round(shift * k) * me.s);
      beam.w = Math.max(0, Math.min(24, 2 * Math.floor(Math.min(me.x - 1, env.W - me.x - 1) / me.s)));
    };
    try {
      setShape(me, 'side', 'side', face);
      p.eyes = 'up';
      await animate(1650, g, t => light(easeInOut(t)));
      if (!me.anchor) return;
      strike(me, 'curl', face);
      const curl = me.target;
      const body = (me.look.design || me.design).body;
      const art = body.side.variants.curl.art, row = art.length - 1;
      const throat = inkAt(body, 'side.curl', 16, row);
      const swell = { col: 14, row, rows: [art[row][16] + art[row][16]], inks: [[throat, throat]] };
      p.eyes = 'sleep';
      await animate(6100, g, t => {
        const breath = Math.sin(2 * Math.PI * t) ** 2;
        me.target = { ...curl, bh: curl.bh + Math.round(breath) };
        p.patch = breath > 0.5 ? swell : patch;
      });
      // One last blink into the heat before getting up.
      p.eyes = 'center';
      await wait(550, g);
      onFeet(me, face);
      setShape(me, 'normal', 'front');
      await animate(1500, g, t => light(1 - easeInOut(t)));
    } finally {
      props.delete(beam);
      foot.restore();
      Object.assign(p, { eyes, legs, variant, patch });
      me.target = target;
      snapShape(me);
    }
  },
};
