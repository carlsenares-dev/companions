// The old tale, kept cute: with a fox (Paprika, or the Kitsune) on screen and free, the Gingerbread Man comes running and a
// little river wells up across his way (a pond in a ring of pebbles: pond.js). He skids to a stop
// at the edge: he can't swim, he'd go soggy! The fox trots up behind him and offers him a ride
// ("Hop on!"), he hops onto its back and it wades across, up to its belly. Halfway the water gets
// deeper and he climbs up onto its head. At the far side the fox tosses its head to snap him up,
// but he's off its nose with a somersault just in time and lands safe on the bank; the fox's
// "Snap!" catches only air and it splashes back down. It wades out and shakes itself dry, puzzled,
// while he sticks out his tongue ("You can't catch me!") and is off, and the river drains away.
//
// Together it needs the host's hooks.playWith (runtime/index.js); ride() is the meeting itself,
// with both run tokens (his first), for the gallery. It moves the fox only the way every companion
// moves (where it is, walking, a hop, its eyes). Where there's no room for the river, the fox gets
// a chase instead (catchme.js).

import { modeOf } from '../modes.js';
import { clockNow } from '../clock.js';
import { during, wait, animate, tick, lerp, rand, chance, easeInOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo, walkOn, baseOf } from '../travel.js';
import { FLOOR, castleLeft, visibleOn, restsOnFloor } from '../world.js';
import { hooks, standHere } from '../acts.js';
import { gatherings } from '../activity.js';
import { BANG } from '../props.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free } from './company.js';
import { topAt } from './ontop.js';
import { pond, rise, sink, waterLine, waterOf, shakeDry } from './pond.js';
import { splash } from './water.js';
import { flipLeap } from './flipdown.js';
import { chase, tease, stretchFor } from './catchme.js';
import { holding } from './footing.js';

const FOXES = ['fox', 'kitsune'];
const AGAIN = 4 * 60000;           // at most once in this long (ms), at normal activity
const R = 12;                      // the river: how far its water reaches either side of its middle (his pixels)
const BACK = -0.35, HEAD = 0.35;   // where he stands on the fox: its back, its head (of its width from its middle, toward its front)
const HUH = [[-1, 0], [0, 0], [1, 1], [0, 2], [0, 4]].map(([c, r]) => [c, r, '#FFE38A']);   // a "?"

// Where the river goes on his surface, `dir` the way he's heading (away from the fox, so it comes
// up behind him, when there's room that way): room for him to run up to it, the fox behind him, the
// river, and the bank beyond for his landing and his getaway. { ledge, x, dir } (x: its middle), or null.
function riverFor(me, fox) {
  const base = me.anchor && baseOf(me.anchor), q = base?.geom(), s = me.s;
  if (!q || ['text', 'caret', 'pill', 'top', 'chair', 'bed'].includes(base.kind)) return null;
  const lo = q.x1 + 6 * s, hi = (base === FLOOR ? castleLeft() : q.x2) - 6 * s;
  const away = Math.sign(me.x - fox.x) || 1;
  for (const dir of [away, -away]) {
    const x = me.x + dir * (R + 26) * s, from = me.x - dir * 10 * s, to = x + dir * (R + 46) * s;
    if (Math.min(from, to) < lo || Math.max(from, to) > hi) continue;
    if (base === FLOOR && !restsOnFloor(Math.min(from, to), Math.max(from, to))) continue;
    if ([from, x, to].every(px => visibleOn(base, px, q.y, s))) return { ledge: base, x, dir };
  }
  return null;
}

// A "!" or "?" over someone's head.
function mark(o, art) {
  const s = o.s;
  fx.emit({ kind: 'sprite', art, x: o.x, y: (o.bbox?.t ?? o.y - 12 * s) - 6 * s, vy: -3 * s, life: 800, scale: Math.max(1, Math.round(s * 0.8)) });
}

// The ride, with both run tokens (his first).
export async function ride(gG, gF) {
  const G = gG.me, F = gF.me, s = G.s;
  standHere(G); standHere(F);
  const river = riverFor(G, F);
  if (!river) return during(gG, 'catchme', () => chase(gG, gF));
  const { ledge, x: mid, dir } = river;
  const at = x => { const q = ledge.geom(); return q && { ledge, dx: x - q.x1, rest: 'stand' }; };
  const ground = () => ledge.geom()?.y ?? G.y;
  const bank = mid - dir * (R + 7) * s;
  // (The river is his: it goes with him if he's interrupted.)
  const water = pond(G, ledge, mid, { r: R, look: 'pond' });
  try {
    // He comes running, the river wells up in his way, and he skids to a stop at its edge.
    G.hurry = true;
    try { await Promise.all([travelTo(at(bank), gG, 'walk'), wait(250, gG).then(() => rise(gG, water))]); } finally { G.hurry = false; }
    setShape(G, 'normal', 'front');
    pulse(G, 'squash');
    Object.assign(G.pose, { eyes: 'wide', armL: 'up', armR: 'up' });
    mark(G, BANG);
    await wait(500, gG);
    // He can't swim! Meanwhile the fox trots up behind him.
    const foxAt = bank - dir * 15 * s;
    await Promise.all([
      (async () => {
        Object.assign(G.pose, { armL: 'side', armR: 'side' });
        await say(gG, 'Oh no! I can\'t swim!', 1700);
        for (const e of ['down', dir > 0 ? 'left' : 'right']) { G.pose.eyes = e; await wait(420, gG); }
      })(),
      (async () => { F.hurry = true; try { await travelTo(at(foxAt), gF); } finally { F.hurry = false; } })(),
    ]);
    if (!F.anchor || baseOf(F.anchor).id !== ledge.id) { await sink(gG, water); return; }
    // The fox offers him a ride, and he hops onto its back.
    setShape(F, 'side', 'side', dir);
    G.pose.eyes = dir > 0 ? 'left' : 'right';
    await wait(250, gF);
    await say(gF, 'Hop on!', 1300);
    const backOf = at => () => topAt(F, dir * at) || { x: F.x, y: F.y - 7 * s };
    let seat = backOf(BACK);
    G.moving = F.moving = true;
    holding(G, F);
    setShape(G, 'side', 'side', -dir);
    await wait(150, gG);
    await hopOnto(gG, seat);
    setShape(G, 'side', 'side', dir);
    // Across it wades, him riding on its back; halfway he climbs up onto its head.
    const halfway = lerp(F.x, mid, 0.9), across = mid + dir * (R - 3) * s;
    let nextSplash = 0;
    // The fox wades to x, splashing as it goes, him riding on it (or not, once he's off).
    const wade = async (x, riding) => {
      const walk = walkOn(ledge, x, gF, { stayTurned: true });
      let done = false;
      walk.finally(() => { done = true; }).catch(() => {});
      while (!done) {
        await tick(gF);
        if (riding) { const q = seat(); G.x = q.x; G.y = q.y; }
        const now = clockNow();
        if (Math.abs(F.x - mid) < (R - 1) * s && now > nextSplash) {
          nextSplash = now + rand(260, 420);
          splash(F, F.x + dir * rand(1, 4) * s, waterLine(water), waterOf(water), 0.35);
        }
      }
      await walk;
    };
    G.pose.armR = 'hold';
    await wade(halfway, true);
    G.pose.eyes = 'down';
    await wait(300, gG);
    // (Up onto its head, it's getting deep.)
    const from = seat(), to = backOf(HEAD);
    await animate(380, gG, t => { const q = to(); G.x = lerp(from.x, q.x, t); G.y = lerp(from.y, q.y, t); G.jump = Math.sin(Math.PI * t) * 4 * s; });
    G.jump = 0;
    seat = to;
    G.pose.eyes = dir > 0 ? 'right' : 'left';
    await wade(across, true);
    await wait(350, gG);
    // The fox tosses its head to snap him up... but he's off with a somersault, just in time.
    const landing = mid + dir * (R + 26) * s;
    let snapped = false;
    await Promise.all([
      flipLeap(gG, () => ({ x: landing, y: ground() }), { over: 14, grounded: false, flips: 1 }),
      (async () => {
        await wait(120, gF);
        const x0 = F.x;
        await animate(420, gF, t => {
          F.jump = Math.sin(Math.PI * t) * 7 * s;
          F.x = x0 + dir * Math.sin(Math.PI * t) * 3 * s;
          if (!snapped && t > 0.45) { snapped = true; say(gF, 'Snap!', 700).catch(() => {}); }
        });
        F.jump = 0;
        splash(F, F.x, waterLine(water), waterOf(water), 1.1);
      })(),
    ]);
    const q = ledge.geom();
    if (q) G.anchor = { ledge, dx: G.x - q.x1, rest: 'stand' };
    G.moving = false;
    // Safe on the bank. The fox wades out and shakes itself dry, wondering where he went.
    await Promise.all([
      (async () => { await wait(300, gG); await tease(gG, F, 1500); await say(gG, 'You can\'t catch me!', 1500); })(),
      (async () => {
        await wait(400, gF);
        await wade(mid + dir * (R + 8) * s, false);
        F.moving = false;
        const q = ledge.geom();
        if (q) F.anchor = { ledge, dx: F.x - q.x1, rest: 'stand' };
        await shakeDry(gF, waterOf(water));
        mark(F, HUH);
        F.pose.eyes = dir > 0 ? 'right' : 'left';
      })(),
    ]);
    // Off he runs, and the river drains away behind him.
    G.hurry = true;
    try {
      await Promise.all([travelTo(at(landing + dir * 18 * s), gG, 'walk'), sink(gF, water)]);
    } finally { G.hurry = false; }
    setShape(G, 'normal', 'front');
    G.pose.eyes = dir > 0 ? 'left' : 'right';
    await wait(400, gG);
  } finally {
    for (const o of [G, F]) { o.moving = false; o.jump = 0; }
  }
}

// A hop up onto where(), read live: a little arc onto the fox.
async function hopOnto(g, where) {
  const me = g.me, x0 = me.x, y0 = me.y;
  pulse(me, 'sideSquash');
  await wait(120, g);
  Object.assign(me.pose, { armR: 'up', legs: 'walk', stride: Math.PI / 2 });
  await animate(420, g, t => {
    const q = where();
    me.x = lerp(x0, q.x, t); me.y = lerp(y0, q.y, easeInOut(t));
    me.jump = Math.sin(Math.PI * t) * 7 * me.s;
  });
  me.jump = 0;
  Object.assign(me.pose, { armR: 'side', legs: 'stand', stride: 0 });
  pulse(me, 'sideSquash');
}

const roomForPair = (me, fox) => riverFor(me, fox) || stretchFor([fox, me]);

export default {
  roomForPair,
  label: 'Rides fox',
  size: [null, 'big'],
  // Who it does this with (Show me brings one on screen when none is: runtime/showme.js).
  partners: FOXES,
  async idle(g) {
    const me = g.me;
    // Only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (the preview's test button), whenever the fox is free.
    const due = !me.idle || clockNow() - (me.rodeAt ?? -Infinity) > AGAIN * gatherings().wait;
    const fox = due && !me.evil ? cast.find(o => FOXES.includes(o.design.id) && free(me, o) && o.idle) : null;
    if (fox && (!modeOf(me) || roomForPair(me, fox)) && hooks.playWith?.(me, [fox], ([gG, gF]) => ride(gG, gF))) { me.rodeAt = clockNow(); return; }
    // Without it, he peeks about warily for the fox, one way and the other.
    for (const face of chance(0.5) ? [1, -1] : [-1, 1]) { setShape(me, 'side', 'side', face); me.pose.eyes = face > 0 ? 'right' : 'left'; await wait(rand(600, 900), g); }
    setShape(me, 'normal', 'front');
    me.pose.eyes = 'center';
    await wait(200, g);
  },
};
