// Straightening everybody up (Codi). It walks over to a friend, holds a guide line to it, shuts one eye, and nudges it
// a pixel over and a pixel back. Perfect. It turns away, and the friend tips over a little. Codi turns round: straight
// as a post. And again. The third time it's quicker. It looks at the friend, it thinks, and tips itself over by just
// as much. Straight!
//
// With nobody about it holds the line to itself, and finds its own ribbon. So it puts itself in order: every square
// of it into rows, light to dark, a perfect brick (its design's "tidy" look). It stands there, proud, begins to
// tremble, and out jumps the ribbon.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a turn
// of its whole drawing). straightened() is the meeting with both run tokens (Codi's first).

import { clockNow } from '../clock.js';
import { env, may, wait, animate, chance, isCurrent, easeOut, easeInOut } from '../core.js';
import { cast, setShape, snapShape, pulse, pointOf } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blendHex } from '../color.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { sizeTo } from './glyphlooks.js';
import { rearrange } from './lookalikes.js';
import { CHECK } from './quickfix.js';
import { footing } from './footing.js';
import { endsOf } from './endsof.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far it goes for one (its pixels)
const TIPPED = 0.21;             // how far the friend tips over (radians)
const LINE = '#FF8A3D', STRAIGHT = '#3FB950', DUST = ['#EDE7DF', '#D8CFC2'];

// Tipped over by `a` on one of its feet: turned, and lifted so that its lowest corner stays on the ground.
export function tip(o, a) {
  const sin = Math.sin(a), cos = Math.cos(a);
  let low = 0;
  for (const [c, r] of o.rig?.px || []) low = Math.max(low, Math.max(c * sin, (c + 1) * sin) + (r + 1) * cos);
  Object.assign(o, { rotAround: 'feet', rot: a, jump: low * o.s });
}

// The guide line: a thin dashed one standing at at() ({ x, y }), `high` of its pixels tall as far as k (0..1) says,
// leaning by `lean`; green when what it's held to is straight.
function guideProp(me, at, high, whole = false) {
  const guide = { kind: 'guideline', owner: me, k: 0, lean: 0, ok: false, drawFront() {
    const q = at(), s = me.s, u = whole ? s : Math.max(1, Math.round(s * 0.5)), ctx = env.ctx, n = Math.round(high * s * guide.k / u);
    if (!q) return;
    ctx.save();
    ctx.translate(Math.round(q.x), Math.round(q.y));
    ctx.rotate(guide.lean);
    ctx.fillStyle = whole ? blendHex(LINE, STRAIGHT, guide.ok) : guide.ok ? STRAIGHT : LINE;
    for (let i = 0; i < n; i += 4) ctx.fillRect(whole ? 0 : -Math.floor(u / 2), -(i + Math.min(3, n - i)) * u, u, Math.min(3, n - i) * u);
    ctx.restore();
  } };
  props.add(guide);
  return guide;
}

// One eye shut, to aim: the lid over its eye `i` (seen from the front).
function lidProp(me, i) {
  const lid = { kind: 'lid', owner: me, drawFront(now) {
    if (me.view !== 'front') return;
    const q = pointOf(me, me.design.body.eyes.at[i]), s = me.s, x = Math.round(q.x - s / 2), y = Math.round(q.y - s / 2), ctx = env.ctx;
    ctx.fillStyle = me.look.color('@main', 0, 0, now); ctx.fillRect(x, y, 2 * s, s);
    ctx.fillStyle = me.look.eye; ctx.fillRect(x, y + s, 2 * s, s);
  } };
  props.add(lid);
  return lid;
}

const check = (me, x, y) => fx.emit({ kind: 'sprite', art: CHECK, x: x - Math.round(me.s * 0.8), y, vy: -3 * me.s, life: 900, scale: Math.max(1, Math.round(me.s * 0.8)) });
const topOf = o => (o.bbox ? o.bbox.t : o.y - 14 * o.s);
// Turned to a side at once.
const whip = (me, dir) => { setShape(me, 'side', 'side', dir); snapShape(me); };

export async function straightened([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, f = F.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  await travelTo(beside(F, Math.sign(me.x - F.x) || 1, me), g);
  if (!sameSurface(me, F)) return;
  const dir = Math.sign(F.x - me.x) || 1, toward = dir > 0 ? 'right' : 'left', back = dir > 0 ? 'left' : 'right', arm = dir > 0 ? 'armR' : 'armL';
  const stood = footing(F), high = (F.shape.bh + F.shape.leg) * F.s / s + 5;
  const guide = guideProp(me, stood.at, high);
  let lid = null;
  const upright = ms => { const a = F.rot; return animate(ms, gF, t => tip(F, a * (1 - t))); };
  try {
    setShape(me, 'normal', 'front'); setShape(F, 'normal', 'front');
    // The line, one eye shut, a pixel over and a pixel back.
    p.eyes = toward; f.eyes = back;
    await animate(380, g, t => { guide.k = easeOut(t); });
    lid = lidProp(me, dir > 0 ? 0 : 1);
    await wait(520, g);
    F.steady = true;
    for (const to of [dir, 0]) {
      p[arm] = 'reach';
      await wait(110, g);
      stood.by(to * s);
      fx.burst(F.x - dir * 4 * s, F.y, s, DUST, 3, 4, 0, 240);
      f.eyes = 'wide';
      await wait(140, g);
      p[arm] = 'side'; f.eyes = back;
      await wait(to ? 400 : 220, g);
    }
    props.delete(lid); lid = null;
    guide.ok = true;
    check(me, F.x, topOf(F) - 7 * s);
    p.eyes = 'closed';
    await animate(420, g, t => { me.jump = Math.abs(Math.sin(t * Math.PI * 2)) * 1.5 * s; });
    me.jump = 0;
    await animate(200, g, t => { guide.k = 1 - t; });
    // It turns away, and the friend tips over. It turns back: nothing. Twice.
    for (const [k, a] of [dir * TIPPED, -dir * TIPPED].entries()) {
      p.eyes = 'center';
      setShape(me, 'side', 'side', -dir);
      await wait(430 - 110 * k, g);
      f.eyes = back;
      await animate(300 - 60 * k, gF, t => tip(F, a * easeOut(t)));
      await wait(340 - 120 * k, g);
      p.eyes = 'wide';
      setShape(me, 'side', 'side', dir);
      await upright(90);
      f.eyes = 'up';
      await wait(460, g);
      p.eyes = 'center';
      await wait(280 - 80 * k, g);
    }
    // The third time it only looks as if it turned away.
    whip(me, -dir);
    await wait(170, g);
    f.eyes = back;
    await animate(190, gF, t => tip(F, dir * TIPPED * easeOut(t)));
    await wait(60, g);
    whip(me, dir);
    p.eyes = 'wide'; f.eyes = 'wide';
    fx.star(me.x + dir * 5 * s, topOf(me) - 2 * s, 420);
    await wait(750, g);
    // It thinks. And then they're both straight.
    setShape(me, 'normal', 'front');
    p.eyes = 'up';
    await animate(320, g, t => { guide.k = t; guide.ok = false; });
    await wait(750, g);
    p.eyes = toward;
    await wait(250, g);
    await animate(420, g, t => { tip(me, dir * TIPPED * easeInOut(t)); guide.lean = dir * TIPPED * easeInOut(t); });
    guide.ok = true;
    check(me, F.x + dir * 4 * s, topOf(F) - 6 * s);
    p.eyes = 'closed'; f.eyes = back;
    await wait(700, g);
    fx.heart((me.x + F.x) / 2, Math.min(topOf(me), topOf(F)) - 2 * s, s);
    f.eyes = 'closed';
    await wait(950, g);
    const a = me.rot;
    await animate(260, g, t => { tip(me, a * (1 - t)); tip(F, a * (1 - t)); guide.k = 1 - t; guide.lean = a * (1 - t); });
    p.eyes = f.eyes = 'center';
    await wait(200, g);
  } finally {
    props.delete(guide);
    if (lid) props.delete(lid);
    if (isCurrent(g)) { Object.assign(me, { rot: 0, jump: 0 }); Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' }); setShape(me, 'normal', 'front'); }
    if (isCurrent(gF)) { stood.by(0); Object.assign(F, { rot: 0, jump: 0, steady: false }); f.eyes = 'center'; }
  }
}

// By itself: the line held to its bar, straight; held to its ribbon, not at all.
async function tidied(g) {
  const me = g.me, p = me.pose, s = me.s, look = me.design.body.variants?.tidy, stood = footing(me);
  const col = c => pointOf(me, [c, 0]).x - me.x, line = { dx: col(12) };
  const guide = guideProp(me, () => ({ x: me.x + line.dx, y: me.y }), me.shape.bh + me.shape.leg + 4);
  try {
    setShape(me, 'normal', 'front');
    p.eyes = 'right';
    await animate(350, g, t => { guide.k = easeOut(t); });
    guide.ok = true;
    await wait(600, g);
    const from = line.dx, to = col(4);
    p.eyes = 'left';
    guide.ok = false;
    await animate(420, g, t => { line.dx = from + (to - from) * easeInOut(t); });
    await wait(500, g);
    p.eyes = 'wide';
    await wait(650, g);
    await animate(160, g, t => { guide.k = 1 - t; });
    if (!look) return;
    // Everything into rows.
    p.eyes = 'closed';
    await animate(300, g, t => { stood.by((Math.floor(t * 9) % 2 ? 0.5 : -0.5) * s); });
    stood.by(0);
    await rearrange(g, () => { p.variant = 'tidy'; sizeTo(me, look.art[0].length, look.art.length); });
    fx.star(me.x + 6 * s, me.y - 11 * s, 500);
    await wait(350, g);
    p.eyes = 'right'; await wait(380, g);
    p.eyes = 'left'; await wait(380, g);
    check(me, me.x, topOf(me) - 7 * s);
    p.eyes = 'closed';
    await wait(1300, g);
    // It can't last.
    p.eyes = 'center';
    await animate(950, g, t => { stood.by((Math.floor(t * 16) % 2 ? 1 : -1) * (t < 0.4 ? 0.34 : t < 0.75 ? 0.67 : 1) * s); if (t > 0.5) p.eyes = 'wide'; });
    stood.by(0);
    p.variant = null;
    setShape(me, 'normal', 'front'); snapShape(me);
    pulse(me, 'stretch');
    fx.burst(me.x - 4 * s, me.y - 8 * s, s, ['L', 'M', 'D'].map(k => me.look.color('@' + k, 0, 0, clockNow())), 16, 14, 20, 520);
    await animate(380, g, t => { me.jump = 4 * 5 * s * t * (1 - t); });
    me.jump = 0;
    pulse(me, 'squash');
    await wait(450, g);
    p.eyes = 'left'; await wait(650, g);
    p.eyes = 'closed'; await wait(500, g);
  } finally {
    props.delete(guide);
    if (isCurrent(g)) { stood.by(0); me.jump = 0; Object.assign(p, { variant: null, eyes: 'center' }); setShape(me, 'normal', 'front'); snapShape(me); }
  }
}

// It studies a guide line, nudges itself one pixel into line, and closes its eyes in satisfaction.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  const eyes = p.eyes;
  if (!me.anchor) return;
  const foot = footing(me), q = endsOf(me), { bw, bh, leg } = me.shapes.normal;
  const dir = q && me.x - q.x1 > q.x2 - me.x ? -1 : 1;
  const guide = guideProp(me, () => {
    const { x, y } = foot.at();
    return { x: x + dir * (Math.ceil(bw / 2) + 2) * me.s, y };
  }, bh + leg, true);
  guide.k = 1; guide.alpha = 0;
  try {
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    await animate(1100, g, t => { guide.alpha = easeInOut(t); });
    await wait(1650, g);
    await animate(1400, g, t => { guide.ok = easeInOut(t); foot.by(dir * me.s * guide.ok); });
    p.eyes = 'closed';
    await wait(2350, g);
    await animate(1250, g, t => { guide.alpha = 1 - easeInOut(t); });
    await animate(1100, g, t => foot.by(dir * me.s * (1 - easeInOut(t))));
  } finally {
    props.delete(guide);
    foot.restore();
    p.eyes = eyes;
  }
}

export default {
  label: 'Lines up friends',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // A friend only now and then (less often, or never, as the screen's pace for getting together says); asked to
    // (a Show me), whenever one is about.
    const due = !me.idle || clockNow() - (me.straightenedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s && beside(o, 1, me))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x))[0] : null;
    if (friend && hooks.playWith?.(me, [friend], straightened)) { me.straightenedAt = clockNow(); return; }      // together from here
    await tidied(g);
  },
};
