// Off to sea, with a friend (Moby Dock). The friend gets up on top of the containers and puts on a paper hat, and the
// sea comes up around them. The waves get higher and higher. Then it's calm, and they sail straight past an island,
// which nobody sees. "Land!" The sea runs off, and there they are: exactly where they were. The friend gets down and
// plants a flag.
//
// With nobody free the gull is captain.
//
// It needs the host's hooks.playWith (runtime/index.js), and of a friend only what every companion has: its eyes, a hop
// and the top of its head. voyage is the trip with both run tokens (Moby Dock's first).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, chance, isCurrent, easeInOut, easeOut } from '../core.js';
import { cast, setShape, spotPoint, pulse } from '../companion.js';
import { hooks, standHere } from '../acts.js';
import { travelTo, hopTo, arrive, baseOf } from '../travel.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, beside, sameSurface } from './company.js';
import { itsTurn } from './nowandthen.js';
import { seat } from './hitchhike.js';
import { CARGO, dip, gullFlies, gullProp, paperHat, placeOf, seaProp, spray, waterAt } from './whaleparts.js';
import { asLongAs, everyFrame, holding, placeOn } from './footing.js';

const AGAIN = 3 * 60000;         // with a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // who's nearer than this, its squares
const WIDE = 30;                 // how far the sea reaches to either side, its squares
const ISLAND = sprite(`
....gg.ggg...
..gggGGggGg..
.gg.gGtgg.gg.
.g..g.t.g..g.
......tt.....
.......t.....
.......t.....
..yyyyyyyyy..
yyyyyyyyyyyyy
yyyyyyyyyyyyy
`, { g: '#4DB56A', G: '#2F8F57', t: '#A9744A', y: '#F4DDA0' }, -6, -10);
const FLAG = sprite(`
pBBBBBB
pBWWWBB
pBWWWBB
pBBBBBB
p......
p......
p......
p......
`, { p: '#8A6A4C', B: '#1D9BD8', W: '#FFFFFF' }, 0, -8);

// Where one sits up there: on top of the topmost container.
const lookout = me => { const q = placeOf(me, CARGO.at(-1)); return { x: q.x, y: q.y - 2 * me.s }; };

// The trip itself: the sea comes up, waves, calm, an island. ride() is called every frame, for whoever sits on top.
async function sail(g, sea, isle, ride, { waves, land }) {
  const me = g.me, p = me.pose, s = me.s, dir = me.face || 1;
  const go = async (ms, fn) => {
    let last = clockNow();
    await animate(ms, g, t => {
      const now = clockNow();
      sea.flow += dir * (now - last) / 1000 * 26; last = now;
      // It lies on the water as the water is under it, nose and tail.
      const nose = waterAt(sea, 5 * dir, now), tail = waterAt(sea, -5 * dir, now);
      me.jump = Math.max(0, (nose + tail) / 2 - 2.5) * s;
      me.rot = -dir * clamp((nose - tail) / 12, -0.32, 0.32) * Math.min(1, sea.w / 10);
      ride();
      fn(t);
      if (sea.swell > 2.2 && Math.random() < 0.25) spray(me, me.x + dir * 8 * s, me.y - nose * s, 2, 16);
    });
  };
  await go(750, t => { sea.w = WIDE * easeOut(t); sea.high = lerp(1, 4, t); });
  await go(700, t => { sea.swell = lerp(0.6, 2, t); });
  waves(true);
  p.eyes = 'wide';
  await go(2300, t => { const k = Math.sin(t * Math.PI); sea.swell = 2 + 1.7 * k; sea.high = 4 + 2.4 * k; });
  waves(false);
  p.eyes = 'closed';
  await go(600, t => { sea.swell = lerp(2, 0.6, t); });
  p.eyes = 'center';
  // An island, as islands are in pictures. They're looking ahead.
  isle.on = true;
  await go(2700, t => { isle.at = dir * lerp(WIDE + 7, -WIDE - 7, t); });
  isle.on = false;
  await land(go);
  await go(800, t => { const k = easeInOut(t); sea.w = WIDE * (1 - k); sea.high = 4 * (1 - k * 0.8); sea.swell = 0.6 * (1 - k); });
  sea.w = 0;
  const up = me.jump, turned = me.rot;
  await animate(160, g, t => { me.jump = up * (1 - t); me.rot = turned * (1 - t); ride(); });
}

// The sea round it and the island behind it, on whatever it's on.
function waters(me) {
  const base = baseOf(me.anchor);
  const at = () => { const q = base.geom(); return q && { x: me.x, y: me.y, lo: Math.max(0, q.x1), hi: Math.min(env.W, q.x2) }; };
  const isle = { kind: 'island', owner: me, on: false, at: 0, draw(now) {
    const q = isle.on && at(), s = me.s;
    if (!q) return;
    const ctx = env.ctx, l = Math.max(q.lo, q.x - (WIDE - 3) * s), r = Math.min(q.hi, q.x + (WIDE - 3) * s);
    ctx.save();
    ctx.beginPath(); ctx.rect(l, -1e4, r - l, 1e4 + q.y); ctx.clip();
    blit(ISLAND, Math.round(q.x + isle.at * s), q.y - 2 * s, s, now, null);
    ctx.restore();
  } };
  props.add(isle);
  return { isle, sea: seaProp(me, at, { high: 1, swell: 0.6 }) };
}

// The flag at x on the surface: up it goes, and after a while it's gone.
function flagProp(me, x) {
  const base = baseOf(me.anchor), q = base.geom(), off = q ? clamp(x, q.x1 + 2 * me.s, q.x2 - 8 * me.s) - q.x1 : 0;
  const flag = { kind: 'flag', owner: me, up: 0, alpha: 1, draw(now) {
    const at = base.geom(), ctx = env.ctx, s = me.s;
    if (!at) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(at.x1 + off - s, at.y - 12 * s, 12 * s, 12 * s); ctx.clip();
    blit(FLAG, at.x1 + off, at.y + Math.round(8 * (1 - flag.up)) * s, s, now, null);
    ctx.restore();
  } };
  props.add(flag);
  return flag;
}
async function plant(g, flag, x) {
  const s = g.me.s;
  await animate(260, g, t => { flag.up = easeOut(t); });
  fx.star(x, g.me.y - 10 * s, 600);
}

export async function voyage([g, gF]) {
  const me = g.me, F = gF.me, p = me.pose, q = F.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  let water = null, hat = null, flag = null, riding = null;
  try {
    const side = Math.sign(F.x - me.x) || 1, by = beside(me, side, F);
    if (me.face !== side) setShape(me, 'normal', 'front', side);
    p.eyes = 'up';
    if (!by || (!sameSurface(me, F) || Math.abs(F.x - me.x) > 28 * s) && !(await travelTo(by, gF).then(() => true))) return;
    if (!F.anchor || !me.anchor || !sameSurface(me, F)) return;
    const home = F.anchor;
    // All aboard.
    pulse(F, 'squash');
    await wait(180, gF);
    F.anchor = null; F.moving = true; F.dest = null;
    riding = holding(F, me);
    const [sea, seaF] = asLongAs([g, gF], riding);          // (the trip is over when somebody else puts the friend somewhere)
    await hopTo(() => lookout(me), seaF);
    const ride = () => { const at = lookout(me); F.x = at.x; F.y = at.y; F.rot = me.rot * 0.7; };
    ride();
    await Promise.all([dip(sea), animate(240, seaF, ride)]);
    setShape(F, 'normal', 'front', me.face);
    hat = { kind: 'paperhat', owner: F, off: 6, drawFront(now) { const at = seat(F); paperHat(at.x, at.y - hat.off * F.s + F.s, F.s, now); } };
    props.add(hat);
    await animate(260, seaF, t => { ride(); hat.off = 6 * (1 - easeOut(t)); });
    water = waters(me);
    p.eyes = 'center';
    await sail(sea, water.sea, water.isle, ride, {
      waves: on => { q.eyes = on ? 'wide' : 'center'; },
      land: async go => {
        q.eyes = 'wide';
        const said = say(seaF, 'Land!', 900).catch(() => {});
        await go(900, () => {});
        await said;
        q.eyes = 'center';
      },
    });
    // There they are.
    F.rot = 0;
    for (const eyes of ['left', 'right', 'center']) { p.eyes = q.eyes = eyes; await animate(300, sea, ride); }
    const to = () => spotPoint(F, home);
    if (!to()) return;
    let last = to();
    await hopTo(() => (last = to() || last), seaF);
    if (!to()) return;
    F.moving = false;
    arrive(F, home);
    const out = Math.sign(F.x - me.x) || 1, x = F.x + out * (F.shape.bw / 2 + 2) * F.s - (out < 0 ? 6 * s : 0);
    flag = flagProp(me, x);
    q.eyes = out > 0 ? 'right' : 'left'; p.eyes = me.x < F.x ? 'right' : 'left';
    await plant(g, flag, x);
    q.eyes = 'closed';
    pulse(F, 'stretch');
    await wait(900, g);
    q.eyes = 'center'; p.eyes = 'closed';
    fx.heart((me.x + F.x) / 2, Math.min(me.y, F.y) - 16 * s, s);
    await wait(900, g);
    await animate(300, g, t => { flag.alpha = 1 - t; });
  } finally {
    for (const prop of [water?.sea, water?.isle, hat, flag]) if (prop) props.delete(prop);
    Object.assign(me, { jump: 0, rot: 0 });
    p.eyes = 'center';
    if (isCurrent(gF) || riding?.()) F.rot = 0;
    if (isCurrent(gF)) { q.eyes = 'center'; if (!riding?.()) F.moving = false; }
  }
}

async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, dir = me.face || 1;
  let water = null, bird = null, flag = null;
  try {
    p.eyes = 'up';
    const from = dir * -50 * s;
    bird = gullProp(me, { x: me.x + from, y: Math.max(6 * s, me.y - 46 * s) });
    bird.hat = true;
    await gullFlies(g, bird, () => lookout(me), 1100, 1);
    bird.look = 'sit'; bird.dir = dir;
    const ride = () => Object.assign(bird, lookout(me), { turn: me.rot * 0.7 });
    ride();
    await dip(g, 0.5, 200);
    p.eyes = 'center';
    water = waters(me);
    await sail(g, water.sea, water.isle, ride, {
      waves: on => { bird.look = on ? 'call' : 'sit'; },
      land: async go => {
        p.eyes = 'up';
        await go(1100, t => { bird.look = t < 0.3 || (t > 0.5 && t < 0.8) ? 'call' : 'sit'; bird.y -= Math.abs(Math.sin(t * 4 * Math.PI)) * 1.5 * s; });
        bird.look = 'sit';
        p.eyes = 'center';
      },
    });
    for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; bird.dir = eyes === 'left' ? -1 : eyes === 'right' ? 1 : dir; await animate(300, g, ride); }
    // The captain goes ashore, where there's room for that.
    const q = baseOf(me.anchor).geom(), off = (me.shape.bw / 2 + 8) * s;
    if (q) {
      const out = [dir, -dir].find(d => me.x + d * off > q.x1 + 6 * s && me.x + d * off < q.x2 - 6 * s) || dir, x = clamp(me.x + out * off, q.x1 + 6 * s, q.x2 - 6 * s), ashore = placeOn(baseOf(me.anchor), x, me.y);
      await gullFlies(g, bird, ashore, 600, 1.5);
      Object.assign(bird, { look: 'sit', dir: out });
      const sits = everyFrame(g, () => Object.assign(bird, ashore()));
      p.eyes = out > 0 ? 'right' : 'left';
      const here = ashore().x;
      flag = flagProp(me, here + (out > 0 ? 6 : -11) * s);
      await plant(sits, flag, here + out * 8 * s);
      bird.look = 'call';
      await wait(500, sits);
      bird.look = 'sit'; p.eyes = 'closed';
      await wait(1000, sits);
      p.eyes = 'center';
    }
    const gone = { x: bird.x + dir * 60 * s, y: Math.max(-10 * s, me.y - 60 * s) };
    await Promise.all([gullFlies(g, bird, () => gone, 1000, 1), animate(1000, g, t => { if (flag) flag.alpha = 1 - t; })]);
  } finally {
    for (const prop of [water?.sea, water?.isle, bird, flag]) if (prop) props.delete(prop);
    Object.assign(me, { jump: 0, rot: 0 });
    p.eyes = 'center';
  }
}

// Somebody free and near who fits up there.
const mate = me => cast.filter(o => free(me, o) && o.shapes.normal.bw <= 16 && o.s <= me.s * 1.2 && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s)
  .sort((a, b) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0] || null;

export default {
  label: 'Goes to sea with a friend',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor || !me.design.body.art) return;
    const due = !me.idle || clockNow() - (me.sailedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.6 : 1) ? mate(me) : null;
    if (friend && hooks.playWith?.(me, [friend], voyage)) { me.sailedAt = clockNow(); return; }     // together from here
    if (itsTurn(me, 'landahoy', 5, 10)) await alone(g);
  },
};
