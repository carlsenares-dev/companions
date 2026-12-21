// The USB stick's parts its moves share (Giga): its little light and its cap. Not an ability itself.
//
// The light is the letter "e" of its drawing: on (as drawn), blinking while it's busy (bright "E"
// and off "o"), off, or one of the colors of its light show. pose.swap draws it, so a move that
// changes it puts it back (lightOn) when it's done.
//
// The cap sits on its back end (the "S", "C" and "c" rows at the bottom of its drawing). Its looks
// "nocap" (the cap off: it stands three rows lower, on its back end) and "capped" (the cap on its
// plug, like a nightcap) go with capProp, the cap on its own while it's off: flying, or held up as
// a parachute.

import { clockNow } from '../clock.js';
import { env, animate, lerp } from '../core.js';
import { pointOf } from '../companion.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';

const BLINK = 110;                   // ms on and off, blinking busy

export const blinkBusy = me => { me.pose.swap = () => ({ e: Math.floor(clockNow() / BLINK) % 2 ? 'E' : 'o' }); };
export const lightAs = (me, letter) => { me.pose.swap = { e: letter }; };
export const lightOn = me => { me.pose.swap = null; };

// Where its light is on screen: its "e" in the look it's in (front view; an outfit's own drawing).
export function lightAt(me) {
  const body = (me.look.design || me.design).body, art = body.variants?.[me.pose.variant]?.art || body.art;
  const r = art.findIndex(row => row.includes('e'));
  return pointOf(me, r < 0 ? [8, 5] : [art[r].indexOf('e'), r]);
}

// A soft glow around its light, in `color`, `level` (0..1) bright: drawn in front of it.
export function glowProp(me, color) {
  const glow = { kind: 'usbglow', owner: me, color, level: 0, drawFront() {
    if (glow.level <= 0 || me.alpha <= 0) return;
    const ctx = env.ctx, a = ctx.globalAlpha, q = lightAt(me), s = me.s;
    ctx.fillStyle = glow.color;
    ctx.globalAlpha = a * glow.level * 0.35;
    ctx.fillRect(Math.round(q.x - 1.5 * s), Math.round(q.y - 1.5 * s), 3 * s, 3 * s);
    ctx.globalAlpha = a * glow.level;
    ctx.fillRect(Math.round(q.x - s / 2), Math.round(q.y - s / 2), s, s);
    ctx.globalAlpha = a;
  } };
  props.add(glow);
  return glow;
}

// The cap on its own, in its colors: open end down (`up`: held up as a parachute, or on its way
// up onto its plug) or open end up (on its way back down onto its back end). (x, y) is the middle of
// its open end. `strings` ties it to the stick's shoulders with two thin strings (a parachute).
const CAP = ['.cccccccc.', 'CCCCCCCCCC', 'SSSSSSSSSS'];
const capPx = (up) => (up ? CAP : [...CAP].reverse()).flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 5, up ? r - CAP.length : r, '@' + ch]])));
const PX = { up: capPx(true), down: capPx(false) };
const STRING = '#ECEBF2';

export function capProp(me) {
  const cap = { kind: 'usbcap', owner: me, x: me.x, y: me.y, up: true, strings: false, shown: true, front: false, rot: 0 };
  const paint = now => {
    if (!cap.shown || me.alpha <= 0) return;
    const ctx = env.ctx, s = me.s;
    if (cap.strings) {
      // From the ends of its rim to the stick's shoulders.
      const v = me.pose.variant, top = v === 'nocap' || v === 'capped' ? 7 : 4;
      ctx.fillStyle = STRING;
      for (const [rim, body] of [[-5, 0], [4, 9]]) {
        const a = { x: cap.x + (rim + 0.5) * s, y: cap.y }, b = pointOf(me, [body, top]);
        const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (s * 0.6)));
        for (let i = 0; i <= n; i++) ctx.fillRect(Math.round(lerp(a.x, b.x, i / n) - s / 4), Math.round(lerp(a.y, b.y, i / n) - s / 4), Math.max(1, Math.round(s / 2)), Math.max(1, Math.round(s / 2)));
      }
    }
    if (cap.rot) {
      ctx.save(); ctx.translate(cap.x, cap.y - 2 * s); ctx.rotate(cap.rot); ctx.translate(-cap.x, -(cap.y - 2 * s));
      blit(cap.up ? PX.up : PX.down, cap.x, cap.y, s, now, me.look);
      ctx.restore();
    } else blit(cap.up ? PX.up : PX.down, cap.x, cap.y, s, now, me.look);
  };
  cap.draw = now => { if (!cap.front) paint(now); };
  cap.drawFront = now => { if (cap.front) paint(now); };
  props.add(cap);
  return cap;
}

// The cap's flight from where it is to (x, y) over ms, in an arc `high` screen pixels up, turning
// over on the way (its open end flips from up to down, or back).
export async function capArc(g, cap, to, ms, high, flip = false) {
  const x0 = cap.x, y0 = cap.y, up0 = cap.up;
  await animate(ms, g, t => {
    cap.x = lerp(x0, to.x, t);
    cap.y = lerp(y0, to.y, t) - 4 * high * t * (1 - t);
    cap.rot = flip ? Math.PI * 2 * t : 0;
    if (flip && t > 0.5) cap.up = !up0;
  });
  cap.rot = 0;
  cap.x = to.x; cap.y = to.y;
}

// A little click where the cap goes on.
export const click = (me, x, y) => { fx.burst(x, y, me.s, ['#FFFFFF', me.look.color('@C', 0, 0, 0)], 4, 4, 0, 200); fx.star(x + 4 * me.s, y - 2 * me.s, 300); };
