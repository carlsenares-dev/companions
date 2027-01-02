import { animate, easeInOut, wait } from '../core.js';
import { blendHex } from '../color.js';
import { pointOf, setShape } from '../companion.js';
import { shift, sprite } from '../pixels.js';
import { props } from '../stage.js';
import { glowProp } from './headglow.js';
import { moonOf } from './moonlight.js';
import { screenShift } from './endsof.js';
import { EMPTY, itemPx } from './weapons.js';

const POINT = sprite(`
n....
nNN..
nnnnn
nnn..
n....
`, { n: '@N', N: '@v' }, 6, -2);

export default {
  label: 'New feathers',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose, before = { ...p }, { veil, target, view } = me;
    const quill = itemPx(me, 'arrow');
    const shaft = Array.from({ length: 16 }, (_, i) => [i - 9, 0, i < 2 ? quill[2]?.[2] ?? '@v' : '@D']);
    let show = 0, first = 0, second = 0;
    const arrow = (rig, now) => {
      const metal = blendHex(me.look.color('@N', 0, 0, now), me.look.color('@x', 0, 0, now), 0.6);
      const px = [...shaft, ...POINT.map(([c, r, tag]) => [c, r, tag === '@N' ? metal : tag])];
      const vane = (side, amount, color) => {
        for (let i = 0; i < Math.round(4 * amount); i++) {
          const x = -6 - i;
          const loose = amount < 0.8 && i > 0 ? 1 : 0;
          if (loose) px.push([x, 2 * side, color]);
          px.push([x + 1, side, color], [x, (2 + loose) * side, color]);
        }
      };
      vane(-1, first, quill[5]?.[2] ?? '@f');
      vane(1, second, '@G');
      const width = Math.round(11 * show);
      const held = shift(px.filter(([c]) => c >= -width && c < width), screenShift(me, 11, 4), rig.hand.R[1]);
      const layers = [...rig.layers];
      const front = layers.findIndex(l => (l.limb || l.of)?.kind === 'arm');
      layers.splice(front < 0 ? layers.length : front, 0, { px: held });
      return layers;
    };
    const moon = moonOf(me);
    const glow = glowProp(me, {
      at: () => pointOf(me, [5, 3]),
      colors: [moon[1], moon[3]], power: 0, pulse: 0, r: 5,
    });

    try {
      setShape(me, 'normal', 'front');
      await wait(450, g);
      Object.assign(p, { armsFront: true, holdArm: 'L', grip: EMPTY, eyes: 'down' });
      me.veil = arrow;
      await animate(1400, g, t => {
        show = easeInOut(t);
        p.armL = p.armR = 1.15 * show;
      });
      p.eyes = 'left';
      await animate(4700, g, t => {
        first = easeInOut(Math.min(1, t * 3));
        second = easeInOut(Math.max(0, Math.min(1, t * 3 - 1)));
        glow.power = 1.15 * Math.sin(Math.PI * t / 2);
        // Two passes along the feathers, then sight down the shaft.
        const lift = easeInOut(Math.max(0, t * 3 - 2));
        p.armR = 1.15 + 1.55 * lift;
        p.armL = p.armR + (t < 2 / 3 ? 0.9 * Math.sin(3 * Math.PI * t) ** 2 : 0);
        if (lift > 0.4) p.eyes = 'right';
      });
      await wait(1000, g);
      await animate(1750, g, t => {
        glow.power = 1.15 * (1 - t);
        show = 1 - easeInOut(t);
        p.armL = p.armR = 2.7 * show;
      });
    } finally {
      me.veil = veil;
      props.delete(glow);
      Object.assign(p, before);
      Object.assign(me, { target, view });
    }
  },
};
