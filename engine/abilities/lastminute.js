// Later (Gopher). A flower that has wilted, a plate that wants washing, a letter to be folded, a parcel to be tied up:
// all of that goes on a pile, for later, and the pile leans. Gopher waves goodbye and dives into its hole. One look
// out again. Oh! The pile! In one second there are four of it all over it: up it all flies, and down it comes, from
// the bottom to the top, tied up, folded, washed and in bloom. And they're gone. A last look: well, that was easy.
//
// (Go keeps a "defer" for the last moment, too.) With no room beside it the things pile up on its head.

import { env, wait, animate, lerp, clamp, easeOut, isCurrent, rand } from '../core.js';
import { setShape, pulse } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { drawTurned } from './weapons.js';
import { diveIn, moundOf, popOut } from './burrow.js';
import { seat } from './hitchhike.js';
import { itsTurn } from './nowandthen.js';
import { folkOf, POP } from './gopherfolk.js';
import { sideFor } from './roomalong.js';

const AWAY = 17;                 // from its middle to the pile's (its pixels)
const K = { g: '#6FBF5A', G: '#3F8A3B', t: '#8F8B62', T: '#6E6A4A', y: '#FFD34D', r: '#F26D6D', R: '#D64550', b: '#A98B78', o: '#C9693B', O: '#A34F2A',
  w: '#F6F8FC', W: '#CFD6E2', m: '#8A6B3E', M: '#A98654', e: '#FFF6DF', E: '#D9CBA8', c: '#C99A62', C: '#A87C48', d: '#B08B5A', i: '#4C4458', p: '#E2374A', P: '#FF7C8A' };
const art = (rows, w) => sprite(rows, K, -(w >> 1), -(rows.trim().split('\n').length - 1));
// What it leaves for later, from the bottom of the pile to the top: how it is now, how it will be, how high it is as
// something to stand on, and how it lies on the pile (its pixels to the side, and turned).
const THINGS = [
  { tall: 7, dx: 0, turn: 0, was: art(`
ccc..cccc
cCcccccCc
ccccccccc
cCccccccc
ccccccCcc
cccCccccc
CCCCCCCCC`, 9), is: art(`
..pp.pp..
ccccpcccc
ccccpcccc
ppppPpppp
ccccpcccc
ccccpcccc
CCCCpCCCC`, 9) },
  { tall: 5, dx: 1, turn: 0.1, was: art(`
.ee..eee.
eeEee.ee.
.eiiEeiee
eeeeiieE.
.EeEE.ee.`, 9), is: art(`
eEeeeeeEe
eeEeeeEee
eeeEpEeee
eeeeeeeee
EEEEEEEEE`, 9) },
  { tall: 3, neat: 2, dx: -1, turn: -0.12, was: art(`
...mM.m....
wwmmMmmwwww
.WWWmWWWWW.`, 11), is: art(`
...........
wwwwwwwwwww
.WWWWWWWWW.`, 11) },
  { tall: 11, dx: 2, turn: 0.16, was: art(`
.........
.........
.........
..tt.....
.tT.t....
rb..t....
b...T....
.ooooooo.
..ooooo..
..oOooo..
..OOOOO..`, 9), is: art(`
...r.r...
..rryrr..
...ryr...
..rr.rr..
....g....
.gg.g.gg.
..gggGg..
.ooooooo.
..ooooo..
..oOooo..
..OOOOO..`, 9) },
];
const SPARKLE = ['#FFFFFF', '#FFE27A', '#BDE9F7'];

// The pile as a prop: `at()` its foot on screen. Each thing lies at (x, up), its pixels from there, turned.
function pileProp(me, at) {
  const prop = { kind: 'laterpile', owner: me, list: [], lean: 0, drawFront(now) {
    const q = at(), s = me.s;
    if (!q) return;
    const ctx = env.ctx;
    ctx.save();
    ctx.translate(Math.round(q.x), Math.round(q.y)); ctx.rotate(prop.lean);
    for (const it of prop.list) {
      if (it.size <= 0) continue;
      ctx.save(); ctx.translate(it.x * s, -it.up * s); ctx.scale(it.size, it.size);
      drawTurned(it.done ? it.thing.is : it.thing.was, 0, -s / 2, s, it.turn, null, now);
      ctx.restore();
    }
    ctx.restore();
  } };
  props.add(prop);
  return prop;
}
const heightTo = n => THINGS.slice(0, n).reduce((h, q) => h + q.tall, 0);
const neatTo = n => THINGS.slice(0, n).reduce((h, q) => h + (q.neat ?? q.tall), 0);     // done, they stand a little lower

export async function later(g) {
  const me = g.me, s = me.s, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const side = sideFor(me, AWAY + 9), folk = folkOf(g);
  const at = () => (side ? { x: me.x + side * AWAY * s, y: me.y } : { ...seat(me) });
  const pile = pileProp(me, at);
  let mound = null;
  try {
    setShape(me, 'normal', 'front');
    // Things to do keep coming. Later!
    let swing = 0;
    for (const [i, thing] of THINGS.entries()) {
      const it = { thing, x: -side * AWAY, up: 46, turn: 0, size: 0, done: false }, quick = 1 - i * 0.16;
      if (!side) it.x = 0;
      pile.list.push(it);
      p.eyes = 'up';
      const head = side ? 19 : heightTo(i) + 1;
      await animate(330 * quick, g, t => { it.up = lerp(46, head, t * t); it.size = Math.min(1, 0.2 + t * 3); it.turn = 0.3 * Math.sin(t * 7); });
      pulse(me, 'squash');
      it.up = head;
      await wait(260 * quick, g);
      if (!i && side) { const word = say(g, 'Later!', 800); word.catch(() => {}); }
      // Onto the pile with it, without looking.
      p.eyes = i % 2 ? 'closed' : side > 0 ? 'left' : 'right';
      p[side > 0 ? 'armR' : 'armL'] = 'up';
      const from = { x: it.x, up: it.up, turn: it.turn }, up = heightTo(i);
      await animate((side ? 420 : 160) * quick, g, t => {
        it.x = lerp(from.x, thing.dx, t); it.up = lerp(from.up, up, t) + (side ? 14 * 4 * t * (1 - t) : 0); it.turn = lerp(from.turn, side * thing.turn, t);
      });
      p.armL = p.armR = 'side';
      swing = 0.05 + i * 0.035;
      const w = swing;
      await animate(300 * quick, g, t => { pile.lean = w * Math.sin(t * Math.PI * 2) * (1 - t) + side * i * 0.012; });
    }
    // Off it goes.
    p.eyes = 'center';
    p.armR = 'up'; await wait(170, g); p.armR = 'hold'; await wait(130, g); p.armR = 'up'; await wait(170, g); p.armR = 'side';
    const sway = (async () => { for (;;) await animate(1500, g, t => { if (pile.lean !== null) pile.lean = side * 0.036 + 0.035 * Math.sin(t * 2 * Math.PI); }); })();
    sway.catch(() => {});
    if (side) { mound = moundOf(me); await diveIn(g, mound); } else await wait(300, g);
    // Nothing. Only the pile. And then...
    await animate(300, g, t => { if (mound) mound.w = 7 * (1 - t); });
    await wait(650, g);
    const out = side ? folk.add({ x: 0, on: false }) : { c: me, g };
    if (side) await folk.up(g, out, { to: 0.45, ms: 170 });
    out.c.pose.eyes = side > 0 ? 'right' : side ? 'left' : 'up';
    await wait(420, g);
    out.c.pose.eyes = 'wide';
    const oh = side ? say(out.g, 'Oh!', 500) : wait(500, g);
    oh.catch(() => {});
    await animate(380, g, t => { if (side) out.up = 2.5 * Math.sin(Math.PI * t); });
    await oh;
    if (side) await folk.down(g, out, 90);
    await allAtOnce(g, pile, folk, side);
    // They're gone again. One look out of the hole.
    if (side) {
      await wait(260, g);
      await folk.up(g, out, { to: 0.3, ms: 240 });
      out.c.pose.eyes = side > 0 ? 'right' : 'left';
      await wait(520, g);
      out.c.pose.eyes = 'closed'; out.c.pose.armL = 'up';
    } else p.eyes = 'closed';
    for (let i = 0; i < 3; i++) { const q = at(); fx.star(q.x + rand(-6, 6) * s, q.y - rand(8, 28) * s, 500 + i * 120); }
    await wait(620, g);
    // Everything done, off with it.
    for (const it of [...pile.list].reverse()) {
      const q = at();
      fx.burst(q.x, q.y - (it.up + it.thing.tall / 2) * s, s, SPARKLE, 7, 6, 0, 300);
      it.size = 0;
      await wait(70, g);
    }
    if (side) { await folk.down(g, out, 120); await popOut(g, mound); }
    else await wait(200, g);
  } finally {
    folk.done();
    props.delete(pile);
    if (mound) props.delete(mound);
    if (isCurrent(g)) { Object.assign(me, { sink: 0, rot: 0, jump: 0, rotAround: 'feet' }); Object.assign(p, { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' }); setShape(me, 'normal', 'front'); }
  }
  await wait(200, g);
}

// Four of it, everywhere at the same time: everything goes up, and comes down done.
async function allAtOnce(g, pile, folk, side) {
  const me = g.me, s = me.s, little = Math.max(1, Math.round(s / 2)), x0 = side * AWAY;
  const busy = [0, 1, 2, 3].map(i => folk.add({ x: 0, up: 0, view: i % 2 ? 1 : -1, s: little, on: false })), scale = s / little;
  pile.lean = null;
  busy.forEach(f => { f.on = true; f.c.pose.legs = 'walk'; });
  fx.burst(me.x, me.y - 2 * s, s, POP, 14, 12, 0, 320);
  const from = pile.list.map(it => ({ ...it }));
  const ms = 1250;
  await animate(ms, g, t => {
    // Each runs round the pile, now in front of it, now up on top of it, now on the other side.
    busy.forEach((f, i) => {
      const a = t * 5.5 + i / 4, k = a % 1, leg = Math.floor(a) % 2 ? -1 : 1, come = Math.min(1, t * 6, (1 - t) * 6);
      const x = x0 + leg * lerp(-9, 9, k), up = 34 * Math.sin(Math.PI * k) * (0.45 + 0.55 * ((i * 3) % 4) / 3);
      f.x = lerp(0, x, come) * scale; f.up = up * come * scale;
      f.c.pose.stride = t * 60 + i;
      f.c.face = leg; f.c.target.face = leg;
    });
    pile.list.forEach((it, i) => {
      const n = pile.list.length, up = clamp(t * 3.2, 0, 1), start = 0.34 + i * 0.13, down = clamp((t - start) / 0.16, 0, 1), high = 24 + heightTo(i) + i * 3;
      // Done from the top down, while it's all in the air.
      if (!it.done && t > 0.2 + (n - 1 - i) * 0.05) { it.done = true; const q = me.x + (side * AWAY + it.x) * s; fx.star(q, me.y - it.up * s, 420); fx.burst(q, me.y - it.up * s, s, SPARKLE, 6, 8, 0, 260); }
      it.up = lerp(lerp(from[i].up, high, easeOut(up)), neatTo(i), down * down);
      it.x = lerp(from[i].x, 0, up); it.turn = lerp(from[i].turn, 0, down) + (down ? 0 : 0.35 * Math.sin(t * 22 + i * 2) * up);
      if (down >= 1 && !it.landed) { it.landed = true; fx.burst(me.x + (side * AWAY) * s, me.y - it.up * s, s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 240); }
    });
  });
  pile.list.forEach((it, i) => Object.assign(it, { x: 0, up: neatTo(i), turn: 0 }));
  busy.forEach(f => { f.on = false; });
  fx.burst(me.x, me.y - 2 * s, s, POP, 12, 9, 0, 300);
  pile.lean = 0;
}

export default {
  label: 'Does it at the last moment',
  async idle(g) {
    if (itsTurn(g.me, 'later', 8, 16)) await later(g);
  },
};
