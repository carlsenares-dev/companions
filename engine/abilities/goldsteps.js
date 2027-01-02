// Golden steps (King Midas): his touch turns even thin air to gold. Side-on to where he's going he
// steps out onto nothing, and a step of gold appears under his foot with a clink and a glint; then
// another, and another, and he climbs up, along and down a stair of gold that builds itself under
// him in an arc, while behind him each step crumbles away into gold dust. Any way: up, down or
// across.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, pick } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { glints, SPARKS, GOLD } from './gilded.js';

const STEP = 6;                  // his pixels from one step to the next, along the way
const PER = 150;                 // ms a step
const HALF = 3;                  // half a step's width (his pixels)
const LINGER = 700;              // ms a step stays after he has gone on, before it crumbles

// The stair: steps of gold (each { x, y, s, at: when it appeared, left: when he stepped off it })
// drawn behind him, each popping out from its middle and crumbling to dust a while after he's left.
// Once he's `done` with it and every step has crumbled, it's gone.
function stairProp(me) {
  const stair = { kind: 'goldSteps', owner: me, steps: [], done: false, alpha: 1 };
  stair.draw = now => {
    const ctx = env.ctx;
    if (stair.done && stair.steps.every(st => st.gone)) { props.delete(stair); return; }
    for (const st of stair.steps) {
      if (st.gone) continue;
      if (st.left && now - st.left > LINGER) {           // crumbles away into gold dust
        st.gone = true;
        for (let k = 0; k < 6; k++) fx.emit({ kind: 'square', x: st.x + rand(-HALF, HALF) * st.s, y: st.y + rand(0, 1) * st.s, vx: rand(-2, 2) * st.s, vy: rand(0, 3) * st.s, g: 50 * st.s,
          life: rand(400, 700), size: rand(0.4, 0.7), color: pick([GOLD[2], GOLD[3], GOLD[1]]), shrink: true, fade: 0.9 });
        continue;
      }
      const s = st.s, w = Math.round(HALF * Math.min(1, (now - st.at) / 90)), X = Math.round(st.x - s / 2), Y = Math.round(st.y);
      for (let c = -w; c <= w; c++) {
        ctx.fillStyle = c === -w + 1 ? '#FFFFFF' : '#FFF1A0'; ctx.fillRect(X + c * s, Y, s, s);                       // its lit top
        ctx.fillStyle = Math.abs(c) === w ? GOLD[1] : GOLD[2]; ctx.fillRect(X + c * s, Y + s, s, s);                // its front
        ctx.fillStyle = GOLD[1]; ctx.fillRect(X + c * s, Y + 2 * s, s, s);                                          // and its shadowed edge
      }
    }
  };
  props.add(stair);
  return stair;
}

export default {
  label: 'Golden steps',
  size: 'big',
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), x0 = me.x, y0 = me.y;
    const dir = Math.sign(end.x - x0) || me.face || 1;
    // Side-on, a tap of his foot on the air.
    setShape(me, 'side', 'side', dir);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(200, g);
    const lift = Math.max(8, Math.abs(end.x - x0) / s0 * 0.14);
    const at = t => ({ x: lerp(x0, end.x, t), y: lerp(y0, end.y, t) - Math.sin(Math.PI * t) * lift * s0 });
    // How many steps: one every STEP of his pixels along the arc (measured roughly).
    let length = 0;
    for (let k = 1; k <= 12; k++) { const a = at((k - 1) / 12), b = at(k / 12); length += Math.hypot(b.x - a.x, b.y - a.y); }
    const n = clamp(Math.round(length / (STEP * s0)), 2, 90);
    const stair = stairProp(me);
    Object.assign(p, { legs: 'walk', stride: 0 });
    try {
      let from = { x: x0, y: y0 }, last = null;
      for (let i = 1; i <= n; i++) {
        end = spotPoint(me, spot) || end;
        const to = at(i / n), onGold = i < n;              // (the last step is onto where he's going)
        let placed = false;
        await animate(PER, g, u => {
          me.x = lerp(from.x, to.x, u);
          me.y = lerp(from.y, to.y, u) - 4 * 1.5 * s0 * u * (1 - u);
          p.stride = (i - 1 + u) * Math.PI;
          if (i / n > 0.7) me.s = Math.round(lerp(s0, s1, clamp((i / n - 0.7) / 0.25, 0, 1)));
          if (onGold && !placed && u > 0.45) {              // a step of gold where his foot comes down
            placed = true;
            stair.steps.push({ x: to.x, y: to.y, s: me.s, at: clockNow(), left: 0 });
            fx.burst(to.x, to.y, me.s, SPARKS, 3, 5, 0, 220);
          }
        });
        if (last) last.left = clockNow();
        last = onGold ? stair.steps[stair.steps.length - 1] : null;
        from = to;
        if (onGold && i % 4 === 1) fx.star(to.x + dir * 2 * me.s, to.y - me.s, 300);
      }
      me.x = end.x; me.y = end.y; me.s = s1;
      if (last) last.left = clockNow();
      // Down, with a glint; the last steps crumble behind him.
      Object.assign(p, { legs: 'stand', stride: 0 });
      pulse(me, 'sideSquash');
      glints(me.x, me.y - me.s, me.s, 3, 2);
      await wait(200, g);
    } finally {
      Object.assign(p, { legs: 'stand', stride: 0, eyes: 'center' });
      for (const st of stair.steps) if (!st.left) st.left = clockNow();
      stair.done = true;
    }
    setShape(me, 'normal', 'front');
  },
};
