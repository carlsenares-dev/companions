// Sending out the little ones (Clawd). It wants a star, and shows its three little ones a picture of one. They
// salute, and off they run. The first comes back with a starfish. The second with a fried egg. The third is gone
// for a long time. And then a friend who was standing about comes along over the ground, held up high by one very
// small Clawd. That's it! That's exactly what it wanted.
//
// With nobody about the third one brings a fourth little one, and nobody knows that one. It stays until the end,
// waves, and goes its own way.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has. sentOut() is
// the scene with its own run token first, then the friend's.

import { clockNow } from '../clock.js';
import { env, wait, animate, clamp, lerp, chance, isCurrent, still } from '../core.js';
import { cast, setShape, spotPoint, pulse } from '../companion.js';
import { baseOf, arrive } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { sprite, blit } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface, beside, besideBy } from './company.js';
import { popIn } from './badge.js';
import { drawTiny, tinyUnit, TINY } from './crabparts.js';
import { asLongAs, holding, placeOn } from './footing.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 110;                // how far they go for one (its pixels)
const CARRY = 9;                 // ...and at least so far they carry them
const FAR = 26;                  // how far they run when nobody is there

const art = (rows, ink) => { const list = rows.trim().split('\n'); return sprite(rows, ink, -(list[0].length >> 1), -list.length); };
const STAR = art(`
....y....
....y....
...yYy...
yyyyYyyyy
.yyYYyyy.
..yyyyy..
..yyyyy..
.yyy.yyy.
.y.....y.
`, { y: '#F5BE2E', Y: '#FFE48A' });
const STARFISH = art(`
....p....
...pPp...
...pdp...
pppKpKppp
.pPpppPp.
..pdpdp..
..ppPpp..
.pdp.pdp.
.p.....p.
`, { p: '#EE6C8A', P: '#F9A8B8', d: '#C9486A', K: '#33202A' });
const EGG = art(`
...eeee....
.eeeyyyeee.
eeeyYyyyeee
eeeyyyyyee.
.eeeyyyeeee
...eeeeeee.
.....eee...
`, { e: '#FFFFFF', y: '#F6B22C', Y: '#FFE08A' });

// What the one that nobody knows has on its head: a sprout.
const SPROUT = [[0, 0, '#4E9A4A'], [0, -1, '#4E9A4A'], [-1, -2, '#7CC66A'], [-2, -2, '#7CC66A'], [1, -2, '#5DB055'], [2, -3, '#5DB055'], [1, -3, '#7CC66A']];

// The picture of what it wants, on a little card over its head.
function wish(me) {
  const card = { kind: 'wish', owner: me, k: 0, alpha: 1, drawFront(now) {
    const b = me.bbox;
    if (!b || card.k <= 0) return;
    const ctx = env.ctx, u = Math.max(1, Math.round(env.S * 0.5)), w = 15, h = 13, over = b.t - (h + 5) * u >= 2;
    const x = Math.round(clamp((b.l + b.r) / 2, (w / 2) * u + 2, env.W - (w / 2) * u - 2)), y = Math.round(over ? b.t - 4 * u : b.t + h * u);
    ctx.save();
    ctx.translate(x, y); ctx.scale(card.k, card.k);
    const box = (c, r, cw, ch, fill) => { ctx.fillStyle = fill; ctx.fillRect(c * u, r * u, cw * u, ch * u); };
    box(-7, -h, w - 1, h, '#8F857A'); box(-8, -h + 1, w + 1, h - 2, '#8F857A'); box(-7, -h + 1, w - 1, h - 2, '#FFFDF7');
    if (over) { box(-1, 1, 2, 1, '#8F857A'); box(0, 3, 1, 1, '#8F857A'); }
    blit(STAR, 0, -2 * u, u, now, null);
    ctx.restore();
  } };
  props.add(card);
  return card;
}

// The little ones on its surface: each { dx (from the surface's left end), face, legs, armL, armR, eyes, up (its jump),
// alpha, behind (drawn behind everyone), holds (a drawing, or a little one, over its head) }.
function littleOnes(me) {
  const base = baseOf(me.anchor), list = [];
  const sprout = (x, y, alpha) => { const u = tinyUnit(me), ctx = env.ctx, a = ctx.globalAlpha; ctx.globalAlpha = a * alpha; blit(SPROUT, x, y - (TINY.bh + TINY.leg + 1) * u, u, 0, null); ctx.globalAlpha = a; };
  const paint = behind => now => {
    const q = base.geom();
    if (!q) return;
    const u = tinyUnit(me), ctx = env.ctx;
    for (const k of list) {
      if (k.behind !== behind || k.alpha <= 0) continue;
      const x = Math.round(q.x1 + k.dx), y = Math.round(q.y - k.up);
      drawTiny(me, now, { ...k, x, y, s: u });
      const top = y - (TINY.bh + TINY.leg + 1) * u;
      if (Array.isArray(k.holds)) { const a = ctx.globalAlpha; ctx.globalAlpha = a * k.alpha; blit(k.holds, x, top, u, now, null); ctx.globalAlpha = a; }
      else if (k.holds) { drawTiny(me, now, { ...k.holds, x, y: top, s: u, alpha: k.alpha }); sprout(x, top, k.alpha); }
      if (k.sprout) sprout(x, y, k.alpha);
    }
  };
  const prop = { kind: 'littleOnes', owner: me, alpha: 1, draw: paint(true), drawFront: paint(false), list, base };
  props.add(prop);
  prop.add = (x, more) => { const k = { dx: x - base.geom().x1, face: 1, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', up: 0, alpha: 1, behind: false, holds: null, ...more }; list.push(k); return k; };
  return prop;
}

export async function sentOut([g, gF]) {
  const me = g.me, p = me.pose, F = gF?.me, fp = F?.pose;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  if (F) { standHere(F); setShape(F, 'normal', 'front'); }
  const small = littleOnes(me), card = wish(me), geo = () => small.base.geom(), s = me.s;
  // The way to the friend, else to where there's more room.
  const q0 = geo(), side = F ? Math.sign(F.x - me.x) || 1 : q0.x2 - me.x > me.x - q0.x1 ? 1 : -1;
  const onto = x => { const q = geo() || q0; return clamp(x, q.x1 + 3 * s, q.x2 - 3 * s) - q.x1; };
  // One runs to x, on its quick little legs.
  const run = async (k, x, ms, fn = () => {}) => {
    const from = k.dx, to = onto(x);
    k.eyes = to > from ? 'right' : 'left';
    await animate(ms, g, t => {
      k.dx = lerp(from, to, t);
      k.legs = Math.floor(t * ms / 70) % 2 ? 'walkA' : 'walkB';
      k.up = Math.floor(t * ms / 70) % 2 ? tinyUnit(me) : 0;
      fn(t);
    });
    k.legs = 'stand'; k.up = 0; k.eyes = 'center';
  };
  const hop = (k, high = 4, ms = 260) => animate(ms, g, t => { k.up = 4 * high * tinyUnit(me) * t * (1 - t); }).then(() => { k.up = 0; });
  // Off to one side, and out of sight there; and back from there with something, to its place.
  const away = dir => me.x + dir * FAR * s;
  const goOff = (k, dir, ms) => run(k, away(dir), ms, t => { k.alpha = clamp((1 - t) / 0.25, 0, 1); });
  const bring = async (k, dir, holds, x, ms) => {
    k.holds = holds; k.armL = k.armR = 'up'; k.dx = onto(away(dir));
    await run(k, x, ms, t => { k.alpha = clamp(t / 0.2, 0, 1); });
    await hop(k);
  };
  const putAway = () => animate(120, g, t => { card.k = 1 - t; });
  let carried = null;                                       // (whether it still has the friend)
  try {
    p.eyes = 'up';
    await animate(220, g, t => { card.k = popIn(t); });
    await wait(420, g);
    // Out from behind it they come, line up and look at the picture.
    const kids = [-1, 0, 1].map(i => small.add(me.x + i * 2 * s, { behind: true }));
    const [one, two, three] = kids, there = side > 0 ? 'right' : 'left', other = side > 0 ? 'left' : 'right';
    p.eyes = there;
    await Promise.all(kids.map(async (k, i) => {
      await run(k, me.x + side * (11 + 6.5 * i) * s, 380 + 60 * i);
      k.behind = false;
    }));
    for (const k of kids) k.eyes = 'up';
    p.eyes = 'up'; p[side > 0 ? 'armR' : 'armL'] = 'up';
    await wait(620, g);
    // Yes, sir! And off.
    for (const k of kids) { k.eyes = 'center'; k.armR = 'head'; }
    p.eyes = there; p.armL = p.armR = 'side';
    await wait(480, g);
    for (const k of kids) k.armR = 'side';
    const seek = F ? async () => { await run(three, F.x - side * 9 * F.s, 560); three.behind = true; await run(three, F.x, 200); } : () => goOff(three, side, 560);
    await Promise.all([goOff(one, -side, 760), goOff(two, side, 620), seek()]);
    p.eyes = other;
    await wait(320, g);
    // A starfish. Well, nearly.
    await bring(one, -side, STARFISH, me.x - side * 11 * s, 620);
    p.eyes = 'up'; await wait(400, g);
    p.eyes = other; await wait(400, g);
    // A fried egg.
    p.eyes = there;
    await bring(two, side, EGG, me.x + side * 11 * s, 620);
    await wait(280, g);
    p.eyes = 'wide'; await wait(520, g);
    await run(two, me.x - side * 20 * s, 420);               // (it makes room)
    p.eyes = 'center'; await wait(420, g);
    p.eyes = there; await wait(F ? 420 : 320, g);
    if (F) {
      still(gF);
      const spot = beside(me, side, F), lift = () => (TINY.bh + TINY.leg) * tinyUnit(me);
      const stood = placeOn(baseOf(F.anchor), F.x, F.y);
      const goal = () => spotPoint(F, spot)?.x ?? F.x;
      // Up goes the friend, and there's somebody very small under there.
      F.moving = true; F.dest = spot; F.anchor = null;
      carried = holding(F, me);
      const k = three, [g2] = asLongAs([g], carried);
      Object.assign(k, { behind: false, armL: 'up', armR: 'up' });
      const under = () => { const q = geo(); if (q) k.dx = F.x - q.x1; };
      fp.eyes = 'wide'; fp.legs = 'spread'; fp.armL = fp.armR = 'up';
      await animate(300, g2, t => { F.x = stood().x; F.y = stood().y - lift() * t; under(); });
      const ms = clamp(Math.abs(goal() - stood().x) / s * 30, 900, 2600);
      await animate(ms, g2, t => {
        const beat = Math.floor(t * ms / 90) % 2;
        F.x = lerp(stood().x, goal(), t); F.y = stood().y - lift(); F.jump = beat * tinyUnit(me);
        F.rot = 0.035 * Math.sin(t * ms / 110);
        fp.eyes = t < 0.25 ? 'wide' : t < 0.6 ? 'down' : goal() > stood().x ? 'right' : 'left';
        under(); k.legs = beat ? 'walkA' : 'walkB';
      });
      F.rot = 0; F.jump = 0; k.legs = 'stand';
      await run(k, me.x + side * besideBy(me, F) - side * 8 * F.s, 180, () => { if (carried()) { F.x = goal(); F.y = stood().y - lift(); } });
      await animate(150, g2, t => { F.x = goal(); F.y = stood().y - lift() * (1 - t * t); });
      arrive(F, spot);
      carried = null;
      Object.assign(fp, { legs: 'stand', armL: 'side', armR: 'side', eyes: other });
      pulse(F, 'squash');
      k.armR = 'up'; k.armL = 'side';
      await hop(k);
    } else {
      await bring(three, side, { armL: 'up', armR: 'up' }, me.x + side * 12 * s, 800);
    }
    // The picture. This one. The picture.
    p.eyes = 'up'; await wait(440, g);
    p.eyes = there; await wait(440, g);
    if (F) {
      p.eyes = 'wide'; p.armL = p.armR = 'up';
      for (const k of kids) hop(k, 5, 300).catch(() => {});
      fx.heart((me.x + F.x) / 2, me.y - 9 * s, s);
      await Promise.all([putAway(), say(g, 'That\'s it!', 1000), happyHop(g, 2), (async () => { await wait(300, gF); fp.eyes = 'closed'; await happyHop(gF, 1); })()]);
    } else {
      // Down it hops, one more than there were. It counts them again.
      const at = three.dx, fourth = small.add(0, { dx: at, sprout: true, armL: 'up', armR: 'up' }), q = geo() || q0;
      three.holds = null; three.armL = three.armR = 'side';
      const to = onto(q.x1 + at + side * 6 * s);
      await animate(260, g, t => { fourth.dx = lerp(at, to, t); fourth.up = (4 * tinyUnit(me)) * (1 - t) + 4 * 3 * tinyUnit(me) * t * (1 - t); });
      fourth.up = 0; fourth.armL = fourth.armR = 'side';
      for (const [k, eyes] of [[two, other], [one, other], [three, there], [fourth, there]]) { p.eyes = eyes; await hop(k, 3, 190); }
      p.eyes = 'wide';
      fourth.armR = 'up';
      await Promise.all([putAway(), say(g, 'Oh, hello!', 900)]);
      // The three go home behind it. The fourth waves, and goes its own way.
      await Promise.all([one, two, three].map(async (k, i) => { await wait(i * 80, g); k.holds = null; k.armL = k.armR = 'side'; k.behind = true; await run(k, me.x, 420); k.alpha = 0; }));
      p[side > 0 ? 'armR' : 'armL'] = 'up';
      for (let i = 0; i < 4; i++) { fourth.armR = i % 2 ? 'up' : 'head'; await wait(110, g); }
      fourth.armR = 'side';
      await goOff(fourth, side, 700);
      p.eyes = there; p.armL = p.armR = 'side';
      await wait(350, g);
      return;
    }
    p.armL = p.armR = 'side'; p.eyes = 'closed';
    await Promise.all(kids.map(async (k, i) => { await wait(i * 90, g); k.holds = null; k.armL = k.armR = 'side'; k.behind = true; await run(k, me.x, 420); k.alpha = 0; }));
    await wait(200, g);
  } finally {
    props.delete(small); props.delete(card);
    if (isCurrent(g)) { Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' }); me.jump = 0; }
    if (F && isCurrent(gF)) {
      Object.assign(fp, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' });
      F.rot = F.jump = 0;
      if (carried?.()) arrive(F, spotHere(F, F.dest));          // (put down where it is)
    }
  }
}
// The place on the surface of `spot` where it is right now.
function spotHere(F, spot) {
  const base = baseOf(spot), q = base.geom();
  return q ? { ledge: base, dx: clamp(F.x, q.x1 + 9 * F.s, Math.max(q.x1 + 9 * F.s, q.x2 - 9 * F.s)) - q.x1, rest: 'stand' } : spot;
}

export default {
  label: 'Little helpers',
  size: 'big',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // With a friend only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.sentOutAt ?? -Infinity) > AGAIN * gatherings().wait;
    if (due && chance(me.idle ? 0.6 : 1)) {
      const off = o => Math.abs(o.x - me.x), friend = cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s && off(o) > besideBy(me, o) + CARRY * me.s).sort((a, b) => off(a) - off(b))[0];
      if (friend && beside(me, Math.sign(friend.x - me.x) || 1, friend) && hooks.playWith?.(me, [friend], sentOut)) { me.sentOutAt = clockNow(); return; }      // together from here
    }
    await sentOut([g]);
  },
};
