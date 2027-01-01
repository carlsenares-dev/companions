// Play with the pointer, in the companion's own way or the shared one.
import { clockNow } from './clock.js';
import { env, clamp, rand, lerp, tick, wait, animate } from './core.js';
import { heightOf, spotPoint, setShape, pulse } from './companion.js';
import { arrive, fallDown, baseOf, wayBack } from './travel.js';
import { walkStyle } from './catalog.js';
import { activityOf } from './activity.js';
import { playsFor } from './plays-here.js';
import { calm, clearOf, ownPlay, restingFor, working } from './pointer.js';
import { chase, eyesOn, halfWidth, spotBeside, target } from './pointer-moves.js';

const AGAIN = [90, 200];         // seconds between plays at normal activity (the shared play; an own play says)

// Ordinary hosts already have the play. The website brings it when it is first needed.
export const pointerPlay = { code: { play }, ready: () => true, bring: async () => true };

// It plays with the pointer: its own way, or the shared one. `shown`: the menu's Show me asked for
// it (runtime/showme.js), so it plays with wherever the pointer is, even while the person works
// (they asked), and with a pretend one when there is none on its screen. Afterwards it waits a
// while before it plays again (its activity level makes that longer or shorter).
export async function play(g, { shown = false } = {}) {
  const me = g.me, player = playsFor(me.design), picked = player?.playNow(me, 'pointer'), own = ownPlay(me);
  let again = AGAIN;
  const began = g.n;
  me.playingPointer = true;
  try {
    if (picked && await player.pointerIn(picked, g, { shown })) return;
    again = own?.again || AGAIN;
    await (own ? own.play(g, { shown }) : playAlong(g, { shown }));
  } finally {
    const [lo, hi] = again;
    me.pointerAgain = clockNow() + rand(lo, hi) * 1000 * activityOf(me).rest;
    if (!(me.pointerCut >= began)) {
      me.playingPointer = me.hurry = false;
    }
  }
}

// ---------- the shared way to play ----------
// Fliers (it flies, or hovers by itself) follow it in the air; the others go to it along what they
// stand on and pounce up at it.
const flies = me => walkStyle(me.design) === 'fly' || !!me.design.body.bob;

// For a while it plays: it notices the pointer (a little stretch), goes to it in a hurry and jumps
// up at it, again if it moves on, and gives up when the pointer rests a while or the person works
// with it. Then a happy hop. A flier follows it about in the air instead and settles again.
async function playAlong(g, { shown }) {
  const me = g.me, s = me.s, end = clockNow() + (shown ? 9000 : rand(6000, 10000));
  let p = target(me, shown);
  if (!p) return;
  eyesOn(me, p);
  pulse(me, 'stretch');
  await wait(350, g);
  if (flies(me)) { await followInAir(g, { shown, end }); return; }
  let jumps = 0;
  while (clockNow() < end && jumps < 4) {
    if (!shown && !calm()) break;                            // the person is working: it stops at once
    if (!await chase(g, { shown, until: end })) {
      if (!shown) break;
      await wait(300, g); jumps++; continue;                 // (a Show me where it can't get there: it jumps where it is)
    }
    p = target(me, shown);
    if (!p) break;
    await pounce(g, p);
    jumps++;
    // It watches the pointer a moment; one that rests a while, it loses interest in.
    for (const t0 = clockNow(); clockNow() - t0 < 900; ) {
      await tick(g);
      const q = target(me, shown);
      if (q) eyesOn(me, q);
    }
    if (!shown && restingFor() > 2500) break;
  }
  setShape(me, 'normal', 'front');
  me.pose.eyes = 'center';
  await wait(200, g);
  if (!working() || shown) {
    await animate(260, g, t => { me.jump = 4 * 2.2 * s * t * (1 - t); });
    me.jump = 0;
  }
}

// Up at it: it crouches, eyes on it, and jumps straight up, as high as it can while its head stays
// clear of the pointer (a pointer right beside it gets a quick little lunge instead).
async function pounce(g, p) {
  const me = g.me, s = me.s, sh = me.view === 'side' ? me.shapes.side : me.shapes.normal, dir = Math.sign(p.x - me.x) || me.face || 1;
  if (me.design.body.side) setShape(me, 'side', 'side', dir);
  eyesOn(me, p);
  await wait(150, g);
  me.target = { ...me.target, leg: Math.max(0, sh.leg - 1), bh: Math.max(2, sh.bh - 1) };   // down low
  try { await animate(420, g, t => { me.rot = -dir * 0.04 * Math.sin(t * Math.PI * 6); }); } finally { me.rot = 0; }
  me.target = { ...me.target, leg: sh.leg, bh: sh.bh };
  const room = me.y - p.y - heightOf(me) - clearOf(me);
  if (room < 3 * s) {                                        // beside it: a little lunge and back
    const x0 = me.x;
    await animate(240, g, t => { me.x = x0 + dir * 2 * s * Math.sin(Math.PI * t); me.jump = 1.5 * s * Math.sin(Math.PI * t); });
    me.x = x0; me.jump = 0;
    return;
  }
  const h = Math.min(room, 14 * s);
  pulse(me, 'stretch');
  await animate(clamp(h / s * 40, 320, 620), g, t => { me.jump = 4 * h * t * (1 - t); });
  me.jump = 0;
  pulse(me, me.view === 'side' ? 'sideSquash' : 'squash');
  await wait(120, g);
}

// A flier follows the pointer about in the air beside it (never right under or over it), its eyes
// on it, until the time is up or the pointer stops inviting it; then it floats back down onto what
// is below it.
async function followInAir(g, { shown, end }) {
  const me = g.me, s = me.s, p = me.pose, home = me.anchor;
  const from = me.anchor ? baseOf(me.anchor) : null;
  me.anchor = null; me.moving = true; me.dest = wayBack(home);   // (interrupted, it's back on its spot at once)
  let t0 = clockNow(), last = t0, still = 0;
  try {
    while (clockNow() < end) {
      await tick(g);
      const now = clockNow(), dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (!shown && !calm(now)) break;
      const q = target(me, shown);
      if (!q) break;
      // Beside it, its middle about level with it, on the side it's on.
      const side = Math.sign(me.x - q.x) || 1, h = heightOf(me);
      const goal = { x: clamp(q.x + side * (halfWidth(me) + clearOf(me) + 4 * s), halfWidth(me), env.W - halfWidth(me)),
        y: clamp(q.y + h * 0.5, h + 2 * s, env.H) };
      if (side * (goal.x - q.x) < halfWidth(me) + clearOf(me)) break;
      const dx = goal.x - me.x, dy = goal.y - me.y, d = Math.hypot(dx, dy), v = Math.min(d, 30 * s * dt);
      if (d > 0.5) { me.x += dx / d * v; me.y += dy / d * v; still = 0; } else still += dt;
      if (Math.abs(dx) > 4 * s && me.design.body.side) setShape(me, 'side', 'side', Math.sign(dx));
      else setShape(me, 'normal', 'front');
      me.bob = Math.round(Math.sin((now - t0) / 260) * 0.8 * s);
      eyesOn(me, q);
      if (!shown && still > 2.5) break;                      // the pointer rests: it loses interest
    }
  } finally { me.bob = 0; p.eyes = 'center'; }
  // Down onto what's below it (or back where it was).
  const spot = spotBeside(me, { x: me.x, y: me.y }, { under: true }) || home;
  const goal = spot && spotPoint(me, spot);
  if (goal) {
    const x0 = me.x, y0 = me.y, dist = Math.hypot(goal.x - x0, goal.y - y0);
    me.dest = spot;
    setShape(me, 'normal', 'front');
    await animate(clamp(dist / (20 * s), 0.3, 3) * 1000, g, t => { const k = t * t * (3 - 2 * t); me.x = lerp(x0, goal.x, k); me.y = lerp(y0, goal.y, k); });
    arrive(me, spot);
  } else if (from) arrive(me, home);
  else await fallDown(g);
}
