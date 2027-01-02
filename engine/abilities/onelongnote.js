// A very long note (Spoti): a microphone, eyes shut, a little tune, a deep breath, and then the one long note.
// The note over its head gets longer and longer, and the louder it sings the higher the level meter comes up
// out of the ground under its feet, green, yellow, red, right off the scale, and lifts it along. It opens its
// eyes to see how it's going down. Down is a long way. The note stops, so does the meter, and Spoti hangs there
// a moment longer than it should. It takes its bow all the same, and somebody throws it a rose.
//
// Where there's less room over it, it goes up less high.

import { env, wait, animate, lerp, clamp, rand, isCurrent } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { ceiling } from '../world.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { noteUp } from './listen.js';
import { itsTurn } from './nowandthen.js';

const HIGH = 24;                      // how high the meter lifts it (its pixels)
const LONG = 26;                      // how long the note over its head gets
const TUNE = ['#FFD23F', '#4CD97B', '#3FA9F5', '#B66DFF'];
const LIGHTS = [[0.34, '#1ED760'], [0.52, '#8CE04A'], [0.66, '#FFD23F'], [0.78, '#FF9B3D'], [0.9, '#FF5A5A'], [2, '#E45BD0']];   // up to where on the meter each color goes
const RAINBOW = ['#FF5A5A', '#FF9B3D', '#FFD23F', '#4CD97B', '#3FA9F5', '#7C6BFF', '#C45BE8'];
// A golden microphone on a dark handle, its (0, 0) in its right hand, held toward its mouth.
const MIC = [[0, 0, '#2E2E2E'], [0, -1, '#2E2E2E'], [-1, 0, '#454545'], [-1, -1, '#2E2E2E'],
  ...[[-1, -2], [-2, -1], [-2, -2], [-3, -2], [-2, -3], [-3, -3], [-1, -3], [-3, -4], [-2, -4]].map(([c, r]) => [c, r, c + r > -4 ? '#C98A12' : c + r > -6 ? '#FFC82E' : '#FFF1A0'])];
const ROSE = [[0, 0, '#E8324F'], [1, 0, '#E8324F'], [-1, 0, '#B81E3C'], [0, -1, '#FF6B81'], [1, -1, '#E8324F'], [-1, -1, '#E8324F'], [0, 1, '#B81E3C'], [1, 1, '#2F9E44'], [2, 2, '#2F9E44'], [3, 2, '#5CC46C'], [3, 3, '#2F9E44']];

// The meter under its feet: columns of little lights, each two pixels wide with a gap between, the middle one
// carrying it and the others jumping about below. `up`: how high it is (its pixels).
function meterProp(me) {
  const prop = { kind: 'meter', owner: me, up: 0, draw(now) {
    const s = me.s, ctx = env.ctx, X = Math.round(me.x), Y = Math.round(me.y);
    for (let i = -2; i <= 2; i++) {
      const jumpy = i ? 0.66 + 0.3 * Math.abs(Math.sin(now / (110 + 17 * i) + i * 1.9)) : 1, top = Math.round(prop.up * jumpy);
      for (let r = top - 1; r >= 0; r -= 2) {
        ctx.fillStyle = LIGHTS.find(([to]) => r / HIGH <= to)[1];
        ctx.fillRect(X + (i * 3 - 1) * s, Y - (r + 1) * s, 2 * s, s);
      }
    }
  } };
  props.add(prop);
  return prop;
}

// The note: two heads joined by a beam as long as it's held, in as many colors as it gets long. `gap`: how far
// apart they are; `fall`: how far the two halves have come down since it broke.
function noteProp(me) {
  const prop = { kind: 'longNote', owner: me, gap: 0, fall: 0, alpha: 1, drawFront(now) {
    if (!prop.gap) return;
    const s = me.s, ctx = env.ctx, n = Math.round(prop.gap), shake = prop.fall ? 0 : Math.round(Math.sin(now / 45) * 0.8);
    const X = Math.round(clamp(me.x - n / 2 * s, 4 * s, Math.max(4 * s, env.W - (n + 2) * s))), Y = Math.round(me.y - me.jump - (me.shape.bh + me.shape.leg + 10 - shake) * s + prop.fall * prop.fall * 60 * s);
    const cell = (c, r, w, h, color) => { ctx.fillStyle = color; ctx.fillRect(X + c * s, Y + r * s, w * s, h * s); };
    for (const [c0, color] of [[0, RAINBOW[0]], [n, RAINBOW[Math.floor(n / LONG * 6.9)]]]) {
      cell(c0, 0, 1, 6, color);
      cell(c0 - 2, 5, 3, 1, color); cell(c0 - 3, 6, 4, 1, color); cell(c0 - 2, 7, 2, 1, color);
    }
    if (!prop.fall) for (let c = 1; c < n; c++) cell(c, 0, 1, 2, RAINBOW[Math.floor(c / LONG * 6.9)]);
  } };
  props.add(prop);
  return prop;
}

function micProp(me) {
  const prop = { kind: 'microphone', owner: me, drawFront(now) { const h = handPoint(me, 'R'); blit(MIC, h.x - me.s / 2, h.y - me.s / 2, me.s, now, null); } };
  props.add(prop);
  return prop;
}

// A rose somebody throws it: in from the side in an arc, and onto its head (t: 0..1).
function roseProp(me) {
  const from = me.x + 26 * me.s > env.W ? -22 : 22, prop = { kind: 'rose', owner: me, t: 0, drawFront(now) {
    const { t } = prop, s = me.s, y = me.y - me.jump + me.bob - (me.shape.bh + me.shape.leg + 2) * s;
    blit(ROSE, me.x + (from * (1 - t) - 1) * s, y - (4 * 11 * t * (1 - t)) * s, s, now, null);
  } };
  props.add(prop);
  return prop;
}

export default {
  label: 'Long note',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s, look = me.design.body.variants?.pulse ? 'pulse' : null;
    standHere(me);
    if (!me.anchor || !itsTurn(me, 'onelongnote', 4, 8)) return;
    setShape(me, 'normal', 'front');
    const tall = me.shapes.normal.bh + me.shapes.normal.leg;
    const high = clamp((me.y - (ceiling() ?? 0)) / s - tall - 13, 0, HIGH);
    let mic = null, meter = null, note = null, rose = null;
    try {
      p.armR = 'up';
      await wait(220, g);
      mic = micProp(me);
      const h = handPoint(me, 'R');
      fx.star(h.x - 2 * s, h.y - 3 * s, 380);
      await wait(420, g);
      // A little tune to get into it, its eyes shut from the second note on.
      for (const [i, color] of TUNE.entries()) {
        noteUp(me, color, 0.7);
        p.variant = look;
        me.bob = -s;
        await wait(150, g);
        p.variant = null; me.bob = 0;
        if (i) p.eyes = 'closed';
        await wait(230, g);
      }
      // A deep breath...
      p.armL = 'up';
      setShape(me, 'stretch');
      await wait(520, g);
      // ...and here it comes.
      setShape(me, 'normal');
      pulse(me, 'squash');
      meter = meterProp(me); note = noteProp(me);
      p.armL = 'reach';
      await animate(3600, g, t => {
        const k = t * t * (3 - 2 * t);
        meter.up = high * k;
        me.jump = meter.up * s;
        note.gap = lerp(4, LONG, t);
        p.variant = Math.floor(clockNow() / (150 - 80 * t)) % 2 ? look : null;
        me.bob = t > 0.6 && Math.floor(clockNow() / 60) % 2 ? Math.max(1, Math.round(s * 0.25)) : 0;
      });
      // How is it going down?
      p.variant = null; me.bob = 0;
      p.eyes = 'left'; await wait(380, g);
      p.eyes = 'down'; await wait(520, g);
      // Oh.
      p.eyes = 'wide'; p.armL = 'up';
      await animate(260, g, t => { meter.up = high * (1 - t * t); note.fall = t * 0.35; });
      props.delete(meter); meter = null;
      await animate(340, g, t => { note.fall = 0.35 + t * 0.35; note.alpha = 1 - t; });
      props.delete(note); note = null;
      p.legs = 'kick';
      await animate(120 + 13 * high, g, t => { me.jump = high * s * (1 - t * t); });
      me.jump = 0; p.legs = 'stand';
      pulse(me, 'squash');
      fx.burst(me.x, me.y - s, s, ['#E9E2D8', '#CFC6B8', '#FFFFFF'], 12, 11, 20, 420);
      p.armL = 'down'; p.eyes = 'closed';
      await wait(520, g);
      // A look round: did anybody see that? And its bow, as if that had been the plan. Somebody throws a rose.
      for (const e of ['left', 'right']) { p.eyes = e; await wait(300, g); }
      p.eyes = 'closed';
      setShape(me, 'squash');
      rose = roseProp(me);
      await animate(620, g, t => { rose.t = t; });
      setShape(me, 'normal');
      p.eyes = 'up'; p.armL = 'up';
      for (let i = 0; i < 3; i++) fx.star(me.x + rand(-9, 9) * s, me.y - rand(9, 20) * s, 520 + 90 * i, { color: ['#FFE27A', '#FFFFFF', '#FF9FB0'][i] });
      await wait(900, g);
    } finally {
      for (const q of [mic, meter, note, rose]) if (q) props.delete(q);
      if (isCurrent(g)) { me.jump = me.bob = 0; Object.assign(p, { variant: null, eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' }); setShape(me, 'normal', 'front'); }
    }
    await wait(250, g);
  },
};
