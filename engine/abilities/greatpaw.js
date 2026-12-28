// The paw of Bastet, her last resort when she's losing a fight (fights.js calls ultra). She isn't in a hurry, and she isn't angry: she
// plays. She yawns, she stretches, she sits down and lifts one small paw, sparks of gold about it. And out of the top of the screen comes a
// cat's paw as high as the screen, in her own fur and gold: it does what her small one does, in the same moment. She bats her opponent
// away, like a toy. She waits (perhaps that was all?). She pulls it back to her. She draws her paw back, far back, and the great one goes up
// behind her. Whoever it is runs. One slap, flat, from the side: it flies off the other side of the screen in one line, turning, with all the
// colors of her bracelet behind it. She licks her paw. A little later somebody looks round the edge of the screen, and hops back in, dizzy.
//
// The duel chooses the targets. She takes each off its feet as the paw reaches it and lets it go on the way back in.

import { clockNow } from '../clock.js';
import { env, tick, wait, animate, isCurrent, lerp, clamp, rand, pick, Cancelled, easeOut, easeInOut } from '../core.js';
import { cast, middleRow, rigOf, setShape } from '../companion.js';
import { fallDown } from '../travel.js';
import { FLOOR, floorY } from '../world.js';
import { duelOn } from '../duel.js';
import { props } from '../stage.js';
import { bounds, colorOf } from '../pixels.js';
import { blendHex, toLab } from '../color.js';
import * as fx from '../particles.js';
import { emptyPlace, lastSeen } from './miss.js';
import { holding } from './footing.js';
import { strike as poses, onFeet } from './catposes.js';
import { greatPaw, smallPaw, picturesOf, lookOf, PAW } from './pawparts.js';

const GOLD = ['#FFF6CF', '#FFE680', '#FFC93C'], DUST = ['#FFF4DE', '#EBD5AE', '#E7B964', '#FFE680'];
const BRACELET = ['@Y', '@G', '@R', '@T', '@B'];     // its colors, as they fly behind whoever is slapped
const FLIGHT = 480, HOP = 170;                 // ms one flies that was batted, and of the little bounce it ends with
const BLOW = 1.35;                             // how much larger the paw is as it slaps
const SPEED = 1.28;                            // how many screens a second one flies that was slapped
const LIGHT = 400;                             // ms whoever is slapped shines
const EDGE = 10;                                // so far inside the edge of the screen (its pixels) somebody is put who was beyond it
// Where her small paw points (pawparts.js, turn): lifted, held out over them, drawn back, and once it has struck.
const LIFTED = 0.4, OVER = 1.1, DRAWN = -0.75, STRUCK = 1.95;
const straight = t => t;
const heightOf = ({ shapes: { normal }, s }) => (normal.bh + normal.leg) * s;
const part = (now, from, ms) => clamp((now - from) / ms, 0, 1);

// ---------- whoever it plays with ----------
// Whether it is still the paw's to throw about: not once it does something else, is in somebody's hand, or has gone.
const there = (foe, hid = false) => !foe.held && (hid || foe.alpha >= 0.5) && cast.includes(foe);
const asBefore = { eyes: 'center', armL: 'side', armR: 'side', legs: 'stand' };
function toyOf(foe, me, D, strike) {
  const at = lastSeen(foe), fighter = D?.f.get(foe);
  const toy = { foe, by: me, high: heightOf(foe), half: foe.shapes.normal.bw * foe.s / 2, x: foe.x, y: foe.y - (foe.jump || 0), rot: 0, taken: false, gone: !there(foe), struck: false, asked: false, flight: null, runs: null, out: null, band: null, looks: null, grip: null, hid: false, light: null,
    // One of a duel's two: whatever cuts it short, the duel sees to it (fights.js, ending).
    fights: !!D?.fighters.includes(foe),
    // Whether it is still in the game: once it has begun something else it isn't, and never is again.
    get seen() {
      if (toy.gone) return null;
      const spot = at();
      return spot.here && (toy.hid || spot.alpha >= 0.5) ? spot : null;
    },
    get plays() { return !!toy.seen; },
    // And whether the paw has hold of it.
    get own() { return toy.taken && toy.plays; },
    // So far beyond the edge of the screen its middle is when nothing of it is seen.
    get beyond() { return Math.max(toy.half, radiusOf(foe).radius) + 2 * env.S; },
    // And so far when as good as nothing is.
    get brink() { return toy.half - env.S; },
    // Off its feet, to (x, y), `up` screen pixels high on the way, so many times round.
    flies(x, y, { at = clockNow(), ms = FLIGHT, up = 0.16 * env.H } = {}) { toy.flight = { at, ms, up, to: { x, y }, from: null, landed: false }; },
    take() {
      if (toy.asked) return;
      toy.asked = true;
      // The first bat starts the flight. Ask even for a place left empty since the start.
      const hit = strike(foe), spot = toy.seen;
      if (hit === false || !spot) { toy.gone = true; return; }
      // A helper goes down on its own feet in the helped exchange.
      if (foe === D?.help?.me) { toy.gone = true; return; }
      strike.claim?.(foe);
      // The duel lights up whoever it is as it decides. A pat is only play: she lights it up herself with the slap.
      foe.tint = null;
      toy.x = spot.x;
      toy.y = spot.y - spot.jump;
      toy.taken = true;
      if (fighter) fighter.heldBy = toy.grip = { from: me, home: null, still: true, done: false };
      // The watch loop starts its knockout as soon as its run appears in watchHits.
      // Give it the hit at the edge, when the paw has finished carrying it.
      const run = D?.ultra?.runs.get(foe);
      if (run && D.watchHits?.delete(run)) toy.watcher = () => D.watchHits.set(run, D.ultra);
      Object.assign(foe, { anchor: null, dest: null, moving: true });
      toy.has = holding(foe, me);
    } };
  return toy;
}
// Where each of them is by now: right before everybody is drawn, so that it is where the paw is.
function moves(toy, me, now) {
  const { foe, flight, runs } = toy, ground = floorY();
  if (flight && now >= flight.at && !toy.asked) {
    toy.take();
    if (toy.own && toy.stars) hitStars(me, toy.x, toy.y - toy.high / 2, me.s, toy.stars);
  }
  const spot = toy.seen;
  if (!spot || now >= toy.light?.until) darkens(toy);
  if (!spot) { toy.gone = true; return; }
  if (toy.hid) return;
  if (!toy.taken) { toy.x = spot.x; toy.y = spot.y - spot.jump; return; }
  if (flight && now >= flight.at) {
    flight.from ??= { x: toy.x, y: toy.y };
    const t = part(now, flight.at, flight.ms), b = part(now, flight.at + flight.ms, HOP), { from, to } = flight, way = Math.sign(to.x - from.x) || 1;
    toy.x = lerp(from.x, to.x, t); toy.y = lerp(from.y, to.y, t * t) - 4 * flight.up * t * (1 - t) - 4 * 5 * env.S * b * (1 - b);
    toy.rot = way * 2 * Math.PI * t;
    if (t === 1 && !flight.landed) { flight.landed = true; puffs(me, toy.x, toy.y, me.s, 6); }
    if (b === 1) { toy.rot = 0; toy.flight = null; }
  }
  // On its own feet, as fast as they go.
  let steps = null;
  if (runs && now >= runs.at) {
    runs.from ??= toy.x;
    const t = part(now, runs.at, runs.ms);
    toy.x = runs.from + runs.by * t;
    if (t < 1) steps = Math.floor(t * runs.ms / 70) % 2 ? 'walkA' : 'walkB';
    toy.y = ground - (steps && foe.design.body.legs?.style === 'none' ? Math.abs(Math.sin(t * runs.ms / 70 * Math.PI / 2)) * 2 * env.S : 0);
  }
  if (toy.out) {
    goesOut(toy, me, now);
    if (toy.hid) return;
  }
  foe.x = toy.x; foe.y = toy.y; foe.jump = 0;
  foe.rot = toy.rot; foe.rotAround = 'center';
  if (!toy.struck) {
    const up = !!toy.flight;
    foe.pose.eyes = up ? 'wide' : toy.looks ?? 'wide';
    foe.pose.armL = foe.pose.armR = up || steps ? 'up' : 'side';
    foe.pose.legs = up ? 'spread' : steps ?? 'stand';
    return;
  }
  if (toy.looks) Object.assign(foe.pose, { eyes: toy.looks, ...(foe.pose.armL !== 'none' && { armL: toy.arms, armR: toy.arms }) });
}
const puffs = (me, x, y, s, n) => { for (let i = 0; i < n; i++) fx.emit({ owner: me, aboveFloor: true, kind: 'square', x: x + rand(-4, 4) * s, y: y - rand(0, 1) * s, vx: rand(-14, 14) * s, vy: -rand(2, 8) * s, life: rand(260, 460), size: rand(0.6, 1.1), color: pick(DUST), shrink: true, fade: 0.8 }); };

// The slap is the one hit: it shines golden and fades back to its own colors. One that's closer to gold than to pale shines pale.
const GLOW = '#FFD040', PALE = '#FFFBEA';
function shines(toy) {
  const { foe } = toy, from = clockNow(), main = foe.look.color('@main', 0, 0, from), lab = hex => toLab(hex.slice(0, 7));
  const off = color => Math.hypot(...lab(main).map((v, i) => v - lab(color)[i])), color = main[0] === '#' && off(GLOW) < off(PALE) ? PALE : GLOW;
  foe.tint = c => {
    const left = 1 - (clockNow() - from) / LIGHT;
    if (left <= 0) return c;
    if (c[0] !== '#') return left > 0.4 ? GLOW : c;       // (a rainbow's colors don't mix: all golden, then back)
    return blendHex(c.slice(0, 7), color, 0.7 * Math.min(1, 2 * left));
  };
  toy.light = { tint: foe.tint, until: from + LIGHT };
}
// Her light goes by itself, and at once from one that is no longer hers. Whatever else shines on it stays.
function darkens(toy) {
  if (toy.light && toy.foe.tint === toy.light.tint) toy.foe.tint = null;
  toy.light = null;
}
// Flat as a pancake.
function flatOf({ shapes, design }) { const n = shapes.normal; return design.shapes ? shapes.squash : { bw: n.bw + 3, bh: Math.max(3, Math.round(n.bh * 0.5)), leg: Math.min(1, n.leg) }; }
// The last slap sends each one already hit off the screen in a straight line.
function slapped(toy, d, rise) {
  const { foe } = toy, now = clockNow();
  if (!toy.own) return false;
  Object.assign(toy, { flight: null, runs: null });
  Object.assign(foe.pose, { legs: 'stand', armL: 'up', armR: 'up', eyes: 'closed' });
  const from = { x: toy.x, y: Math.min(toy.y, floorY()) }, to = { x: (d > 0 ? env.W : 0) + d * toy.beyond, y: from.y - rise }, ms = Math.max(220, Math.abs(to.x - from.x) / env.W / SPEED * 1000);
  Object.assign(toy, { struck: true, looks: 'closed', arms: 'up', out: { at: now, ms, d, from, to, turn: 0, seen: now } });
  shines(toy);
  toy.band = { at: now, ms, from: { x: from.x, y: from.y - toy.high / 2 }, to: { x: to.x, y: to.y - toy.high / 2 }, wide: toy.high };
  return true;
}
// Use the dressed rig around its actual pivot. A crown or a tall hat can reach
// farther down than the feet once it has turned over.
const sizes = new WeakMap();
function radiusOf(foe) {
  const rig = rigOf(foe, clockNow());
  let box = sizes.get(rig);
  if (!box) {
    const { c0, r0, c1, r1 } = bounds(rig.px), mid = middleRow(rig);
    const half = Math.max(-c0, c1 + 1), low = r1 + 1 - mid;
    box = { half, low, mid, radius: Math.hypot(half, Math.max(low, mid - r0)) };
    sizes.set(rig, box);
  }
  return { ...box, radius: box.radius * foe.s };
}

// As long as its farthest corner could touch the ground, turn only as far as the nearest lower corner allows.
function turnsOn(toy, now) {
  const { foe, out } = toy, { half, low, mid, radius } = radiusOf(foe);
  const far = Math.hypot(half, low), room = (floorY() - Math.round(toy.y)) / foe.s - mid;
  out.turn += 4 * Math.PI * (now - out.seen) / out.ms; out.seen = now;
  if (room * foe.s < radius) {
    const limit = Math.asin(clamp(room / far, 0, 1)) - Math.atan2(low, half);
    out.turn = Math.min(out.turn, Math.max(0, limit));
  }
  return out.turn;
}
// In one line, turning, flat at first. Once it's off the screen it is out of sight.
function goesOut(toy, me, now) {
  const { foe, out } = toy, { at, ms, d, from, to } = out, t = part(now, at, ms), S = env.S, edge = d > 0 ? env.W : 0;
  toy.x = lerp(from.x, to.x, t); toy.y = lerp(from.y, to.y, t);
  if (now - at < 90) { foe.shape = { ...flatOf(foe) }; foe.nextMorph = now + 60; }
  toy.rot = d * turnsOn(toy, now);
  const y = toy.y - toy.high / 2;
  if (t < 1 && d * (toy.x - edge) < radiusOf(foe).radius) { fx.emit({ owner: me, aboveFloor: true, kind: 'square', x: toy.x + rand(-4, 4) * S, y: y + rand(-5, 5) * S, vx: -d * rand(0, 10) * S, vy: rand(-8, 6) * S, g: 16 * S, life: rand(420, 800), size: rand(0.5, 1.1), color: pick(GOLD), shrink: true, fade: 1 }); return; }
  star(me, edge - d * 3 * S, y, 460, Math.max(2, Math.round(1.5 * S)));
  for (let i = 0; i < 10; i++) fx.emit({ owner: me, aboveFloor: true, kind: 'square', x: edge, y: y + rand(-4, 4) * S, vx: -d * rand(10, 60) * S, vy: rand(-26, 18) * S, g: 60 * S, life: rand(360, 640), size: rand(0.5, 1), color: pick(GOLD), shrink: true, fade: 1 });
  Object.assign(toy, { out: null, x: to.x, rot: 0 });
  hides(toy);
  if (toy.watcher && toy.own) {
    foe.tint = null;
    toy.watcher();
    toy.gone = true;
  }
}
// Nothing of it is on the screen now: nobody can pick it up there, and whatever cuts this short finds it on the ground, just inside the edge.
function hides(toy) {
  const { foe } = toy, { x1, x2, y } = FLOOR.geom();
  if (!toy.own) return;
  toy.hid = true;
  Object.assign(foe, { alpha: 0, x: clamp(clamp(toy.x, x1, x2), EDGE * env.S, env.W - EDGE * env.S), y, jump: 0, rot: 0, rotAround: 'feet' });
}
function shows(toy) { if (toy.hid) { toy.hid = false; toy.foe.alpha = 1; } }
// Back on its feet, as itself: at x on the ground.
function itself(toy, x) {
  const { foe } = toy, q = FLOOR.geom();
  if (!toy.own) return;
  shows(toy);
  if (!duelOn()) Object.assign(foe.pose, asBefore);
  x = clamp(x, q.x1, q.x2);
  Object.assign(foe, { x, y: q.y, jump: 0, rot: 0, rotAround: 'feet', tint: null, moving: false, dest: null, anchor: { ledge: FLOOR, dx: x - q.x1, rest: 'stand' } });
  toy.gone = true;
  if (toy.grip) toy.grip.done = true;
}
// Where it is, or, off the screen, back inside: no further at once than it is tall.
function inside(x, high) {
  const home = clamp(x, EDGE * env.S, env.W - EDGE * env.S);
  return x + clamp(home - x, -0.9 * high, 0.9 * high);
}
// Cut short: whoever is up in the air falls from there. The duel sees to it for its two, also to bringing one back that is out of sight (fights.js,
// ending), and for those who watch (recoverSpectator).
function letGo(toys, D) {
  for (const toy of toys) {
    const { foe } = toy, spot = toy.taken && toy.seen, held = spot && toy.has();
    darkens(toy);
    if (toy.grip) {
      toy.grip.done = true;
      const fighter = D.f.get(foe);
      if (fighter.heldBy === toy.grip) fighter.heldBy = null;
    }
    // A cut before the edge returns the spectator to the duel's recovery.
    if (toy.watcher && !toy.gone) D.ultra.struck.delete(foe);
    if (!spot) { toy.gone = true; continue; }
    if (toy.hid && !toy.fights) { shows(toy); puffs(toy.by, spot.x, spot.y - toy.high / 2, foe.s, 9); }
    foe.x = inside(spot.x, toy.high);
    Object.assign(foe.pose, asBefore);
    toy.gone = true;
    if (!held || (D && !toy.fights)) continue;
    Object.assign(foe, { rot: 0, rotAround: 'feet', tint: null });
    if (!toy.fights) fallDown({ me: foe, n: foe.gen }, { dropped: true }).catch(e => { if (!(e instanceof Cancelled)) console.error(e); });
  }
}

// ---------- what a slap looks like ----------
// Behind whoever flies: its line, in the colors of her bracelet, that follows it off the screen.
function paintsBand({ at, ms, from, to, wide }, look, now, many) {
  const tail = part(now, at + 170, ms + 90), head = part(now, at, ms), { ctx } = env;
  if (tail >= 1) return;
  const long = Math.hypot(to.x - from.x, to.y - from.y), v = Math.max(2, Math.round(clamp(wide / 7, env.S, 2.6 * env.S) * (many > 3 ? 0.75 : 1)));
  const steps = k => Math.round(k * long / v), end = steps(head);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
  ctx.translate(Math.round(from.x), Math.round(from.y)); ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x));
  BRACELET.forEach((tag, i) => {
    const row = to.x > from.x ? i : BRACELET.length - 1 - i, begin = steps(tail) + [3, 1, 0, 2, 4][i], y = (row - 2.5) * v;
    ctx.fillStyle = colorOf(tag, 0, 0, now, look);
    if (end > begin) ctx.fillRect(begin * v, y, (end - begin) * v, v);
    // (It ends in single squares.)
    if (tail > 0) for (const [k, n] of [[-3, 2], [-6, 1]]) if (begin + k + n < end) ctx.fillRect((begin + k) * v, y, n * v, v);
  });
  ctx.restore();
}
// Where it hits: rays of gold, all round but longest the way it goes.
const RAYS = [-2.7, -2, -1.4, -0.95, -0.5, 0.45, 0.9, 1.4, 2.1, 2.8], BANG = 300;
function paintsBang({ at, x, y, d, size }, look, now) {
  const t = (now - at) / BANG, { ctx } = env;
  if (t >= 1) return;
  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, env.W, floorY()); ctx.clip();
  RAYS.forEach((a, i) => {
    const far = 0.55 + 0.45 * Math.cos(a) + (i % 2 ? 0.22 : 0), from = lerp(3, 17 * far, easeOut(t)) * size, to = lerp(9, 26 * far, easeOut(t)) * size, wide = Math.max(1, Math.round((i % 2 ? 2.4 : 1.6) * (1 - t) * size));
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y)); ctx.rotate(d > 0 ? a : Math.PI - a);
    ctx.fillStyle = colorOf(i % 2 ? '@G' : '@Y', 0, 0, now, look);
    ctx.fillRect(from, -wide / 2, to - from, wide);
    ctx.restore();
  });
  ctx.restore();
}
// A star with squares of `unit` pixels. Close to the ground it is a little higher, so that its lower arm ends at the floor's line.
const star = (me, x, y, life, unit) => fx.star(x, Math.min(y, floorY() - 3 * unit), life, { owner: me, color: GOLD[1], core: '#FFFFFF', unit });

// ---------- the course ----------
// So large is a square of the paw: it reaches from the top of the screen to the ground, and is a third as wide as that is high.
const squareOf = () => Math.max(2, Math.round(Math.min(env.H / 108, env.W / 100)));
// She yawns: she has all the time in the world. A good long stretch. She sits.
async function begins(g, face, u) {
  const me = g.me, p = me.pose;
  setShape(me, 'tall', 'front');
  p.eyes = 'closed';
  const pictures = picturesOf(me, u, clockNow()), until = clockNow() + 440;
  let frame;
  do { await tick(g); frame = pictures.next(); } while (!frame.done);
  while (clockNow() < until) await tick(g);
  onFeet(me, face);
  p.eyes = 'closed';
  poses(me, 'stretch', face);
  await animate(460, g, t => { p.tail = 0.3 * Math.sin(t * 9); });
  p.tail = 0; p.eyes = 'center';
  poses(me, 'sit', face);
  return frame.value;
}
// As she was before.
function gathers(me, s) {
  Object.assign(me.pose, { variant: null, legs: 'stand', eyes: 'center', tail: 0 });
  Object.assign(me, { bob: 0, s });
}
// Which way they are slapped, `d`, and where everything is along that way: so far from the edge of the screen behind her. along() makes one of
// a screen x, and the other way round. row: them, the nearest to that edge first, each with where the first bat (first) and the second (last) puts it.
function courseOf(me, toys, u) {
  const { W, S } = env, half = PAW.half * u, middle = toys.reduce((sum, toy) => sum + toy.x, 0) / toys.length;
  const room = d => (d > 0 ? W - me.x : me.x);
  let d = Math.sign(middle - me.x) || (me.x < W / 2 ? 1 : -1);
  if (room(d) < 0.45 * W) d = -d;                                                     // (a long way to fly)
  const along = x => (d > 0 ? x : W - x), her = along(me.x), row = [...toys].sort((a, b) => along(a.x) - along(b.x)), many = row.length - 1;
  // Leave the full width of every body. In a crowd use the floor behind her too.
  const gap = gapFor(row);
  const places = lineUp(row, her, Math.max(her + 26 * S, 0.3 * W), 0.2 * W);
  const spot = places[0], far = places[many];
  const run = Math.min(0.08 * W, 0.2 * (W - spot), Math.max(0, W - far - row[many].half - S));
  let previous = 0;
  row.forEach((toy, i) => {
    const q = along(toy.x), last = places[i], front = last > her;
    const next = i < many ? along(row[i + 1].x) : Math.min(q + 0.2 * W, W - 1.2 * half);
    const limit = front ? W - toy.half - S - (far - last) : her - 10 * S - toy.half;
    const width = i ? row[i - 1].half + toy.half + gap : 0;
    previous = Math.max(q, previous + width, Math.min(Math.max(next, last + 0.1 * W), limit));
    toy.first = along(previous);
    toy.last = along(last);
    toy.run = front ? run : 0;
  });
  return { d, along, half, row, far: far + run, near: spot + row[0].run, back: Math.min(spot - 0.2 * W, Math.max(spot - 0.3 * W, 0.9 * half)) };
}

// Leave room for arms and for a turn. In the tightest rows keep at least one pixel between bodies.
const gapFor = row => clamp((0.55 * env.W - row.reduce((sum, toy) => sum + 2 * toy.half, 0)) / row.length, env.S, 7 * env.S);

// Distances from one edge, leaving Bastet a gap and nobody further than `edge`. Put the fewest possible on the other side.
function lineUp(row, her, start, margin, edge = env.W) {
  const { S } = env;
  if (!row.length) return [];
  const gap = gapFor(row);
  let distance = 0;
  const wide = row.map((toy, i) => (i ? distance += row[i - 1].half + toy.half + gap : 0));
  const end = edge - row.at(-1).half - S;
  for (let i = 0; i < row.length; i++) {
    const lo = her + 10 * S + row[i].half, hi = end - (distance - wide[i]);
    if (lo > hi && i < row.length - 1) continue;
    const first = i ? lo : clamp(Math.min(start, edge - margin - distance), lo, hi);
    const left = i && her - 10 * S - row[i - 1].half - wide[i - 1];
    return wide.map((x, j) => j < i ? x + left : first + x - wide[i]);
  }
}

// All of it.
async function paws(g, targets, strike, slips = () => null) {
  const me = g.me, s = me.s, p = me.pose, { S } = env, foes = targets.filter(Boolean);
  if (!foes.length) return;
  const u = squareOf(), D = duelOn(), all = foes.map(foe => toyOf(foe, me, D, strike));
  let toys = all, paw = null;
  try {
    const pictures = await begins(g, Math.sign(all[0].x - me.x) || me.face || 1, u);
    // (Whoever has begun something else by now isn't in the game.)
    toys = all.filter(toy => toy.plays);
    for (const toy of all) if (!toy.plays) toy.take();
    if (!toys.length) return;
    paw = greatPaw(me, u, pictures);
    const small = smallPaw(me, pictures.small), look = lookOf(me), bangs = [], { d, along, half, row, far, near, back } = courseOf(me, toys, u), ground = floorY();
    const lone = row.length === 1, left = () => toys.some(toy => toy.plays);
    Object.assign(paw, { left: d < 0, small });
    // Ask before the first bat. Even on a high ledge the leap has cleared the toes
    // before they descend. The short sweep stays within the width of the paw.
    const empty = all.length === 1 && emptyPlace(slips, row[0].foe, 815);
    paw.under.push(now => { for (const toy of toys) if (toy.band && toy.own) paintsBand(toy.band, look, now, row.length); });
    paw.behind.push(now => {
      for (const bang of bangs) paintsBang(bang, look, now);
      small.draw();
      if (!empty && isCurrent(g)) for (const toy of toys) moves(toy, me, now);
    });
    // The large paw to `to`, and in the same moments her small one to `arm`, and she leans over so far.
    const move = async (ms, to, { ease = easeInOut, size = 1, arm = small.turn, lean = 0, dark = paw.dark, fn = () => {} } = {}) => {
      const a = paw.elbowAt(paw), b = paw.elbowAt(to), was = { size: paw.size, arm: small.turn, rot: me.rot, dark: paw.dark };
      await animate(ms, g, t => {
        const k = ease(t);
        paw.goes(a, b, k);
        Object.assign(paw, { size: lerp(was.size, size, k), dark: lerp(was.dark, dark, t) });
        small.turn = lerp(was.arm, arm, k);
        me.rot = lerp(was.rot, d * lean, k);
        fn(t);
      });
    };
    const hands = hand => { paw.hand = hand; small.hand = hand === 'back' ? 'back' : 'palm'; };
    // There, `lag` radians behind its elbow.
    const at = (q, y, lag) => ({ x: along(q), y, angle: d * lag });
    // Nobody is left to play with.
    const goes = () => move(330, { x: paw.x, y: -38 * u, angle: paw.angle }, { ease: t => t * t, size: paw.size, arm: 2.1, dark: 0 });
    // She lifts one small paw, and gold rises from it. The large one comes down behind the first of them, its soft pads up.
    const [first] = row, q0 = along(first.x), level = Math.max(10 * u, first.y - 0.32 * env.H), behind = clamp(q0 - half - 0.07 * env.W, 0.35 * half, env.W);
    poses(me, 'sit', d);
    small.shown = true;
    hands('palm');
    if (empty) {
      first.gone = true;
      const q = along(empty.x);
      Object.assign(paw, at(q - 5 * u, -34 * u, 0));
      await move(620, at(q - 5 * u, -u, 0), { arm: LIFTED, dark: 0.22, lean: -0.12 });
      hands('back');
      await move(195, at(q, empty.y, 0), { ease: t => t * t, arm: 1.6, lean: 0.13 });
      await move(160, at(q + 6 * u, empty.y - 3 * u, 0), { ease: easeOut, arm: STRUCK, lean: 0.2 });
      p.eyes = 'wide';
      hands('palm');
      await move(410, at(q + 6 * u, -38 * u, 0), { arm: LIFTED, dark: 0 });
      await animate(230, g, t => { small.turn = lerp(LIFTED, 2.1, t); });
      return;
    }
    Object.assign(paw, at(behind, -34 * u, 0.06));
    await move(480, at(behind, level, 0.12), { ease: easeOut, arm: LIFTED, dark: 0.22, fn: t => {
      const { x, y } = small.end;
      if (t < 0.7) fx.emit({ owner: me, aboveFloor: true, kind: 'square', x: x + rand(-2, 2) * s, y, vx: rand(-3, 3) * s, vy: -rand(0.7, 1.3) * env.H, life: rand(420, 700), size: rand(0.5, 1), color: pick(GOLD), shrink: true, fade: 1 });
    } });
    const sways = (ms, fn = () => {}) => { const { y } = paw, { turn } = small; return animate(ms, g, t => { const k = Math.sin(t * Math.PI * 2); paw.y = y - 1.6 * u * k; small.turn = turn - 0.13 * k; fn(t); }); };
    await sways(240);
    // She bats from one end of the row to the other.
    hands('back');
    const batted = clockNow() + 95, apart = Math.min(90, 420 / row.length);
    if (!D) first.stars = u;                       // (in a duel it brings a small star and sparks of its own as it decides)
    first.flies(first.first, ground, { at: batted, up: 0.13 * env.H });
    const contact = along(first.x);
    await move(95, at(contact, first.y, 0), { ease: straight, arm: 1.2, lean: 0.07 });
    if (lone) await move(55, at(contact + 0.1 * env.W, first.y, -0.12), { ease: straight, arm: 1.6, lean: 0.1 });
    else {
      // The toes pass the whole row. The arm is upright so it reaches a ledge at the same x.
      const across = along(row.at(-1).x) + 6 * u;
      const bat = () => {
        for (const toy of row) if (!toy.asked && !toy.flight && along(paw.x) + 10 * u >= along(toy.x) && paw.y >= toy.y - toy.high / 2) {
          toy.flies(toy.first, ground, { up: 0.13 * env.H });
        }
      };
      if (first.y < ground) await move(70, at(contact, ground, 0), { ease: straight, arm: 1.3, fn: bat });
      await move(Math.max(55, (across - contact) / env.W * 330), at(across, ground, 0), { ease: straight, arm: 1.6, lean: 0.1, fn: bat });
    }
    if (lone && !left()) { await goes(); return; }
    // She waits, her paw held up over them, on their other side.
    const places = row.map(toy => along(toy.first)), lowest = Math.min(...places), highest = Math.max(...places), flown = batted + FLIGHT + HOP + (lone ? 0 : 60 + row.length * apart), over = clamp(highest + half + 0.09 * env.W, 0.9 * half, env.W - 0.9 * half);
    hands('palm');
    await move(460, at(over, ground - 0.4 * env.H, -0.1), { arm: OVER, lean: 0.1 });
    while (clockNow() < flown) await tick(g);
    await sways(460, t => { for (const toy of toys) toy.looks = t < 0.33 ? 'left' : t < 0.66 ? 'right' : 'up'; });
    if (!left()) { await goes(); return; }
    // She reaches out over them, and pulls them all back before her. And her paw goes on, up, and far back.
    hands('back');
    const from = clockNow() + 70, sweep = lone ? 170 : 400, lands = from + sweep + (lone ? 480 : 280), begin = Math.max(over, highest + half + 9 * S), end = Math.max(back, (lone ? highest : lowest) - 0.12 * env.W);
    const reaches = toy => clamp((begin - 0.9 * half - along(toy.first)) / (begin - end), 0, 0.92);      // (how much of the sweep is over by then)
    // The paw gathers the whole row. Equal progress keeps the outer ones from overtaking the inner ones.
    const outer = row.at(-1), when = from + reaches(outer) * sweep;
    for (const toy of toys) toy.flies(toy.last, ground, { at: when, ms: lands - when, up: (lone ? 0.2 : 0.13) * env.H });
    await move(70, at(begin, ground - 4 * u, -0.16), { arm: 1.6, lean: 0.14 });
    let hit = false;
    await move(sweep, at(end, ground - 3 * u, 0.12), { ease: straight, arm: LIFTED, fn: t => { if (t >= reaches(outer) && outer.plays && !hit) { hit = true; hitStars(me, outer.x, ground - outer.high / 2, s, u); } } });
    await move(Math.max(320, lands + HOP - clockNow()), at(back, ground - 0.17 * env.H, 0.45), { size: BLOW, arm: DRAWN, lean: -0.16, dark: 0.3, fn: t => { if (t > 0.4) hands('slap'); } });
    // There it trembles, as a cat does before it leaps. Whoever sees it runs.
    const t0 = clockNow(), high = paw.y, still = paw.x, HOLD = 640;
    for (const toy of toys) Object.assign(toy, { looks: 'up', runs: { at: t0 + 170, ms: HOLD - 90, by: d * toy.run } });
    for (let ms = 0; ms < HOLD && left(); ms = clockNow() - t0) {
      await tick(g);
      const t = part(clockNow(), t0, HOLD), shakes = Math.sin(clockNow() / 19);
      Object.assign(paw, { x: still + shakes * 0.3 * u, y: high - 0.05 * env.H * t });
      small.turn = DRAWN - 0.15 * t;
      me.rot = -d * (0.16 + 0.03 * t + 0.02 * shakes);
      if (ms > 170) for (const toy of toys) toy.looks = 'wide';
    }
    if (!left()) { await goes(); return; }
    // One slap.
    paw.blur = true;
    let struck = 0, since = -Infinity;
    const slaps = () => {
      const edge = along(paw.x) + PAW.pads * u * paw.size, now = clockNow();
      row.forEach((toy, i) => {
        if (toy.passed || edge < along(toy.x) - 0.5 * toy.half) return;
        toy.passed = true;
        if (!slapped(toy, d, env.H * (lone ? 0.26 : lerp(0.5, 0.12, i / (row.length - 1))))) return;
        const y = toy.y - toy.high / 2, whole = !struck++;
        bangs.push({ at: now, x: toy.x, y, d, size: u * (whole ? 1.6 : 0.6) });
        hitStars(me, toy.x, y, toy.foe.s, u);
        if (whole) { since = now; bursts(me, toy.x, y, d, u); shakes(me, toy.x, ground); }
      });
      paw.light = 0.16 * Math.max(0, 1 - (now - since) / 200);
    };
    const ahead = PAW.pads * u * BLOW;
    await move(110, at(near - ahead, ground - 0.5 * u, 0.06), { ease: t => t ** 1.6, size: BLOW, arm: 0.9, lean: 0.1, fn: slaps });
    if (!lone) await move(clamp((far - near) / env.W / 1.1 * 1000, 60, 350), at(far - ahead, ground - 0.5 * u, -0.05), { ease: straight, size: BLOW, arm: 1.5, lean: 0.16, fn: slaps });
    // And on, past them, without a stop: up and out of the picture.
    await move(260, at(far - ahead + 0.22 * env.W, ground - 0.24 * env.H, -0.5), { ease: t => lerp(easeOut(t), t, 0.25), size: BLOW, arm: STRUCK, lean: 0.22, fn: slaps });
    paw.blur = false; paw.light = 0;
    await move(400, at(far - ahead + 0.36 * env.W, -44 * u, -0.6), { ease: t => t * (0.5 + 0.5 * t), size: BLOW, lean: 0.06, dark: 0 });
    paw.shown = false;
    await animate(170, g, t => { small.turn = lerp(STRUCK, 1, t); me.rot = d * 0.06 * (1 - t); });
    me.rot = 0;
    small.shown = false;
    // She licks her paw. And there somebody looks round the edge, and hops back in, and whoever else was there after it.
    poses(me, 'swat', d);
    p.eyes = 'closed';
    const back2 = row.filter(toy => toy.own), t1 = clockNow(), { x1, x2 } = FLOOR.geom();
    // Within a comfortable leap when she comes to help the other up, and on the floor, which can end before the screen does. A longer hop in
    // leaves less time to peek.
    const spots = lineUp(back2, along(me.x), along(me.x) + 230 * S, 13 * S, Math.min(env.W, along(d > 0 ? x2 : x1)));
    const duration = clamp((env.W - (spots[0] ?? env.W)) * 0.6, 260, 560), HOPS = back2.length === 1 ? 900 - duration : 640;
    back2.forEach((toy, i) => Object.assign(toy, { rot: 0, place: along(spots[i]), looks: 'wide', arms: 'side' }));
    // A single translation brings the row in at full spacing, even at the edge.
    await animate(HOPS + duration + 40, g, () => {
      const ms = clockNow() - t1, hop = part(ms, HOPS, duration);
      me.bob = Math.floor(ms / 110) % 2 ? Math.round(0.4 * s) : 0;
      back2.forEach((toy, i) => {
        if (!toy.own) return;
        const peek = lerp(back2[0].brink, 0.1 * back2[0].half, easeOut(part(ms, 100, 170)));
        const x = spots[i] + (env.W + peek - spots[0]) * (1 - hop);
        if (ms > 100 && x <= env.W + toy.brink) shows(toy);
        toy.x = along(x);
        const cross = spots[i] < along(me.x);
        const up = cross ? Math.min(1, (x - spots[i]) / (toy.half + S), (env.W - x) / (toy.half + S)) * 24 : 0;
        toy.y = ground - Math.max(4 * 7 * hop * (1 - hop), up) * S;
        toy.looks = hop ? 'closed' : ms % 300 < 150 ? 'left' : 'right';
      });
    });
    me.bob = 0;
    for (const toy of back2) itself(toy, toy.place);
    p.eyes = 'center';
    await wait(80, g);
  } finally {
    if (paw) props.delete(paw);
    letGo(all, D);
    gathers(me, s);
    me.rot = 0;
    if (isCurrent(g)) { onFeet(me, me.face); setShape(me, 'normal', 'front'); }
  }
  await wait(120, g);
}
// What the slap does to the ground there: two flat rings of dust run out over it, one after the other, it cracks, and dust and rubble fly both
// ways. All of it ends at the floor's line, and nobody near is startled.
const SMOKE = ['#EDE7DF', '#D8CFC2', '#C4B9AA'], RUBBLE = ['#8C7B6B', '#6E5F51', '#A89584'];
function shakes(me, x, y) {
  const s = me.s;
  ring(me, x, y, 31, 0);
  ring(me, x, y, 42, 140);
  cracks(me, x, y);
  const flies = (n, at) => { for (let i = 0; i < n; i++) fx.emit({ owner: me, aboveFloor: true, kind: 'square', ...at() }); };
  for (const side of [-1, 1]) flies(11, () => ({ x: x + side * rand(2, 6) * s, y: y - rand(0, 1) * s, vx: side * rand(17, 42) * s, vy: -rand(4, 14) * s, g: 50 * s, life: rand(380, 620), size: rand(0.6, 1.2), color: pick(SMOKE), shrink: true, fade: 0.85 }));
  flies(8, () => ({ x: x + rand(-4, 4) * s, y: y - s, vx: rand(-11, 11) * s, vy: -rand(12, 22) * s, g: 70 * s, life: rand(450, 650), size: rand(0.5, 0.8), color: pick(RUBBLE), fade: 1 }));
}
// A mark on the ground for `ms`, painted by `paint(ctx, t)`.
function mark(me, kind, from, ms, paint) {
  const prop = { kind, owner: me, aboveFloor: true, alpha: 1, draw(now) {
    const t = (now - from) / ms;
    if (t >= 1) props.delete(prop); else if (t >= 0) paint(env.ctx, t);
  } };
  props.add(prop);
}
// White at the edge with dust inside it, so it shows on light and dark: `reach` of her pixels wide in the end.
function ring(me, x, y, reach, delay) {
  const s = me.s, n = Math.round(reach * 1.3), high = Math.max(1, Math.round(s * 0.6));
  mark(me, 'shockwave', clockNow() + delay, 420 + reach * 5, (ctx, t) => {
    ctx.globalAlpha = 0.85 * (1 - t);
    for (const [color, inset] of [['#FFFFFF', 0], [SMOKE[2], 1.5]]) {
      const wide = Math.max(1, lerp(3, reach, easeOut(t)) - inset) * s;
      ctx.fillStyle = color;
      for (let k = 0; k < n; k++) { const a = k / n * 2 * Math.PI; ctx.fillRect(Math.round(x + Math.cos(a) * wide - s / 2), Math.round(y - s / 2 + Math.sin(a) * wide * 0.22), s, high); }
    }
  });
}
// A jagged line out both ways and down to the floor's line, with a branch on either side.
function cracks(me, x, y) {
  const s = me.s, cells = [[0, 0]], LOW = 3, thick = Math.max(1, Math.round(s * 0.5));
  for (const side of [-1, 1]) {
    const n = Math.round(rand(8.4, 11.2)), branch = Math.round(n * 0.55);
    for (let c = 1, r = 0; c <= n; c++) {
      if (r < LOW && Math.random() < 0.35) r++;
      cells.push([side * c, r]);
      if (c === branch) for (let k = 1; r + k <= LOW; k++) cells.push([side * (c + Math.ceil(k / 2)), r + k]);
    }
  }
  mark(me, 'cracks', clockNow(), 2130, (ctx, t) => {
    ctx.globalAlpha = 0.8 * (1 - t * t);
    ctx.fillStyle = '#3E3229';
    for (const [c, r] of cells) ctx.fillRect(Math.round(x + c * s - s / 2), Math.round(y - (LOW - r) * s) - thick, s, thick);
  });
}
// A bat: a few stars, large ones.
function hitStars(me, x, y, s, u) {
  for (let i = 0; i < 12; i++) {
    const angle = rand(0, 2 * Math.PI), speed = rand(10, 24) * s;
    fx.emit({ owner: me, aboveFloor: true, kind: 'square', x, y, vx: speed * Math.cos(angle), vy: speed * Math.sin(angle), color: pick(GOLD), life: 380, shrink: true });
  }
  star(me, x, y, 260, Math.max(1, Math.round(u * 0.6)));
}
// The slap: gold and tufts of fur, the way it goes.
function bursts(me, x, y, d, u) {
  star(me, x, y, 340, Math.max(2, Math.round(1.4 * u)));
  for (let i = 0; i < 64; i++) {
    const k = Math.random();
    fx.emit({ owner: me, aboveFloor: true, kind: 'square', x: x + rand(-3, 3) * u, y: y + rand(-6, 4) * u, vx: d * lerp(0.1, 1.1, k) * env.H * rand(0.6, 1.2), vy: lerp(-0.75, 0.05, Math.random()) * env.H * (1.1 - 0.7 * k), g: 1.4 * env.H, life: rand(460, 980), size: rand(0.8, 2.3) * u / env.S, color: pick(i % 3 ? GOLD : DUST), shrink: true, fade: 0.95 });
  }
}

export default {
  label: 'Paw of Bastet',
  // On a window in the upper part of the screen a leap would go out over the top: there one goes low along it, but still over her if she is up there too.
  clear: (me, foe) => {
    const away = Math.sign(foe.x - me.x) || 1, low = foe.y < 0.55 * floorY();
    return [{ side: away, low }, { side: -away, low: low && me.y - foe.y > heightOf(foe) }];
  },
  ultra: paws,
};
