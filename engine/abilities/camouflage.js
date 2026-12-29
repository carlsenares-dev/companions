// Camouflage, the octopus's trick: now and then it goes still, a little flatter, and changes its
// color to match what's behind it, the way real octopuses do. The new color ripples out over it
// from its middle, its skin flickering where the change is going on, until only its eyes give it
// away; it keeps a little of its own light and dark, like a texture. It sits there a while, eyes
// darting about, then the color ripples back and it gives a happy little hop.
//
// The color behind it comes from the host (colorAt in world.js: the background of the page on a
// website, the fake windows and desktop in the preview), asked once as it starts, just beside it.
// A host that can't tell gets a soft, shimmering, half see-through octopus instead.
//
// camouflage(me, color) is only how it's drawn (like a coat of paint: paintover.js): its own skin
// and settings stay as they are, and choosing another skin meanwhile simply ends it.

import { clockNow, later } from '../clock.js';
import { wait, rand, clamp, hash, lerp, tick } from '../core.js';
import { setShape } from '../companion.js';
import { standHere, happyHop } from '../acts.js';
import { baseOf } from '../travel.js';
import { colorAt } from '../world.js';
import { lightness, ramp, mixHex } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import * as fx from '../particles.js';

const IN = 1300, OUT = 1000;      // ms the change takes, there and back
const SOFT = 0.4;                 // how much of its own light and dark it keeps in the new color
const FRONT = 0.22;               // how wide the flickering front of the change is (a share of its size)
const SEE = 0.42;                 // how opaque it is with no color to match (shimmering)
const DARK = 0.42;                // behind it darker than this (lightness), its eyes go light so they still show
const LIGHT_EYE = '#F6F0E2';
const AGAIN = [50000, 140000];    // ms between camouflages, on its own

const alphaHex = a => Math.round(a * 255).toString(16).padStart(2, '0');

// Its look matching `color` ('#RRGGBB', or null: shimmering and half see-through). The change
// starts now; set the returned state's outAt (a time) to change back, which takes OUT ms.
export function camouflage(me, color) {
  if (me.look.camo) takeOff(me, me.look.camo);            // a fresh change starts from its own look
  const state = { color, inAt: clockNow(), outAt: Infinity, make: own => blending(me, state, own), end: () => takeOff(me, state) };
  layOver(me, state);
  return state;
}
// `own` as far as it has changed.
function blending(me, state, own) {
  const { color } = state;
  const k = now => clamp((now - state.inAt) / IN, 0, 1) * (1 - clamp((now - state.outAt) / OUT, 0, 1));
  // Where the change has got to: rippling out from its middle (rows count up from its feet), a
  // little uneven, flickering at the front.
  const size = () => (me.shape.bh + me.shape.leg) / 2;
  const changed = (c, r, now) => {
    const reach = k(now) * (1 + FRONT + 0.25), half = size();
    const d = Math.hypot(c, r + half) / (1.25 * half) + 0.25 * hash(c + 40, r + 40, 3);
    if (reach >= d + FRONT) return true;
    if (reach <= d) return false;
    return hash(c + 40, r + 40, Math.floor(now / 70)) < (reach - d) / FRONT;
  };
  // A color of its own as it shows in the new one: the new color, a little lighter or darker where
  // its own is (its spots, its suckers, its cheeks).
  const ref = own.main?.[0] === '#' ? lightness(own.main.slice(0, 7)) : 0.6;
  const tones = color && ramp(['#000000', color, '#FFFFFF']), La = color ? lightness(color) : 0.6, matched = new Map();
  const match = base => {
    let m = matched.get(base);
    if (!m) {
      const L = base[0] === '#' ? lightness(base.slice(0, 7)) : ref;
      m = tones.at(clamp(La + (L - ref) * SOFT, 0.03, 0.97));
      matched.set(base, m);
    }
    return m;
  };
  // With no color: its own colors, half see-through, a sheen sweeping over it and a glint here and there.
  const shimmer = (base, c, r, now) => {
    const hex = base[0] === '#' ? base.slice(0, 7) : own.main;
    const band = ((now / 1600) % 1) * 34 - 12, sheen = Math.abs(c * 0.8 - r * 0.5 - band) < 1.5;
    const glint = hash(c + 30, r + 30, Math.floor(now / 240)) < 0.035;
    return sheen || glint ? mixHex(hex, 1.6) + alphaHex(glint ? 0.85 : 0.62) : hex + alphaHex(SEE);
  };
  const look = Object.assign(Object.create(own), { camo: state });
  look.color = (tag, c, r, now, ink) => {
    const base = own.color(tag, c, r, now, ink);
    if (k(now) <= 0) return base;
    if (tag === 'E') return color && La < DARK && changed(c, r, now) ? LIGHT_EYE : base;   // its eyes always show
    if (!changed(c, r, now)) return base;
    return color ? match(base) : shimmer(base, c, r, now);
  };
  // Its skin's own sparkles and shines would give it away.
  Object.defineProperty(look, 'fx', { get: () => (k(clockNow()) > 0.5 ? null : own.fx) });
  Object.defineProperty(look, 'moves', { get: () => { const done = k(clockNow()); return done > 0 && (done < 1 || !color); } });
  return look;
}

// The color just beside it, at the height of its middle: on the side toward the middle of what it
// stands on first (likelier the same background), then the other. Null if the host can't tell.
async function colorBeside(me) {
  const b = me.bbox, s = me.s;
  if (!b) return null;
  const q = me.anchor && baseOf(me.anchor)?.geom();
  const toward = (q && Math.sign((q.x1 + q.x2) / 2 - me.x)) || 1, y = lerp(b.t, b.b, 0.55);
  for (const side of [toward, -toward]) {
    const c = await colorAt(side > 0 ? b.r + 2 * s : b.l - 2 * s, y);
    if (c) return c;
  }
  return null;
}

export default {
  label: 'Camouflage',
  size: 'small',
  async idle(g) {
    const me = g.me, p = me.pose, now = clockNow();
    if (me.idle && now < (me.camoAgain || 0)) return;      // not long ago (asked to, a Show me, always)
    me.camoAgain = now + rand(...AGAIN);
    standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = 'left';
    await wait(300, g);
    const color = await colorBeside(me);
    await tick(g);                                          // (stopped meanwhile: no change)
    let state = null;
    try {
      // It settles down a little flatter, and the new color ripples out over it.
      setShape(me, 'squash', 'front');
      p.eyes = 'center';
      state = camouflage(me, color);
      await wait(IN + 200, g);
      // Hidden: only its eyes move, darting about.
      const until = clockNow() + rand(6000, 11000);
      while (clockNow() < until) {
        p.eyes = ['left', 'right', 'center', 'down'][Math.floor(rand(0, 4))];
        await wait(rand(700, 1600), g);
        if (Math.random() < 0.3) { p.blink = true; await wait(140, g); p.blink = false; }
      }
      // Back to its own colors, with a little shimmer, and a happy hop: ta-da!
      p.eyes = 'center';
      state.outAt = clockNow();
      await wait(OUT, g);
      state.end();
      state = null;
      setShape(me, 'normal', 'front');
      const b = me.bbox;
      if (b) for (let i = 0; i < 2; i++) fx.star(rand(b.l, b.r), rand(b.t, b.b), 420);
      await happyHop(g, 1);
    } finally {
      // Stopped while hidden: it changes back on its own.
      if (state) {
        state.outAt = Math.min(state.outAt, clockNow());
        later(state.end, OUT + 50);
      }
      p.blink = false;
    }
  },
};
