// node tools/modes-count.mjs relaxed 4 150 desk 1 friends 2 --pointer
// node tools/modes-count.mjs relaxed 4 80 games 1 --day
// Minutes per cast and seed. Pool the MODE lines with tools/modes-sum.mjs.
import assert from 'node:assert/strict';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { observe, audio, displays, flash, sound } from './lib/mode-watch.mjs';
import { observeTrips } from './lib/trip-watch.mjs';
import { add, meeting, totals, print, sourceOf, startClocks, gameTime, expectedGames } from './lib/mode-table.mjs';

const observer = {};
const travel = {};
observeTrips(travel);
observe(observer);
audio(kind => observer.display(kind));
const { live, designs } = await import('./lib/live.mjs');
const { testDesign } = await import('./skin/test-design.mjs');
const { modeOf } = await import('../engine/modes.js');
const { row: rowOf, louder, sizeOf, events, strictest } = await import('../engine/mode-rules.js');
const { order } = await import('../engine/modes.js');
const { doing, refusal } = await import('../engine/records.js');
const { trips: rules } = await import('../engine/mode-trips.js');
const { ability } = await import('../engine/abilities.js');
const { clockNow } = await import('../engine/clock.js');
const { goHome, comeOut } = await import('../engine/acts.js');
designs['skin-gardener'] = testDesign('gardener');
const casts = {
  games: 'clawd explorer ares cat recycle-bin fox bit pig terminal baku clock gopher',
  desk: 'clawd bit chrome ares terminal clock baku pig panda red-panda gopher kitsune',
  friends: 'cat fox duo dog hannah hamster snail cassette lag bastet bit clawd',
  winter: 'skin-gardener bit cat clawd fox clock baku terminal panda red-panda dino hermit-crab',
};
const [mode, count, minutes, ...parts] = process.argv.slice(2);
const calmPointer = parts.at(-1) === '--pointer-calm';
if (calmPointer) parts.pop();
const day = parts.at(-1) === '--day';
const pointer = parts.at(-1) === '--pointer';
if (day || pointer) parts.pop();
const restingPointer = day || pointer || calmPointer;
const n = Number(count), duration = Number(minutes) * 60000;
assert.ok(order.includes(mode) && [2, 4, 6, 12].includes(n) && duration > 0 && parts.length && parts.length % 2 === 0);
if (day) assert.ok(parts.length === 2 && n >= 4 && duration <= 80 * 60000 && Number.isInteger(Number(parts[1])));
const wall = Date.now, origins = new WeakMap(), trips = new WeakSet(), selected = new WeakSet();
let start = 100000;
const combined = totals();
for (let i = 0; i < parts.length; i += 2) add(combined, await run(parts[i], parts[i + 1]));
if (parts.length > 2) print(mode + '/' + n + ' combined', combined);

async function run(cast, seed) {
  const beganAt = performance.now();
  const ids = casts[cast].split(' ').slice(0, n);
  assert.ok(ids.every(id => designs[id]) && new Set(ids).size === n, ids.join(' '));
  const label = [mode, n, cast, seed].join('/'), random = randomFrom(seedOf('interrupt ' + label));
  const row = totals(), people = Object.fromEntries(ids.map(id => [id, {
    awake: 0, eligible: 0, starts: 0, longest: 0, expected: 0, odds: 0, longestOdds: 0,
  }]));
  const missed = new WeakMap();
  const current = new Map(), pending = new WeakMap(), last = new WeakMap(), liveRecords = new Set(), owners = new Set();
  const names = new Map(), problems = new Map(), roomChecks = {};
  const pointerPlays = { small: 0, medium: 0, big: 0 };
  const signals = new Map(), made = new WeakMap();
  let shadow = false, picked = false, fallback = false, quiet = 0;
  function fault(message) {
    row.errors++;
    if (!problems.has(message)) problems.set(message, { first: row.ms, count: 0 });
    problems.get(message).count++;
  }
  const progress = new Map(), actions = new WeakMap(), refused = new WeakSet();
  const leaving = new WeakMap(), far = new WeakSet();
  function logTrip(info) {
    if (!day) console.log('TRIP', label, info.at, info.who, info.purpose, info.distance.toFixed(1), info.hops, info.ways.join('>'));
  }
  function ownAction(r) {
    for (; r; r = r.outer) if (actions.has(r)) return r;
  }
  Object.assign(travel, {
    request(g, spot, purpose) {
      const me = g.me, r = doing(me);
      const previous = leaving.get(me), info = { who: me.design.id, at: row.ms, action: ownAction(r),
        purpose: r?.asked ? 'asked' : purpose ?? r?.id ?? 'action', hops: 0, ways: [] };
      leaving.set(me, info);
      return () => {
        info.done = true;
        if (leaving.get(me) === info) {
          if (previous && !previous.done) leaving.set(me, previous);
          else leaving.delete(me);
        }
        if (!info.ways.length) info.ways.push('no departure');
        info.distance ??= 0;
        logTrip(info);
      };
    },
    far(check) {
      if (!far.has(check)) { far.add(check); row.far++; }
    },
    depart(me, spot, from, way, check) {
      const mode = modeOf(me);
      const choice = check?.choice ?? rules.measure(me, spot, from, way);
      const info = leaving.get(me);
      if (check?.far) row.allowedFar++;
      const limited = check && !check.unlimited && !check.rescue && !check.step;
      if (check?.rescue) info.purpose = 'quiet';
      else if (check?.unlimited && !doing(me)?.asked) info.purpose = 'host or exit';
      info.distance = choice.distance;
      info.ways.push(choice.name);
      info.size = choice.size;
      info.limit = limited && (check.life ? rowOf(mode).travel.limit : check.limit);
      if (limited && (louder(choice.size, info.limit) || !choice.near && (mode === 'ambient' || check.limit === 'small'))) {
        row.overTrip++;
        fault('trip outside limits ' + choice.name);
      }
    },
    hop(me) { const info = leaving.get(me); if (info) info.hops++; },
    substitute(me, id) {
      const info = leaving.get(me);
      if (info) {
        info.ways.push(id);
        const size = id === 'hop' ? 'small' : sizeOf(me, { id });
        if (info.limit && louder(size, info.limit)) { row.overTrip++; fault('substitute ' + id); }
      }
      return id;
    },
    result(check, answer) {
      if (answer !== 'refused') return;
      const info = leaving.get(check.me), action = info.action;
      if (check.rescue) { info.ways.push('lost'); return; }
      if (action && !refused.has(action)) { refused.add(action); actions.get(action).refused++; }
      info.distance = check.tried?.distance ?? 0;
      info.ways.push('refused');
    },
  });

  function check(r, d) {
    if (d.asked || trips.has(d) || !d.size) return;
    const members = new Set([...d.members, ...r?.runs.keys() ?? []]);
    const effective = strictest(members, events.has(d.what.id)), { may, much } = rowOf(effective);
    const pointer = d.what.id === 'pointer', calm = pointer && effective === 'ambient' && calmPointer;
    if (louder(d.size, calm ? 'medium' : may.largest) || pointer && !calm && !may.pointer ||
        ['fight.evil', 'hunt', 'flee'].includes(d.what.id) && !may.evil || members.size > 2 && !['watch', 'help'].includes(d.what.id) && d.size !== 'big')
      fault('size ' + d.what.id + ' ' + d.size + ' ' + members.size);
    const owner = r?.turn?.owner ?? d.owner;
    if (owner && much.alone && !louder(much.alone, d.size)) {
      for (const other of owners) if (other !== owner && !louder(much.alone, other.size)) fault('turn ' + owner.id + ' beside ' + other.id);
    }
  }

  const games = {};
  if (cast === 'games') for (const kind of ['party', 'duel', 'ball', 'evil']) {
    const interval = rowOf(mode).clocks[kind].every;
    if (!interval) continue;
    const mean = Array.isArray(interval) ? (interval[0] + interval[1]) / 2 : interval;
    games[kind] = { eligible: 0, due: 0, held: 0, tries: 0, starts: 0, noRoom: 0, longest: 0, expected: 0, mean };
  }
  Object.assign(observer, {
    tick(timer, dt, gapLeft, ready) {
      const sample = games[timer.kind];
      if (!sample) return;
      shadow = true;
      try { gameTime(sample, timer, dt, gapLeft, ready); }
      finally { shadow = false; }
    },
    attempt(timer) {
      const sample = games[timer.kind];
      if (sample) sample.tries++;
    },
    spend(timer, visible, ended, opening) {
      if (!opening && timer.elapsed < timer.interval) fault('early ' + timer.kind);
      const sample = games[timer.kind];
      if (!sample) return;
      if (!visible) { sample.noRoom++; return; }
      sample.starts++;
      if (!Number.isFinite(ended)) return;
      const gap = timer.last - ended;
      if (gap < (mode === 'wild' ? 45000 : 300000)) fault('short gap before ' + timer.kind);
      sample.gap = Math.min(sample.gap ?? Infinity, gap);
    },
    answer(reason) { if (!shadow && reason) row.no[reason]++; return reason; },
    // The clock, fidgets, pauses and interruptions give the actual number
    // of chances. Integrate over *all* legal choices before seeing the draw.
    chance(me, ownWays) {
      if (day) progress.delete(me);
      const mode = modeOf(me);
      const { own, many } = rowOf(mode).much, p = own / (many ? Math.max(1, w.runtime.inspect.cast.filter(o => !o.atHome).length / 4) : 1);
      row.chances++; row.expectedDraws += p;
      shadow = true;
      try {
        const ways = ownWays(me);
        const available = [];
        const possible = ways.filter(id => {
          const reason = refusal(me, { id, turn: true });
          if (!reason || reason === 'turn') available.push(id);
          return !reason;
        });
        function probability(pool) {
          const small = pool.some(id => sizeOf(me, { id }) === 'small');
          if (mode === 'ambient') return small ? p : 0;
          const due = ways.find(id => ability(id).due?.(me));
          // A medium solo draw can miss only if there is no small fallback.
          const weight = id => mode === 'relaxed' && !small && sizeOf(me, { id }) === 'medium' && ability(id)?.size?.[0] !== null ? .25 : 1;
          if (due) return pool.includes(due) ? p * weight(due) : 0;
          return p * pool.reduce((a, id) => a + weight(id), 0) / (ways.length || 1);
        }
        const chance = probability(possible);
        row.expected += chance;
        // Waiting behind another turn must not hide starvation.
        const free = possible.length === available.length ? chance : probability(available);
        const person = people[me.design.id];
        person.expected += chance;
        pending.set(me, free);
        const odds = -Math.log1p(-free);
        person.odds += odds;
        missed.set(me, (missed.get(me) ?? 0) + odds);
      } finally { shadow = false; }
    },
    draw(me, ways, small) {
      picked = false; fallback = small;
      if (small) return;
      row.draws++;
      if (!ways.length && modeOf(me) !== 'ambient') row.empty++;
    },
    picked(me, id) { picked = true; row.drawn[sizeOf(me, { id })]++; },
    selected(d) {
      if (d.what.id !== 'look') {
        selected.add(d);
        if (fallback) row.fallbacks++;
        else if (!picked) row.drawn[d.size]++;
      } else if (!fallback && !picked) row.empty++;
    },
    trip(d) { trips.add(d); },
    room(players, ok) {
      const [me] = players;
      if (shadow || !players.some(o => o !== me && people[o.design?.id])) return;
      let r = doing(me);
      while (r && !origins.has(r)) r = r.outer;
      const own = origins.get(r);
      if (!own) return;
      const tally = roomChecks[r.id] ??= { actions: 0, probes: 0, refused: 0 };
      if (!own.checked) { tally.actions++; own.checked = true; }
      tally.probes++;
      if (!ok) {
        tally.refused++;
        meeting(row.meetings, own, false);
      }
    },
    begin(r, d, continued) {
      const me = r.asker, id = me.design.id;
      if (r.id === 'pointer' && !d.asked && !continued) {
        pointerPlays[d.size]++;
        for (const other of liveRecords) if (other !== r && other.id === 'pointer' && !other.asked &&
          (mode === 'ambient' || modeOf(me) === 'ambient' || modeOf(other.asker) === 'ambient')) fault('overlapping pointer play');
      }
      if (trips.has(d)) {
        trips.add(r);
        const info = leaving.get(me);
        if (info.purpose !== 'quiet') row.trips[info.size]++;
      }
      check(r, d);
      liveRecords.add(r);
      if (r.turn?.owner === r) owners.add(r);
      if (r.runs.size > 1 && !d.asked) for (const member of r.runs.keys()) {
        if (!d.members.includes(member)) fault('unchecked friend in ' + r.id);
      }
      if (!continued && d.turn) {
        if (!last.has(me)) last.set(me, new Map());
        const times = last.get(me);
        if (!r.asked && clockNow() - times.get(r.id) < 600000) {
          row.repeats++;
          if (modeOf(me) === 'ambient') fault('repeat ' + id + ' ' + r.id);
        }
        times.set(r.id, clockNow());
      }
      if (selected.has(d)) {
        people[id].starts++;
        missed.set(me, 0);
        current.set(me, 0);
        origins.set(r, { x: me.x, y: me.y, members: new Set([id]) });
      }
      if (!continued && !r.asked && !trips.has(r) && ability(r.id)?.idle) {
        const tally = row.ownTrips[id + '/' + r.id] ??= { starts: 0, refused: 0 };
        tally.starts++;
        actions.set(r, tally);
      }
      const own = origins.get(r);
      if (own && r.runs.size > 1) {
        meeting(row.meetings, own, true);
        for (const member of r.runs.keys()) own.members.add(member.design.id);
      }
    },
    branch() {},
    medium(d, passed) {
      const m = row.medium;
      m.rolls++;
      if (passed) m.passed++;
      if (d.what.raise) {
        m.late++;
        if (passed) m.grew++;
      }
    },
    grew(r, d) {
      check(r, d);
      const own = origins.get(r);
      if (own) for (const me of d.members) own.members.add(me.design.id);
    },
    effect(me, d) { check(null, d); },
    end(r) {
      if (r.mediumAllowed === false && r.size === 'small') row.medium.stayedSmall++;
      liveRecords.delete(r);
      owners.delete(r);
      const own = origins.get(r);
      if (!own) return;
      row.starts[r.size]++;
      if (own.members.size > 1) row.friends[r.size]++;
      const key = r.id + '/' + r.size + '/' + [...own.members].join('+');
      names.set(key, (names.get(key) ?? 0) + 1);
    },
    closed(r) { if (r.turn?.owner === r) fault('turn held after ' + r.id); },
    display(kind, me, prop) {
      if (kind === 'playerbed' || kind === 'cushionfort') row.beds++;
      // The shutter can fire after its prop was added. Keep its original action.
      me ??= prop?.by ?? prop?.me;
      if (prop && kind === prop.kind) made.set(prop, me && doing(me));
      const metric = sound(kind) ? 'sounds' : flash(kind) ? 'flashes' : null;
      if (!metric) return;
      const r = prop ? made.get(prop) : me && doing(me);
      const source = sourceOf(r, trips);
      row[metric][source]++;
      const key = [metric, source, me?.design?.id ?? '?', r?.id ?? 'unrecorded', prop?.kind ?? kind].join('/');
      signals.set(key, (signals.get(key) ?? 0) + 1);
      if (source === 'automatic' && (modeOf(me ?? r?.asker) === 'ambient' || r?.size === 'small')) fault(key);
    },
  });
  const window = { id: 'editor', ownerId: 'editor', kind: 'edge', x1: 120, x2: 1380, y: 440 };
  // Only one host owns the engine at a time. Finish the departure and
  // destroy its host before receiving at the corresponding horizontal point.
  const looks = {};
  let visitor, arrival;
  if (day) {
    const other = order.filter(m => m !== mode);
    for (let i = 0; i < Math.floor(n / 4); i++) looks[ids[n - 1 - i]] = { mode: other[(Number(seed) + i) % other.length] };
    visitor = ids.find(id => looks[id] && looks[id].mode !== 'ambient') ?? ids[0];
    const source = await live([visitor], { start, seed: label, size: 3,
      options: { mode: 'lively', looks: { [visitor]: looks[visitor] ?? {} } } });
    try {
      const me = source.me(visitor);
      await source.until(() => me.idle);
      assert.equal(modeOf(me), looks[visitor]?.mode ?? 'lively');
      source.place(visitor, 'floor', 800);
      const left = source.runtime.commands.leave(visitor, 'bottom');
      await source.until(() => !source.runtime.inspect.cast.includes(me), 15000);
      const at = await left;
      assert.ok(at && Number.isFinite(at.x));
      arrival = { side: 'top', at: at.x / source.screen.width };
    } finally {
      await source.close();
      assert.deepEqual(source.errors.map(String), []);
      start = source.now + 100000;
    }
  }
  const w = await live(ids, { alive: !day, size: 3, start, seed: label, surfaces: [window], restingPointer,
    home: { x: 1300, doorX: 1400, scale: 3 }, weather: () => import('../engine/weather/index.js'), options: { mode, looks, snowByMode: day } });
  const { commands, inspect, showMe } = w.runtime;
  if (calmPointer) w.runtime.setOptions({ pointer: { calm: 'on' } });
  if (cast === 'games') startClocks(inspect.clocks, rowOf(mode).clocks, random);
  const restore = displays(inspect.props, observer.display);
  Date.now = () => 1800000000000 + w.now;
  const returning = new Map();
  let next = cast === 'games' ? Infinity : 18000, release = Infinity, wake = 0;
  try {
    assert.equal(modeOf(), mode);
    if (day) {
      await w.until(() => inspect.cast.length === n && inspect.cast.every(me => me.idle));
      w.runtime.setOnScreen(visitor, false);
      assert.ok(commands.enter(visitor, arrival));
      await w.until(() => w.me(visitor).idle, 15000);
      assert.ok(w.me(visitor).anchor && inspect.cast.length === n);
      for (const id of ids) assert.equal(modeOf(w.me(id)), looks[id]?.mode ?? mode);
      w.runtime.setOptions({ alive: true, weather: { kind: 'snow', calm: 'snow', often: 'rarely', started: Date.now(), bottom: true } });
    } else if (cast === 'winter') w.runtime.setOptions({ weather: { kind: 'snow', often: 'rarely', started: Date.now(), bottom: true } });
    let flakes = false;
    while (row.ms < duration) {
      const ms = row.ms, dt = Math.min(100, duration - ms);
      if (day && !(ms % 60000) && performance.now() - beganAt > 290000)
        throw Error(label + ' exceeded the time budget after ' + ms / 60000 + ' simulated minutes');
      for (const [me, due] of returning) if (ms >= due) {
        if (me.atHome) commands.run(me, comeOut);
        returning.delete(me);
      }
      if (ms >= release) { w.send({ type: 'up', pointerId: 1 }); release = Infinity; }
      if (ms >= wake && ms % 10000 === 0) w.touch();
      if (day && ms === 240000) w.runtime.setOptions({ weather: { kind: 'off', calm: 'off' } });
      if (cast === 'winter' && ms === 240000) {
        if (!day) w.runtime.setOptions({ weather: { kind: 'off' } });
        w.send({ type: 'idle', ms: 360000, worked: 360000 });
        // Wild never naps on its own. Exercise the pocket bed by request.
        if (mode === 'wild') showMe.play('skin-gardener', 'bed');
        next = wake = ms + 60000;
      }
      if (ms >= next) {
        next += 3000 + Math.floor(19000 * random());
        const id = ids[Math.floor(random() * n)], me = w.me(id);
        row.cuts++;
        switch (Math.floor(random() * 8)) {
          case 0: if (commands.hold(id, { x: 700, y: 200, pointerId: 1 })) release = ms + 600; break;
          case 1: commands.run(me, me.atHome ? comeOut : goHome); returning.set(me, ms + 10000); break;
          case 2: w.screen.surfaces = []; break;
          case 3: w.screen.surfaces = [{ ...window, y: 240 + Math.floor(random() * 350) }]; break;
          case 4: {
            const list = showMe.list(id);
            if (list.length) showMe.play(id, list[Math.floor(random() * list.length)].key);
            break;
          }
          case 5: w.send({ type: 'idle', ms: 360000, worked: 360000 }); wake = ms + 16000; break;
          default: w.touch();
        }
      }
      await w.frame(dt);
      row.ms += dt;
      if (inspect.weatherLevel() !== 'still') row.snow++;
      if (day) {
        flakes ||= !!inspect.weatherCounts()?.flakes;
        if (inspect.cast.length !== n) fault('lost companion');
      }
      let active = 0;
      for (const r of liveRecords) {
        if (r.turn && (!liveRecords.has(r.turn.owner) || r.turn.owner.turn !== r.turn))
          fault('lost owner ' + r.asker.design.id + '/' + r.id + ' inside ' + r.outer?.id + ' of ' + r.outer?.asker.design.id);
        if (!r.outer && !['look', 'nap', 'bed', 'stop', 'settle'].includes(r.id)) active++;
        const own = origins.get(r);
        if (own) row.distance = Math.max(row.distance, Math.hypot(r.asker.x - own.x, r.asker.y - own.y - r.asker.jump));
      }
      if (active > 1) row.overlap += dt;
      quiet = active ? 0 : quiet + dt;
      row.longest = Math.max(quiet, row.longest);
      for (const me of inspect.cast) {
        if (modeOf(me) === 'wild' && me.napState) fault('an automatic nap in Wild');
        const p = people[me.design.id];
        if (p) p.longestOdds = Math.max(p.longestOdds, missed.get(me) ?? 0);
        if (!p || me.atHome || me.sleeping || me.napping) { progress.delete(me); continue; }
        if (day) {
          const last = progress.get(me), r = doing(me);
          if (!last || last.gen !== me.gen || last.record !== r)
            progress.set(me, { gen: me.gen, record: r, since: ms });
          else if (ms - last.since === 300000) fault('stuck ' + me.design.id + '/' + r?.id);
        }
        row.awake += dt; p.awake += dt;
        if (me.idle && !doing(me) && pending.get(me)) {
          p.eligible += dt;
          current.set(me, (current.get(me) ?? 0) + dt);
          p.longest = Math.max(p.longest, current.get(me));
        }
      }
      for (const e of w.errors.splice(0)) fault(String(e.stack ?? e));
    }
    if (day && !flakes) fault('missing shower');
  } finally {
    restore();
    await w.close();
    Date.now = wall;
    start = w.now + 100000;
  }
  for (const e of w.errors) fault(String(e.stack ?? e));
  if (day && row.longest >= 300000) fault('five minutes without action');
  if (liveRecords.size || owners.size) fault('records left after close');
  if (!row.chances || row.draws !== row.empty + Object.values(row.drawn).reduce((a, b) => a + b, 0)) fault('draw accounting');
  for (const [message, { first, count }] of problems) console.log('FAULT', label, first, message, 'occurrences', count);
  if (day) console.log('DAY', label, 'wall seconds', (performance.now() - beganAt) / 1000);
  print(label, row);
  for (const [key, count] of signals) console.log('SIGNAL', label, key, count);
  console.log('actions by final size and participants', [...names].map(([key, k]) => key + '=' + k).join(' '));
  if (restingPointer) console.log('pointer play', pointerPlays);
  for (const [kind, sample] of Object.entries(games)) {
    const first = rowOf(mode).clocks[kind].first || sample.mean;
    sample.expected = expectedGames(sample, first);
    delete sample.mean;
    console.log('CLOCK', label, kind, 'eligible min', sample.eligible / 60000, 'tries', sample.tries,
      'visible', sample.starts, 'no room', sample.noRoom, 'due ms', sample.due, 'gap alone ms', sample.held,
      'max wait ms', sample.longest, 'min gap ms', sample.gap);
  }
  console.log('MODE ' + JSON.stringify({ mode, n, cast, seed, row, people, games, roomChecks, ...(day && { looks, arrival }) }));
  if (row.errors) process.exitCode = 1;
  return row;
}
