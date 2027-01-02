import { animate, easeInOut, lerp, wait } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import { layOver, takeOff } from '../look-over.js';
import { bloomOf, blitRaw, flowerPx } from './blossoms.js';
import { EMPTY } from './weapons.js';

const WEAVE = sprite('..vVVVVv..\n.vV....Vv.\nvV......Vv\nVv......vV\n.vvvvvvvv.', { v: 'v', V: 'V' }, -5, -3);
const STEMS = [[-5, 'cup'], [5, 'star'], [-2, 'star'], [3, 'cup']];
const TIPS = [[-4, 0], [1, -1], [4, 0], [-1, 1]];
const STILL_BLOOMS = { make(under, design) {
  const d = under.design || design;
  return Object.assign(Object.create(under), { design: { ...d, body: { ...d.body, aura: null } } });
} };

export default {
  label: 'Weaves wreath',
  size: 'small',
  async idle(g) {
    const { me } = g, p = me.pose;
    const shape = { ...me.shape }, { target, view, face } = me;
    const { eyes, blink, armsFront, armL, armR, grip, sit, legs } = p;
    const blooms = bloomOf(me);
    let growth = 0, woven = 0, admire = 0, tuck = 0, carrying = -1, reach = 0;
    const posy = { kind: 'wreath', owner: me, drawFront(now) {
      const s = me.s, x = me.x + Math.round(admire) * s, y = me.y - 2 * s;
      const draw = (px, dx, dy) => blitRaw(px, dx, dy, s, now);
      for (const [i, [c, kind]] of STEMS.entries()) {
        const f = flowerPx(kind, blooms, growth);
        if (i >= woven && i !== carrying) draw(f, me.x + c * s, me.y);
        if (i === carrying) {
          const [a, b] = TIPS[i];
          draw(f, me.x + Math.round(lerp(c, a, reach)) * s, me.y + Math.round(Math.min(0, b) * reach) * s);
        }
      }
      if (!woven || tuck >= 1) return;
      const ring = WEAVE.filter(([c]) => c <= -6 + Math.round(woven * 2.5) && Math.abs(c) <= 5 - Math.round(tuck * 6))
        .map(([c, r, color]) => [c, r, blooms[color]]);
      draw(ring, x, y);
      for (let i = 0; i < woven; i++) {
        const [c, r] = TIPS[i];
        if (Math.abs(c) > 5 - Math.round(tuck * 6)) continue;
        const petal = flowerPx(STEMS[i][1], blooms).filter(([, row]) => row <= -3);
        draw(petal, x + c * s, y + (r + 3) * s);
      }
    } };
    props.add(posy);
    try {
      layOver(me, STILL_BLOOMS);
      setShape(me, 'normal', 'front');
      Object.assign(p, { eyes: 'down', blink: false, grip: EMPTY, armsFront: true, armL: -1, armR: -1 });
      await animate(1600, g, t => {
        const k = easeInOut(t);
        growth = k;
        me.target = { ...me.target, bh: me.shapes.normal.bh - Math.round(2 * k), leg: 1 - Math.round(k) };
      });
      p.sit = true;
      p.legs = 'none';
      for (const i of STEMS.keys()) {
        const side = i % 2 ? 'armR' : 'armL';
        carrying = i;
        await animate(1375, g, t => {
          reach = easeInOut(t);
          p[side] = -1 - 0.55 * Math.sin(Math.PI * t);
        });
        woven = i + 1;
        carrying = -1;
      }
      p.eyes = 'down';
      await animate(1400, g, t => {
        admire = Math.sin(Math.PI * t);
        p.armL = p.armR = -1 - 0.15 * admire;
      });
      p.eyes = 'closed';
      await wait(1800, g);
      await animate(1750, g, t => {
        tuck = easeInOut(t);
        me.target = { ...me.target, bh: me.shapes.normal.bh - Math.round(2 * (1 - tuck)), leg: Math.round(tuck) };
      });
    } finally {
      props.delete(posy);
      takeOff(me, STILL_BLOOMS);
      Object.assign(p, { eyes, blink, armsFront, armL, armR, grip, sit, legs });
      Object.assign(me, { target, shape, view, face });
    }
  },
};
