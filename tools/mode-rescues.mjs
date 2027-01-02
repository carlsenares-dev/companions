// node tools/mode-rescues.mjs ambient 4 [minutes]
import assert from 'node:assert/strict';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { checkRescue, observeTrips } from './lib/trip-watch.mjs';

const [mode, count, minutes = '480'] = process.argv.slice(2);
const n = Number(count), length = Number(minutes) * 60000;
assert.ok(['ambient', 'relaxed'].includes(mode) && [2, 4, 6, 12].includes(n) && length > 0);
const seed = mode + '/' + n, random = randomFrom(seedOf('windows ' + seed));
const ids = ['clawd', 'spark', 'bee', 'bit', 'corner', 'cat', 'chrome', 'fox', 'panda', 'terminal', 'baku', 'clock'].slice(0, n);
const decisions = new WeakMap(), ages = new Map(), nowhere = new Map(), totals = {};
let compared = 0, longest = 0, changes = 0, attempts = 0, returns = 0;
observeTrips({
  options(me, reason, comparison) {
    decisions.set(me, { reason, comparison });
    if (reason === 'back') attempts++;
  },
  request(g, spot, purpose) {
    if (purpose === 'quiet') assert.equal(spot, decisions.get(g.me).comparison.best.spot, 'different rescue spot');
  },
  depart(me, spot, from, way, check) {
    if (check?.purpose !== 'quiet') return;
    const { reason, comparison } = decisions.get(me);
    checkRescue(comparison, way.route ? 'route' : way);
    compared += comparison.choices.length;
    totals[reason] = (totals[reason] ?? 0) + 1;
  },
  substitute(me, id) { return id; },
  result(check, answer) {
    if (check.purpose !== 'quiet' || answer !== 'there') return;
    if (decisions.get(check.me)?.reason === 'back') returns++;
  },
});
const { live } = await import('./lib/live.mjs');
const { trips } = await import('../engine/mode-trips.js');
const { baseOf, spotPoint } = await import('../engine/companion.js');
const { FLOOR } = await import('../engine/world.js');
const wall = Date.now;
let ms = 0, next = 0;
Date.now = () => 1800000000000 + ms;
const w = await live(ids, { alive: true, seed, surfaces: [], size: 3, options: { mode } });
const { cast } = w.runtime.inspect, surfaces = w.screen.surfaces;
const edge = i => {
  const x1 = Math.floor(random() * 930);
  return { id: 'edge-' + i, ownerId: 'desk-' + i, kind: 'edge', x1, x2: x1 + 640, y: 170 + Math.floor(660 * random()) };
};
function change() {
  changes++;
  const i = Math.floor(random() * surfaces.length);
  const action = Math.floor(4 * random());
  if (!surfaces.length || !action && surfaces.length < 6) surfaces.push(edge(changes));
  else if (action === 1) surfaces.splice(i, 1);
  else if (action === 2) Object.assign(surfaces[i], { y: edge(changes).y });
  else surfaces[i] = edge(changes);
}
function watch(me, dt) {
  const id = me.design.id, base = me.anchor && baseOf(me.anchor);
  const supported = me.anchor && spotPoint(me, me.anchor);
  const busy = me.held || me.atHome || me.fall || me.dest || me.along || me.riding;
  const lost = supported || busy ? 0 : (nowhere.get(me) ?? 0) + dt;
  nowhere.set(me, lost);
  assert.ok(lost < (me.idle ? 2000 : 60000), id + ' left without support at ' + ms);
  // Measure independently, including stretches while the walk has no anchor.
  let age = ages.get(me) ?? 0;
  if (me.atHome || base && base !== FLOOR && !['bed', 'chair'].includes(base.kind)) age = 0;
  else if (!me.held && !me.sleeping && (base === FLOOR || me.along?.id === 'floor' ||
      !base && me.dest && baseOf(me.dest) === FLOOR && Math.abs(me.y - FLOOR.geom().y) <= 2)) age += dt;
  ages.set(me, age);
  longest = Math.max(longest, age);
  if (age > 25 * 60000 && base === FLOOR && !me.sleeping && !me.held && ms % 1000 === 0)
    assert.ok(!trips.compare(me, 'back').best, id + ' still on floor with a way up at ' + ms);
}
try {
  for (ms = 0; ms < length; ms += 100) {
    if (ms % 10000 === 0) w.touch();
    // An initial stretch with nowhere above the floor forces a retry.
    if (ms >= next) {
      next = ms + 5000 + Math.floor(25000 * random());
      if (ms > 20 * 60000 || length < 25 * 60000) change();
    }
    await w.frame(100);
    assert.deepEqual(w.errors, []);
    assert.equal(cast.length, n);
    for (const me of cast) watch(me, 100);
  }
} finally { await w.close(); Date.now = wall; }
assert.deepEqual(w.errors, []);
console.log({ mode, n, minutes, changes, compared, attempts, returns, longest: longest / 60000, totals });
if (length >= 480 * 60000) assert.ok(changes && (mode === 'ambient' ? longest > 20 * 60000 : compared && attempts && returns));
