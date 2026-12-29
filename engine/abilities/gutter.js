// Its candle gutters (the Jack-o'-lantern): the light in its face starts to flicker hard, burns low
// and sputters, and it looks worried; smoke curls out of its top, the flame shrinks to a red ember,
// it trembles... and goes out. A breathless moment in the dark. Then the ember glows again, the
// flame catches with a whoosh and flares up bright, sparks flying, and it's burning as before:
// relieved, a happy hop.

import { may, wait, animate, easeInOut } from '../core.js';
import { blendHex } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import { setShape } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { light, sputter, smoke, flare } from './candlelight.js';
import { shiver } from './scared.js';

// The light drains from its face, it tips up toward its stem, and the candle warms again.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes, swap, variant } = p, { target, rot } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  let dim = 0;
  const glow = { make(under) {
    return Object.assign(Object.create(under), { moves: true, color(tag, c, r, now, ink) {
      const color = under.color(tag, c, r, now, ink);
      return tag === '@Y' ? blendHex(color, under.color('@k', c, r, now), dim) + color.slice(7) : color;
    } });
  } };
  const candle = light(me, 'steady');
  try {
    layOver(me, glow);
    await animate(2900, g, t => { dim = 0.9 * easeInOut(t); });
    p.eyes = 'up';
    p.variant = 'oh';
    await animate(900, g, t => { me.rot = rot - me.face * 0.08 * easeInOut(t); });
    await wait(1150, g);
    await animate(2900, g, t => {
      dim = 0.9 * (1 - easeInOut(t));
      me.rot = rot - me.face * 0.08 * (1 - easeInOut(t));
    });
  } finally {
    candle.done();
    takeOff(me, glow);
    Object.assign(p, { eyes, swap, variant });
    Object.assign(me, { target, rot });
  }
}

export default {
  label: 'Weak candle',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    const candle = light(me);
    try {
      // Flickering hard, then low.
      candle.level = sputter(null, 'low', 0.55, 90);
      await wait(1000, g);
      p.variant = 'oh';
      candle.level = sputter('low', 'ember', 0.5, 80);
      smoke(me, 0.7);
      await wait(900, g);
      // Down to an ember, trembling... and out.
      candle.level = sputter('ember', 'out', 0.4, 100);
      await shiver(g, 800);
      candle.level = 'out';
      for (let k = 0; k < 3; k++) { smoke(me); await wait(120, g); }
      await wait(700, g);
      // The ember glows again, and whoosh: it flares up.
      candle.level = 'ember';
      await wait(280, g);
      candle.level = 'bright';
      p.variant = null;
      await flare(g, 950, 1);
      // Phew.
      candle.level = 'full';
      p.variant = 'happy';
      await happyHop(g, 1);
      await wait(500, g);
    } finally {
      candle.done();
      p.variant = null;
    }
  },
};
