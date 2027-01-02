// Croaking, and rather overdoing it: its throat puffs up under its chin, once, twice, and then bigger,
// and bigger, until it's as big as the frog and lifts it right off the ground. It floats there a
// moment, not sure about this. Then the air goes out of it: pffft, twice round and down, plop.

import { clockNow } from '../clock.js';
import { may, wait, animate, lerp, rand, easeOut, easeInOut } from '../core.js';
import { pointOf, pulse, setShape } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import { say } from '../speech.js';
import { mixHex, blendHex } from '../color.js';
import * as fx from '../particles.js';
import { plainLook } from './ownlook.js';

const CHIN = 6;                    // the row of its front view its throat puffs out under
const FULL = 7;                    // how big it gets in the end (its radius, its pixels)

// Its throat, r of its pixels round, right under its chin.
export function throatProp(me, center) {
  const throat = { kind: 'throat', owner: me, r: 0 };
  throat.drawFront = now => {
    const r = throat.r, s = me.s;
    if (r < 1) return;
    const at = center ? center(r) : pointOf(me, [me.design.body.art[0].length / 2 - 0.5, CHIN]), base = me.look.color('@L', 0, 0, now);
    const light = blendHex(base, '#FFFFFF', 0.65), dark = mixHex(base, center ? 0.73 : 0.84), px = [], R = Math.ceil(r);
    for (let c = -R; c <= R; c++) for (let k = -R; k <= R; k++) {
      const d = Math.hypot(c, k);
      if (d <= r + 0.2) px.push([c, center ? k : k + R, Math.hypot(c + r * 0.4, k + r * 0.45) < r * 0.24 ? light : d > r - (center ? 1.4 : 0.9) && c + k > -r * 0.4 ? dark : base]);
    }
    blit(px, at.x - s / 2, at.y, s, now, null);
  };
  props.add(throat);
  return throat;
}

// How high it has to be for its throat not to go into the ground, its pixels.
const above = (me, r) => Math.max(0, Math.round(2 * Math.ceil(r) + CHIN + 1 - me.shapes.normal.bh));

// The same on a small scale: how many of its pixels it goes to both sides, row by row from its chin down, one time after the other.
const LITTLE = [[1, 1], [2, 2, 1], [2, 3, 2], [3, 4, 4, 3]];

function littleThroat(me) {
  const throat = { kind: 'throat', owner: me, r: 0, drawFront(now) {
    const rows = LITTLE[Math.round(throat.r) - 1], s = me.s;
    if (!rows) return;
    const at = pointOf(me, [me.design.body.art[0].length / 2 - 0.5, CHIN]), base = me.look.color('@L', 0, 0, now);
    const light = blendHex(base, '#FFFFFF', 0.65), edge = blendHex(base, me.look.color('@g', 0, 0, now), 0.45), px = [];
    rows.forEach((wide, r) => {
      for (let c = -wide; c <= wide; c++) px.push([c, r, Math.abs(c) === wide || r === rows.length - 1 ? edge : r === 0 && c < 0 ? light : base]);
    });
    blit(px, at.x - s / 2, at.y + s / 2, s, now, null);
  } };
  props.add(throat);
  return throat;
}

// Four little puffs swell under its chin and let the air out slowly.
async function quiet(g) {
  const me = g.me, p = me.pose, { variant, eyes } = p, { target } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const throat = littleThroat(me);
  try {
    await wait(700, g);
    p.variant = 'hum';
    for (let size = 1; size <= LITTLE.length; size++) {
      await animate(950, g, t => { throat.r = size * easeInOut(t); });
      await wait(330, g);
      await animate(1000, g, t => { throat.r = size * (1 - easeInOut(t)); });
      await wait(220, g);
    }
    p.eyes = 'closed';
    await wait(550, g);
  } finally {
    props.delete(throat);
    me.target = target;
    Object.assign(p, { variant, eyes });
  }
}

export default {
  label: 'Frog balloon',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    if (!me.anchor) return;
    plainLook(me);
    const throat = throatProp(me), x0 = me.x, swell = async (from, to, ms) => animate(ms, g, t => { throat.r = lerp(from, to, easeOut(t)); me.jump = above(me, throat.r) * s; });
    const ring = () => { for (const side of [-1, 1]) for (let i = 0; i < 3; i++) fx.emit({ kind: 'square', x: me.x + side * 8 * s, y: me.y - me.jump - (3 + i * 2) * s, vx: side * 13 * s, vy: (1 - i) * 4 * s, life: 340, size: 0.55, color: '#9ADB6B', fade: 0.9 }); };
    try {
      p.variant = 'hum';
      for (const size of [2, 2.8]) {
        await swell(0, size, 170);
        ring();
        await wait(150, g);
        await swell(size, 0, 130);
        await wait(170, g);
      }
      p.variant = null;
      await say(g, 'Ribbit!', 600);
      // Once more, with feeling.
      Object.assign(p, { variant: 'hum', eyes: 'closed' });
      let r = 0;
      for (const size of [3.2, 5, FULL]) {
        await swell(r, size, 300);
        r = size;
        ring();
        await wait(170, g);
      }
      // Up it floats.
      p.eyes = 'wide';
      me.moving = true;
      const lift = above(me, FULL), t0 = clockNow();
      const sway = () => { me.rotAround = 'center'; me.rot = 0.07 * Math.sin((clockNow() - t0) / 420); me.x = x0 + Math.round(1.5 * Math.sin((clockNow() - t0) / 640)) * s; };
      await animate(1300, g, t => { me.jump = (lift + 6 * easeInOut(t)) * s; sway(); });
      p.eyes = 'down';
      await animate(1100, g, t => { me.jump = (lift + 6 + Math.sin(t * Math.PI * 2)) * s; sway(); });
      p.eyes = 'wide';
      await animate(350, g, sway);
      // Pffft!
      p.variant = 'gape';
      const from = { x: me.x, up: me.jump, rot: me.rot };
      await animate(950, g, t => {
        throat.r = FULL * (1 - t) * (1 - t);
        me.x = lerp(from.x, x0, t) + 8 * s * Math.sin(t * Math.PI * 3) * (1 - t);
        me.jump = from.up * (1 - t) + 8 * s * Math.sin(Math.PI * t);
        me.rot = lerp(from.rot, Math.PI * 4, easeInOut(t));
        if (Math.random() < 0.6) fx.emit({ kind: 'square', x: me.x + rand(-3, 3) * s, y: me.y - me.jump - 4 * s, vx: rand(-8, 8) * s, vy: rand(4, 12) * s, life: 380, size: rand(0.5, 0.9), color: '#FFFFFF', shrink: true, fade: 0.8 });
      });
      Object.assign(me, { x: x0, jump: 0, rot: 0, rotAround: 'feet' });
      p.variant = 'hum';
      pulse(me, 'squash');
      fx.burst(me.x, me.y, s, ['#E9E2D8', '#D8CFC2'], 8, 7, 0, 340);
      p.eyes = 'closed';
      await wait(500, g);
      Object.assign(p, { variant: 'beam', eyes: 'center' });
      await wait(700, g);
    } finally {
      props.delete(throat);
      Object.assign(p, { variant: null, eyes: 'center' });
      Object.assign(me, { x: x0, jump: 0, rot: 0, rotAround: 'feet', moving: false });
    }
  },
};
