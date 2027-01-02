// A mighty leap, a war god's way across: it turns side-on and sinks into a deep crouch while the
// dust stirs around its feet, then springs off in a high, slow arc, its cape streaming. At the
// top it hangs in the air a moment, spear raised; then it comes down hard: it lands in a crouch,
// a ring of dust bursts out along the ground both ways, the surface cracks, rubble flies and
// anyone standing near jumps. It stays down a breath, then rises and looks around, as if nothing
// happened.
//
// slam() is the landing on its own, for other heavy blows (Ares's axe, his fall out of the sky).

import { clockNow } from '../clock.js';
import { env, clamp, lerp, rand, pick, wait, animate, easeOut } from '../core.js';
import { baseOf, setShape, pulse, spotPoint, spotScale } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { startle } from './warcry.js';
import { fireOf, burning } from './fire.js';
import { highJump } from './highjump.js';

const DUST = ['#EDE7DF', '#D8CFC2', '#C4B9AA'];
const RUBBLE = ['#8C7B6B', '#6E5F51', '#A89584'];
const CRACK = '#3E3229';

// Whether what `me` stood on when it struck is gone (a window that closes): what the blow did to that ground goes with it.
const groundGone = me => { const ledge = me.anchor && baseOf(me.anchor); return () => !!ledge && !ledge.geom(); };

// Cracks in the surface at (x, y): jagged lines out both ways, `power` times as long, each with a
// branch down into it, fading after a while.
function cracks(me, x, y, power, aboveFloor) {
  const s = me.s, t0 = clockNow(), cells = [], gone = groundGone(me);
  for (const side of [-1, 1]) {
    let r = 0;
    const n = Math.round(rand(6, 8) * power);
    for (let c = 1; c <= n; c++) {
      if (Math.random() < 0.35 && r < 2 + power) r++;
      cells.push([side * c, r]);
      if (c === Math.round(n * 0.55)) for (let k = 1; k <= Math.round(2 * power); k++) cells.push([side * (c + Math.ceil(k / 2)), r + k]);
    }
  }
  const life = 1800 * Math.sqrt(power), thick = Math.max(1, Math.round(s * (power > 1.5 ? 0.8 : 0.5)));
  const prop = { kind: 'cracks', owner: me, aboveFloor, alpha: 1, draw(now) {
    if (gone()) { props.delete(prop); return; }
    const k = clamp((now - t0) / life, 0, 1), ctx = env.ctx;
    ctx.globalAlpha = (1 - k * k) * 0.8;
    ctx.fillStyle = CRACK;
    for (const [c, r] of cells) ctx.fillRect(Math.round(x + c * s - s / 2), Math.round(y + r * s - s), s, thick);
    ctx.globalAlpha = 1;
    if (k >= 1) props.delete(prop);
  } };
  props.add(prop);
}

// A flat ring of dust spreading out from (x, y), `reach` of its pixels wide, after `delay` ms: a
// white edge with dust inside it, so it shows on light and dark alike.
function shockwave(me, x, y, reach, delay, aboveFloor) {
  const s = me.s, t0 = clockNow() + delay, gone = groundGone(me);
  const prop = { kind: 'shockwave', owner: me, aboveFloor, alpha: 1, draw(now) {
    const t = (now - t0) / (420 + reach * 5), ctx = env.ctx;
    if (t >= 1 || gone()) { props.delete(prop); return; }
    if (t < 0) return;
    const n = Math.round(reach * 1.3);
    ctx.globalAlpha = 0.85 * (1 - t);
    [['#FFFFFF', 0], [DUST[2], 1.5]].forEach(([color, inset]) => {
      const rx = Math.max(1, lerp(3, reach, easeOut(t)) - inset) * s, ry = rx * 0.22;
      ctx.fillStyle = color;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        ctx.fillRect(Math.round(x + Math.cos(a) * rx - s / 2), Math.round(y - s / 2 + Math.sin(a) * ry), s, Math.max(1, Math.round(s * 0.6)));
      }
    });
    ctx.globalAlpha = 1;
  } };
  props.add(prop);
}

// A heavy blow on the ground at (x, y), `power` times as hard as its landing: a ring of dust,
// cracks, dust and rubble flying both ways (and sparks of its fire with `sparks`), and everyone
// near jumps.
export function slam(me, x, y, power = 1, sparks = false, aboveFloor = false) {
  const s = me.s, effect = aboveFloor ? { aboveFloor, owner: me } : {};
  shockwave(me, x, y, 22 * power, 0, aboveFloor);
  if (power > 1.2) shockwave(me, x, y, 30 * power, 140, aboveFloor);
  cracks(me, x, y, power, aboveFloor);
  for (const side of [-1, 1]) for (let k = 0; k < Math.round(8 * power); k++) {
    fx.emit({ kind: 'square', x: x + side * rand(2, 6) * s, y: y - rand(0, 1) * s, vx: side * rand(12, 30) * power * s, vy: -rand(4, 14) * s, g: 50 * s,
      life: rand(380, 620), size: rand(0.6, 1.2), color: pick(DUST), shrink: true, fade: 0.85, ...effect });
  }
  for (let k = 0; k < Math.round(6 * power); k++) fx.emit({ kind: 'square', x: x + rand(-4, 4) * s, y: y - s, vx: rand(-8, 8) * power * s, vy: -rand(12, 22) * s, g: 70 * s,
    life: rand(450, 650), size: rand(0.5, 0.8), color: pick(RUBBLE), fade: 1, ...effect });
  if (sparks) {
    const fire = fireOf(me);
    for (let k = 0; k < Math.round(14 * power); k++) fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: y - s, vx: rand(-26, 26) * s, vy: -rand(10, 30) * s, g: 60 * s,
      life: rand(300, 560), size: rand(0.35, 0.7), color: pick(fire.slice(0, 3)), shrink: true, fade: 1, ...effect });
    // A hard one sends a wave of fire racing along the ground both ways.
    if (power >= 1.5) for (let k = 1; k <= 4; k++) for (const side of [-1, 1]) {
      burning(me, x + side * k * 4 * s, y, fire, { wide: 1, tall: 4.5 - k * 0.6, life: 700 + k * 90, delay: k * 55 });
    }
  }
  startle(me, 60 * power);
}

// Time through a leap, slowed at the top so it hangs there a moment.
export const hang = t => { const v = 2 * t - 1; return 0.5 + 0.5 * Math.sign(v) * Math.abs(v) ** 1.8; };

// His quiet way up: the same crouch and jump without the blow. The spear goes back, then up as he takes off in a puff of
// sparks, the cape streams, and he lands like anybody else.
function springUp(spot, g) {
  const me = g.me, p = me.pose;
  return highJump(g, spot, {
    crouching(t) { p.armR = lerp(0, -0.35, easeOut(t)); },
    off() { fx.burst(me.x, me.y - me.s, me.s, fireOf(me).slice(0, 3), 9, 9, 18, 380); },
    flying(t, rise) {
      p.legs = 'walk'; p.stride = 1.2;
      p.tail = 0.5 + 0.9 * Math.abs(rise);
      p.armR = lerp(0.4, 2.5, clamp(t * 3, 0, 1)) - 1.9 * clamp(t * 2.5 - 1.5, 0, 1);
    },
  }).finally(() => Object.assign(p, { armR: 'side', tail: 0, stride: 0 }));
}

export default {
  label: 'Mighty jump',
  size: 'big',
  calm: springUp,
  // (It leaps out of the way of a big attack, or comes down: getaway.js.)
  leaves(me, x, y, lands) { shockwave(me, x, y, lands ? 9 : 13, 0); fx.burst(x, y - me.s, me.s, fireOf(me).slice(0, 3), lands ? 6 : 14, 16, 40, 380); },
  async travel(spot, g) {
    const me = g.me, p = me.pose;
    let end = spotPoint(me, spot);
    if (!end) return;
    const s0 = me.s, s1 = spotScale(me, spot), dir = Math.sign(end.x - me.x) || 1;
    setShape(me, 'side', 'side', dir);
    await wait(260, g);
    // Down into a deep crouch, gathering itself, the spear drawn back and the dust stirring.
    me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
    p.legs = 'spread';
    await animate(560, g, t => {
      p.armR = lerp(0, -0.35, easeOut(t)); me.rot = -dir * 0.05 * easeOut(t);
      if (Math.random() < 0.35) fx.emit({ kind: 'square', x: me.x + rand(-6, 6) * s0, y: me.y - rand(0, 1) * s0, vx: rand(-4, 4) * s0, vy: -rand(2, 6) * s0,
        life: rand(300, 500), size: rand(0.5, 0.9), color: pick(DUST), shrink: true, fade: 0.7 });
    });
    // Off: a high, slow arc, leaning into it, the cape streaming behind. At the top it hangs a
    // moment, spear raised high.
    pulse(me, 'stretch');
    setShape(me, 'side', 'side', dir);
    Object.assign(p, { legs: 'walk', stride: 1.2 });
    fx.burst(me.x, me.y, s0, DUST, 12, 10, 20, 460);
    const x0 = me.x, y0 = me.y, dist = Math.hypot(end.x - x0, end.y - y0);
    const high = Math.abs(end.y - y0) / 2 + clamp(dist * 0.25, 14 * s0, 34 * s0);   // its arc clears the higher end by that much
    const ms = clamp(dist / (46 * s0), 1.3, 2.3) * 1000;
    me.rotAround = 'center';
    try {
      await animate(ms, g, t => {
        end = spotPoint(me, spot) || end;
        const u = hang(t);
        me.x = lerp(x0, end.x, u);
        me.y = lerp(y0, end.y, u) - 4 * high * u * (1 - u);
        me.s = Math.round(lerp(s0, s1, clamp((t - 0.4) / 0.4, 0, 1)));
        const climb = 1 - 2 * u;                                   // up, level at the top, down
        me.rot = dir * clamp(0.16 - climb * 0.12, 0.04, 0.3);     // leaning into it, more as it comes down
        p.tail = 0.6 + Math.max(0, climb) * 0.6 + (u > 0.5 ? (u - 0.5) * 1.6 : 0);   // the cape flies up behind
        p.armR = lerp(1.1, 2.7, Math.sin(Math.PI * clamp(t * 1.15 - 0.05, 0, 1)));   // the spear raised at the top
        if (Math.random() < 0.3) fx.emit({ kind: 'square', x: me.x - dir * 3 * me.s, y: me.y - rand(0, 4) * me.s, vx: -dir * rand(2, 6) * me.s, vy: rand(-2, 2) * me.s,
          life: rand(200, 320), size: rand(0.4, 0.6), color: pick(['#FFE680', '#FFA024', '#FFFFFF']), shrink: true, fade: 0.8 });
      });
    } finally { me.rot = 0; me.rotAround = 'feet'; p.tail = 0; }
    end = spotPoint(me, spot) || end;
    me.x = end.x; me.y = end.y; me.s = s1;
    // Down hard: a deep crouch, the ground cracks and dust bursts out both ways, everyone near
    // jumps, and it stays down a breath.
    const s = me.s;
    me.target = { ...me.shapes.sideSquash, view: 'side', face: dir };
    me.shape = { ...me.shapes.sideSquash };
    Object.assign(p, { legs: 'spread', stride: 0, armR: 0.5 });
    slam(me, me.x, me.y, 1.3);
    await animate(320, g, t => { me.bob = Math.round(Math.sin(t * Math.PI * 6) * (1 - t) * 0.7 * s); });
    me.bob = 0;
    await wait(420, g);
    // Up it gets, slowly, and looks around.
    Object.assign(p, { legs: 'stand', armR: 'side' });
    setShape(me, 'side', 'side', dir);
    await wait(320, g);
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'left' : 'right';
    await wait(260, g);
    p.eyes = 'center';
    await wait(160, g);
  },
};
