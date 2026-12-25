// A dash in a streak of fire, Cerberus's quickest way about: it paws the ground, bursts into flame
// and is gone, a blazing streak racing off along the ground and through the air to where it's
// going, and it comes skidding out of the fire at the other end in a spray of sparks.
//
// The fire is its own (fire.js).

import { wait, animate, clamp, lerp, rand, pick, easeOut, easeInOut } from '../core.js';
import { setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { fireOf, ballPx } from './fire.js';

const SPEED = 140;               // how fast the streak races, its pixels per second
const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];

export default {
  label: 'Dashes in a streak of fire',
  async travel(spot, g) {
    const me = g.me, p = me.pose, fire = fireOf(me);
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(200, g);
    // It paws the ground, twice.
    for (let k = 0; k < 2; k++) {
      await animate(160, g, t => { me.rot = -dir * 0.06 * Math.sin(Math.PI * t); });
      fx.burst(me.x - dir * 6 * s0, me.y, s0, DUST, 5, 6, 20, 300);
    }
    me.rot = 0;
    // It bursts into flame and is gone: a blazing streak.
    fx.burst(me.x, me.y - 4 * s0, s0, fire.slice(0, 4), 20, 15, -6, 460);
    await animate(140, g, t => { me.alpha = 1 - t; });
    me.alpha = 0;
    const x0 = me.x, y0 = me.y - 4 * s0, streak = { kind: 'streak', owner: me, alpha: 1, x: x0, y: y0, drawFront(now) {
      blit(ballPx(3.4, fire, now), streak.x - me.s / 2, streak.y - me.s / 2, me.s, now, null);
    } };
    props.add(streak);
    try {
      const dist = Math.hypot(end.x - x0, end.y - me.y), lift = clamp(dist * 0.18, 4 * s0, 22 * s0) + Math.max(0, me.y - end.y) * 0.3;
      await animate(clamp(dist / (SPEED * s0), 0.35, 1.1) * 1000, g, t => {
        end = spotPoint(me, spot) || end;
        const k = easeInOut(t), x = lerp(x0, end.x, k), y = lerp(y0, end.y - 4 * s1, k) - 4 * lift * k * (1 - k);
        for (let i = 0; i < 6; i++) fx.emit({ kind: 'square', x: lerp(streak.x, x, i / 6) + rand(-2, 2) * s0, y: lerp(streak.y, y, i / 6) + rand(-2, 2) * s0,
          vx: rand(-2, 2) * s0, vy: -rand(1, 5) * s0, life: rand(250, 450), size: rand(0.5, 1), color: pick(fire), shrink: true, fade: 1 });
        Object.assign(streak, { x, y });
      });
    } finally { props.delete(streak); }
    // Out of the fire at the other end, skidding to a stop in a spray of sparks.
    end = spotPoint(me, spot) || end;
    Object.assign(me, { x: end.x - dir * 4 * s1, y: end.y, s: s1 });
    const s = me.s;
    fx.burst(me.x, me.y - 4 * s, s, fire.slice(0, 4), 18, 14, -6, 460);
    me.alpha = 1;
    me.moving = true;
    const xs = me.x;
    await animate(300, g, t => {
      me.x = lerp(xs, end.x, easeOut(t)); me.rot = -dir * 0.08 * (1 - t);
      if (Math.random() < 0.7) fx.emit({ kind: 'square', x: me.x + dir * 8 * s, y: me.y - rand(0, 1) * s, vx: dir * rand(6, 14) * s, vy: -rand(3, 8) * s, g: 40 * s,
        life: rand(250, 400), size: rand(0.35, 0.6), color: pick([fire[0], fire[1], '#FFFFFF']), fade: 1 });
    });
    me.rot = 0;
    pulse(me, 'sideSquash');
    await wait(260, g);
    setShape(me, 'normal', 'front');
    await wait(150, g);
  },
};
