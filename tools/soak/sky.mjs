// Random trips by sky window for as long as you like: every companion at any size, on any screen, alone or
// with others, some cut short, some while the windows move. It runs the engine on a pretend clock and draws
// into a canvas that only remembers where something was drawn, so nothing opens. Looked for: more than four
// windows at once, a companion nobody can see, a trip that never ends, gives up or takes too long, one that
// ends anywhere else than where it was going, a wrong pose at the end, and anything left behind. The same
// seed makes the same trips.
//
//   node tools/soak/sky.mjs [--for 540] [--seed 1]     --for: stop after about that many seconds
//
// Exit code 1 when it finds something (each finding comes with its trip) or when no trip by window arrived at
// all, 2 for an option it doesn't know.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { BoundsCanvas } from '../lib/bounds-canvas.mjs';
import { loadAbilities } from '../lib/idle-recording.mjs';   // (it also stands in for the browser's canvas)
import { randomFrom } from '../../preview/gallery/random.js';
import { readOptions } from './options.mjs';

const { env, startRun, Cancelled } = await import('../../engine/core.js');
const { useClock } = await import('../../engine/clock.js');
const { makeCompanion, drawCompanion, morph, snapShape, spotPoint, cast } = await import('../../engine/companion.js');
const { initWorld, refreshWorld, discoverLedges, FLOOR } = await import('../../engine/world.js');
const { arrive, travelTo } = await import('../../engine/travel.js');
const { props, drawStage, drawStageFront } = await import('../../engine/stage.js');
const { openingOf } = await import('../../engine/skywindows.js');
const fx = await import('../../engine/particles.js');

const read = async file => JSON.parse(await readFile(new URL(`../../companions/${file}`, import.meta.url), 'utf8'));
const ids = await read('index.json');
const designs = Object.fromEntries(await Promise.all(ids.map(async id => [id, await read(`${id}/design.json`)])));
await loadAbilities(designs);

const SLOWEST = 6500;                    // ms a trip may take (Anansi, the widest, needs 6300 across a big screen)
const FAINT = 0.05;                      // (fainter than that, it's as good as gone)
const SEEN = 0.1;                        // so much of it can always be seen,
const BLINK = 10;                        // but for a single frame among so many
const THIN = { spark: BLINK - 1 };       // (or a few: a thin star, of which only the tip is over the sill for a moment)
const REST = { legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', blink: false };

// Plays trips [{ id, from, to, at, stopAt }] (a place: [surface's id, or 'floor', x]) until all have ended.
// go: what takes them there (the test puts a broken one in).
async function play({ W, H, s, seed: from, ledges, trips, onFrame, move, go, max = 30000 }) {
  const random = Math.random, start = 100000;
  let now = start, frames = [], timers = [], failed = null;
  Math.random = randomFrom(from);
  useClock({ now: () => now, frame: cb => { frames.push(cb); }, later: (cb, ms = 0) => { timers.push({ cb, at: now + ms }); } });
  Object.assign(env, { S: s, W, H, MIN_S: 1, MAX_S: 10, unit: 1 });
  const surfaces = ledges.map(l => ({ kind: 'edge', ownerId: l.id, weight: 1, ...l }));
  initWorld({ snapshot: () => ({ viewport: { width: W, height: H }, surfaces, floor: { y: H - 6 }, occluders: [] }) });
  props.clear(); fx.clear();
  // (x is where that is at the start: a surface that has moved since takes its places with it.)
  const spot = ([id, x]) => (id === 'floor' ? { ledge: FLOOR, dx: x, rest: 'stand' }
    : { ledge: discoverLedges().find(q => q.id === id), dx: x - ledges.find(q => q.id === id).x1, rest: 'stand' });
  const all = trips.map(t => { const me = makeCompanion(designs[t.id], s); arrive(me, spot(t.from)); snapShape(me); return me; });
  cast.splice(0, cast.length, ...all);
  const out = trips.map(() => ({ started: null, goal: null, took: null, cancelled: false, stopped: false, sailing: false, off: 0 }));
  const draw = () => { env.ctx = new BoundsCanvas().getContext('2d'); drawStage(now); for (const me of all) drawCompanion(me, now); drawStageFront(now); fx.draw(now); };
  const step = async () => { const due = frames; frames = []; for (const cb of due) cb(now); await setImmediate(); };
  try {
    draw();
    while (now - start < max && !out.every(o => o.took !== null || o.cancelled)) {
      trips.forEach((trip, i) => {
        const o = out[i], t = now - start;
        if (o.started === null && t >= (trip.at ?? 0)) {
          o.started = now;
          const to = spot(trip.to);
          o.goal = { id: to.ledge.id, dx: to.dx };             // (along its surface, which may be moved meanwhile)
          go(to, startRun(all[i]), 'skywindows').then(() => { o.took = now - o.started; }, e => { if (e instanceof Cancelled) o.cancelled = true; else failed = e; });
        }
        if (trip.stopAt != null && !o.stopped && !o.cancelled && o.took === null && t >= trip.stopAt) {
          o.stopped = true;
          o.sailing = [...props].some(p => p.kind === 'skyshadow' && p.owner === all[i]);   // (cut short from its first title bar to its last)
          all[i].gen++;
        }
      });
      move?.(surfaces, now - start);
      now += 16; refreshWorld();
      const waiting = timers; timers = [];
      for (const q of waiting) if (q.at <= now) q.cb(); else timers.push(q);
      await step();
      if (failed) throw failed;
      all.forEach((me, i) => {
        morph(me, now);
        const pt = me.anchor && spotPoint(me, me.anchor);
        if (!pt || (me.moving && out[i].took === null)) return;
        if (out[i].took !== null) out[i].off = Math.max(out[i].off, Math.hypot(pt.x - me.x, pt.y - me.y));      // (the app would show that as a jump)
        Object.assign(me, pt);
      });
      draw();
      onFrame(all, now);
    }
    return { out, all, left: [...props].filter(p => p.kind?.startsWith('sky')) };   // (a splash may still be there after a hop)
  } finally { for (const me of all) me.gen++; await step(); Math.random = random; useClock(null); }
}

// How much of a companion behind the desktop can be seen, 0..1: as the shadow that shows through the desktop, or
// else in one of its windows (the same as in tools/skywindows.test.mjs; at Infinity its trail is gone, so that
// doesn't count).
function boundsOf(draw, now) {
  const canvas = new BoundsCanvas().getContext('2d'), was = env.ctx;
  env.ctx = canvas;
  try { draw(now); } finally { env.ctx = was; }
  return canvas.bounds[0] < canvas.bounds[2] ? canvas.bounds : null;
}
function showing(me, windows, now, W, H) {
  const shadow = [...props].find(p => p.kind === 'skyshadow' && p.owner === me);
  if (!shadow?.behind) return 0;
  const { sail } = shadow, whole = boundsOf(t => sail({ x: me.x, y: me.y, w: 1e4, h: 1e4, s: me.s }, t), Infinity);
  if (!whole) return 0;
  const part = (l, t, r, b) => {
    const w = Math.min(r, whole[2]) - Math.max(l, whole[0]), h = Math.min(b, whole[3]) - Math.max(t, whole[1]);
    return w > 0 && h > 0 ? (w * h) / ((whole[2] - whole[0]) * (whole[3] - whole[1])) : 0;
  };
  if (boundsOf(shadow.draw, Infinity)) return part(0, 0, W, H);
  let most = 0, drawn = false;                               // (through a window only if that really draws it)
  shadow.sail = (...args) => { drawn = true; sail(...args); };
  for (const win of windows) {
    drawn = false; boundsOf(win.draw, now);
    const { x, y, w, h } = openingOf(win, now);
    if (drawn) most = Math.max(most, part(Math.max(0, x), Math.max(0, y), Math.min(W, x + w), Math.min(H, y + h)));
  }
  shadow.sail = sail;
  return most;
}

const SCREENS = [[1440, 900], [2560, 1440], [1024, 700], [800, 480], [390, 760], [3840, 1600]];
function randomTrips(id, rnd) {
  const pick = list => list[Math.floor(rnd() * list.length)], between = (a, b) => a + rnd() * (b - a);
  const s = pick([1, 1, 2, 3, 4, 5, 5, 6, 8, 10]), [W, H] = pick(SCREENS);
  const ledges = Array.from({ length: 3 }, (_, i) => {
    const w = between(20, 500), x1 = between(0, W - 30);
    return { id: `l${i}`, x1, x2: Math.min(W, x1 + w), y: Math.round(between(Math.min(H - 40, 12 * s), H - 30)), ...(rnd() < 0.15 ? { s: Math.min(s, 2) } : {}) };
  });
  // Where a companion may stand: as far from the ends as it always keeps (marginOn in engine/companion.js).
  const half = l => 9 * (l.s ?? s), roomy = [{ id: 'floor', x1: 0, x2: W }, ...ledges.filter(l => l.x2 - l.x1 >= 2 * half(l))];
  const place = () => { const l = pick(roomy); return [l.id, between(l.x1 + half(l), l.x2 - half(l))]; };
  const others = rnd() < 0.2 ? 2 : 0, stopAt = rnd() < 0.35 ? between(20, 5000) : null;
  const trips = [{ id, from: place(), to: place(), stopAt }, ...Array.from({ length: others }, () => ({ id: pick(ids), from: place(), to: place(), at: between(0, 1500) }))];
  return { s, W, H, ledges, trips, moving: rnd() < 0.2, seed: Math.floor(rnd() * 1e6) };
}
const slide = (W, s) => (surfaces, t) => {
  if (t > 1200 && t < 3000) for (const l of surfaces) { if (l.x2 < W - 1) { l.x1 += 1; l.x2 += 1; } if (l.y > 25 * s) l.y -= 1; }
};

// Every trip is one of these: by window and there, by window and cut short on the way, so near that it hopped,
// or cut short while it hopped. Only the first two test anything here.
export const tally = () => ({ arrived: 0, cut: 0, hops: 0, cutHops: 0, times: [] });

// Plays one screen with its trips (as randomTrips makes them) and gives what was wrong with them.
export async function tryOne(trip, count = tally(), go = travelTo) {
  const { W, H, s, trips } = trip, said = new Set(), findings = [], byWindow = new Set(), unseen = new Map();
  const bad = (kind, more = '') => { if (!said.has(kind)) { said.add(kind); findings.push(`${kind}${more && ` ${more}`}: ${JSON.stringify(trip)}`); } };
  try {
    const { out, all, left } = await play({ ...trip, go, move: trip.moving ? slide(W, s) : undefined, onFrame(who, now) {
      for (const me of who) {
        const open = [...props].filter(p => p.kind === 'skywindows' && p.owner === me && p.barAt != null && now >= p.barAt);
        if (open.length) byWindow.add(me);
        if (open.length > 4) bad('more than four windows at once');
        if (![me.x, me.y, me.rot, me.s, me.alpha].every(Number.isFinite)) bad('not a number');
        const gone = me.alpha < FAINT && showing(me, open, now, W, H) < SEEN;
        unseen.set(me, [...(unseen.get(me) || []), gone].slice(-BLINK));
        if (unseen.get(me).filter(Boolean).length > (THIN[me.design.id] ?? 1)) bad('nobody can see it', `(${me.design.id})`);
      }
    } });
    out.forEach((o, i) => {
      const me = all[i], name = me.design.id, used = byWindow.has(me);
      if (o.cancelled) {
        if (!o.stopped) bad('gave up by itself', name);
        count[o.sailing ? 'cut' : 'cutHops']++;
      } else if (o.took === null) bad('never ended', name);
      else {
        count[used ? 'arrived' : 'hops']++;
        if (used) count.times.push(o.took);
        if (o.took > SLOWEST) bad('too slow', `${name} ${o.took} ms`);
        const at = me.anchor, g = at?.ledge.geom();
        if (me.moving) bad('still on its way', name);
        if (!g) bad('no place', name);
        else {
          if (o.off > 3) bad('off its place', `${name} by ${Math.round(o.off)}`);
          if (at.ledge.id !== o.goal.id || Math.abs(at.dx - o.goal.dx) > 3) bad('not where it was going', `${name} on ${at.ledge.id} at ${Math.round(at.dx)}, not ${o.goal.id} at ${Math.round(o.goal.dx)}`);
        }
        for (const [k, v] of Object.entries(REST)) if (me.pose[k] !== v) bad('left in a pose', `${name} ${k} ${me.pose[k]}`);
      }
      // (Cut short in the hop to a surface that moved away at the very end, it is in the air: the runtime sees to that.)
      const hopping = o.cancelled && !o.sailing;
      if (used && trips.length === 1 && (me.alpha !== 1 || me.rot !== 0 || (me.jump !== 0 && !hopping) || me.rotAround !== 'feet' || me.tint)) bad('left crooked', `${name} alpha ${me.alpha} rot ${me.rot} jump ${me.jump}`);
    });
    if (left.length && out.every(o => o.took !== null || o.cancelled)) bad('left behind', left.map(p => p.kind).join(', '));
  } catch (e) { bad('error', e.stack.split('\n').slice(0, 4).join(' | ')); }
  return findings;
}

// The last lines, and whether it's all right: nothing found, and at least one trip by window that arrived.
export function verdict(count, rounds, findings) {
  const { arrived, cut, hops, cutHops, times } = count, sorted = [...times].sort((a, b) => a - b);
  const lines = [`${arrived + cut + hops + cutHops} trips, ${rounds} full rounds over ${ids.length} companions: ${arrived} by window and there, ${cut} by window and cut short`
    + `; ${hops + cutHops} tested no window (${hops} so near that they hopped, ${cutHops} cut short in a hop)`];
  if (sorted.length) lines.push(`a trip takes ${sorted[sorted.length >> 1]} ms, nine of ten at most ${sorted[Math.floor(sorted.length * 0.9)]} ms, the longest ${sorted.at(-1)} ms`);
  const all = arrived ? findings : [...findings, 'no trip by window arrived: is this script still looking for the right things?'];
  lines.push(...all.map(f => f.slice(0, 900)), all.length ? `${all.length} findings` : 'nothing wrong');
  return { lines, ok: !all.length };
}

async function main() {
  const usage = 'node tools/soak/sky.mjs [--for seconds] [--seed number]';
  const { for: seconds = 540, seed = 1 } = readOptions(usage, { for: 'seconds', seed: 'seed' }, process.argv.slice(2));
  const until = performance.now() + 1000 * seconds, rnd = randomFrom(seed * 7919), count = tally(), findings = [];
  let rounds = 0;
  soak: for (;; rounds++) for (const id of ids) {
    if (performance.now() > until || findings.length >= 40) break soak;
    findings.push(...await tryOne(randomTrips(id, rnd), count));
  }
  const { lines, ok } = verdict(count, rounds, findings);
  console.log(lines.join('\n'));
  process.exitCode = ok ? 0 : 1;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
