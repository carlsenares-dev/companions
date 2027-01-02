// Racing Clawd, crab against crab (Ferris). When Clawd is on screen and free, it challenges it: a
// claw pointed at Clawd, a "!" over Clawd. They line up on a surface with room (Clawd, the smaller
// crab, with a head start), a countdown pops up over them in traffic-light colors (3, 2, 1, GO) and
// both scuttle sideways as fast as they can to the finish, kicking up dust, each surging and tiring
// in its own rhythm, so either can win.
// The winner throws its arms up under a shower of stars; the other cheers it with a heart.
//
// Playing with another companion needs the host's hooks.playWith (see runtime/index.js). With nobody
// to race, it looks around for a rival and does a quick warm-up sprint on its own instead.

import { canMakeRoom } from '../records.js';
import { clockNow } from '../clock.js';
import { env, tick, wait, animate, clamp, rand, isCurrent, still } from '../core.js';
import { together, sameSurface } from './company.js';
import { standingBy } from './recipient.js';
import { cast } from '../companion.js';
import { travelTo, arrive, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn } from '../world.js';
import { hooks, happyHop } from '../acts.js';
import { PARTY_COLORS } from '../game-art.js';
import { BANG } from '../props.js';
import * as fx from '../particles.js';

const RIVAL = 'clawd';
const LENGTH = 56;               // the track, in crab pixels
const HEAD = 20;                 // Clawd's head start
const AGAIN = 90000;             // on its own, at most one race in this long (ms)
const SPEED = 30;                // racing speed, crab pixels per second (walking is about 12)
const LIGHTS = ['#FF4D4D', '#FFD23F', '#5BEA4F'];
const DIGITS = {
  3: ['xxx', '..x', 'xxx', '..x', 'xxx'], 2: ['xxx', '..x', 'xxx', 'x..', 'xxx'], 1: ['.x.', 'xx.', '.x.', '.x.', 'xxx'],
  go: ['xxx.xxx', 'x...x.x', 'x.x.x.x', 'x.x.x.x', 'xxx.xxx'],
};
const SKIP = new Set(['text', 'caret', 'pill', 'chair', 'bed']);   // no room to race on these

// Rows of x's as sprite pixels in one color.
const sprite = (rows, color) => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === 'x' ? [[c, r, color]] : [])));

// Clawd, if it's on screen and standing around.
const rivalOf = me => cast.find(o => o.design.id === RIVAL && standingBy(me, o)) || null;

// A straight, visible stretch for the race: on a surface one of them stands on, or the floor,
// from near where they are toward the side with more room.
function trackFor(players) {
  const s = env.S, len = LENGTH * s, ids = new Set();
  for (const ledge of [...players.map(o => baseOf(o.anchor)), FLOOR]) {
    const q = ledge.geom();
    if (!q || ids.has(ledge.id) || SKIP.has(ledge.kind)) continue;
    ids.add(ledge.id);
    const lo = q.x1 + 12 * s, hi = (ledge.id === FLOOR.id ? castleLeft() : q.x2) - 12 * s;
    if (hi - lo < len) continue;
    const here = players.find(o => baseOf(o.anchor).id === ledge.id), near = here ? here.x : (lo + hi) / 2;
    const dir = near - lo > hi - near ? -1 : 1;
    const x0 = clamp(near, dir > 0 ? lo : lo + len, dir > 0 ? hi - len : hi);
    const points = [0, HEAD * s, len / 3, 2 * len / 3, len].map(d => ({ x: x0 + dir * d, y: q.y }));
    if (!canMakeRoom([players[1], players[0]], 14 * s, points)) continue;
    if ([x0, x0 + dir * len].every(x => visibleOn(ledge, x, q.y, s))) return { ledge, x0, dir, len };
  }
  return null;
}

// Something popping up over them and floating off (a countdown digit).
function pop(rows, color, x, y, s) {
  const k = Math.max(1, Math.round(s * 0.8));
  fx.emit({ kind: 'sprite', art: sprite(rows, color), x: x - rows[0].length * k / 2, y, vy: -4 * s, life: 650, scale: k, fade: 1 });
}

async function race([gF, gC]) {
  const F = gF.me, C = gC.me, track = trackFor([C, F]);
  if (!track) return;
  const { ledge, x0, dir, len } = track, s = env.S, finish = x0 + dir * len;
  const at = x => { const q = ledge.geom(); return q && { ledge, dx: x - q.x1, rest: 'stand' }; };
  const [startF, startC] = together([gF, gC]);
  // The challenge: it points a claw at Clawd, who notices.
  const toward = (a, b) => (b.x > a.x ? 'right' : 'left');
  F.pose.eyes = toward(F, C); C.pose.eyes = toward(C, F);
  F.pose[C.x > F.x ? 'armR' : 'armL'] = 'hold';
  fx.emit({ kind: 'sprite', art: BANG, x: C.x, y: C.y - 12 * s, vy: -3 * s, life: 700, scale: Math.max(1, Math.round(s * 0.8)) });
  await wait(700, startF);
  F.pose.armL = F.pose.armR = 'side';
  // To the start: Clawd, the smaller crab, gets a head start (so they don't stand on each other),
  // and runs a little slower to make up for it.
  const head = HEAD * s;
  await Promise.all([travelTo(at(x0), startF), travelTo(at(x0 + dir * head), startC)]);
  still(startF);
  if (!sameSurface(F, C)) return;
  for (const m of [F, C]) m.pose.eyes = dir > 0 ? 'right' : 'left';
  // Anyone else standing on the track steps aside.
  const y = ledge.geom()?.y ?? F.y;
  if (hooks.makeRoom?.([F, C, ...[1, 2, 3].map(k => ({ x: x0 + dir * k * len / 3, y }))], 14 * s) === false) return;
  await wait(300, startF);
  // The countdown over the two of them, then GO.
  const mid = x0 + dir * head / 2, top = Math.min(F.bbox?.t ?? F.y - 12 * s, C.bbox?.t ?? C.y - 8 * s) - 9 * s;
  for (const [i, n] of [3, 2, 1].entries()) { pop(DIGITS[n], LIGHTS[i], mid, top, s); await wait(600, startF); }
  pop(DIGITS.go, LIGHTS[2], mid, top, s);
  fx.burst(mid, top + 2 * s, s, PARTY_COLORS, 10, 10, 0, 500);
  still(gC);                                                // (picked up before it begins, there's no race; later on the crab runs it alone)
  // The race: each has its own rhythm of surging and tiring.
  const runners = [{ g: gF, me: F, pace: 1 }, { g: gC, me: C, pace: (len - head) / len }]
    .map((r, i) => ({ ...r, i, x: r.me.x, phase: rand(0, 2 * Math.PI), rate: rand(1.4, 2.6), dust: 0 }));
  for (const r of runners) { r.me.anchor = null; r.me.moving = true; }
  let winner = null, last = clockNow(), t = 0;
  try {
    while (!winner) {
      await tick(gF);
      const now = clockNow(), dt = Math.min(0.05, (now - last) / 1000), q = ledge.geom();
      last = now; t += dt;
      if (!q) return;                                       // its surface went away
      for (const r of runners) {
        if (!isCurrent(r.g)) continue;                      // picked up: out of the race
        const surge = 1 + 0.25 * Math.sin(t * r.rate + r.phase), start = Math.min(1, t / 0.3);
        r.x += dir * SPEED * s * r.pace * surge * start * dt;
        r.me.x = r.x; r.me.y = q.y;
        const step = Math.floor(now / 60 + r.i) % 2;
        r.me.pose.legs = step ? 'walkB' : 'walkA';
        r.me.bob = step ? -Math.max(1, Math.round(s * 0.4)) : 0;
        if (now > r.dust) {                                 // dust kicked up behind it
          r.dust = now + 110;
          fx.emit({ kind: 'square', x: r.x - dir * 6 * s, y: q.y - s, vx: -dir * rand(4, 9) * s, vy: -rand(2, 5) * s, life: 360, size: 0.7, color: '#D8CFC2', shrink: true, fade: 0.8 });
        }
        if (!winner && (r.x - finish) * dir >= 0) winner = r;
      }
    }
  } finally {
    for (const r of runners) {
      if (!isCurrent(r.g)) continue;
      r.me.bob = 0; r.me.pose.legs = 'stand';
      const spot = at(r.x);
      if (spot) arrive(r.me, spot); else r.me.moving = false;
    }
  }
  // Stars at the finish line, the winner cheers and the other congratulates it.
  const yEnd = ledge.geom()?.y ?? y;
  for (let k = 0; k < 4; k++) fx.star(finish, yEnd - (3 + k * 4) * s, 500 + k * 90);
  fx.burst(finish, yEnd - 8 * s, s, PARTY_COLORS, 16, 12, 20, 800);
  const loser = runners.find(r => r !== winner && isCurrent(r.g));
  await Promise.all([cheer(winner, true, loser), loser ? cheer(loser, false, winner) : null]);
}

// Two jumps for joy, arms punching out and up (a crab's raised claws too).
async function jumpForJoy(g) {
  const me = g.me, p = me.pose;
  for (let k = 0; k < 2; k++) {
    await animate(300, g, t => { me.jump = 4 * 2.4 * me.s * t * (1 - t); p.armL = p.armR = t < 0.5 ? 'hold' : 'up'; });
    me.jump = 0;
    await wait(80, g);
  }
}

async function cheer(r, won, other) {
  const me = r.me, g = r.g, p = me.pose;
  if (won) {
    p.eyes = 'closed';
    for (let k = 0; k < 4; k++) fx.star(me.x + rand(-7, 7) * me.s, me.y - rand(9, 16) * me.s, 600 + k * 100);
    await jumpForJoy(g);
  } else {
    if (other) p.eyes = other.me.x > me.x ? 'right' : 'left';
    await wait(350, g);
    fx.heart(me.x, me.y - 10 * me.s, me.s);
    await happyHop(g, 1);
  }
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  await wait(300, g);
}

// Nobody to race: it looks around for a rival, then sprints a short way and back to warm up.
async function warmUp(g) {
  const me = g.me, p = me.pose, a = me.anchor, base = a?.rest === 'stand' ? baseOf(a) : null, q = base?.geom();
  if (!q) return;
  const s = me.s, room = 16 * s, side = me.x + room < q.x2 - 10 * s ? 1 : -1, x0 = me.x;
  const spot = x => { const q = base.geom(); return q && { ledge: base, dx: x - q.x1, rest: 'stand' }; };   // none once it scrolled away
  for (const e of ['left', 'right']) { p.eyes = e; await wait(380, g); }
  p.eyes = 'center';
  me.hurry = true;
  try {
    await travelTo(spot(x0 + side * room), g, 'walk');
    await travelTo(spot(x0), g, 'walk');
  } finally { me.hurry = false; }
  // A puff of breath, and ready: two little jumps.
  fx.puff(me.x + side * 6 * s, me.y - 6 * s, s * 0.6);
  p.eyes = 'closed';
  await jumpForJoy(g);
  Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
}

export default {
  label: 'Races Clawd',
  size: ['small', 'medium'],
  // Who it does this with (Show me brings one on screen when none is: runtime/showme.js).
  roomForPair: (me, friend) => trackFor([friend, me]),
  partners: ['clawd'],
  async idle(g) {
    // On its own it races only now and then (a race is a big thing); asked to (the preview's test
    // button), it always does.
    const me = g.me, rival = rivalOf(me), due = !me.idle || clockNow() - (me.racedAt ?? -Infinity) > AGAIN;
    if (rival && due && trackFor([rival, me]) && hooks.playWith?.(me, [rival], race, { alone: true })) { me.racedAt = clockNow(); return; }   // the race takes over from here
    await warmUp(g);
  },
};
