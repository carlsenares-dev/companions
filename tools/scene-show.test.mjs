// What happens in the menu's big picture (maker/scene-show.js, scene-moves.js), with the real runtime on a pretend clock.
//   node --test tools/scene-show.test.mjs
import { design } from './live-runtime.mjs';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { open } from './lib/open-scene.mjs';
import { props } from '../engine/stage.js';
import { WITH_A_FRIEND, friendOf } from '../maker/scene-moves.js';

const names = list => list.map(id => design(id)), feet = me => [Math.round(me.x), Math.round(me.y)];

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

// One of each kind. (Every move of everybody is tried in the browsers: check-scene.mjs.)
for (const [what, id, key, how, saw] of [
  ['a walk', 'bit', 'near', {}, ({ moved }) => moved > 200],
  ['a way through the air', 'bit', 'jetpack', {}, ({ up }) => up > 60],
  ['a nap', 'bit', 'nap', {}, () => true],
  ['the deck chair', 'bit', 'lounge', {}, ({ up }) => up > 20],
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
  const { put, shows, me, cast, step, play, scenery, errors } = await open(t);
  put(design('ares'));
  await shows('wide', ['ares']); await step(20);
  const others = new Set(), out = []; let struck = false, windows = 0, seen = 0, giant = 0;
  const answer = await play('ares', 'fight.ultra', {}, () => {
    if (cast().length > 1) windows = Math.max(windows, scenery.boxes.length);
    for (const id of cast()) { const { bbox } = me(id); if (id !== 'ares') { others.add(id); struck ||= me(id).pose.sit; } if (!bbox) continue; seen++; if (bbox.l < 0 || bbox.r > 866 || bbox.t < 0) out.push(id); }
    const its = [...props].find(({ kind }) => kind === 'storm')?.giant?.bbox;
    if (its) { giant++; if (its.t < 0 || its.l < 0 || its.r > 866) out.push('giant'); }
  });
  assert.deepEqual([answer.played, answer.moved, [...others], struck, windows, out], [true, true, ['bit'], true, 0, []]);
  assert.ok(seen > 200 && giant > 20, `${seen} ${giant}`);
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
  const { put, shows, step, play, me, cast } = await open(t);
  put(design('bit'));
  await shows('wide', ['bit']); await step(5);
  let highest = 999;
  const answer = await play('bit', 'parachute', {}, () => { if (me('bit').chute) highest = Math.min(highest, me('bit').y); });
  assert.equal(answer.played, true);
  assert.ok(highest < 230, `${highest}`);
  await step(5);
  assert.deepEqual([cast(), Math.round(me('bit').y)], [['bit'], 266]);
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
  const hook = plays('bit', 'hook'); await step(20);
  asks('close', ['bit']); assert.ok(await until(() => answer(hook))); await step(10);
  assert.deepEqual([answer(hook).reason, feet(me('bit'))], ['replaced', [433, 266]]);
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

test('the friends that come along are there, and so are the moves they come for', () => {
  for (const id of WITH_A_FRIEND) assert.ok(existsSync(new URL(`../engine/abilities/${id}.js`, import.meta.url)), id);
  assert.deepEqual([friendOf('bit'), friendOf('fox')], ['chrome', 'bit']);
});
