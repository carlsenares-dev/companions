// What happens in the menu's big picture (maker/scene-show.js, scene-moves.js), with the real runtime on a pretend clock.
//   node --test tools/scene-show.test.mjs
import { design } from './live-runtime.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { open } from './lib/open-scene.mjs';
import { animated, MY } from './lib/animated.mjs';
import { testDesign } from './skin/test-design.mjs';
import { loadAbilities } from '../engine/abilities.js';
import { attackMoves } from '../engine/catalog.js';
import { withPlays } from '../engine/plays.js';
import { props } from '../engine/stage.js';
import { WITH_A_FRIEND, friendOf } from '../maker/scene-moves.js';

const names = list => list.map(id => design(id)), feet = me => [Math.round(me.x), Math.round(me.y)];

test('the big picture plays moves without inheriting a mode', async t => {
  const { put, shows, show, play, step } = await open(t);
  put(design('bit'));
  await shows('wide', [['bit', { mode: 'still' }]], { mode: 'ambient' });
  await step(20);
  assert.equal(show.runtime().inspect.mode, null);
  assert.equal(show.runtime().inspect.modeOf('bit'), null);
  assert.equal((await play('bit', 'fight.duel')).played, true);
});

test('one alone is as large as the picture allows and stands in its middle; the next one takes its place', async t => {
  const { put, shows, me, cast, space, last } = await open(t);
  put(design('bit'));
  assert.deepEqual((await shows('close', ['bit'])).missing, []);
  const bit = me('bit');
  assert.deepEqual([cast(), feet(bit)], [['bit'], [433, 266]]);
  assert.ok(bit.s >= 8 && bit.bbox.t >= 0, `${bit.s}, from ${bit.bbox.t}`);
  put(design('fox'));
  await shows('close', ['fox']);
  assert.deepEqual([cast(), feet(me('fox'))], [['fox'], [space.width / 2, 266]]);
  assert.equal(last('failed'), undefined);
});

test('clothes, a hat and a skin are on at once, and nobody moves or changes size for them', async t => {
  const { put, shows, show, step, me } = await open(t);
  put(design('bit'));
  await shows('close', ['bit']); await step(20);
  const { x, y, s } = me('bit');
  show.wear('bit', { skin: 'gold', outfit: { head: 'crown', body: 'none' } }); await step(2);
  assert.deepEqual([me('bit').look.id, me('bit').outfit.head, me('bit').x, me('bit').y, me('bit').s], ['gold', 'crown', x, y, s]);
  show.wear('bit', {}); await step(2);
  assert.deepEqual([me('bit').look.id, me('bit').outfit.head], ['original', 'none'], 'what was only tried on is off again');
});

test('the picture checks both colors and replaces them in place', async t => {
  const { put, shows, show, step, me } = await open(t);
  const id = 'my-000000000001', chute = 'my-000000000002', settings = { skin: 'color:' + id, parachute: { color: 'color:' + chute } };
  show.colors([{ id, colors: ['#ABCDEF'] }, { id: chute, colors: ['#345678'] }]);
  put(design('bit'));
  await shows('close', [['bit', settings]]); await step(2);
  const bit = me('bit');
  assert.deepEqual([bit.look.skinColor, bit.parachute.color], ['#ABCDEF', settings.parachute.color]);
  show.colors([{ id, colors: ['#121212'] }]);
  assert.deepEqual([bit.look.skinColor, bit.parachute.color], ['#121212', 'match']);
  show.colors([null, { id, colors: ['#AAA'] }]);
  assert.equal(bit.look.key, 'original');
});

test('a hat that somebody made is on as soon as it is there, in its newest drawing, with the room it takes, and only on whom it is for', async t => {
  const { put, shows, show, step, me } = await open(t), own = (rows, whose = 'everyone') => ({ id: 'my-strawhat0001', name: 'Straw', for: whose, colors: { a: '#e9c46a' }, rows }), on = { outfit: { head: 'my-strawhat0001', body: 'none' } };
  show.hats([own(['aaaa'])]);
  put(design('bit'));
  await shows('close', [['bit', on]]); await step(2);
  const low = me('bit').s, first = me('bit').outfit.head;
  assert.match(first, /^my-strawhat0001:/, 'also when it came before the first companion');
  show.hats([own(Array(12).fill('aaaa'))]); await step(2);
  assert.ok(me('bit').outfit.head !== first && me('bit').s < low, 'a high one takes its room');
  show.wear('bit', { outfit: { head: 'crown', body: 'none' } }); show.hats([]); await step(2);
  assert.equal(me('bit').outfit.head, 'crown');
  show.hats([own(['aaaa'])]); show.wear('bit', on); await step(2);
  assert.match(me('bit').outfit.head, /^my-strawhat0001:/);
  show.hats([]); show.wear('bit', {}); await step(2);
  assert.equal(me('bit').outfit.head, 'none', 'another choice takes it off');
  show.wear('bit', on); show.hats([own(['aaaa'], 'fox')]); await step(2);
  assert.equal(me('bit').outfit.head, 'none');
  show.hats([{ ...own(['aaaa']), rows: ['a', 'bb'] }, null, 'no']); await step(2);
  assert.equal(me('bit').outfit.head, 'none', 'and what is no hat is left out');
});

test('under its parachute it hangs over the floor for as long as it is shown, in the colors that are tried on', async t => {
  const { put, shows, show, step, me, space } = await open(t);
  put(design('bit'));
  await shows('chute', ['bit']); await step(60);
  const bit = me('bit');
  assert.equal(bit.chute, 1);
  assert.ok(bit.y < 266 - bit.s && bit.bbox.t >= 0 && bit.bbox.b < space.height);
  show.wear('bit', { parachute: { color: 'gold', pattern: 'stripes' } }); await step(5);
  assert.deepEqual([bit.parachute, bit.chute], [{ color: 'gold', pattern: 'stripes' }, 1]);
  const { x, s } = bit;
  await step(20);
  assert.notEqual(bit.x, x, 'it swings');
  show.wear('bit', { outfit: { head: 'tophat', body: 'none' } }); await step(5);
  assert.ok(bit.s < s && bit.chute === 1, 'a tall hat takes its room there, too');
  show.wear('bit', {}); await step(5);
  show.reducedMotion(true); await step(2);
  const at = feet(bit); await step(20);
  assert.deepEqual(feet(bit), at, 'and with less motion it doesn\'t');
  await shows('close', ['bit']); await step(5);
  assert.deepEqual([bit.chute, feet(bit)], [0, [433, 266]]);
});

test('in a row everybody has a place of their own in the order they came in, at the size of the screen', async t => {
  const ids = ['clawd', 'bit', 'fox', 'chrome'], { put, shows, me, step } = await open(t);
  put(...names(ids));
  await shows('line', ids, { size: 4 }); await step(5);
  assert.deepEqual(ids.map(id => me(id).s), [4, 4, 4, 4]);
  const at = ids.map(id => me(id).x);
  assert.deepEqual(at, at.toSorted((a, b) => a - b));
  await shows('line', ids.map(id => (id === 'fox' ? [id, { size: 1 }] : id)), { size: 5 }); await step(5);
  assert.deepEqual(ids.map(id => me(id).s), [5, 5, 6, 5]);
  for (const [i, id] of ids.slice(1).entries()) assert.ok(me(id).bbox.l >= me(ids[i]).bbox.r - 2, `${id} covers ${ids[i]}`);
});

test('those one is only compared with are gray, and all are pale while they are hidden on the screen', async t => {
  const { put, shows, me, step } = await open(t), ids = ['bit', 'fox'];
  put(...names(ids));
  await shows('line', ids, { front: 'fox' }); await step(2);
  assert.deepEqual([typeof me('bit').tint, me('fox').tint], ['function', null]);
  await shows('line', ids, { hidden: true }); await step(2);
  assert.deepEqual(ids.map(id => [me(id).tint, me(id).alpha < 0.5]), [[null, true], [null, true]]);
  await shows('line', ids); await step(2);
  assert.deepEqual(ids.map(id => me(id).alpha), [1, 1]);
});

test('one more in the row: the others stay who they are; one less, too', async t => {
  const { put, shows, me, cast, step } = await open(t);
  put(...names(['bit', 'fox', 'cat']));
  await shows('line', ['bit', 'fox']); await step(10);
  const bit = me('bit');
  await shows('line', ['bit', 'cat', 'fox']); await step(5);
  assert.deepEqual([cast().toSorted(), me('bit') === bit], [['bit', 'cat', 'fox'], true]);
  assert.ok(me('bit').x < me('cat').x && me('cat').x < me('fox').x);
  await shows('line', ['cat']); await step(5);
  const { l, r } = me('cat').bbox;
  assert.deepEqual([cast(), Math.abs((l + r) / 2 - 433) <= me('cat').s], [['cat'], true], 'in the middle, tail and all');
});

test('a design that isn\'t right is missing by name, and the others are there; a better one brings it back', async t => {
  const { put, shows, cast, told, step } = await open(t, undefined, { check: async d => { if (d.body.kind === 'nothing') throw Object.assign(new Error('no'), { code: 'here' }); return d; } });
  put(design('bit'), { ...design('fox'), body: { kind: 'nothing' } });
  assert.deepEqual((await shows('line', ['bit', 'fox'])).missing, ['fox']);
  assert.deepEqual([cast(), told.filter(m => m.type === 'refused').map(({ id, code }) => [id, code])], [['bit'], [['fox', 'here']]]);
  put(design('fox'));
  assert.deepEqual((await shows('line', ['bit', 'fox'])).missing, []);
  await step(3);
  assert.deepEqual(cast(), ['bit', 'fox']);
});

test('one that throws while it is drawn is named and gone, and the others stand', async t => {
  const { put, shows, cast, last, step, me } = await open(t);
  put(design('bit'), design('fox'));
  await shows('line', ['bit', 'fox']); await step(3);
  Object.defineProperty(me('fox').look, 'color', { get() { throw new Error('no color'); } });
  await step(5);
  assert.deepEqual([last('failed').id, cast()], ['fox', ['bit']]);
  assert.deepEqual((await shows('line', ['bit', 'fox'])).missing, ['fox']);
});

test('another design for one that is there stands in the same place, gray if it was', async t => {
  const { put, shows, me, until, step } = await open(t), next = { ...design('fox'), name: 'Fox two' };
  put(...names(['bit', 'fox']));
  await shows('line', ['bit', 'fox'], { front: 'bit' }); await step(5);
  const at = feet(me('fox'));
  put(next);
  assert.ok(await until(() => me('fox').design.name === 'Fox two')); await step(5);
  assert.deepEqual([feet(me('fox')), typeof me('fox').tint], [at, 'function']);
});

test('a fight animation in the menu plays on a visitor, who leaves again', async t => {
  const { put, shows, me, cast, step, play } = await open(t);
  put(animated(design('bit'), 'fight'));
  await shows('wide', ['bit']); await step(20);
  let paired = false;
  const answer = await play('bit', 'bit.' + MY, { own: MY }, () => {
    if (cast().includes('chrome') && me('bit').pose.variant?.startsWith(MY)) paired = true;
  });
  assert.ok(answer.played && paired);
  await step(5);
  assert.deepEqual(cast(), ['bit']);
});

// One of each kind. (Every move of everybody is tried in the browsers: check-scene.mjs.)
for (const [what, id, key, how, saw] of [
  ['a walk', 'bit', 'near', {}, ({ moved }) => moved > 200],
  ['a way of its own', 'bit', 'scatter', {}, ({ moved, up }) => moved > 60 || up > 60],
  ['a nap', 'bit', 'nap', {}, () => true],
  ['the deck chair', 'duck', 'lounge', {}, ({ up }) => up > 20],
  ['an attack', 'bit', 'attack', {}, ({ bug }) => bug],
  ['a duel', 'bit', 'fight.duel', {}, ({ others }) => others.has('chrome')],
  ['something with a friend', 'fox', 'tailtap', {}, ({ others }) => others.has('bit')],
  ['a letter for a friend', 'packet', 'courier', {}, ({ others }) => others.has('bit')],
  ['one that both of two can begin', 'hamster', 'sharesnack', {}, ({ others }) => others.has('hedgehog')],
]) test(`${what} plays once, and everything is as it was`, async t => {
  const { put, shows, me, cast, step, play, errors } = await open(t);
  put(design(id));
  await shows('wide', [id]); await step(20);
  const from = me(id).x, seen = { moved: 0, up: 0, bug: false, others: new Set() };
  const answer = await play(id, key, how, () => {
    seen.moved = Math.max(seen.moved, Math.abs(me(id).x - from)); seen.up = Math.max(seen.up, 266 - me(id).y);
    if ([...props].some(({ kind }) => kind === 'pest')) seen.bug = true;
    for (const other of cast()) if (other !== id) seen.others.add(other);
  });
  assert.deepEqual([answer.played, answer.reason, answer.moved], [true, null, false]);
  assert.ok(saw(seen), JSON.stringify({ ...seen, others: [...seen.others] }));
  await step(5);
  assert.deepEqual([cast(), me(id).activity, errors], [[id], 'still', []]);
});

test('the last resort is seen where there is room for it, with somebody it strikes: both are in the picture all along, and the giant is, too', async t => {
  const { put, shows, me, cast, step, play, scenery, dark, errors } = await open(t);
  put(design('ares'));
  await shows('wide', ['ares']); await step(20);
  assert.deepEqual(dark, []);
  const others = new Set(), out = []; let struck = false, windows = 0, seen = 0, giant = 0;
  const answer = await play('ares', 'fight.ultra', {}, () => {
    if (cast().length > 1) windows = Math.max(windows, scenery.boxes.length);
    for (const id of cast()) { const { bbox } = me(id); if (id !== 'ares') { others.add(id); struck ||= me(id).pose.sit; } if (!bbox) continue; seen++; if (bbox.l < 0 || bbox.r > 866 || bbox.t < 0) out.push(id); }
    const its = [...props].find(({ kind }) => kind === 'storm')?.giant?.bbox;
    if (its) { giant++; if (its.t < 0 || its.l < 0 || its.r > 866) out.push('giant'); }
  });
  assert.deepEqual([answer.played, answer.moved, [...others], struck, windows, out], [true, true, ['bit'], true, 0, []]);
  assert.ok(seen > 200 && giant > 20, `${seen} ${giant}`);
  assert.deepEqual(dark, [true, false], 'its sky darkens all of the picture, once');
  await step(5);
  assert.deepEqual([cast(), me('ares').activity, errors], [['ares'], 'still', []]);
});

test('one move of an attack that is made of several is that one, also where another or that one is switched off', async t => {
  const { put, shows, step, play, me } = await open(t), ares = design('ares');
  put(ares);
  await shows('wide', ['ares']); await step(10);
  const { ability } = await import('../engine/abilities.js'), style = ability(ares.moves.attack), { attack } = style, seen = [];
  const before = style.moves.map(({ move }) => move.attack);
  style.moves.forEach((one, i) => { one.move.attack = async (g, mite) => { seen.push(one.id); return before[i](g, mite); }; });
  t.after(() => style.moves.forEach((one, i) => { one.move.attack = before[i]; }));
  const { id } = style.moves.at(-1);
  assert.equal((await play('ares', 'attack', { attack: id })).played, true);
  assert.equal((await play('ares', `attack.${ares.moves.attack}.${id}`)).played, true);
  for (const off of [style.moves[0].id, id]) {
    await shows('wide', [['ares', { does: { [`attack.${ares.moves.attack}.${off}`]: false } }]]); await step(10);
    assert.equal((await play('ares', 'attack', { attack: id })).played, true);
  }
  assert.deepEqual([seen, style.attack === attack, me('ares').activity], [[id, id, id, id], true, 'still']);
});

// A move that needs more room than there is turns into another one, on the screen as well: here it gets what it says it needs
// (`needs` in engine/abilities.js). What only that one shows, by its thing on the screen (engine/stage.js).
const SHOWS = { playerbridge: 'blocks', playersave: 'paddlingpool', playertree: 'blocks', playerfirework: 'partyrocket', playerbubble: 'soapbubble', playerpillows: 'pillows', playerrace: 'blocks', playergiant: 'giant' };
const player = async (t, view) => {
  const it = await open(t, view, { dpr: 2 }), design = withPlays(testDesign('keeper')), { id } = design;
  await loadAbilities({ [id]: design });
  it.put(testDesign('keeper'));
  await it.shows('wide', [id]); await it.step(5);
  return { ...it, id, design };
};
for (const [size, view] of [['large', [866, 284]], ['small', [586, 202]]]) {
  for (const [key, kind] of Object.entries(SHOWS)) test(`${key} is itself in the ${size} picture, all of it, and the scene is as it was afterwards`, async t => {
    const { shows, step, play, me, scenery, id, errors } = await player(t, view), now = () => [me(id).s, JSON.stringify(scenery.boxes)], before = now();
    let frames = 0, longest = 0, out = 0, sharp = true;
    const answer = await play(id, key, {}, () => {
      const { s, bbox } = me(id), n = [...props].filter(one => one.kind === kind).length;
      frames = n ? frames + 1 : 0; longest = Math.max(longest, frames);
      sharp &&= Number.isInteger(s * 2);
      if (bbox) out = Math.max(out, -bbox.t / s, -bbox.l / s, (bbox.r - view[0]) / s);
    });
    assert.ok(longest > 40, `${kind} was there for ${longest} frames`);
    assert.deepEqual([answer.played, answer.moved, errors], [true, true, []]);
    assert.ok(out < 2, `${out.toFixed(1)} of its pixels are outside`);
    assert.ok(sharp);
    // The next move has the usual scene again, and so has the menu when it puts that up, as it does when it hears `moved`.
    assert.deepEqual([(await play(id, 'near')).moved, now()], [false, before]);
    await play(id, key); await shows('wide', [id]); await step(5);
    assert.deepEqual([now(), feet(me(id))[1]], [before, view[1] - 18]);
  });
  test(`each weapon of a player skin is that one in the ${size} picture, every time, on somebody who fights`, async t => {
    const { play, me, cast, id, design } = await player(t, view), { weapons } = await import('../engine/abilities/playerweapons.js'), drawn = [];
    const theirs = attackMoves(design).filter(({ move }) => move.partner).map(({ move }) => move.id), before = theirs.map(one => weapons[one].ready);
    theirs.forEach((one, i) => { weapons[one].ready = (...all) => { drawn.push(one); return before[i](...all); }; });
    t.after(() => theirs.forEach((one, i) => { weapons[one].ready = before[i]; }));
    assert.deepEqual(theirs, ['mace', 'bow', 'rod', 'blocks']);
    for (const one of theirs) for (const [key, how] of [[`attack.playerfight.${one}`, {}], ['attack', { attack: one }]]) {
      const others = new Set(), kinds = new Set();
      let out = 0;
      drawn.length = 0;
      const answer = await play(id, key, how, () => { for (const other of cast()) others.add(other); for (const { kind } of props) kinds.add(kind); if (me(id).bbox) out = Math.max(out, -me(id).bbox.t / me(id).s); });
      assert.ok(out < 4, `${one}: ${out.toFixed(1)} of its pixels are out of the top`);
      assert.deepEqual([answer.played, [...new Set(drawn)], others.has('bit'), kinds.has('pest'), kinds.has('stretchynet')], [true, [one], true, false, false], `${key} ${JSON.stringify(how)}`);
    }
  });
}
// What takes two of a kind: a duel for their beds, and the blocks they swap (which each of them brings, so there are two).
for (const [key, kind, together] of [['fight.beds', 'bedfight', 1], ['playerswap', 'gift', 2]]) test(`${key}: the other one is another of its kind, and gone afterwards`, async t => {
  const { play, step, cast, id } = await player(t, [586, 202]), others = new Set();
  let most = 0;
  const answer = await play(id, key, {}, () => { for (const other of cast()) if (other !== id) others.add(other); most = Math.max(most, [...props].filter(one => one.kind === kind).length); });
  assert.deepEqual([answer.played, [...others], most >= together], [true, ['twin'], true]);
  await step(5);
  assert.deepEqual(cast(), [id]);
});

test('a move asked for on another page takes the scene with room, and says that it left it', async t => {
  const { put, shows, step, play, scenery } = await open(t);
  put(design('bit'));
  await shows('close', ['bit']); await step(5);
  assert.deepEqual([scenery.boxes.length, (await play('bit', 'near')).moved], [0, true]);
  assert.ok(scenery.boxes.length > 0);
});

test('one that sleeps hanging gets a beam for it, and it is gone afterwards', async t => {
  const { put, shows, step, play, scenery, me } = await open(t), beams = () => scenery.boxes.filter(({ kind }) => kind === 'shelf').length;
  put(design('bat'));
  await shows('wide', ['bat']); await step(5);
  let most = 0, hung = false;
  const answer = await play('bat', 'nap', {}, () => { most = Math.max(most, beams()); if (me('bat').anchor?.rest === 'hang') hung = true; });
  assert.deepEqual([answer.played, most, hung, beams()], [true, 1, true, 0]);
});

test('down by parachute it comes from above, also one that uses none on the screen, and stands there again', async t => {
  const { put, shows, step, play, me, cast } = await open(t), id = 'my-robin0000001';   // (its own ways are Bit's, so its parachute is off)
  put({ ...design('bit'), id });
  await shows('wide', [id]); await step(5);
  let highest = 999;
  const answer = await play(id, 'parachute', {}, () => { if (me(id).chute) highest = Math.min(highest, me(id).y); });
  assert.equal(answer.played, true);
  assert.ok(highest < 230, `${highest}`);
  await step(5);
  assert.deepEqual([cast(), Math.round(me(id).y)], [[id], 266]);
  // One of the app's own with ways of its own has no parachute.
  put(design('bit'));
  await shows('wide', ['bit']); await step(5);
  assert.deepEqual([(await play('bit', 'parachute')).reason, me('bit').chute], ['unknown', 0]);
});

test('what it can\'t do or show has a word for it, and nothing changes', async t => {
  const { put, shows, step, play, me } = await open(t);
  assert.equal((await play('bit', 'nap')).reason, 'empty');
  put(design('bit'), design('phoenix'));
  await shows('wide', ['bit']); await step(5);
  const at = feet(me('bit'));
  assert.deepEqual([(await play('bit', 'nothing-like-it')).reason, (await play('fox', 'nap')).reason], ['unknown', 'unknown']);
  assert.deepEqual(feet(me('bit')), at);
  await shows('wide', ['phoenix']);
  assert.equal((await play('phoenix', 'phoenixtears')).reason, 'elsewhere');
});

test('another move, another scene and an end asked for: the one that plays hears it, and nothing of it is left', async t => {
  const { put, shows, asks, step, plays, until, told, show, cast, me } = await open(t), answer = call => told.find(m => m.call === call && m.type === 'played');
  put(design('bit'));
  await shows('wide', ['bit']); await step(5);
  const duel = plays('bit', 'fight.duel'); await step(60);
  assert.deepEqual(cast(), ['bit', 'chrome']);
  const walk = plays('bit', 'near'); await step(5);
  assert.ok(await until(() => answer(duel)));
  assert.deepEqual([answer(duel).reason, cast()], ['replaced', ['bit']]);
  show.halt(); assert.ok(await until(() => answer(walk)));
  assert.deepEqual([answer(walk).reason, told.findLast(m => m.type === 'halted').moved], ['replaced', false]);
  const trip = plays('bit', 'scatter'); await step(20);
  asks('close', ['bit']); assert.ok(await until(() => answer(trip))); await step(10);
  assert.deepEqual([answer(trip).reason, feet(me('bit'))], ['replaced', [433, 266]]);
});

// Something that is open once it's told to.
function gate() { let open = null; const opened = new Promise(done => { open = done; }); return { open, opened }; }
const answerIn = told => call => told.find(m => m.call === call && m.type === 'played');

// (Somebody's own, with what one of ours has: only those have a parachute.)
for (const [seed, like, wait] of [[1, 'bit', 30], [2, 'bit', 60], [3, 'fox', 45], [4, 'fox', 90]]) {
  test(`a parachute comes down right after an ended duel (${seed})`, async t => {
    const { put, shows, plays, step, told, show, me, cast, until } = await open(t), answer = answerIn(told), id = 'my-000000000001';
    put({ ...design(like), id });
    await shows('wide', [id]); await step(10);
    let fighting = false;
    show.runtime().on('showMe', ({ playing }) => { fighting = playing; });
    const duel = plays(id, 'fight.duel');
    assert.ok(await until(() => fighting), 'the duel began');
    await step(wait);
    assert.equal(fighting, true);
    show.halt();
    const chute = plays(id, 'parachute');
    await setImmediate();                                      // the next request can reach the picture before the next frame
    let opened = false;
    await until(() => { opened ||= me(id).chute === 1; return answer(chute); }, 300);
    const { played, reason, moved } = answer(chute) ?? {};
    assert.equal(answer(duel)?.reason, 'replaced');
    assert.deepEqual({ played, reason, moved }, { played: true, reason: null, moved: false });
    assert.deepEqual([opened, cast(), Math.round(me(id).y)], [true, [id], 266]);
  });
}

// Each of the ways a move is ended, once somebody is evil. The hunt goes on by itself for as long as one is.
for (const [how, ends, there] of [
  ['stopped', ({ show }) => show.halt(), ['clawd', 'bit', 'fox']],
  ['followed by another move', ({ plays }) => plays(null, 'bugs'), ['clawd', 'bit', 'fox']],
  ['left for another scene', ({ asks }) => asks('wide', ['bit']), ['bit']],
]) test(`one that turned evil is itself again when that is ${how}`, async t => {
  const its = await open(t), ids = ['clawd', 'bit', 'fox'], { put, shows, step, plays, until, told, cast, me } = its, evil = () => ids.filter(id => me(id).evil);
  put(...names(ids));
  await shows('line', ids, { size: 3 }); await step(10);
  const call = plays(null, 'evil');
  assert.ok(await until(() => evil().length === 1)); await step(20);
  ends(its); await step(3);
  assert.deepEqual([evil(), answerIn(told)(call)?.reason], [[], 'replaced']);
  for (let i = 0; i < 10; i++) { await step(15); assert.deepEqual([evil(), cast()], [[], there]); }
});

// What a move leaves on somebody for longer than it lasts. seen(me): it's there now. later: frames after which it would stay, also when the
// move is stopped there.
for (const [what, its, key, seen, later = 1] of [
  ['the form it changed into', design('bat'), 'attack.vampire.capeswirl', me => me.pose.form === 'vampire'],
  ['the colors of another season', design('persephone'), 'seasons', me => !!me.look.laid, 60],
  ['clothes it put on itself', testDesign('knight'), 'playerarmor', me => !!me.over],
  ['its little ones', design('clawd'), 'babies', me => me.babies.length > 0],
]) test(`gone when the move is ended, and on the next page when it's over: ${what}`, async t => {
  const { put, shows, step, plays, until, told, show, me } = await open(t), { id } = its, answer = answerIn(told);
  put(its);
  await shows('wide', [id]); await step(5);
  const { look } = me(id);
  const first = plays(id, key);
  assert.ok(await until(() => seen(me(id)), 2000)); await step(later);
  assert.deepEqual([seen(me(id)), answer(first)], [true, undefined]);
  show.halt(); await step(10);
  assert.deepEqual([seen(me(id)), me(id).look === look], [false, true], 'ended');
  const call = plays(id, key);
  assert.ok(await until(() => answer(call), 3000));
  assert.deepEqual([answer(call).played, seen(me(id))], [true, true], 'over by itself, it stays for a while');
  await shows('close', [id]); await step(5);
  assert.deepEqual([seen(me(id)), me(id).look.laid], [false, undefined], 'another page');
});

test('what a move puts back as it stops is gone, too: seeds in the cheeks from the move before', async t => {
  const { put, shows, step, plays, until, told, show, me } = await open(t), answer = answerIn(told);
  put(design('hamster'));
  await shows('wide', ['hamster']); await step(5);
  const before = plays('hamster', 'stuffcheeks'); await until(() => answer(before), 3000);
  const { form } = me('hamster').pose;
  assert.ok(form);
  // (In a duel it stuffs the other into them, if it gets hold of it, and they are as full as before when that is over.)
  const stuffs = () => ![form, null].includes(me('hamster').pose.form);
  let duel = null;
  for (let i = 0; i < 12 && !stuffs(); i++) { duel = plays('hamster', 'fight.duel'); await until(() => stuffs() || answer(duel), 3000); }
  assert.deepEqual([stuffs(), answer(duel)], [true, undefined]);
  show.halt(); await step(10);
  assert.equal(me('hamster').pose.form, null);
});

test('a scene that is on its way comes and says so, also when a move is ended meanwhile', async t => {
  const { open: goesOn, opened } = gate(), { put, shows, asks, step, until, told, show, cast, plays } = await open(t, undefined, { check: async d => { if (d.id === 'fox') await opened; return d; } });
  put(...names(['bit', 'chrome']));
  await shows('line', ['bit', 'chrome']); await step(5);
  const fight = plays(null, 'fights'); await step(30);
  put(design('fox'));
  const call = asks('line', ['bit', 'chrome', 'fox']); await step(5);
  show.halt(); await step(5);
  assert.deepEqual([answerIn(told)(fight).reason, told.findLast(m => m.type === 'halted').moved], ['replaced', false], 'they are put in their places by the scene that comes');
  goesOn();
  assert.ok(await until(() => told.some(m => m.type === 'shown' && m.call === call), 100));
  assert.deepEqual([told.find(m => m.type === 'shown' && m.call === call).missing, cast().toSorted()], [[], ['bit', 'chrome', 'fox']]);
});

test('a move that is ended while its friend still loads: nobody comes any more, and it stands where it stood', async t => {
  const { open: comes, opened } = gate(), { put, shows, plays, step, until, told, show, cast, me } = await open(t, undefined, { bring: async ids => { await opened; return Object.fromEntries(ids.map(id => [id, design(id)])); } });
  put(design('fox'));
  await shows('wide', ['fox']); await step(5);
  const at = feet(me('fox')), call = plays('fox', 'fight.duel'); await step(10);
  show.halt(); comes(); await step(40);
  assert.ok(await until(() => answerIn(told)(call), 100));
  assert.deepEqual([answerIn(told)(call).reason, cast(), feet(me('fox')), me('fox').activity], ['replaced', ['fox'], at, 'still']);
});

test('a friend that never answers fails the move after nine seconds and can be asked for again', async t => {
  const late = gate(), asked = [], { put, shows, plays, step, until, told, me } = await open(t, undefined, { bring: ([id]) => {
    asked.push(id);
    return asked.length === 1 ? late.opened : { [id]: design(id) };
  } });
  const answer = answerIn(told);
  put(design('fox'));
  await shows('wide', ['fox']);
  const call = plays('fox', 'fight.duel');
  assert.ok(await until(() => asked.length, 20));
  await step(260);
  assert.equal(answer(call), undefined, 'the friend still has time to arrive');
  await until(() => answer(call), 30);
  assert.equal(answer(call)?.reason, 'failed');
  const next = plays('fox', 'fight.duel');
  assert.ok(await until(() => me('bit') || answer(next), 100));
  assert.deepEqual(asked, ['bit', 'bit']);
  late.open({ bit: { ...design('bit'), name: 'Late Bit' } });
  assert.ok(await until(() => answer(next), 3000));
  assert.deepEqual([answer(next).played, me('bit').design.name], [true, design('bit').name]);
});

test('a row is shown even when a move was still waiting for one of its designs', async t => {
  let asked = false;
  const { put, shows, asks, plays, step, until, told, cast } = await open(t, undefined, { bring: () => { asked = true; return new Promise(() => {}); } });
  put(design('fox'));
  await shows('wide', ['fox']);
  const move = plays('fox', 'fight.duel');
  assert.ok(await until(() => asked, 20));
  put(design('bit'));
  const call = asks('line', ['fox', 'bit']), shown = () => told.find(m => m.type === 'shown' && m.call === call);
  await step(100);
  assert.deepEqual([answerIn(told)(move)?.reason, shown()], ['replaced', undefined]);
  await until(shown, 190);
  assert.deepEqual([shown()?.missing, cast().sort()], [[], ['bit', 'fox']]);
});

for (const how of ['rests', 'goes away']) test(`a friend still loading when the picture ${how} is dropped`, async t => {
  const late = gate(), asked = [], { put, shows, plays, step, until, told, show, me } = await open(t, undefined, { bring: ([id]) => {
    asked.push(id);
    return asked.length === 1 ? late.opened : { [id]: design(id) };
  } });
  put(design('fox'));
  await shows('wide', ['fox']);
  const call = plays('fox', 'fight.duel');
  assert.ok(await until(() => asked.length, 20));
  if (how === 'rests') {
    show.rest(true);
    await step(2);
    assert.equal(answerIn(told)(call)?.reason, 'paused');
    show.rest(false);
    plays('fox', 'fight.duel');
    assert.ok(await until(() => asked.length === 2, 20), 'it asks again before the old design arrives');
  } else {
    await show.destroy();
  }
  late.open({ bit: { ...design('bit'), name: 'Late Bit' } });
  if (how === 'rests') assert.ok(await until(() => me('bit'), 100));
  await step(3);
  assert.equal(me('bit')?.design.name, how === 'rests' ? design('bit').name : undefined);
});

test('two moves that need the same friend, and a row that has it: it is loaded once, and all of them have it', async t => {
  const { open: comes, opened } = gate(), asked = [], { put, shows, asks, plays, step, until, told, show, cast, errors } = await open(t, undefined, { bring: async ids => { asked.push(...ids); await opened; return Object.fromEntries(ids.map(id => [id, design(id)])); } });
  put(design('fox'));
  await shows('wide', ['fox']); await step(5);
  plays('fox', 'fight.duel'); await step(3);
  const second = plays('fox', 'tailtap'); await step(3);
  put({ ...design('bit'), name: 'Bit two' });
  comes(); await until(() => cast().includes('bit')); await step(5);
  assert.deepEqual([asked, answerIn(told)(second), errors], [['bit'], undefined, []]);
  show.halt();
  const call = asks('line', ['bit', 'fox']);
  assert.ok(await until(() => told.some(m => m.call === call)));
  assert.deepEqual([told.find(m => m.call === call).missing, cast().toSorted(), told.filter(m => m.type === 'refused'), show.runtime().inspect.all.bit.design.name], [[], ['bit', 'fox'], [], 'Bit two']);
});

test('a move that is ended while something still loads for it doesn\'t begin', async t => {
  const { put, shows, plays, step, until, told, show } = await open(t), begun = [];
  put(design('bit'));
  await shows('wide', ['bit']); await step(10);
  show.runtime().on('showMe', ({ playing }) => { if (playing) begun.push(true); });
  // (Ended a little later each time, until it has begun before that: somewhere on the way there it waits for the snow.)
  for (let n = 0; !begun.length; n++) {
    assert.ok(n < 200);
    const call = plays('bit', 'weather');
    for (let i = 0; i < n; i++) await Promise.resolve();
    const before = begun.length;
    show.halt(); await step(6);
    assert.deepEqual([n, begun.length], [n, before]);
    assert.ok(await until(() => answerIn(told)(call), 200));
    assert.equal(answerIn(told)(call).reason, 'replaced');
  }
});

test('whoever asked for a move hears at once that it is ended, also while nothing is drawn', async t => {
  const { put, shows, plays, step, told, show } = await open(t);
  put(design('fox'));
  await shows('wide', ['fox']); await step(10);
  const call = plays('fox', 'near'); await step(30);
  show.rest(true); show.halt(); await step(1);
  assert.equal(answerIn(told)(call)?.reason, 'replaced');
});

for (const [how, key] of [['a walk', 'near'], ['a duel', 'fight.duel'], ['nothing', null]]) test(`under its parachute it hangs also straight after ${how} with room to move`, async t => {
  const { put, shows, plays, step, show, me, told } = await open(t);
  put(design('fox'));
  await shows('wide', ['fox']); await step(10);
  const call = key && plays('fox', key);
  if (key) { await step(45); show.halt(); }
  await shows('chute', ['fox']);
  if (key) assert.equal(answerIn(told)(call)?.reason, 'replaced', 'whoever asked for the move has heard that it is over');
  for (let i = 0; i < 6; i++) { await step(20); assert.deepEqual([me('fox').chute, me('fox').anchor], [1, null]); }
});

test('another size of the picture ends nothing that a row does together, and afterwards they stand in their places for it', async t => {
  const ids = ['clawd', 'bit', 'fox'], { put, shows, step, plays, until, told, show, space, me } = await open(t), answer = answerIn(told);
  put(...names(ids));
  await shows('line', ids, { size: 3 }); await step(10);
  const call = plays(null, 'parties'); await step(60);
  Object.assign(space, { width: 586, height: 202 }); show.refit(); await step(20);
  assert.equal(answer(call), undefined);
  assert.ok(await until(() => answer(call), 3000));
  assert.deepEqual([answer(call).played, answer(call).moved], [true, true]);
  await shows('line', ids, { size: 3 }); await step(5);
  assert.deepEqual(ids.map(id => Math.round(me(id).y)), [184, 184, 184]);
});

test('beside each other they fight, party and hunt bugs, each time another one, and say when they stand elsewhere', async t => {
  const ids = ['clawd', 'bit', 'fox', 'chrome'], { put, shows, step, play, cast, me } = await open(t);
  put(...names(ids));
  await shows('line', ids, { size: 3 }); await step(20);
  const hunters = [], at = ids.map(id => feet(me(id)));
  for (let i = 0; i < 2; i++) {
    let who = null;
    const answer = await play(null, 'bugs', {}, () => { const bug = [...props].find(({ kind }) => kind === 'pest'); if (bug && !who) who = cast().toSorted((a, b) => Math.abs(me(a).x - bug.x) - Math.abs(me(b).x - bug.x))[0]; });
    assert.equal(answer.played, true); hunters.push(who);
    if (answer.moved) { await shows('line', ids, { size: 3 }); await step(10); }
  }
  assert.notEqual(hunters[0], hunters[1]);
  for (const key of ['fights', 'parties']) {
    assert.equal((await play(null, key)).played, true, key);
    await shows('line', ids, { size: 3 }); await step(10);
    assert.deepEqual([cast().toSorted(), ids.map(id => me(id).activity)], [ids.toSorted(), ids.map(() => 'still')], key);
    assert.deepEqual(ids.map(id => feet(me(id))), at, `after ${key} all are in their places again`);
  }
  assert.equal((await play(null, 'nonsense')).reason, 'unknown');
});

test('one alone in the row has somebody to fight with, who is gone afterwards', async t => {
  const { put, shows, step, play, cast } = await open(t), seen = new Set();
  put(design('bit'));
  await shows('line', ['bit']); await step(5);
  assert.equal((await play(null, 'fights', {}, () => cast().forEach(id => seen.add(id)))).played, true);
  assert.deepEqual([[...seen], cast()], [['bit', 'chrome'], ['bit']]);
});

test('the pointer: a companion plays with ours until the person\'s is there, and in a row whoever it is on is named', async t => {
  const { put, shows, step, plays, told, until, arrow, show, me, last } = await open(t), over = () => told.filter(m => m.type === 'over').map(m => m.id);
  put(...names(['bit', 'fox']));
  await shows('wide', ['bit']); await step(5);
  const call = plays('bit', 'pointer'); await step(10);
  assert.ok(arrow()?.y > 0);
  show.pointer({ x: 500, y: 60 }); await step(3);
  assert.equal(arrow(), null);
  show.pointer(null); await step(3);
  assert.ok(arrow());
  assert.ok(await until(() => told.some(m => m.call === call), 3000)); await step(2);
  assert.equal(arrow(), null, 'over, there is none');
  assert.deepEqual(over(), [], 'only in a row');
  await shows('line', ['bit', 'fox']); await step(10);
  const { x, y, s } = me('fox'), at = { x, y: y - 5 * s };
  show.pointer(at); await step(2);
  assert.deepEqual([over(), show.who(at).id, show.who({ x: 2, y: 2 }).id], [['fox'], 'fox', null]);
  await step(20);
  assert.equal(over().length, 1, 'once');
  show.pointer(null);
  assert.deepEqual([over().at(-1), last('over').box], [null, null]);
});

test('whoever plays with a pointer of ours comes to it: alone between the windows, and in a row behind one that is smaller', async t => {
  const { put, shows, step, play, arrow, me } = await open(t), ids = ['bit', 'robin-hood', 'fox'];
  put(...names(ids));
  // Whether it was right under it at some time, and how it ended.
  async function comes(id, key, asked) {
    let under = false;
    const { played, reason } = await play(asked, key, {}, () => { const at = arrow(), { x, s } = me(id); under ||= !!at && Math.abs(x - at.x) < 3 * s; });
    return { played, reason, under };
  }
  for (const id of ids) {
    await shows('wide', [id]); await step(5);
    assert.deepEqual(await comes(id, 'pointer', id), { played: true, reason: null, under: true }, id);
  }
  await shows('line', ['bit', 'fox'], { size: 4 }); await step(5);
  for (const id of ['bit', 'fox']) assert.deepEqual(await comes(id, 'pointer', null), { played: true, reason: null, under: true }, `${id}, in the row`);
});

test('at rest nothing is drawn, a move asked for then isn\'t played, and one that was on goes on afterwards', async t => {
  const { put, shows, step, play, plays, show, told, until, me } = await open(t);
  put(design('bit'));
  await shows('wide', ['bit']); await step(5);
  const call = plays('bit', 'near'); await step(30);
  show.rest(true); await step(3);
  const at = feet(me('bit')); await step(60);
  assert.deepEqual(feet(me('bit')), at);
  show.rest(false);
  assert.ok(await until(() => told.some(m => m.call === call), 3000));
  assert.equal(told.find(m => m.call === call).played, true);
  show.rest(true);
  assert.equal((await play('bit', 'near')).reason, 'paused');
});

test('it snows when it is asked to, also before anybody is there', async t => {
  const { put, shows, show, step } = await open(t);
  show.snow(true);
  put(design('bit'));
  await shows('close', ['bit']); await step(5);
  assert.equal(show.runtime().getOptions().weather.kind, 'snow');
  show.snow(false); await step(5);
  assert.equal(show.runtime().getOptions().weather.kind, 'off');
});

test('another size of the picture: they are drawn for it and stand in their places', async t => {
  const { put, shows, show, step, me, space } = await open(t);
  put(design('bit'));
  await shows('close', ['bit']); await step(5);
  const { s } = me('bit');
  Object.assign(space, { width: 586, height: 202 }); show.refit(); await step(5);
  assert.ok(me('bit').s < s);
  assert.deepEqual(feet(me('bit')), [293, 184]);
});

test('resizing a covered picture starts no runs until it comes back', async t => {
  const { put, shows, show, step, me, space } = await open(t);
  put(design('bit'));
  await shows('close', ['bit']); await step(5);
  const { gen } = me('bit');
  Object.assign(space, { width: 0, height: 0 }); show.refit();
  show.rest(true);
  Object.assign(space, { width: 586, height: 202 }); show.refit();
  assert.equal(me('bit').gen, gen);
  show.rest(false);
  assert.deepEqual(feet(me('bit')), [293, 184]);
});

test('a friend that comes along takes part: whoever climbs onto it stands on it for a while', async t => {
  const { put, shows, me, step, play } = await open(t);
  put(design('snail'));
  await shows('wide', ['snail']); await step(20);
  let onIt = 0;
  assert.equal((await play('snail', 'hitchhike', {}, () => { const friend = me('bit'), snail = me('snail'); if (friend && Math.abs(friend.x - snail.x) < 20 && snail.y < friend.y - 20) onIt++; })).played, true);
  assert.ok(onIt > 60, `${onIt}`);
});

for (const [key, what] of [['parties', 'a party'], ['evil', 'one that turns evil']]) test(`the first thing a line does together is ${what}: the others take part`, async t => {
  const { put, shows, me, cast, step, play } = await open(t), part = new Set();
  put(...names(['bit', 'clawd', 'chrome']));
  await shows('line', ['bit', 'clawd', 'chrome']); await step(20);
  const at = new Map(cast().map(id => [id, me(id).x]));
  assert.equal((await play(null, key, {}, () => { for (const id of cast()) if (key === 'parties' ? me(id).dancing : !me(id).evil && Math.abs(me(id).x - at.get(id)) > 3 * me(id).s) part.add(id); })).played, true);
  assert.ok(part.size, 'nobody does');
});

// Whoever has read the page for a minute hasn't touched the picture for as long: nobody in it may take that for being alone and fall asleep.
test('asked for after a long look at the page, a move with a friend plays, and so does a party', async t => {
  const { put, shows, me, cast, step, play } = await open(t);
  put(design('fox'));
  await shows('wide', ['fox']); await step(4000);
  let met = 0, slept = 0;
  const sees = () => { for (const id of cast()) if (me(id).sleeping) slept++; if (cast().includes('bit') && Math.abs(me('bit').x - me('fox').x) < 40 * me('fox').s) met++; };
  assert.equal((await play('fox', 'tailtap', {}, sees)).played, true);
  assert.ok(met > 60 && !slept, `${met} together, ${slept} asleep`);
  put(...names(['bit', 'clawd', 'chrome']));
  await shows('line', ['bit', 'clawd', 'chrome']); await step(4000);
  let dancing = 0;
  assert.equal((await play(null, 'parties', {}, () => { sees(); dancing = Math.max(dancing, cast().filter(id => me(id).dancing).length); })).played, true);
  assert.deepEqual([dancing, slept], [2, 0], 'two dance to what the third one plays');
});

test('the friends that come along are there, and so are the moves they come for', () => {
  for (const id of WITH_A_FRIEND) assert.ok(existsSync(new URL(`../engine/abilities/${id}.js`, import.meta.url)), id);
  assert.deepEqual([friendOf('bit'), friendOf('fox')], ['chrome', 'bit']);
});

test('the frame takes a checked set of blocks before the first move and replaces it live', async t => {
  const { block } = JSON.parse((await import('node:fs')).readFileSync(new URL('./blocks/stripe.json', import.meta.url)));
  const { kindOf } = await import('../engine/abilities/playerblocks.js');
  const { put, shows, show, me } = await open(t);
  const builder = testDesign('gardener'), choice = 'block:' + block.id;
  const give = blocks => show.blocks(blocks);
  give([block]);
  put(builder);
  await shows('close', [[builder.id, { block: choice }]]);
  const kind = () => kindOf(me(builder.id));
  assert.deepEqual(kind(), block);
  give([null, { ...block, rows: block.rows.slice(1) }]);
  assert.equal(kind(), 'own');
  give([block]);
  assert.deepEqual(kind(), block);
  give([]);
  assert.equal(kind(), 'own');
});
