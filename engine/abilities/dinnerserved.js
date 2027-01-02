// Dinner is served (Tux). It's dressed for it anyway, so it only puts on a bow tie. It carries a silver dish over to
// a friend, on its head, puts it down, bows, and off comes the lid: a fishbone. The friend looks at the bone. The friend looks at Tux.
// Tux looks at the ceiling, with a tail fin sticking out of its beak. Gulp. Then it does the decent thing and gives
// the friend its bow tie. With nobody about it serves you, and doesn't know either how that could happen.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has (its eyes, a hop,
// where its top is). serve() is the scene with the run tokens (its own first).

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, chance, easeOut, isCurrent, rand } from '../core.js';
import { setShape, pulse, pointOf, handPoint, reachOf } from '../companion.js';
import { travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { popIn } from './badge.js';
import { sameSurface } from './company.js';
import { friendNear } from './gentlefive.js';
import { seat } from './hitchhike.js';
import { turnTo } from './jump.js';
import { spotFrom } from './roomalong.js';
import { drawTurned } from './weapons.js';

const AGAIN = 3 * 60000;         // a friend at most once in this long (ms), at normal activity
const REACH = 17;                // how far in front of its middle it puts the dish down (its pixels)
const INK = { s: '#BCC5D4', S: '#D7DDE7', W: '#FFFFFF', d: '#97A2B5', k: '#FFD34D', T: '#EDF0F5', t: '#A7B1C2', b: '#D8C9A2', B: '#B9A67A', i: '#3A3542',
  r: '#DC3B50', R: '#A5203A', f: '#7DB1DE', F: '#4E80B0' };
// Everything stands on its (0, 0), the middle of its lowest row.
const LID = sprite(`
......k......
....sSSSs....
..sWWSSSSSs..
.sWWSSSSSSSd.
.sWSSSSSSSSd.
.sSSSSSSSSdd.`, INK, -6, -5);
const TRAY = sprite(`
TTTTTTTTTTTTTTT
..ttttttttttt..`, INK, -7, -1);
const BONE = sprite(`
b..b.b.b.bb.
bb.b.b.bbbbb
.bbbbbbbbbib
bB.B.B.bbbbb
B..B.B.B.BB.`, INK, -6, -4);
const TIE = sprite(`
rr.rr
rrRrr
rr.rr`, INK, -2, -1);
// A tail fin, sticking out to the right of its (0, 0).
const FIN = sprite(`
...f
..ff
fffF
..fF
...F`, INK, 0, -2);

// Everything that's needed, as one prop: the dish at (x, y) on screen (the tray's lowest row), its lid (on it, or
// at() a place of its own on screen), the bow tie (worn, or at a place of its own), the fin.
function dinnerProp(me) {
  const prop = { kind: 'dinner', owner: me, x: 0, y: 0, turn: 0, size: 0, lid: { turn: 0, at: null }, tie: { size: 0, at: null, turn: 0 }, fin: 0, follow: null, drawFront(now) {
    const ctx = env.ctx, s = me.s;
    if (me.alpha <= 0) return;
    const { tie, lid } = prop;
    if (tie.size > 0) {
      const q = tie.at || pointOf(me, me.view === 'side' ? [7, 7] : [6, 7]);
      ctx.save(); ctx.translate(Math.round(q.x), Math.round(q.y)); ctx.scale(tie.size, tie.size);
      drawTurned(TIE, 0, 0, tie.s || s, tie.at ? tie.turn : me.rot, null, now);
      ctx.restore();
    }
    if (prop.fin > 0) {
      // Out of the tip of its beak, or, seen from the front, out of the corner of it on the left.
      const side = me.view === 'side', left = !side || me.face < 0, q = pointOf(me, side ? [9, 5] : [4, 6]), a = left ? Math.PI : 0;
      const out = FIN.filter(([c]) => c >= 4 * (1 - prop.fin)).map(([c, r, t]) => [Math.round(c - 4 * (1 - prop.fin)) + 1, left ? -r : r, t]);
      drawTurned(out, q.x, q.y, s, a + me.rot + 0.12 * Math.sin(now / 90), null, now);
    }
    if (prop.size <= 0) return;
    prop.follow?.();
    ctx.save();
    ctx.translate(Math.round(prop.x), Math.round(prop.y)); ctx.rotate(prop.turn); ctx.scale(prop.size, prop.size);
    drawTurned(TRAY, 0, -s / 2, s, 0, null, now);
    if (lid.at) drawTurned(BONE, 0, -2.5 * s, s, 0, null, now);
    else drawTurned(LID, 0, -2.5 * s, s, 0, null, now);
    ctx.restore();
    if (lid.at) { const q = lid.at(); drawTurned(LID, q.x, q.y, s, lid.turn, null, now); }
  } };
  props.add(prop);
  return prop;
}
const shine = (x, y, s) => { for (let i = 0; i < 3; i++) fx.star(x + (i - 1) * 6 * s, y - (4 + (i % 2) * 4) * s, 420 + i * 110); };
const bow = (g, dir, deep, ms) => animate(ms, g, t => { g.me.rot = dir * deep * Math.sin(Math.PI * t); });

// It puts on its bow tie, and there's the dish.
async function dress(g, d) {
  const me = g.me, p = me.pose, s = me.s;
  setShape(me, 'normal', 'front');
  p.eyes = 'down';
  await animate(260, g, t => { d.tie.size = popIn(t); });
  d.tie.size = 1;
  await animate(300, g, t => { me.rot = 0.05 * Math.sin(t * Math.PI * 4); });
  me.rot = 0;
  p.eyes = 'closed';
  fx.star(me.x + 3 * s, me.y - 8 * s, 420);
  await wait(320, g);
}
// The fin is out, it looks at the ceiling. Then: gulp.
async function fishy(g, d, gF) {
  const me = g.me, p = me.pose;
  p.eyes = 'up';
  await animate(200, g, t => { d.fin = easeOut(t); });
  await wait(900, gF || g);
  p.eyes = 'closed';
  await animate(150, g, t => { d.fin = 1 - t; });
  d.fin = 0;
  pulse(me, 'stretch');
  await wait(190, g);
  pulse(me, 'squash');
  await wait(260, g);
}

export async function serve([g, gF]) {
  const me = g.me, F = gF?.me, p = me.pose, s = me.s;
  standHere(me);
  if (!me.anchor || (F && !F.anchor)) return;
  const d = dinnerProp(me);
  try {
    if (F) { standHere(F); await toFriend(g, gF, d); }
    else await toYou(g, d);
  } finally {
    props.delete(d);
    if (isCurrent(g)) { me.rot = 0; Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side' }); setShape(me, 'normal', 'front'); }
    if (F && isCurrent(gF)) F.pose.eyes = 'center';
  }
  await wait(200, g);
}

async function toFriend(g, gF, d) {
  const me = g.me, F = gF.me, p = me.pose, s = me.s, look = o => (o.x < F.x ? 'left' : 'right');
  await dress(g, d);
  // Onto its head with the dish, and over there.
  Object.assign(d, { follow: () => { const q = seat(me); Object.assign(d, { x: q.x, y: q.y, turn: me.rot }); } });
  await animate(240, g, t => { d.size = popIn(t); });
  d.size = 1;
  const spot = spotFrom(me, F, REACH + 8 + reachOf(F) * F.s / s);
  if (spot) await travelTo(spot, g, sameSurface(me, F) ? 'walk' : undefined);
  if (!me.anchor || !F.anchor || !sameSurface(me, F)) return;
  const dir = Math.sign(F.x - me.x) || 1;
  turnTo(me, dir);
  F.pose.eyes = look(me);
  await wait(200, g);
  // Down in front of it.
  p.armR = 2;
  const from = { x: d.x, y: d.y }, there = () => ({ x: me.x + dir * REACH * s, y: me.y });
  d.follow = null;
  await animate(360, g, t => { const q = there(); d.x = lerp(from.x, q.x, easeOut(t)); d.y = lerp(from.y, q.y, t * t) - 3 * s * Math.sin(Math.PI * t); p.armR = 2 - 1.4 * t; d.turn = 0.2 * dir * Math.sin(Math.PI * t); });
  d.turn = 0;
  p.armR = 'side';
  d.follow = () => Object.assign(d, there());
  p.eyes = 'closed';
  const word = say(g, 'Dinner is served!', 1100);
  word.catch(() => {});
  await bow(g, dir, 0.24, 800);
  await word;
  // Voila! It has only wings, so the lid goes on its head meanwhile.
  F.pose.eyes = 'down';
  p.armR = 1.3;
  let k = 0;
  d.lid.at = () => { const q = seat(me), a = there(); return { x: lerp(a.x, q.x, k), y: lerp(a.y - 2.5 * s, q.y + s, k) - 5 * s * 4 * k * (1 - k) }; };
  await animate(380, g, t => { k = easeOut(t); d.lid.turn = -dir * 0.7 * Math.sin(Math.PI * k) - dir * 0.12 * k; p.armR = 1.3 + 0.9 * k; });
  p.armR = 'side';
  shine(d.x, d.y - 5 * s, s);
  await wait(420, g);
  // The friend looks at the bone. It looks at the bone, too.
  F.pose.eyes = 'wide';
  p.eyes = 'wide';
  await wait(420, g);
  F.pose.eyes = 'down';
  await wait(620, gF);
  F.pose.eyes = look(me);
  await fishy(g, d, gF);
  // Not a word. The lid goes back on, and all of it away.
  p.eyes = 'center';
  await animate(280, g, t => { k = 1 - t; d.lid.turn = -dir * 0.7 * Math.sin(Math.PI * k) - dir * 0.12 * k; });
  d.lid.at = null; d.lid.turn = 0;
  await animate(180, g, t => { d.size = 1 - t; });
  d.size = 0; p.armR = 'side';
  await wait(260, g);
  // But the bow tie's for the friend.
  p.armR = 'forward';
  const a = pointOf(me, [7, 7]), on = () => { const q = seat(F); return { x: q.x, y: q.y - F.s }; };
  d.tie.s = F.s;
  await animate(460, g, t => { const q = on(); d.tie.at = { x: lerp(a.x, q.x, t), y: lerp(a.y, q.y, t) - 9 * s * 4 * t * (1 - t) }; d.tie.turn = dir * 2 * Math.PI * t; });
  p.armR = 'side';
  d.tie.turn = 0;
  d.follow = null;
  pulse(F, 'squash');
  F.pose.eyes = 'up';
  let on1 = true;
  const worn = (async () => { while (on1) { d.tie.at = on(); await animate(16, g, () => {}); } })();
  worn.catch(() => {});
  await wait(380, g);
  F.pose.eyes = 'center';
  fx.heart(F.x, on().y - 4 * F.s, F.s);
  p.eyes = 'closed';
  const bowed = bow(g, dir, 0.24, 900);
  bowed.catch(() => {});
  await happyHop(gF, 2);
  await bowed;
  await wait(700, g);
  on1 = false;
  await worn;
  fx.star(d.tie.at.x, d.tie.at.y, 420);
  await animate(150, g, t => { d.tie.size = 1 - t; });
}

async function toYou(g, d) {
  const me = g.me, p = me.pose, s = me.s;
  await dress(g, d);
  await say(g, 'Dinner is served!', 1000);
  // On its head, for whoever is looking.
  d.follow = () => { const q = seat(me); Object.assign(d, { x: q.x, y: q.y, turn: me.rot }); };
  await animate(240, g, t => { d.size = popIn(t); });
  d.size = 1;
  p.eyes = 'center';
  await wait(420, g);
  // Voila! With the lid on its wing.
  const from = { x: d.x, y: d.y - 2.5 * s }, at = () => { const q = handPoint(me, 'R'); return { x: q.x + 2 * s, y: q.y - 1.5 * s }; };
  let k = 0;
  d.lid.at = () => { const q = at(); return { x: lerp(from.x, q.x, k), y: lerp(from.y, q.y, k) - 7 * s * 4 * k * (1 - k) }; };
  await animate(320, g, t => { k = easeOut(t); p.armR = 1.75 * k; d.lid.turn = 0.4 * k; });
  shine(me.x, d.y - 5 * s, s);
  await wait(900, g);
  // Nobody claps. It has a look itself.
  p.eyes = 'up';
  await wait(620, g);
  p.eyes = 'wide';
  await wait(420, g);
  await fishy(g, d);
  for (const [eyes, ms] of [['left', 320], ['right', 320]]) { p.eyes = eyes; await wait(ms, g); }
  // Lid on, and it never happened.
  from.x = d.x; from.y = d.y - 2.5 * s;
  await animate(260, g, t => { k = 1 - t; p.armR = 1.75 * k; d.lid.turn = 0.4 * k; });
  d.lid.at = null; p.armR = 'side';
  await wait(260, g);
  p.eyes = 'closed';
  await animate(170, g, t => { d.size = 1 - t; });
  d.size = 0;
  fx.star(me.x + rand(-4, 4) * s, me.y - 15 * s, 480);
  await wait(420, g);
  await animate(150, g, t => { d.tie.size = 1 - t; });
}

export default {
  label: 'Serves dinner',
  size: ['small', 'medium'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.servedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friend = due && chance(me.idle ? 0.5 : 1) ? friendNear(me) : null;
    if (friend && spotFrom(me, friend, REACH + 8 + reachOf(friend) * friend.s / me.s) !== false && hooks.playWith?.(me, [friend], serve)) { me.servedAt = clockNow(); return; }   // together from here
    await serve([g]);
  },
};
