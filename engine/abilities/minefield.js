// Hide and seek with a little mine. It rolls along and lays tiles, the friend shuts its eyes, and it hides under one of them. The
// friend hops from tile to tile, and every one it stands on turns over: nothing, nothing, 1. So it's under the next one. Now the friend either
// thinks about that and sticks a flag on it, or doesn't.
//
// With nobody about it hides all the same, and has a look now and then whether somebody comes.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has. seek() is the game
// with every run token, its own first, for the gallery.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, chance, rand, easeOut, easeInOut, isCurrent } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { footing } from './footing.js';
import { goAlong } from './goalong.js';
import { confetti } from './confetti.js';
import { coat } from './paintover.js';
import { PITCH, TALL, tileRow, hopTo, level, HIDDEN, PEEK, flagProp, plant, onHead, roomFor } from './tiles.js';
import { kaboom, smoulder } from './kaboom.js';

const AGAIN = 7 * 60000;         // with a friend at most once in this long (ms), at normal activity, whichever of its moves it was
const NEAR = 90;                 // how far off a friend may stand (its pixels)
const MOST = 7, LEAST = 5;       // how many tiles
const HALF = 7.5;                // half of it, spikes and all

// How many tiles fit beside a friend, on the side the mine is on, with room for the mine at their end.
function fitting(me, F) {
  const base = baseOf(F.anchor), q = base.geom(), s = me.s, side = Math.sign(me.x - F.x) || 1;
  if (!q || q.at || base.kind === 'text') return 0;
  const end = side > 0 ? (base === FLOOR ? Math.min(q.x2, castleLeft()) : q.x2) : q.x1;
  return Math.min(MOST, Math.floor((Math.abs(end - F.x) / s - F.shapes.normal.bw / 2 * F.s / s - 2 - 2 * HALF - 3) / PITCH));
}

// Out of the ground, up into the air and down behind tile k: that's it, gone. d: where it stands off its place now (screen pixels).
async function hide(g, foot, d0, d1) {
  const me = g.me, s = me.s;
  pulse(me, 'squash'); await wait(120, g);
  await animate(430, g, t => {
    foot.by(lerp(d0, d1, Math.min(1, t * 1.25)));
    level(me, HIDDEN * t + 17 * 4 * t * (1 - t));
  });
  level(me, HIDDEN);
}
// And out again.
const comeOut = (g, ms = 260) => animate(ms, g, t => level(g.me, HIDDEN * (1 - easeOut(t)) + 9 * Math.sin(t * Math.PI)));

export async function seek([g, fF], clever = chance(0.5)) {
  const me = g.me, F = fF.me, p = me.pose, s = me.s;
  standHere(me); standHere(F);
  if (!me.anchor || !F.anchor) return;
  const base = baseOf(F.anchor), n = fitting(me, F), side = Math.sign(me.x - F.x) || 1, there = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right';
  if (n < LEAST) return;
  const x0 = F.x + side * (F.shapes.normal.bw / 2 * F.s + (2 + PITCH / 2) * s), hidden = n - 3, small = n > 5 ? hidden + 2 : -1;      // (a smaller one further on: that makes a 2)
  let row = null, flag = null, bang = null;
  try {
    setShape(me, 'normal', 'front');
    row = tileRow(me, base, x0, side, n, small > 0 ? [hidden, small] : [hidden]);
    // Along the ledge, and the tiles come up behind it.
    F.pose.eyes = there;
    const q0 = row.at(0);
    if (side * (me.x - q0.x) > 6 * s || side * (me.x - q0.x) < 0) await goAlong(g, base, q0.x + side * 2 * s);
    const lay = { kind: 'laying', owner: me, alpha: 1, draw() { for (let k = 0; k < n; k++) if (side * (me.x - row.at(k).x) > PITCH * s) row.rise(k); } };
    props.add(lay);
    try { await goAlong(g, base, row.at(n - 1).x + side * (TALL / 2 + HALF + 0.5) * s); } finally { props.delete(lay); }
    for (let k = 0; k < n; k++) row.rise(k);
    setShape(me, 'normal', 'front');
    p.eyes = back; p.variant = 'grin';
    await wait(320, g);
    F.pose.eyes = 'closed';
    const count = say(fF, '1, 2, 3!', 700); count.catch(() => {});
    await wait(260, g);
    const foot = footing(me);
    await hide(g, foot, 0, row.at(hidden).x - me.x);
    row.small = false;
    row.tiles[hidden].press = 1; await wait(90, g); row.tiles[hidden].press = 0;
    await count;
    // Off the friend goes.
    F.pose.eyes = 'center'; await wait(220, g);
    F.pose.eyes = there;
    const f0 = footing(F), top = k => () => row.top(k) * s, dist = k => row.at(k).x - f0.at().x;
    let at = { d: 0, h: 0 };
    const step = async k => {
      await hopTo(g, F, f0, at, { d: dist(k), h: top(k) }, { high: 5, ms: 300 });
      at = { d: dist(k), h: row.top(k) * s };
      row.tiles[k].press = 1; F.jump = row.top(k) * s; pulse(F, 'squash');
      await wait(90, g);
      row.tiles[k].press = 0; F.jump = row.top(k) * s;
    };
    for (let k = 0; k < hidden; k++) {
      await step(k);
      row.open(k);
      F.pose.eyes = 'down';
      await wait(k < hidden - 1 ? 230 : 520, g);
      F.pose.eyes = there;
      if (k < hidden - 1) await wait(110, g);
    }
    // A 1. There's something next to it.
    p.eyes = back;
    for (const eyes of ['down', there, 'down', there]) { F.pose.eyes = eyes; await wait(250, g); }
    const field = () => ({ x: row.at(hidden).x, y: row.at(hidden).y - TALL * s });
    if (clever) {
      flag = flagProp(me, () => ({ x: F.x + side * 4 * F.s, y: F.y - F.jump - 6 * F.s }));
      await wait(260, g);
      await plant(g, flag, () => ({ x: field().x, y: field().y + 1 * s + row.tiles[hidden].press * s }));
      F.pose.eyes = 'wide';
      // Found. Up it comes, the tile on its way out and the flag on its head.
      for (let k = 0; k < 3; k++) { row.tiles[hidden].press = 1; await wait(70, g); row.tiles[hidden].press = 0; await wait(110, g); }
      row.open(hidden); row.tiles[hidden].gone = true;
      fx.burst(field().x, field().y + 4 * s, s, ['#8FA0EE', '#B9C6FA'], 8, 14, 30, 500);
      p.variant = 'blush'; p.eyes = 'up';
      flag.at = () => onHead(me);
      await comeOut(g);
      row.small = true;
      confetti(me.x, me.y - 16 * s, s, 20);
      for (let k = hidden + 1; k < n; k++) { row.open(k); await wait(150, g); }
      F.pose.eyes = 'closed';
      for (let k = 0; k < 2; k++) await animate(280, g, t => { F.jump = row.top(hidden - 1) * s + 4 * F.s * 4 * t * (1 - t); });
      F.pose.eyes = there;
      p.eyes = back; await wait(650, g);
      p.eyes = 'up'; await wait(500, g);
    } else {
      // Or it doesn't mean anything.
      F.pose.eyes = 'closed'; await wait(260, g);
      F.pose.eyes = there;
      await step(hidden);
      F.pose.eyes = 'center'; await wait(420, g);
      row.tiles[hidden].press = 1; F.jump = row.top(hidden) * s; F.pose.eyes = 'down';
      await wait(430, g);
      F.pose.eyes = 'wide'; await wait(200, g);
      row.tiles[hidden].gone = true;
      bang = kaboom(me, () => ({ x: field().x, y: field().y + 3 * s }), { size: 17, shards: 14 });
      // The friend goes back where it came from, by air, and black.
      coat(F, 'black', 2600).progress = 1;
      row.small = true;
      for (let k = hidden + 1; k < n; k++) row.open(k);
      p.variant = 'blush'; p.eyes = 'closed';
      const h0 = F.jump, d0 = at.d;
      F.rotAround = 'center'; F.pose.eyes = 'closed';
      const out = comeOut(g, 380); out.catch(() => {});
      await animate(900, g, t => {
        f0.by(lerp(d0, 0, t)); F.jump = h0 * (1 - t) + 26 * F.s * 4 * t * (1 - t); F.rot = -side * 2 * Math.PI * t;
        if (chance(0.3)) smoulder(F);
      });
      await out;
      Object.assign(F, { rot: 0, jump: 0, rotAround: 'feet' }); pulse(F, 'squash');
      fx.puff(F.x, F.y, F.s);
      F.pose.eyes = 'wide'; p.eyes = back;
      for (let k = 0; k < 4; k++) { smoulder(F); if (k === 1) { F.pose.eyes = 'closed'; } if (k === 2) F.pose.eyes = 'wide'; await wait(170, g); }
      p.eyes = 'down';
      await say(g, 'Oops.', 900);
      // It shakes the soot off.
      F.pose.eyes = 'closed';
      await animate(480, g, t => { F.rot = 0.12 * Math.sin(t * 28) * (1 - t); if (chance(0.5)) fx.emit({ kind: 'square', x: F.x + rand(-6, 6) * F.s, y: F.y - rand(2, 9) * F.s, vx: rand(-6, 6) * F.s, vy: rand(1, 6) * F.s, life: 420, size: 0.6, color: '#33323C', fade: 0.7 }); });
      F.rot = 0; F.pose.eyes = there;
      p.eyes = back; await wait(400, g);
    }
    // The tiles go down again, with a friend on one or without.
    const ms = row.drop(), d0 = at.d, d1 = dist(hidden) - side * (F.shapes.normal.bw / 2 * F.s + (HALF + 2) * s);      // (beside it, not in it)
    if (clever) await hopTo(g, F, f0, { d: d0, h: F.jump }, { d: d1, h: 0 }, { high: 4, ms: 340 });
    await wait(clever ? Math.max(0, ms - 340) : ms, g);
    if (flag) { F.pose.eyes = there; await wait(300, g); await animate(380, g, t => { flag.rot = side * 1.4 * t * t; flag.alpha = 1 - t * t; }); }
    p.variant = 'grin'; p.eyes = 'center'; await wait(420, g);
  } finally {
    for (const o of [row, flag, bang]) if (o) props.delete(o);
    if (isCurrent(g)) { Object.assign(me, { jump: 0, sink: 0, rot: 0 }); Object.assign(p, { variant: null, eyes: 'center' }); }
    if (isCurrent(fF)) { Object.assign(F, { jump: 0, rot: 0, rotAround: 'feet' }); F.pose.eyes = 'center'; }
  }
}

// Three tiles, and it's under the one in the middle: 1, it, 1. Nobody comes.
async function alone(g) {
  const me = g.me, p = me.pose, s = me.s, base = baseOf(me.anchor);
  let row = null;
  try {
    setShape(me, 'normal', 'front');
    row = tileRow(me, base, me.x - PITCH * s, 1, 3, [1]);
    row.small = false;
    p.eyes = 'left'; row.rise(0); await wait(220, g); p.eyes = 'right'; row.rise(2); await wait(300, g);
    p.eyes = 'center'; p.variant = 'grin';
    const foot = footing(me);
    row.rise(1);
    await hide(g, foot, 0, 0);
    await wait(700, g);
    let h = HIDDEN;
    const peek = async (to, eyes, ms) => { const a = h; h = to; p.eyes = eyes; await animate(200, g, t => level(me, lerp(a, to, easeInOut(t)))); await wait(ms, g); };
    await peek(PEEK, 'left', 520); await peek(PEEK, 'right', 520); await peek(HIDDEN, 'right', 650);
    // The numbers might help.
    row.open(0); await wait(200, g); row.open(2); await wait(700, g);
    await peek(PEEK, 'left', 420); await peek(PEEK, 'right', 420);
    p.variant = 'asleep'; await peek(PEEK, 'down', 800);
    // Well, then.
    p.variant = 'asleep'; p.eyes = 'closed';
    const ms = row.drop();
    await animate(ms, g, t => level(me, PEEK * (1 - t)));
    level(me, 0); p.eyes = 'center'; await wait(450, g);
  } finally {
    if (row) props.delete(row);
    if (isCurrent(g)) { Object.assign(me, { jump: 0, sink: 0 }); Object.assign(p, { variant: null, eyes: 'center' }); }
  }
}

export default {
  label: 'Hide-and-seek',
  size: ['small', 'big'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    const q = me.anchor && baseOf(me.anchor).geom();
    if (!q || q.at) return;
    // A friend only now and then (as the screen's pace for getting together says); asked to (a Show me), whenever there is one.
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x);
    const F = due && cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s && fitting(me, o) >= LEAST).sort((a, b) => off(a) - off(b))[0];
    if (F && hooks.playWith?.(me, [F], seek)) { me.metAt = clockNow(); return; }     // together from here
    if (await roomFor(g, PITCH * 1.5 + 2)) await alone(g);
  },
};
