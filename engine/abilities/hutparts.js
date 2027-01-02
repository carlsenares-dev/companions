// The parts of the hut on chicken legs its moves share: smoke out of its chimney, the light in its
// window, and settling down on its folded legs like a hen. Not an ability itself.
//
// Its design marks the "chimney" ([col, row], in its body, its side view and the looks where it's
// somewhere else), draws it sitting as the front look "roost" and from behind as "back", and paints
// the window's light with the letters G, g and H (bright, warm, flaring).

import { env, animate, tick, rand, pick, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { cellPoint } from './heads.js';

export const SMOKE = ['#D9D2CB', '#C4BBB3', '#EDE8E2'];
export const DUST = ['#E9E2D8', '#D8CFC2'];
export const easeIn = t => t * t;

// Where its chimney opens on screen, in the look it has on.
export function chimneyOf(me) {
  const body = me.design.body, side = me.view === 'side' && body.side;
  return cellPoint(me, side ? side.chimney : body.variants[me.pose.variant]?.chimney || body.chimney);
}

// A puff out of its chimney: n bits of smoke, `power` how hard they come.
export function puff(me, { n = 3, colors = SMOKE, power = 1, drift = 0 } = {}) {
  if (drift) {
    const smoke = { kind: 'smoke', owner: me, alpha: 0, up: 0, drawFront() {
      const q = chimneyOf(me), s = me.s, ctx = env.ctx;
      const x = Math.round(q.x) + drift * Math.round(smoke.up / 3) * s, y = Math.round(q.y) - (2 + Math.round(smoke.up)) * s;
      ctx.fillStyle = colors[0];
      ctx.fillRect(x - s, y, 2 * s, s);
      ctx.fillStyle = colors[1];
      ctx.fillRect(x - s, y + s, 2 * s, s);
    } };
    props.add(smoke);
    return smoke;
  }
  const q = chimneyOf(me), s = me.s;
  for (let k = 0; k < n; k++) {
    fx.emit({ kind: 'square', x: q.x + rand(-0.8, 0.8) * s, y: q.y - rand(0, 1) * s, vx: rand(-2, 2) * power * s, vy: -rand(5, 9) * power * s,
      life: rand(700, 1200), size: rand(0.7, 1.4) * Math.sqrt(power), color: pick(colors), shrink: true, fade: 0.75, wobble: true });
  }
}

// The light in its window, as letters of its palette: pose.swap takes one (null: as drawn).
export const LIGHT = {
  low: { G: 'g', g: 'q', H: 'g' },
  ember: { G: 'q', g: 'Q', H: 'q' },
  out: { G: 'Q', g: 'n', H: 'Q' },
  flare: { G: 'H', g: 'G' },
};

// Its legs n rows long at once, the rest of it as it is.
export function legsTo(me, n) {
  me.shape = { ...me.shape, leg: n };
  me.target = { ...me.shape, view: me.view, face: me.face };
}

// Sitting on its folded legs, or up on them again, at once (its legs `leg` rows long).
function sitting(me, on, leg = 0) {
  const art = me.design.body.variants.roost.art, up = me.shapes.normal;
  me.pose.variant = on ? 'roost' : null;
  me.pose.legs = on ? 'none' : 'stand';
  me.view = 'front';
  me.shape = on ? { bw: art[0].length, bh: art.length, leg: 0 } : { ...up, leg };
  me.target = { ...me.shape, view: 'front', face: me.face };
}

// Down onto its folded legs, facing you, like a hen onto her eggs; and up again.
export async function settle(g, ms = 420) {
  const me = g.me, from = me.shape.leg;
  me.pose.sit = false;
  await animate(ms, g, t => legsTo(me, Math.max(1, Math.round(from + (1 - from) * easeIn(t)))));
  sitting(me, true);
  fx.burst(me.x, me.y - me.s, me.s, DUST, 7, 7, 8, 320);
}
export async function getUp(g, ms = 360) {
  const me = g.me, n = me.shapes.normal.leg;
  sitting(me, false, 1);
  await animate(ms, g, t => legsTo(me, Math.round(1 + (n - 1) * easeOut(t))));
  setShape(me, 'normal', 'front');
}

// Making itself comfortable: a wiggle from side to side.
export async function wiggle(g, ms = 600, amount = 0.07) {
  const me = g.me;
  me.rotAround = 'feet';
  try { await animate(ms, g, t => { me.rot = amount * Math.sin(t * Math.PI * 6) * (1 - t * 0.5); }); } finally { me.rot = 0; }
}

// Stepping from one foot to the other for ms, a pixel up with each step, whatever else it's doing.
export async function patterFeet(g, ms, every = 95) {
  const me = g.me, p = me.pose, t0 = clockNow();
  try {
    while (clockNow() - t0 < ms) {
      const k = Math.floor((clockNow() - t0) / every);
      p.legs = k % 2 ? 'walkA' : 'walkB';
      me.bob = k % 2 ? -me.s : 0;
      await tick(g);
    }
  } finally { p.legs = 'stand'; me.bob = 0; }
}

// Turning round on its feet, past its side: to show its back ('back') or its face ('front').
export async function turnRound(g, to, dir = 1) {
  const me = g.me;
  setShape(me, 'side', 'side', dir);
  await patterFeet(g, 330);
  me.pose.variant = to === 'back' ? 'back' : null;
  setShape(me, 'normal', 'front');
  await patterFeet(g, 330);
}
