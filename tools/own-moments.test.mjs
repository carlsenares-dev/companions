import { design, startLive } from './live-runtime.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { LONGEST, MOMENTS, PICKED } from '../engine/play-moments.js';
import { cleanAnimation, writeAnimation } from '../engine/own-file.js';
import { readKept, writeMade } from '../engine/made-file.js';
import { picksOf } from '../engine/made-source.js';
import { cleanDesign } from '../engine/design-check.js';
import { arrive, hopTo, travelTo } from '../engine/travel.js';
import { defeat, duel } from '../engine/fights.js';
import { duelOn } from '../engine/duel.js';
import { FLOOR, discoverLedges } from '../engine/world.js';
import { props } from '../engine/stage.js';
import { ability } from '../engine/abilities.js';
import { can, canByDefault, ownTravel } from '../engine/catalog.js';
import { play as playWithPointer } from '../engine/pointer-play.js';
import { pointerInput } from '../engine/pointer.js';
import { layOwn } from '../engine/own-play.js';
import { build } from '../maker/plans/free.js';
import { createDrafts } from '../maker/drafts.js';
import { createWork } from '../maker/editor/work.js';
import { ownPicked } from '../maker/editor/own-moves.js';
import { keepPlay, pickPlay, pickedOf } from '../maker/source.js';
import { small } from './lib/drawn-skins.mjs';
import { earlierApp } from './lib/earlier-app.mjs';
import * as hostile from './lib/hostile-designs.mjs';
import { settle, skinWindows } from './lib/skin-windows.mjs';
import { leaningOf, madeId } from './lib/our-plays.mjs';

const MORE = { hop: 4000, travel: 8000, pointer: 8000, win: 5000, lose: 5000 };
const ID = 'my-000000000001';
function fileOf(base, as, options) {
  const { play: { times, ...play }, ...file } = leaningOf(base, 'idle', options);
  return { ...file, play: { ...play, as, name: `Own ${as}` } };
}
const exampleOf = (source, as) => fileOf({ ...build(source).design, id: 'bit' }, as);

for (const as of MOMENTS) test(`the ${as} tile picks a removed choice again`, () => {
  const air = as === 'fly', source = small(undefined, { kind: air ? 'floats' : 'legs' });
  const file = leaningOf(design(air ? 'jellyfish' : 'bit'), as);
  const kept = keepPlay(source, file);
  assert.ok(kept.picked);
  const off = pickPlay(kept.source, ID, false);
  assert.equal(pickedOf(off).length, 0);
  const again = ownPicked(off, ID);
  assert.equal(pickedOf(again.source)[0]?.id, ID);
});

test('settings preserve every picked moment, with or without a file', async () => {
  const live = await startLive({ options: { companions: ['bit'], alive: false }, designs: { bit: design('bit') } });
  try {
    const plays = Object.fromEntries(MOMENTS.map(as => [as, ID]));
    live.runtime.setCompanion('bit', { plays });
    const expected = Object.fromEntries(PICKED.map(as => [as, ID]));
    assert.deepEqual(Object.keys(expected), ['walk', 'fly', 'sleep', 'attack', 'hop', 'pointer', 'win', 'lose']);
    assert.deepEqual(live.runtime.getCompanion('bit').plays, expected);
    assert.deepEqual(JSON.parse(live.saved.get('companion.bit')).plays, expected);
  } finally { await live.stop(); }
});

for (const [as, longest] of Object.entries(MORE)) test(`${as} round limit in the animation and companion readers`, () => {
  assert.equal(LONGEST[as], longest);
  const base = design('bit'), file = fileOf(base, as);
  const pictures = file.play.pictures.map(one => ({ ...one, ms: longest / 2 }));
  const accepted = { for: 'bit', ...file, play: { ...file.play, pictures } };
  assert.equal(readKept(writeAnimation(accepted)).play.as, as);
  const over = { ...accepted, play: { ...accepted.play, pictures: pictures.with(0, { ...pictures[0], ms: pictures[0].ms + 1 }) } };
  assert.equal(cleanAnimation(over), null);
  const { design: laid, left } = layOwn(base, [accepted]);
  assert.deepEqual(left, []);
  assert.equal(laid.plays[0].as, as);
  const source = small(), example = exampleOf(source, as);
  const kept = keepPlay(source, { ...example, play: { ...example.play, pictures: example.play.pictures.map(one => ({ ...one, ms: longest / 2 })) } });
  assert.equal(kept.picked, true);
  const companion = { ...build(kept.source).design, id: ID };
  const read = readKept(writeMade({ design: companion }));
  assert.equal(read.locked, false);
  assert.equal(read.design.plays[0].as, as);
  const [play] = companion.plays, steps = play.steps.with(0, [play.steps[0][0], play.steps[0][1] + 1]);
  assert.equal(cleanDesign({ ...companion, plays: [{ ...play, steps }] }, { made: true }).design.plays, undefined);
  assert.equal(cleanDesign(hostile.withRound(as, longest / 4)).design.plays[0].as, as);
  assert.equal(cleanDesign(hostile.withRound(as, longest / 4 + 1)).design.plays, undefined);
});

test('an earlier reader locks a companion with an unknown moment', async t => {
  const app = process.env.EARLIER ? await earlierApp(process.env.EARLIER, ['engine/made-file.js']) : null;
  if (!app) return t.skip('only with EARLIER, a commit that is here');
  try {
    const old = await app.load('engine/made-file.js'), source = small(), example = exampleOf(source, 'hop');
    const kept = keepPlay(source, example).source, text = writeMade({ design: { ...build(kept).design, id: ID }, source: kept });
    assert.equal(old.readKept(text, { source: true }).locked, true);
    assert.equal(readKept(text, { source: true }).locked, false);
  } finally { await app.close(); }
});

test('source picks keep ready names beside animation ids and cap their combined length', () => {
  const travel = ['leap', ...Array.from({ length: 12 }, (_, i) => madeId(i + 10))];
  const picks = { hop: ID, travel, pointer: ID, win: ID, lose: ID };
  assert.deepEqual(picksOf(picks), { ...picks, travel: travel.slice(0, 12) });
});

test('only an opted-in hop shows the pictures and a cut clears their shape', async () => {
  const bit = design('bit'), live = await startLive({ options: { companions: ['bit'], alive: false }, designs: { bit } });
  try {
    const { runtime, all: { bit: me }, step, until } = live;
    const file = fileOf(bit, 'hop');
    runtime.setOwn('bit', { animations: [file] });
    runtime.setCompanion('bit', { plays: { hop: file.play.id } });
    await step(5);
    const showing = () => me.pose.variant?.startsWith(file.play.id);
    runtime.commands.run(me, g => hopTo(() => ({ x: me.x, y: me.y }), g));
    for (let i = 0; i < 32; i++) { await step(); assert.ok(!showing()); }
    assert.ok(runtime.showMe.list('bit').some(one => one.key === 'hop'));
    runtime.commands.run(me, g => travelTo({ ledge: FLOOR, dx: me.x + 45, rest: 'stand' }, g, 'hop', true));
    assert.ok(await until(showing, 30));
    assert.ok(me.jump > 0);
    assert.notEqual(me.shape.bw, me.shapes.normal.bw);
    runtime.setCompanion('bit', { plays: {} });
    assert.ok(!showing());
    assert.equal(me.shape.bw, me.shapes.normal.bw);
    assert.ok(await until(() => !me.moving, 60));
    assert.equal(me.jump, 0);
  } finally { await live.stop(); }
});

for (const cut of ['switched off', 'broken']) test(`named travel preserves ready defaults and finishes its glide after it is ${cut}`, async () => {
  const original = design('bit'), bit = { ...original, moves: { ...original.moves, travel: [] } };
  const live = await startLive({ options: { companions: ['bit'], alive: false }, designs: { bit } });
  try {
    const { runtime, all: { bit: me }, step, until } = live, file = fileOf(bit, 'travel', { view: 'side' });
    runtime.setOwn('bit', { animations: [file] });
    await step(5);
    arrive(me, { ledge: FLOOR, dx: 350, rest: 'stand' });
    const name = `bit.${file.play.id}`;
    assert.ok(ownTravel(me.design).includes(name));
    assert.equal(typeof ability(name).travel, 'function');
    assert.equal(ability(name).idle, undefined);
    assert.equal(canByDefault(me.design, 'jetpack'), true);
    assert.ok(runtime.showMe.list('bit').some(one => one.key === name));
    const x = me.x > 400 ? me.x - 150 : me.x + 150, showing = () => me.pose.variant?.startsWith(file.play.id);
    const spot = { ledge: FLOOR, dx: x - FLOOR.geom().x1, rest: 'stand' };
    assert.equal(ability(name).goes(me, spot), true);
    // (Its pictures are two squares wider than it is, and here somebody's text is right beside it.)
    const line = { ...FLOOR, geom: () => ({ ...FLOOR.geom(), x2: x + 7 * me.s, room: 500 }) };
    assert.equal(ability(name).goes(me, { ...spot, ledge: line }), false);
    runtime.commands.run(me, g => travelTo(spot, g, name));
    assert.ok(await until(showing, 30));
    if (cut === 'switched off') runtime.setCompanion('bit', { does: { [name]: false } });
    else {
      Object.defineProperty(me.design.plays[0], 'steps', { get() { throw new Error('Picture unavailable'); } });
      await step();
      assert.deepEqual(runtime.getOwn('bit').rests, [{ id: file.play.id, why: 'wrong' }]);
      assert.deepEqual(live.errors.map(error => error.message), ['Picture unavailable']);
    }
    assert.ok(!showing());
    assert.ok(await until(() => !me.moving, 250));
    assert.equal(me.x, x);
  } finally { await live.stop(); }
});

test('a thirteenth travel pick is kept and reports that it is off', () => {
  const source = small(), file = exampleOf(source, 'travel');
  const travel = ['leap', ...Array.from({ length: 11 }, (_, i) => madeId(i + 10))];
  const result = keepPlay({ ...source, picks: { travel } }, file);
  assert.equal(result.problem, null);
  assert.equal(result.picked, false);
  assert.equal(result.says, 'twelve');
  assert.deepEqual(result.source.picks.travel, travel);
  assert.equal(result.source.plays[0].id, file.play.id);
});

test('a travel animation stays in the source when the companion changes to a flier', () => {
  const source = small(), file = exampleOf(source, 'travel');
  const kept = keepPlay(source, file).source, flies = { ...kept, kind: 'floats', height: 2 };
  const built = build(flies);
  assert.deepEqual(built.plays, [{ id: file.play.id, why: 'kind' }]);
  assert.equal(built.design.plays, undefined);
  const reopened = readKept(writeMade({ design: { ...built.design, id: ID }, source: flies }), { source: true });
  assert.equal(reopened.source.plays[0].as, 'travel');
  assert.deepEqual(reopened.source.picks.travel, [file.play.id]);
});

test('using a new pointer animation overrides a made companion’s saved off switch', async () => {
  const window = await skinWindows().start(), { made, runtime } = window;
  try {
    const id = madeId(11), initial = small();
    assert.equal((await made.addDrawn(id, { source: initial, design: build(initial).design })).id, id);
    runtime.setCompanion(id, { does: { pointer: false } });
    await runtime.isSaved(id);
    const { source } = keepPlay(initial, exampleOf(initial, 'pointer'));
    const saved = await made.changeDrawn(id, { source, design: build(source).design }, () => true);
    assert.equal(saved.source.picks.pointer, ID);
    assert.equal(runtime.getCompanion(id).does.pointer, true);
  } finally { window.close(); }
});

for (const before of [true, false]) test(`a made companion's pointer choice and switch share a step from ${before}`, async () => {
  const window = await skinWindows().start(), { made, runtime } = window;
  try {
    const id = madeId(11), file = exampleOf(small(), 'pointer'), initial = keepPlay(small(), file).source;
    assert.equal((await made.addDrawn(id, { source: initial, design: build(initial).design })).id, id);
    const set = async on => { runtime.setCompanion(id, { does: { pointer: on } }); await runtime.isSaved(id); };
    const save = async (work, expected) => {
      const { source } = work.now();
      const done = await made.changeDrawn(id, { source, design: build(source).design, enablePointer: work.pointer() }, () => true);
      assert.equal(done.id, id);
      assert.equal(runtime.getCompanion(id).does.pointer, expected);
    };
    for (const way of ['use', 'tile', 'restore']) {
      await set(before);
      const work = createWork({ source: initial });
      if (way === 'restore') { work.removeOwn(ID); work.undo(); }
      else {
        if (way === 'use') work.visited({ source: keepPlay(initial, file, { pick: true }).source, id: ID, used: true });
        else work.animateOwn(ID);
        const pressed = work.now();
        work.undo();
        assert.equal(work.pointer(pressed), true, 'the step handed to Use it while its check is running');
        assert.equal(work.pointer(), false);
        assert.equal(runtime.getCompanion(id).does.pointer, before);
        work.redo();
      }
      assert.equal(work.pointer(), way !== 'restore');
      await save(work, way === 'restore' ? before : true);
    }
    await set(false);
    const source = pickPlay(initial, ID, false);
    await made.changeDrawn(id, { source, design: build(source).design }, () => true);
    assert.equal(runtime.getCompanion(id).does.pointer, false);
    const picked = pickPlay(source, ID);
    await made.changeDrawn(id, { source: picked, design: build(picked).design }, () => true);
    assert.equal(runtime.getCompanion(id).does.pointer, true);
  } finally { window.close(); }
});

test('a draft keeps the wish that “Use it” switches pointer play on, until that is on', async t => {
  const window = await skinWindows().start(), { made, runtime, host } = window, id = madeId(11), { source } = keepPlay(small(), exampleOf(small(), 'pointer')), { design } = build(source);
  const set = async pointer => { runtime.setCompanion(id, { does: { pointer } }); await runtime.isSaved(id); }, own = () => runtime.getCompanion(id).does.pointer;
  t.after(() => window.close());
  assert.equal((await made.addDrawn(id, { source, design })).id, id);
  await set(false);
  // Somebody clicks the one that is picked already, and leaves.
  const leaves = async drafts => {
    const { source: found, name, enablePointer } = await drafts.open(id), work = createWork({ source: found, name, enablePointer });
    work.animateOwn(ID);
    const step = work.now(), kept = drafts.keep(id, step.source, step.name, { enablePointer: work.pointer() });
    await drafts.flush();
    assert.equal((await kept).became, 'kept');
  };
  await leaves(window.drafts);
  window.drafts.stop();
  // Another page, with nothing but the files.
  const drafts = createDrafts({ host, made });
  t.after(() => drafts.stop());
  await drafts.ready;
  assert.deepEqual(drafts.all().map(one => one.id), [id], 'it’s an unfinished one, though the drawing is the same');
  const { from, enablePointer, ...found } = await drafts.open(id), work = createWork({ ...found, enablePointer });
  assert.deepEqual([from, enablePointer, work.pointer(), own()], ['draft', true, true, false]);
  assert.equal((await drafts.use(id, { design, source: work.now().source, name: work.now().name, enablePointer: work.pointer() })).became, 'kept');
  assert.deepEqual([own(), drafts.all()], [true, []]);
  assert.deepEqual((await drafts.open(id)).from, 'companion');
  // Switched on some other way there is nothing left of it, and one from before that never said so is as it was.
  await set(false);
  await leaves(drafts);
  assert.equal(drafts.all().length, 1);
  await set(true);
  assert.deepEqual([drafts.all(), (await drafts.open(id)).from], [[], 'companion']);
});

test('removing the picked animation takes its request to switch on with it', () => {
  const { source } = keepPlay(small(), exampleOf(small(), 'pointer')), work = createWork({ source });
  work.animateOwn(ID);
  assert.equal(work.pointer(), true);
  work.removeOwn(ID);
  assert.equal(work.pointer(), false);
  work.undo();
  assert.equal(work.pointer(), true);
  work.redo();
  assert.equal(work.pointer(), false);
});

test('a drawing replaced before the answer cannot switch on pointer play for its replacement', async () => {
  const world = skinWindows(), window = await world.start(), { made, runtime } = window;
  try {
    const id = madeId(11), initial = small();
    assert.equal((await made.addDrawn(id, { source: initial, design: build(initial).design })).id, id);
    runtime.setCompanion(id, { does: { pointer: false } });
    await runtime.isSaved(id);
    const was = world.files.made.get(id), { source } = keepPlay(initial, exampleOf(initial, 'pointer'));
    window.hook = async (go, what) => {
      const answer = await go();
      if (what === 'made.save') await world.disk.save(id, was, answer.rev);
      return answer;
    };
    const saved = await made.changeDrawn(id, { source, design: build(source).design }, () => true);
    assert.equal(saved.id, id);
    assert.equal(made.drawing(id).source.picks.pointer, initial.picks.pointer);
    assert.equal(runtime.getCompanion(id).does.pointer, false);
  } finally { window.close(); }
});

test('a pointer file restored after switching it off needs no settings write', async () => {
  const window = await skinWindows().start(), { animations, runtime } = window;
  try {
    const { id } = await animations.open('bit', { as: 'pointer' });
    const file = fileOf(design('bit'), 'pointer');
    await animations.use('bit', id, { ...file, play: { ...file.play, id }, name: 'Play' });
    runtime.setCompanion('bit', { does: { pointer: false } });
    await runtime.isSaved('bit');
    const { rev } = await animations.remove('bit', id);
    const saves = () => window.asked.filter(([what]) => what === 'settings.save').length, before = saves();
    const back = await animations.restore('bit', id, rev);
    assert.equal(animations.list('bit').animations[0].id, id);
    assert.deepEqual([back.refused, saves(), runtime.getCompanion('bit').does.pointer], [undefined, before, false]);
  } finally { window.close(); }
});

test('using and clicking enable pointer play, restoring keeps the switch set in the other window', async () => {
  const world = skinWindows(), a = world.open(), b = world.open();
  try {
    const make = a.animations, other = b.animations;
    await Promise.all([make.ready, other.ready]);
    const { id } = await make.open('bit', { as: 'pointer' });
    const file = fileOf(design('bit'), 'pointer');
    assert.equal((await make.use('bit', id, { ...file, play: { ...file.play, id }, name: 'Play' })).id, id);
    await settle();
    assert.deepEqual(b.runtime.getCompanion('bit').plays, { pointer: id });
    assert.equal(b.runtime.getCompanion('bit').does.pointer, true);
    assert.equal(a.asked.filter(([what]) => what === 'settings.save').length, 1);
    await other.pick('bit', 'pointer', null);
    assert.equal(a.runtime.getCompanion('bit').does.pointer, true);
    b.runtime.setCompanion('bit', { does: { pointer: false } });
    await b.runtime.isSaved('bit');
    await make.pick('bit', 'pointer', id);
    assert.equal(b.runtime.getCompanion('bit').does.pointer, true);
    await other.pick('bit', 'pointer', null, { evenGone: true, pointerSwitch: false });
    assert.deepEqual(a.runtime.getCompanion('bit').plays, {});
    assert.equal(a.runtime.getCompanion('bit').does.pointer, false);
    await make.pick('bit', 'pointer', id);
    const gone = await make.remove('bit', id);
    b.runtime.setCompanion('bit', { does: { pointer: false } });
    await b.runtime.isSaved('bit');
    await make.restore('bit', id, gone.rev);
    assert.equal(b.runtime.getCompanion('bit').does.pointer, false);
    await make.remove('bit', id);
    b.runtime.setCompanion('bit', { does: { pointer: false } });
    await b.runtime.isSaved('bit');
    const { rows } = await b.drafts.deleted();
    assert.equal((await b.drafts.restoreDeleted(rows.find(one => one.id === id))).id, id);
    assert.equal(a.runtime.getCompanion('bit').does.pointer, false);
  } finally { a.close(); b.close(); }
});

test('Show me faces a pointer over an unreachable window and plays in place', async () => {
  const bit = design('bit'), surfaces = [{ id: 'high', kind: 'edge', x1: 120, x2: 1050, y: 180 }];
  const live = await startLive({ options: { companions: ['bit'], alive: false }, designs: { bit }, surfaces });
  try {
    const { runtime, all: { bit: me }, step, until } = live, file = fileOf(bit, 'pointer', { view: 'side' });
    runtime.setOwn('bit', { animations: [file] });
    runtime.setCompanion('bit', { plays: { pointer: file.play.id } });
    await step(5);
    arrive(me, { ledge: FLOOR, dx: 620, rest: 'stand' });
    const x = me.x;
    pointerInput({ type: 'move', x: x - 100, y: 110 });
    const done = runtime.showMe.play('bit', 'pointer');
    const showing = () => me.pose.variant?.startsWith(file.play.id);
    assert.ok(await until(showing, 30));
    await step(100);
    assert.ok(showing());
    assert.equal(me.face, -1);
    assert.equal(me.x, x);
    assert.ok(await until(() => !showing(), 210));
    await step(30);
    assert.ok((await done).played);
  } finally { await live.stop(); }
});

test('Show me plays in place for a pointer that rests below its feet, where it cannot come', async () => {
  const bit = design('bit'), surfaces = [{ id: 'high', kind: 'edge', x1: 120, x2: 1050, y: 180 }];
  const live = await startLive({ options: { companions: ['bit'], alive: false }, designs: { bit }, surfaces });
  try {
    const { runtime, all: { bit: me }, step, until } = live, file = fileOf(bit, 'pointer', { view: 'side' });
    runtime.setOwn('bit', { animations: [file] });
    runtime.setCompanion('bit', { plays: { pointer: file.play.id } });
    await step(5);
    const ledge = discoverLedges().find(l => l.id === 'high'), showing = () => !!me.pose.variant?.startsWith(file.play.id);
    // Up there, asked with the pointer so far from its feet. ended() waits for the answer.
    const ask = async (x, y) => {
      arrive(me, { ledge, dx: 500, rest: 'stand' });
      await step(1);
      pointerInput({ type: 'move', x: me.x + x, y: me.y + y });
      let answer = null;
      runtime.showMe.play('bit', 'pointer').then(a => { answer = a; });
      return async () => { assert.ok(await until(() => answer, 900), 'it comes to an end'); return answer; };
    };
    let ended = await ask(-20, 300);
    const { x, y } = me;
    assert.ok(await until(showing, 30), 'with the pointer far below its feet it plays');
    await step(100);
    assert.ok(showing());
    assert.deepEqual([me.x, me.y, me.face], [x, y, -1]);
    assert.ok(await until(() => !showing(), 210));
    assert.ok((await ended()).played);

    for (const [dx, dy] of [[-20, 4], [0, -6 * me.s], [5, -3 * me.s]]) {
      ended = await ask(dx, dy);
      assert.ok(await until(showing, 60), `with the pointer on it, at ${dx}, ${dy}, it was asked for all the same`);
      await step(100);
      assert.ok(showing());
      assert.deepEqual([me.x, me.y], [x, y]);
      assert.ok((await ended()).played);
    }

    ended = await ask(200, -20);
    assert.ok(await until(showing, 300), 'it goes to a pointer up there and plays');
    assert.notEqual(me.x, x);
    pointerInput({ type: 'move', x: me.x, y: me.y + 300 });
    assert.ok(await until(() => !showing(), 3), 'once it has come to the pointer it is over when that goes away, below the edge too');
    await ended();
  } finally { await live.stop(); }
});

// The same with so many empty squares more to either side, and one at each end.
const wideOf = ({ play, ...file }, by) => ({ ...file, play: { ...play, pictures: play.pictures.map(({ art, ...rest }) => ({ ...rest, art: art.map((row, r) => { const end = r === 6 ? row.match(/[^.]/)[0] : '.', more = '.'.repeat(by - 1); return end + more + row + more + end; }) })) } });
for (const [as, key] of Object.entries({ idle: null, dance: null, travel: null, win: 'win', sleep: 'nap', attack: 'pests:bug', hop: 'hop' })) test(`Show me goes to where there is room for a wide one, and with none anywhere it plays where it is: ${as}`, async () => {
  const bit = design('bit'), live = await startLive({ options: { companions: ['bit'], alive: false, gatherings: 'never', size: 3 }, designs: { bit }, surfaces: [{ id: 'narrow', kind: 'edge', x1: 500, x2: 620, y: 500 }] });
  try {
    const { runtime, all: { bit: me }, step, until, screen } = live, file = wideOf(['idle', 'attack'].includes(as) ? leaningOf(bit, as) : fileOf(bit, as), 15), name = `bit.${file.play.id}`, dx = as === 'attack' ? 27 : 60;   // (a bug needs room beside it)
    runtime.setOwn('bit', { animations: [file] });
    if (PICKED.includes(as)) runtime.setCompanion('bit', { plays: { [as]: file.play.id } });
    await step(5);
    for (const roomy of [true, false]) {
      if (!roomy) screen.floor = { x1: 540, x2: 660, y: 794 };
      await step(2);
      arrive(me, { ledge: discoverLedges().find(l => l.id === 'narrow'), dx, rest: 'stand' });
      await step(2);
      let answer = null, at = null, wide = 0;
      const off = runtime.on('drawn', () => { if (!me.pose.variant?.startsWith(file.play.id)) return; at ??= [me.x, me.y]; wide = Math.max(wide, me.shape.bw); });
      runtime.showMe.play('bit', key ?? name).then(a => { answer = a; });
      assert.ok(await until(() => answer, 2500), 'it comes to an end');
      off();
      assert.deepEqual([answer.played, wide], [true, 48], `with room ${roomy}: ${JSON.stringify(answer)}`);
      if (roomy) assert.ok(at[1] > 700 && at[0] > 66 && at[0] < 1134, `it played at ${at}`);
      else if (as !== 'travel') assert.deepEqual([Math.round(at[0]), Math.round(at[1])], [500 + dx, 500]);
      assert.ok(!me.askedFor && !live.errors.length);
    }
  } finally { await live.stop(); }
});

// A window of 52 squares: the pictures have room in its middle, and there a bug has none beside it. dx: where it stands at first.
for (const [dx, roomy] of [[27, true], [27, false], [78, false]]) test(`Show me of a bug: where both have room, and else where the bug has it (${dx}, ${roomy})`, async () => {
  const bit = design('bit'), live = await startLive({ options: { companions: ['bit'], alive: false, gatherings: 'never', size: 3 }, designs: { bit }, surfaces: [{ id: 'w', kind: 'edge', x1: 500, x2: 656, y: 500 }] });
  try {
    const { runtime, all: { bit: me }, step, until, screen } = live, file = wideOf(leaningOf(bit, 'attack'), 15);
    runtime.setOwn('bit', { animations: [file] });
    runtime.setCompanion('bit', { plays: { attack: file.play.id } });
    if (!roomy) screen.floor = { x1: 540, x2: 696, y: 794 };
    await step(5);
    arrive(me, { ledge: discoverLedges().find(l => l.id === 'w'), dx, rest: 'stand' });
    await step(2);
    let answer = null, at = null, bugs = 0;
    const off = runtime.on('drawn', () => { if ([...props].some(p => p.kind === 'pest')) bugs++; if (me.pose.variant?.startsWith(file.play.id)) at ??= [me.x, me.y]; });
    runtime.showMe.play('bit', 'pests:bug').then(a => { answer = a; });
    assert.ok(await until(() => answer, 2500), 'it comes to an end');
    off();
    assert.ok(answer.played && at && bugs, JSON.stringify({ answer, at, bugs }));
    if (roomy) assert.ok(at[1] > 700 && at[0] > 66 && at[0] < 1134, `it played at ${at}`);
    else if (dx === 27) assert.deepEqual(at.map(Math.round), [527, 500]);
    assert.ok(!live.errors.length);
  } finally { await live.stop(); }
});

test('pointer pictures stop on work and the everyone switch overrides their pick', async () => {
  const bit = design('bit'), live = await startLive({ options: { companions: ['bit'], alive: false }, designs: { bit } });
  try {
    const { runtime, all: { bit: me }, step, until } = live, file = fileOf(bit, 'pointer', { view: 'side' });
    runtime.setOwn('bit', { animations: [file] });
    runtime.setCompanion('bit', { plays: { pointer: file.play.id }, does: { pointer: true } });
    await step(5);
    assert.ok(can(me, 'pointer'));
    runtime.setOptions({ events: { pointer: false } });
    assert.ok(!can(me, 'pointer'));
    runtime.setOptions({ events: {} });
    arrive(me, { ledge: FLOOR, dx: 350, rest: 'stand' });
    pointerInput({ type: 'move', x: me.x + (me.x > 400 ? -1 : 1) * 28 * me.s, y: me.y - 12 * me.s });
    runtime.commands.run(me, playWithPointer);
    const showing = () => me.pose.variant?.startsWith(file.play.id);
    assert.ok(await until(showing, 210));
    pointerInput({ type: 'key' });
    await step();
    assert.ok(!showing());
    assert.equal(me.shape.bw, me.shapes.normal.bw);
  } finally { await live.stop(); }
});

async function endingTest(run) {
  const bit = design('bit'), duck = design('duck');
  const live = await startLive({ options: { companions: ['bit', 'duck'], alive: false }, designs: { bit, duck } });
  try {
    const { runtime, all: { bit: a, duck: b }, step } = live;
    await step(5);
    arrive(a, { ledge: FLOOR, dx: 280, rest: 'stand' });
    arrive(b, { ledge: FLOOR, dx: 330, rest: 'stand' });
    const choose = (me, as) => {
      const file = fileOf(me.design, as);
      runtime.setOwn(me.design.id, { animations: [file] });
      runtime.setCompanion(me.design.id, { plays: { [as]: file.play.id } });
      return () => me.pose.variant?.startsWith(file.play.id);
    };
    const fight = () => runtime.commands.runPair(a, b, (gA, gB) => duel(gA, gB, { hits: [9, 1] }));
    await run({ ...live, a, b, choose, fight });
  } finally { await live.stop(); }
}

test('the last counter waits for a loss picture as it would for sitting', async () => {
  const bit = design('bit'), zeus = design('zeus');
  const live = await startLive({ options: { companions: ['bit', 'zeus'], alive: false }, designs: { bit, zeus } });
  try {
    const { runtime, all: { bit: a, zeus: b }, step, until } = live;
    const file = fileOf(zeus, 'lose');
    runtime.setOwn('zeus', { animations: [file] });
    runtime.setCompanion('zeus', { plays: { lose: file.play.id } });
    await step(5);
    arrive(a, { ledge: FLOOR, dx: 280, rest: 'stand' });
    arrive(b, { ledge: FLOOR, dx: 400, rest: 'stand' });
    runtime.commands.runPair(a, b, (gA, gB) => duel(gA, gB, { hits: [2, 3] }));
    assert.ok(await until(() => (duelOn()?.endAt ?? Infinity) < Infinity, 100));
    const fight = duelOn();
    fight.favor = { god: b, winner: a, lastHit: true };
    assert.ok(await until(() => fight.f.get(b).ownLoss, 500));
    assert.ok(await until(() => fight.rest, 36), 'no wait for the sitting pose');
  } finally { await live.stop(); }
});

test('a friendly winner plays its pictures before helping the loser up', () => endingTest(async ({ runtime, a, b, choose, fight, until }) => {
  const showing = choose(a, 'win');
  assert.ok(runtime.showMe.list(a.design.id).some(one => one.key === 'win' && !one.partner));
  fight();
  assert.ok(await until(showing, 1200));
  assert.equal(b.pose.sit, true);
  assert.ok(await until(() => !showing(), 170));
  // (It may crouch for a hop at once.)
  assert.ok(await until(() => a.shape.bw === a.shapes.normal.bw, 8), 'it has its own shape again');
}));

test('friendly loss holds its last picture across the finish and clears when the winner leaves', () => endingTest(async ({ runtime, a, b, choose, fight, step, until }) => {
  choose(a, 'win');
  const showing = choose(b, 'lose');
  assert.ok(runtime.showMe.list(b.design.id).some(one => one.key === 'lose' && !one.partner));
  fight();
  let down;
  assert.ok(await until(() => (down = duelOn()) !== null, 40));
  assert.ok(await until(showing, 1200));
  assert.ok(down.f.get(b).down);
  const last = b.design.plays[0].steps.at(-1)[0];
  assert.ok(await until(() => down.over && b.pose.variant === last, 45));
  await step(3);
  assert.equal(b.pose.variant, last);
  runtime.commands.run(a, async () => {});
  assert.ok(await until(() => !showing() && down.met === false, 12));
  assert.equal(b.shape.bw, b.shapes.normal.bw);
}));

test('a defeat animation plays standing once and then pops', () => endingTest(async ({ runtime, a, b, choose, until }) => {
  const showing = choose(b, 'lose');
  let done = false;
  runtime.commands.run(b, async g => { await defeat(g, null, a); done = true; });
  assert.ok(await until(showing, 20));
  assert.equal(b.pose.sit, false);
  assert.equal(b.alpha, 1);
  assert.ok(await until(() => done, 50));
  assert.equal(b.alpha, 0);
  assert.ok(!showing());
}));

test('a points loss plays standing without knocking anybody down', () => endingTest(async ({ runtime, a, b, choose, until }) => {
  const showing = choose(b, 'lose');
  runtime.commands.runPair(a, b, (gA, gB) => duel(gA, gB, { hits: [9, 7] }));
  assert.ok(await until(() => (duelOn()?.endAt ?? Infinity) < Infinity, 80));
  const fight = duelOn();
  fight.endAt = 0;
  assert.ok(await until(showing, 80));
  assert.equal(fight.result.loser, b);
  assert.ok(!fight.result.ko && [...fight.f.values()].every(one => !one.down));
  assert.equal(b.pose.sit, false);
  assert.equal(b.alpha, 1);
}));

test('changing to a compatible skin takes the victory picture off immediately', () => endingTest(async ({ runtime, a, choose, until }) => {
  const showing = choose(a, 'win');
  const showingWin = runtime.showMe.play(a.design.id, 'win');
  assert.ok(await until(showing, 60));
  runtime.setCompanion(a.design.id, { skin: 'gold' });
  assert.ok(!showing());
  assert.equal(a.shape.bw, a.shapes.normal.bw);
  let done = false;
  showingWin.finally(() => { done = true; });
  assert.ok(await until(() => done, 100));
}));

for (const as of Object.keys(MORE)) test(`${as} can be interrupted on either picture`, async () => {
  const bit = design('bit'), live = await startLive({ options: { companions: ['bit'], alive: false }, designs: { bit } });
  try {
    const { runtime, all: { bit: me }, step, until } = live, file = fileOf(bit, as);
    runtime.setOwn('bit', { animations: [file] });
    if (as !== 'travel') runtime.setCompanion('bit', { plays: { [as]: file.play.id } });
    const name = as === 'travel' ? `bit.${file.play.id}` : as;
    await step(5);
    for (const [look] of me.design.plays[0].steps) {
      arrive(me, { ledge: FLOOR, dx: 350, rest: 'stand' });
      let done = false;
      const showing = runtime.showMe.play('bit', name).finally(() => { done = true; });
      assert.ok(await until(() => me.pose.variant === look, 250), look);
      runtime.commands.run(me, async () => {});
      assert.ok(await until(() => !me.pose.variant?.startsWith(file.play.id), 12));
      assert.equal(me.shape.bw, me.shapes.normal.bw);
      assert.ok(await until(() => done, 40));
      await showing;
    }
    assert.deepEqual(live.errors, []);
  } finally { await live.stop(); }
});
