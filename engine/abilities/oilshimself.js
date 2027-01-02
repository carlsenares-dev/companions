// The Tin Woodman oils himself. Both arms squeak. So he takes his hat off, which is a funnel, turns it over and puts it back on the way
// one uses a funnel. The oil goes in at the top in a high arc, and one can see it run down inside him, golden. Then he tries everything:
// one arm, the other, one leg, the other. And because it all goes so well, he dances a little.

import { animate, clamp, clockNow, easeInOut, isCurrent, lerp, wait } from '../core.js';
import { handPoint, setShape, standHere } from '../companion.js';
import { props } from '../stage.js';
import { inkAt } from '../ink.js';
import * as fx from '../particles.js';
import { designOf } from './weapons.js';
import { BARE, HEAD, OIL, axeProp, canProp, funnelProp, hasFunnel, picksUp, putsDown, rust, shoulder, squeaks } from './tinparts.js';

const TIN = new Set('LTtdqGBbuvn'), BAND = 'YOO';   // the letters the oil shines through, and what it makes of them from its lower edge up

// What it looks like while the oil has come down to row r of his drawing: a list of patches (pose.patch). (What somebody painted on him
// stays as it is: the oil is behind it.)
function shines(body) {
  const { art } = body.variants[BARE], first = 6;
  return Array.from({ length: art.length - first + BAND.length }, (_, k) => {
    const low = first + k, from = Math.max(first, low - BAND.length + 1), rows = [];
    for (let r = from; r <= Math.min(low, art.length - 1); r++) rows.push([...art[r]].map((ch, c) => (TIN.has(ch) && (inkAt(body, `front.${BARE}`, c, r) ?? '.') === '.' ? BAND[low - r] : ch)).join(''));
    return rows.length ? { col: 0, row: from, rows } : null;
  });
}

export default {
  label: 'Oils himself',
  size: 'medium',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    const axe = axeProp(me), wears = hasFunnel(me), funnel = funnelProp(me), can = canProp(me);
    funnel.hidden = can.hidden = true;
    // Where he holds the can, and how high the rim is when the funnel is the right way round, on his head or on another hat.
    const hand = { x: 9, y: -11 }, full = (wears ? HEAD : me.rig?.hatTop ?? HEAD) - 4;
    const moves = (ms, a, b) => animate(ms, g, t => { const k = easeInOut(t); funnel.y = lerp(a.y, b.y, k) - 3 * Math.sin(Math.PI * k); funnel.angle = lerp(a.angle, b.angle, k); });
    // An arm that sticks.
    const sticks = async (arm, way) => {
      p.eyes = way > 0 ? 'right' : 'left';
      for (const k of [0.45, 0.85]) {
        const was = typeof p[arm] === 'number' ? p[arm] : 0, h = handPoint(me, way > 0 ? 'R' : 'L');
        squeaks(me, h.x, h.y - 3 * s);
        await animate(110, g, t => { p[arm] = lerp(was, k, t); me.rot = way * 0.03 * Math.sin(Math.PI * t); });
        await wait(170, g);
      }
      await animate(200, g, t => { p[arm] = 0.85 * (1 - t); });
      p[arm] = 'side'; me.rot = 0;
    };
    try {
      rust(me, 1);
      await putsDown(g, axe);
      await sticks('armL', -1);
      await sticks('armR', 1);
      // Off with the hat, over with it, and on again. (With another hat on he has a funnel behind his back.)
      p.eyes = 'up';
      p.armL = p.armR = 'up';
      await wait(200, g);
      Object.assign(funnel, { hidden: false, behind: !wears, y: HEAD, angle: 0 });
      if (wears) p.variant = BARE;
      await moves(520, { y: HEAD, angle: 0 }, { y: full, angle: Math.PI });
      funnel.behind = true;
      p.armL = p.armR = 'side';
      await wait(240, g);
      // Oil, in a high arc.
      Object.assign(can, { hidden: false, ...hand, y: -7, way: -1, angle: 0 });
      p.armR = 'hold';
      await animate(280, g, t => { can.y = lerp(-7, hand.y, easeInOut(t)); can.angle = -0.35 * t; p.armR = lerp(Math.PI / 2, 2.1, t); });
      p.eyes = 'up';
      for (let i = 0; i < 9; i++) {
        const a = can.tip(), T = 0.42, to = { x: me.x + 0.5 * s + (i % 3 - 1) * s, y: me.y + full * s }, pull = 150 * s;
        fx.emit({ kind: 'square', x: a.x, y: a.y, vx: (to.x - a.x) / T, vy: (to.y - a.y) / T - pull * T / 2, g: pull, life: T * 1000, size: i % 3 ? 1 : 0.8, color: OIL[i % 3], fade: 1 });
        await animate(85, g, t => { can.angle = -0.35 - 0.12 * Math.sin(Math.PI * t); });
      }
      await wait(260, g);
      // Down it runs.
      rust(me, 0);
      // (Made once, and once more when somebody paints on him meanwhile.)
      let { body } = designOf(me), list = shines(body);
      const start = clockNow();
      p.patch = () => {
        const now = designOf(me).body;
        if (now !== body) { body = now; list = shines(now); }
        return list[clamp(Math.floor((clockNow() - start) / 95), 0, list.length - 1)];
      };
      p.eyes = 'down';
      await animate(list.length * 95, g, t => { can.y = lerp(hand.y, -5, clamp(t * 3, 0, 1)); can.hidden = t > 0.3; if (t > 0.3) p.armR = 'side'; });
      p.patch = null;
      for (const way of [-1, 1]) fx.star(me.x + way * 3 * s, me.y - s, 380, { color: OIL[1] });
      // Hat on, the way one uses a hat.
      await moves(460, { y: full, angle: Math.PI }, { y: HEAD, angle: 2 * Math.PI });
      funnel.hidden = true; p.variant = null;
      // Everything goes.
      p.eyes = 'center';
      for (const [limb, to] of [['armL', Math.PI], ['armR', Math.PI]]) {
        await animate(300, g, t => { p[limb] = to * Math.sin(Math.PI * t); });
        p[limb] = 'side';
      }
      for (const leg of [0, 1]) await animate(260, g, t => { p.legTurns = leg ? [0, -0.9 * Math.sin(Math.PI * t)] : [0.9 * Math.sin(Math.PI * t), 0]; });
      // So he dances.
      p.eyes = 'closed';
      for (let i = 0; i < 6; i++) {
        const way = i % 2 ? 1 : -1;
        await animate(230, g, t => {
          const k = Math.sin(Math.PI * t);
          p.legTurns = way > 0 ? [0, -0.8 * k] : [0.8 * k, 0];
          p.armL = way < 0 ? 1.7 * k : 0.4 * k; p.armR = way > 0 ? 1.7 * k : 0.4 * k;
          me.rot = way * 0.06 * k; me.bob = -Math.round(1.4 * k) * s;
        });
        fx.star(me.x + way * 5 * s, me.y - s, 260, { color: OIL[1] });
      }
      Object.assign(p, { legTurns: null, armL: 'side', armR: 'side', eyes: 'center' });
      me.rot = 0; me.bob = 0;
      await wait(200, g);
      await picksUp(g, axe);
    } finally {
      props.delete(axe); props.delete(funnel); props.delete(can);
      rust(me, 0);
      shoulder(me);
      Object.assign(p, { patch: null, legTurns: null, variant: null, armL: 'side' });
      if (isCurrent(g)) { me.rot = 0; me.bob = 0; p.eyes = 'center'; }
    }
  },
};
