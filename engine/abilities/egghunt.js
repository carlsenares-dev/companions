// An egg hunt, the Easter Bunny's: out comes its basket of painted eggs, it looks this way and that,
// and off it goes to hide them around the screen, one here and one there, each set down in a tuft
// of grass with a pat and a sneaky look round. When others are about and free, the hunt is on: each
// goes to the egg nearest to it and finds it (up over its head it goes, hearts, a golden one in a
// shower of gold, a happy hop) and puts it away, while the bunny cheers them on with a hop and a
// heart for every egg, and a binky when they're all found. Eggs nobody finds lie there a few
// minutes, then fade away, or hatch (paintedeggs.js); painted eggs it left lying about are found too.
//
// Hiding needs only the surfaces any host has. The hunt needs the host's hooks.playWith, and of the
// others only what every companion has (where it is, getting about, a hop), so anyone can join in.

import { clockNow } from '../clock.js';
import { wait, animate, lerp, clamp, rand, chance, easeOut } from '../core.js';
import { cast, setShape, pulse, fits } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { hooks, standHere, lookAround, happyHop, chooseSpot } from '../acts.js';
import { gatherings } from '../activity.js';
import { visibleOn } from '../world.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { pawsOf } from './pebble.js';
import { basketProp } from './eggbasket.js';
import { eggLook, lyingEgg, eggsLying, goldSparkle } from './paintedeggs.js';
import { hopPose, hop } from './bunnyhop.js';
import { binky } from './binky.js';

const HIDE_EVERY = 150000;       // ms between hiding eggs, at the least
const HUNT_EVERY = 60000;        // ms between hunts, at the least (longer when fewer games are wanted)
const MOST = 3;                  // eggs it hides at a time, at most
const HUNTERS = 3;               // others that join a hunt, at most
const GRASS = ['#6DBB4A', '#8FD86A', '#4E9A3A'];
const CONFETTI = ['#F7A8C8', '#8FD0F5', '#9BE5BE', '#FFE27A', '#C7A6F0'];

// Free to join in: on screen, standing somewhere, not busy, not evil.
const free = (me, o) => o !== me && o.alpha > 0.5 && o.anchor && !o.moving && !o.held && !o.sleeping && !o.atHome && !o.dancing && !o.evil;
const huntDue = me => clockNow() - (me.huntedAt ?? -Infinity) > HUNT_EVERY * gatherings().wait;

export default {
  label: 'Hides eggs for an egg hunt',
  async idle(g) {
    const me = g.me;
    if (startHunt(me)) return;                               // together from here
    if (eggsLying(true).length || clockNow() - (me.hidAt ?? -Infinity) < HIDE_EVERY) {
      standHere(me);                                         // its eggs are out there: a proud look round
      await lookAround(g);
      return;
    }
    await hide(g);
    startHunt(me);
  },
};

// The hunt, if there are eggs to find and others free to find them.
function startHunt(me) {
  const eggs = eggsLying();
  if (!eggs.length || !huntDue(me) || !hooks.playWith) return false;
  const near = o => Math.min(...eggs.map(e => Math.hypot(e.x - o.x, e.y - o.y)));
  const hunters = cast.filter(o => free(me, o)).sort((a, b) => near(a) - near(b)).slice(0, Math.min(HUNTERS, eggs.length));
  if (!hunters.length || !hooks.playWith(me, hunters, hunt)) return false;
  me.huntedAt = clockNow();
  return true;
}

// ---------- hiding ----------
// Out comes the basket, and it hides 2 or 3 eggs about the screen.
export async function hide(g, n = chance(0.5) ? 2 : MOST) {
  const me = g.me, s = me.s;
  if (!me.anchor) return;
  me.hidAt = clockNow();
  standHere(me);
  hopPose(me, 0, 'normal');
  const looks = Array.from({ length: n }, () => eggLook());
  const home = { ledge: baseOf(me.anchor), x: me.x };
  let basket = null;
  try {
    basket = basketProp(me, { w: 9, h: 3, handle: 3, lift: 2, eggs: looks.slice(0, 2), held: true });
    const p = pawsOf(me);
    fx.puff(p.x, p.y + 3 * s, s);
    await wait(450, g);
    for (const e of ['left', 'right', 'left']) { me.pose.eyes = e; await wait(rand(260, 420), g); }   // anyone looking?
    me.pose.eyes = 'center';
    for (const [i, look] of looks.entries()) {
      const spot = hidingSpot(me, home, i);
      if (!spot) break;
      await travelTo(spot, g);
      if (!me.anchor) break;
      basket.eggs = looks.slice(i + 1, i + 3);
      await setDown(g, look);
    }
    // All hidden: the empty basket goes, and a hop.
    await wait(200, g);
    fx.puff(pawsOf(me).x, pawsOf(me).y + 3 * s, s);
    props.delete(basket); basket = null;
    me.pose.eyes = 'closed';
    await happyHop(g, 1);
    me.pose.eyes = 'center';
  } finally {
    if (basket) props.delete(basket);
    me.pose.eyes = 'center';
  }
}

// Where to hide the next egg: somewhere else on screen (the first one somewhere it can hop to),
// not right by another egg nor on a line of text; else along the surface it started on.
function hidingSpot(me, home, i) {
  const s = me.s, eggs = eggsLying(), clear = (l, x) => !eggs.some(e => e.ledge === l && Math.abs(e.x - x) < 12 * s);
  const here = me.anchor ? baseOf(me.anchor) : null;
  for (let tries = 0; tries < 4; tries++) {
    const spot = chooseSpot(me, { reachable: i === 0, filter: l => l.kind !== 'text' && l.kind !== 'caret' && l !== here && fits(me, l) });
    const q = spot?.ledge.geom();
    if (!q) break;
    if (clear(spot.ledge, q.x1 + spot.dx)) return { ledge: spot.ledge, dx: spot.dx, rest: 'stand' };
  }
  const q = home.ledge.kind !== 'text' && home.ledge.geom();
  if (!q) return null;
  const lo = q.x1 + 12 * s, hi = q.x2 - 12 * s;
  for (const side of i % 2 ? [-1, 1] : [1, -1]) {
    const x = home.x + side * (16 + 12 * Math.floor(i / 2) + rand(0, 4)) * s;
    if (x >= lo && x <= hi && clear(home.ledge, x) && visibleOn(home.ledge, x, q.y, s)) return { ledge: home.ledge, dx: x - q.x1, rest: 'stand' };
  }
  return null;
}

// An egg out of the basket, set down beside it in a tuft of grass (on a side with room, and away
// from another egg), a pat, and a sneaky look round.
async function setDown(g, look) {
  const me = g.me, s = me.s, base = baseOf(me.anchor), q = base.geom();
  if (!q) return;
  const eggs = eggsLying().filter(e => e.ledge === base);
  const ok = x => x > q.x1 + 4 * s && x < q.x2 - 4 * s && !eggs.some(e => Math.abs(e.x - x) < 10 * s);
  const sides = [1, -1].filter(d => ok(me.x + d * 10 * s));
  const side = sides.length ? sides[sides.length > 1 && chance(0.5) ? 1 : 0] : chance(0.5) ? 1 : -1;
  hopPose(me, side, 'side');
  await wait(220, g);
  hopPose(me, side, 'crouch');
  await wait(160, g);
  const egg = lyingEgg(base, clamp(me.x + side * 10 * s, q.x1 + 3 * s, q.x2 - 3 * s), look, s, { by: me, hidden: true, hatches: 0.35 });
  egg.grass = 0;
  fx.burst(egg.x, egg.y - s, s, GRASS, 5, 6, 30, 300);
  await animate(380, g, t => { egg.grass = easeOut(t); });
  for (let k = 0; k < 2; k++) {                              // pat, pat
    pulse(me, 'sideSquash');
    await wait(170, g);
  }
  hopPose(me, side, 'side');
  await wait(200, g);
  hopPose(me, 0, 'normal');
  for (const e of chance(0.5) ? ['left', 'right'] : ['right', 'left']) { me.pose.eyes = e; await wait(rand(240, 380), g); }
  me.pose.eyes = 'closed';                                   // hee hee
  await wait(280, g);
  me.pose.eyes = 'center';
}

// ---------- the hunt ----------
// The bunny (gB) cheers while the others look for the eggs. (Exported for the gallery's strip.)
export async function hunt([gB, ...gs]) {
  const B = gB.me, s = B.s, state = { left: gs.length, found: 0, cheered: 0 };
  standHere(B);
  hopPose(B, 0, 'normal');
  // The hunt is on!
  fx.burst(B.x, (B.bbox ? B.bbox.t : B.y - 18 * s) - 2 * s, s, CONFETTI, 12, 11, 40, 700);
  await hop(gB, () => ({ x: B.x, y: B.y }), { over: 5, ms: 380 });
  const seekers = gs.map(g => seek(g, state).finally(() => { state.left--; }));
  seekers.forEach(p => p.catch(() => {}));
  await Promise.all([...seekers, cheer(gB, gs.map(g => g.me), state)]);
  if (state.found) await binky(gB, 1);
}

// The bunny cheers them on: it watches the nearest one, and hops with a heart for each egg found.
async function cheer(g, hunters, state) {
  const B = g.me, s = B.s;
  while (state.left > 0 || state.cheered < state.found) {
    if (state.cheered < state.found) {
      state.cheered++;
      B.pose.eyes = 'closed';
      fx.heart(B.x, (B.bbox ? B.bbox.t : B.y - 18 * s) - s, s);
      await hop(g, () => ({ x: B.x, y: B.y }), { over: 3, ms: 300, crouch: 90, land: 80 });
      B.pose.eyes = 'center';
      continue;
    }
    const o = hunters.reduce((a, b) => (Math.abs(b.x - B.x) < Math.abs(a.x - B.x) ? b : a));
    B.pose.eyes = Math.abs(o.x - B.x) < 3 * s ? (o.y < B.y ? 'up' : 'center') : o.x < B.x ? 'left' : 'right';
    await wait(240, g);
  }
  B.pose.eyes = 'center';
}

// One of the others looks for eggs: the nearest one to it, then maybe one more.
async function seek(g, state) {
  const me = g.me;
  for (let k = 0; k < 2; k++) {
    const eggs = eggsLying().filter(e => fits(me, e.ledge));
    if (!eggs.length) return;
    const egg = eggs.reduce((a, b) => (Math.hypot(b.x - me.x, b.y - me.y) < Math.hypot(a.x - me.x, a.y - me.y) ? b : a));
    egg.claimed = true;
    let found = false;
    try {
      const q = egg.ledge.geom();
      if (!q) continue;
      const side = me.x < egg.x ? -1 : 1, gap = (me.shapes.normal.bw / 2 + 5) * me.s;
      let x = egg.x + side * gap;
      if (x < q.x1 + 6 * me.s || x > q.x2 - 6 * me.s) x = egg.x - side * gap;
      await travelTo({ ledge: egg.ledge, dx: clamp(x, q.x1, q.x2) - q.x1, rest: 'stand' }, g);
      if (!me.anchor || baseOf(me.anchor) !== egg.ledge || !props.has(egg)) continue;
      await find(g, egg);
      found = true;
      state.found++;
    } finally {
      if (!found) egg.claimed = false;
    }
    if (chance(0.5)) return;
  }
}

// Found it! It looks, perks up, and up the egg goes over its head: hearts (a golden one: a shower
// of gold), a happy hop, and it puts it away.
async function find(g, egg) {
  const me = g.me, s = me.s, p = me.pose;
  setShape(me, 'normal', 'front');
  p.eyes = egg.x < me.x ? 'left' : 'right';
  await wait(300, g);
  p.eyes = 'wide';
  pulse(me, 'stretch');
  fx.star(egg.x + s, egg.y - 7 * s, 420);
  await wait(350, g);
  const over = () => ({ x: me.x, y: (me.bbox ? me.bbox.t : me.y - (me.shape.bh + me.shape.leg) * s) - s });
  const from = { x: egg.x, y: egg.y };
  fx.burst(from.x, from.y - s, s, GRASS, 5, 6, 30, 300);
  Object.assign(p, { armL: 'up', armR: 'up', eyes: 'center' });
  egg.held = { ...from };
  try {
    await animate(450, g, t => {
      const o = over();
      egg.held = { x: lerp(from.x, o.x, easeOut(t)), y: lerp(from.y, o.y, easeOut(t)) - 4 * 4 * s * t * (1 - t) };
    });
    egg.held = over;
    for (let k = 0; k < 2; k++) fx.heart(me.x + (k ? 4 : -4) * s, over().y - 6 * s, s);
    if (egg.look.pattern === 'golden') { goldSparkle(me.x, over().y - 3 * s, s); fx.burst(me.x, over().y - 3 * s, s, ['#FFF2B0', '#F2C440'], 10, 12, 30, 600); }
    p.eyes = 'closed';
    await happyHop(g, 1);
    await wait(300, g);
    // Put away, with a twinkle.
    await animate(260, g, t => { egg.scale = 1 - t; });
    fx.star(me.x, over().y - 2 * s, 380);
  } finally {
    props.delete(egg);
    egg.gone = true;
    Object.assign(p, { armL: 'side', armR: 'side', eyes: 'center' });
  }
}

// Hides eggs and, with the others there, has the hunt at once: for the gallery's strip of it.
export async function eggHunt([gB, ...gs]) {
  await hide(gB, 3);
  await hunt([gB, ...gs]);
}
