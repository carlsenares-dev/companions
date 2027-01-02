// How full a mode is: in how many minutes of an hour something is to be seen on the screen, whoever does it, two at once counted
// once. Somebody is at the computer all the time, and three windows lie there.
//   node tools/mode-minutes.mjs ambient 5 60 1 [--once]        (mode, how many companions, minutes, seed; --once: without going far in steps)
// Counted: own things, trips by a way of its own (not walking and hopping), pointer play, bugs and what they do together. Besides,
// not in that: chill (what is so quiet that it needs no breaks, read from the file in CHILL, one id a line), habits (sunglasses,
// thinking, the deck chair), anybody on the move.
import { existsSync, readFileSync } from 'node:fs';
import { live, ids } from './lib/live.mjs';
import { row, events } from '../engine/mode-rules.js';
import { taken } from '../engine/mode-steps.js';
import { doing } from '../engine/records.js';
import { ability } from '../engine/abilities.js';
import { FLOOR } from '../engine/world.js';
import { baseOf } from '../engine/companion.js';

const [mode, count, minutes, seed, once] = process.argv.slice(2), n = Number(count), length = Number(minutes) * 60000;
if (!row(mode) || !(n > 0) || !(length > 0)) throw new Error('node tools/mode-minutes.mjs <mode> <companions> <minutes> <seed> [--once]');
if (once) row(mode).travel.steps = false;
const chill = new Set(process.env.CHILL && existsSync(process.env.CHILL) ? readFileSync(process.env.CHILL, 'utf8').split('\n').map(l => l.split('\t')[0]).filter(Boolean) : []);
const HABITS = new Set(['sunglasses', 'think', 'chair', 'wander']), FREE = new Set(['walk', 'hop', 'route']);
const first = ['clawd', 'bit', 'chrome', 'ares', 'terminal', 'duo', 'cat', 'fox'], step = 7;
const who = [...first, ...ids.filter((id, i) => i % step === 3 && !first.includes(id))].slice(0, n);
const w = await live(who, { alive: true, size: 3, seed: 'minutes ' + seed, options: { mode }, surfaces: [{ id: 'low', kind: 'edge', x1: 120, x2: 640, y: 690 },
  { id: 'middle', kind: 'edge', x1: 520, x2: 1040, y: 480 }, { id: 'high', kind: 'edge', x1: 900, x2: 1500, y: 300 }] });
const kinds = {}, sum = { counted: 0, two: 0, chill: 0, habits: 0, moving: 0, floor: 0, goal: 0 }, starts = new Set(), trips = { steps: 0, others: 0, goals: 0 }, seen = new WeakSet();
function kindOf(me) {
  for (let r = doing(me); r; r = r.outer) {
    if (r.asked) return null;
    if (events.has(r.id) || /^(basketball|bug|glitch|babies|pointer|shareBed|giveBed|dream)/.test(r.id)) return r.id;
    if (HABITS.has(r.id)) return 'habits';
    if (ability(r.id)?.idle) return chill.has(r.id) && r.runs.size === 1 ? 'chill' : 'own';
    if (r.trip && !r.trip.rescue && !FREE.has(r.trip.name)) return 'trip';
  }
  return null;
}
const from = w.now + 60000, began = performance.now(); let had = false, minute = -1;
while (w.now < from + length) {
  await w.frame(80);
  if (Math.floor(w.now / 20000) !== minute) { minute = Math.floor(w.now / 20000); w.send({ type: 'activity' }); }
  if (w.now < from) continue;
  const { cast } = w.runtime.inspect, now = cast.map(kindOf), counted = now.filter(k => k && k !== 'chill' && k !== 'habits').length;
  for (const k of new Set(now)) if (k) kinds[k] = (kinds[k] ?? 0) + 80;
  if (counted) sum.counted += 80;
  if (counted > 1) sum.two += 80;
  if (now.includes('chill')) sum.chill += 80;
  if (now.includes('habits')) sum.habits += 80;
  if (cast.some(me => me.moving)) sum.moving += 80;
  sum.floor += 80 * cast.filter(me => me.anchor && baseOf(me.anchor) === FLOOR).length / cast.length;
  const goal = taken(); if (goal) sum.goal += 80; if (goal && !had) trips.goals++; had = goal;
  for (const me of cast) { const t = doing(me)?.trip; if (t && !seen.has(t)) { seen.add(t); trips[t.step ? 'steps' : 'others']++; } }
}
const errors = w.errors.length; for (const e of w.errors.slice(0, 3)) console.log('ERROR', String(e.stack ?? e).slice(0, 600));
await w.close();
const per = ms => (ms / length * 60).toFixed(1), hour = k => (k / length * 3600000).toFixed(0);
console.log(`${mode} ${n}${once ? ' in one go' : ''} seed ${seed}: counted ${per(sum.counted)} min/h (two at once ${per(sum.two)}), besides chill ${per(sum.chill)}, habits ${per(sum.habits)}; on the move ${per(sum.moving)}; ` +
  `on the floor ${(sum.floor / length * 100).toFixed(0)} %; an hour: goals ${hour(trips.goals)}, steps ${hour(trips.steps)}, other trips ${hour(trips.others)}; errors ${errors}; ` +
  Object.entries(kinds).map(([k, ms]) => k + ' ' + per(ms)).join(', ') + ` (${((performance.now() - began) / 1000).toFixed(0)} s)`);
process.exit(errors ? 1 : 0);
