// The tab Moves of a companion's page (ui/menu/pages/moves.js, moves-list.js): that every move of every companion stands on it, once and in
// its group, and what a press on it does. With the real runtime; the page is read as the plain trees it is.
//   node --test tools/menu-moves.test.mjs
import './lib/pretend-page.mjs';                              // (first: the small pictures want a page while they load)
import { designs, ids, live } from './lib/live.mjs';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { everyMoment } from './lib/made-plays.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { ACTIONS, actionsFor, attackMoves, can, canByDefault, hasSwitch } = await import('../engine/catalog.js'), { MOMENTS } = await import('../engine/play-moments.js');
const { createChanges } = await import('../ui/menu/changes.js'), { createHistory } = await import('../ui/menu/history.js'), { createPlace } = await import('../ui/menu/place.js');
const { build } = await import('../maker/plans/free.js'), { withPlays } = await import('../engine/plays.js');
const { movesOf, pressed } = await import('../ui/menu/pages/moves-list.js'), { activity, moves } = await import('../ui/menu/pages/moves.js');
const { readLook, saveLook } = await import('../ui/theme.js'), { t: words } = await import('../ui/strings.js');

// A host with everything that some moves need.
const WHOLE = { weather: () => import('../engine/weather/index.js'), home: { x: 40, y: 880, width: 60, height: 40 } };
const rowsOf = groups => groups.flatMap(({ key, rows }) => rows.map(row => ({ ...row, group: key })));
const sorted = list => [...list].sort();

// ---------- every move has its place ----------
// These have no switch any more: nobody chooses naps, the ready dances and file basketball.
const NO_SWITCH = /^(?:nap|dance\.\w+|basketball\.\w+)$/;
// And these can be shown, but nobody needs to see them here: another walk, the way home and out again, the same attack on the other kind of
// bug, and what has no switch, but for the nap, which is how it sleeps, and the bin's basketball.
const NOT_SHOWN = (id, key) => ['far', 'home', 'out', 'pests:glitch'].includes(key) || /^dance\.\w+$/.test(key) || (/^basketball\./.test(key) && id !== 'recycle-bin');

// What is wrong with a companion's lists, in words: one that is nowhere, twice, or there without being one of its. (An animation that
// somebody made for it is called by its id and a dot, and none of them.)
function wrongIn({ design }, groups, shows) {
  const rows = rowsOf(groups), has = rows.filter(({ isSwitch }) => isSwitch).map(({ id }) => id), isMade = id => id.startsWith(`${design.id}.`), wants = [...actionsFor(design), ...attackMoves(design)].map(({ id }) => id).filter(id => !NO_SWITCH.test(id) && !isMade(id));
  const plays = new Set(rows.map(({ key }) => key)), must = shows.filter(key => !NOT_SHOWN(design.id, key) && !isMade(key));
  return [...wants.filter(id => !has.includes(id)).map(id => `${design.id}: the switch ${id} is nowhere on the page (a place for it: ui/menu/pages/moves-list.js)`),
    ...has.filter((id, i) => has.indexOf(id) !== i).map(id => `${design.id}: the switch ${id} is there twice`), ...has.filter(id => !wants.includes(id)).map(id => `${design.id}: ${id} is no switch of its`),
    ...must.filter(key => !plays.has(key)).map(key => `${design.id}: nothing on the page plays ${key}`), ...[...plays].filter(key => !must.includes(key)).map(key => `${design.id}: ${key} is played, but isn't one of its`)];
}

test('every switch of every companion is on the page once, and every move can be played there', async t => {
  const world = await live(ids, { ...WHOLE, options: { companions: ['bit'] } }), { runtime } = world;
  t.after(() => world.close());
  assert.ok(ids.length > 100);
  const wrong = [];
  for (const id of ids) {
    const me = runtime.inspect.all[id], shows = runtime.showMe.list(id).map(({ key }) => key), groups = movesOf(runtime, me);
    wrong.push(...wrongIn(me, groups, shows));
    assert.deepEqual(groups.map(({ key }) => key), ['walk', 'sleep', 'travel', 'free', 'dances', 'attacks', 'basics']);
    for (const { key, rows } of groups) {
      for (const row of rows) assert.ok(row.label && typeof row.label === 'string', `${id}: ${row.id} has no name`);
      assert.equal(new Set(rows.map(({ id }) => id)).size, rows.length, `${id}: two in ${key} are the same`);
    }
    // How it walks and how it sleeps is there, once, and nobody can leave it without.
    // The dances everybody has are danced at parties: the same two rows for all.
    assert.deepEqual(groups.find(({ key }) => key === 'dances').rows.filter(row => !row.own && !row.key.startsWith(`${id}.`)).map(row => row.id), ['party.join', 'party.host'], id);
    for (const key of ['walk', 'sleep']) assert.deepEqual(groups.find(group => group.key === key).rows.map(({ on, isSwitch }) => [on, !!isSwitch]), [[true, false]], `${id}: ${key}`);
  }
  assert.deepEqual(wrong, []);
  assert.ok(runtime.showMe.list('bit').some(({ key }) => key === 'home') && runtime.showMe.list('bit').some(({ key }) => key === 'weather'), 'with everything a host can have');

  // (The same words say it when one is missing, twice, or somebody else's.)
  const bit = runtime.inspect.all.bit, shows = runtime.showMe.list('bit').map(({ key }) => key), without = (me, group, id) => movesOf(runtime, me).map(one => (one.key === group ? { ...one, rows: one.rows.filter(row => row.id !== id) } : one));
  const { clawd } = runtime.inspect.all;
  assert.match(wrongIn(clawd, without(clawd, 'basics', 'lounge'), runtime.showMe.list('clawd').map(({ key }) => key)).join('\n'), /lounge is nowhere[^]*nothing on the page plays lounge/);
  assert.match(wrongIn(bit, [...movesOf(runtime, bit), movesOf(runtime, bit)[2]], shows).join('\n'), /is there twice/);
  assert.match(wrongIn(bit, movesOf(runtime, bit), [...shows, 'handstand']).join('\n'), /nothing on the page plays handstand/);
  assert.match(wrongIn(clawd, movesOf(runtime, bit), shows).join('\n'), /is no switch of its/);
});

test('what has no switch any more is what the engine says has none', () => {
  for (const { id } of ACTIONS) assert.equal(NO_SWITCH.test(id), !hasSwitch(id), id);
});

test('each moment for which somebody can make an animation has one group', async t => {
  const world = await live(['bit']);
  t.after(() => world.close());
  assert.deepEqual(sorted(movesOf(world.runtime, world.me('bit')).flatMap(({ moments }) => moments)), sorted(MOMENTS));
});

test('which group: by its own moves and by what it starts with, not by a name', async t => {
  const world = await live(['bit', 'clawd', 'ares', 'recycle-bin']), { runtime } = world;
  t.after(() => world.close());
  const of = id => Object.fromEntries(movesOf(runtime, runtime.inspect.all[id]).map(({ key, rows }) => [key, rows.map(row => row.id)]));
  const GENERAL = ACTIONS.filter(({ general }) => general).map(({ id }) => id), { bit, clawd, ares } = { bit: of('bit'), clawd: of('clawd'), ares: of('ares') };
  assert.deepEqual(bit.travel, designs.bit.moves.travel);
  assert.deepEqual([clawd.travel, GENERAL.filter(id => [...Object.values(bit), ...Object.values(clawd)].flat().includes(id))], [designs.clawd.moves.travel, []], 'ours go by their own ways only');
  // One that a person made has the general ways, too: with ways of its own it starts without them, else it goes by them.
  const { travel, ...moves } = designs.bit.moves, [both, none] = ['my-robin0000001', 'my-robin0000002'];
  await runtime.addDesign({ ...designs.bit, id: both }); await runtime.addDesign({ ...designs.bit, id: none, moves });
  assert.deepEqual([of(both).travel, GENERAL.filter(id => of(both).basics.includes(id))], [travel, GENERAL]);
  assert.deepEqual([of(none).travel, GENERAL.filter(id => of(none).basics.includes(id))], [GENERAL, []]);
  assert.ok(clawd.free.includes('babies') && clawd.free.at(-1) === 'pointer');
  assert.deepEqual(ares.attacks, [...attackMoves(designs.ares).map(({ id }) => id), 'fight.duel', 'ultra'], 'one by one, a duel and the last resort');
  assert.equal(of('recycle-bin').free.at(-1), 'basketball');
  assert.ok(!Object.values(bit).flat().includes('basketball') && !Object.values(bit).flat().includes('weather'), 'and no snow where there is no weather');
});

test('the last resort is there where it can be shown, and has no switch', async t => {
  const world = await live(['ares', 'bit']), { runtime } = world;
  t.after(() => world.close());
  const last = (id, its = runtime) => movesOf(its, runtime.inspect.all[id]).find(({ key }) => key === 'attacks').rows.at(-1);
  assert.deepEqual([last('ares').key, last('ares').special, !!last('ares').isSwitch, last('ares').words], ['fight.ultra', true, false, 'When it’s losing']);
  assert.ok(last('ares').label !== designs.ares.fight.ultra, 'by its name');
  assert.equal(last('bit').id, 'fight.duel');
  const without = { ...runtime, showMe: { ...runtime.showMe, list: id => runtime.showMe.list(id).filter(({ key }) => key !== 'fight.ultra') } };
  assert.equal(last('ares', without).id, 'fight.duel');
});

test('one that somebody made has its moves there, too, and an animation of its own isn’t taken for a ready one', async t => {
  const rows = ['BBBBBBBB', 'BBBBBBBB', 'BKBBBBKB', 'BBBWWBBB', 'BBBWWBBB', 'BBBBBBBB', '.DD..DD.', '.DD..DD.'], id = 'my-000000000001';
  const source = everyMoment(drawing(rows, { kind: 'legs', legs: marked([1, 6, 2, 7], [5, 6, 6, 7]), eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]) })), world = await live(['bit'], WHOLE), { runtime } = world;
  t.after(() => world.close());
  await runtime.addDesign(withPlays({ ...build(source, { name: 'Pebble' }).design, id }));
  const me = runtime.inspect.all[id], shows = runtime.showMe.list(id).map(({ key }) => key), groups = movesOf(runtime, me), made = shows.filter(key => key.startsWith(`${id}.`));
  assert.equal(made.length, 4, 'two for now and then and two dances');
  assert.deepEqual([wrongIn(me, groups, shows), rowsOf(groups).filter(row => made.includes(row.id) || made.includes(row.key))], [[], []]);
  assert.ok(rowsOf(groups).length > 15 && rowsOf(groups).every(row => row.label), 'each with a name');
});

// ---------- the page ----------
function* inside(tree) { yield tree; for (const child of tree?.children ?? []) if (typeof child === 'object') yield* inside(child); }
const listOf = tree => [tree].flat(Infinity).filter(Boolean), every = (tree, fits) => listOf(tree).flatMap(one => [...inside(one)]).filter(node => node.props && fits(node.props, node));
const textOf = tree => (typeof tree === 'string' ? tree : (tree.children ?? []).map(textOf).join(''));
const smallOf = tree => every(tree, (props, node) => node.tag === 'small').map(textOf).join();       // a tile's few words: on its picture, or under its name
const isClass = name => props => (props.class ?? '').split(' ').includes(name);
const on = (tree, focus) => { const found = every(tree, props => props['data-focus'] === focus); assert.equal(found.length, 1, `${focus}: ${found.length}`); return found[0]; };
const press = (tree, focus) => on(tree, focus).props.onclick({ stopPropagation() {}, currentTarget: { closest: () => 'section' } });
const isOn = (tree, focus) => on(tree, focus).props['aria-checked'] === 'true';

async function begin(t, who = ['bit', 'ares', 'clawd'], id = who[0], { rows = () => [], options = {}, saved = {}, ready = true } = {}) {
  const kept = new Map(Object.entries(saved)), world = await live(who, { options, storage: { get: key => kept.get(key) ?? null, set: (key, value) => { kept.set(key, String(value)); } } }), { runtime } = world;
  t.after(() => world.close());
  const place = createPlace(), said = [], played = [], at = { playing: null, answer: { played: true, reason: null, inPicture: true }, cannot: [], laid: [], revealed: 0, drawn: 0, isReady: ready, asked: [] };
  const its = { ...runtime, isReady: () => at.isReady, ready: ids => new Promise((done, fail) => at.asked.push({ ids, done, fail })) };
  const does = { place, runtime: its, around: {}, host: { rows }, look: readLook(runtime), say: text => said.push(text), redraw: () => { at.drawn++; }, lay: tree => at.laid.push(tree), pop: key => { place.pop = key; },
    fold: key => place.fold(key), reveal: () => { at.revealed++; }, cannotShow: (id, key) => at.cannot.includes(key), isPlaying: (id, key) => at.playing === key,
    play: async (id, key) => { played.push([id, key]); return at.answer; } };
  Object.assign(does, createChanges({ runtime, around: { onScreen: () => ({ on: true }) }, everyone: null, history: createHistory(), say: text => said.push(text), redraw() {} }));
  place.go('one', { id, tab: 'moves' });
  return { kept, world, runtime, place, does, said, played, at, does_: () => runtime.getCompanion(id).does, tree: () => moves(place, does), beside: () => { at.laid = []; return activity(place, does); }, as: way => { saveLook(runtime, 'moves', way); does.look = readLook(runtime); } };
}

test('mode hints and saved switches survive a second visit, as tiles and rows', async t => {
  const options = { mode: 'ambient' }, ids = ['pointer', 'party.host', 'fight.evil'];
  const show = 'show:fight.duel:fight.duel';
  let saved;
  await t.test('as tiles', async t => {
    const { tree, does, runtime, kept, played } = await begin(t, ['bit'], 'bit', { options });
    does.modes = { now: () => ({ mode: runtime.inspect.mode, chosen: true }), of: runtime.inspect.modeOf };
    assert.equal(smallOf(on(tree(), show)), 'Not in Ambient');
    await press(tree(), show);
    assert.deepEqual(played, [['bit', 'fight.duel']]);
    press(tree(), 'moves:basics');
    for (const id of ids) {
      assert.ok(isOn(tree(), 'does:' + id));
      press(tree(), 'does:' + id);
      assert.equal(isOn(tree(), 'does:' + id), false);
      assert.equal(JSON.parse(kept.get('companion.bit')).does[id], false);
    }
    saved = Object.fromEntries(kept);
  });
  await t.test('as rows after reopening', async t => {
    const { tree, does, runtime, kept, as } = await begin(t, ['bit'], 'bit', { options, saved });
    does.modes = { now: () => ({ mode: runtime.inspect.mode, chosen: true }), of: runtime.inspect.modeOf };
    as('groups');
    for (const [i, group] of ['free', 'dances', 'basics'].entries()) {
      press(tree(), 'moves:' + group);
      assert.equal(isOn(tree(), 'does:' + ids[i]), false);
      assert.equal(JSON.parse(kept.get('companion.bit')).does[ids[i]], false);
    }
    press(tree(), 'moves:attacks');
    assert.equal(smallOf(on(tree(), show)), 'Not in Ambient');
    runtime.commands.setMode('lively');
    assert.equal(smallOf(on(tree(), show)), '');
  });
});

test('the still is the picture furthest from standing, even when the first one already moves', async () => {
  const { mostChanged } = await import('../maker/animation-still.js'), { makeCompanion } = await import('../engine/companion.js');
  const { createPlayWork } = await import('../maker/editor/play-work.js'), { layOwn } = await import('../engine/own-play.js');
  const work = createPlayWork({ design: designs.bit, id: 'my-000000000001', as: 'hop' });
  work.begin('still');
  const { out } = work.result(), { art } = out.play.pictures[0], row = '.'.repeat(art[0].length);
  const pictures = [3, 4, 0, 0, 3].map(up => ({ ms: 200, art: [...art.slice(up), ...Array(up).fill(row)] }));
  const { design, left } = layOwn(designs.bit, [{ ...out, play: { ...out.play, pictures } }]);
  assert.deepEqual(left, []);
  const [play] = design.plays, me = makeCompanion(design, 1);
  assert.equal(mostChanged(me, play).variant, play.steps[1][0]);
  assert.equal(mostChanged(me, { ...play, steps: play.steps.toReversed() }).variant, play.steps[1][0]);
});

test('as tiles and as groups it’s the same moves, and Basics is closed at first', async t => {
  const { tree, as, place, at, runtime } = await begin(t), shows = () => every(tree(), (props, node) => node.tag === 'button' && String(props['data-focus']).startsWith('show:')).map(node => node.props['data-focus']);
  const all = rowsOf(movesOf(runtime, runtime.inspect.all.bit)), of = groups => all.filter(row => groups(row.group)).map(({ id, key }) => `show:${id}:${key}`);
  assert.deepEqual(shows(), of(group => group !== 'basics'));
  assert.equal(textOf(on(tree(), 'moves:basics')), 'Basics', 'nearly everything there is: nothing to say beside it');
  press(tree(), 'moves:basics');
  assert.deepEqual([shows(), at.revealed, textOf(on(tree(), 'moves:basics'))], [of(() => true), 1, 'Basics']);
  press(tree(), 'moves:basics');
  as('groups');
  assert.deepEqual(shows(), [], 'all closed');
  press(tree(), 'moves:free');
  assert.deepEqual(shows(), of(group => group === 'free'));
  press(tree(), 'moves:basics');
  assert.deepEqual(shows(), of(group => group === 'basics'), 'one open, the others closed');
  press(tree(), 'moves:basics');
  assert.deepEqual(shows(), []);
  const free = all.filter(({ group }) => group === 'free');
  assert.equal(textOf(on(tree(), 'moves:free')), `Free time${free.filter(row => row.on).map(({ label }) => label).join(', ')}${free.filter(row => row.on).length} of ${free.length}`);
  assert.equal(textOf(on(tree(), 'moves:walk')), 'MovementWobbles', 'nothing to count where there is nothing to choose');
  assert.ok(!place.isOpen('moves:walk'));
});

test('the names beside a group are of the moves its count is about, also those that have no switch', async t => {
  const { tree, as } = await begin(t, ['clawd', 'bit'], 'clawd', { rows: () => [{ group: 'idle', label: 'Chats with you', buttons: [{ label: 'Chat', run() {} }] }] });
  as('groups');
  const said = key => ['what', 'count'].map(name => textOf(every(on(tree(), `moves:${key}`), isClass(name))[0]));
  const holds = () => { for (const key of ['travel', 'free', 'dances', 'attacks']) { const [names, count] = said(key); assert.equal(names.split(', ').length, Number(count.split(' ')[0]), `${key}: ${names}, ${count}`); } };
  holds();
  assert.deepEqual(said('attacks'), ['Tick off, Last to-do, Thinking star, Fights others, Ultracode', '5 of 5']);
  const [before, all] = said('free')[1].split(' of ').map(Number);
  press(tree(), 'moves:free');
  press(tree(), 'does:babies');
  press(tree(), 'moves:free');
  holds();
  assert.equal(said('free')[1], `${before - 1} of ${all}`);
  assert.ok(said('free')[0].endsWith('Chats with you') && !said('free')[0].includes('babies'));
});

test('a check mark changes that one switch, says so and has its Undo, and back as it was nothing is kept', async t => {
  const { tree, does, does_, said } = await begin(t), [one] = designs.bit.moves.idle, focus = `does:${one}`;
  assert.ok(isOn(tree(), focus));
  press(tree(), focus);
  assert.deepEqual([does_(), isOn(tree(), focus)], [{ [one]: false }, false]);
  assert.ok(every(tree(), props => props.key === one && isClass('off')(props)).length, 'its tile is pale');
  press(tree(), 'does:pointer');
  assert.deepEqual(does_(), { [one]: false, pointer: true });
  await does.undo(); await does.undo();
  assert.deepEqual([does_(), said.at(-1)], [{}, `Undone: Bit: ${textOf(on(tree(), `show:${one}:${one}`))}`]);
  press(tree(), focus); press(tree(), focus);
  assert.deepEqual(does_(), {});
});

test('one attack is always left, and says why it can’t be switched off', async t => {
  const { tree, does_, runtime } = await begin(t, ['ares', 'bit']), all = attackMoves(designs.ares).map(({ id }) => id), [first, ...others] = all;
  for (const id of others) { assert.equal(on(tree(), `does:${id}`).props['aria-disabled'], null); press(tree(), `does:${id}`); }
  assert.deepEqual(sorted(Object.keys(does_())), sorted(others));
  const last = on(tree(), `does:${first}`);
  assert.deepEqual([last.props['aria-disabled'], last.props.title], ['true', 'Keep at least one']);
  press(tree(), `does:${first}`);
  assert.ok(isOn(tree(), `does:${first}`), 'a press does nothing');
  assert.doesNotMatch(textOf(on(tree(), `show:${first}:${first}`)), /Keep/, 'and it isn’t written on its tile');
  press(tree(), `does:${others[0]}`);
  assert.equal(on(tree(), `does:${first}`).props['aria-disabled'], null);
  // (All of them off, as only a file changed by hand has it: then all count.)
  runtime.setCompanion('ares', { does: Object.fromEntries(all.map(id => [id, false])) });
  assert.ok(all.every(id => isOn(tree(), `does:${id}`)));
  press(tree(), `does:${first}`);
  assert.deepEqual([does_(), all.filter(id => isOn(tree(), `does:${id}`))], [{ [first]: false }, others]);
});

test('its only attack, how it walks and how it sleeps have nothing to switch', async t => {
  const { tree } = await begin(t, ['chrome']), checks = every(tree(), props => props.role === 'checkbox').map(node => node.props['data-focus']);
  assert.equal(attackMoves(designs.chrome).length, 0);
  assert.ok(checks.length > 5 && !checks.some(focus => ['does:walk', 'does:sleep', 'does:attack'].includes(focus)));
  assert.equal(on(tree(), 'show:attack:pests:bug').tag, 'button');
});

test('off for everyone: all four events lock their switches and say so', async t => {
  const { tree, runtime, does_ } = await begin(t, ['bit', 'clawd'], 'bit', { options: { events: { parties: false, fights: false, bugs: false, evil: false } } }), its = ['pests', 'party.host', 'party.join', 'fight.duel', 'fight.evil'];
  press(tree(), 'moves:basics');
  const locked = () => every(tree(), props => props.role === 'checkbox' && props['aria-disabled'] === 'true').map(node => node.props['data-focus'].slice(5));
  assert.deepEqual(sorted(locked()), sorted(its));
  for (const id of its) {
    assert.deepEqual([on(tree(), `does:${id}`).props.title, isOn(tree(), `does:${id}`)], ['Off for everyone', false], id);
    press(tree(), `does:${id}`);
  }
  assert.deepEqual(does_(), {}, 'a press does nothing');
  assert.equal(smallOf(on(tree(), 'show:fight.duel:fight.duel')), 'Off for everyone');
  const page = tree(), ref = on(page, 'does:fight.duel').props['aria-describedby'];
  assert.ok(ref && every(on(page, 'show:fight.duel:fight.duel'), props => props.id === ref).length === 1);
  runtime.setOptions({ events: { evil: true } });
  assert.deepEqual([locked(), isOn(tree(), 'does:fight.evil')], [[], true], 'on for everyone counts for one that nobody touched');
  press(tree(), 'does:fight.evil');
  assert.deepEqual([does_(), isOn(tree(), 'does:fight.evil')], [{ 'fight.evil': false }, false], 'and its own no stays a no');
  press(tree(), 'does:fight.evil');
  assert.deepEqual(does_(), {});
});

test('one that keeps still says that it does none of this by itself', async t => {
  const { tree, runtime } = await begin(t), notes = () => every(tree(), isClass('note')).map(textOf);
  assert.deepEqual(notes(), []);
  runtime.setCompanion('bit', { activity: 'still' });
  assert.deepEqual(notes(), [words('one.still')]);
});

test('a click plays it, and what plays now can be stopped', async t => {
  const { tree, played, at, said } = await begin(t, ['bit', 'clawd', 'ares']), [one] = designs.bit.moves.idle, focus = `show:${one}:${one}`;
  await press(tree(), focus);
  assert.deepEqual([played, said], [[['bit', one]], []]);
  at.playing = one;
  assert.deepEqual([on(tree(), focus).props['aria-pressed'], every(tree(), isClass('now')).map(node => node.props.key)], ['true', [one]]);
  await press(tree(), focus);
  assert.deepEqual(played.length, 2);
});

test('why one couldn’t be played is said, and stays in a few words until it’s played again', async t => {
  const { tree, at, said, place, played } = await begin(t), [one] = designs.bit.moves.idle, focus = `show:${one}:${one}`, says = async answer => { at.answer = { played: false, ...answer }; said.length = 0; await press(tree(), focus); return [said.at(-1), smallOf(on(tree(), focus))]; };
  assert.deepEqual(await says({ reason: 'partner', inPicture: true }), ['Needs another companion', 'Needs another companion']);
  assert.deepEqual(await says({ reason: 'room', inPicture: true }), ['Only works on your screen', 'No preview']);
  assert.deepEqual(await says({ reason: 'room', inPicture: false }), [words('reason.room'), '']);
  assert.deepEqual(await says({ reason: 'paused', inPicture: false }), [words('reason.paused'), '']);
  assert.deepEqual(await says({ reason: 'paused', inPicture: true }), [words('showFailed'), ''], 'the picture that is lost isn’t the companions that are paused');
  assert.deepEqual(await says({ reason: 'failed', inPicture: false }), [words('showFailed'), '']);
  assert.deepEqual(await says({ reason: 'replaced', inPicture: true }), [undefined, ''], 'one that was stopped');
  await says({ reason: 'partner', inPicture: true });
  place.go('one', { id: 'bit', tab: 'moves' });
  assert.doesNotMatch(textOf(on(tree(), focus)), /Needs/);
  // One the picture has no room for says so before, and plays on the screen.
  at.cannot = [one]; at.answer = { played: true, reason: null, inPicture: false }; said.length = played.length = 0;
  assert.equal(smallOf(on(tree(), focus)), 'No preview');
  assert.match(on(tree(), focus).props['aria-label'], /^Show me: .+\. No preview$/);
  await press(tree(), focus);
  assert.deepEqual([said, played], [['Only works on your screen'], [['bit', one]]]);
});

test('moves that are still on their way: it says so, asks once, and once more when it’s told to', async t => {
  const { tree, at, place, world } = await begin(t, ['bit'], 'bit', { ready: false });
  const { draw } = await import('../ui/menu/tree.js'), root = document.createElement('div');
  const alert = () => { draw(root, [tree()]); return root.querySelector('[role="alert"]'); };
  const error = alert();
  assert.equal(error.textContent, '');
  assert.match(textOf(tree()), /^Loading/);
  tree();
  assert.deepEqual(at.asked.map(({ ids }) => ids), [['bit']]);
  at.asked[0].fail(new Error('no line'));
  await new Promise(done => setImmediate(done));
  assert.ok(at.drawn > 0);
  assert.match(textOf(tree()), /couldn’t be loaded/);
  assert.equal(alert(), error);
  assert.equal(error.textContent, words('moves.failed'));
  const first = error.firstChild;
  assert.equal(alert().firstChild, first, 'a redraw leaves the announcement alone');
  assert.match(String(world.errors.splice(0)), /no line/);
  press(tree(), 'moves:again');
  assert.equal(alert(), error);
  assert.equal(error.textContent, '');
  assert.match(textOf(tree()), /^Loading/);
  assert.equal(at.asked.length, 2);
  at.asked[1].fail(new Error('still away'));
  await new Promise(done => setImmediate(done));
  assert.match(String(world.errors.splice(0)), /still away/);
  assert.equal(alert(), error);
  assert.notEqual(error.firstChild, first);
  assert.equal(error.textContent, words('moves.failed'));
  press(tree(), 'moves:again');
  assert.equal(alert().textContent, '');
  at.isReady = true;
  assert.ok(every(tree(), isClass('movetile')).length > 5);
  assert.equal(place.tab, 'moves');
});

test('a host’s own rows stand at the end of their group', async t => {
  let runs = 0;
  const { tree, played } = await begin(t, ['clawd'], 'clawd', { rows: () => [{ group: 'idle', label: 'Chats with you', buttons: [{ label: 'Chat', run: () => { runs++; } }] }] });
  const free = every(tree(), props => props['data-part'] === 'Free time')[0], last = every(free, isClass('movetile')).at(-1);
  assert.equal(textOf(last), 'Chats with you');
  await press(last, 'host:0:0');
  assert.deepEqual([runs, played], [1, []]);
});

test('Activity: the screen’s level by name, then its own ones, and Still', async t => {
  const { beside, at, place, runtime, does } = await begin(t, ['bit', 'clawd']), options = () => { place.pop = 'level'; const tree = beside(); place.pop = null; return { tree, buttons: every(at.laid, (props, node) => node.tag === 'button') }; };
  runtime.setOptions({ activity: 'calm' });
  assert.equal(textOf(beside()), 'ActivitySame as everyone (Calm)');
  const { buttons } = options();
  assert.deepEqual(buttons.map(textOf), ['Same as everyone (Calm)', 'LivelyAlmost never rests', 'NormalShort breaks', 'CalmLonger breaks', 'ChillMostly sits', 'BackgroundAlmost always sits', 'StillStays in one place']);
  buttons.at(-1).props.onclick();
  assert.deepEqual([runtime.getCompanion('bit').activity, textOf(beside())], ['still', 'ActivityStill']);
  options().buttons[0].props.onclick();
  assert.equal(runtime.getCompanion('bit').activity, null);
  await does.undo();
  assert.equal(runtime.getCompanion('bit').activity, 'still');
  place.turn({ tab: 'looks' });
  assert.equal(beside(), null);
});

test('a press on one switch leaves the others alone, whatever they are', async t => {
  const world = await live(['ares']), me = world.me('ares');
  t.after(() => world.close());
  assert.deepEqual(pressed(me, { id: 'jetpack' }, true), { jetpack: true });
  assert.deepEqual(pressed(me, { id: 'jetpack' }, false), { jetpack: null });
  assert.deepEqual(pressed(me, { id: 'lounge' }, false), { lounge: false });
});

test('temporary choices leave the saved switches alone until clicked', async t => {
  const { runtime, tree, place, does_ } = await begin(t, ['duck'], 'duck', { saved: { 'companion.duck': JSON.stringify({ activity: 'calm', does: { think: false } }) } });
  place.fold('moves:basics', true);
  const seen = () => ['think', 'chair'].map(id => isOn(tree(), `does:${id}`));
  assert.deepEqual(seen(), [false, true]);
  runtime.forNow('duck', { activity: 'still', does: { think: true, chair: false } });
  assert.deepEqual(seen(), [false, true]);
  const effective = () => ['think', 'chair'].map(id => can(runtime.inspect.all.duck, id));
  assert.deepEqual(effective(), [true, false]);
  assert.deepEqual(every(tree(), isClass('note')).map(textOf), []);
  press(tree(), 'does:chair');
  assert.deepEqual([effective(), does_()], [[true, false], { think: false, chair: false }]);
  press(tree(), 'does:chair');
  assert.deepEqual(effective(), [true, true]);
  press(tree(), 'does:think');
  assert.deepEqual(effective(), [true, true]);
  assert.deepEqual([seen(), does_()], [[true, true], {}]);
  assert.equal(isOn(tree(), 'does:party.host'), false);
  runtime.setOptions({ events: { parties: true } });
  assert.equal(isOn(tree(), 'does:party.host'), true);
  press(tree(), 'does:party.host');
  assert.deepEqual([can(runtime.inspect.all.duck, 'party.host'), does_()], [false, { 'party.host': false }]);
  press(tree(), 'does:party.host');
  assert.deepEqual([can(runtime.inspect.all.duck, 'party.host'), does_()], [true, {}]);
});
