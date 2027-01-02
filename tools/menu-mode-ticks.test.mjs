// What a row of the menu shows in a mode, and what a press on it changes (ui/menu/mode-ticks.js), over many made-up cases: what is saved by
// chance, for companions of every kind, with everything above a tick on and off. What is right is asked of the engine's own answers
// (runtime/mode-questions.js) and of what the app has saved, never of the module itself.
//   node --test tools/menu-mode-ticks.test.mjs
import { MADE, OURS, PEOPLE, SKINS, madeId, menuWith, withDrawn } from './lib/mode-rows.mjs';     // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClosing } from '../desktop/app/closing.js';
import { setLessFlashing } from '../engine/less-flashing.js';
import { isSame } from '../ui/menu/history.js';
import { randomFrom } from '../preview/gallery/random.js';
const { MODE_EVENTS, MODE_SIZES, aboutName, namesFor } = await import('../engine/mode-names.js'), { modesIn, withTick } = await import('../engine/saved-modes.js');
const { EVERYONE, changeable, isChanged, listOf, press, pressEvent, pressSize, reset, rowIn, switchIn, tickOfRow } = await import('../ui/menu/mode-ticks.js');
const { movesOf } = await import('../ui/menu/pages/moves-list.js'), { t: words } = await import('../ui/strings.js');

const MODES = ['ambient', 'relaxed', 'lively', 'wild'], SWITCHES = [...MODE_EVENTS, ...MODE_SIZES], ids = Object.keys(PEOPLE);
const FOR_ALL = ['does:text', 'does:basketball'];
const named = new Map(ids.map(id => [id, namesFor(PEOPLE[id]).map(({ name }) => name)]));
const chance = seed => {
  const random = randomFrom(seed * 2654435761 >>> 0), one = list => list[Math.floor(random() * list.length)];
  return { random, one, some: (list, p) => list.filter(() => random() < p), bool: () => random() < 0.5, whole: n => Math.floor(random() * n) };
};
// What could be saved: switches, ticks for one and for all, each there or not, and now and then something nobody here knows.
function savedBy(seed) {
  const { random, some, bool } = chance(seed), is = {}, ticks = (names, p) => Object.fromEntries(MODES.map(mode => [mode, Object.fromEntries(some(names, p).map(name => [name, bool()]))]).filter(([, its]) => Object.keys(its).length));
  const put = (key, value) => { if (Object.keys(value).length) is[key] = JSON.stringify(value); };
  for (const mode of MODES) if (random() < 0.7) put(`modes.${mode}`, { on: Object.fromEntries(some(SWITCHES, 0.4).map(what => [what, bool()])), ...(random() < 0.3 && { its: { size: 3, snow: { balls: bool() } } }) });
  for (const id of ids) if (random() < 0.7) put(`modes.of.${id}`, { ...ticks(named.get(id), random() * 0.6), ...(random() < 0.1 && { 'own-evening': { 'idle:nobodyknows': true } }) });
  if (random() < 0.6) put('modes.all', ticks(FOR_ALL, 0.5));
  return is;
}
function case_(seed) {
  const { random, one } = chance(seed + 9e6);
  const it = menuWith({ saved: savedBy(seed), screen: one(MODES), own: Object.fromEntries(ids.filter(() => random() < 0.4).map(id => [id, one([...MODES, 'still'])])) });
  setLessFlashing(random() < 0.3);                       // (after that: a window that opens says itself how it stands)
  return it;
}
test.afterEach(() => setLessFlashing(false));
const screenFor = (it, id, mode) => (it.own[id] === mode ? it.does.modes.now().mode : mode);
const isOn = (it, mode, what) => it.runtime.inspect.modes()[mode].on[what];
const at = (seed, ...more) => `case ${seed}: ${more.join(', ')}`;
const rows = it => MODES.flatMap(mode => ids.flatMap(id => named.get(id).map(name => ({ mode, id, name }))));

// ---------- what a row shows ----------
test('a switch is on exactly where nothing stands against it, and what is ticked and can’t come has no switch', () => {
  const seen = {};
  for (let seed = 1; seed <= 120; seed++) {
    const it = case_(seed), { inspect } = it.runtime;
    for (const { mode, id, name } of rows(it)) {
      const row = rowIn(it.does, mode, { id, name }), tick = inspect.tickOf(id, name, mode), against = inspect.whyNot(id, name, { mode, screen: screenFor(it, id, mode) }), where = at(seed, mode, id, name);
      assert.notEqual(row.kind, 'none', where);
      assert.equal(row.on, against.length === 0, where);
      assert.equal(row.mark, tick.by === 'hand', where);
      const isOut = why => against.some(one => one.why === why), needsSize = name.startsWith('epic:') && isOut('size');
      assert.equal(row.kind, against.length && (needsSize || !(isOut('one') || isOut('size'))) ? 'off' : 'switch', where);
      assert.equal(row.off === null, row.kind === 'switch', where);
      const what = row.off?.what ?? (row.on ? 'on' : 'not ticked');
      seen[what] = (seen[what] ?? 0) + 1;
      // What is said to be off is off, and the first of them is said.
      if (what === 'event') assert.ok(row.off.events.length && row.off.events.every(event => !isOn(it, mode, event)) && row.off.event === row.off.events[0] && row.off.mode === mode, where);
      else if (what === 'row') assert.ok(row.off.name !== name && !inspect.tickOf(id, row.off.name, mode).on && isOn(it, mode, row.off.event) && row.off.events.every(event => !against.some(one => one.event === event && one.why !== 'row')), where);
      else if (row.off) assert.ok(!against.some(({ why }) => ['event', 'row'].includes(why)), where);
      if (['event', 'row'].includes(what)) assert.equal(row.off.event, against.find(({ why }) => ['event', 'row'].includes(why)).event, where);
      if (what === 'screenMode') assert.ok(it.own[id] === mode && row.off.mode === it.does.modes.now().mode && row.off.mode !== mode && !against.some(({ why }) => why === 'lessFlashing'), where);
      if (what === 'screenMode') assert.equal(row.off.name ? inspect.modes().all[row.off.mode][row.off.name] : isOn(it, row.off.mode, row.off.event ?? row.off.size), false, where);
      if (what === 'size') assert.ok(needsSize && row.off.mode === mode && !isOn(it, mode, row.off.size), where);
      if (row.off) assert.deepEqual(row.off.leadsTo, what === 'flashing' ? { page: 'settings', mode: null, focus: 'lessFlashing' } : what === 'row' ? { page: 'one', id, mode, focus: row.off.name }
        : { page: 'everyone', mode: row.off.mode, focus: row.off.name ? row.off.name : row.off.event ? `event:${row.off.event}` : `size:${row.off.size}` }, where);
    }
  }
  for (const what of ['on', 'not ticked', 'event', 'row', 'size', 'flashing', 'screenMode']) assert.ok(seen[what] > 20, `${what}: ${seen[what]}`);
});

test('every event and size on and off, one companion at a time: no switch is on with something above it off', () => {
  for (const id of ['ares', 'bit', 'recycle-bin']) {
    for (let on = 0; on < 2 ** SWITCHES.length; on += 7) {
      const it = menuWith({ designs: { [id]: PEOPLE[id] }, saved: { 'modes.relaxed': JSON.stringify({ on: Object.fromEntries(SWITCHES.map((what, i) => [what, !!(on >> i & 1)])) }) } });
      for (const name of named.get(id)) {
        const { size, events, bySize } = aboutName(PEOPLE[id], name), row = rowIn(it.does, 'relaxed', { id, name }), isHere = what => isOn(it, 'relaxed', what), where = `${id}, ${name}, ${on.toString(2)}`;
        const isBy = it.runtime.inspect.tickOf(id, name, 'relaxed').by === 'size';
        if (!bySize || name.startsWith('epic:')) assert.ok(!row.on || events.some(isHere), where);
        if (bySize && isBy) assert.equal(name.startsWith('epic:') ? row.kind === 'off' && (row.off.what === 'size' || !isHere('fights')) : row.kind === 'switch' && !row.on, !isHere(size) || (name.startsWith('epic:') && !isHere('fights')), where);
      }
    }
  }
});

test('following what is off, and switching it on there, ends at a switch that is on', async () => {
  for (let seed = 1; seed <= 25; seed++) {
    const it = case_(seed), { one } = chance(seed), off = rows(it).filter(row => rowIn(it.does, row.mode, row).kind === 'off');
    for (let n = 0; n < 4 && off.length; n++) {
      const { mode, id, name } = one(off), where = at(seed, mode, id, name), was = [it.does.modes.now().mode, it.own[id]];
      let row = rowIn(it.does, mode, { id, name });
      for (let steps = 0; !row.on; steps++) {
        assert.ok(steps < 7, where);
        // (A last resort that somebody had switched off as well: with its size on again it is a switch, and ticked the next thing can show.)
        if (row.kind === 'switch') {
          assert.ok(name.startsWith('epic:') && row.mark, where);
          await press(it.does, id, mode, { name }, true);
          row = rowIn(it.does, mode, { id, name });
          assert.ok(row.on || row.kind === 'off', where);
          continue;
        }
        const { page, id: whose, mode: shown, focus } = row.off.leadsTo, [kind, what] = focus.split(':');
        if (page === 'settings') setLessFlashing(false);
        else if (kind === 'does') assert.equal(await press(it.does, page === 'one' ? whose : EVERYONE, shown, { name: focus }, true), true, where);
        else assert.equal(await (kind === 'event' ? pressEvent : pressSize)(it.does, shown, { name: what }, true), true, where);
        const next = rowIn(it.does, mode, { id, name });
        assert.notDeepEqual(next.off, row.off, where);
        row = next;
      }
      assert.deepEqual([row.kind, row.on], ['switch', true], where);
      assert.deepEqual([it.does.modes.now().mode, it.own[id]], was);
    }
  }
});

test('what has no tick, what it can’t do and what is still loading are told apart, and none of them is a switch', () => {
  const it = menuWith({ ready: id => id !== 'cat' }), kind = (id, name) => { const { kind, why, on, off } = rowIn(it.does, 'lively', { id, name }); return [kind, why, on, off]; };
  assert.deepEqual(kind('bit', null), ['none', 'noTick', false, null]);
  assert.deepEqual(kind('bit', 'travel:chariot'), ['none', 'cannot', false, null]);
  assert.deepEqual(kind('bit', 'attack:hoplite.thrust'), ['none', 'cannot', false, null]);
  assert.deepEqual(kind('nobody', 'does:text'), ['none', 'cannot', false, null]);
  assert.deepEqual(kind('cat', 'does:text'), ['none', 'loading', false, null]);
  // A drawn one that doesn't go with what it wears.
  const drawn = named.get('bit').find(name => name.startsWith('play:')), { plays } = it.all.bit.design;
  const without = menuWith({ designs: { bit: { ...PEOPLE.bit, plays: plays.map(play => ({ ...play, notIn: ['original'] })) } } });
  without.all.bit.look = { ...without.all.bit.look, key: 'original' };
  const { why, kind: shown } = rowIn(without.does, 'lively', { id: 'bit', name: drawn });
  assert.deepEqual([shown, why], ['none', 'skin']);
});

test('a row for everyone says what is ticked for all, and who has it otherwise', () => {
  for (let seed = 1; seed <= 120; seed++) {
    const it = case_(seed), { inspect } = it.runtime;
    for (const mode of MODES) for (const name of FOR_ALL) {
      const row = rowIn(it.does, mode, { id: EVERYONE, name }), where = at(seed, mode, name), set = modesIn(it.saved()).all[mode]?.[name];
      assert.equal(row.kind, 'switch', where);
      assert.equal(row.mark, set !== undefined, where);
      const able = ids.map(id => ({ id, tick: inspect.tickOf(id, name, mode) })).filter(({ tick }) => tick);
      for (const { id, tick } of able) {
        if (tick.by !== 'hand') assert.equal(row.on, tick.on, where);
        assert.equal(row.except.includes(id), tick.on !== row.on, where);
      }
    }
  }
  const ball = { id: EVERYONE, name: 'does:basketball' }, seen = (...seen) => rowIn(menuWith({ seen }).does, 'lively', ball);
  assert.deepEqual([seen('cat').kind, seen('cat').off], ['off', { what: 'nobody', leadsTo: null }], 'a cat plays no basketball');
  assert.deepEqual([seen('cat', 'ares').kind, seen().kind], ['switch', 'switch'], 'with nobody there it can still be chosen');
  assert.equal(rowIn(menuWith({ ready: () => false }).does, 'lively', ball).why, 'loading');
});

test('the rows of the events and the sizes: Epic needs Fights and is left out with less flashing, and what nobody has has no switch', async () => {
  const one = id => menuWith({ designs: { [id]: OURS[id] } }), ares = one('ares'), bit = one('bit'), off = (it, mode, what) => { const { kind, on, off } = switchIn(it.does, mode, what); return off?.what ?? (kind === 'switch' && on); };
  assert.deepEqual(MODE_SIZES.map(size => off(ares, 'lively', size)), [true, true, true, true]);
  assert.equal(off(bit, 'lively', 'epic'), 'nobody');
  assert.equal(off(bit, 'ambient', 'epic'), 'nobody', 'also where it is off');
  const peaceful = menuWith({ designs: { bit: OURS.bit }, saved: { 'modes.lively': JSON.stringify({ on: { fights: false } }) } });
  assert.equal(off(peaceful, 'lively', 'epic'), 'nobody', 'and with Fights off: switching them on would bring nothing');
  assert.equal(off(menuWith({ designs: { bit: OURS.bit }, seen: [] }), 'lively', 'epic'), true, 'with nobody there every size can be chosen');
  assert.equal(off(bit, 'lively', 'snow'), true);
  assert.equal(off(ares, 'ambient', 'epic'), false, 'off itself it is a switch');
  await pressSize(ares.does, 'ambient', { name: 'epic' }, true);
  assert.deepEqual(switchIn(ares.does, 'ambient', 'epic').off, { what: 'event', mode: 'ambient', event: 'fights', events: ['fights'], leadsTo: { page: 'everyone', mode: 'ambient', focus: 'event:fights' } });
  await pressEvent(ares.does, 'ambient', { name: 'fights' }, true);
  assert.deepEqual([off(ares, 'ambient', 'epic'), switchIn(ares.does, 'ambient', 'epic').mark, switchIn(ares.does, 'lively', 'epic').mark], [true, true, false]);
  setLessFlashing(true);
  assert.equal(off(ares, 'ambient', 'epic'), 'flashing');
  for (let seed = 1; seed <= 60; seed++) {
    const it = case_(seed);
    for (const mode of MODES) for (const what of SWITCHES) {
      const row = switchIn(it.does, mode, what);
      if (row.kind === 'switch') assert.equal(row.on, isOn(it, mode, what), at(seed, mode, what)); else assert.ok(what === 'epic' && !row.on, at(seed, mode, what));
      assert.equal(row.mark, modesIn(it.saved())[mode]?.on?.[what] !== undefined, at(seed, mode, what));
    }
  }
});

// ---------- what a press changes ----------
test('after a press the row shows what was pressed, or what stands above it; nothing else is another, and Undo puts all of it back to the letter', async () => {
  let kept = 0;
  const attacks = named.get('ares').filter(name => name.startsWith('attack:'));
  for (let seed = 1; seed <= 60; seed++) {
    const it = case_(seed), { one } = chance(seed + 77);
    // (Every third one is about few attacks that are left.)
    if (seed % 3 === 0) it.app.elsewhere('modes.of.ares', JSON.stringify(Object.fromEntries(MODES.map(mode => [mode, Object.fromEntries(attacks.map((name, i) => [name, i % attacks.length === seed % attacks.length]))]))));
    for (let n = 0; n < 8; n++) {
      const mode = one(MODES), id = seed % 3 ? one(ids) : 'ares', name = one(seed % 3 ? named.get(id) : n % 2 ? attacks : [attacks[seed % attacks.length]]), was = rowIn(it.does, mode, { id, name }), to = was.kind === 'switch' ? !was.on : one([true, false]), where = at(seed, n, mode, id, name, to);
      const before = structuredClone(it.saved()), all = () => rows(it).map(row => { const { kind, on } = rowIn(it.does, row.mode, row); return `${row.mode} ${row.id} ${row.name} ${kind} ${on}`; }), others = all();
      const keeps = !to && it.runtime.inspect.keepsOne(id, mode, name).length > 0, asked = it.app.asked.length;
      // What another row goes by besides itself: a companion's own row for an event, and the first attack, which comes only while none is ticked.
      const { tickOf, whyNot } = it.runtime.inspect, hangs = () => rows(it).filter(row => row.mode === mode && row.id === id && (whyNot(id, row.name, { mode, screen: screenFor(it, id, mode) }).some(one => one.why === 'row' && one.event && aboutName(it.all[id].design, name).events.includes(one.event))
        || (name.startsWith('attack:') && /^(attack|play):/.test(row.name) && !tickOf(id, row.name, mode).on))).map(row => `${row.mode} ${row.id} ${row.name} `), hung = hangs();
      assert.equal(await press(it.does, id, mode, { name }, to), !keeps, where);
      const row = rowIn(it.does, mode, { id, name });
      if (keeps) {
        kept++;
        assert.deepEqual([it.saved(), it.app.asked.length, row], [before, asked, was], where);
        assert.equal(it.said.pop(), words('moves.keepOne'));
        continue;
      }
      assert.ok(row.kind === 'off' ? to || name.startsWith('epic:') : row.on === to, where);
      assert.equal(row.mark, true, where);
      assert.equal(JSON.parse(it.saved()[`modes.of.${id}`])[mode][name], to, where);
      assert.deepEqual(Object.keys({ ...before, ...it.saved() }).filter(key => before[key] !== it.saved()[key] && key !== `modes.of.${id}`), [], where);
      const free = [`${mode} ${id} ${name} `, ...hung, ...hangs()];
      assert.deepEqual(all().filter((one, i) => one !== others[i] && !free.some(begin => one.startsWith(begin))), [], where);
      if (it.app.asked.length > asked) {
        assert.equal(it.app.asked.at(-1).of, mode === 'wild' ? 'wild' : null, where);
        const after = structuredClone(it.saved());
        assert.ok((await it.history.undo())?.includes(': '), where);
        assert.deepEqual(it.saved(), before, where);
        await it.history.redo();
        assert.deepEqual(it.saved(), after, where);
      }
    }
    assert.deepEqual([it.said, it.problems], [[], []]);
  }
  assert.ok(kept > 3, `${kept} were the last of their kind`);
});

test('the last attack for Fights and the last one for Bugs stay, also while the event is off', async () => {
  const attacks = namesFor(OURS.ares).filter(({ name }) => name.startsWith('attack:')), off = (...names) => JSON.stringify({ relaxed: Object.fromEntries(names.map(name => [name, false])) });
  const both = attacks.filter(({ events }) => events.length === 2).map(({ name }) => name), all = attacks.map(({ name }) => name);
  assert.ok(both.length > 2);
  const it = menuWith({ saved: { 'modes.of.ares': off(...all.filter(name => name !== both[0])) } }), row = name => rowIn(it.does, 'relaxed', { id: 'ares', name });
  assert.equal(row(both[0]).kind, 'off', 'neither Fights nor Bugs are on in Relaxed');
  assert.equal(await press(it.does, 'ares', 'relaxed', { name: both[0] }, false), false);
  await pressEvent(it.does, 'relaxed', { name: 'bugs' }, true);
  assert.deepEqual([row(both[0]).on, row(both[0]).keeps], [true, ['fights', 'bugs']]);
  await press(it.does, 'ares', 'relaxed', { name: both[1] }, true);
  assert.deepEqual([row(both[0]).keeps, row(both[1]).keeps], [[], []]);
  assert.equal(await press(it.does, 'ares', 'relaxed', { name: both[0] }, false), true);
  assert.deepEqual([row(both[0]).on, row(both[1]).on], [false, true]);

  // Each of the two is counted by itself: of a player's attacks most are only for duels.
  const its = namesFor(PEOPLE['skin-keeper']).filter(({ name }) => name.startsWith('attack:')), forDuels = its.find(({ events }) => events.length === 1).name, forBoth = its.find(({ events }) => events.length === 2).name;
  const player = menuWith({ saved: { 'modes.of.skin-keeper': off(...its.map(({ name }) => name).filter(name => name !== forDuels && name !== forBoth)) } }), keeps = name => rowIn(player.does, 'relaxed', { id: 'skin-keeper', name }).keeps;
  await pressEvent(player.does, 'relaxed', { name: 'fights' }, true);
  await pressEvent(player.does, 'relaxed', { name: 'bugs' }, true);
  assert.deepEqual([keeps(forDuels), keeps(forBoth)], [[], ['bugs']]);
  await press(player.does, 'skin-keeper', 'relaxed', { name: forDuels }, false);
  assert.deepEqual(keeps(forBoth), ['fights', 'bugs']);
});

test('one tick for everybody, also for who comes later; each one’s own goes over it, and nobody’s is touched', async () => {
  const mine = '{"lively":{"does:text":true}}', it = menuWith({ saved: { 'modes.of.cat': mine } }), on = id => rowIn(it.does, 'lively', { id, name: 'does:text' }).on;
  assert.equal(await press(it.does, EVERYONE, 'lively', { name: 'does:text' }, false), true);
  assert.deepEqual(it.saved(), { 'modes.of.cat': mine, 'modes.all': '{"lively":{"does:text":false}}' });
  assert.deepEqual([on('bit'), on('cat'), rowIn(it.does, 'lively', { id: EVERYONE, name: 'does:text' }).except], [false, true, ['cat']]);
  assert.equal(await it.history.undo(), 'Sits on text');
  assert.deepEqual(it.saved(), { 'modes.of.cat': mine });
});

test('what was set stays written, also when it is what the mode has anyway; the same again is no step', async () => {
  const it = menuWith();
  assert.deepEqual([switchIn(it.does, 'lively', 'fights').on, isChanged(it.does, 'lively')], [true, false]);
  await pressEvent(it.does, 'lively', { name: 'fights', label: 'Fights' }, true);
  assert.deepEqual([it.saved(), isChanged(it.does, 'lively'), isChanged(it.does, 'wild'), it.app.asked[0].of], [{ 'modes.lively': '{"on":{"fights":true}}' }, true, false, null]);
  assert.equal(await pressEvent(it.does, 'lively', { name: 'fights', label: 'Fights' }, true), true);
  assert.equal(it.app.asked.length, 1);
  assert.deepEqual([await it.history.undo(), await it.history.undo(), it.saved()], ['Lively: Fights', null, {}]);
  await pressSize(it.does, 'wild', { name: 'calm' }, false);
  assert.equal(it.app.asked.at(-1).of, 'wild');
  await it.history.undo();
  assert.equal(it.app.asked.at(-1).of, 'wild', 'its Undo changes it, too');
});

// ---------- a mode as it came ----------
test('a reset gives the mode as it came and leaves the others alone, and its Undo gives what was there to the letter', async () => {
  const given = menuWith();
  for (let seed = 1; seed <= 80; seed++) {
    const it = case_(seed), { one } = chance(seed), mode = one(MODES), before = structuredClone(it.saved()), others = MODES.filter(other => other !== mode), from = it.app.asked.length;
    const all = (menu, modes) => modes.flatMap(mode => [...SWITCHES.map(what => isOn(menu, mode, what)), ...ids.flatMap(id => named.get(id).map(name => menu.runtime.inspect.tickOf(id, name, mode).on))]);
    const were = all(it, others), had = isChanged(it.does, mode);
    assert.equal(await reset(it.does, mode, 'As it came'), true);
    assert.deepEqual([isChanged(it.does, mode), all(it, [mode]), all(it, others)], [false, all(given, [mode]), were], at(seed, mode));
    assert.ok(Object.entries(it.saved()).every(([key, text]) => key !== `modes.${mode}` && (!/^modes\.(of\.|all$)/.test(key) || !Object.hasOwn(JSON.parse(text), mode))), at(seed, mode));
    assert.equal(it.app.asked.length - from, had ? 1 : 0, at(seed, mode));
    assert.equal(await it.history.undo(), had ? 'As it came' : null);
    assert.deepEqual(it.saved(), before, at(seed, mode));
  }
});

test('a reset also takes a mode’s text that can’t be read, and leaves those of companions that can’t', async () => {
  const broken = { 'modes.wild': '{"on":', 'modes.of.bit': 'no', 'modes.of.cat': '{"wild":7,"own-x":{"a":[1]}}', 'modes.own-x': '{"on":{"fights":true}}' }, it = menuWith({ saved: broken });
  assert.equal(isChanged(it.does, 'wild'), true);
  assert.equal(await reset(it.does, 'wild', 'Reset'), true);
  assert.deepEqual(it.saved(), { 'modes.of.bit': 'no', 'modes.of.cat': '{"own-x":{"a":[1]}}', 'modes.own-x': '{"on":{"fights":true}}' });
  await it.history.undo();
  assert.deepEqual(it.saved(), broken);
  assert.equal(await press(it.does, 'bit', 'wild', { name: 'does:text' }, false), false, 'nobody writes over what can’t be read');
  assert.deepEqual([it.saved(), it.said], [broken, [words('made.no.failed')]]);
});

// ---------- one after the other ----------
// Presses, resets, Undo and Redo by chance, as somebody quick would do them, and what the app answers to each of its requests.
function planned(seed, n = 20) {
  const { random, one, bool } = chance(seed + 5e5), id = one(['ares', 'bit']), names = [one(named.get(id)), one(named.get(id)), one(named.get(id)), ...FOR_ALL];
  return { plans: Array.from({ length: 200 }, () => (random() < 0.3 ? one(['full', 'failed', 'throws']) : random() < 0.1 ? 'readonly' : null)), does: Array.from({ length: n }, () => {
    const mode = one(MODES.slice(2)), name = one(names), what = one(['fights', 'epic', 'calm']), to = bool(), kind = random();
    if (kind < 0.5) return it => press(it.does, FOR_ALL.includes(name) && random() < 2 ? EVERYONE : id, mode, { name }, to);
    if (kind < 0.65) return it => pressEvent(it.does, mode, { name: what }, to);
    if (kind < 0.72) return it => reset(it.does, mode, 'Reset');
    return kind < 0.9 ? it => it.history.undo() : it => it.history.redo();
  }) };
}
test('twenty presses in any order, with refusals in between, end in the same as one after the other', async () => {
  const answers = new Set();
  for (let seed = 1; seed <= 60; seed++) {
    const { random } = chance(seed), begin = slow => { const it = menuWith({ saved: seed % 2 ? savedBy(seed) : {}, slow }); return it; };
    const quick = begin(() => Math.floor(random() * 3)), slowly = begin(() => 0), { does, plans } = planned(seed);
    quick.app.plans.push(...plans); slowly.app.plans.push(...plans);
    const at_once = await Promise.all(does.map(one => one(quick))), by_one = [];
    for (const one of does) by_one.push(await one(slowly));
    for (const one of at_once) answers.add(typeof one === 'string' ? 'a name' : one);
    assert.deepEqual(at_once, by_one, `case ${seed}`);
    assert.deepEqual(quick.saved(), slowly.saved(), `case ${seed}`);
    assert.deepEqual(quick.app.asked, slowly.app.asked, `case ${seed}`);
    assert.deepEqual(quick.said, slowly.said, `case ${seed}`);
    assert.equal(quick.history.isBusy(), false);
    quick.app.plans.length = slowly.app.plans.length = 0;
    // All the way back, and all the way there again.
    for (const way of ['undo', 'redo']) for (let back; (back = await quick.history[way]()) !== null;) assert.equal(back, await slowly.history[way](), `case ${seed}`);
    assert.deepEqual(quick.saved(), slowly.saved(), `case ${seed}`);
  }
  assert.deepEqual([...answers].map(String).sort(), ['a name', 'false', 'null', 'true']);
});

test('a press right after a Redo is the newer one of the two', async () => {
  const it = menuWith(), fights = to => pressEvent(it.does, 'lively', { name: 'fights', label: `Fights ${to}` }, to), bugs = () => pressEvent(it.does, 'lively', { name: 'bugs', label: 'Bugs' }, false);
  await fights(false);
  const all = [it.history.undo(), it.history.redo(), fights(true), bugs(), it.history.undo()];
  assert.deepEqual(await Promise.all(all), ['Lively: Fights false', 'Lively: Fights false', true, true, 'Lively: Bugs']);
  assert.deepEqual([await it.history.undo(), await it.history.undo(), await it.history.undo(), it.saved()], ['Lively: Fights true', 'Lively: Fights false', null, {}]);
});

test('all undone is what was there at the start, and all done again what was there at the end', async () => {
  for (let seed = 1; seed <= 40; seed++) {
    const it = menuWith({ saved: savedBy(seed) }), before = structuredClone(it.saved()), { does } = planned(seed);
    await Promise.all(does.map(one => one(it)));
    while (await it.history.redo() !== null);
    const after = structuredClone(it.saved());
    while (await it.history.undo() !== null);
    assert.deepEqual(it.saved(), before, `case ${seed}`);
    while (await it.history.redo() !== null);
    assert.deepEqual(it.saved(), after, `case ${seed}`);
  }
});

// ---------- refused, and changed by somebody else ----------
test('something else was saved meanwhile: worked out once more, and both are there; the second time it says so', async () => {
  const it = menuWith(), others = (n = 0) => it.app.elsewhere('modes.of.bit', withTick(it.app.is['modes.of.bit'] ?? null, 'lively', `idle:other${n}`, true));
  it.app.plans.push(others);
  assert.equal(await press(it.does, 'bit', 'lively', { name: 'does:text' }, false), true);
  assert.deepEqual([JSON.parse(it.saved()['modes.of.bit']), it.app.asked.length, it.said], [{ lively: { 'idle:other0': true, 'does:text': false } }, 2, []]);
  await it.history.undo();
  assert.deepEqual(JSON.parse(it.saved()['modes.of.bit']), { lively: { 'idle:other0': true } }, 'only its own name went back');
  it.app.plans.push(() => others(1), () => others(2));
  assert.equal(await press(it.does, 'bit', 'lively', { name: 'does:text' }, false), false);
  assert.deepEqual([it.said, it.app.asked.length, rowIn(it.does, 'lively', { id: 'bit', name: 'does:text' }).on], [[words('made.no.failed')], 5, true]);
  // A reset goes by everything there is: whatever else was saved, it is worked out again, with that in it.
  it.app.plans.push(() => it.app.elsewhere('modes.of.cat', '{"lively":{"does:text":true},"wild":{"does:text":true}}'));
  assert.equal(await reset(it.does, 'lively', 'Reset'), true);
  assert.deepEqual(it.saved(), { 'modes.of.cat': '{"wild":{"does:text":true}}' });
});

test('every refusal is said, leaves all as it was and makes no step; what counts only until the app ends counts', async () => {
  const it = menuWith({ saved: { 'modes.of.bit': '{"lively":{"does:text":false}}' } }), before = it.saved(), name = 'does:text';
  for (const plan of ['full', 'failed', 'throws']) {
    it.app.plans.push(plan);
    assert.equal(await press(it.does, 'bit', 'lively', { name }, true), false, plan);
    assert.deepEqual([it.saved(), rowIn(it.does, 'lively', { id: 'bit', name }).on, it.said.splice(0)], [before, false, [words('made.no.failed')]], plan);
  }
  assert.deepEqual([it.app.asked.length, await it.history.undo()], [3, null]);
  it.app.plans.push('readonly');
  assert.equal(await press(it.does, 'bit', 'lively', { name }, true), true);
  assert.equal(rowIn(it.does, 'lively', { id: 'bit', name }).on, true);
  // Undo and Redo ask once, and the step stays for another try.
  it.app.plans.push('full');
  assert.equal(await it.history.undo(), false);
  assert.equal(it.app.asked.length, 5);
  assert.equal(await it.history.undo(), 'Bit: Sits on text');
  assert.deepEqual(it.saved(), before);
  it.app.plans.push('failed');
  assert.equal(await it.history.redo(), false);
  assert.equal(await it.history.redo(), 'Bit: Sits on text');
});

test('a step is over once one of its names was changed by something newer, and only then', async () => {
  const saved = { 'modes.lively': '{"on":{"fights":false}, "its":{"size":3}}', 'modes.of.bit': '{"lively":{"does:text":false,"does:think":false}}' }, begin = async () => { const it = menuWith({ saved }); await reset(it.does, 'lively', 'Reset'); return it; };
  const touched = await begin();
  touched.app.elsewhere('modes.of.bit', '{"lively":{"does:think":true}}');
  assert.deepEqual([await touched.history.undo(), touched.saved()], [null, { 'modes.of.bit': '{"lively":{"does:think":true}}' }], 'nothing of it goes back');
  const beside = await begin();
  beside.app.elsewhere('modes.of.bit', '{"lively":{"does:lean":true}}');
  beside.app.elsewhere('modes.lively', '{"on":{"bugs":false}}');
  assert.equal(await beside.history.undo(), 'Reset');
  assert.deepEqual(Object.fromEntries(Object.entries(beside.saved()).map(([key, text]) => [key, JSON.parse(text)])), { 'modes.lively': { on: { bugs: false, fights: false }, its: { size: 3 } }, 'modes.of.bit': { lively: { 'does:lean': true, 'does:text': false, 'does:think': false } } });
  assert.equal(await beside.history.redo(), 'Reset');
  assert.deepEqual(beside.saved(), { 'modes.lively': '{"on":{"bugs":false}}', 'modes.of.bit': '{"lively":{"does:lean":true}}' });
  // Changed while the Undo was on its way: nothing is written over that.
  const late = await begin();
  late.app.plans.push(() => late.app.elsewhere('modes.of.bit', '{"lively":{"does:text":true}}'));
  assert.equal(await late.history.undo(), false);
  assert.deepEqual([late.app.asked.length, late.saved(), await late.history.undo()], [2, { 'modes.of.bit': '{"lively":{"does:text":true}}' }, null]);
});

test('a companion that is gone for a while keeps its step, and other settings have their Undo in between', async () => {
  const it = menuWith(), { bit } = it.all;
  let size = 4;
  const resize = to => it.does.change(`Size ${to}`, { keys: ['all size'], read: () => size, write: next => { size = next; } }, () => { size = to; });
  const first = press(it.does, 'bit', 'lively', { name: 'does:text' }, false);
  resize(5);
  await Promise.all([first, pressEvent(it.does, 'lively', { name: 'bugs', label: 'Bugs' }, false)]);
  assert.deepEqual([await it.history.undo(), await it.history.undo(), size], ['Lively: Bugs', 'Size 5', 4]);
  delete it.all.bit;
  assert.equal(await it.history.undo(), null);
  assert.equal(await press(it.does, 'bit', 'lively', { name: 'does:text' }, true), false);
  it.all.bit = bit;
  assert.equal(await it.history.undo(), 'Bit: Sits on text');
  assert.deepEqual(it.saved(), {});
});

test('a window that closes waits for what still has to wait for its turn', async () => {
  const it = menuWith({ slow: () => 2 }), names = ['does:text', 'does:think', 'does:lean'];
  for (const name of names) press(it.does, 'bit', 'lively', { name }, false);
  it.history.undo();
  assert.equal(it.history.isBusy(), true);
  await it.history.settled();
  assert.deepEqual([it.history.isBusy(), Object.keys(JSON.parse(it.saved()['modes.of.bit']).lively), it.app.asked.length], [false, names.slice(0, 2), 4]);
});

// ---------- one case each ----------
test('an Undo never puts back what can’t be read over something newer, and does where nothing is', async () => {
  for (const [key, text, newer] of [['modes.lively', '{"on":', '{"on":{"bugs":false}}'], ['modes.lively', '{"on":7}', '{"on":{"bugs":false}}'], ['modes.of.cat', '{"lively":7}', '{"lively":{"does:text":false}}'], ['modes.all', '{"lively":"x"}', '{"lively":{"does:text":false}}']]) {
    const begin = async () => { const it = menuWith({ saved: { [key]: text } }); assert.equal(await reset(it.does, 'lively', 'Reset'), true); assert.deepEqual(it.saved(), {}, text); return it; };
    const it = await begin();
    it.app.elsewhere(key, newer);
    assert.deepEqual([await it.history.undo(), it.saved()], [null, { [key]: newer }], `${text}: what another window chose stays`);
    it.app.elsewhere(key, null);
    assert.equal(await it.history.undo(), null, `${text}: that step is over`);
    // (What this menu itself changed in between goes back first, and then the whole of it can.)
    const own = await begin();
    await (key === 'modes.lively' ? pressEvent(own.does, 'lively', { name: 'bugs' }, false) : press(own.does, key === 'modes.all' ? EVERYONE : 'cat', 'lively', { name: 'does:text' }, false));
    assert.deepEqual(own.saved(), { [key]: newer });
    assert.ok(await own.history.undo());
    assert.deepEqual([await own.history.undo(), own.saved()], ['Reset', { [key]: text }]);
    assert.equal(await own.history.redo(), 'Reset');
    assert.ok(await own.history.redo());
    assert.deepEqual([own.saved(), await own.history.undo() !== null, await own.history.undo(), own.saved()], [{ [key]: newer }, true, 'Reset', { [key]: text }]);
  }
});

test('a press of another kind while a Redo of a mode is under way comes after it, and its Undo first', async () => {
  for (const waits of [false, true]) {
    const it = menuWith({ slow: () => 3 });
    let size = 4;
    const resize = to => it.does.change(`Size ${to}`, { keys: ['all size'], read: () => size, write: next => { size = next; } }, () => { size = to; });
    await pressEvent(it.does, 'lively', { name: 'fights', label: 'Fights' }, false);
    await it.history.undo();
    const redo = it.history.redo(), asked = it.app.asked.length;
    if (waits) while (it.app.asked.length === asked) await new Promise(setImmediate);
    resize(5);
    assert.equal(size, 5, 'what it sets is there at once');
    assert.equal(await redo, 'Lively: Fights', waits ? 'while it is saved' : 'before it begins');
    assert.deepEqual([it.saved(), size], [{ 'modes.lively': '{"on":{"fights":false}}' }, 5]);
    assert.deepEqual([await it.history.undo(), size, await it.history.undo(), it.saved(), await it.history.undo()], ['Size 5', 4, 'Lively: Fights', {}, null]);
    assert.deepEqual([await it.history.redo(), await it.history.redo(), size], ['Lively: Fights', 'Size 5', 5]);
  }
});

test('switching off one attack brings back none that somebody switched off, for Bugs as for Fights', async () => {
  const [munch, scratch, peel] = ['munch', 'scratch', 'peel'].map(one => named.get('raccoon').find(name => name.startsWith('attack:') && name.endsWith(one)));
  const it = menuWith({ saved: { 'modes.of.raccoon': JSON.stringify({ lively: { [munch]: true, [scratch]: false, [peel]: false } }) } }), shown = () => [munch, scratch, peel].map(name => rowIn(it.does, 'lively', { id: 'raccoon', name }).on);
  for (const name of [scratch, peel]) await press(it.does, 'raccoon', 'lively', { name }, false);
  await pressEvent(it.does, 'lively', { name: 'fights' }, false);
  assert.deepEqual(shown(), [true, false, false]);
  assert.deepEqual(JSON.parse(it.saved()['modes.of.raccoon']), { lively: { [munch]: true, [scratch]: false, [peel]: false } });
});

test('a window that closes stays when something that waited for its turn was refused, and says what', async () => {
  for (const [what, plans, says] of [['a press', [null, 'full'], 'Bit: Thinks'], ['an Undo', [null, null, null, 'failed'], 'Bit: Leans on walls'], ['nothing', [], null]]) {
    const answers = [], heard = [];
    let it;
    const closing = createClosing({ every: 5, read: 0, text: words, settled: () => it.host.settled(), notSaved: () => [], say: text => heard.push(text),
      menu: { finish: async () => { await it.history.settled(); }, unsaved: () => it.history.isBusy(), lock() {} }, answer: async ({ stay }) => { answers.push(stay); return stay ? 'closing' : null; } });
    it = menuWith({ slow: () => 2, track: closing.track });
    it.app.plans.push(...plans);
    for (const name of ['does:text', 'does:think', 'does:lean']) press(it.does, 'bit', 'lively', { name }, false);
    it.history.undo();
    await closing.close(1, 2000);
    assert.equal(answers[0], says !== null, what);
    assert.equal(heard.at(-1), says && `${says}: ${words('made.no.failed')} ${words('closing.again')}`, what);
    await new Promise(done => { setTimeout(done, 30); });
    assert.equal(heard.at(-1), says && `${says}: ${words('made.no.failed')} ${words('closing.again')}`, `${what}: it stays said`);
  }
});

test('a companion’s own row for an event that is off stands over what belongs to it, and is where that leads', async () => {
  const thrust = 'attack:hoplite.thrust', duel = 'does:fight.duel', bugs = 'does:pests', lead = name => ({ page: 'one', id: 'ares', mode: 'lively', focus: name });
  const it = menuWith({ saved: { 'modes.of.ares': JSON.stringify({ lively: { [duel]: false, [bugs]: false } }) } }), why = name => it.runtime.inspect.whyNot('ares', name, { mode: 'lively', screen: 'lively' }), row = name => rowIn(it.does, 'lively', { id: 'ares', name });
  assert.deepEqual(why(thrust), [{ why: 'row', event: 'fights', name: duel }, { why: 'row', event: 'bugs', name: bugs }]);
  assert.deepEqual([row(thrust).kind, row(thrust).on, row(thrust).off], ['off', false, { what: 'row', mode: 'lively', event: 'fights', events: ['fights', 'bugs'], name: duel, leadsTo: lead(duel) }]);
  assert.deepEqual([row(duel).kind, row(duel).on], ['switch', false], 'that one is a switch');
  assert.deepEqual(why('epic:wrath'), [{ why: 'row', event: 'fights', name: duel }]);
  await pressEvent(it.does, 'lively', { name: 'fights' }, false);
  assert.deepEqual([row(thrust).off.what, row(thrust).off.leadsTo.focus], ['event', 'event:fights'], 'the first of what stands against it');
  await pressEvent(it.does, 'lively', { name: 'fights' }, true);
  await press(it.does, 'ares', 'lively', { name: duel }, true);
  assert.deepEqual([row(thrust).on, why('epic:wrath')], [true, []]);
});

test('Snow goes by the screen’s mode too, and playing with the pointer by the companion’s own alone', () => {
  const it = menuWith({ screen: 'ambient', own: { ares: 'lively', capybara: 'lively' } }), ask = (id, name) => it.runtime.inspect.whyNot(id, name, { mode: 'lively', screen: 'ambient' });
  const snow = { why: 'screenMode', mode: 'ambient', event: 'snow' };
  assert.deepEqual(ask('ares', 'does:weather'), [snow]);
  assert.deepEqual(rowIn(it.does, 'lively', { id: 'ares', name: 'does:weather' }).off, { what: 'screenMode', mode: 'ambient', event: 'snow', leadsTo: { page: 'everyone', mode: 'ambient', focus: 'event:snow' } });
  for (const { name } of namesFor(OURS.capybara).filter(({ name }) => name.startsWith('snow:'))) assert.deepEqual(ask('capybara', name), [snow], name);
  for (const name of ['does:pointer', 'does:pests', 'does:text']) assert.deepEqual(ask('ares', name), [], name);
});

test('what the screen’s mode keeps from file basketball leads to its own tick where that is off, else to its size', async () => {
  const name = 'does:basketball', off = it => rowIn(it.does, 'lively', { id: 'ares', name }).off;
  for (const [saved, leads] of [
    [{ 'modes.all': `{"relaxed":{"${name}":false}}` }, [name]],
    [{ 'modes.relaxed': '{"on":{"playful":false}}' }, ['size:playful']],
    [{ 'modes.all': `{"relaxed":{"${name}":false}}`, 'modes.relaxed': '{"on":{"playful":false}}' }, [name]],
  ]) {
    const it = menuWith({ screen: 'relaxed', own: { ares: 'lively' }, saved }), led = [];
    for (let is; (is = off(it)) && led.length < 3;) {
      const { page, mode, focus } = is.leadsTo;
      assert.deepEqual([page, mode, is.what, is.name ?? is.size], ['everyone', 'relaxed', 'screenMode', focus === name ? name : 'playful']);
      led.push(focus);
      await (focus === name ? press(it.does, EVERYONE, mode, { name }, true) : pressSize(it.does, mode, { name: focus.slice(5) }, true));
    }
    assert.deepEqual([led, rowIn(it.does, 'lively', { id: 'ares', name }).on], [leads, true]);
  }
});

test('with no attack ticked only the first one comes, is the one that stays, and none of the others is written', async () => {
  const attacks = namesFor(OURS.ares).filter(({ name }) => name.startsWith('attack:')).map(({ name }) => name), saved = { 'modes.of.ares': JSON.stringify({ lively: Object.fromEntries(attacks.map(name => [name, false])) }) };
  const it = menuWith({ saved }), row = name => rowIn(it.does, 'lively', { id: 'ares', name }), shown = attacks.filter(name => row(name).on);
  assert.deepEqual([shown, row(shown[0]).keeps], [[attacks[0]], ['fights', 'bugs']]);
  assert.deepEqual([await press(it.does, 'ares', 'lively', { name: attacks[0] }, false), it.saved(), it.said], [false, saved, [words('moves.keepOne')]]);
  assert.equal(await press(it.does, 'ares', 'lively', { name: attacks[1] }, true), true);
  assert.deepEqual(attacks.filter(name => row(name).on), [attacks[1]]);
  assert.equal(Object.values(JSON.parse(it.saved()['modes.of.ares']).lively).filter(Boolean).length, 1);
});

test('where somebody drew the attack on bugs, the others are for duels, and one for bugs alone is nothing it can do', () => {
  const it = menuWith({ designs: { raccoon: withDrawn(OURS.raccoon) } }), attacks = namesFor(OURS.raccoon).filter(({ name }) => name.startsWith('attack:')), row = name => rowIn(it.does, 'lively', { id: 'raccoon', name });
  const munch = attacks.find(({ events }) => isSame(events, ['bugs'])).name, others = attacks.filter(({ events }) => events.includes('fights')).map(({ name }) => name);
  assert.deepEqual([row(munch).kind, row(munch).why, row(munch).on], ['none', 'cannot', false]);
  it.app.elsewhere('modes.of.raccoon', JSON.stringify({ lively: Object.fromEntries(others.map((name, i) => [name, i === 0])) }));
  const drawn = namesFor(it.all.raccoon.design).filter(({ name, events }) => name.startsWith('play:') && events.includes('fights')).map(({ name }) => name);
  assert.deepEqual([row(others[0]).on, row(others[0]).keeps], [true, drawn.length ? [] : ['fights']]);
});

test('a last resort needs Epic also when it is ticked: then the row leads there, and is never a switch that stays off when it is pressed', async () => {
  for (const tick of [null, true, false]) {
    const it = menuWith({ saved: { 'modes.lively': '{"on":{"epic":false}}', ...(tick !== null && { 'modes.of.ares': JSON.stringify({ lively: { 'epic:wrath': tick } }) }) } }), row = () => rowIn(it.does, 'lively', { id: 'ares', name: 'epic:wrath' });
    assert.deepEqual([row().kind, row().on, row().off], ['off', false, { what: 'size', mode: 'lively', size: 'epic', leadsTo: { page: 'everyone', mode: 'lively', focus: 'size:epic' } }]);
    await pressSize(it.does, 'lively', { name: 'epic' }, true);
    assert.deepEqual([row().kind, row().on], ['switch', tick !== false]);
    if (tick === false) await press(it.does, 'ares', 'lively', { name: 'epic:wrath' }, true);
    assert.equal(row().on, true);
  }
});

// ---------- the lists by size ----------
test('under a size stands what is ticked by it, for everybody first, and nothing that belongs to an event but the last resorts', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const it = case_(seed);
    for (const mode of MODES) {
      const lists = MODE_SIZES.map(size => listOf(it.does, mode, size)), had = new Map();
      lists.forEach((groups, i) => groups.forEach(({ target, things, isLoading }, n) => {
        assert.ok(things.length && !isLoading && (target !== EVERYONE || n === 0));
        for (const { target: its, name, label, state } of things) {
          const key = `${target} ${name}`, about = aboutName(it.all[target === EVERYONE ? 'bit' : target].design, name) ?? aboutName(OURS['recycle-bin'], name);
          assert.ok(label && typeof label === 'string' && its === target && !had.has(key), key);
          had.set(key, MODE_SIZES[i]);
          assert.equal(about.size, MODE_SIZES[i], key);
          assert.ok(name.startsWith('epic:') || about.bySize, key);
          assert.deepEqual(state, rowIn(it.does, mode, { id: target, name }), key);
        }
      }));
      assert.deepEqual([had.get(`${EVERYONE} does:text`), had.get(`${EVERYONE} does:basketball`)], ['calm', 'playful']);
      for (const id of ids) for (const { name, size, bySize } of namesFor(it.all[id].design)) assert.equal(had.get(`${id} ${name}`), bySize && !FOR_ALL.includes(name) ? size : undefined, `${id} ${name}`);
      assert.deepEqual(lists[3].map(({ target }) => target), ids.filter(id => namesFor(PEOPLE[id]).some(({ name }) => name.startsWith('epic:'))));
    }
  }
  const early = menuWith({ seen: ['ares', 'cat'], designs: { ...PEOPLE, ares: PEOPLE.ares } });
  assert.deepEqual(listOf(early.does, 'lively', 'calm').map(({ target }) => target), [EVERYONE, 'ares', 'cat'], 'only those on the screen');
  const called = (groups, whose) => groups.find(({ target }) => target === whose).things.map(({ label }) => label);
  assert.deepEqual([called(listOf(early.does, 'lively', 'epic'), 'ares'), called(listOf(early.does, 'lively', 'playful'), EVERYONE)], [['Wrath of Ares'], ['Plays file basketball']]);
  // What somebody drew is called what they called it, which only the menu's own list of those knows.
  const own = menuWith({ seen: ['bit'] }), drawn = () => MODE_SIZES.flatMap(size => listOf(own.does, 'lively', size)).flatMap(({ things }) => things).filter(({ name }) => name.startsWith('play:'));
  assert.deepEqual(new Set(drawn().map(({ label }) => label)), new Set([words('made.myAnimation')]));
  own.does.around.ownMoves = { nameOf: (id, play) => `${id}’s ${play}` };
  assert.ok(drawn().length && drawn().every(({ name, label }) => label === `bit’s ${name.slice(5)}`));
});

// ---------- the rows of a companion's page ----------
test('every row with a switch has a name, no two things share one, and the others have none', () => {
  const all = { ...OURS, ...SKINS, ...MADE, ...PEOPLE }, it = menuWith({ designs: all });
  const shows = { list: () => ({ find() {} }) }, everything = { has: () => true };
  assert.ok(shows && everything && Object.keys(all).length > 130);
  for (const [id, me] of Object.entries(it.all)) {
    const { design } = me, keys = ['near', 'nap', 'pests:bug', 'fight.ultra', 'fight.beds', 'basketball.throw', 'basketball.catch', ...namesFor(design).flatMap(({ name }) => { const what = name.slice(name.indexOf(':') + 1); return [what, `attack.${what}`]; })];
    const runtime = { ...it.runtime, getOptions: () => ({ events: {} }), showMe: { list: () => keys.map(key => ({ key })) } };
    const groups = movesOf(runtime, me, [{ group: 'sleep', label: 'Lies down', buttons: [{ label: 'Now', run() {} }] }]), had = new Map(), names = new Set(namesFor(design).map(({ name }) => name));
    for (const { key: group, rows } of groups) for (const row of rows) {
      const name = tickOfRow(design, row), where = `${id}: ${group} ${row.id} ${row.key}`;
      if (row.isSwitch) assert.ok(name, `${where} has no name`);
      if (['walk', 'attack', 'beds'].includes(row.id) || row.run || row.key === 'basketball.catch') assert.equal(name, null, where);
      if (name === null) continue;
      assert.ok(names.has(name), `${where}: ${name} is nothing it can be switched by`);
      assert.ok(!had.has(name), `${where} and ${had.get(name)} are both ${name}`);
      had.set(name, where);
      assert.notEqual(rowIn(it.does, 'lively', { id, name }).kind, 'none', where);
    }
    assert.ok(had.has('does:nap') && (id !== 'recycle-bin' || had.has('does:basketball')), id);
    // And nothing is left out but what stands elsewhere: the game, a snow game of its own, and a second last resort.
    const left = [...names].filter(name => !had.has(name) && !/^(snow:|play:|does:basketball$)/.test(name));
    assert.ok(left.every(name => name.startsWith('epic:') && id === 'clawd'), `${id}: ${left.join(', ')}`);
  }
});

test('an animation somebody made has a name once it is used and has a switch of its own', () => {
  const { design } = menuWith().all.bit, [play] = design.plays.filter(({ as }) => as === 'idle'), walk = design.plays.find(({ as }) => as === 'walk'), row = (own, more) => ({ id: `own ${own.id}`, as: own.as, own, isSwitch: true, ...more });
  assert.equal(tickOfRow(design, row({ id: play.id, as: 'idle', isNew: false })), `play:${play.id}`);
  assert.equal(tickOfRow(design, row({ id: play.id, as: 'idle', isNew: true })), null);
  assert.equal(tickOfRow(design, row({ id: walk.id, as: 'walk', isNew: false }, { isSwitch: false })), null);
  assert.equal(tickOfRow(design, { id: 'my-1', label: 'Gone', gone: { text: 'Deleted' } }), null);
  assert.equal(tickOfRow(design, { id: 'yours', heading: 'Yours' }), null);
  const made = MADE[madeId(1)], [idle] = made.moves.idle;
  assert.equal(tickOfRow(made, { id: `ready:${made.id}:idle:${idle}`, as: 'idle', ready: { id: idle } }), `idle:${idle}`);
  assert.equal(tickOfRow(made, { id: `ready:${made.id}:sleep:bed`, as: 'sleep', ready: { id: 'bed' } }), null, 'how it sleeps is chosen, not switched');
});

// ---------- whether there is any of it ----------
test('only where it is saved, the runtime goes by it and it is in force', () => {
  const it = menuWith(), { does, runtime } = it, { modes } = does;
  assert.equal(changeable(does), true);
  assert.equal(changeable(menuWith({ inForce: false }).does), false);
  assert.equal(changeable({ runtime, modes: null }), false);
  assert.equal(changeable({ runtime, modes: { ...modes, change: undefined, saved: undefined } }), false);
  assert.equal(changeable({ runtime: { inspect: { all: {} } }, modes }), false);
  assert.equal(changeable({ runtime, modes: { ...modes, saved: () => ({ is: {}, rev: 0 }) } }), false, 'not before the old switches were taken over');
});

test('a reset has an Undo of its own: only that step goes back, and it is over once something it set is another', async () => {
  const it = menuWith({ saved: { 'modes.lively': '{"on":{"fights":false}}' } }), { does } = it, can = () => does.canUndoOf('reset', 'lively');
  assert.equal(can(), false);
  await reset(does, 'lively', 'Reset');
  await pressEvent(does, 'wild', { name: 'fights' }, false);
  assert.ok(can());
  await does.undoOf('reset', 'lively');
  assert.deepEqual([it.saved(), can()], [{ 'modes.lively': '{"on":{"fights":false}}', 'modes.wild': '{"on":{"fights":false}}' }, false]);
  await reset(does, 'lively', 'Reset');
  await pressEvent(does, 'lively', { name: 'fights' }, true);
  assert.equal(can(), false);
});
