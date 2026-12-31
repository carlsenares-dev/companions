import { wait } from '../core.js';
import { setShape, spotPoint } from '../companion.js';
import { layOver, liesOn, takeOff } from '../look-over.js';
import { bounding, landing } from './flitahead.js';
import { letDown } from './letdown.js';

export default {
  label: 'Flits down',
  size: 'medium',
  down: true,
  travel(spot, g, from) {
    const me = g.me, p = me.pose, dir = Math.sign(spotPoint(me, spot)?.x - me.x) || me.face;
    // Catch the light on the flight feathers.
    const feathers = { make: under => Object.assign(Object.create(under), {
      color: (tag, ...at) => under.color(tag === '@k' ? '@l' : tag, ...at),
    }) };
    return letDown(spot, g, from, {
      sink: 18, opens: 240,
      async leave(g) {
        setShape(me, 'side', 'side', dir);
        p.variant = 'call';
        await wait(210, g);
        p.variant = null;
      },
      frame({ t, left, fell, open }) {
        setShape(me, 'side', 'side', dir);
        const phase = Math.max(0, t - (fell ? 150 : 0)) / 540;
        p.legs = left < 4 ? 'stand' : 'none';
        p.armL = 'side';
        if (!open) { p.armR = 'side'; return; }
        if (!liesOn(me, feathers)) layOver(me, feathers);
        me.jump = bounding(me, phase, 1) * Math.min(1, left / 6);
        me.rot = -dir * 0.19 * Math.sin(2 * Math.PI * phase) * Math.min(1, left / 4);
      },
      lands: landing,
      clean: () => takeOff(me, feathers),
    });
  },
};
