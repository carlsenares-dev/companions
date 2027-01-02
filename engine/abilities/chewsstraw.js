// The Scarecrow has a rest with a straw in the corner of his mouth, as people in fields do. He has pulled it out of his collar, and is a
// little shorter for it. He chews. He looks at it. He looks down at himself. It's his own. So he puts it back.

import { animate, easeInOut, lerp, wait } from '../core.js';
import { pointOf, setShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import { drawTurned } from './weapons.js';
import { inOrder } from './strawparts.js';

// It points up, an ear of grain at its tip. (0, 0): where it is held.
const EAR = [[0, 0, '@s'], [0, -1, '@s'], [0, -2, '@s'], [0, -3, '@s'], [0, -4, '@s'], [0, -5, '@S'], [1, -5, '@s'], [-1, -6, '@y'], [0, -6, '@S'], [1, -6, '@S'], [-1, -7, '@S'], [0, -7, '@y'], [1, -7, '@s'], [0, -8, '@y']];
const COLLAR = [7, 11], MOUTH = [8.4, 10];       // where it comes from and where he has it (squares of his drawing)
const REST = 1.5708, AT = { collar: -1.62, mouth: -2.05 };      // his arm: as always, his hand at his collar, at his mouth

// at: the square of his drawing it is held at, angle: from pointing up, out: how much of it is out of his collar (0 to 1).
function strawProp(me) {
  const parts = EAR.map((_, i) => EAR.filter(([, r]) => r <= -8 + Math.round(8 * i / (EAR.length - 1))));
  const o = { kind: 'straw', owner: me, at: COLLAR, angle: 0.9, out: 0, drawFront(now) {
    if (o.out <= 0) return;
    const q = pointOf(me, o.at), px = parts[Math.round(o.out * (parts.length - 1))], low = px.length ? Math.max(...px.map(([, r]) => r)) : 0, s = me.s;
    // (What isn't out yet is still in him.)
    drawTurned(px, q.x - Math.sin(o.angle) * -low * s, q.y + Math.cos(o.angle) * -low * s, s, o.angle, me.look, now);
  } };
  props.add(o);
  return o;
}

export default {
  label: 'Chews a straw',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    let straw = null;
    const arm = (ms, a, b, fn = () => {}) => animate(ms, g, t => { const k = easeInOut(t); p.armR = lerp(a, b, k); fn(k); });
    const shorter = k => { const { bw, bh, leg } = me.shapes.normal; me.target = { bw, bh: bh - k, leg, view: 'front', face: me.face }; };
    // Up and down, slowly, `n` times.
    const chews = n => animate(1300 * n, g, t => { straw.angle = 1.32 - 0.17 * Math.sin(t * n * 2 * Math.PI); });
    try {
      p.eyes = 'down';
      await wait(300, g);
      p.armsFront = true;
      await arm(420, REST, AT.collar);
      await wait(160, g);
      // There is one that sticks out.
      straw = strawProp(me);
      await arm(620, AT.collar, AT.mouth, k => { straw.out = k; straw.at = [lerp(COLLAR[0], MOUTH[0], k), lerp(COLLAR[1], MOUTH[1], k)]; straw.angle = lerp(0.9, 1.32, k); });
      shorter(1);
      await wait(120, g);
      await arm(420, AT.mouth, REST);
      p.armR = 'side'; p.armsFront = false;
      p.eyes = 'center';
      await wait(200, g);
      p.eyes = 'closed';
      await chews(3);
      // Now what is that?
      p.eyes = 'right';
      await wait(620, g);
      p.eyes = 'down';
      await wait(560, g);
      p.eyes = 'right';
      await wait(420, g);
      p.eyes = 'closed';
      await chews(1);
      // Back with it.
      p.eyes = 'down';
      p.armsFront = true;
      await arm(420, REST, AT.mouth);
      await arm(560, AT.mouth, AT.collar, k => { straw.out = 1 - k; straw.at = [lerp(MOUTH[0], COLLAR[0], k), lerp(MOUTH[1], COLLAR[1], k)]; straw.angle = lerp(1.32, 0.9, k); });
      props.delete(straw);
      shorter(0);
      await arm(420, AT.collar, REST);
      p.armR = 'side'; p.armsFront = false;
      p.eyes = 'center';
      await wait(260, g);
    } finally {
      props.delete(straw);
      inOrder(g);
    }
  },
};
