// The switches from before each mode had its own, taken over once (app/take-over.js): each of them alone, many made-up stores, and a store as
// large as one gets. What it has to hold for is said here by the rules of before (can and newSwitches, as the runtime asks them) and by the
// names of now: what was off happens in no mode, whatever a mode has on by itself, and what was on by choice has its tick where it is loud.
//   node --test desktop/tests/take-over.test.mjs
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { allAbilities } from '../../tools/lib/sizes.mjs';

const abilities = await allAbilities();                        // (only their files: the engine knows none of them yet)
const { registerAbilities } = await import('../../engine/abilities.js');
const { EVENTS, actionsFor, attackMoves, can, canByDefault, hasSwitch } = await import('../../engine/catalog.js');
const { readKept, writeMade } = await import('../../engine/made-file.js');
const { aboutName, nameOf } = await import('../../engine/mode-names.js');
const { layOwn } = await import('../../engine/own-play.js');
const { writeAnimation } = await import('../../engine/own-file.js');
const { isSwitched } = await import('../../engine/play-moments.js');
const { withPlays } = await import('../../engine/plays.js');
const { modesCount, modesIn, withTick } = await import('../../engine/saved-modes.js');
const { writeScene } = await import('../../engine/scene-file.js');
const { newSwitches } = await import('../../engine/settings.js');
const { build } = await import('../../maker/plans/free.js');
const { randomFrom } = await import('../../preview/gallery/random.js');
const { bindMade } = await import('../../runtime/made.js');
const { drawing, marked } = await import('../../tools/lib/drawn-sources.mjs');
const { plain } = await import('../../tools/lib/hostile-designs.mjs');
const { animated, asDance, given } = await import('../../tools/lib/made-plays.mjs');
const { madeUpScene } = await import('../../tools/lib/made-up-scenes.mjs');
const { madeId, madeOf, momentsOf } = await import('../../tools/lib/our-plays.mjs');
const { testDesign } = await import('../../tools/skin/test-design.mjs');
const { TEST_SKINS } = await import('../../tools/skin/test-skins.mjs');
const { createModes } = await import('../app/modes.js');
const { createStore } = await import('../app/store.js');
const { takeOver, takenOver } = await import('../app/take-over.js');

const MODES = ['ambient', 'relaxed', 'lively', 'wild'], LOUDER = ['lively', 'wild'], MOST = 16 * 1024;
const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const shipped = Object.fromEntries(await Promise.all((await read('../../companions/index.json')).map(async id => [id, { id, ...await read(`../../companions/${id}/design.json`) }])));
// Bit stands for somebody who can do all that is for everybody: what its own file leaves out changes with each rework of it.
const ours = { ...shipped, bit: { ...shipped.bit, moves: { ...shipped.bit.moves, no: [] } } };
const skins = Object.keys(TEST_SKINS).map(testDesign);
const does = switches => JSON.stringify({ skin: 'gold', does: switches });
const of = (taken, id) => modesIn(taken.now).of[id] ?? {}, on = (taken, mode) => modesIn(taken.now)[mode]?.on ?? {};
const inAll = value => Object.fromEntries(MODES.map(mode => [mode, value]));
const same = (got, wanted, ...about) => assert.deepEqual(JSON.parse(JSON.stringify(got ?? null)), wanted, ...about);

// ---------- whose attacks aren't loaded yet ----------
// What the app does with a change, as src-tauri/src/modes.rs does it. refuses: 'full', 'readonly' or 'failed'. between: what happens
// while it is on its way.
function app(values, { made = [], deleted = [], designs = ours, refuses = null, between = null, brokenList = false, brokenDeleted = false, more = false } = {}) {
  const kept = { ...values }, asked = [], told = [];
  const modesOf = all => Object.fromEntries(Object.entries(all).filter(([key]) => key.startsWith('modes.'))), others = all => Object.fromEntries(Object.entries(all).filter(([key]) => !key.startsWith('modes.')));
  const it = { kept, asked, told, refuses, between, more, rev: 0, is: modesOf(kept) };
  function invoke(command, { was, now, rev }) {
    asked.push({ command, was, now, rev });
    it.between?.(it);
    for (const key of Object.keys(now)) assert.ok(key.startsWith('modes.') && Object.hasOwn(was, key), key);
    const saved = { ...others(kept), ...it.is }, answer = why => ({ ok: !why || why === 'readonly', why, is: it.is, rev: it.rev });
    if (it.refuses === 'failed') return Promise.reject(new Error('no disk'));
    if ((rev !== null && rev !== it.rev) || Object.entries(was).some(([key, text]) => (saved[key] ?? null) !== text)) return Promise.resolve(answer('conflict'));
    for (const text of Object.values(now)) assert.ok(text === null || Buffer.byteLength(text) <= MOST, 'the app refuses a longer one');
    if (it.refuses === 'full') return Promise.resolve(answer('full'));
    it.is = Object.fromEntries(Object.entries({ ...it.is, ...now }).filter(([, text]) => text !== null));
    it.rev++;
    if (it.refuses !== 'readonly') { for (const key of Object.keys(modesOf(kept))) delete kept[key]; Object.assign(kept, it.is); }
    return Promise.resolve(answer(it.refuses));
  }
  // A start of the settings window.
  it.start = async () => {
    const report = error => told.push(error.message), store = createStore({ values: others(kept), savedModes: { is: it.is, rev: it.rev }, report, send: async (key, value) => { kept[key] = value; } });
    const all = Object.fromEntries(Object.entries(designs).map(([id, design]) => [id, { design }]));
    const runtime = { getOptions: () => ({}), getCompanions: () => [], on() {}, commands: {}, inspect: { all }, removeDesign: id => { delete all[id]; }, setOwn: async () => {}, addDesign: async design => { all[design.id] = { design }; } };
    store.bind(runtime);
    const files = made.map((text, i) => ({ id: idIn(text), rev: i + 1, text })), host = { list: async () => { if (brokenList) throw new Error('no list'); return { files, rev: files.length }; }, subscribe: () => () => {} };
    const modes = createModes({ mode: { mode: 'lively', until: null, back: null, chosen: false, rev: 0 }, store, runtime, report, invoke });
    it.store = store;
    it.modes = modes.calls;
    const list = async () => { if (brokenDeleted) throw new Error('no list'); return { all: deleted.map((text, i) => ({ id: idIn(text), rev: i + 1, text, at: 1000 - i, which: i })), more: it.more }; };
    return takeOver({ modes: modes.calls, settings: () => store.allSent().then(store.values), made: bindMade(runtime, host), deleted: list }, runtime);
  };
  return it;
}
const idIn = text => { const { design, play, scene } = JSON.parse(text); return (design ?? play ?? scene).id; };

await test('nothing is taken over before it can be said what is off for somebody: an attack that is still on its way is waited for', async () => {
  const old = { 'companion.ares': does({ 'attack.hoplite.thrust': false, think: false }), 'companion.bit': does({ think: false }) };
  const now = takenOver(old, { designs: { ares: ours.ares, bit: ours.bit } });
  assert.deepEqual([now.now, now.waits], [null, ['ares']]);
  assert.deepEqual(takenOver(old, { designs: { ares: ours.ares } }).waits, ['ares', 'bit'], 'nor as long as nobody has looked for somebody');
  const it = app(old);
  assert.deepEqual(await it.start(), { ok: true, why: null, lost: [], left: [] });
  same(modesIn(it.kept).of.ares, inAll({ 'attack:hoplite.thrust': false, 'does:think': false }), 'it has its abilities brought first');
});

registerAbilities(Object.fromEntries(abilities));

// ---------- each setting alone ----------
test('for everyone: what was off is off in every mode, evil that was on is on where it is loud, and of the others nothing is written', () => {
  for (const event of Object.keys(EVENTS)) {
    same(modesIn(takenOver({ events: JSON.stringify({ [event]: false }) }).now), { all: {}, of: {}, ...inAll({ on: { [event]: false } }) }, `${event} off`);
    const wanted = event === 'evil' ? { lively: { on: { evil: true } }, wild: { on: { evil: true } } } : {};
    same(modesIn(takenOver({ events: JSON.stringify({ [event]: true }) }).now), { all: {}, of: {}, ...wanted }, `${event} on`);
  }
  assert.deepEqual(takenOver({}), { now: {}, lost: [], left: [], waits: [] });
  const odd = takenOver({ events: JSON.stringify({ later: false, soon: true, snow: false, naps: false, big: false, '': false, bugs: 'no', __proto__x: 1 }) });
  for (const mode of MODES) same(on(odd, mode), { later: false }, 'one of a later version stays off, and none gets the name of another switch');
  assert.deepEqual(odd.left.map(({ name }) => name), ['soon', 'snow', 'naps', 'big', '', 'bugs', '__proto__x']);
  same(on(takenOver({ events: '{"__proto__":false,"fights":false}' }), 'wild'), JSON.parse('{"__proto__":false,"fights":false}'));
});

test('snow: off everywhere or on in the three that went by it, and then Ambient goes by its own word', () => {
  const on4 = (weather, calm) => { const taken = takenOver({ ...(weather !== undefined && { weather }), ...(calm !== undefined && { 'weather.calm': calm }) }); return MODES.map(mode => on(taken, mode).snow ?? null); };
  assert.deepEqual(on4('snow'), [null, true, true, true]);
  for (const off of ['off', 'rain']) assert.deepEqual(on4(off), [false, false, false, false], off);
  assert.deepEqual(on4(''), [null, null, null, null], 'an empty one is no choice');
  assert.deepEqual(on4(undefined, 'snow'), [true, null, null, null]);
  assert.deepEqual(on4(undefined, 'off'), [false, null, null, null]);
  assert.deepEqual(on4('off', 'snow'), [true, false, false, false], 'Ambient had its own word also against the other');
  assert.deepEqual(on4('snow', 'off'), [false, true, true, true]);
  assert.deepEqual(on4('off', ''), [false, false, false, false]);
  assert.deepEqual(takenOver({ 'weather.often': 'always', 'weather.piles': 'low', 'weather.once': '{"started":1}' }).now, {}, 'how it snows stays where it is');
});

test('playing with the pointer in Ambient: on by its own word, but not where it is off for everyone', () => {
  const on4 = (calm, events) => { const taken = takenOver({ 'pointer.calm': calm, ...(events && { events: JSON.stringify(events) }) }); return MODES.map(mode => on(taken, mode).pointer ?? null); };
  assert.deepEqual(on4('on'), [true, null, null, null]);
  assert.deepEqual(on4('off'), [false, null, null, null]);
  assert.deepEqual(on4(''), [null, null, null, null]);
  assert.deepEqual(on4('on', { pointer: false }), [false, false, false, false]);
  assert.deepEqual(on4('on', { pointer: true }), [true, null, null, null]);
});

test('one companion: off is off in every mode, on is on where it is loud, and in the calmer two unless its size is off there', () => {
  const sizes = { ambient: ['calm'], relaxed: ['calm', 'playful'], lively: ['calm', 'playful', 'big', 'epic'], wild: ['calm', 'playful', 'big', 'epic'] }, seen = new Set();
  for (const design of [...Object.values(ours), shipped.bit, ...skins]) for (const { id } of [...actionsFor(design), ...attackMoves(design)]) {
    if (!hasSwitch(id)) continue;
    const key = `companion.${design.id}`, name = nameOf(design, { id }), known = { designs: { [design.id]: design } }, about = aboutName(design, name);
    // (Beside a choice among its attacks those that came later are off: the test of those.)
    const hasLater = attackMoves(design).some(({ move }) => move.later), only = ticks => Object.fromEntries(Object.entries(ticks).map(([mode, its]) => [mode, Object.fromEntries(Object.entries(its).filter(([one]) => one === name || !(hasLater && one.startsWith('attack:'))))]).filter(([, its]) => Object.keys(its).length));
    same(only(of(takenOver({ [key]: does({ [id]: false }) }, known), design.id)), inAll({ [name]: false }), `${design.id} ${id} off`);
    const wanted = MODES.filter(mode => LOUDER.includes(mode) || !about.bySize || sizes[mode].includes(about.size));
    same(only(of(takenOver({ [key]: does({ [id]: true }) }, known), design.id)), Object.fromEntries(wanted.map(mode => [mode, { [name]: true }])), `${design.id} ${id} on`);
    seen.add(about.bySize ? about.size : 'event');
  }
  assert.ok(seen.has('calm') && seen.has('playful') && seen.has('big') && seen.has('event'), 'of every size there was one');
});

test("a companion's own rows: each is its own tick, and with the fights its attacks stay as they are", () => {
  const rows = { 'party.host': false, 'party.join': false, 'fight.duel': false, pests: false, 'fight.evil': false, pointer: false, weather: false };
  same(of(takenOver({ 'companion.ares': does({ ...rows, 'attack.hoplite.thrust': false }) }, { designs: ours }), 'ares'),
    inAll({ ...Object.fromEntries(Object.keys(rows).map(id => [`does:${id}`, false])), 'attack:hoplite.thrust': false }));
  const evil = of(takenOver({ events: '{"evil":false}', 'companion.bit': does({ 'fight.evil': true }) }, { designs: ours }), 'bit');
  assert.equal(evil.wild['does:fight.evil'], true, 'that one of them is evil is kept, and off for everyone stands over it');
});

test('what has no switch today stays where it is, and is told', () => {
  const taken = takenOver({ 'companion.bit': does({ nap: false, 'basketball.throw': false, 'basketball.catch': false, bed: false, think: 'no', jump: null, '': false }) }, { designs: ours });
  same(of(taken, 'bit'), inAll({ 'does:bed': false }));
  assert.deepEqual(taken.left.map(({ key, name }) => `${key} ${name}`), ['nap', 'basketball.throw', 'basketball.catch', 'think', 'jump', ''].map(name => `companion.bit ${name}`));
});

test('an attack that came later was off for whoever had chosen among the others, and stays off', () => {
  const [design] = skins, all = attackMoves(design), later = all.filter(({ move }) => move.later), [first] = all.filter(({ move }) => !move.later), key = `companion.${design.id}`, designs = { [design.id]: design };
  assert.ok(later.length, 'there is one');
  const names = list => Object.fromEntries(list.map(({ id }) => [nameOf(design, { id }), false]));
  for (const choice of [true, false]) {
    const got = of(takenOver({ [key]: does({ [first.id]: choice }) }, { designs }), design.id), before = { design, does: newSwitches({ design, chosen: { does: {} } }, { [first.id]: choice }) };
    if (later.some(({ id }) => can(before, id))) {
      // (Switched on as it is by itself is no choice: it held nobody back.)
      assert.equal(choice, true);
      same(got, inAll({ [nameOf(design, { id: first.id })]: true }));
      continue;
    }
    for (const mode of MODES) for (const name of Object.keys(names(later))) assert.equal(got[mode][name], false, `${name}, ${mode}`);
  }
  const chosen = of(takenOver({ [key]: does({ [first.id]: false, [later[0].id]: true }) }, { designs }), design.id);
  assert.equal(chosen.wild[nameOf(design, { id: later[0].id })], true, 'one that was switched on since is on');
  // (Also for a companion that isn't there any more.)
  same(of(takenOver({ [key]: does({ [first.id]: false }) }, { designs: { [design.id]: null } }), design.id), inAll(names([first, ...later])));
});

// ---------- whom nobody can read, and what nobody knows ----------
test('whoever can\'t be read keeps every choice, under the names there are for it, and a name nobody knows stays as it is', () => {
  const own = { jetpack: false, peekaboo: false, 'attack.hoplite.thrust': false, 'attack.gone.punch': false, think: true, whatever: false, 'my-0000000000ab': false, 'scene-my-0000000000ac': false, 'my-000000000001.my-0000000000ad': false, 'a:b': false };
  const taken = takenOver({ 'companion.my-000000000001': does(own) }, { designs: { 'my-000000000001': null } });
  const off = ['does:jetpack', 'idle:peekaboo', 'attack:hoplite.thrust', 'attack.gone.punch', 'whatever', 'play:my-0000000000ab', 'play:scene-my-0000000000ac', 'play:my-0000000000ad'];
  for (const mode of MODES) for (const name of off) assert.equal(of(taken, 'my-000000000001')[mode][name], false, `${name}, ${mode}`);
  for (const mode of LOUDER) assert.equal(of(taken, 'my-000000000001')[mode]['does:think'], true);
  assert.deepEqual(taken.left.map(({ name }) => name), ['a:b'], 'only one that would be the name of something else');
});

test('a text that can\'t be read counts as not there, each by itself', () => {
  const taken = takenOver({ events: '{bad', weather: 'off', 'companion.bit': '[1]', 'companion.clawd': '{"does":[false]}', 'companion.ares': does({ think: false }) }, { designs: ours });
  assert.equal(on(taken, 'lively').snow, false);
  assert.deepEqual(Object.keys(taken.now).sort(), ['modes.ambient', 'modes.lively', 'modes.of.ares', 'modes.relaxed', 'modes.wild']);
  assert.deepEqual(taken.left, [{ key: 'events', name: null }, { key: 'companion.bit', name: null }]);
});

test('the only attack somebody has never had a switch, and one that is there no more stays under the name it had', () => {
  for (const [id, attack] of [['hermit-crab', 'attack.eviction.claw'], ['duke', 'attack.dukegc.sweep']]) for (const is of [false, true]) {
    const taken = takenOver({ [`companion.${id}`]: does({ [attack]: is }) }, { designs: ours });
    assert.deepEqual([taken.now, taken.left], [{}, [{ key: `companion.${id}`, name: attack }]], `${attack} ${is}`);
  }
  same(of(takenOver({ 'companion.ares': does({ 'attack.hoplite.gone': false }) }, { designs: ours }), 'ares'), inAll({ 'attack.hoplite.gone': false }));
});

// ---------- what was there under `modes.` ----------
test('a size that is saved for a calmer mode already counts there, and not what the mode comes with', () => {
  const saved = { 'modes.ambient': '{"on":{"calm":false,"playful":true}}', 'modes.relaxed': '{"on":{"playful":false,"big":true,"calm":"no"}}' }, sizes = { ambient: ['playful'], relaxed: ['calm', 'big'] }, seen = new Set();
  for (const design of [...Object.values(ours), shipped.bit]) for (const { id } of actionsFor(design)) {
    const about = aboutName(design, nameOf(design, { id }));
    if (!hasSwitch(id) || !about.bySize) continue;
    const got = of(takenOver({ ...saved, [`companion.${design.id}`]: does({ [id]: true }) }, { designs: { ...ours, [design.id]: design } }), design.id);
    assert.deepEqual(MODES.filter(mode => got[mode]?.[about.name]), MODES.filter(mode => LOUDER.includes(mode) || sizes[mode].includes(about.size)), `${design.id} ${id}, ${about.size}`);
    seen.add(about.size);
  }
  for (const size of ['calm', 'playful', 'big']) assert.ok(seen.has(size), size);
});

test('what is saved for the modes already stays, and about the same thing the choice from before counts', () => {
  const old = { events: '{"fights":false}', 'companion.bit': does({ think: false }), 'modes.wild': '{"on":{"fights":true,"bugs":false,"later":1},"its":{"x":2},"y":[3]}', 'modes.of.bit': '{"wild":{"does:think":true,"does:hop":false},"own-1":{"a":true}}',
    'modes.of.clawd': '{"wild":{"does:think":true}}', 'modes.all': '{"wild":{"does:think":true}}' };
  const { now, left } = takenOver(old, { designs: ours });
  assert.deepEqual(JSON.parse(now['modes.wild']), { on: { fights: false, bugs: false, later: 1 }, its: { x: 2 }, y: [3] });
  assert.deepEqual(JSON.parse(now['modes.of.bit']), { wild: { 'does:think': false, 'does:hop': false }, 'own-1': { a: true }, ambient: { 'does:think': false }, relaxed: { 'does:think': false }, lively: { 'does:think': false } });
  assert.ok(!('modes.of.clawd' in now) && !('modes.all' in now) && !left.length);
  const broken = takenOver({ events: '{"fights":false}', 'modes.wild': '{"on":7,"its":{"x":2}}', 'modes.lively': 'bad' });
  assert.deepEqual([JSON.parse(broken.now['modes.wild']), JSON.parse(broken.now['modes.lively'])], [{ on: { fights: false }, its: { x: 2 } }, { on: { fights: false } }]);
  assert.deepEqual(broken.left.map(({ key }) => key), ['modes.lively', 'modes.wild']);
});

// ---------- too much for one text ----------
test('nothing comes out that the app would refuse: what nobody misses goes first, and it is told', () => {
  const idle = ours.bit.moves.idle.slice(0, 2), real = { jetpack: false, hook: false, think: false, [idle[0]]: false };
  const gone = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`something-long-that-is-gone-${i}`, false])), key = 'modes.of.bit';
  const taken = takenOver({ 'companion.bit': does({ ...gone, ...real }) }, { designs: ours });
  assert.ok(Buffer.byteLength(taken.now[key]) <= MOST);
  assert.ok(Buffer.byteLength(taken.now[key]) > MOST - 200, 'no more than has to');
  for (const mode of MODES) for (const id of Object.keys(real)) assert.equal(of(taken, 'bit')[mode][nameOf(ours.bit, { id })], false, `${id}, ${mode}`);
  assert.ok(taken.lost.length && taken.lost.every(({ key: where, name, mode, on }) => where === key && name.startsWith('something') && MODES.includes(mode) && on === false));
  const ticks = MODES.flatMap(mode => Object.keys(of(taken, 'bit')[mode])).length;
  assert.equal(ticks + taken.lost.length, 4 * (300 + Object.keys(real).length), 'each is there, or told');
  assert.equal(taken.lost[0].name, 'something-long-that-is-gone-0', 'the oldest first');
  // (What its own file says all the same goes before that.)
  const drawn = Object.fromEntries(Array.from({ length: 200 }, (_, i) => [madeId(i), false]));
  const two = takenOver({ 'companion.bit': does({ ...real, ...Object.fromEntries(Object.entries(gone).slice(0, 20)) }) }, { designs: ours, drawn: { bit: drawn } });
  assert.ok(two.lost.length && two.lost.every(({ name }) => name.startsWith('play:')));
  // (In letters that take several bytes, too.)
  const wide = takenOver({ 'companion.bit': does({ ...Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`${'ü'.repeat(12)}${i}`, false])), think: false }) }, { designs: ours });
  assert.ok(Buffer.byteLength(wide.now[key]) <= MOST && wide.lost.length);
});

test('an event that is off goes before nothing that nobody knows, however long that is', () => {
  const long = 'x'.repeat(MOST - 28);
  for (const event of Object.keys(EVENTS)) for (const events of [{ [event]: false, [long]: false }, { [long]: false, [event]: false }]) {
    const text = JSON.stringify(events).slice(0, MOST), taken = takenOver({ events: text });
    assert.ok(text.endsWith('}'), 'a text the app has room for');
    for (const mode of MODES) same(on(taken, mode), { [event]: false }, `${event} in ${mode}`);
    assert.deepEqual(taken.lost.map(({ key, name }) => [key, name === long]), MODES.map(mode => [`modes.${mode}`, true]));
  }
});

test('a text that is full already stays to the letter, and what has no room in it is told', () => {
  const full = (start, end) => start + 'y'.repeat(MOST - start.length - end.length) + end, wild = full('{ "on": { "pointer": false },  "its": { "later": "', '" } }'), bit = full('{"wild":{"does:hop":false},"later":"', '"}');
  const taken = takenOver({ events: '{"fights":false}', 'companion.bit': does({ think: false }), 'modes.wild': wild, 'modes.of.bit': bit }, { designs: ours });
  assert.ok(!('modes.wild' in taken.now) && !('modes.of.bit' in taken.now));
  assert.deepEqual(taken.lost, [{ key: 'modes.wild', mode: 'wild', name: 'fights', on: false }, ...MODES.map(mode => ({ key: 'modes.of.bit', mode, name: 'does:think', on: false }))]);
  for (const mode of ['ambient', 'relaxed', 'lively']) same(on(taken, mode), { fights: false });
  // (Longer than the app takes any, it can't have been saved by it, and can't stay.)
  const over = takenOver({ events: '{"fights":false}', 'modes.wild': `${wild} ` });
  assert.deepEqual([JSON.parse(over.now['modes.wild']), over.lost], [{ on: { fights: false } }, [{ key: 'modes.wild', mode: undefined, name: null, on: undefined }]]);
});

// ---------- what somebody drew ----------
const drawnBit = withPlays(layOwn(ours.bit, Object.values(momentsOf(ours.bit, { more: ['travel', 'fight'] })).map(file => ({ for: 'bit', ...file }))).design);
const ROWS = ['..KK..', '.KKKK.', 'KKKKKK', 'KKKKKK', '.KKKK.', '..KK..'];
function drawnCompanion(id, { dropped = [], name = 'Pebble' } = {}) {
  let source = drawing(ROWS, { colors: { K: '#3366cc' }, eyes: marked([2, 1, 2, 1], [3, 1, 3, 1]) });
  for (const [n, as] of [[1, 'idle'], [2, 'idle'], [3, 'sleep']]) source = given(source, animated(source, as, n, { id: madeId(700 + n) }));
  const dance = animated(source, 'idle', 4, { id: madeId(704) });
  source = given(source, { ...dance, play: asDance(dance.play) });
  const picks = Object.fromEntries(Object.entries(source.picks).map(([as, ids]) => [as, Array.isArray(ids) ? ids.filter(one => !dropped.includes(one)) : ids]));
  source = { ...source, picks };
  const { design } = build(source, { name });
  return { text: writeMade({ design: { ...design, id, name }, source }), design: { ...design, id, name } };
}
function sceneFile(whose, n, off) {
  const { off: before, ...scene } = madeUpScene(n).scene, text = writeScene({ for: whose, scene: { ...scene, id: madeId(n), name: 'Scene', ...(off && { off: true }) } });
  assert.equal(readKept(text, { id: madeId(n) }).kind, 'companion-scene', 'it can be read');
  return text;
}

test('a drawn animation is off where its switch or its own file says so, also of a companion that was deleted', async () => {
  const mine = madeId(1), gone = madeId(2), A = drawnCompanion(mine, { dropped: [madeId(702), madeId(704)] }), B = drawnCompanion(gone, { dropped: [madeId(701)] });
  const hop = writeAnimation({ for: 'bit', ...madeOf(ours.bit, 'hop', 'idle', { n: 810 }) });
  const it = app({ 'companion.bit': does({ [`bit.${madeId(810)}`]: false }), [`companion.${mine}`]: does({ [`${mine}.${madeId(701)}`]: false, pointer: true }), [`companion.${gone}`]: does({ think: false }) },
    { made: [A.text, hop, sceneFile('bit', 820, true), sceneFile('bit', 821, false)], deleted: [B.text, sceneFile('clawd', 822, true), sceneFile('bit', 823, true)] });
  assert.deepEqual(await it.start(), { ok: true, why: null, lost: [], left: [] });
  const now = modesIn(it.kept).of, play = n => `play:${madeId(n)}`, scene = n => `play:scene-${madeId(n)}`;
  same(now.bit, inAll({ [play(810)]: false, [scene(820)]: false, [scene(823)]: false }));
  same(now.clawd, inAll({ [scene(822)]: false }));
  for (const mode of MODES) for (const n of [701, 702, 704]) assert.equal(now[mine][mode][play(n)], false, `${n}, ${mode}`);
  for (const mode of MODES) assert.ok(!(play(703) in now[mine][mode]), 'which one it sleeps with is no tick');
  same(now[gone], inAll({ 'does:think': false, [play(701)]: false }));
});

test('an animation with things in it that somebody switched on is on, though its own file has it off: that only says how it starts', async () => {
  const files = [[830, true], [831, true], [832, false]], key = n => `bit.scene-${madeId(n)}`, name = n => `play:scene-${madeId(n)}`;
  const it = app({ 'companion.bit': does({ [key(830)]: true, [key(831)]: false, [key(832)]: false }) }, { made: files.map(([n, off]) => sceneFile('bit', n, off)) });
  assert.equal((await it.start()).ok, true);
  const { bit } = modesIn(it.kept).of;
  for (const mode of LOUDER) assert.deepEqual([830, 831, 832].map(n => bit[mode][name(n)]), [true, false, false], mode);
  for (const mode of ['ambient', 'relaxed']) assert.deepEqual([830, 831, 832].map(n => bit[mode][name(n)] ?? null), [null, false, false], mode);
});

test('a switch of somebody\'s own counts more than what a file says, whatever the animation is for and whoever it is for', () => {
  const bit = { ...drawnBit, id: 'bit' }, mine = { ...drawnBit, id: madeId(1) }, plays = bit.plays.filter(({ as }) => isSwitched(as));
  assert.deepEqual(plays.map(({ as }) => as).sort(), ['dance', 'fight', 'idle', 'travel']);
  for (const design of [mine, bit]) for (const { id: play, as } of [...plays, { id: `scene-${madeId(850)}`, as: 'scene' }]) for (const key of [play, `${design.id}.${play}`]) for (const inFile of [true, false]) for (const is of [true, false, null]) {
    const taken = takenOver({ [`companion.${design.id}`]: does(is === null ? {} : { [key]: is }) }, { designs: { [design.id]: design }, drawn: { [design.id]: { [play]: inFile } } }), got = of(taken, design.id);
    const wanted = is === null ? (inFile ? null : false) : is;
    for (const mode of LOUDER) assert.equal(got[mode]?.[`play:${play}`] ?? null, wanted, `${design.id} ${as} ${key}: its file ${inFile}, its switch ${is}, ${mode}`);
    if (wanted === false) same(got, inAll({ [`play:${play}`]: false }));
  }
});

test('an animation that isn\'t picked in its drawing never came, whatever its switch says; one that is and doesn\'t fit now keeps its switch', async () => {
  const mine = madeId(1), key = n => `${mine}.${madeId(n)}`, all = drawnCompanion(mine, { dropped: [madeId(702), madeId(704)] }), { source } = readKept(all.text, { id: mine, source: true });
  // (The same drawing, whose design was built while 701 didn't fit it.)
  const rests = writeMade({ design: { ...build({ ...source, plays: source.plays.filter(({ id }) => id !== madeId(701)), picks: { ...source.picks, idle: source.picks.idle.filter(id => id !== madeId(701)) } }, { name: 'Pebble' }).design, id: mine, name: 'Pebble' }, source });
  const read = readKept(rests, { id: mine, source: true });
  assert.ok(read.design && !read.design.plays?.some(({ id }) => id === madeId(701)) && read.source.picks.idle.includes(madeId(701)), 'picked, and not in the design');
  for (const text of [all.text, rests]) for (const where of ['made', 'deleted']) {
    const it = app({ [`companion.${mine}`]: does({ [key(701)]: true, [key(702)]: true, [key(704)]: true }) }, { [where]: [text] });
    assert.equal((await it.start()).ok, true);
    const got = modesIn(it.kept).of[mine];
    for (const mode of MODES) assert.deepEqual([702, 704].map(n => got[mode][`play:${madeId(n)}`]), [false, false], mode);
    for (const mode of LOUDER) assert.equal(got[mode][`play:${madeId(701)}`], true, `${where}, ${mode}`);
  }
});

// ---------- many made-up stores ----------
const made = Array.from({ length: 50 }, (_, i) => {
  const from = Object.values(ours)[i * 3], { idle = [], travel = [], attack } = from.moves ?? {};
  return { ...plain(), id: madeId(9000 + i), moves: { idle, travel, ...(attack && { attack }), ...(i % 3 === 0 && { no: ['hook'] }) }, ...(i % 4 === 0 && { does: { pointer: true } }) };
});
const everybody = [...Object.values(ours).filter(({ id }) => id !== 'bit'), { ...drawnBit, id: 'bit' }, ...skins, ...made];
const switchesOf = design => [...actionsFor(design), ...attackMoves(design)].map(({ id }) => id).filter(hasSwitch);

// A store somebody could have, and things in it that nobody should.
function byChance(seed, { most = 8 } = {}) {
  const random = randomFrom(seed * 2654435761 >>> 0), one = list => list[Math.floor(random() * list.length)], chance = p => random() < p, old = {}, designs = {}, drawn = {};
  const odd = () => one([true, false, false, 'off', null, 1, {}, []]), ODD_IDS = ['nap', 'basketball.throw', 'gone', 'attack.gone.hit', 'attack.hoplite.thrust', 'jetpack', 'peekaboo', `bit.${madeId(3)}`, `scene-${madeId(4)}`, 'constructor', '__proto__', '', 'ü 💥', 'a:b', 'does:think'];
  if (chance(0.7)) old.events = chance(0.05) ? '{' : JSON.stringify(Object.fromEntries([...Object.keys(EVENTS), 'snow', 'later'].filter(() => chance(0.4)).map(event => [event, chance(0.9) ? chance(0.5) : odd()])));
  if (chance(0.5)) old.weather = one(['snow', 'off', '', 'rain']);
  if (chance(0.5)) old['weather.calm'] = one(['snow', 'off', '']);
  if (chance(0.5)) old['pointer.calm'] = one(['on', 'off', '']);
  for (let n = Math.floor(random() * most); n > 0; n--) {
    const design = one(everybody), all = switchesOf(design), some = {};
    for (const id of all) if (chance(chance(0.1) ? 1 : 0.15)) some[id] = chance(0.95) ? chance(0.4) : odd();
    for (const id of [...ODD_IDS, `${design.id}.scene-${madeId(4)}`, `${design.id}.${madeId(5)}`]) if (chance(0.08)) Object.defineProperty(some, id, { value: odd(), enumerable: true });
    designs[design.id] = chance(0.85) ? design : null;
    old[`companion.${design.id}`] = chance(0.03) ? 'bad' : JSON.stringify({ skin: 'gold', activity: one([null, 'calm']), does: some, plays: {} });
    if (chance(0.3)) drawn[design.id] = Object.fromEntries([3, 4, 5].map(k => [chance(0.5) ? madeId(k) : `scene-${madeId(k)}`, one([true, false, false, 'picked'])]));
  }
  for (const key of ['modes.wild', 'modes.ambient', 'modes.of.bit', 'modes.all']) if (chance(0.1)) old[key] = one(['{"on":{"fights":true,"snow":true},"wild":{"does:think":true}}', '{"on":1}', 'bad', '{}']);
  return { old, known: { designs, drawn } };
}
const parse = text => { try { return JSON.parse(text) ?? {}; } catch { return {}; } };

// What was off for somebody, said by the rules of before: by its own switches as the runtime keeps them, and for everyone.
function check({ old, known }, taken, about) {
  const saved = modesIn({ ...old, ...taken.now }), events = parse(old.events), tick = (id, mode, name) => saved.of[id]?.[mode]?.[name];
  const switched = mode => saved[mode]?.on ?? {};
  for (const event of Object.keys(EVENTS)) for (const mode of MODES) if (events[event] === false) assert.equal(switched(mode)[event], false, `${about}: ${event} in ${mode}`);
  if (events.evil === true) for (const mode of LOUDER) assert.equal(switched(mode).evil, true, about);
  for (const mode of MODES) {
    const word = mode === 'ambient' ? old['weather.calm'] || (old.weather === 'snow' ? '' : old.weather) : old.weather;
    if (word) assert.equal(switched(mode).snow, word === 'snow', `${about}: snow in ${mode}`);
  }
  for (const [id, design] of Object.entries(known.designs)) {
    if (!design && !everybody.some(one => one.id === id)) continue;       // (nobody knows what it could do)
    const chosen = Object.entries(parse(old[`companion.${id}`]).does ?? {}).filter(([, is]) => typeof is === 'boolean'), its = design ?? everybody.find(one => one.id === id), all = new Map(chosen);
    const isOnByHand = one => [one, `${id}.${one}`].some(key => all.get(key) === true) && ![one, `${id}.${one}`].some(key => all.get(key) === false);
    // (In a drawing of somebody's own it comes only while it is picked there. One with things in it has a file of its own.)
    const neverCame = (one, is) => !!design && id.startsWith('my-') && one.startsWith('my-') && is !== 'picked' && !design.plays?.some(play => play.id === one), files = Object.entries(known.drawn[id] ?? {});
    const before = { design: its, does: newSwitches({ design: its, chosen: { does: {} } }, Object.fromEntries(chosen)) }, drawnOff = files.filter(([one, is]) => neverCame(one, is) || (!is && !isOnByHand(one))).map(([one]) => `play:${one}`);
    for (const one of switchesOf(its)) {
      const name = nameOf(its, { id: one }), has = all.get(one);
      const isOff = has === false || (attackMoves(its).some(({ id: attack }) => attack === one) && canByDefault(its, one) && !can(before, one));
      if (isOff) for (const mode of MODES) assert.equal(tick(id, mode, name), false, `${about}: ${id} ${one} was off and isn't in ${mode}`);
      else if (has === true && !drawnOff.includes(name)) for (const mode of LOUDER) assert.equal(tick(id, mode, name), true, `${about}: ${id} ${one} was on and isn't in ${mode}`);
      else if (has === undefined && !drawnOff.includes(name)) for (const mode of MODES) assert.equal(tick(id, mode, name), modesIn(old).of[id]?.[mode]?.[name], `${about}: nobody chose ${id} ${one}`);
    }
    for (const [one] of files.filter(([one, is]) => isOnByHand(one) && !neverCame(one, is))) for (const mode of LOUDER) assert.equal(tick(id, mode, `play:${one}`), true, `${about}: ${id} ${one} was switched on`);
    for (const mode of MODES) for (const name of drawnOff) assert.equal(tick(id, mode, name), false, `${about}: ${id} ${name}`);
    // What nobody knows is there under its old name, or told.
    for (const [one, is] of chosen) if (!switchesOf(its).includes(one)) {
      const names = Object.keys(saved.of[id]?.wild ?? {});
      assert.ok(names.some(name => name === one || name.endsWith(`:${one}`) || name.endsWith(`:${one.split('.').slice(1).join('.')}`)) || taken.left.some(left => left.key === `companion.${id}` && left.name === one), `${about}: ${id} ${one}=${is} is nowhere`);
    }
  }
}
const frozen = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(frozen); } return value; };

test('over many made-up stores nothing that was off happens in any mode, and nothing anybody chose is lost', () => {
  let ticks = 0;
  for (let seed = 1; seed <= 600; seed++) {
    const store = byChance(seed), before = JSON.stringify(store.old), taken = takenOver(frozen(store.old), store.known);
    assert.equal(JSON.stringify(store.old), before);
    assert.deepEqual([taken.waits, taken.lost], [[], []], `${seed}`);
    check(store, taken, `store ${seed}`);
    for (const [key, text] of Object.entries(taken.now)) assert.ok(key.startsWith('modes.') && Buffer.byteLength(text) <= MOST && JSON.parse(text), key);
    assert.deepEqual(takenOver({ ...store.old, ...taken.now }, store.known).now, {}, `store ${seed}: worked out again it is the same`);
    ticks += Object.values(modesIn(taken.now).of).flatMap(all => Object.values(all).flatMap(Object.keys)).length;
  }
  assert.ok(ticks > 10000, `${ticks} ticks were looked at`);
});

test('a store as large as one gets: everybody, fifty made ones and five times as many that were deleted', async () => {
  const random = randomFrom(7), old = { events: '{"parties":false,"evil":true}', weather: 'off', 'weather.calm': 'snow', 'pointer.calm': 'on', activity: 'calm', language: 'de', mode: '{"mode":"lively"}', 'desktop.size': '4' }, designs = {};
  const gone = Array.from({ length: 250 }, (_, i) => madeId(20000 + i));
  for (const design of everybody) {
    designs[design.id] = design;
    old[`companion.${design.id}`] = does(Object.fromEntries(switchesOf(design).map(id => [id, random() < 0.3])));
    old[`mode.${design.id}`] = 'ambient';
  }
  for (const id of gone) old[`companion.${id}`] = does({ think: false, jetpack: true, peekaboo: false });
  const known = { designs: { ...designs, ...Object.fromEntries(gone.map(id => [id, null])) }, drawn: {} }, began = performance.now(), taken = takenOver(old, known), took = performance.now() - began;
  assert.deepEqual([taken.waits, taken.lost], [[], []]);
  check({ old, known }, taken, 'the large one');
  for (const id of gone) assert.deepEqual([of(taken, id).ambient, of(taken, id).wild], [{ 'does:think': false, 'idle:peekaboo': false }, { 'does:think': false, 'does:jetpack': true, 'idle:peekaboo': false }]);
  assert.ok(took < 3000, `${Math.round(took)} ms`);
  const it = app(old, { designs }), before = { ...old };
  assert.equal((await it.start()).ok, true);
  const { 'modes.taken': is, ...rest } = it.kept;
  assert.equal(is, '1');
  assert.deepEqual(Object.fromEntries(Object.entries(rest).filter(([key]) => !key.startsWith('modes.'))), before, 'what was there is as it was');
  assert.deepEqual(Object.fromEntries(Object.entries(rest).filter(([key]) => key.startsWith('modes.'))), taken.now);
});

// ---------- doing it, once ----------
const OLD = { events: '{"fights":false}', 'companion.bit': does({ think: false }) };
test('it happens once, in one step with the word that it has, and every setting it went by is looked at again', async () => {
  const it = app(OLD);
  assert.deepEqual(await it.start(), { ok: true, why: null, lost: [], left: [] });
  const [{ was, now, rev }] = it.asked;
  assert.equal(now['modes.taken'], '1');
  assert.deepEqual([rev, was.events, was['companion.bit'], was.weather, was['weather.calm'], was['pointer.calm'], was['companion.clawd'], was['modes.taken'], was['modes.of.bit']], [0, OLD.events, OLD['companion.bit'], null, null, null, null, null, null]);
  for (const key of Object.keys(now)) assert.ok(Object.hasOwn(was, key) && key.startsWith('modes.'), key);
  const after = { ...it.kept };
  assert.equal(await it.start(), null);
  assert.deepEqual([it.asked.length, it.kept], [1, after]);
  // After a Reset it doesn't come again, nor after a change of what was there before.
  it.kept['companion.bit'] = does({ think: false, hop: false });
  const reset = await it.modes.change({ was: { 'modes.of.bit': it.kept['modes.of.bit'] }, now: { 'modes.of.bit': null } });
  assert.equal(reset.ok, true);
  assert.equal(await it.start(), null);
  assert.ok(!('modes.of.bit' in it.kept));
});

test('a new install has nothing to take over, and it is written down all the same', async () => {
  const it = app({});
  assert.equal((await it.start()).ok, true);
  assert.deepEqual(it.kept, { 'modes.taken': '1' });
  const isNew = app({ ...OLD, 'modes.taken': '1' });
  assert.deepEqual([await isNew.start(), isNew.asked], [null, []]);
  assert.equal(await takeOver({ modes: {} }, {}), null, 'nor where nothing can be saved for the modes');
  assert.equal(await takeOver({}, {}), null);
});

test('changed meanwhile, it is read and worked out once more, and then it waits for the next start', async () => {
  let times = 0;
  const change = it => { if (times++ < 1) { it.kept.events = '{"bugs":false}'; it.store.apply('events', it.kept.events); } }, it = app(OLD, { between: change });
  assert.equal((await it.start()).ok, true);
  same(modesIn(it.kept).wild, { on: { bugs: false } }, 'by what is there now');
  const always = app(OLD, { between: one => { one.rev++; } }), before = { ...always.kept };
  assert.deepEqual(await always.start(), { ok: false, why: 'conflict', lost: [], left: [] });
  assert.deepEqual([always.asked.length, always.kept], [2, before]);
});

test('not saved, nothing is half done, and the next start does it', async () => {
  for (const why of ['full', 'failed']) {
    const it = app(OLD, { refuses: why }), before = { ...it.kept }, told = await it.start();
    assert.deepEqual([told.ok, told.why, it.kept, it.modes.saved().is], [false, why, before, {}], why);
    it.refuses = null;
    assert.equal((await it.start()).ok, true);
    assert.equal(it.kept['modes.taken'], '1');
  }
  const readonly = app(OLD, { refuses: 'readonly' }), before = { ...readonly.kept }, told = await readonly.start();
  assert.deepEqual([told.ok, told.why, readonly.kept], [true, 'readonly', before]);
  assert.equal(readonly.modes.saved().is['modes.taken'], '1', 'it counts until the app ends');
  readonly.is = {}; readonly.refuses = null;                       // (the app, started again)
  assert.equal((await readonly.start()).why, null);
});

test('an end between reading and writing leaves everything as it was', async () => {
  const it = app(OLD), before = { ...it.kept };
  let reached;
  const begun = new Promise(done => { reached = done; });
  const hangs = { modes: { saved: () => ({ is: {}, rev: 0 }), change: () => { reached(); return new Promise(() => {}); } }, settings: () => it.kept, made: undefined, deleted: undefined };
  takeOver(hangs, { inspect: { all: { bit: { design: ours.bit } } } });
  await begun;
  assert.deepEqual(it.kept, before);
  assert.equal((await it.start()).ok, true);
  same(modesIn(it.kept).of.bit, inAll({ 'does:think': false }));
});

test('as long as there is no list of what somebody made, or of what was deleted, nothing is taken over', async () => {
  for (const broken of [{ brokenList: true }, { brokenDeleted: true }]) {
    const it = app({ ...OLD, [`companion.${madeId(1)}`]: does({ think: false }) }, broken), before = { ...it.kept }, told = await it.start();
    assert.deepEqual([told.ok, told.why, told.error.message, it.asked, it.kept], [false, 'failed', 'no list', [], before]);
  }
});

test('while the app names only some of what was deleted, it is waited for: what one of the others has off in its own file would come back on', async () => {
  const it = app({ ...OLD }, { deleted: [sceneFile('bit', 824, false)], more: true }), before = { ...it.kept };
  assert.deepEqual(await it.start(), { ok: false, why: 'waits', waits: [], lost: [], left: [] });
  assert.deepEqual([it.asked, it.kept], [[], before]);
  it.more = false;
  assert.equal((await it.start()).ok, true);
});

test('whether the new form is in force has one answer, whatever became of it', async () => {
  const isInForce = it => modesCount(it.modes.saved().is, true);
  for (const [refuses, is] of [[null, true], ['readonly', true], ['full', false], ['failed', false]]) {
    const it = app(OLD, { refuses });
    assert.equal((await it.start()).ok, is, `${refuses}`);
    assert.equal(isInForce(it), is, `${refuses}`);
  }
  const conflict = app(OLD, { between: one => { one.rev++; } }), waits = app(OLD, { more: true }), before = app({ 'modes.taken': '1' });
  for (const it of [conflict, waits, before]) await it.start();
  assert.deepEqual([conflict, waits, before].map(isInForce), [false, false, true]);
});

test('one made companion that is damaged holds up nobody: its choices come along under the names they have', async () => {
  const id = madeId(1), A = drawnCompanion(id), it = app({ ...OLD, [`companion.${id}`]: does({ think: false, peekaboo: false, strange: false }) }, { deleted: [A.text.replace('"version":1', '"version":99')] });
  assert.equal((await it.start()).ok, true);
  same(modesIn(it.kept).of[id], inAll({ 'does:think': false, 'idle:peekaboo': false, strange: false }));
});

test('a tick is written the way the menu writes it', () => {
  const { now } = takenOver(OLD, { designs: ours });
  assert.equal(now['modes.of.bit'], MODES.reduce((text, mode) => withTick(text, mode, 'does:think', false), null));
});
