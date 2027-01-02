// Zipping along a cable, the USB stick's way of going far (Giga): it looks over to where it's going,
// its light starts blinking, and a USB cable shoots out from its feet and arcs over there, a little
// plug on its leading end. It hops onto the cable and rides it, up the arch and down the other side
// faster and faster, little bits of data streaming off behind it and a progress pill over it
// counting up to 100%. At the end it hops off onto the spot, the pill turns into a check, and the
// cable whips back away from its start. (The arch is the rainbow's: rainbowProp in rainbowarch.js.)

import { env, wait, animate, lerp, clamp, rand, pick, easeInOut } from '../core.js';
import { spotPoint, spotScale, tripLength, setShape, pulse } from '../companion.js';
import { baseOf, hopTo } from '../travel.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { rainbowProp, lean } from './rainbowarch.js';
import { drawPill, popIn, unitOf } from './badge.js';
import { blinkBusy, lightOn } from './usbparts.js';

const CABLE = ['#2E3038', '#4A4E5C'];        // the cable: its top edge (ridden) and its underside
const BITS = ['#6CF29A', '#5AD8FF', '#E2FFEB', '#B07CFF'];
const PILL = '#5B3FC4';
const SHORT = 30;                            // a trip shorter than this (its pixels) is a hop

// The little plug on the cable's leading end, silver, its point along the cable.
const PLUG = [[-1, -1, '#E4E9F0'], [0, -1, '#E4E9F0'], [-1, 0, '#BAC3CF'], [0, 0, '#BAC3CF'], [-2, -1, '#3A3D46'], [-2, 0, '#3A3D46']];

// The pill over it: a download arrow and how far along it is, or a check once it's there.
function pillProp(me) {
  const pill = { kind: 'usbpill', owner: me, k: 0, done: 0, pct: 0, drawFront() {
    if (pill.k <= 0) return;
    const u = unitOf(me.s), top = me.bbox ? me.bbox.t : me.y - 18 * me.s;
    const opts = pill.done ? { icons: [['check', '#FFFFFF']] } : { icons: [['download', '#FFFFFF']], text: `${Math.round(pill.pct)}%` };
    drawPill(env.ctx, { x: me.x, y: top - 2 * me.s, u, color: PILL, k: pill.k, ...opts });
  } };
  props.add(pill);
  return pill;
}

async function zip(spot, g) {
  const me = g.me, p = me.pose, s = me.s, end = spotPoint(me, spot), q = baseOf(spot).geom();
  if (!end || !q) return;
  const dir = Math.sign(end.x - me.x) || (end.x > env.W / 2 ? -1 : 1);
  const a = { x: me.x, y: me.y }, b = { x: end.x, y: end.y }, low = Math.min(a.y, b.y);
  let top = low - clamp(0.25 * Math.abs(b.x - a.x) + 8 * s, 12 * s, 56 * s);
  if (top < 26 * s) top = Math.min(low - 6 * s, 26 * s);
  let cable = null, pill = null, tip = null;
  try {
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    blinkBusy(me);
    await wait(300, g);
    // The cable shoots out and arcs over there, its plug leading.
    cable = rainbowProp(me, a, b, top, s, CABLE);
    tip = { kind: 'cabletip', owner: me, u: 0, drawFront(now) {
      const at = cable.at(tip.u), flip = Math.cos(at.angle) < 0;
      env.ctx.save(); env.ctx.translate(at.x, at.y); env.ctx.rotate(at.angle + (flip ? Math.PI : 0)); env.ctx.translate(-at.x, -at.y);
      blit(flip ? PLUG.map(([c, r, t]) => [-1 - c, r, t]) : PLUG, at.x, at.y, s, now, null);
      env.ctx.restore();
    } };
    props.add(tip);
    pulse(me, 'squash');
    await animate(clamp(cable.length / s * 6, 450, 1100), g, t => {
      cable.shown = easeInOut(t);
      tip.u = cable.shown * cable.length;
      if (Math.random() < 0.4) { const at = cable.at(tip.u); fx.emit({ kind: 'square', x: at.x, y: at.y, vx: rand(-3, 3) * s, vy: rand(-3, 3) * s, life: 260, size: 0.5, color: pick(BITS), shrink: true, fade: 0.9 }); }
    });
    props.delete(tip); tip = null;
    fx.burst(b.x, b.y, s, ['#FFFFFF', '#E4E9F0', BITS[0]], 6, 6, 0, 260);
    // Onto the cable, and along it: up the arch, and down the other side faster and faster.
    pill = pillProp(me);
    const pillIn = animate(220, g, t => { pill.k = popIn(t); });
    pillIn.catch(() => {});
    me.rotAround = 'feet';
    const up = clamp(cable.peak / s * 9, 600, 1600), down = clamp((cable.length - cable.peak) / s * 6, 450, 1200);
    await animate(up, g, t => {
      const at = cable.at(cable.peak * easeInOut(t));
      me.x = at.x; me.y = at.y; me.rot = lean(at.angle, dir);
      pill.pct = 45 * t;
    });
    await animate(down, g, t => {
      const at = cable.at(lerp(cable.peak, cable.length, t * t));
      me.x = at.x; me.y = at.y; me.rot = lean(at.angle, dir);
      pill.pct = 45 + 55 * t;
      if (Math.random() < 0.3 + 0.6 * t) fx.emit({ kind: 'square', x: me.x - dir * 4 * s, y: me.y - rand(2, 10) * s, vx: -dir * rand(6, 12) * s, vy: rand(-2, 2) * s,
        life: rand(240, 400), size: rand(0.4, 0.7), color: pick(BITS), shrink: true, fade: 0.9 });
    });
    me.rot = 0;
    // Off onto the spot; done: a check, and the cable whips back from its start.
    pill.done = 1;
    await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot));
    lightOn(me);
    await animate(380, g, t => { cable.gone = t; if (Math.random() < 0.5) { const at = cable.at(t * cable.length); fx.emit({ kind: 'square', x: at.x, y: at.y, vx: 0, vy: -3 * s, life: 220, size: 0.5, color: pick(BITS), shrink: true, fade: 0.9 }); } });
    await wait(400, g);
    await animate(180, g, t => { pill.k = 1 - t; });
  } finally {
    for (const prop of [cable, pill, tip]) if (prop) props.delete(prop);
    me.rot = 0; me.rotAround = 'feet';
    lightOn(me);
    p.eyes = 'center';
  }
}

export default {
  label: 'Cable ride',
  size: 'big',
  goes: (me, spot) => tripLength(me, spot) >= SHORT,
  async travel(spot, g) {
    const me = g.me, end = spotPoint(me, spot);
    if (!end) return;
    if (Math.hypot(end.x - me.x, end.y - me.y) < SHORT * me.s) { await hopTo(() => spotPoint(me, spot), g, spotScale(me, spot)); return; }
    await zip(spot, g);
  },
};
