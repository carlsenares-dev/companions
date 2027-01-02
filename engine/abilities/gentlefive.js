// A high five, a gentle one (Kapow). It has practised. It goes up to a friend, says so, takes aim with great care,
// and taps as softly as a mantis shrimp can. When the light has gone, the friend is over there. "Sorry!" The friend
// comes back, only not quite as near, and they do it from a distance.
//
// With nobody about it practises on a pebble. The pebble leaves on one side and comes back in on the other.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a turn, a
// squash). gently is the meeting with both run tokens (Kapow's first); pebbleProp and nextTo are for secretcolors.js, too.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, chance, isCurrent, easeOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { baseOf, travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, besideBy, sameSurface } from './company.js';
import { turnTo } from './jump.js';
import { shove } from './weapons.js';
import { strike } from './flashpunch.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;
const PEBBLE = ['.pp.', 'pllp', 'pppd', '.dd.'], GREY = { p: '#A9A7B4', l: '#CFCDD8', d: '#85838F' };

// A plain grey pebble lying at x, y (its foot); `tint(c, r, now)` can give its cells other colors.
export function pebbleProp(me, x, y) {
  const prop = { kind: 'pebble', owner: me, x, y, turn: 0, alpha: 1, tint: null, draw(now) {
    const ctx = env.ctx, s = me.s;
    ctx.save();
    ctx.globalAlpha *= prop.alpha;
    ctx.translate(Math.round(prop.x), Math.round(prop.y - 2 * s));
    if (prop.turn) ctx.rotate(prop.turn);
    for (const [r, row] of PEBBLE.entries()) for (const [c, k] of [...row].entries()) if (k !== '.') { ctx.fillStyle = prop.tint?.(c, r, now) || GREY[k]; ctx.fillRect((c - 2) * s, (r - 2) * s, s, s); }
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}
// It goes and stands beside a friend, near enough to reach. False if that's no longer possible.
export async function nextTo(g, F) {
  const me = g.me, spot = beside(F, Math.sign(me.x - F.x) || 1, me), more = (Math.abs(me.x - F.x) - besideBy(F, me)) / me.s;
  if (spot && (!sameSurface(me, F) || more > 3 || more < -2)) await travelTo(spot, g, sameSurface(me, F) ? 'walk' : undefined);
  return !!(me.anchor && F.anchor && sameSurface(me, F));
}
// The free friend nearest by, or null.
export const friendNear = (me, suits = () => true) => cast.filter(o => free(me, o) && suits(o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
  .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] || null;

export async function gently([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, q = F.pose;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const at = (o, x) => { o.pose.eyes = x < o.x ? 'left' : 'right'; };
  try {
    if (!(await nextTo(g, F))) return;
    const dir = Math.sign(F.x - me.x) || 1;
    turnTo(me, dir);
    at(F, me.x); at(me, F.x);
    await say(g, 'High five! Gently!', 1000);
    // The friend's all for it.
    pulse(F, 'squash');
    await wait(320, gF);
    // Very carefully...
    p.variant = 'cock';
    await wait(520, g);
    p.variant = 'tap';
    await wait(420, g);
    p.variant = 'cock';
    await wait(320, g);
    p.variant = 'tap';
    await wait(560, g);
    // ...there.
    const hit = { x: F.x - dir * (F.shape.bw / 2 - 1) * F.s, y: me.y - 6 * me.s };
    F.rotAround = 'center';
    q.eyes = 'wide';
    const off = shove(gF, F.x + dir * 26 * F.s, 620, easeOut, t => { F.rot = dir * 2 * Math.PI * easeOut(t); F.jump = 9 * F.s * 4 * t * (1 - t); });
    off.catch(() => {});
    await strike(g, hit);
    turnTo(me, dir);
    p.eyes = 'center';
    await off;
    F.rot = 0; F.rotAround = 'feet'; F.jump = 0;
    pulse(F, 'squash');
    if (F.bbox) for (let i = 0; i < 3; i++) fx.star(F.x + (i - 1) * 5 * F.s, F.bbox.t - 2 * F.s, 520 + i * 120);
    await wait(420, g);
    await say(g, 'Sorry!', 800);
    q.eyes = 'closed'; await wait(180, gF);
    at(F, me.x); await wait(420, gF);
    // Back again, a good bit of the way. That's near enough.
    const base = baseOf(F.anchor), geo = base.geom();
    if (!geo) return;
    const x = me.x + dir * (F.shape.bw / 2 + 17) * me.s;
    if (Math.abs(F.x - x) > 3 * me.s && Math.sign(F.x - x) === dir) await travelTo({ ledge: base, dx: x - geo.x1, rest: 'stand' }, gF, 'walk');
    at(F, me.x);
    // From here, then.
    p.variant = 'tap'; pulse(F, 'stretch');
    await wait(260, g);
    if (F.bbox) fx.heart((me.x + F.x) / 2, me.y - 9 * me.s, me.s);
    p.variant = null;
    await wait(700, g);
  } finally {
    if (isCurrent(g)) Object.assign(p, { variant: null, eyes: 'center' });
    if (isCurrent(gF)) { Object.assign(F, { rot: 0, rotAround: 'feet', jump: 0 }); q.eyes = 'center'; }
  }
  setShape(me, 'normal', 'front');
  await wait(200, g);
}

// On a pebble: off it goes, and round.
async function practise(g) {
  const me = g.me, p = me.pose, s = me.s, geo = baseOf(me.anchor).geom();
  if (!geo) return;
  const room = x => x > Math.max(geo.x1, 0) + 3 * s && x < Math.min(geo.x2, env.W) - 3 * s;
  const dir = [1, -1].find(k => room(me.x + k * 12 * s)) || 1;
  let pebble = null;
  try {
    turnTo(me, dir);
    pebble = pebbleProp(me, me.x + dir * 12 * s, me.y);
    await animate(260, g, t => { pebble.alpha = t; });
    p.eyes = dir > 0 ? 'right' : 'left';
    await say(g, 'Gently...', 800);
    p.variant = 'cock'; await wait(420, g);
    p.variant = 'tap'; await wait(520, g);
    const y = me.y, far = Math.max(60 * s, dir > 0 ? env.W - pebble.x + 6 * s : pebble.x + 6 * s), x0 = pebble.x;
    const blow = strike(g, { x: x0 - dir * s, y: y - 2 * s }, 0.8);
    blow.catch(() => {});
    await animate(clamp(far / (260 * s), 0.16, 0.5) * 1000, g, t => { pebble.x = x0 + dir * far * t; pebble.turn = dir * t * 14; });
    await blow;
    pebble.alpha = 0;
    turnTo(me, dir);
    // Where's it gone? One eye looks here, the other there.
    p.eyes = 'center';
    await wait(1300, g);
    // In again on the other side, and bump.
    const from = dir > 0 ? Math.min(-6 * s, me.x - 60 * s) : Math.max(env.W + 6 * s, me.x + 60 * s), to = me.x - dir * 10 * s;
    pebble.alpha = 1;
    await animate(clamp(Math.abs(to - from) / (170 * s), 0.35, 1.1) * 1000, g, t => { pebble.x = lerp(from, to, t); pebble.y = me.y - 5 * s - 5 * s * Math.sin(t * Math.PI); pebble.turn = dir * t * 16; });
    fx.star(pebble.x, pebble.y, 420);
    p.eyes = 'wide';
    const hy = pebble.y;
    await animate(420, g, t => { me.rot = dir * 0.12 * Math.sin(Math.PI * t); pebble.x = to - dir * 5 * s * t; pebble.y = lerp(hy, me.y, t * t); });
    me.rot = 0;
    p.eyes = 'center';
    turnTo(me, -dir);
    await wait(900, g);
    await animate(300, g, t => { pebble.alpha = 1 - t; });
  } finally {
    if (pebble) props.delete(pebble);
    Object.assign(p, { variant: null, eyes: 'center' });
    me.rot = 0;
  }
  setShape(me, 'normal', 'front');
  await wait(220, g);
}

export default {
  label: 'High five',
  size: 'big',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.fiveAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? friendNear(me) : null;
    if (friend && hooks.playWith?.(me, [friend], gently)) { me.fiveAt = clockNow(); return; }   // together from here
    await practise(g);
  },
};
