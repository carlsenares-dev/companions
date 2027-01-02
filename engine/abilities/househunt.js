// House-hunting, as hermit crabs do all their lives (Lodger): it climbs out of the home it has, quite
// bare and rather shy about it, and tries on what turns up. A bottle cap is too small, a jam jar has
// no privacy, an ice cream cone melts, and somebody already lives in that one. Then there's one that
// fits: a knock on the wall, in it goes, a wriggle, and it's home. It keeps that one until the next
// time. Now and then it finds a golden shell.
//
// Where there's no room to look around it ducks into its home and comes up in another.

import { clockNow } from '../clock.js';
import { may, env, wait, animate, chance, lerp, rand, pick, easeOut, easeInOut, readable } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { drawText, textWidth } from '../pixelfont.js';
import { bubbleOf, spoken, saying } from '../speech.js';
import { standHere, happyHop } from '../acts.js';
import * as fx from '../particles.js';
import { HOMES, TREASURE, HOME_H, homeOf, moveInto, goIn, comeOut, rockHome, rollDice, homePx, homeProp, dropIn, vanish, roomOf, hopOver, dust } from './homes.js';

const KEEPS = 4 * 60000;            // how long it keeps a home before it looks for another (ms)
const RARE = 0.08;                  // how often the find is a golden shell
const APART = 18;                   // from one place to the next, its pixels
const GLINT = ['#FFF6D6', '#FFE48A', '#F2BE3A'];

// ---------- what doesn't fit ----------
const enamel = { R: '#E8574E', r: '#B93C37', W: '#FFE9DF', L: '#FF9680', d: '#872637' };
export const CAP = sprite(`
.rRRRRRRr.
rRRWWWWRRr
rRRRRRRRRr
r.r.rr.r.r
`, enamel, -5, -4);
const crown = sprite(`
...R.R...
.rLRLRLr.
.LLWRRRr.
RLWRRRWRR
.rRRWWRr.
RRWWRRRrr
.rRRRRRr.
..rdrdr..
..R.R.R..
`, enamel, -4, -9);
const lining = sprite(`
...R.R...
.rSSSSSr.
.DDCCCDD.
rSCCCCCSr
.DCCCCCD.
rSCCCCCSr
.DSCCCSD.
..DSDSD..
..R.R.R..
`, { ...enamel, S: '#EBF6FC', D: '#7094B0', C: '#AECEDE' }, -4, -9);

export function capPixels(view = 'side') {
  return view === 'top' ? crown : view === 'inside' ? lining : CAP;
}

const JAR = sprite(`
...CCCCCCC...
..CcCcCcCcC..
..gGGGGGGGg..
.gGw......Gg.
.Gw........G.
.Gw........G.
.G.........G.
.G.........G.
.G.........G.
.G.........G.
.G........wG.
.G........wG.
.Gg......ggG.
..GGGGGGGGG..
`, { C: '#E8574E', c: '#F6EAD0', G: '#A9CFE0D0', g: '#A9CFE080', w: '#FFFFFFE0' }, -6, -14);
const CONE = sprite(`
.....w.....
....wWw....
....WwW....
...wWWWw...
...WwWwW...
..wWWwWWw..
..WwWWWwW..
.PPPPPPPPP.
PPLPPPPPPPP
PPPPpPPPpPP
`, { W: '#EDB66B', w: '#CF9147', P: '#F8A9C4', L: '#FFDCE8', p: '#E486A8' }, -5, -10);
const PINK = ['#F8A9C4', '#E486A8', '#FFDCE8'];
const TAKEN = { S: '#B79BD9', L: '#DCCBF0', s: '#8D70B5', t: '#F6EAD0', D: '#2E2433' };   // somebody else's shell

const lookBoth = async (g, ms = 260) => { for (const e of ['left', 'right', 'center']) { g.me.pose.eyes = e; await wait(ms, g); } };

// A bottle cap: it puts it on, looks up at it, and off it slides and rolls away.
async function tooSmall(g, x) {
  const me = g.me, s = me.s, p = me.pose, dir = Math.sign(x - me.x) || 1;
  const cap = homeProp(me, 'cap', x, me.y, { front: true, px: CAP });
  const onHead = () => me.y - (me.shapes.normal.leg + 7.5) * s;
  try {
    await dropIn(g, cap);
    p.eyes = dir > 0 ? 'right' : 'left';
    await wait(300, g);
    const x0 = cap.x, y0 = cap.y;
    p.armL = p.armR = 'up';
    await animate(380, g, t => { cap.x = lerp(x0, me.x, t); cap.y = lerp(y0, onHead(), t) - 12 * s * t * (1 - t) * 4 * 0.4; cap.rot = -dir * Math.PI * 2 * t; });
    cap.rot = 0;
    p.armL = p.armR = 'side';
    pulse(me, 'squash');
    p.eyes = 'up';
    await wait(850, g);
    // It tips, slides off, and rolls away on its rim.
    await animate(320, g, t => { cap.rot = dir * 0.5 * t; cap.x = me.x + dir * 3 * s * t; });
    p.eyes = dir > 0 ? 'right' : 'left';
    const x1 = cap.x, y1 = cap.y;
    await animate(260, g, t => { cap.x = x1 + dir * 5 * s * t; cap.y = lerp(y1, me.y, t * t); cap.rot = dir * (0.5 + t); });
    await animate(700, g, t => { cap.x = x1 + dir * (5 + 16 * easeOut(t)) * s; cap.rot = dir * (1.5 + 5 * easeOut(t)); cap.alpha = t < 0.7 ? 1 : (1 - t) / 0.3; });
  } finally { props.delete(cap); }
}

// A jam jar: roomy, light... and everybody can see in.
async function noPrivacy(g, x) {
  const me = g.me, s = me.s, p = me.pose;
  const jar = homeProp(me, 'jar', x, me.y, { front: true, px: JAR });
  try {
    await dropIn(g, jar);
    const x0 = jar.x;
    await animate(420, g, t => { jar.x = lerp(x0, me.x, easeInOut(t)); jar.y = me.y - 23 * s * 4 * t * (1 - t) * 0.9; });
    dust(me);
    pulse(me, 'squash');
    p.eyes = 'closed';
    await wait(650, g);
    // Oh. Everybody.
    p.eyes = 'wide';
    await wait(420, g);
    await lookBoth(g, 240);
    p.eyes = 'closed';
    for (const side of [-1, 1]) for (let k = 0; k < 2; k++) fx.emit({ kind: 'square', x: me.x + side * (3 + k) * s, y: me.y - 4 * s, life: 700, size: 0.9, color: '#FF6F7C', fade: 0.8 });
    await rockHome(g, 420, { amount: 0.05, times: 3 });
    const y0 = jar.y;
    await animate(320, g, t => { jar.y = y0 - 19 * s * easeOut(t); jar.alpha = 1 - t * t; });
    p.eyes = 'center';
  } finally { props.delete(jar); }
}

// An ice cream cone, very nearly a shell. Cold, though, and it doesn't last.
async function melts(g, x) {
  const me = g.me, s = me.s, p = me.pose;
  const cone = homeProp(me, 'cone', x, me.y, { front: true, px: CONE });
  const onBack = () => me.y - (me.shapes.normal.leg + 7) * s;
  const drip = () => fx.emit({ kind: 'square', x: cone.x + rand(-5, 5) * s, y: cone.y, vy: 6 * s, g: 40 * s, life: 420, size: rand(0.8, 1.2), color: pick(PINK), fade: 1 });
  try {
    await dropIn(g, cone);
    const x0 = cone.x, y0 = cone.y;
    await animate(420, g, t => { cone.x = lerp(x0, me.x, easeInOut(t)); cone.y = lerp(y0, onBack(), t) - 14 * s * 4 * t * (1 - t) * 0.6; });
    pulse(me, 'squash');
    p.eyes = 'up';
    await wait(520, g);
    p.eyes = 'closed';                                     // brr
    const cold = rockHome(g, 900, { amount: 0.035, times: 9 });
    cold.catch(() => {});
    let next = 0;
    const y1 = cone.y;
    await animate(1500, g, t => {
      if (clockNow() > next) { next = clockNow() + 120; drip(); }
      cone.y = y1 + 5 * s * t * t;                          // sinking down over its face
      if (t > 0.45) p.eyes = 'wide';
    });
    fx.burst(me.x, me.y - 5 * s, s, PINK, 16, 11, 60, 620);
    props.delete(cone);
    // A shake, like a wet dog, and a puddle that dries.
    for (const k of [-1, 0, 1]) fx.emit({ kind: 'sprite', art: [[-2, 0, PINK[0]], [-1, 0, PINK[0]], [0, 0, PINK[2]], [1, 0, PINK[0]], [2, 0, PINK[1]]], x: me.x + k * 4 * s, y: me.y - s, life: 2400, scale: s, fade: 0.8 });
    p.eyes = 'closed';
    await rockHome(g, 480, { amount: 0.09, times: 5 });
    p.eyes = 'center';
  } finally { props.delete(cone); }
}

// Somebody's in: it knocks, two eyes come up out of the top, and the shell walks off, offended.
async function occupied(g, x) {
  const me = g.me, s = me.s, p = me.pose, dir = Math.sign(x - me.x) || 1;
  const mine = homePx(me, HOMES[0]).flatMap(([c, r, t]) => (TAKEN[t[1]] ? [[c, r, TAKEN[t[1]]]] : []));
  const other = { kind: 'home', owner: me, x, y: me.y, s, alpha: 1, up: 0, look: 0, step: 0, shut: false, drawFront(now) {
    const X = other.x, Y = other.y - (other.step % 2 ? s : 0);
    const at = (c, r, w, h, color) => { env.ctx.fillStyle = color; env.ctx.fillRect(Math.round(X + c * s), Math.round(Y + r * s), Math.round(w * s), Math.round(h * s)); };
    if (other.step) for (const c of [-4, -1, 2, 4]) at(c + (other.step % 2 ? 0.5 : -0.5), -1, 1, 1 + (other.step % 2), '#8D70B5');
    if (other.up > 0) for (const c of [-3, 1]) {                      // the eyes on their stalks
      const top = -HOME_H - 5 * other.up + 1;
      at(c + 0.5, top + 2, 1, 5, '#DCCBF0');
      at(c, top, 2, 3, other.shut ? '#DCCBF0' : '#1A1A1A');
      if (other.shut) at(c, top + 1, 2, 1, '#1A1A1A'); else at(c + other.look, top, 1, 1, '#FFFFFF');
      at(c - 0.5, top - 1, 3, 1, '#8D70B5');                           // a frown
    }
    blit(mine, X, Y - (other.step ? s : 0), s, now, null);
  } };
  props.add(other);
  let bubble = null;
  try {
    await dropIn(g, other);
    p.eyes = dir > 0 ? 'right' : 'left';
    await hopOver(g, x - dir * 13 * s);
    await knock(g, dir);
    await animate(180, g, t => { other.up = easeOut(t); });
    p.eyes = 'wide';
    pulse(me, 'stretch');
    other.look = dir > 0 ? 0 : 1;
    bubble = bubbleOf({ alpha: 1, get bbox() { return { l: other.x - 5 * s, r: other.x + 5 * s, t: other.y - 15 * s, b: other.y }; } }, saying('Occupied!'));
    bubble.owner = me; bubble.alpha = 1;
    props.add(bubble);
    await wait(1050, g);
    other.shut = true; await wait(130, g); other.shut = false;
    await wait(250, g);
    props.delete(bubble);
    // Off it goes, eyes down.
    await animate(140, g, t => { other.up = 1 - t; });
    const x0 = other.x;
    await animate(1100, g, t => { other.x = x0 + dir * 20 * s * t; other.step = 1 + Math.floor(t * 12); other.alpha = t < 0.7 ? 1 : (1 - t) / 0.3; });
    p.eyes = 'center';
  } finally { props.delete(other); if (bubble) props.delete(bubble); }
}

// A knock on the wall with the big claw (the little one on its other side).
export async function knock(g, dir) {
  const me = g.me, s = me.s, arm = dir > 0 ? 'armR' : 'armL';
  for (let k = 0; k < 2; k++) {
    me.pose[arm] = 1.5;
    await wait(110, g);
    for (const a of [-0.5, 0, 0.5]) fx.emit({ kind: 'square', x: me.x + dir * 10 * s, y: me.y - 5 * s, vx: dir * Math.cos(a) * 12 * s, vy: (Math.sin(a) - 0.4) * 12 * s, life: 190, size: 0.5, color: '#FFFFFF', fade: 1 });
    me.pose[arm] = 0.7;
    await wait(130, g);
  }
  me.pose[arm] = 'side';
}

// ---------- moving ----------
// The sign beside a home it has left. It hangs askew, as they do.
function toLet(me, x, y) {
  const u = Math.max(1, Math.round(readable(me.s) * 0.5)), text = spoken('To let').toUpperCase(), w = textWidth(text) + 4, h = 9;
  const sign = { kind: 'sign', owner: me, x, y, k: 0, drawFront() {
    const ctx = env.ctx, box = (c, r, cw, ch, color) => { ctx.fillStyle = color; ctx.fillRect(c * u, r * u, cw * u, ch * u); };
    ctx.save();
    ctx.translate(Math.round(sign.x), Math.round(sign.y)); ctx.scale(sign.k, sign.k);
    box(-1, -8, 2, 8, '#9A6B3E');
    ctx.translate(0, -8 * u); ctx.rotate(-0.06);
    const L = -Math.round(w / 2);
    box(L, -h, w, h, '#9A6B3E'); box(L + 1, -h + 1, w - 2, h - 2, '#FFF6E2');
    drawText(ctx, text, (L + 2) * u, (-h + 2) * u, u, '#C2453F');
    ctx.restore();
  } };
  props.add(sign);
  return sign;
}

// Out of its home and to `x`, leaving it where it stood. Returns the empty home.
export async function moveOut(g, x) {
  const me = g.me, old = homeOf(me);
  const left = homeProp(me, old, me.x, me.y);
  me.pose.form = 'bare';
  await hopOver(g, x);
  return left;
}

// Into a home that stands beside it (`o`): up and over it goes, and down on its back.
export async function moveIn(g, o) {
  const me = g.me, s = me.s, p = me.pose;
  props.delete(o);
  const fresh = homeProp(me, o.home, o.x, o.y, { front: true });
  try {
    pulse(me, 'squash');
    await wait(120, g);
    const x0 = fresh.x, y0 = fresh.y, side = Math.sign(x0 - me.x) || 1, on = me.y - (me.shapes.normal.leg + 4) * s;
    p.armL = p.armR = 'up'; p.eyes = 'up';
    await animate(520, g, t => {
      const k = easeInOut(t);
      fresh.x = lerp(x0, me.x, k); fresh.y = lerp(y0, on, k) - 17 * s * 4 * t * (1 - t) * 0.7;
      fresh.rot = -side * Math.PI * 2 * k;
    });
  } finally { props.delete(fresh); }
  moveInto(me, o.home);
  if (o.home === 'dice') rollDice(me);
  p.armL = p.armR = 'side'; p.eyes = 'closed';
  pulse(me, 'squash');
  dust(me);
  await rockHome(g, 620, { amount: 0.08, times: 3 });       // a wriggle, till it sits right
}

// The next home: another than the one it has, now and then the golden one.
export const nextHome = me => (homeOf(me) !== TREASURE && chance(RARE) ? TREASURE : pick(HOMES.filter(h => h !== homeOf(me))));

const REJECTS = { cap: tooSmall, jar: noPrivacy, cone: melts, taken: occupied };

// No room to look around: it goes in, there's a rumble, and out it comes in another one.
async function swapInside(g, next) {
  const me = g.me;
  await goIn(g);
  await rockHome(g, 500, { amount: 0.1, times: 5 });
  fx.puff(me.x, me.y - 5 * me.s, me.s);
  moveInto(me, next);
  await comeOut(g, { peek: 500 });
}

// What turns up first: one that isn't it, or two.
function somethingElse() {
  const all = Object.keys(REJECTS), one = pick(all);
  return chance(0.4) ? [one, pick(all.filter(k => k !== one))] : [one];
}

// The hunt: out of its home, past the ones that aren't it (`first`, by name), and into `next`.
export async function hunt(g, { next = nextHome(g.me), first = somethingElse() } = {}) {
  const me = g.me, p = me.pose, s = me.s, old = homeOf(me);
  standHere(me);
  setShape(me, 'normal', 'front');
  const room = roomOf(me);
  if (!room) return;
  const dir = room.hi - me.x > me.x - room.lo ? 1 : -1, end = dir > 0 ? room.hi : room.lo;
  if (Math.abs(end - me.x) < 2 * APART * s || !may(g, 'big')) { await swapInside(g, next); me.movedAt = clockNow(); return; }
  let left = null, sign = null, find = null;
  try {
    // It looks its old home up and down, and out it climbs. Don't look!
    p.eyes = 'up';
    await wait(500, g);
    const x0 = me.x;
    left = await moveOut(g, x0 + dir * APART * s);
    p.eyes = 'wide';
    await lookBoth(g, 200);
    sign = toLet(me, x0 - dir * 5 * s, me.y);
    await animate(200, g, t => { sign.k = easeOut(t); });
    for (const kind of first) {
      await REJECTS[kind](g, me.x + dir * Math.min(APART * s, Math.abs(end - me.x) + 6 * s));
      await wait(250, g);
    }
    // This one is it.
    const side = Math.abs(end - me.x) > 13 * s ? dir : -dir;
    find = homeProp(me, next, me.x + side * 13 * s, me.y);
    await dropIn(g, find);
    p.eyes = side > 0 ? 'right' : 'left';
    if (next === TREASURE) fx.burst(find.x, find.y - 5 * s, s, GLINT, 14, 12, 10, 700);
    fx.star(find.x - 3 * s, find.y - 8 * s, 600);
    await wait(450, g);
    await knock(g, side);
    await wait(200, g);
    await moveIn(g, find);
    find = null;
    me.movedAt = clockNow();
    Object.assign(p, { eyes: 'center', armR: 'up' });
    fx.heart(me.x, me.y - 17 * s, s);
    if (next === TREASURE) for (let k = 0; k < 5; k++) fx.star(me.x + rand(-7, 7) * s, me.y - rand(5, 15) * s, rand(400, 900));
    await happyHop(g, 2);
    p.armR = 'side';
    // Somebody took the old one.
    await animate(160, g, t => { sign.k = 1 - t; });
    vanish(me, left);
    await wait(400, g);
  } finally {
    for (const o of [left, sign, find]) if (o) props.delete(o);
    if (p.form === 'bare') moveInto(me, old);
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
    me.rot = 0;
  }
}

export default {
  label: 'Tries houses',
  size: 'small',
  async idle(g) {
    const me = g.me;
    me.movedAt ??= clockNow() - KEEPS * 0.6;
    if (!me.anchor || (me.idle && clockNow() - me.movedAt < KEEPS)) return;
    await hunt(g);
  },
};
