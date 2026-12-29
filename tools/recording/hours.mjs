// node tools/recording/hours.mjs --before <commit> <seed> [minutes]
// Compare long runs without keeping their pictures. Each half-second has
// separate digests of the ordered draws (with sources) and the screen.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { earlier } from '../recording.mjs';
import { hearRandom } from './observe.mjs';
import { plain } from './state.mjs';

const digest = data => createHash('sha256').update(JSON.stringify(data)).digest('hex');
const spot = a => a && [a.ledge.id, a.base?.id, a.dx, a.rest];
const who = me => me?.design?.id;
function state(me, doing) {
  return [who(me), me.gen, doing(me)?.id, me.idle, me.moving, me.held, me.napping, me.sleeping,
    me.atHome, !!me.evil, me.dancing, spot(me.anchor), spot(me.dest), me.along?.id,
    me.x, me.y, me.jump, me.rot, me.s, me.alpha, me.face, me.view, me.activity,
    plain(me.pose), plain(me.outfit), plain(me.wornForNow), me.chosen.skin,
    me.babies.map(({ c }) => [c.design.id, c.x, c.y, plain(c.pose)])];
}

async function record(root, seed, seconds, before, extra = false) {
  const events = [], samples = [], beds = new WeakSet();
  const counts = { draws: 0, failedTrips: 0, sharedBeds: 0, snowSpells: 0, snowFrames: 0, skyBusy: 0 };
  // Install before runtime creation, including the draws for starting places.
  globalThis.traceDraws = next => hearRandom(root, next, events);
  globalThis.busySky = busy => { if (busy) counts.skyBusy++; return busy; };
  globalThis.failedTrip = () => counts.failedTrips++;
  const loader = registerHooks({ load(url, context, next) {
    const result = next(url, context);
    if (!url.startsWith(root.href)) return result;
    let source = result.source.toString();
    if (url.endsWith('/tools/lib/live.mjs')) source = source.replace('Math.random = randomFrom(seedOf(String(seed)));', 'globalThis.traceDraws(randomFrom(seedOf(String(seed))));');
    if (url.endsWith('/engine/travel.js')) source = source
      .replace('skyBusy(me) &&', 'globalThis.busySky(skyBusy(me)) &&')
      .replace(/export (async )?function travelTo\(/, `export function travelTo(...args) {
        const p = original(...args);
        p.catch(e => { if (e instanceof Cancelled) globalThis.failedTrip(); });
        return p;
      } $1function original(`);
    return { ...result, source };
  } });
  const app = path => import(new URL(path, root));
  const { live, designs } = await app('tools/lib/live.mjs');
  const { randomFrom, seedOf } = await app('preview/gallery/random.js');
  const { testDesign } = await app('tools/skin/test-design.mjs');
  const { doing } = await app('engine/records.js');
  const { nap } = await app('engine/acts.js');
  const { guestFor, asks } = await app('engine/abilities/playerbedshare.js');
  const { travelTo } = await app('engine/travel.js');
  const { discoverLedges } = await app('engine/world.js');
  const weather = await app('engine/weather/index.js');
  designs['skin-gardener'] = testDesign('gardener');
  const random = randomFrom(seedOf('screen ' + seed)), pick = xs => xs[Math.floor(random() * xs.length)];
  const pool = ['spark', 'clock', 'cat', 'terminal', 'baku', 'fox', 'panda', 'red-panda', 'santa'];
  const ids = ['skin-gardener', 'clawd', 'bit', 'chrome'];
  for (let n = 1 + Math.floor(3 * random()); n; n--) ids.push(pool.splice(Math.floor(random() * pool.length), 1)[0]);
  const edge = (id, x1, y) => ({ id, ownerId: id, kind: 'edge', x1, x2: x1 + 650, y });
  const now = Date.now;
  let ms = 0;
  Date.now = () => 1800000000000 + ms;
  const w = await live(ids, { seed, size: 3, surfaces: [edge('left', 60, 300), edge('right', 860, 200)], weather: async () => weather });
  const { runtime, screen } = w, { commands, inspect } = runtime;
  const { cast, props, all } = inspect, gardener = all['skin-gardener'];
  const go = (me, id, how) => commands.run(me, g => travelTo({
    ledge: discoverLedges().find(l => l.id === id), dx: 360, rest: 'stand',
  }, g, how));
  let next = 45000, snow = false;
  try {
    // Start with two sleepers, overlapping departures, a disappearing
    // landing and fresh snow, then let the seeded host change the screen.
    for (ms = 0; ms <= seconds * 1000; ms += 100) {
      if (ms === 2000) {
        ids.forEach((id, i) => w.place(id, i < 2 ? 'left' : 'floor', 210 + 105 * i));
        commands.run(gardener, g => nap(g, inspect.state));
      }
      if (ms === 2300) {
        const guest = guestFor(gardener);
        assert.ok(guest && asks(gardener, guest, () => inspect.state.wakeUp(gardener)));
      }
      if (ms === 18000) go(all.bit, 'right', 'skywindows');
      if (ms === 18500) go(all.chrome, 'right');
      if (ms === 24000) { w.place('bit', 'floor', 300); go(all.bit, 'right', 'hop'); }
      if (ms === 24300) {
        assert.equal(all.bit.dest?.ledge.id, 'right');
        screen.surfaces.pop();
      }
      if (ms === 26000) runtime.setOptions({ alive: true, weather: { kind: 'snow', often: 'rarely', started: Date.now(), bottom: true } });
      if (ms >= next) {
        next += 2000 + Math.floor(16000 * random());
        const id = pick(ids), i = pick([0, 1, 2]);
        switch (Math.floor(random() * 7)) {
          case 0: screen.surfaces.splice(i, 1); break;
          case 1: case 2:
            screen.surfaces[Math.min(i, screen.surfaces.length)] = edge('window' + ms, Math.floor(900 * random()), 150 + Math.floor(570 * random()));
            break;
          case 3: w.send({ type: 'key' }); break;
          case 4: runtime.showMe.play(id, pick(runtime.showMe.list(id)).key); break;
          case 5: runtime.setOptions({ activity: pick(['normal', 'lively', 'calm']) }); break;
          case 6: if (screen.surfaces.length) screen.surfaces[0].y = 120 + Math.floor(random() * 500); break;
        }
      }
      if (ms) await w.frame(100);
      const flakes = !!inspect.weatherCounts()?.flakes;
      if (flakes && !snow) counts.snowSpells++;
      if (flakes) counts.snowFrames++;
      snow = flakes;
      for (const p of props) if (p.kind === 'playerbed' && p.sleepers?.size === 2 && !beds.has(p) && [...p.sleepers.keys()].every(me => me.sleeping)) {
        beds.add(p); counts.sharedBeds++;
      }
      if (ms % 500) continue;
      if (extra && ms === seconds * 1000) Math.random();
      assert.deepEqual(w.errors, []);
      assert.equal(cast.length, ids.length);
      counts.draws += events.length;
      const draws = digest(events.splice(0));
      const screenState = digest([cast.map(me => state(me, doing)), [...props].map(p => plain(p, 3)),
        inspect.weatherCounts(), runtime.getOptions(), screen.surfaces]);
      if (before) {
        const saved = before[ms / 500];
        assert.equal(draws, saved.draws, 'random draws at ' + ms);
        assert.equal(screenState, saved.screenState, 'state or place at ' + ms);
      } else samples.push({ draws, screenState });
    }
  } finally {
    await w.close();
    Date.now = now;
    loader.deregister();
    delete globalThis.traceDraws;
    delete globalThis.failedTrip;
    delete globalThis.busySky;
  }
  assert.deepEqual(w.errors, []);
  for (const [name, n] of Object.entries(counts)) assert.ok(n > 0, 'missing ' + name);
  return { samples, counts, ids };
}

export async function compareHours(commit, seed, seconds, extra) {
  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'record-hours-')));
  try {
    await earlier(commit, tmp);
    const old = await record(pathToFileURL(tmp + '/'), seed, seconds);
    const current = await record(new URL('../../', import.meta.url), seed, seconds, old.samples, extra);
    assert.deepEqual(current.counts, old.counts);
    console.log({ seed, seconds, samples: old.samples.length, ids: old.ids, ...old.counts }, 'the same');
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [flag, commit, seed, minutes = '60'] = process.argv.slice(2);
  assert.ok(flag === '--before' && commit && seed && Number(minutes) >= 1);
  await compareHours(commit, seed, Number(minutes) * 60);
}
