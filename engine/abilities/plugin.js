// Plugging itself in (Giga), the oldest joke about USB: a port pops up out of what it stands on, and
// it hops up, turns upside down over it, plug first, and pushes. Bonk: wrong way round. It flips
// over (its back with the label shows) and pushes again: bonk, wrong again. It flips back, the way
// it was the first time, and in it goes. Click: the port lights up, its own light blinks busy and a
// progress pill counts up to 100%. Then it ejects itself safely: out it pops, turns the right way
// up in the air and lands, and the pill shows a little check. The port sinks away.

import { may, env, wait, animate, lerp, clamp, easeInOut, clockNow } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { blendHex } from '../color.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { drawPill, popIn, unitOf } from './badge.js';
import { blinkBusy, lightOn } from './usbparts.js';

const PILL = '#5B3FC4';
const RISE = 4;                  // how tall the port stands out of the surface, its pixels
// The port, standing on the surface (its bottom row at y): a silver box, its slot dark from above,
// and a little light that goes green once something is in.
const PORT = ['ggkkkkkkgg', 'MMMMMMMMlM', 'MMMMMMMMMM', 'nnnnnnnnnn'];
const PORT_COLORS = { M: '#D7DDE6', g: '#AEB8C6', k: '#2A2C33', n: '#8C97A6' };
const LIT = '#6CF29A', UNLIT = '#7D8796';

function portProp(me, x, y, quiet = false) {
  const port = { kind: 'usbport', owner: me, x, y, k: 0, lit: false };
  const px = light => PORT.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 5, r - PORT.length, ch === 'l' ? light : PORT_COLORS[ch]]])));
  const looks = { on: px(LIT), off: px(UNLIT) };
  // In front of it, so its plug goes in behind the port's front.
  port.drawFront = now => {
    if (port.k <= 0) return;
    const ctx = env.ctx, s = me.s, h = quiet ? PORT.length * port.k : Math.ceil(PORT.length * port.k);
    if (quiet) { port.x = me.x; port.y = me.y; }
    ctx.save();
    ctx.beginPath(); ctx.rect(port.x - 6 * s, port.y - h * s, 12 * s, h * s); ctx.clip();   // it rises out of the surface
    if (quiet) {
      ctx.translate(Math.round(port.x), port.y + (PORT.length - h) * s);
      blit(px(blendHex(UNLIT, LIT, port.lit)), 0, 0, s, now, null);
    } else blit(port.lit ? looks.on : looks.off, port.x, port.y + (PORT.length - h) * s, s, now, null);
    ctx.restore();
  };
  props.add(port);
  return port;
}

// The pill over it: the download arrow and how far along, or a check once it's done.
function pillProp(me, at) {
  const pill = { kind: 'usbpill', owner: me, k: 0, pct: 0, done: false, drawFront() {
    if (pill.k <= 0) return;
    const p = at(), opts = pill.done ? { icons: [['check', '#FFFFFF']] } : { icons: [['download', '#FFFFFF']], text: `${Math.round(pill.pct)}%` };
    drawPill(env.ctx, { x: p.x, y: p.y, u: unitOf(me.s), color: PILL, k: pill.k, ...opts });
  } };
  props.add(pill);
  return pill;
}

// Turning over on the spot (a squeeze to a sliver and out again), to its back (`back`) or its front.
async function flip(g, back) {
  const me = g.me, W = me.shapes.normal.bw;
  await animate(260, g, t => {
    const k = Math.abs(Math.cos(Math.PI * t));
    me.shape = { ...me.shapes.normal, bw: Math.max(2, Math.round(W * k)) };
    me.target = { ...me.shape, view: 'front', face: me.face };
    if (t >= 0.5) me.pose.variant = back ? 'back' : null;
  });
  setShape(me, 'normal', 'front');
  me.shape = { ...me.shapes.normal };
}

// It settles into the port, charges with a steady light and rises out again.
async function quiet(g) {
  const me = g.me, p = me.pose, eyes = p.eyes, { sink, target, tint, view, face } = me;
  if (!me.anchor) return;
  const shape = { ...me.shape };
  setShape(me, 'normal', 'front');
  const port = portProp(me, me.x, me.y, true);
  const light = k => {
    const now = clockNow(), on = me.look.color('@e', 0, 0, now), off = me.look.color('@o', 0, 0, now);
    const lit = blendHex(off, on, k);
    me.tint = c => {
      const color = c === on ? lit : c;
      return tint ? tint(color) : color;
    };
  };
  try {
    p.eyes = 'down';
    await animate(950, g, t => { port.k = easeInOut(t); light(1 - port.k); });
    await animate(1250, g, t => { me.sink = lerp(sink, 3 / me.shape.bh, easeInOut(t)); });
    p.eyes = 'center';
    await animate(900, g, t => { port.lit = easeInOut(t); light(port.lit); });
    await wait(1850, g);
    await animate(900, g, t => { port.lit = 1 - easeInOut(t); light(port.lit); });
    await animate(1250, g, t => { me.sink = lerp(3 / me.shape.bh, sink, easeInOut(t)); });
    await animate(950, g, t => { port.k = 1 - easeInOut(t); light(1 - port.k); });
  } finally {
    props.delete(port);
    Object.assign(me, { sink, target, tint, shape, view, face });
    p.eyes = eyes;
  }
}

export default {
  label: 'Plugs in',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose;
    standHere(me);
    if (!me.anchor) return;
    const s = me.s, H = me.shapes.normal.bh, y0 = me.y;
    setShape(me, 'normal', 'front');
    const port = portProp(me, me.x, y0), pill = pillProp(me, () => ({ x: me.x, y: me.y - me.jump - (H + 2) * s }));
    // Its height off the ground upside down: its plug's tip `over` pixels above the port's top
    // (negative: that far in).
    const tipAt = over => (RISE + over) * s;
    me.moving = true;
    try {
      // A port pops up beside... right under it, as it hops up out of the way.
      p.eyes = 'down';
      await animate(260, g, t => { me.jump = tipAt(8) * Math.sin(Math.PI / 2 * t); });
      await animate(240, g, t => { port.k = t; });
      fx.burst(me.x, y0 - RISE * s, s, ['#FFFFFF', '#D7DDE6'], 5, 5, 0, 240);
      // Upside down over it, plug first.
      me.rotAround = 'center';
      await animate(320, g, t => { me.rot = Math.PI * t; });
      // Three tries: wrong way round, flip, wrong again, flip back, and in.
      for (let k = 0; k < 3; k++) {
        await animate(220, g, t => { me.jump = tipAt(lerp(8, k < 2 ? 0 : -3, t * t)); });
        if (k < 2) {
          // Bonk.
          fx.burst(me.x, y0 - RISE * s, s, ['#FFFFFF', '#FFD6D6'], 6, 7, 0, 220);
          p.eyes = 'closed';
          await animate(240, g, t => { me.jump = tipAt(3 * Math.sin(Math.PI * t)); });
          p.eyes = k ? 'wide' : 'center';
          await animate(200, g, t => { me.jump = tipAt(lerp(0, 8, t)); });
          await flip(g, k === 0);
          await wait(160, g);
        }
      }
      // Click: it's in.
      p.variant = null;
      p.eyes = 'center';
      port.lit = true;
      fx.star(me.x + 6 * s, y0 - (RISE + 4) * s, 380);
      pulse(me, 'squash');
      blinkBusy(me);
      await animate(220, g, t => { pill.k = popIn(t); });
      await animate(1600, g, t => { pill.pct = 100 * t * (2 - t); });
      lightOn(me);
      // Ejected safely: out it pops, the right way up in the air, and down beside... where it was.
      port.lit = false;
      await animate(460, g, t => {
        me.jump = tipAt(-3) + 12 * s * Math.sin(Math.PI * t) + (0 - tipAt(-3)) * t;
        me.rot = Math.PI + Math.PI * clamp(t * 1.4, 0, 1);
      });
      me.rot = 0; me.jump = 0; me.rotAround = 'feet';
      pulse(me, 'squash');
      pill.done = true;
      fx.burst(me.x, y0, s, ['#E9E2D8', '#D8CFC2'], 4, 4, 0, 260);
      await animate(260, g, t => { port.k = 1 - t; });
      await wait(700, g);
      await animate(180, g, t => { pill.k = 1 - t; });
    } finally {
      props.delete(port); props.delete(pill);
      Object.assign(me, { moving: false, rot: 0, jump: 0, rotAround: 'feet' });
      p.variant = null; p.eyes = 'center';
      lightOn(me);
    }
  },
};
