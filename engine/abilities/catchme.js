// "Run, run, as fast as you can! You can't catch me, I'm the Gingerbread Man!" Now and then the
// Gingerbread Man picks a friend standing about and teases it into a chase that it can never win.
// On a straight stretch (where one of them stands, or the floor) he pops up in front of it, sticks
// out his tongue and calls out his rhyme; the friend gives chase, but he's off far faster, waits at
// the other end wiggling and teasing, and as the friend lunges for him he leaps right over its head
// with a somersault. The friend grabs at thin air, looks about, turns and comes after him again, and
// runs out of puff halfway, panting. He gives a last "You can't catch me!" and a hop for joy.
//
// Playing with another companion needs the host's hooks.playWith (runtime/index.js) and only what
// every companion has (walking, a hop, a pose); chase() is the game itself, with both run tokens
// (his first), for the gallery. With nobody free to play, he calls his rhyme to nobody in
// particular, dashes off a little way and back, and giggles.

import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { may, env, wait, animate, tick, clamp, rand, chance, pick } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo, hopTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { BANG } from '../props.js';
import { say, saying } from '../speech.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { flipLeap } from './flipdown.js';

const AGAIN = 2.5 * 60000;          // at most once in this long (ms), at normal activity
const LENGTH = 64;                  // the stretch they run along, in their pixels
const AHEAD = 20;                   // his head start
const SKIP = new Set(['text', 'caret', 'pill', 'chair', 'bed', 'top']);   // no room to run on these
const SWEAT = ['#BFE6FF', '#8FCFF5'];
export const RHYME = [saying('Run, run, as fast as you can!'), saying('You can\'t catch me, I\'m the Gingerbread Man!')];

// A straight, visible stretch `len` of their pixels long: on a surface one of them stands on, or
// the floor, from near where they are toward the side with more room. { ledge, x0, dir, len } (x0
// its start, dir the way along it), or null.
export function stretchFor(players, len = LENGTH) {
  const s = env.S, L = len * s, ids = new Set();
  for (const ledge of [...players.map(o => baseOf(o.anchor)), FLOOR]) {
    const q = ledge.geom();
    if (!q || ids.has(ledge.id) || SKIP.has(ledge.kind)) continue;
    ids.add(ledge.id);
    const lo = q.x1 + 12 * s, hi = (ledge.id === FLOOR.id ? castleLeft() : q.x2) - 12 * s;
    if (hi - lo < L) continue;
    const near = players.find(o => baseOf(o.anchor).id === ledge.id)?.x ?? (lo + hi) / 2;
    const dir = near - lo > hi - near ? -1 : 1, x0 = clamp(near, dir > 0 ? lo : lo + L, dir > 0 ? hi - L : hi);
    const points = [0, AHEAD * s, L / 3, 2 * L / 3, L].map(d => ({ x: x0 + dir * d, y: q.y }));
    if (!canMakeRoom([players[1], players[0]], 14 * s, points)) continue;
    if ([x0, x0 + dir * L / 2, x0 + dir * L].every(x => visibleOn(ledge, x, q.y, s))) return { ledge, x0, dir, len: L };
  }
  return null;
}

// Facing `toward` (a companion, or a direction) with his tongue out, wiggling from side to side
// with his hands up by his face (and hopping, with `hops`), for ms.
export async function tease(g, toward, ms, { hops = false } = {}) {
  const me = g.me, p = me.pose, dir = typeof toward === 'number' ? toward : Math.sign(toward.x - me.x) || 1;
  setShape(me, 'normal', 'front');
  Object.assign(p, { variant: 'tongue', eyes: dir > 0 ? 'right' : 'left' });
  me.rotAround = 'feet';
  try {
    await animate(ms, g, t => {
      const k = Math.sin(t * ms / 1000 * 2 * Math.PI * 2.2);
      me.rot = 0.1 * k;
      p.armL = k > 0 ? 'up' : 'hold'; p.armR = k > 0 ? 'hold' : 'up';
      if (hops) me.jump = Math.abs(k) * 2.5 * me.s;
    });
  } finally {
    me.rot = 0; me.jump = 0;
    Object.assign(p, { variant: null, armL: 'side', armR: 'side' });
  }
}

// Moves them about inside the game (a leap, a lunge), off their spots meanwhile; then each stays
// where it ended up on the ledge.
async function offSpot(ledge, members, run) {
  for (const o of members) o.moving = true;
  try { await run(); } finally {
    const q = ledge.geom();
    for (const o of members) { o.moving = false; if (q) o.anchor = { ledge, dx: o.x - q.x1, rest: 'stand' }; }
  }
}

// He says it while teasing.
const teaseSaying = (g, toward, text, ms) => Promise.all([tease(g, toward, ms), say(g, text, ms - 200)]);

// The friend notices: a "!" over it, a start, its eyes on him.
function notice(F, G) {
  const s = F.s;
  F.pose.eyes = G.x > F.x ? 'right' : 'left';
  pulse(F, 'stretch');
  fx.emit({ kind: 'sprite', art: BANG, x: F.x, y: (F.bbox?.t ?? F.y - 12 * s) - 6 * s, vy: -3 * s, life: 700, scale: Math.max(1, Math.round(s * 0.8)) });
}

// Out of puff: it pants, bobbing, with sweat drops flying off it.
async function pant(gF, ms) {
  const F = gF.me, s = F.s, end = clockNow() + ms;
  F.pose.eyes = 'closed';
  let next = 0;
  try {
    while (clockNow() < end) {
      await tick(gF);
      const now = clockNow();
      F.bob = Math.floor(now / 150) % 2 ? -Math.max(1, Math.round(s * 0.5)) : 0;
      if (now > next) {
        next = now + rand(220, 380);
        const top = F.bbox?.t ?? F.y - 12 * s, side = chance(0.5) ? 1 : -1;
        fx.emit({ kind: 'square', x: F.x + side * rand(2, 5) * s, y: top + 2 * s, vx: side * rand(6, 12) * s, vy: -rand(8, 14) * s, g: 60 * s,
          life: rand(380, 560), size: rand(0.5, 0.8), color: pick(SWEAT), fade: 1 });
      }
    }
  } finally { F.bob = 0; F.pose.eyes = 'center'; }
}

// The chase, with both run tokens (his first).
export async function chase(gG, gF) {
  const G = gG.me, F = gF.me, s = env.S;
  standHere(G); standHere(F);
  const track = stretchFor([F, G]);
  if (!track) { notice(F, G); await teaseSaying(gG, F, RHYME[1], 2400); return; }   // no room to run: just the teasing
  const { ledge, x0, dir, len } = track;
  const at = x => { const q = ledge.geom(); return q && { ledge, dx: x - q.x1, rest: 'stand' }; };
  const on = o => o.anchor && baseOf(o.anchor).id === ledge.id;
  // The friend at one end, and he pops up a little way in front of it.
  await Promise.all([travelTo(at(x0), gF), travelTo(at(x0 + dir * AHEAD * s), gG)]);
  if (!on(G) || !on(F)) return;
  const y = ledge.geom()?.y ?? G.y;
  if (hooks.makeRoom?.([G, F, ...[1, 2, 3].map(k => ({ x: x0 + dir * k * len / 3, y }))], 14 * s) === false) return;
  // The rhyme, and the friend's had enough.
  F.pose.eyes = dir > 0 ? 'right' : 'left';
  await teaseSaying(gG, F, RHYME[0], 1900);
  notice(F, G);
  await teaseSaying(gG, F, RHYME[1], 2400);
  // Off he runs, far faster, and the friend after him. At the other end he waits, teasing, until
  // it comes lunging at him, and leaps right over its head.
  const far = x0 + dir * (len - 2 * s), stop = far - dir * 26 * s;
  let arrived = false;
  G.hurry = F.hurry = true;
  try {
    await Promise.all([
      (async () => {
        await travelTo(at(far), gG, 'walk');
        while (!arrived) await tease(gG, F, 450, { hops: true });
      })(),
      (async () => {
        await wait(350, gF);
        await travelTo(at(stop), gF, 'walk');
        arrived = true;
      })(),
    ]);
  } finally { G.hurry = F.hurry = false; }
  if (!on(G) || !on(F)) return;
  const landX = clamp(F.x - dir * 40 * s, Math.min(x0, x0 + dir * len), Math.max(x0, x0 + dir * len));
  const tall = F.shapes.normal.bh + F.shapes.normal.leg, lunge = F.x + dir * 8 * s;
  await offSpot(ledge, [G, F], () => Promise.all([
    flipLeap(gG, () => { const q = ledge.geom(); return q && { x: landX, y: q.y }; }, { over: tall + 4, tada: false }),
    (async () => { await wait(60, gF); await hopTo(() => { const q = ledge.geom(); return q && { x: lunge, y: q.y }; }, gF); })(),
  ]));
  // It grabbed at thin air: where did he go? Round it turns, and comes after him again...
  await Promise.all([
    tease(gG, F, 1200),
    (async () => { for (const e of [dir > 0 ? 'right' : 'left', 'up', dir > 0 ? 'left' : 'right']) { F.pose.eyes = e; await wait(380, gF); } notice(F, G); await wait(250, gF); })(),
  ]);
  await travelTo(at(landX + dir * 26 * s), gF, 'walk');
  // ...and runs out of puff.
  await Promise.all([pant(gF, 1800), teaseSaying(gG, F, 'You can\'t catch me!', 1900)]);
  // A little hop for joy.
  setShape(G, 'normal', 'front');
  Object.assign(G.pose, { armL: 'up', armR: 'up', eyes: 'closed' });
  await happyHop(gG, 2);
  Object.assign(G.pose, { armL: 'side', armR: 'side', eyes: 'center' });
}

// Nobody to play with: the rhyme to nobody in particular, a dash a little way and back, and a
// giggle.
async function alone(g) {
  const me = g.me, p = me.pose, s = me.s;
  standHere(me);
  const dir = chance(0.5) ? 1 : -1;
  await teaseSaying(g, dir, RHYME[0], 1900);
  const a = me.anchor, base = a && baseOf(a), q = base?.geom();
  if (q) {
    const room = 22 * s, side = me.x + room < q.x2 - 10 * s ? 1 : -1, x0 = me.x;
    const spot = x => { const q = base.geom(); return q && { ledge: base, dx: x - q.x1, rest: 'stand' }; };
    me.hurry = true;
    try {
      await travelTo(spot(x0 + side * room), g, 'walk');
      await travelTo(spot(x0), g, 'walk');
    } finally { me.hurry = false; }
  }
  Object.assign(p, { variant: 'tongue', eyes: 'closed' });
  await wait(500, g);
  Object.assign(p, { variant: null, eyes: 'center' });
}

// He wiggles his shoulders, sticks out his tongue and checks both sides.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  try {
    await animate(2000, g, t => {
      me.rot = 0.1 * Math.sin(2 * Math.PI * t);
      me.jump = Math.abs(me.rot) * 5 * me.s;
    });
    p.variant = 'tongue';
    p.eyes = 'left';
    await wait(1400, g);
    p.eyes = 'right';
    await wait(1400, g);
    p.eyes = 'center';
    await wait(750, g);
  } finally {
    Object.assign(me, { rot: 0, jump: 0 });
    Object.assign(p, { variant: null, eyes: 'center' });
  }
}

export default {
  label: 'Catch me!',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    // With a friend standing about, now and then (less often, or never, as the screen's pace for
    // getting together says); asked to (the preview's test button), whenever one is free.
    const me = g.me, due = !me.idle || clockNow() - (me.chasedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due && !me.evil ? cast.filter(o => free(me, o) && o.idle).sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x)) : [];
    const friend = friends.find(o => stretchFor([o, me]));
    if (friend && hooks.playWith?.(me, [friend], ([gG, gF]) => chase(gG, gF))) { me.chasedAt = clockNow(); return; }
    await alone(g);
  },
};
