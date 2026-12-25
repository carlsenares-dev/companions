// A new role (Disco): it goes over to a friend and takes out the ban hammer. The friend shuts its eyes. The hammer
// goes up, all the way back... and comes down as light as a feather: a tap on the one side, a tap on the other. The
// friend turns gold, or rainbow, or all sparkle, from the head down, a little crown drops onto it, and there's
// confetti. The color stays on for a while.
//
// With nobody about it does the same to itself. A tap on this side. A tap on that side. And one more for luck, which
// is one too many.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a hop).
// knighted() is the scene with both run tokens, Disco's first.

import { env, wait, animate, lerp, clamp, chance, easeInOut, easeOut, pick, isCurrent } from '../core.js';
import { clockNow } from '../clock.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { travelTo } from '../travel.js';
import { skinsFor } from '../skins.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { coat } from './paintover.js';
import { confetti } from './confetti.js';
import { topAt } from './ontop.js';

const AGAIN = 3 * 60000;               // a friend at most once in this long (ms), at normal activity
const NEAR = 150;                      // how far it goes for one (its pixels)
const ROLES = ['gold', 'rainbow', 'sparkle'];
const PARTY = ['#5865F2', '#57F287', '#FEE75C', '#EB459E', '#ED4245', '#FFFFFF'];
const STEEL = ['#E3E6EB', '#BFC4CC', '#5865F2', '#9AA0AA', '#6D737D'], WOOD = ['#9A6A3E', '#87592F', '#3A2A1E'];
const CROWN = ['y..y..y', 'yy.y.yy', 'yRyByGy', 'ooooooo'], CROWN_COLORS = { y: '#FFD23F', o: '#E09A12', R: '#ED4245', B: '#5865F2', G: '#57F287' };
const HEAD = 9, LONG = 14;             // from the hand to the middle of the hammer's head, as a rule and at most

// The ban hammer in its hand `arm`: turned by `angle` (0 straight up, to the right with +), its head `far` pixels from the hand.
function hammerProp(me, arm) {
  const prop = { kind: 'hammer', owner: me, arm, angle: 0, far: HEAD, drawFront() {
    const h = handPoint(me, prop.arm), s = me.s, ctx = env.ctx;
    const rect = (c, r, w, n, color) => { ctx.fillStyle = color; ctx.fillRect(c * s, r * s, w * s, n * s); };
    ctx.save();
    ctx.translate(Math.round(h.x), Math.round(h.y)); ctx.rotate(prop.angle);
    const top = -prop.far - 2.5, end = top + LONG - 1;
    for (let r = top + 5; r < end; r++) rect(-0.5, r, 1, 1, WOOD[r > end - 4 ? 2 : Math.floor(r - top) % 2]);
    STEEL.forEach((color, i) => { const side = i === 0 || i === 4 ? 2.5 : 3.5; rect(-side, top + i, 2 * side, 1.05, color); });
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}

// How the hammer is held so that its head taps the point (x, y) with its end: { angle, far }.
function aim(me, hammer, x, y) {
  const h = handPoint(me, hammer.arm), dx = (x - h.x) / me.s, dy = (y - h.y) / me.s - 3.5;
  return { angle: Math.atan2(dx, -dy), far: clamp(Math.hypot(dx, dy), 6, LONG) };
}
const swing = (hammer, to, ms, g, ease = easeInOut) => {
  const a = hammer.angle, f = hammer.far;
  return animate(ms, g, t => { const q = typeof to === 'function' ? to() : to; hammer.angle = lerp(a, q.angle, ease(t)); hammer.far = lerp(f, q.far, ease(t)); });
};

// A crown over somebody's head: `high` pixels over it, `tilt` turned.
function crownProp(o) {
  const prop = { kind: 'crown', owner: o, high: 14, tilt: 0, alpha: 0, drawFront() {
    const at = topAt(o, 0), s = o.s, ctx = env.ctx;
    if (!at) return;
    ctx.save();
    ctx.translate(Math.round(o.x), Math.round(at.y - prop.high * s)); ctx.rotate(prop.tilt + (o.rot || 0));
    CROWN.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') { ctx.fillStyle = CROWN_COLORS[ch]; ctx.fillRect(Math.round((c - 3.5) * s), Math.round((r - 3) * s), s, s); } }));
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}

const top = o => (o.bbox ? o.bbox.t : o.y - 14 * o.s);
const roleFor = o => { const own = (o.look.coat?.own || o.look).key, keys = ROLES.filter(k => k !== own && skinsFor(o.design).includes(k)); return keys.length ? pick(keys) : null; };
const ting = (x, y, s) => { fx.star(x, y - 2 * s, 420, { color: '#FEE75C' }); fx.burst(x, y, s, ['#FFFFFF', '#FEE75C'], 5, 6, 0, 260); };

export async function knighted([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, f = F.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const at = beside(F, Math.sign(me.x - F.x) || 1, me);
  if (!at) return;
  let hammer = null, crown = null;
  try {
    f.eyes = me.x < F.x ? 'left' : 'right';
    await travelTo(at, g);
    if (!sameSurface(me, F)) return;
    const dir = Math.sign(F.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm, toward = dir > 0 ? 'right' : 'left';
    setShape(me, 'normal', 'front'); setShape(F, 'normal', 'front');
    p.eyes = toward;
    await wait(300, g);
    // Out comes the hammer. That one!
    p[key] = 'up';
    await wait(200, g);
    hammer = hammerProp(me, arm);
    const h = handPoint(me, arm);
    fx.star(h.x, h.y - HEAD * s, 450);
    f.eyes = 'wide'; pulse(F, 'stretch');
    await wait(650, g);
    f.eyes = 'closed';
    await animate(280, g, t => { F.rot = dir * 0.07 * t; });
    // All the way back. It holds it there for a moment.
    await swing(hammer, { angle: -dir * 0.9, far: HEAD }, 520, g);
    await animate(420, g, t => { hammer.angle = -dir * (0.9 + 0.03 * Math.sin(t * 40)); F.rot = dir * (0.07 + 0.015 * Math.sin(t * 50)); });
    p[key] = 'hold';
    // And down, as light as a feather: this side, that side. A tall one's head it hops up to.
    const headY = () => (topAt(F, 0)?.y ?? top(F)), reach = Math.min(3.5, F.shapes.normal.bw * 0.25) * F.s;
    const lift = Math.max(0, (me.y - headY()) / s - 13);
    for (const side of [-dir, dir]) {
      const x = () => F.x + side * reach;
      await Promise.all([
        swing(hammer, () => aim(me, hammer, x(), headY() - (hammer.angle * dir < 1 ? 2 * s : 0)), 620, g),
        animate(620, g, t => { me.jump = lift * s * easeOut(t); }),
      ]);
      ting(x(), headY(), s);
      F.bob = Math.max(1, Math.round(F.s * 0.5));
      await wait(150, g);
      F.bob = 0;
      const back = { angle: dir * 0.25, far: HEAD };
      await swing(hammer, back, 300, g);
    }
    if (lift) await animate(220, g, t => { me.jump = lift * s * (1 - t * t); });
    me.jump = 0;
    // One eye open, then both. Hm?
    await animate(200, g, t => { F.rot = dir * 0.07 * (1 - t); });
    f.eyes = 'up';
    crown = crownProp(F);
    await animate(520, g, t => { crown.alpha = Math.min(1, t * 3); crown.high = 14 * (1 - t * t); });
    crown.high = 0;
    pulse(F, 'squash');
    const role = roleFor(F);
    if (role) { const c = coat(F, role, 16000); animate(700, gF, t => { c.progress = t; }).catch(() => {}); }
    confetti(F.x, top(F) - 4 * s, s, 22, PARTY);
    f.eyes = 'wide';
    await wait(420, g);
    // Look at that!
    const q = handPoint(me, arm);
    props.delete(hammer); hammer = null;
    fx.puff(q.x, q.y - 5 * s, s);
    p.armL = p.armR = 'up'; p.eyes = 'closed'; f.eyes = 'closed';
    for (let i = 0; i < 3; i++) {
      if (i === 1) fx.heart((me.x + F.x) / 2, Math.min(top(me), top(F)) - 2 * s, s);
      await animate(330, g, t => { F.jump = 4 * 5 * F.s * t * (1 - t); me.jump = 4 * 2 * s * t * (1 - t); });
    }
    F.jump = me.jump = 0;
    p.armL = p.armR = 'side'; p.eyes = toward; f.eyes = me.x < F.x ? 'left' : 'right';
    await wait(900, g);
    await animate(260, g, t => { crown.alpha = 1 - t; });
  } finally {
    for (const o of [hammer, crown]) if (o) props.delete(o);
    for (const q of [g, gF]) if (isCurrent(q)) { Object.assign(q.me, { rot: 0, bob: 0, jump: 0 }); Object.assign(q.me.pose, { eyes: 'center', armL: 'side', armR: 'side' }); }
  }
}

// By itself: it dubs itself, and once too often.
async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, role = roleFor(me);
  setShape(me, 'normal', 'front');
  let hammer = null, crown = null, stars = null;
  try {
    p.armR = 'up'; p.eyes = 'right';
    await wait(200, g);
    hammer = hammerProp(me, 'R');
    const h = handPoint(me, 'R');
    fx.star(h.x, h.y - HEAD * s, 450);
    await wait(500, g);
    p.eyes = 'closed';
    const tall = () => topAt(me, 0)?.y ?? top(me);
    // This side, and that side.
    const over = off => ({ angle: Math.atan2(me.x + off * s - handPoint(me, 'R').x, handPoint(me, 'R').y - tall() + 4 * s), far: 9.5 });
    await swing(hammer, { angle: 0.5, far: 9.5 }, 300, g);
    for (const off of [3, -4]) {
      await swing(hammer, () => over(off), 420, g);
      ting(me.x + off * s, tall(), s);
      me.bob = Math.max(1, Math.round(s * 0.5));
      await wait(130, g);
      me.bob = 0;
      await swing(hammer, { angle: 0.2, far: 9.5 }, 240, g);
    }
    // A crown for that, at the least.
    p.eyes = 'up';
    crown = crownProp(me);
    await animate(480, g, t => { crown.alpha = Math.min(1, t * 3); crown.high = 14 * (1 - t * t); });
    crown.high = 0;
    if (role) { const c = coat(me, role, 14000); animate(700, g, t => { c.progress = t; }).catch(() => {}); }
    confetti(me.x, top(me) - 3 * s, s, 14, PARTY);
    p.eyes = 'closed';
    await wait(950, g);
    // And one for luck.
    p.eyes = 'right';
    await swing(hammer, { angle: 0.85, far: 9.5 }, 420, g);
    await wait(200, g);
    await swing(hammer, () => over(-1), 110, g, t => t * t);
    fx.burst(me.x, tall() - s, s, ['#FFFFFF', '#FEE75C', '#E3E6EB'], 12, 12, 10, 380);
    p.eyes = 'wide'; p.armL = 'down';
    setShape(me, 'squash');
    crown.tilt = 0.32;
    await wait(240, g);
    p.armR = 'side';
    props.delete(hammer); hammer = null;
    const q = handPoint(me, 'R');
    fx.puff(q.x, q.y - 5 * s, s);
    // Stars round its head, for a little while.
    stars = { kind: 'dizzyStars', owner: me, alpha: 1, drawFront(now) {
      const ctx = env.ctx, y = tall() - 6 * s;
      for (let i = 0; i < 4; i++) {
        const a = now / 330 + i * Math.PI / 2, x = Math.round(me.x + Math.cos(a) * 8 * s - s / 2), yy = Math.round(y + Math.sin(a) * 2 * s);
        ctx.fillStyle = PARTY[i]; ctx.fillRect(x - s, yy, 3 * s, s); ctx.fillRect(x, yy - s, s, 3 * s);
      }
    } };
    props.add(stars);
    const roll = ['left', 'up', 'right', 'down'];
    await animate(1500, g, t => { p.eyes = roll[Math.floor(t * 9) % 4]; me.rot = 0.12 * Math.sin(t * Math.PI * 5) * (1 - t); });
    me.rot = 0;
    await animate(200, g, t => { stars.alpha = 1 - t; });
    props.delete(stars); stars = null;
    pulse(me, 'stretch'); setShape(me, 'normal');
    p.eyes = 'closed'; p.armL = 'side';
    // Worth it.
    await animate(260, g, t => { crown.tilt = 0.32 * (1 - t); });
    fx.star(me.x + 6 * s, tall() - 4 * s, 480, { color: '#FFD23F' });
    await wait(700, g);
    await animate(240, g, t => { crown.alpha = 1 - t; });
  } finally {
    for (const o of [hammer, crown, stars]) if (o) props.delete(o);
    if (isCurrent(g)) { me.rot = me.bob = 0; Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' }); setShape(me, 'normal', 'front'); }
  }
  await wait(200, g);
}

export default {
  label: 'Gives a friend a new role',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together
    // says); asked to (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.roleAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && !o.look.coat && roleFor(o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s && beside(o, Math.sign(me.x - o.x) || 1, me))
      .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], knighted)) { me.roleAt = clockNow(); return; }      // together from here
    await alone(g);
  },
};
