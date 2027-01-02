// The editor's tab "Animations", without a page: which moves it shows for a drawing, which are on, gray or waiting, and what
// a click on one does (maker/editor/moves.js, and the actions around it in maker/editor/work.js).
//   node --test tools/editor-moves.test.mjs
import './lib/wear-design.mjs';                                // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cleanDesign } from '../engine/design-check.js';
import { MADE_DEFAULTS, MADE_MOVES } from '../engine/made-moves.js';
import { keyOf, momentsOf, picked } from '../maker/editor/moves.js';
import { createWork } from '../maker/editor/work.js';
import { GENERAL } from '../maker/film-moves.js';
import { build } from '../maker/plans/free.js';
import { cleanSource, keepPlay, setKind } from '../maker/source.js';
import { animated, playId } from './lib/made-plays.mjs';

const read = async name => cleanSource(JSON.parse(await readFile(new URL(`./maker/${name}.json`, import.meta.url), 'utf8')));
const [bit, clawd, dachshund, jellyfish, lamp] = (await Promise.all(['bit', 'clawd', 'dachshund', 'jellyfish', 'lamp'].map(read))).map(source => ({ ...source, picks: {} }));
const design = source => build(source, { name: '' }).design, rows = (source, table) => momentsOf(source, design(source), table);
const row = (source, as, table) => rows(source, table).find(one => one.as === as), ids = tiles => tiles.map(({ id }) => id);
const tile = (source, as, id, table) => row(source, as, table).tiles.find(one => one.id === id), click = (source, as, id, table) => picked(source, design(source), as, id, table);
// (Some of the drawings are of one kind and some of another: which is which.)
const kinds = { bit, clawd, dachshund, jellyfish, lamp };

test('a row for each moment, with what its kind of body does by itself on', () => {
  for (const [name, source] of Object.entries(kinds)) {
    const made = design(source), floats = source.kind === 'floats', all = rows(source);
    assert.deepEqual(all.map(({ as }) => as), floats ? ['fly', 'travel', 'sleep', 'fight', 'attack', 'win', 'lose', 'idle', 'dance', 'pointer'] : ['walk', 'hop', 'travel', 'sleep', 'fight', 'attack', 'win', 'lose', 'idle', 'dance', 'pointer'], name);
    for (const { as, on, several, tiles, waits } of all) {
      const does = [made.moves[as] ?? (several || ['win', 'lose'].includes(as) ? [] : null)].flat();
      assert.deepEqual(on, as === 'travel' && !does.length ? [GENERAL] : does, `${name}: ${as}`);
      assert.deepEqual(tiles.filter(one => one.on).length, on.length, `${name}: ${as}, each of them has a tile`);
      assert.deepEqual(waits, []);
      assert.equal(several, ['travel', 'idle', 'dance', 'fight'].includes(as));
      if (as === 'dance') assert.deepEqual([on, tiles], [[], []], 'the ready dances are in its settings');
    }
  }
  assert.equal(jellyfish.kind, 'floats'); assert.equal(clawd.kind, 'legs');
});

test('only fighters have rows for duels and their outcomes, without ready tiles', () => {
  const d = design(bit), quiet = { ...d, moves: { ...d.moves, no: ['fight.duel'] } };
  for (const as of ['fight', 'win', 'lose']) {
    assert.deepEqual(row(bit, as).tiles, []);
    assert.ok(!momentsOf(bit, quiet).some(one => one.as === as));
    assert.equal(keyOf(as, playId(1)), as === 'fight' ? `stage.${playId(1)}` : as);
  }
});

test('the same is on before the drawing has been built, and then nothing is gray', () => {
  for (const [name, source] of Object.entries(kinds)) {
    const early = momentsOf(source, null);
    if (name !== 'lamp') assert.deepEqual(early.map(({ as, on }) => [as, on]), rows(source).map(({ as, on }) => [as, on]), name);
    assert.ok(early.every(({ tiles }) => tiles.every(one => !one.needs)), name);
  }
});

test('moves for another kind of body, or with something nobody can add here, aren’t there', () => {
  for (const id of ['waft', 'swim', 'driftdown', 'hover', 'sting', 'none']) for (const one of rows(clawd)) assert.ok(!ids(one.tiles).includes(id), id);
  for (const id of ['leap', 'burrow', 'liedown', 'timber', 'flipdown']) for (const one of rows(jellyfish)) assert.ok(!ids(one.tiles).includes(id), id);
  assert.ok(!ids(row(jellyfish, 'travel').tiles).includes(GENERAL), 'and one that floats has no jetpack');
  const table = { ...MADE_MOVES, pose: { as: ['idle'], needs: { looks: ['proud'] } }, tail: { as: ['idle'], needs: { marks: ['tail'] } } };
  assert.ok(!ids(row(clawd, 'idle', table).tiles).some(id => ['pose', 'tail'].includes(id)));
});

test('a move that needs arms or legs is gray, and says where they are added', () => {
  const armless = { ...dachshund, front: { ...dachshund.front, arms: { how: 'none' } }, side: null };
  assert.deepEqual([tile(armless, 'attack', 'sword'), tile(armless, 'attack', 'swing')].map(({ needs, part, on }) => [needs, part, on]), [['arms', 'arms', false], ['wideArms', 'arms', false]]);
  assert.deepEqual(click(armless, 'attack', 'sword'), { source: armless, key: null, full: false }, 'a click on it picks nothing');
  // One that is to have legs and has none yet.
  const legless = { ...setKind(lamp, 'legs'), picks: {} }, made = design(legless);
  assert.deepEqual([tile(legless, 'walk', 'walk').needs, tile(legless, 'walk', 'walk').part], made.moves.walk === 'walk' ? [null, null] : ['legs', 'legs']);
  // One that isn't to have any isn't asked for them.
  if (dachshund.kind !== 'legs') assert.equal(tile(dachshund, 'walk', 'walk'), undefined);
  const without = setKind(clawd, 'noLegs');
  assert.equal(tile(without, 'walk', 'walk'), undefined);
  assert.equal(tile(without, 'hop', null), undefined, 'and its plain hop is the bounce');
});

test('one choice: another takes its place, and the one that is on only plays', () => {
  const first = click(clawd, 'sleep', 'dig');
  assert.deepEqual([first.source.picks, first.key], [{ sleep: 'dig' }, 'nap']);
  assert.deepEqual(row(first.source, 'sleep').on, ['dig']);
  const again = click(first.source, 'sleep', 'dig');
  assert.equal(again.source, first.source, 'no step'); assert.equal(again.key, 'nap');
  assert.equal(click(clawd, 'sleep', 'bed').key, 'bed');
  assert.deepEqual(click(clawd, 'hop', 'leap').source.picks, { hop: 'leap' });
  assert.deepEqual(click(click(clawd, 'hop', 'leap').source, 'hop', null).source.picks, {}, 'the plain hop is none of the moves');
});

test('with the pointer it plays one way: what everyone does, or one of three', () => {
  for (const [name, source] of Object.entries(kinds)) {
    const { several, on, opens, tiles } = row(source, 'pointer');
    assert.deepEqual([several, on, opens, ids(tiles), tiles.some(one => one.more || one.needs)], [false, [null], false, [null, 'nekochase', 'pointertag', 'fetchball'], false], `${name}: all of them fit it, and none is behind "More"`);
    const first = click(source, 'pointer', 'pointertag'), other = click(first.source, 'pointer', 'fetchball');
    assert.deepEqual([first.source.picks, first.key, design(first.source).moves.pointer], [{ pointer: 'pointertag' }, 'pointer', 'pointertag'], name);
    assert.deepEqual([other.source.picks, row(other.source, 'pointer').on, design(other.source).moves.pointer], [{ pointer: 'fetchball' }, ['fetchball'], 'fetchball'], `${name}: another takes its place`);
    const back = click(other.source, 'pointer', null);
    assert.deepEqual([back.source.picks, back.key, 'pointer' in design(back.source).moves], [{}, 'pointer', false], `${name}: what everyone does is none of the moves`);
    assert.equal(click(source, 'pointer', null).source, source, 'and is no step while it is on');
  }
});

test('several: each click puts one in or takes it out, and taking out plays nothing', () => {
  const more = click(clawd, 'idle', 'popup');
  assert.deepEqual([more.source.picks.idle, more.key], [[...MADE_DEFAULTS.legs.idle, 'popup'], 'popup'], 'with those it had by itself');
  const less = click(more.source, 'idle', 'topple');
  assert.deepEqual([less.source.picks.idle, less.key], [['peekaboo', 'colorcycle', 'popup'], null]);
  let none = clawd;
  for (const id of MADE_DEFAULTS.legs.idle) none = click(none, 'idle', id).source;
  assert.deepEqual([none.picks.idle, row(none, 'idle').on], [[], []], 'nothing at all is fine too');
});

test('the general ways to travel are on while it has none of its own', () => {
  const own = click(clawd, 'travel', 'teleport').source;
  assert.deepEqual(row(own, 'travel').on, ['teleport']);
  const back = click(own, 'travel', GENERAL);
  assert.deepEqual([back.source.picks.travel, back.key, row(back.source, 'travel').on], [[], 'jetpack', [GENERAL]]);
  assert.equal(click(clawd, 'travel', GENERAL).source, clawd, 'and a click on them then only plays');
  assert.deepEqual(row(click(own, 'travel', 'teleport').source, 'travel').on, [GENERAL], 'taking the last one out is the same');
});

test('one that floats always keeps a way that goes up', () => {
  assert.equal(tile(jellyfish, 'travel', 'fly').stays, true);
  assert.equal(click(jellyfish, 'travel', 'fly').source, jellyfish);
  const down = click(jellyfish, 'travel', 'driftdown').source;
  assert.deepEqual([...row(down, 'travel').on].sort(), ['driftdown', 'fly']);
  assert.equal(tile(down, 'travel', 'fly').stays, true, 'one that only goes down isn’t enough');
  const swims = click(jellyfish, 'travel', 'swim').source;
  assert.equal(tile(swims, 'travel', 'fly').stays, false);
  const only = click(swims, 'travel', 'fly').source;
  assert.deepEqual(row(only, 'travel').on, ['swim']);
  // Without any of its own it has the one it had before, and that is on, whatever is picked.
  assert.deepEqual(row(click(only, 'travel', 'swim').source, 'travel').on, ['fly']);
});

test('a pick that doesn’t fit waits, and is on again once it fits', () => {
  const armed = { ...clawd, picks: { attack: 'sword' } }, armless = { ...armed, front: { ...armed.front, arms: { how: 'none' } }, side: null };
  assert.deepEqual([row(armed, 'attack').on, row(armed, 'attack').waits], [['sword'], []]);
  const { on, waits, tiles } = row(armless, 'attack');
  assert.deepEqual([on, waits], [['stomp'], [{ id: 'sword', needs: 'arms' }]]);
  assert.ok(tiles.find(one => one.id === 'sword').waits);
  // A click on what it does until then takes the place of the one that waits.
  assert.deepEqual(click(armless, 'attack', 'stomp').source.picks, { attack: 'stomp' });
  // One of several waits on in the list.
  const floated = { ...setKind(clawd, 'floats'), picks: { travel: ['leap', 'teleport'] } };
  assert.deepEqual([row(floated, 'travel').on, row(floated, 'travel').waits], [['teleport'], [{ id: 'leap', needs: 'ground' }]]);
  assert.deepEqual(click(floated, 'travel', 'swim').source.picks.travel, ['leap', 'teleport', 'swim']);
  const landed = { ...clawd, picks: { travel: ['swim'] } };
  assert.deepEqual([row(landed, 'travel').on, row(landed, 'travel').waits], [[GENERAL], [{ id: 'swim', needs: 'floats' }]]);
  assert.deepEqual(click(landed, 'travel', GENERAL).source.picks.travel, ['swim'], 'the general ways leave it waiting');
  // None of the picks fits: what it does by itself is on, and that is what a click changes.
  const table = { ...MADE_MOVES, wave: { as: ['idle'], needs: { arms: true } } }, shy = { ...armless, picks: { idle: ['peekaboo'] } };
  assert.deepEqual(click(shy, 'idle', 'peekaboo', table).source.picks.idle, []);
});

const FULL = { ...clawd, picks: { idle: ['topple', 'popup', ...Object.keys(MADE_MOVES).filter(id => MADE_MOVES[id].as.includes('idle') && MADE_MOVES[id].more).slice(0, 10)] } };
test('a pick nobody knows, or one for another moment, is none: what everyone does is on', () => {
  for (const pointer of ['laserdot', 'topple', ['nekochase'], 5, null]) {
    const source = cleanSource({ ...clawd, picks: { sleep: 'dig', pointer } });
    assert.deepEqual([source.picks, row(source, 'pointer').on], [{ sleep: 'dig' }, [null]], JSON.stringify(pointer));
    // The same in a design, from a file somebody else wrote.
    const { design: checked } = cleanDesign({ ...design(clawd), moves: { ...design(clawd).moves, pointer } }, { made: true });
    assert.equal(checked.moves.pointer, undefined, JSON.stringify(pointer));
    assert.deepEqual(momentsOf(source, checked).at(-1).on, [null]);
  }
});

test('twelve are the most, and then nothing changes', () => {
  assert.deepEqual([FULL.picks.idle.length, cleanSource(FULL).picks.idle], [12, FULL.picks.idle]);
  assert.deepEqual(click(FULL, 'idle', 'camouflage'), { source: FULL, key: null, full: true });
  assert.equal(click(FULL, 'idle', 'topple').source.picks.idle.includes('topple'), false, 'one can still be taken out');
});

test('heads and "More": calm ones first, and "More" opens by itself for one that is on', () => {
  const table = { peekaboo: { as: ['idle'], mood: 'funny' }, topple: { as: ['idle'], mood: 'magic', more: true }, tailchase: { as: ['idle'], mood: 'calm' }, popup: { as: ['idle'], more: true, mood: 'calm' }, colorcycle: { as: ['idle'] }, camouflage: { as: ['idle'], more: true, mood: 'magic' } };
  const quiet = { ...clawd, picks: { idle: ['peekaboo'] } }, one = row(quiet, 'idle', table);
  assert.deepEqual(ids(one.tiles), ['tailchase', 'peekaboo', 'colorcycle', 'popup', 'topple', 'camouflage']);
  assert.deepEqual(one.tiles.map(({ mood, more }) => [mood, more]), [['calm', false], ['funny', false], [null, false], ['calm', true], ['magic', true], ['magic', true]]);
  assert.equal(one.opens, false);
  assert.equal(row({ ...clawd, picks: { idle: ['topple'] } }, 'idle', table).opens, true);
});

test('of the moves there are, few enough stand in front of "More", and each one for a rest has its mood', () => {
  for (const [name, source] of Object.entries(kinds)) for (const { as, tiles, opens } of rows(source)) {
    const front = tiles.filter(one => !one.more && one.id !== null && one.id !== GENERAL), behind = tiles.filter(one => one.more);
    assert.ok(front.length <= 6 && front.length + behind.length <= 40, `${name}, ${as}: ${front.length} and ${behind.length}`);
    // (With the pointer, and for how it looks when it flies, there are so few that all of them stand in front.)
    assert.deepEqual([behind.length > 0, opens, tiles.slice(tiles.length - behind.length)], [!['pointer', 'fly', 'dance', 'fight', 'win', 'lose'].includes(as), false, behind], `${name}, ${as}: the others come after them`);
    if (as === 'idle') assert.ok(tiles.every(({ mood }) => mood), `${name}: ${ids(tiles.filter(({ mood }) => !mood))}`);
  }
  const far = click(clawd, 'idle', 'constellation');
  assert.deepEqual([far.key, row(far.source, 'idle').opens], ['constellation', true]);
});

test('every move has a Show me key', () => {
  for (const [id, { as }] of Object.entries(MADE_MOVES)) for (const place of as) assert.equal(typeof keyOf(place, id), 'string', `${place} ${id}`);
  assert.deepEqual([keyOf('walk', 'roll'), keyOf('hop', null), keyOf('sleep', 'grave'), keyOf('attack', 'bite'), keyOf('travel', 'fly'), keyOf('idle', 'popup'), keyOf('pointer', 'fetchball'), keyOf('pointer', null)], ['near', 'hop', 'nap', 'pests:bug', 'fly', 'popup', 'pointer', 'pointer']);
});

// ---------- in the editor ----------
const at = (source = clawd) => { const kept = [], work = createWork({ source, name: 'Bo' }, { kept: about => kept.push(about) }); return { work, kept }; };

test('a click is one step that plays, and Undo takes it back without playing', () => {
  const { work, kept } = at();
  work.tab('moves'); work.moment('sleep');
  assert.deepEqual([work.state().tab, work.state().moment, kept.length], ['moves', 'sleep', 0], 'opening is no step');
  work.animate('sleep', 'dig');
  assert.deepEqual([kept.length, work.now().source.picks.sleep, work.plays().key, work.plays().about], [1, 'dig', 'nap', work.now()]);
  const played = work.plays();
  work.animate('sleep', 'dig');
  assert.equal(kept.length, 1, 'the same one again is no step');
  assert.notEqual(work.plays(), played, 'but it plays again');
  work.undo();
  assert.deepEqual([work.now().source.picks, work.plays()], [{}, null]);
  work.redo();
  assert.deepEqual([work.now().source.picks.sleep, work.plays()], ['dig', null]);
  assert.deepEqual([work.state().tab, work.state().moment], ['moves', 'sleep'], 'and the row stays open');
  work.moment('sleep');
  assert.equal(work.state().moment, null, 'a second click closes it');
});

test('one that is taken out plays nothing', () => {
  const { work } = at();
  work.animate('idle', 'popup'); assert.equal(work.plays().key, 'popup');
  work.animate('idle', 'popup'); assert.equal(work.plays(), null);
});

test('"Needs arms" leads to the row for them, in front, and adds nothing', () => {
  const { work, kept } = at(), before = work.now();
  work.look('side'); work.tab('moves'); work.moment('attack');
  work.needs('arms');
  assert.deepEqual([work.state().tab, work.state().about, work.state().view, work.state().moment], ['body', 'arms', 'front', 'attack']);
  assert.deepEqual([kept.length, work.now()], [0, before]);
});

test('of two arms one is enough for a sword: it waits only when both are gone, and Undo has it on again', () => {
  const armless = { ...dachshund, front: { ...dachshund.front, arms: { how: 'none' } }, side: { from: 'front' } }, { work } = at(cleanSource(armless));
  const attack = () => { const { on, waits } = row(work.now().source, 'attack'); return [on.join(), waits.map(({ needs }) => needs).join()]; };
  work.needs('arms'); work.ready('block');
  assert.equal(work.marks().filter(one => one.how !== 'turn').length, 2);
  for (const id of ['swing', 'sword']) work.animate('attack', id);
  if (work.state().mirror) work.mirror();
  work.away('arms:0');
  assert.equal(work.now().source.front.arms.only, 'right');
  assert.deepEqual(attack(), ['sword', '']);
  work.away('arms:1');
  assert.deepEqual([work.now().source.front.arms.how, work.now().source.picks.attack, attack()], ['none', 'sword', ['stomp', 'arms']]);
  work.undo();
  assert.deepEqual([attack(), work.plays()], [['sword', ''], null]);
});

test('the other tab closes what was open of its body, and the grid colors with both', () => {
  const { work, kept } = at();
  work.known('eyes'); work.tab('moves');
  assert.equal(work.state().about, null); assert.deepEqual(work.marks(), []);
  work.choose('#112233'); work.press([0, 0]);
  assert.equal(kept.length, 1); assert.equal(work.state().tab, 'moves');
});

test('where an animation somebody made plays, no tile is on, and a click on any of them takes its place', () => {
  const { sleep, attack } = design(bit).moves;
  for (const [as, usual] of [['sleep', sleep], ['attack', attack]]) {
    const source = keepPlay(bit, animated(bit, as, 1)).source, own = row(source, as);
    assert.deepEqual([own.on, own.own, own.waits, own.tiles.filter(one => one.on)], [[], [playId(1)], [], []], as);
    const back = click(source, as, usual);
    assert.deepEqual([back.source.picks[as], row(back.source, as).on, row(back.source, as).own], [usual, [usual], []], as);
    assert.deepEqual(back.source.plays, source.plays, 'it is still there');
  }
});

test('for now and then an animation somebody made stays picked beside the tiles, also one that can\'t play', () => {
  const usual = row(bit, 'idle').on, mine = playId(1), source = keepPlay(bit, animated(bit, 'idle', 1)).source, alone = { ...source, picks: { idle: [mine] } };
  assert.ok(usual.length > 1);
  assert.deepEqual([row(alone, 'idle').on, row(alone, 'idle').own], [[], [mine]]);
  assert.deepEqual(click(alone, 'idle', 'topple').source.picks.idle, [mine, 'topple']);
  // It is one square wider than the body, so it's what it does by itself that is on.
  const wider = { ...alone, plays: alone.plays.map(play => ({ ...play, pictures: play.pictures.map(one => ({ ...one, art: one.art.map(line => `${line}.`) })) })) };
  assert.deepEqual([design(wider).plays, row(wider, 'idle').on], [undefined, usual]);
  assert.deepEqual(click(wider, 'idle', usual[0]).source.picks.idle, [mine, ...usual.slice(1)]);
});

test('a thirteenth is no step, and the row says so until the next thing somebody does', () => {
  const { work, kept } = at(FULL);
  work.animate('idle', 'camouflage');
  assert.deepEqual([work.state().message, kept.length, work.plays()], [{ at: 'moves', key: 'twelve' }, 0, null]);
  work.moment('idle');
  assert.equal(work.state().message, null);
});
