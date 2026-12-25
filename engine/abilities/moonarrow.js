// An arrow of moonlight: she raises her bow to the sky and the moon answers. A pale moon shows high
// above, a shaft of its light falls on her, and specks of moonlight drift in from all around and
// gather on her bow into an arrow of pure light. She draws it, holds, and looses: it streaks to
// the pest leaving a glowing wake, and bursts there in a crescent of light, a ring of sparks and a
// shaft of moonlight.
//
// It needs her bow (archery.js); the light is her outfit's (moonlight.js).

import { env, wait, animate, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { fist, drawTurned } from './weapons.js';
import { takeBow, putAway, swing, aimAt, UP, arrowAngle, arrowTip, nockOf, markOf, arcAt, streak, lower } from './archery.js';
import { moonOf, moonProp, shaftProp, flare, glint, motes, swell } from './moonlight.js';

// An arrow of light pointing up from its tip at (0, 0): its core, and the glow around it.
const CORE = [[0, 0, 0], [-1, 1, 1], [0, 1, 0], [1, 1, 1], [-1, 2, 2], [0, 2, 0], [1, 2, 2], [0, 3, 0], [0, 4, 1], [0, 5, 1], [0, 6, 1], [0, 7, 2], [0, 8, 2], [-1, 9, 2], [1, 9, 2], [-1, 10, 3], [1, 10, 3]];
const GLOW = [];
for (let r = -1; r <= 11; r++) for (let c = -2; c <= 2; c++) if (Math.abs(c) <= (r < 4 ? 2 : 1) && !CORE.some(([x, y]) => x === c && y === r)) GLOW.push([c, r]);
const LEN = 10;

// The arrow of light as a prop: its tip at (x, y), pointing at `angle`; `grow` 0..1 as it forms.
function lightArrow(me, light) {
  const prop = { kind: 'moonarrow', owner: me, x: 0, y: 0, angle: 0, grow: 0, alpha: 1, len: LEN, drawFront(now) {
    const s = me.s, ctx = env.ctx, a = ctx.globalAlpha, k = prop.grow, flick = 0.85 + 0.15 * Math.sin(now / 40);
    if (k <= 0) return;
    const shown = ([, r]) => r <= LEN * k + 1;
    ctx.globalAlpha = a * 0.35 * k * flick;
    drawTurned(GLOW.filter(shown).map(([c, r]) => [c, r, light[3]]), prop.x, prop.y, s, prop.angle, null, now);
    ctx.globalAlpha = a * Math.min(1, k * 1.5);
    drawTurned(CORE.filter(shown).map(([c, r, i]) => [c, r, light[i]]), prop.x, prop.y, s, prop.angle, null, now);
    ctx.globalAlpha = a;
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Moon arrow',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, p = me.pose, dir = Math.sign(mite.x - me.x) || 1, light = moonOf(me), duel = !!mite.foe;
    let moon = null, shaft = null, arrow = null;
    try {
      await takeBow(g, dir);
      // Up to the sky, and the moon answers.
      p.eyes = 'up';
      const up = swing(g, 2.45, duel ? 240 : 340);
      up.catch(() => {});
      if (!duel) await up;
      moon = moonProp(me, { x: me.x - dir * 6 * s, y: Math.max(8 * s, me.y - 62 * s), r: 5, alpha: 0 });
      shaft = shaftProp(me, { x: me.x, bottom: me.y, w: 9, alpha: 0 });
      await animate(duel ? 440 : 900, g, t => {
        moon.alpha = easeOut(Math.min(1, t * 1.6)); shaft.alpha = easeOut(Math.min(1, t * 1.4)); shaft.x = me.x;
        // Specks of moonlight drift in from all around to the bow.
        const h = fist(me);
        if (Math.random() < 0.8) {
          const a = rand(0, Math.PI * 2), d = rand(12, 20) * s, life = rand(380, 560);
          fx.emit({ kind: 'square', x: h.x + Math.cos(a) * d, y: h.y + Math.sin(a) * d, vx: -Math.cos(a) * d / (life / 1000), vy: -Math.sin(a) * d / (life / 1000),
            life, size: rand(0.4, 0.7), color: pick(light.slice(0, 3)), fade: 0.9 });
        }
      });
      // The arrow of light forms on her bow as she draws it at the pest.
      p.eyes = dir > 0 ? 'right' : 'left';
      await swing(g, aimAt(me, markOf(mite)), duel ? 160 : 300);
      arrow = lightArrow(me, light);
      const onBow = () => Object.assign(arrow, arrowTip(me), { angle: arrowAngle(me) });
      p.grip = 'bowDrawn';
      await animate(duel ? 300 : 520, g, t => { onBow(); arrow.grow = easeOut(t); p.armR = aimAt(me, markOf(mite)); });
      const tip = arrowTip(me);
      glint(me, tip.x, tip.y, { color: light[0], arm: 3, life: 480 });
      await animate(duel ? 100 : 420, g, () => onBow());
      // Loose: it streaks to the pest, leaving a glowing wake.
      const nock = nockOf(me), from = arrowTip(me);
      p.grip = UP;
      pulse(me, 'sideSquash');
      fx.burst(nock.x, nock.y, s, light.slice(0, 3), 8, 9, 0, 260);
      streak(me, from, arrow, light[3], { linger: 700, width: 2.2 });
      streak(me, from, arrow, light[0], { linger: 600, width: 0.8 });
      const a = { ...from };
      await animate(Math.max(120, Math.hypot(markOf(mite).x - a.x, markOf(mite).y - a.y) / (480 * s) * 1000), g, t => {
        Object.assign(arrow, arcAt(a, markOf(mite), 0, t));
        if (Math.random() < 0.9) motes(me, arrow.x, arrow.y, light, { n: 1, spread: 1, rise: 2, life: 500 });
      });
      // It bursts in a crescent of light, a ring of sparks and a shaft of moonlight.
      const hit = markOf(mite);
      props.delete(arrow); arrow = null;
      mite.hit = 1;
      flare(me, hit.x, hit.y, light, { n: 18, speed: 18, arm: 4 });
      const flash = moonProp(me, { x: hit.x, y: hit.y - 2 * s, r: 6, phase: 0.45, tilt: dir > 0 ? 0 : Math.PI, front: true, alpha: 1 });
      const beam = shaftProp(me, { x: hit.x, bottom: mite.foe ? mite.y + 4 * s : mite.y, w: 6, alpha: 1 });
      await wait(duel ? 60 : 140, g);
      killMite(mite);
      await animate(duel ? 480 : 700, g, t => { flash.alpha = 1 - easeInOut(t); flash.r = lerp(6, 8, t); beam.alpha = swell(1 - t, 0.5); if (duel) moon.alpha = shaft.alpha = 1 - t; });
      props.delete(flash); props.delete(beam);
      // The moon and its light fade.
      if (!duel) await animate(420, g, t => { moon.alpha = 1 - t; shaft.alpha = 1 - t; });
      await lower(g);
    } finally {
      for (const q of [moon, shaft, arrow]) if (q) props.delete(q);
      putAway(me);
      p.eyes = 'center';
    }
    setShape(me, 'normal', 'front');
    await wait(120, g);
  },
};
