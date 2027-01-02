// What stays in storage across edits and starts, and what the runtime makes of it.
import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { app, browser, closeLeft, open } from './lib/events-outside.mjs';
import { design } from './live-runtime.mjs';
import { namespaced } from '../web/storage.js';
import { can } from '../engine/catalog.js';
import { choose } from '../engine/paint.js';
import { choicesOf, usualIn } from '../engine/skins.js';

const BIT = 'companion.bit', WALK = 'my-000000000001', page = { all: ['bit'] };
const read = (host, key = BIT) => JSON.parse(host.kept.get(key));
// A website, whose tabs share what is kept and don't hear of each other: host.kept is also what another tab writes.
let sites = 0;
function website(before = {}) {
  const site = `site-${++sites}.`, kept = new Map(Object.entries(before));
  globalThis.sharedByTabs = { getItem: key => kept.get(key.replace(/^site-\d+\./, '')) ?? null, setItem(key, text) { kept.set(key.slice(site.length), text); } };
  return { name: 'a website', kept, page: () => ({ options: {}, storage: namespaced('sharedByTabs', site), bind() {}, async sent() {} }) };
}
const defaults = { skin: 'original', paint: {}, outfit: { body: 'none', head: 'none' }, size: 0, activity: null,
  parachute: { color: 'match', pattern: 'plain' }, plays: {}, does: {} };
afterEach(closeLeft);
// A player's figure is who has a bed in its own way of sleeping. Others stand in for it, as if they slept like that, with the bed off as they come.
const inBed = id => { const its = design(id); return { ...its, moves: { ...its.moves, sleep: 'playerbed' }, does: { bed: false } }; };

for (const host of [browser, app, website]) test(`an edit leaves newer choices beside it, until that choice is made again (${host().name})`, async () => {
  const future = { trail: { colors: ['ice', 'gold'] }, ['__proto__']: { size: 2 }, block: 'glass', skin: 'sunset', size: 4, activity: 'swift',
    outfit: { body: 'cape', head: 'halo', feet: 'skates' }, parachute: { color: 'sunset', pattern: 'stars', trim: 3 },
    paint: { B: false, p: 'sometimes' }, does: { skate: false, poppixel: 'often', colorcycle: false }, plays: { swim: WALK, walk: 'skip', sleep: WALK } };
  const events = { races: true, parties: 'weekends', evil: false };
  const disk = host({ [BIT]: JSON.stringify(future), events: JSON.stringify(events) });
  const first = await open(disk, page), rt = first.runtime;
  assert.deepEqual(rt.getCompanion('bit'), { ...defaults, paint: { B: false }, does: { colorcycle: false }, plays: { sleep: WALK },
    outfit: { body: 'none', head: 'halo' }, parachute: { color: 'match', pattern: 'stars' } }, 'its hat and its pattern are chosen, and aren\'t here');
  assert.deepEqual(rt.getOptions().events, { evil: false });
  rt.setCompanion('bit', { outfit: { head: 'crown' }, parachute: { color: 'gold' } });
  rt.setCompanion('bit', { does: { minibits: false }, plays: { fly: WALK } });
  rt.setOptions({ events: { bugs: false } });
  await first.close();
  assert.deepEqual(read(disk), { ...future, outfit: { ...future.outfit, head: 'crown' }, parachute: { ...future.parachute, color: 'gold' },
    does: { skate: false, poppixel: 'often', minibits: false }, plays: { swim: WALK, walk: 'skip', fly: WALK } });
  assert.deepEqual(read(disk, 'events'), { races: true, parties: 'weekends', bugs: false });

  const second = await open(disk, page);
  assert.deepEqual(second.runtime.getCompanion('bit').does, { minibits: false });
  second.runtime.setCompanion('bit', { skin: 'original', size: 0, activity: null, paint: {}, parachute: { pattern: 'plain' },
    does: { poppixel: true }, plays: { walk: WALK } });
  second.runtime.setOptions({ events: { parties: false } });
  await second.close();
  assert.deepEqual(read(disk), { ...future, ...defaults, paint: { p: 'sometimes' }, outfit: { ...future.outfit, head: 'crown' },
    parachute: { color: 'gold', pattern: 'plain', trim: 3 }, does: { skate: false }, plays: { swim: WALK, walk: WALK } });
  assert.deepEqual(read(disk, 'events'), { races: true, parties: false });
});

// The menu says something about every color of its drawing when one of them is clicked (choose), null where it is as usual.
for (const host of [browser, app, website]) test(`recoloring one part leaves a newer version's colors beside it (${host().name})`, async () => {
  const newer = { p: 'sometimes', 'visor#FFAA00': true }, disk = host({ [BIT]: JSON.stringify({ skin: 'gold', paint: { B: false, ...newer } }) });
  const { runtime, me, sent } = await open(disk, page), { design } = me('bit'), { names } = choicesOf(design);
  const click = async (name, on) => {
    runtime.setCompanion('bit', { paint: choose(names, runtime.getCompanion('bit').paint, usualIn(design), new Set([name]), on) });
    await sent();
    return Object.fromEntries(Object.entries(read(disk).paint).filter(([, its]) => its !== null));
  };
  assert.deepEqual(await click('H', false), { B: false, H: false, ...newer });
  assert.equal(runtime.getCompanion('bit').paint.p, null, 'here it is as its design says');
  assert.deepEqual(await click('p', true), { B: false, H: false, 'visor#FFAA00': true, p: true }, 'until that one is clicked');
  runtime.setCompanion('bit', { paint: {} });
  await sent();
  assert.deepEqual(read(disk).paint, { 'visor#FFAA00': true });
});

for (const host of [browser, app, website]) test(`of single squares only a drawing that can't be read here is left out, and it stays in storage beside the others (${host().name})`, async () => {
  const front = '2x1:P', side = '2x1:G', newer = { left: 'z9', arm: [1] }, disk = host({ [BIT]: JSON.stringify({ paint: { B: false, squares: { ...newer, front } } }) }), { runtime, sent } = await open(disk, page);
  const saved = async change => { runtime.setCompanion('bit', change); await sent(); return [runtime.getCompanion('bit').paint, read(disk).paint]; };
  assert.deepEqual(runtime.getCompanion('bit').paint, { B: false, squares: { front } });
  assert.deepEqual(await saved({ size: 1 }), [{ B: false, squares: { front } }, { B: false, squares: { ...newer, front } }]);
  assert.deepEqual(await saved({ paint: { squares: { front, side } } }), [{ squares: { front, side } }, { squares: { ...newer, front, side } }]);
  const left = side;
  assert.deepEqual(await saved({ paint: { squares: { left } } }), [{ squares: { left } }, { squares: { ...newer, left } }], 'until that drawing is chosen on');
  assert.deepEqual(await saved({ paint: {} }), [{}, { squares: { arm: [1] } }]);
});

test('two tabs of a website keep each other\'s choices and those of a newer version', async () => {
  const both = { skin: 'gold', trail: 'ice', outfit: { head: 'halo', feet: 'skates' }, does: { skate: false, poppixel: 'often' }, plays: { swim: WALK } };
  const disk = website({ [BIT]: JSON.stringify(both), events: '{"races":true}' }), { runtime } = await open(disk, page);
  const other = { ...both, skin: 'red', outfit: { head: 'halo', body: 'cape', feet: 'skates' }, does: { ...both.does, drip: false }, plays: { swim: WALK, walk: WALK } };
  disk.kept.set(BIT, JSON.stringify(other));
  disk.kept.set('events', '{"races":true,"parties":false}');
  runtime.setCompanion('bit', { size: 1, does: { ...runtime.getCompanion('bit').does, colorcycle: false }, plays: { sleep: WALK } });
  runtime.setOptions({ events: { bugs: false } });
  // (Nobody chose a color or a parachute: that there is a place for them says nothing.)
  const kept = () => { const { paint, parachute, ...rest } = read(disk); assert.deepEqual([paint, parachute], [{}, {}]); return rest; };
  assert.deepEqual(kept(), { ...other, size: 1, does: { ...other.does, colorcycle: false }, plays: { ...other.plays, sleep: WALK } });
  assert.deepEqual(read(disk, 'events'), { races: true, parties: false, bugs: false });
  // What is chosen again counts, also when this tab showed it all the time.
  runtime.setCompanion('bit', { skin: 'gold', outfit: { head: 'none' }, does: { poppixel: true }, plays: {} });
  assert.deepEqual(kept(), { ...other, size: 1, skin: 'gold', outfit: { ...other.outfit, head: 'none' }, does: { skate: false, drip: false }, plays: { swim: WALK, walk: WALK } });
  runtime.setOptions({ events: {} });
  assert.deepEqual(read(disk, 'events'), { races: true, parties: false });
  // Another tab put everything back.
  for (const key of [BIT, 'events']) disk.kept.delete(key);
  runtime.setCompanion('bit', { size: 2 });
  runtime.setOptions({ events: { evil: true } });
  const { size, skin, does, plays } = read(disk);
  assert.deepEqual([size, skin, does ?? {}, plays ?? {}, read(disk, 'events')], [2, undefined, {}, {}, { evil: true }]);
});

test('a website whose record is no record, or too long, saves all that is chosen', async () => {
  for (const [text, was] of [['[]', {}], ['{', {}], [JSON.stringify({ skin: 'gold', newer: 'x'.repeat(20000) }), { skin: 'gold' }], ['{"outfit":"cape","does":[1]}', {}]]) {
    const disk = website({ [BIT]: text }), { runtime, close } = await open(disk, page);
    runtime.setCompanion('bit', { size: 1, outfit: { head: 'crown' }, does: { colorcycle: false } });
    const { size, skin = 'original', outfit, does } = read(disk);
    assert.deepEqual([size, skin, outfit, does], [1, was.skin ?? 'original', { head: 'crown', body: 'none' }, { colorcycle: false }], text.slice(0, 40));
    await close();
  }
});

test('newer choices fit up to the byte limit, leaving room for the choice made here', async () => {
  const big = '雪'.repeat(5440), disk = browser({ [BIT]: JSON.stringify({ newer: big }), events: JSON.stringify({ newer: big }) });
  const { runtime } = await open(disk, page);
  runtime.setOptions({ events: { evil: false } });
  runtime.setCompanion('bit', { size: 1 });
  assert.deepEqual(read(disk, 'events'), { newer: big, evil: false });
  assert.deepEqual(read(disk), { ...defaults, size: 1 });
});

test('a long attack name cannot fill the record before the moves arrive', async () => {
  const key = 'companion.ares', long = 'attack.hoplite.' + '雪'.repeat(5500);
  const disk = browser({ [key]: JSON.stringify({ does: { [long]: false } }) });
  const { runtime, waiting } = await open(disk, { all: ['ares'], here: [] });
  const design = runtime.ready(['ares'], { moves: false });
  waiting.shift().arrive();
  await design;
  runtime.setCompanion('ares', { skin: 'gold' });
  assert.deepEqual(read(disk, key), { ...defaults, skin: 'gold' });
  runtime.setCompanion('ares', { size: 1, does: { [long]: false } });
  assert.deepEqual(read(disk, key), { ...defaults, skin: 'gold', size: 1 });
  const off = { 'attack.hoplite.thrust': false };
  runtime.setCompanion('ares', { does: off });
  assert.deepEqual(runtime.getCompanion('ares').does, {});
  assert.deepEqual(read(disk, key).does, off);
  const moves = runtime.ready(['ares']);
  waiting.shift().arrive();
  await moves;
  assert.deepEqual(runtime.getCompanion('ares').does, off);
});

test('a switch edit as the moves arrive keeps the attack the menu could not see', async () => {
  const key = 'companion.ares', off = { 'attack.hoplite.thrust': false };
  const disk = browser({ [key]: JSON.stringify({ does: off }) });
  const { runtime, waiting } = await open(disk, { all: ['ares'], here: [] });
  const design = runtime.ready(['ares'], { moves: false });
  waiting.shift().arrive();
  await design;
  const does = runtime.getCompanion('ares').does;
  assert.deepEqual(does, {});
  const moves = runtime.ready(['ares']);
  waiting.shift().arrive();   // registered, but ready hasn't told the menu yet
  runtime.setCompanion('ares', { does: { ...does, 'fight.duel': false } });
  await moves;
  const want = { ...off, 'fight.duel': false };
  assert.deepEqual(runtime.getCompanion('ares').does, want);
  assert.deepEqual(read(disk, key).does, want);
});

for (const host of [browser, app, website]) test(`a bed only a companion's own way of sleeping has stays switched on (${host().name})`, async () => {
  for (const [id, more] of [['kitsune', { 'party.host': true }], ['wolpertinger', { graze: false }]]) {
    const key = `companion.${id}`, disk = host({ [key]: JSON.stringify({ does: { bed: true, ...more } }) });
    const { runtime, waiting, me, sent, close } = await open(disk, { all: [id], here: [], designOf: inBed });
    const drawing = runtime.ready([id], { moves: false });
    waiting.shift().arrive();
    await drawing;
    assert.deepEqual(runtime.getCompanion(id).does, more, `${id}: nobody can tell yet`);
    runtime.setCompanion(id, { skin: 'gold' });
    const moves = runtime.ready([id]);
    waiting.shift().arrive();
    await moves;
    assert.deepEqual([runtime.getCompanion(id).does, can(me(id), 'bed')], [{ ...more, bed: true }, true], id);
    runtime.setCompanion(id, { skin: 'red' });
    await sent();
    assert.deepEqual(read(disk, key).does, { bed: true, ...more }, `${id}: also after the next change`);
    runtime.setCompanion(id, { does: more });
    await sent();
    assert.deepEqual([read(disk, key).does, can(me(id), 'bed')], [more, false], `${id}: until it is switched back`);
    await close();
  }
});

test('when even the choices alone are too big the last save stays and the change is unsaved', async () => {
  const disk = browser({ [BIT]: '{}' }), { runtime } = await open(disk, page);
  // Six letters each, longer when written as JSON.
  const paint = Object.fromEntries(Array.from({ length: 400 }, (_, i) => [String.fromCharCode(1, 1, 1, 1, i >> 4, i & 15), false]));
  runtime.setCompanion('bit', { paint });
  assert.deepEqual(runtime.getCompanion('bit').paint, paint);
  assert.equal(disk.kept.get(BIT), '{}');
  assert.equal(await runtime.isSaved('bit'), false);
  runtime.setCompanion('bit', { paint: {} });
  assert.equal(await runtime.isSaved('bit'), true);
  assert.deepEqual(read(disk), defaults);
});

test('old and current records mean the same at the start and when another window sends them', async () => {
  const key = 'companion.clawd', old = { 'clawd.color': 'red', 'clawd.outfit.head': 'party', 'clawd.outfit.body': 'cape',
    'clawd.chute.color': 'gold', 'clawd.chute.pattern': 'dots' };
  const legacy = { ...defaults, skin: 'red', outfit: { head: 'party', body: 'cape' }, parachute: { color: 'gold', pattern: 'dots' } };
  const looks = { skin: 'gold', size: 1, outfit: { head: 'crown', body: 'suit' }, parachute: { color: 'red', pattern: 'stripes' } };
  const full = { ...defaults, skin: 'red', size: -1, activity: 'calm', paint: { arms: false }, outfit: { head: 'fedora', body: 'armor' },
    parachute: { color: 'gold', pattern: 'rainbow' }, does: { todosteps: false }, plays: { sleep: WALK } };
  for (const [name, saved, start, want] of [
    ['nothing', {}, {}, defaults],
    ['individual choices', old, {}, legacy],
    ['one individual choice', { 'clawd.color': 'red' }, looks, { ...defaults, ...looks, skin: 'red' }],
    ['unreadable', { ...old, [key]: '{' }, looks, { ...legacy, size: 1 }],
    ['not a record', { ...old, [key]: '[]' }, {}, legacy],
    ['empty wins over individual choices', { ...old, [key]: '{}' }, {}, defaults],
    ['before activity and plays', { [key]: '{"skin":"gold","size":"-2","does":{"todosteps":false}}' }, {}, { ...defaults, skin: 'gold', size: -2, does: { todosteps: false } }],
    ['short', { ...old, [key]: '{"outfit":{"body":"hoodie"},"parachute":{"color":"gold"}}' }, looks,
      { ...defaults, ...looks, outfit: { head: 'crown', body: 'hoodie' }, parachute: { color: 'gold', pattern: 'stripes' } }],
    ['all choices', { [key]: JSON.stringify(full) }, looks, full],
  ]) {
    const options = { all: ['clawd'], options: { looks: { clawd: start } } }, disk = app(saved);
    const first = await open(disk, options), atStart = first.runtime.getCompanion('clawd');
    assert.deepEqual(atStart, want, name);
    await first.close();
    assert.deepEqual(Object.fromEntries(disk.kept), saved, name);
    if (!Object.hasOwn(saved, key)) continue;
    const other = await open(app({ ...saved, [key]: JSON.stringify({ ...full, skin: 'original', extra: true }) }), options);
    other.hears(key, saved[key]);
    assert.deepEqual(other.runtime.getCompanion('clawd'), atStart, name);
    assert.equal(other.runtime.getPreference(key), saved[key], name);
    await other.close();
  }
});

test('a whole record replaces the old one in the cache too, and only the next edit writes', async () => {
  const disk = app({ [BIT]: '{"earlier":true,"size":2}', events: '{"fights":false}' });
  const { runtime, hears, sent } = await open(disk, page), changes = [];
  runtime.on('change', change => changes.push(change.type));
  const text = '{"skin":"gold","later":true,"outfit":{"feet":"boots"}}', events = '{"races":false,"evil":true}';
  hears(BIT, text);
  hears(BIT, text);
  hears('events', events);
  assert.deepEqual(changes, ['companion', 'options']);
  assert.deepEqual(runtime.getCompanion('bit'), { ...defaults, skin: 'gold' });
  assert.deepEqual(runtime.getOptions().events, { evil: true });
  assert.deepEqual([runtime.getPreference(BIT), runtime.getPreference('events')], [text, events]);
  runtime.setCompanion('bit', { outfit: { head: 'crown' } });
  runtime.setOptions({ events: {} });
  await sent();
  assert.deepEqual(read(disk), { ...defaults, skin: 'gold', later: true, outfit: { head: 'crown', body: 'none', feet: 'boots' } });
  assert.deepEqual(read(disk, 'events'), { races: false });
  hears('events', '{"bugs":false}');
  hears('events', '{');
  assert.deepEqual(runtime.getOptions().events, {});
});

test('only exact steps, levels and patterns count, from storage and in a change', async () => {
  const valid = [
    [-2, 'still', 'plain'], ['-2', 'calm', 'plain'], ['-1', 'background', 'dots'], [0, 'chill', 'checkers'], ['0', 'normal', 'plain'],
    ['1', 'normal', 'rainbow'], [2, 'lively', 'stripes'], ['2', 'calm', 'plain'],
  ];
  const invalid = [
    [[1], ['still'], ['dots']], ['constructor', 'constructor', 'constructor'], ['toString', '__proto__', '__proto__'],
    [1.5, 'Calm', 'dots '], ['01', false, true], [{ toString: 1 }, { toString: 1 }, { toString: 1 }],
  ];
  const [size, activity, pattern] = invalid[0];
  const disk = app({ [BIT]: JSON.stringify({ size, activity, parachute: { pattern } }) });
  const { runtime, hears, me, sent } = await open(disk, page);
  const now = () => {
    const it = runtime.getCompanion('bit');
    return [it.size, it.activity, it.parachute.pattern, me('bit').size];
  };
  assert.deepEqual(now(), [0, null, 'plain', 0]);
  for (const row of [...valid, ...invalid]) {
    const [size, activity, pattern] = row;
    const data = { size, activity, parachute: { pattern } }, text = JSON.stringify(data);
    const want = valid.includes(row) ? [Number(size), activity, pattern, Number(size)] : [0, null, 'plain', 0];
    hears(BIT, text);
    assert.deepEqual(now(), want, text);
    runtime.setCompanion('bit', { skin: 'gold' });
    await sent();
    assert.deepEqual(read(disk), { ...defaults, ...data, size: valid.includes(row) ? Number(size) : size, skin: 'gold', parachute: { color: 'match', pattern } }, text);
    runtime.setCompanion('bit', data);
    await sent();
    assert.deepEqual(now(), want, text);
    const saved = read(disk);
    assert.deepEqual([saved.size, saved.activity, saved.parachute.pattern], want.slice(0, 3), text);
  }
});

test('the desktop and runtime read the same screen size and level at startup and on arrival', async () => {
  const key = 'desktop.size';
  for (const [text, want] of [['2', 2], ['2.5', 2.5], ['3', 3], ['3.5', 3.5], ['4', 4], ['4.5', 4.5], ['5', 5], ['6', 6], ['6.25', 6.25], ['7', 7], ['8', 8],
    ['1', 3], ['9', 3], ['0', 3], ['-1', 3], ['2e0', 3], [' 4', 3], ['0x6', 3], ['', 3], ['big', 3], ['Infinity', 3]]) {
    const disk = app({ [key]: text, activity: 'still' });
    assert.equal(disk.page().options.size, want, text);
    const { runtime, hears, close } = await open(disk, page);
    const now = () => [runtime.getOptions().size, runtime.getOptions().activity];
    assert.deepEqual(now(), [want, 'normal'], text);
    hears(key, '7');
    hears('activity', 'calm');
    assert.deepEqual(now(), [7, 'calm']);
    hears(key, text);
    hears('activity', 'still');
    assert.deepEqual(now(), [want, 'normal'], text);
    assert.deepEqual([runtime.getPreference(key), runtime.getPreference('activity')], [text, 'still']);
    await close();
  }
});

test('a list containing a level is no level for the screen or for a visit', async () => {
  const { runtime, me } = await open(browser(), { ...page, options: { activity: ['calm'] } });
  assert.equal(runtime.getOptions().activity, 'normal');
  runtime.setOptions({ activity: 'lively' });
  runtime.setOptions({ activity: ['calm'] });
  assert.equal(runtime.getOptions().activity, 'normal');
  runtime.setCompanion('bit', { activity: 'chill' });
  runtime.forNow('bit', { activity: ['still'] });
  assert.equal(me('bit').activity, 'chill');
});
