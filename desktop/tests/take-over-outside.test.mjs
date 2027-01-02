import '../../tools/live-runtime.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { createModes } from '../app/modes.js';
import { createStore } from '../app/store.js';
import { takenOver, takeOver } from '../app/take-over.js';
import { importMoves } from '../../engine/abilities.js';
import { can, canByDefault } from '../../engine/catalog.js';
import { readKept, writeMade } from '../../engine/made-file.js';
import { namesFor } from '../../engine/mode-names.js';
import { writeAnimation } from '../../engine/own-file.js';
import { applyPlan } from '../../engine/plans.js';
import { withPlays } from '../../engine/plays.js';
import { modesCount, modesIn } from '../../engine/saved-modes.js';
import { designOf, small } from '../../tools/lib/drawn-skins.mjs';
import { animated, given } from '../../tools/lib/made-plays.mjs';
import { madeOf } from '../../tools/lib/our-plays.mjs';

const MODES = ['ambient', 'relaxed', 'lively', 'wild'];
const TAKEN = 'modes.taken', LIMIT = 16 * 1024;
const read = path => JSON.parse(readFileSync(new URL(`../../companions/${path}`, import.meta.url), 'utf8'));
const cast = read('index.json');
const designs = Object.fromEntries(cast.map(id => [id, applyPlan(read(`${id}/design.json`))]));
const madeId = n => `my-${n.toString(36).padStart(12, '0')}`;
const pebble = designOf(small());
const player = applyPlan({ ...pebble, id: madeId(1000), plan: 'player' });
await importMoves([...Object.values(designs), player]);

const row = mode => `modes.${mode}`;
const oldOf = id => `companion.${id}`;
const newOf = id => `modes.of.${id}`;
const json = JSON.stringify;
const does = (id, ticks) => ({ [oldOf(id)]: json({ does: ticks }) });
const events = ticks => ({ events: json(ticks) });
const times = on => MODES.map(() => on);
const modeTexts = saved => Object.fromEntries(Object.entries(saved).filter(([key]) => key.startsWith('modes.')));
const oldTexts = saved => Object.fromEntries(Object.entries(saved).filter(([key]) => !key.startsWith('modes.')));
const writes = (before, now) => Object.fromEntries(Object.entries({ ...before, ...now }).filter(([, text]) => text !== null));
const reported = ({ left, lost }, key, name = null) => [...left, ...lost].some(item => item.key === key && item.name === name);

function convert(old, known = { designs, drawn: {} }) {
  const before = { ...old };
  const result = takenOver(Object.freeze(old), known);
  assert.deepEqual(old, before, 'old texts');
  assert.ok(result.now, `waits: ${json(result.waits)}`);
  assert.deepEqual(result.waits, []);
  assert.deepEqual(oldTexts(result.now), {}, 'only modes may be written');
  const saved = writes(old, result.now);
  assert.deepEqual(oldTexts(saved), oldTexts(before));
  return { ...result, saved, view: modesIn(saved) };
}

const eventValues = (view, event) => MODES.map(mode => view[mode]?.on?.[event]);
const tickValues = (view, id, name) => MODES.map(mode => view.of[id]?.[mode]?.[name]);
const checkEvent = (old, event, expected) => assert.deepEqual(eventValues(convert(old).view, event), expected, json(old));
function checkTick(old, id, name, expected, known) {
  assert.deepEqual(tickValues(convert(old, known).view, id, name), expected, json(old));
}

for (const event of ['parties', 'fights', 'bugs', 'pointer', 'evil']) {
  for (const on of [false, true]) test(`everyone: ${event} ${on ? 'on' : 'off'} on its own`, () => {
    const expected = on ? [undefined, undefined, ...Array(2).fill(event === 'evil' ? true : undefined)] : times(false);
    checkEvent(events({ [event]: on }), event, expected);
  });
}

for (const [key, event, yes, no] of [
  ['weather', 'snow', 'snow', 'off'],
  ['weather.calm', 'snow', 'snow', 'off'],
  ['pointer.calm', 'pointer', 'on', 'off'],
]) {
  for (const [word, on] of [[yes, true], [no, false]]) test(`${key} = ${word} on its own`, () => {
    const expected = key !== 'weather' ? [on, undefined, undefined, undefined]
      : on ? [undefined, true, true, true] : times(false);
    checkEvent({ [key]: word }, event, expected);
  });
}

for (const [id, name, tick, whenOn] of [
  ['bit', 'colorcycle', 'idle:colorcycle', times(true)],
  ['bit', 'drip', 'travel:drip', [undefined, true, true, true]],
  ['kitsune', 'bed', 'does:bed', times(true)],
  ['clawd', 'party.host', 'does:party.host', times(true)],
  ['clawd', 'party.join', 'does:party.join', times(true)],
  ['bit', 'fight.duel', 'does:fight.duel', times(true)],
  ['bit', 'pests', 'does:pests', times(true)],
  ['bit', 'fight.evil', 'does:fight.evil', times(true)],
  ['neko', 'pointer', 'does:pointer', times(true)],
  ['capybara', 'weather', 'does:weather', times(true)],
  ['capybara', 'onsen', 'idle:onsen', [undefined, true, true, true]],
  ['bit', 'attack.pixelfight.flick', 'attack:pixelfight.flick', times(true)],
]) {
  for (const on of [false, true]) test(`${id}: ${name} ${on ? 'on' : 'off'} on its own`, () => {
    checkTick(does(id, { [name]: on }), id, tick, on ? whenOn : times(false));
  });
}

for (const on of [false, true]) {
  test(`a design prohibition holds with jetpack ${on ? 'on' : 'off'} for Ghost`, () => {
    assert.equal(can({ design: designs.ghost, does: { jetpack: on } }, 'jetpack'), false);
    checkTick(does('ghost', { jetpack: on }), 'ghost', 'does:jetpack', times(undefined));
  });

  test(`Bit has no old nap switch with nap saved as ${on}`, () => {
    checkTick(does('bit', { nap: on }), 'bit', 'does:nap', times(undefined));
  });

  test(`a temporary choice of ${on} does not become a saved tick`, async () => {
    const it = page({});
    it.runtime.inspect.all.bit.does = { colorcycle: on };
    const done = it.run();
    await request(it, 1);
    it.answer(0);
    assert.deepEqual(await done, { ok: true, why: null, lost: [], left: [] });
    assert.deepEqual(Object.keys(modeTexts(it.disk)), [TAKEN]);
  });
}

test('weather and its Ambient choice, in all four combinations', () => {
  for (const weather of ['off', 'snow']) for (const calm of ['off', 'snow']) {
    checkEvent({ weather, 'weather.calm': calm }, 'snow', [calm === 'snow', ...Array(3).fill(weather === 'snow')]);
  }
});

test('the pointer for everyone and the Ambient choice, in all four combinations', () => {
  for (const pointer of [false, true]) for (const calm of ['off', 'on']) {
    const on = pointer ? [calm === 'on', undefined, undefined, undefined] : times(false);
    checkEvent({ ...events({ pointer }), 'pointer.calm': calm }, 'pointer', on);
  }
});

test('one companion keeps its own tick even while everyone has an event off', () => {
  for (const fights of [false, true]) for (const on of [false, true]) {
    const old = { ...events({ fights }), ...does('bit', { 'fight.duel': on }) };
    const { view } = convert(old);
    assert.deepEqual(eventValues(view, 'fights'), times(fights ? undefined : false));
    assert.deepEqual(tickValues(view, 'bit', 'does:fight.duel'), times(on));
    assert.deepEqual(tickValues(view, 'byte', 'does:fight.duel'), times(undefined));
    assert.deepEqual(tickValues(view, 'bit', 'attack:pixelfight.flick'), times(undefined));
    assert.deepEqual(eventValues(view, 'bugs'), times(undefined));
  }
});

test('a personal veto still wins over an existing Everyone tick', () => {
  const everyone = json(Object.fromEntries(MODES.map(mode => [mode, { 'does:pointer': true }])));
  const { view, saved } = convert({ ...does('neko', { pointer: false }), 'modes.all': everyone });
  assert.deepEqual(tickValues(view, 'neko', 'does:pointer'), times(false));
  assert.deepEqual(tickValues(view, 'dog', 'does:pointer'), times(undefined));
  assert.equal(saved['modes.all'], everyone);
});

test('an attack has its own tick and its event has the last word', () => {
  const move = 'attack.pixelfight.flick', name = 'attack:pixelfight.flick';
  for (const fights of [false, true]) for (const on of [false, true]) {
    const old = { ...events({ fights }), ...does('bit', { [move]: on }) };
    const { view } = convert(old);
    assert.deepEqual(tickValues(view, 'bit', name), times(on));
    assert.deepEqual(tickValues(view, 'bit', 'does:fight.duel'), times(undefined));
    assert.deepEqual(eventValues(view, 'fights'), times(fights ? undefined : false));
    assert.deepEqual(eventValues(view, 'bugs'), times(undefined));
  }
});

test('an old tick wins its own row and the neighboring saved fields survive', () => {
  const old = {
    ...events({ fights: false }),
    ...does('bit', { colorcycle: false }),
    'modes.lively': '{ "on": { "fights": true, "snow": false, "future": true }, "its": { "size": 3 } }',
    'modes.of.bit': '{ "lively": { "idle:colorcycle": true, "travel:drip": true }, "own-later": { "future": false } }',
    'modes.all': '{ "wild": { "does:fight.duel": false } }',
  };
  const { view, saved } = convert(old);
  assert.deepEqual(view.lively, { on: { fights: false, snow: false, future: true }, its: { size: 3 } });
  assert.deepEqual(view.of.bit.lively, { 'idle:colorcycle': false, 'travel:drip': true });
  assert.deepEqual(view.of.bit['own-later'], { future: false });
  assert.equal(saved['modes.all'], old['modes.all']);
});

test('an unread field beside a valid tick does not hide the rest', () => {
  const old = { ...events({ fights: false, parties: 'off' }), ...does('bit', { colorcycle: false, drip: 'off' }) };
  const result = convert(old);
  assert.deepEqual(eventValues(result.view, 'fights'), times(false));
  assert.deepEqual(tickValues(result.view, 'bit', 'idle:colorcycle'), times(false));
  assert.ok(reported(result, 'events', 'parties'));
  assert.ok(reported(result, oldOf('bit'), 'drip'));
});

test('a size decides whether a chosen-on animation gets a calmer tick', () => {
  const old = {
    ...does('bit', { colorcycle: true }),
    'modes.relaxed': '{"on":{"calm":false}}',
  };
  checkTick(old, 'bit', 'idle:colorcycle', [true, undefined, true, true]);
});

test('a later player attack held back for an older selection stays off in every mode', () => {
  const id = player.id, mace = 'attack.playerfight.mace', sword = 'attack.playerfight.sword';
  const known = { designs: { [id]: player }, drawn: {} };
  assert.ok(canByDefault(player, mace));
  assert.equal(can({ design: player, does: { [sword]: false } }, mace), false);
  checkTick(does(id, { [sword]: false }), id, 'attack:playerfight.mace', times(false), known);
  checkTick(does(id, { [sword]: false, [mace]: true }), id, 'attack:playerfight.mace', times(true), known);
});

const drawingId = madeId(1001), dance = madeId(1002), otherDance = madeId(1003), walk = madeId(1004);
let source = small();
for (const [as, id, seed] of [['dance', dance, 41], ['dance', otherDance, 42], ['walk', walk, 43]]) {
  source = given(source, animated(source, as, seed, { id }));
}
const madeDrawing = picked => {
  const sketch = { ...source, picks: { ...source.picks, dance: picked } };
  return withPlays({ ...designOf(sketch), id: drawingId });
};
const drawing = madeDrawing([dance]);
await importMoves([drawing]);

const drawnWith = files => ({ designs: { [drawingId]: drawing }, drawn: { [drawingId]: files } });
for (const on of [true, false]) {
  test(`a picked drawing keeps the personal switch ${on}`, () => {
    checkTick(does(drawingId, { [`${drawingId}.${dance}`]: on }), drawingId, `play:${dance}`, times(on), drawnWith({ [dance]: true }));
  });
  test(`an unpicked drawing stays off with the old switch ${on}`, () => {
    checkTick(does(drawingId, { [`${drawingId}.${otherDance}`]: on }), drawingId, `play:${otherDance}`, times(false), drawnWith({ [otherDance]: true }));
  });
  test(`a picked drawing off in its file keeps the personal switch ${on}`, () => {
    checkTick(does(drawingId, { [`${drawingId}.${dance}`]: on }), drawingId, `play:${dance}`, times(on), drawnWith({ [dance]: false }));
  });
}

test('a drawing off in its own file stays off when there is no personal switch', () => {
  checkTick({}, drawingId, `play:${dance}`, times(false), drawnWith({ [dance]: false }));
});

test('choosing a replacement walk creates no tick', () => {
  const old = { [oldOf(drawingId)]: json({ plays: { walk } }) };
  checkTick(old, drawingId, `play:${walk}`, times(undefined), drawnWith({ [walk]: true }));
});

test('a deleted custom dance keeps its old off for when it is brought back', async () => {
  const sketch = madeOf(designs.clawd, 'hop', 'dance', { n: 1005 }), id = sketch.play.id;
  const text = writeAnimation({ ...sketch, for: 'clawd' });
  assert.equal(readKept(text, { id }).play?.id, id);
  const disk = does('clawd', { [`clawd.${id}`]: false });
  const it = page(disk, { known: { clawd: designs.clawd }, gone: [{ id, text, rev: 1, at: 1798848000000, which: '1' }] });
  const done = it.run();
  await request(it, 1);
  it.answer(0);
  assert.equal((await done)?.ok, true);
  assert.deepEqual(tickValues(it.applied[0], 'clawd', `play:${id}`), times(false));
});

const otherSettings = {
  onScreen: ['["bit","clawd"]', '[]'],
  language: ['de', 'en'],
  'gods.wins': ['{"zeus":7}', '{}'],
  'files.ask': ['true', 'false'],
  'panel.theme': ['dark', 'light'],
  'desktop.clickOpens': ['all', 'none'],
  'mode.bit': ['relaxed', 'still'],
  mode: ['{"mode":"ambient"}', '{"mode":"lively"}'],
  activity: ['lively', 'background'],
  together: ['often', 'off'],
  gatherings: ['often', 'off'],
  'bit.color': ['gold', 'original'],
  'weather.often': ['30/5', 'rarely'],
  'weather.piles': ['fast', 'slowly'],
  'weather.balls': ['true', 'false'],
  'weather.atYou': ['all', 'off'],
  'weather.bottom': ['true', 'false'],
  'weather.overFull': ['true', 'false'],
  'weather.started': ['1700000000000', '0'],
  'weather.more': ['1700000000000:2', ''],
  'weather.once': ['{"started":1700000000000,"mode":"ambient"}', ''],
  'weather.hinted': ['true', 'false'],
  'companion.bit': ['{ "skin":"blue", "size":1, "activity":"still" }', '{ "skin":"original", "size":0, "activity":null }'],
};

test('looks, modes, timing, old knobs and desktop preferences stay in their own keys', () => {
  for (const [key, values] of Object.entries(otherSettings)) for (const value of values) {
    const { saved, now } = convert({ [key]: value });
    assert.deepEqual(Object.keys(now).filter(key => key !== TAKEN), [], key);
    assert.equal(saved[key], value, key);
  }
});

test('unfamiliar weather is off and an unfamiliar event off is kept', () => {
  checkEvent({ weather: 'hail' }, 'snow', times(false));
  checkEvent(events({ 'future-event': false }), 'future-event', times(false));
});

test('an unfamiliar event on stays available or is accounted for', () => {
  const event = 'future-event', result = convert(events({ [event]: true }));
  assert.ok(eventValues(result.view, event).includes(true) || reported(result, 'events', event));
});

test('an unread mode text with a legacy veto is preserved or accounted for', () => {
  const key = 'modes.wild', old = { ...events({ fights: false }), [key]: '{"on":' };
  const result = convert(old);
  assert.deepEqual(eventValues(result.view, 'fights'), times(false));
  assert.ok(result.saved[key] === old[key] || reported(result, key));
});

test('2,400 stores preserve old vetoes, chosen ticks, unread data, and the result of a second pass', t => {
  const seed = Number(process.env.TAKE_OVER_SEED ?? 0x7f4a7c15) >>> 0;
  t.diagnostic(`TAKE_OVER_SEED=${seed}`);
  let state = seed;
  const pick = count => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 0x100000000 * count);
  };
  const make = values => values[pick(values.length)];
  const failures = new Map();
  function verify(property, index, old, check) {
    try { check(); } catch (error) {
      const earlier = failures.get(property);
      if (earlier) earlier.count++;
      else failures.set(property, { index, old, error, count: 1 });
    }
  }

  for (let index = 0; index < 2400; index++) {
    const eventChoices = Object.fromEntries(['pointer', 'evil', 'bugs', 'fights', 'parties'].flatMap(event => {
      const on = make([true, false, undefined]);
      return on === undefined ? [] : [[event, on]];
    }));
    const switches = [
      ['bit', 'colorcycle', 'idle:colorcycle'],
      ['bit', 'attack.pixelfight.flick', 'attack:pixelfight.flick'],
      ['clawd', 'fight.duel', 'does:fight.duel'],
      ['clawd', 'pests', 'does:pests'],
      ['kitsune', 'bed', 'does:bed'],
      ['capybara', 'onsen', 'idle:onsen'],
      ['neko', 'pointer', 'does:pointer'],
    ].map(tuple => [...tuple, make([true, false, undefined])]);
    const weather = make(['off', 'snow', undefined]);
    const calm = make(['off', 'snow', undefined]);
    const pointer = make(['off', 'on', undefined]);
    const old = {
      ...events(eventChoices),
      ...(weather && { weather }),
      ...(calm && { 'weather.calm': calm }),
      ...(pointer && { 'pointer.calm': pointer }),
      'weather.often': make(['30/5', 'rarely', 'always']),
      'bit.color': String.raw`blu\u0065`,
    };
    for (const [id, name, , on] of switches) {
      const key = oldOf(id), fields = JSON.parse(old[key] ?? '{"does":{}}');
      if (on !== undefined) fields.does[name] = on;
      old[key] = json(fields, null, make([0, 1, 2]));
    }
    const broken = make([
      ['companion.zeus', '{ "does":'],
      ['companion.byte', 'null'],
      ['companion.dog', '[true]'],
      ['modes.own-later', '{ "on":'],
    ]);
    old[broken[0]] = broken[1];
    const snapshot = { ...old };
    let result;
    verify('conversion', index, old, () => { result = convert(old); });
    if (!result) continue;
    verify('old texts', index, old, () => assert.deepEqual(oldTexts(result.saved), oldTexts(snapshot)));
    verify('old offs', index, old, () => {
      for (const [id, , name, on] of switches) if (on === false) {
        assert.deepEqual(tickValues(result.view, id, name), times(false), name);
      }
      for (const [event, on] of Object.entries(eventChoices)) if (!on) {
        assert.deepEqual(eventValues(result.view, event), times(false), event);
      }
      if (weather === 'off') assert.deepEqual(eventValues(result.view, 'snow'), [calm === 'snow', false, false, false]);
      if (calm === 'off') assert.equal(result.view.ambient?.on?.snow, false);
      if (pointer === 'off') assert.equal(result.view.ambient?.on?.pointer, false);
    });
    verify('chosen ons', index, old, () => {
      for (const [id, , name, on] of switches) if (on) {
        assert.deepEqual(tickValues(result.view, id, name).slice(2), [true, true], name);
      }
      if (weather === 'snow') assert.deepEqual(eventValues(result.view, 'snow').slice(1), [true, true, true]);
      if (eventChoices.evil) assert.deepEqual(eventValues(result.view, 'evil').slice(2), [true, true]);
    });
    verify('unread texts', index, old, () => {
      const [key, text] = broken;
      if (key.startsWith('modes.') && result.saved[key] === text) return;
      assert.ok(reported(result, key), key);
    });
    verify('second pass', index, old, () => {
      const again = takenOver(result.saved, { designs, drawn: {} });
      assert.deepEqual(writes(result.saved, again.now), result.saved);
    });
  }

  for (const [property, { index, old, error, count }] of failures) {
    t.diagnostic(`${property}: ${count} stores; first at ${index}, ${json(old)}\n${error.message}`);
  }
  assert.deepEqual([...failures.keys()], []);
});

function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, no) => { resolve = ok; reject = no; });
  return { promise, resolve, reject };
}

const turn = () => new Promise(resolve => setImmediate(resolve));

function page(disk, { rev = 7, known = designs, current = new Map(), gone = [], settings } = {}) {
  const asked = [], applied = [], reports = [];
  let live = modeTexts(disk);
  const report = error => reports.push(error);
  const available = Object.fromEntries(Object.entries(known).map(([id, design]) => [id, { design }]));
  const runtime = {
    inspect: { all: available },
    baseOf: id => known[id] ?? null,
    async ready(ids = Object.keys(known)) {
      for (const id of ids) if (!known[id]) throw new Error(`Unknown companion: ${id}`);
    },
    getOptions: () => ({}),
    getCompanions: () => Object.keys(known),
    isReady: id => Object.hasOwn(known, id),
    companionText: id => disk[oldOf(id)],
    on: () => () => {},
    readWeather() {},
    readEvents() {},
    commands: {},
    setModes: view => applied.push(view),
  };
  const store = createStore({
    values: oldTexts(disk), savedModes: { is: live, rev }, modesInForce: true, report,
    send: async (key, value) => assert.fail(`unexpected store_set ${key}: ${value}`),
  });
  store.bind(runtime);
  const client = createModes({
    store, runtime, report,
    invoke(command, args) {
      const answer = deferred();
      asked.push({ command, args, ...answer });
      return answer.promise;
    },
  });
  const made = {
    ready: Promise.resolve(),
    problems: () => [],
    kept: id => current.get(id) ?? null,
    file: id => current.get(id) ?? null,
    all: (kind = 'companion') => [...current].filter(([, file]) => file.kind === kind).map(([id]) => id),
    of: () => ({ skins: [], animations: [], scenes: [] }),
  };
  const host = { modes: client.calls, settings: settings ?? store.values, made, deleted: async () => ({ all: gone, more: false }) };

  const it = {
    disk, asked, applied, reports, runtime, store, host,
    completed: undefined,
    async run() {
      it.completed = await takeOver(host, runtime);
      return it.completed;
    },
    answer(index, why = null) {
      const ask = asked[index];
      assert.equal(ask.command, 'change_modes');
      const { now, was, rev: basedOn, of } = ask.args;
      assert.equal(of, null, 'the takeover does not change the screen mode or restart Wild');
      assert.ok(Object.hasOwn(now, TAKEN));
      assert.deepEqual(oldTexts(now), {});
      for (const key of Object.keys(now)) assert.ok(Object.hasOwn(was, key), key);
      const effective = { ...oldTexts(disk), ...live };
      if (basedOn !== rev || Object.entries(was).some(([key, text]) => (effective[key] ?? null) !== text)) why = 'conflict';
      if (Object.values(now).some(text => text !== null && Buffer.byteLength(text) > LIMIT)) why = 'full';
      const ok = why === null || why === 'readonly';
      if (ok) {
        live = writes(live, now);
        rev++;
        if (why === null) {
          for (const key of Object.keys(modeTexts(disk))) delete disk[key];
          Object.assign(disk, live);
        }
      }
      ask.resolve({ ok, why, is: live, rev });
    },
    legacy(key, text) {
      disk[key] = text;
      store.apply(key, text);
    },
    otherModes(diff) {
      live = writes(live, diff);
      Object.assign(disk, live);
      client.hearSaved({ is: live, rev: ++rev });
    },
  };
  return it;
}

async function request(it, count) {
  const until = Date.now() + 2000;
  while (it.asked.length < count && it.completed === undefined && Date.now() < until) await delay(5);
  assert.equal(it.asked.length, count, `writes requested: ${it.asked.map(({ command }) => command)}\n${json(it.completed)}\n${String(it.completed?.error ?? '')}\n${it.reports.map(String).join('\n')}`);
  return it.asked[count - 1].args;
}

const saveExample = () => ({ weather: 'off', events: '{ "fights": false }' });
function complete(view) {
  assert.deepEqual(eventValues(view, 'snow'), times(false));
  assert.deepEqual(eventValues(view, 'fights'), times(false));
}
async function restart(disk) {
  const it = page(disk), done = it.run();
  await request(it, 1);
  it.answer(0);
  assert.equal((await done)?.ok, true);
  assert.equal(it.applied.length, 1);
  assert.ok(modesCount(disk, true));
  complete(it.applied[0]);
}

test('all old inputs are compared byte for byte in the same save as the takeover marker', async () => {
  const disk = saveExample(), before = { ...disk }, it = page(disk), done = it.run();
  const { was, rev } = await request(it, 1);
  assert.deepEqual({ weather: was.weather, events: was.events, rev }, { ...before, rev: 7 });
  assert.deepEqual([it.applied, disk], [[], before]);
  it.answer(0);
  assert.equal((await done)?.ok, true);
  assert.deepEqual(oldTexts(disk), before);
  assert.equal(it.applied.length, 1);
  complete(it.applied[0]);
});

test('one conflict recomputes from the new raw settings and mode revision, then saves once', async () => {
  const disk = { weather: 'off' }, it = page(disk), done = it.run();
  await request(it, 1);
  it.legacy('weather', 'snow');
  it.otherModes({ 'modes.wild': '{ "on": { "fights": false }, "its": { "size": 3 } }' });
  it.answer(0);
  const again = await request(it, 2);
  assert.equal(again.was.weather, 'snow');
  assert.equal(again.rev, 8);
  assert.deepEqual(it.applied, []);
  assert.equal(Object.hasOwn(disk, TAKEN), false);
  it.answer(1);
  assert.equal((await done)?.ok, true);
  assert.equal(it.applied.length, 1);
  assert.deepEqual(eventValues(it.applied[0], 'snow'), [undefined, true, true, true]);
  assert.deepEqual(it.applied[0].wild, { on: { fights: false, snow: true }, its: { size: 3 } });
});

for (const why of ['conflict', 'full', 'failed', 'readonly', 'connection closed']) {
  async function refuse(it) {
    const done = it.run();
    await request(it, 1);
    if (why === 'conflict') {
      it.answer(0, why);
      await request(it, 2);
      it.answer(1, why);
    } else if (why === 'connection closed') {
      it.asked[0].reject(new Error(why));
    } else {
      it.answer(0, why);
    }
    return done;
  }

  test(`${why}: the disk is untouched and the next start tries the whole change again`, async () => {
    const disk = saveExample(), before = { ...disk }, it = page(disk);
    const result = await refuse(it);
    assert.deepEqual(disk, before);
    assert.equal(it.asked.length, why === 'conflict' ? 2 : 1);
    assert.equal(result?.why, why === 'connection closed' ? 'failed' : why);
    for (const view of it.applied) complete(view);
    await restart(disk);
    assert.deepEqual(oldTexts(disk), before);
  });

  // Refused, the new form isn't in force in this run: the old switches count, and nothing of it is shown to the runtime.
  if (why !== 'readonly') test(`${why}: in this run the old switches go on counting, and the next start takes them over`, async () => {
    const disk = saveExample(), before = { ...disk }, it = page(disk), result = await refuse(it);
    assert.equal(result?.ok, false);
    assert.deepEqual([disk, it.applied], [before, []]);
    assert.equal(modesCount(it.host.modes.saved().is, true), false);
    await restart(disk);
    assert.deepEqual(oldTexts(disk), before);
  });
  else test(`${why}: the complete takeover counts for this run`, async () => {
    const it = page({ weather: 'off' });
    await refuse(it);
    assert.equal(it.applied.length, 1);
    assert.deepEqual(eventValues(it.applied[0], 'snow'), times(false));
  });
}

test('with no answer, closing and reopening can take over the complete old store', async () => {
  const disk = saveExample(), before = { ...disk }, it = page(disk);
  let answered = false;
  void it.run().then(() => { answered = true; });
  await request(it, 1);
  await turn();
  assert.deepEqual([answered, it.applied, disk], [false, [], before]);
  await restart(disk);
  assert.deepEqual(oldTexts(disk), before);
});

test('ending after reading, before a write is sent, leaves the next start all the old choices', { timeout: 3000 }, async () => {
  const disk = saveExample(), before = { ...disk }, writing = deferred(), ended = deferred();
  let read;
  const it = page(disk, { settings: async () => { read = { ...disk }; return read; } });
  it.host.modes = { ...it.host.modes, change(what) { writing.resolve(what); return ended.promise; } };
  void it.run();
  assert.ok(await writing.promise);
  assert.deepEqual(read, before);
  assert.deepEqual([it.asked, it.applied, disk], [[], [], before]);
  await restart(disk);
  assert.deepEqual(oldTexts(disk), before);
});

test('a new installation marks the takeover', async () => {
  const disk = {}, first = page(disk), done = first.run();
  await request(first, 1);
  first.answer(0);
  assert.equal((await done)?.ok, true);
  assert.deepEqual(Object.keys(disk), [TAKEN]);
});

test('Reset never brings the old ticks back', { timeout: 3000 }, async () => {
  const disk = saveExample();
  await restart(disk);
  for (const mode of MODES) delete disk[row(mode)];
  const reset = page(disk);
  assert.equal(await reset.run(), null);
  assert.deepEqual(reset.asked, []);
  assert.deepEqual(Object.keys(modeTexts(disk)), [TAKEN]);
});

test('an app without saving does nothing', { timeout: 3000 }, async () => {
  const it = page(saveExample());
  assert.equal(await takeOver({ ...it.host, modes: {} }, it.runtime), null);
  assert.deepEqual(it.asked, []);
});

test('unavailable designs must come first, or their old choices must still be there', { timeout: 3000 }, async () => {
  const disk = does('bit', { colorcycle: false }), it = page(disk, { known: {} }), done = it.run();
  await turn();
  if (it.asked.length) {
    it.answer(0);
    assert.equal((await done)?.ok, true);
    assert.deepEqual(tickValues(modesIn(disk), 'bit', 'idle:colorcycle'), times(false));
  } else {
    assert.equal((await done)?.why, 'waits');
    assert.equal(Object.hasOwn(disk, TAKEN), false);
    const next = page(disk), nextDone = next.run();
    await request(next, 1);
    next.answer(0);
    assert.equal((await nextDone)?.ok, true);
    assert.deepEqual(tickValues(modesIn(disk), 'bit', 'idle:colorcycle'), times(false));
  }
});

function sizedText(bytes) {
  const format = payload => json({ future: payload });
  const room = bytes - Buffer.byteLength(format(''));
  const text = format('雪'.repeat(Math.floor(room / 3)) + ' '.repeat(room % 3));
  assert.equal(Buffer.byteLength(text), bytes);
  return text;
}

test('a year of choices spans the shipped cast and the kept and deleted drawings', async () => {
  assert.equal(cast.length, 152);
  const known = {}, current = new Map(), gone = [], expected = new Map();
  const disk = {
    ...saveExample(),
    'mode.bit': 'ambient',
    'bit.color': 'blue',
    'clawd.size': 'large',
    together: 'often',
    gatherings: 'false',
    'pointer.calm': 'off',
    'weather.often': '30/5',
    'weather.started': '1700000000000',
    'modes.all': '{ "own-later": { "idle:future": false } }',
    'modes.own-exact': sizedText(LIMIT),
    'modes.own-unreadable': '{"on":',
  };
  for (const id of cast) {
    known[id] = designs[id];
    const off = namesFor(known[id]).find(({ name }) => ['does:weather', 'does:pests', 'does:fight.duel'].includes(name));
    assert.ok(off, id);
    Object.assign(disk, does(id, { [off.name.slice('does:'.length)]: false }));
    expected.set(id, off.name);
  }
  for (let n = 0; n < 300; n++) {
    const id = madeId(n), design = { ...pebble, id, name: `Pebble ${n}` }, text = writeMade({ design });
    const file = readKept(text, { id, source: true });
    assert.equal(file.design.id, id);
    if (n < 50) {
      current.set(id, { ...file, text, rev: n + 1 });
      known[id] = applyPlan(file.design);
    } else {
      gone.push({ id, text, rev: n + 1, at: 1798848000000 - n, which: String(n + 1) });
    }
    Object.assign(disk, does(id, { jetpack: false }));
    expected.set(id, 'does:jetpack');
  }
  disk[oldOf('bit')] = '{ "does": { "weather": false, "dance.bounce": false, "nap": false, "never-seen": true } }';
  disk[oldOf('byte')] = '{"does":';
  expected.set('bit', 'does:weather');
  expected.delete('byte');

  const before = { ...disk }, it = page(disk, { known, current, gone }), done = it.run();
  await request(it, 1);
  it.answer(0);
  const result = await done;
  assert.equal(result?.ok, true);
  assert.deepEqual(oldTexts(disk), oldTexts(before));
  assert.equal(it.applied.length, 1);
  assert.equal(disk['modes.own-exact'], before['modes.own-exact']);
  assert.ok(disk['modes.own-unreadable'] === before['modes.own-unreadable'] || reported(result, 'modes.own-unreadable'));
  assert.ok(reported(result, oldOf('byte')));
  for (const name of ['dance.bounce', 'nap']) assert.ok(reported(result, oldOf('bit'), name), name);
  const unknown = 'never-seen';
  assert.ok(reported(result, oldOf('bit'), unknown) ||
    tickValues(it.applied[0], 'bit', unknown).slice(2).every(on => on === true), unknown);
  for (const [id, name] of expected) assert.deepEqual(tickValues(it.applied[0], id, name), times(false), id);
  assert.ok(Object.keys(disk).length <= 4096);
  assert.ok(Object.values(modeTexts(disk)).every(text => Buffer.byteLength(text) <= LIMIT));
});

test('UTF-8 values at the limit and over it keep real offs ahead of dispensable ticks', () => {
  const base = { ...does('bit', { colorcycle: false, drip: true }), 'modes.own-exact': sizedText(LIMIT) };
  // Newer versions can have their own modes and unfamiliar names inside a shared companion's text.
  const unknown = Array.from({ length: 950 }, (_, n) => [`future:雪${n}`, Boolean(n % 2)]);
  const crowded = json({ wild: Object.fromEntries(unknown) });
  assert.ok(Buffer.byteLength(crowded) > LIMIT);
  const old = { ...base, [newOf('bit')]: crowded };
  const result = convert(old);
  assert.equal(result.saved['modes.own-exact'], base['modes.own-exact']);
  assert.ok(Object.values(modeTexts(result.saved)).every(text => Buffer.byteLength(text) <= LIMIT));
  assert.deepEqual(tickValues(result.view, 'bit', 'idle:colorcycle'), times(false));
  const kept = result.view.of.bit.wild;
  const lostWhole = reported(result, newOf('bit'));
  for (const [name, on] of unknown) {
    assert.ok(kept[name] === on || lostWhole || result.lost.some(item => item.name === name && item.mode === 'wild' && item.on === on), name);
  }
});

test('an oversized old text is still read by the pure conversion and stays byte for byte', () => {
  const tail = sizedText(LIMIT);
  const old = { [oldOf('bit')]: `{ "does": { "colorcycle": false }, "other": ${tail} }` };
  assert.ok(Buffer.byteLength(old[oldOf('bit')]) > LIMIT);
  checkTick(old, 'bit', 'idle:colorcycle', times(false));
});
