// Which animations a companion of ours plays, as it is picked, switched and kept: what the storage holds afterwards, what a new
// runtime makes of it, also of a text full of nonsense, and when the runtime tells about it. Only what runtime/README.md promises
// ("Skins and animations somebody made for a companion") is asked, and what is seen (tools/lib/marked-plays.mjs marks the pictures).
//   node --test tools/own-plays-kept-from-outside.test.mjs
import { marked, markedMoments, picksOf, read, renamed, stand } from './lib/marked-plays.mjs';   // (first: it brings what the engine needs of a page)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './lib/files-from-others.mjs';
import { can } from '../engine/catalog.js';
import { makeCompanion } from '../engine/companion.js';
import { applySettings, settingsOf } from '../engine/settings.js';
import { wait } from '../engine/core.js';
import { ability } from '../engine/abilities.js';
import { layOwn } from '../engine/own-play.js';
import { writeAnimation } from '../engine/own-file.js';
import { writeMade } from '../engine/made-file.js';
import { withPlays } from '../engine/plays.js';
import { createMade } from '../maker/companions.js';
import { createKept } from '../preview/kept.js';
import { bindMade } from '../runtime/made.js';
import { plain } from './lib/hostile-designs.mjs';
import { leaningOf, madeId, paintedOf } from './lib/our-plays.mjs';

const MOMENTS = ['walk', 'fly', 'sleep', 'attack'], GOOD = /^my-[a-z0-9]{12}$/;
const textOf = ({ saved }, id) => JSON.parse(saved.get(`companion.${id}`) ?? 'null');
const owns = ({ changes }) => changes.filter(({ type }) => type === 'own').length;
// Does it, and says which pictures were seen meanwhile: the moment and the version, each once.
async function play(live, id, as, options = {}) {
  const it = live.begin(id, as, { by: 80, ...options }), marks = new Set();
  for (let i = 0; i < 2600 && !it.over; i++) { await live.step(); for (const mark of live.seen()) marks.add(mark.split('.')[0]); }
  assert.ok(it.over, `${id}, ${as}: it comes to an end`);
  await live.step(6);
  return [...marks].sort();
}
const all = files => Object.values(files);

// ---------- picked ----------
for (const id of ['bit', 'bee', 'terminal', 'clawd']) test(`${id}: a pick counts only while a file for that moment is here, and is kept as long as it isn't`, () => {
  const files = markedMoments(read(id)), way = files.walk ? 'walk' : 'fly', plays = picksOf(files);
  return stand([id], async (live, me) => {
    const { runtime } = live;
    runtime.setCompanion(id, { plays });
    const { design } = me;
    assert.deepEqual([runtime.getCompanion(id).plays, textOf(live, id).plays, design === runtime.baseOf(id), owns(live)], [plays, plays, true, 0], 'nobody has a file yet');
    for (const as of Object.keys(plays)) assert.deepEqual(await play(live, id, as), [], `${as}: by itself`);
    // Everything else that is saved meanwhile takes the picks along.
    runtime.setCompanion(id, { size: 1 });
    runtime.setCompanion(id, { skin: 'gold', outfit: { head: 'none' } });
    assert.deepEqual([textOf(live, id).plays, textOf(live, id).skin, textOf(live, id).size], [plays, 'gold', 1]);
    runtime.setCompanion(id, { skin: 'original', size: 0 });
    // Files with these ids, but each for another moment.
    const ids = [plays[way], plays.sleep, plays.attack], [w, s, a] = [files[way], files.sleep, files.attack], as = (file, which) => ({ ...file, play: { ...file.play, id: which } });
    runtime.setOwn(id, { animations: [as(w, ids[1]), as(s, ids[2]), as(a, ids[0])] });
    for (const one of Object.keys(plays)) assert.deepEqual(await play(live, id, one), [], `${one}: a file for another moment`);
    assert.deepEqual([runtime.getCompanion(id).plays, textOf(live, id).plays], [plays, plays]);
    // The right ones.
    runtime.setOwn(id, { animations: all(files) });
    for (const one of Object.keys(plays)) assert.deepEqual(await play(live, id, one), [`${one} 1`], `${one}: its file is here`);
    runtime.setOwn(id, { animations: [] });
    for (const one of Object.keys(plays)) assert.deepEqual(await play(live, id, one), [], `${one}: the file is gone`);
    runtime.setCompanion(id, { size: -1 });
    assert.deepEqual([runtime.getCompanion(id).plays, textOf(live, id).plays, runtime.inspect.all[id].design === runtime.baseOf(id)], [plays, plays, true]);
    runtime.setOwn(id, { animations: all(files) });
    assert.deepEqual(await play(live, id, way), [`${way} 1`], 'and it is back');
  });
});

test('picks are given as a whole, and left out they stay; each counts at once', () => {
  const files = markedMoments(read('dog')), free = [files.idle.play.id, files.dance.play.id].sort(), other = marked(leaningOf(read('dog'), 'walk', { view: 'side', n: 12 }), 2);
  return stand(['dog'], async (live, me) => {
    const { runtime } = live, ids = () => (me.design.plays ?? []).map(({ id }) => id).sort();
    runtime.setOwn('dog', { animations: [...all(files), other] });
    assert.deepEqual([ids(), runtime.getCompanion('dog').plays], [free, {}], 'one for now and then and a dance need no pick');
    runtime.setCompanion('dog', { plays: { walk: files.walk.play.id } });
    assert.deepEqual(ids(), [files.walk.play.id, ...free].sort(), 'at once, not in the next frame');
    runtime.setCompanion('dog', { plays: { sleep: files.sleep.play.id } });
    assert.deepEqual([runtime.getCompanion('dog').plays, ids()], [{ sleep: files.sleep.play.id }, [files.sleep.play.id, ...free].sort()], 'the walk is not in it any more');
    runtime.setCompanion('dog', { size: 1 });
    runtime.setCompanion('dog', {});
    assert.deepEqual(runtime.getCompanion('dog').plays, { sleep: files.sleep.play.id });
    // What was handed over or out can be changed afterwards.
    const given = { walk: other.play.id };
    runtime.setCompanion('dog', { plays: given });
    given.walk = files.walk.play.id; runtime.getCompanion('dog').plays.walk = files.walk.play.id; runtime.getCompanion('dog').plays.sleep = files.sleep.play.id;
    assert.deepEqual([runtime.getCompanion('dog').plays, textOf(live, 'dog').plays], [{ walk: other.play.id }, { walk: other.play.id }]);
    assert.deepEqual([await play(live, 'dog', 'walk'), await play(live, 'dog', 'sleep')], [['walk 2'], []]);
    runtime.setCompanion('dog', { plays: {} });
    assert.deepEqual([ids(), textOf(live, 'dog').plays, await play(live, 'dog', 'walk')], [free, {}, []]);
  });
});

// ---------- switches ----------
for (const as of ['idle', 'dance']) test(`${as}: one that is switched off stays off: through a delete, other changes, an Undo and a new start`, async () => {
  const files = markedMoments(read('bit')), name = `bit.${files[as].play.id}`, options = { designs: { bit: read('bit') } };
  let saved = {};
  await stand(['bit'], async (live, me) => {
    const { runtime } = live;
    runtime.setOwn('bit', { animations: all(files) });
    assert.deepEqual([can(me, name), runtime.getCompanion('bit').does], [true, {}], 'on from the start, and that is no entry');
    runtime.setCompanion('bit', { does: { [name]: false, 'party.host': true } });
    const text = textOf(live, 'bit').does;
    assert.deepEqual([can(me, name), text[name]], [false, false]);
    assert.deepEqual(await play(live, 'bit', as, { name: files[as].play.id }), [`${as} 1`], 'Show me has it all the same');
    runtime.setOwn('bit', { animations: [] });
    runtime.setCompanion('bit', { size: 1 });
    runtime.setCompanion('bit', { skin: 'gold', does: runtime.getCompanion('bit').does });
    assert.deepEqual(textOf(live, 'bit').does, text);
    runtime.setOwn('bit', { animations: all(files) });
    assert.deepEqual([can(me, name), runtime.getCompanion('bit').does], [false, text]);
    runtime.setOwn('bit', { animations: [] });
    saved = Object.fromEntries(live.saved);
  }, options);
  // The next start, where the files come a moment later.
  await stand(['bit'], async (live, me) => {
    const { runtime } = live;
    runtime.setCompanion('bit', { size: 0 });
    runtime.setOwn('bit', { animations: all(files) });
    assert.deepEqual([can(me, name), textOf(live, 'bit').does[name], runtime.getCompanion('bit').does['party.host']], [false, false, true]);
    runtime.setCompanion('bit', { does: { ...runtime.getCompanion('bit').does, [name]: true } });
    assert.deepEqual([can(me, name), name in textOf(live, 'bit').does, textOf(live, 'bit').does['party.host']], [true, false, true]);
    runtime.setOwn('bit', { animations: [] });
    runtime.setOwn('bit', { animations: all(files) });
    assert.equal(can(me, name), true, 'on again it stays on, too');
  }, { ...options, saved });
});

test('alive for minutes, it does the one that is switched on by itself now and then, and never the one that is off', () => {
  const design = read('terminal'), base = markedMoments(design).idle, [on, off] = [1, 2].map(version => marked({ ...base, play: { ...base.play, id: madeId(20 + version) } }, version));
  return stand(['terminal'], async live => {
    const { runtime } = live, seen = new Set();
    runtime.setCompanion('terminal', { activity: 'lively', does: { [`terminal.${off.play.id}`]: false } });
    runtime.setOwn('terminal', { animations: [on, off] });
    runtime.setOptions({ alive: true });
    for (let i = 0; i < 30000 && !(i > 9000 && seen.size); i++) {
      // (Somebody is at the computer, or it would only sleep.)
      if (i % 300 === 0) live.input({ type: 'move', x: 100 + i % 700, y: 60, pointerId: 1, pointerType: 'mouse', pressed: false });
      await live.step();
      for (const mark of live.seen()) seen.add(mark.split('.')[0]);
    }
    assert.deepEqual([...seen], ['idle 1']);
  });
});

test('of the switches of files that are not here the newest hundred are kept, and only under the companion\'s own name', () => {
  const name = n => `duck.${madeId(1000 + n)}`, off = (from, to) => Object.fromEntries(Array.from({ length: to - from }, (_, i) => [name(from + i), false]));
  return stand(['duck'], async live => {
    const { runtime } = live, kept = () => Object.keys(runtime.getCompanion('duck').does);
    runtime.setCompanion('duck', { does: off(0, 100) });
    assert.deepEqual(kept(), Object.keys(off(0, 100)));
    runtime.setCompanion('duck', { does: { ...runtime.getCompanion('duck').does, [name(100)]: false } });
    assert.deepEqual([kept().length, kept().includes(name(100)), kept().includes(name(0)), kept().includes(name(1))], [100, true, false, true], 'the oldest one goes');
    runtime.setCompanion('duck', { does: off(0, 260) });
    assert.deepEqual([...kept()].sort(), Object.keys(off(160, 260)).sort());
    assert.deepEqual(Object.keys(textOf(live, 'duck').does).sort(), kept().sort());
    // Not this one's, not an id of that kind, or no `false`.
    const strange = { [`bit.${madeId(1)}`]: false, [madeId(1)]: false, 'duck.my-short': false, 'duck.my-00000000000A': false, [`duck.${madeId(3)}.x`]: false, [`Duck.${madeId(3)}`]: false,
      [name(1)]: true, [name(2)]: 0, [name(3)]: null, [name(4)]: 'false', [name(5)]: {}, 'duck.': false, duck: false, constructor: false, toString: false };
    runtime.setCompanion('duck', { does: { ...strange, [name(6)]: false, chair: false } });
    assert.deepEqual(runtime.getCompanion('duck').does, { chair: false, [name(6)]: false });
    runtime.setCompanion('duck', { does: {} });
    assert.deepEqual(runtime.getCompanion('duck').does, {});
  });
});

// ---------- strange texts ----------
const A = madeId(1), B = madeId(2), many = make => Object.fromEntries(Array.from({ length: 100000 }, (_, i) => make(i)));
const STRANGE = {
  'nothing': undefined, 'null': null, 'a number': 7, 'a text': A, 'an empty text': '', 'yes': true, 'a list': [A, B], 'a list of lists': [['walk', A]], 'an empty list': [],
  'ids that are none': { walk: 'my-', fly: 'my-00000000000', sleep: 'my-0000000000001', attack: 'MY-000000000001' }, 'ids with a line behind': { walk: `${A}\n`, sleep: ` ${A}`, attack: `${A} ` },
  'big letters': { walk: 'my-00000000000A', sleep: 'my-ÄÖÜ000000001' }, 'other types': { walk: 1, fly: null, sleep: [A], attack: { id: A } }, 'one good among them': { walk: A, fly: 3, sleep: 'gold', attack: B },
  'moments that are none': { idle: A, travel: A, jump: A, Walk: A, 'walk ': A, '': A, 0: A }, 'another companion\'s name': { walk: `bit.${A}`, sleep: 'bit' },
  'a hundred thousand': many(i => [`walk${i}`, A]), 'a hundred thousand and a good one': { ...many(i => [`m${i}`, madeId(i)]), sleep: B }, 'very long': { walk: 'my-'.padEnd(3e6, '0'), attack: B },
  'what every object has': { constructor: A, toString: A, hasOwnProperty: A, valueOf: A, sleep: A }, 'deep': JSON.parse(`${'{"walk":'.repeat(3000)}"${A}"${'}'.repeat(3000)}`),
};
// (These can only be written as a text.)
const RAW = { '__proto__ in it': `{"__proto__":{"walk":"${A}"},"sleep":"${B}"}`, '__proto__ alone': `{"__proto__":"${A}"}`, 'a moment twice': `{"walk":"${A}","walk":"${B}"}`, 'a moment as __proto__': `{"walk":{"__proto__":"${A}"},"attack":"${A}"}` };
// What of it can be kept.
const goodOf = plays => Object.fromEntries(MOMENTS.filter(as => plays && typeof plays === 'object' && !Array.isArray(plays) && Object.hasOwn(plays, as) && typeof plays[as] === 'string' && GOOD.test(plays[as])).map(as => [as, plays[as]]));
const REST = { skin: 'gold', outfit: { head: 'crown', body: 'none' }, size: 1, activity: 'calm', parachute: { color: 'match', pattern: 'stripes' }, does: { chair: false } };

for (const from of ['the storage', 'setCompanion']) test(`whatever ${from} has for the picks, only good ones play, nothing throws and nothing else of the settings is lost`, async () => {
  const rows = [...Object.entries(STRANGE).map(([what, plays]) => [what, JSON.stringify({ ...REST, plays })]), ...Object.entries(RAW).map(([what, plays]) => [what, `${JSON.stringify(REST).slice(0, -1)},"plays":${plays}}`])];
  const files = markedMoments(read('duck'));
  for (const [what, text] of rows) {
    const settings = JSON.parse(text), good = goodOf(settings.plays);
    await stand(['duck'], async (live, me) => {
      const { runtime } = live;
      if (from === 'setCompanion') runtime.setCompanion('duck', settings);
      const { plays, ...rest } = runtime.getCompanion('duck');
      assert.deepEqual(plays, good, what);
      assert.deepEqual(Object.fromEntries(Object.keys(REST).map(key => [key, rest[key]])), REST, what);
      assert.deepEqual([Object.getPrototypeOf(plays) === Object.prototype, plays.idle, {}.walk], [true, undefined, undefined], what);
      runtime.setOwn('duck', { animations: all(files) });
      await live.step(2);
      assert.deepEqual((me.design.plays ?? []).map(({ id }) => id).sort(), [files.idle.play.id, files.dance.play.id, ...MOMENTS.filter(as => files[as] && good[as] === files[as].play.id).map(as => good[as])].sort(), what);
      // Saved again, and read by the next one.
      runtime.setCompanion('duck', { size: 0 });
      const kept = from === 'the storage' && text.length < 16384 && settings.plays !== undefined ? settings.plays : good;
      assert.deepEqual([textOf(live, 'duck').plays, textOf(live, 'duck').skin, live.saved.get('companion.duck').length < 2000], [kept, 'gold', true], what);
    }, from === 'setCompanion' ? {} : { saved: { 'companion.duck': text } });
  }
});

test('nonsense for the switches does no harm to the picks and to other switches, and the other way round', async () => {
  const good = `duck.${A}`, rows = [null, 7, 'x', [good], { [good]: false, jetpack: 'no', chair: false }, { ...many(i => [`duck.${madeId(i)}`, false]), chair: false }, { ...many(i => [`x${i}`, false]), [good]: false }];
  for (const does of [...rows.map(row => JSON.stringify(row)), `{"__proto__":{"${good}":false},"chair":false}`]) {
    await stand(['duck'], async live => {
      const { runtime } = live, got = runtime.getCompanion('duck'), its = JSON.parse(does);
      assert.deepEqual([got.plays, got.skin], [{ walk: B }, 'gold'], does.slice(0, 60));
      const off = Object.keys(got.does).filter(name => name.startsWith('duck.'));
      assert.ok(off.length <= 100 && Object.values(got.does).every(on => typeof on === 'boolean'), does.slice(0, 60));
      if (its && Object.hasOwn(its, 'chair')) assert.equal(got.does.chair, false, does.slice(0, 60));
      if (its && !Array.isArray(its) && Object.hasOwn(its, good) && Object.keys(its).filter(name => name.startsWith('duck.')).length <= 100) assert.equal(got.does[good], false, does.slice(0, 60));
      assert.deepEqual([Object.keys({}), {}[good]], [[], undefined]);
    }, { saved: { 'companion.duck': `{"skin":"gold","plays":{"walk":"${B}"},"does":${does}}` } });
  }
});

test('settings go through applySettings and settingsOf unchanged, for each companion of a few kinds', () => {
  for (const id of ['bit', 'clawd', 'bee', 'medusa', 'loose-shadow']) {
    const me = makeCompanion(read(id), 4), plays = { walk: A, fly: B, sleep: madeId(3), attack: madeId(4) }, off = { [`${id}.${madeId(5)}`]: false };
    applySettings(me, { plays, does: off });
    const once = settingsOf(me);
    assert.deepEqual([me.plays, once.plays, once.does], [plays, plays, off], id);
    applySettings(me, JSON.parse(JSON.stringify(once)));
    assert.deepEqual(settingsOf(me), once, id);
    applySettings(me, {});
    assert.deepEqual([settingsOf(me).plays, settingsOf(me).does], [{}, {}], id);
    applySettings(me);
    assert.deepEqual(settingsOf(me).plays, {}, id);
  }
});

// ---------- what is told ----------
test('an `own` change comes only when what plays or rests is another; other settings leave the very same design', () => {
  const design = read('cactus'), files = markedMoments(design), second = marked(leaningOf(design, 'walk', { view: 'side', n: 13 }), 2), skin = paintedOf(design, 40);
  return stand(['cactus'], async (live, me) => {
    const { runtime } = live;
    runtime.setOwn('cactus', { skins: [skin], animations: [...all(files), second] });
    runtime.setCompanion('cactus', { plays: picksOf(files) });
    const told = owns(live), { design: its } = me, same = what => assert.deepEqual([owns(live), me.design === its], [told, true], what);
    for (const [what, settings] of Object.entries({ size: { size: 1 }, 'one of our skins': { skin: 'gold' }, 'a skin of the person\'s': { skin: skin.id }, 'a skin that isn\'t here': { skin: madeId(77) }, hat: { outfit: { head: 'crown' } }, parachute: { parachute: { color: 'gold', pattern: 'dots' } },
      'its level': { activity: 'lively' }, paint: { paint: { A: false } }, 'another switch': { does: { jetpack: true, chair: false } }, 'the same picks': { plays: { ...picksOf(files) } }, 'a pick for a moment it never has': { plays: { ...picksOf(files), fly: madeId(66) } }, 'nothing': {} })) { runtime.setCompanion('cactus', settings); same(what); }
    runtime.setOptions({ size: 5, activity: 'calm' });
    runtime.setOwn('cactus', {});
    runtime.setOwn('cactus');
    runtime.setOwn('cactus', { skins: structuredClone([skin]), animations: structuredClone([...all(files), second]) });
    same('the same set once more');
    // Another pick: told once. (Whoever listens has the new design already.)
    let heard = null;
    const off = runtime.on('change', change => { if (change.type === 'own') heard = me.design.plays.map(({ id }) => id).includes(second.play.id); });
    runtime.setCompanion('cactus', { plays: { ...picksOf(files), walk: second.play.id } });
    off();
    assert.deepEqual([owns(live), heard], [told + 1, true]);
    runtime.setCompanion('cactus', { plays: { ...picksOf(files), walk: second.play.id } });
    assert.equal(owns(live), told + 1);
  });
});

test('nobody has a file: the design is the one that was loaded, nothing is told, and "plays" is all that is new in what is kept', () => stand(['bit', 'clawd', 'bee'], async live => {
  const { runtime, all: here } = live;
  for (const id of ['bit', 'clawd', 'bee']) {
    assert.equal(here[id].design, runtime.baseOf(id));
    runtime.setCompanion(id, { size: 1 });
    runtime.setOwn(id, { skins: [], animations: [] });
    runtime.setOwn(id, { animations: [] });
    assert.equal(here[id].design, runtime.baseOf(id));
    const { plays, ...rest } = textOf(live, id);
    assert.deepEqual([plays, rest], [{}, { skin: 'original', paint: {}, outfit: { head: 'none', body: 'none' }, size: 1, activity: null, parachute: { color: 'match', pattern: 'plain' }, does: {} }]);
  }
  assert.equal(owns(live), 0);
  for (const id of ['nobody', 'constructor', '__proto__', '']) assert.equal(runtime.baseOf(id), null, id);
}));

test('setOwn: a kind that is left out stays, an empty list takes all of it away, and what isn\'t a list of such files throws and changes nothing', () => {
  const design = read('medusa'), files = markedMoments(design), skins = [paintedOf(design, 41), paintedOf(design, 42, { color: '#334455' })];
  return stand(['medusa'], async (live, me) => {
    const { runtime } = live, has = () => [(me.design.plays ?? []).length > 0, ...skins.map(({ id }) => Object.hasOwn(me.design.skins, id))];
    runtime.setOwn('medusa', { skins, animations: [files.idle] });
    assert.deepEqual(has(), [true, true, true]);
    runtime.setOwn('medusa', { skins: [skins[0]] });
    assert.deepEqual(has(), [true, true, false]);
    runtime.setOwn('medusa', { skins: undefined, animations: [] });
    assert.deepEqual(has(), [false, true, false]);
    runtime.setOwn('medusa', { animations: [files.idle] });
    runtime.setOwn('medusa', { skins: [] });
    assert.deepEqual(has(), [true, false, false]);
    const { design: its } = me, told = owns(live);
    for (const animations of [null, 7, 'x', {}, { 0: files.idle, length: 1 }, [null], [7], ['x'], [undefined], [{}], [{ play: null }], [{ ...files.idle, play: undefined }], [files.idle.play], [files.idle, skins[0]]]) {
      assert.throws(() => runtime.setOwn('medusa', { animations }), undefined, JSON.stringify(animations)?.slice(0, 60));
      assert.deepEqual([me.design === its, owns(live)], [true, told], JSON.stringify(animations)?.slice(0, 60));
    }
    // Skins that are good beside animations that aren't: neither of them.
    assert.throws(() => runtime.setOwn('medusa', { skins, animations: 7 }));
    assert.deepEqual([me.design === its, owns(live)], [true, told]);
  });
});

// ---------- which rest ----------
test('those that can\'t play are named with the reason, and what was wrong is asked anew when the companion or the file is another', () => {
  const design = read('bit'), files = markedMoments(design), strange = { ...files.sleep, on: { ...files.sleep.on, art: files.sleep.on.art.map(row => row.replace(/[^.]/g, 'Q')) } }, fly = { ...files.sleep, play: { ...files.idle.play, id: madeId(9), as: 'fly' } };
  delete fly.play.times;
  return stand(['bit'], async live => {
    const { runtime } = live;
    runtime.setCompanion('bit', { plays: { ...picksOf(files), fly: fly.play.id } });
    runtime.setOwn('bit', { animations: [files.walk, strange, fly, files.idle] });
    assert.deepEqual(live.rests('bit'), { [strange.play.id]: 'redrawn', [fly.play.id]: 'kind' });
    assert.deepEqual([await play(live, 'bit', 'walk'), await play(live, 'bit', 'sleep')], [['walk 1'], []]);
    runtime.setOwn('bit', { animations: [files.walk, files.sleep, files.idle] });
    assert.deepEqual([live.rests('bit'), await play(live, 'bit', 'sleep')], [{}, ['sleep 1']]);
  });
});

// ---------- one that threw ----------
test('one that threw rests until its file is another one or was gone: not by a pick, a switch, a skin or another file', () => {
  const design = read('bit'), files = markedMoments(design), skin = paintedOf(design, 43), extra = marked(leaningOf(design, 'attack', { n: 14 }), 3);
  return stand(['bit'], async live => {
    const { runtime } = live, { errors } = live, wrong = { [files.walk.play.id]: 'wrong' }, picks = picksOf(files), set = more => runtime.setOwn('bit', { animations: [...all(files).slice(more?.walk === null ? 1 : 0), ...(more?.extra ?? [])] });
    set();
    runtime.setCompanion('bit', { plays: picks });
    const whole = live.broken('bit', files.walk.play.id);
    assert.deepEqual(await play(live, 'bit', 'walk'), []);
    whole();
    assert.deepEqual([errors.length, live.failed(), live.rests('bit'), runtime.getCompanion('bit').plays], [1, [], wrong, picks]);
    const still = async what => { assert.deepEqual([live.rests('bit'), errors.length], [wrong, 1], what); assert.deepEqual(await play(live, 'bit', 'walk'), [], what); };
    runtime.setCompanion('bit', { plays: {} }); runtime.setCompanion('bit', { plays: picks }); await still('picked again');
    runtime.setOwn('bit', { skins: [skin] }); runtime.setCompanion('bit', { skin: skin.id }); await still('another skin');
    runtime.setCompanion('bit', { skin: 'original', does: { [`bit.${files.idle.play.id}`]: false } }); await still('a switch');
    set({ extra: [extra] }); await still('another file comes');
    runtime.setOwn('bit', { animations: structuredClone([...all(files), extra]) }); await still('the same files once more');
    set(); await still('another file goes');
    runtime.setOnScreen('bit', false); await live.step(3); runtime.setOnScreen('bit', true); assert.ok(await live.until(() => live.all.bit.idle)); await live.step(5); await still('off the screen and on again');
    assert.deepEqual(await play(live, 'bit', 'sleep'), ['sleep 1'], 'the others play');
    // Another name is enough.
    runtime.setOwn('bit', { animations: [renamed(files.walk), files.sleep, files.attack, files.idle] });
    assert.deepEqual([live.rests('bit'), await play(live, 'bit', 'walk')], [{}, ['walk 1']]);
    // Broken again; gone in between, it gets another try.
    const wholeAgain = live.broken('bit', files.walk.play.id);
    await play(live, 'bit', 'walk'); wholeAgain();
    assert.deepEqual([live.rests('bit'), errors.length], [wrong, 2]);
    runtime.setOwn('bit', { animations: [files.sleep] });
    assert.deepEqual(live.rests('bit'), {});
    runtime.setOwn('bit', { animations: [renamed(files.walk), files.sleep] });
    assert.deepEqual([live.rests('bit'), await play(live, 'bit', 'walk'), errors.length], [{}, ['walk 1'], 2]);
  }, { throws: true });
});

test('two of its animations are broken at the same time: each rests from when it throws, and nothing else becomes of it', async () => {
  const design = read('ghost'), files = markedMoments(design), [first, second] = [files.attack.play.id, files.sleep.play.id];
  for (const how of ['asked', 'drawn']) for (const skin of ['original', 'gold']) await stand(['ghost'], async live => {
    live.runtime.setOwn('ghost', { animations: all(files) });
    live.runtime.setCompanion('ghost', { plays: picksOf(files), skin });
    live.broken('ghost', first, how); live.broken('ghost', second, how);
    for (const [as, wrong] of [['attack', { [first]: 'wrong' }], ['sleep', { [first]: 'wrong', [second]: 'wrong' }]]) {
      // (When the first one has thrown, the others are laid in anew from their files, which are whole.)
      if (as === 'sleep' && how === 'drawn') live.broken('ghost', second, how);
      const it = live.begin('ghost', as);
      assert.ok(await live.until(() => it.over, 3000), as);
      assert.deepEqual([it.answer.played, live.rests('ghost'), live.failed(), live.errors.length], [true, wrong, [], Object.keys(wrong).length], `${as} ${how} ${skin}`);
    }
  }, { throws: true });
});

test('an error that isn\'t the animation\'s takes the companion off as ever, also while one is on', async () => {
  const files = markedMoments(read('bee')), says = async (run, what) => stand(['bee', 'duck'], async (live, bee, duck) => {
    live.runtime.setOwn('bee', { animations: all(files) });
    live.runtime.setCompanion('bee', { plays: picksOf(files) });
    await run(live, bee);
    await live.step(5);
    assert.deepEqual([live.failed().map(({ id }) => id), live.errors.length, live.cast.includes(bee), live.cast.includes(duck), live.rests('bee')], [['bee'], 1, false, true, {}], what);
    // Put on again it plays as before.
    bee.pose.swap = null;
    live.runtime.setOnScreen('bee', true);
    assert.ok(await live.until(() => bee.idle));
    assert.deepEqual(await play(live, 'bee', 'sleep'), ['sleep 1'], what);
  }, { throws: true });
  await says(async (live, bee) => { live.runtime.commands.run(bee, async g => { await wait(100, g); throw new Error('its own run'); }); await live.step(8); }, 'its own run');
  // Its way through the air throws while the pictures are on.
  const way = ability('beeline'), { travel } = way ?? {};
  assert.ok(travel, 'the bee has a way of its own');
  try {
    await says(async (live, bee) => {
      way.travel = (spot, g, ...rest) => Promise.race([travel(spot, g, ...rest), (async () => { for (let i = 0; i < 40 && !live.seen().length; i++) await wait(33, g); throw new Error('its way'); })()]);
      const it = live.begin('bee', 'fly', { key: 'beeline' }), marks = new Set();
      for (let i = 0; i < 400 && !it.over; i++) { await live.step(); for (const mark of live.seen()) marks.add(mark.split('.')[0]); }
      assert.deepEqual([it.answer?.reason, [...marks]], ['failed', ['fly 1']]);
      way.travel = travel;
    }, 'its way through the air');
  } finally { way.travel = travel; }
  await says(async (live, bee) => { bee.pose.swap = () => { throw new Error('its drawing'); }; await live.step(3); }, 'nothing of the kind is on, and it can\'t be drawn');
});

test('one that somebody made themselves, with animations in its design, is taken off by its own error', () => {
  const files = markedMoments(read('duck')), robin = withPlays({ ...layOwn(read('duck'), [files.walk, files.idle]).design, id: 'my-robin0000001' });
  return stand(['my-robin0000001'], async (live, me) => {
    live.runtime.setOwn('my-robin0000001', { animations: [files.sleep] });
    assert.deepEqual(me.design.plays.map(({ as }) => as).sort(), ['idle', 'walk'], 'its own stay, and none comes in');
    live.broken('my-robin0000001', files.walk.play.id);
    live.begin('my-robin0000001', 'walk');
    await live.step(30);
    assert.deepEqual([live.failed().map(({ id }) => id), live.errors.length, live.cast.length, live.rests('my-robin0000001')], [['my-robin0000001'], 1, 0, {}]);
  }, { designs: { 'my-robin0000001': robin }, throws: true });
});

test('a preview with other animations under the same id: its error is the preview\'s, and nothing of the one on screen rests', () => {
  const files = markedMoments(read('bit'));
  return stand(['bit'], async (live, bit) => {
    const { runtime } = live;
    runtime.setOwn('bit', { animations: all(files) });
    runtime.setCompanion('bit', { plays: picksOf(files) });
    const tried = withPlays(layOwn(read('bit'), [marked(files.idle, 3)]).design), shown = makeCompanion(tried, 4), name = `bit.${files.idle.play.id}`;
    Object.defineProperty(tried.plays[0], 'steps', { get() { throw new Error('the preview\'s'); } });
    const said = Promise.resolve().then(() => ability(name).idle({ me: shown, n: shown.gen })).then(() => 'nothing', String);
    await live.step(40);
    assert.match(await said, /the preview's/);
    assert.deepEqual([live.rests('bit'), live.errors, live.failed()], [{}, [], []]);
    assert.deepEqual([await play(live, 'bit', 'idle', { name: files.idle.play.id }), live.cast.includes(bit)], [['idle 1'], true]);
  });
});

// ---------- from the files, and copies ----------
test('from the files a host keeps: they come, get another name, are deleted and brought back while it lives on', () => {
  const files = markedMoments(read('dog')), second = markedMoments(read('dog'), 2);
  return stand(['dog'], async (live, me) => {
    const { runtime } = live, host = createKept({ setOnScreen() {} }), made = bindMade(runtime, host), textFor = file => writeAnimation({ for: 'dog', ...file });
    await made.ready;
    runtime.setCompanion('dog', { plays: picksOf(files), does: { [`dog.${files.idle.play.id}`]: false } });
    const keep = async file => { await made.save(file.play.id, textFor(file), made.rev(file.play.id)); await live.step(); };
    for (const file of all(files)) await keep(file);
    assert.deepEqual(made.problems(), []);
    assert.deepEqual([await play(live, 'dog', 'walk'), can(me, `dog.${files.idle.play.id}`)], [['walk 1'], false]);
    // While it walks: another name, then other pictures, then it is deleted, and brought back.
    const it = live.begin('dog', 'walk', { by: 300 });
    await live.step(30);
    assert.deepEqual(live.seen().map(mark => mark.split('.')[0]), ['walk 1']);
    const { gen } = me;
    await keep(renamed(files.walk, 'Trot'));
    assert.deepEqual(live.seen().map(mark => mark.split('.')[0]), ['walk 1']);
    await keep(second.walk);
    assert.deepEqual(live.seen().filter(mark => mark.startsWith('walk 1')), []);
    const gone = await made.remove(files.walk.play.id, made.rev(files.walk.play.id));
    await live.step(2);
    assert.deepEqual([live.seen(), me.gen, me.moving, runtime.getCompanion('dog').plays], [[], gen, true, picksOf(files)]);
    assert.ok(await live.until(() => it.over));
    assert.ok(Math.abs(me.x - it.x) < 1.5);
    await made.restore(files.walk.play.id, gone);
    await live.step(3);
    assert.deepEqual([await play(live, 'dog', 'walk'), runtime.getCompanion('dog').plays], [['walk 2'], picksOf(files)]);
    made.stop();
  });
});

test('a copy of a companion has neither its picks nor its switches of files, and all else as it was', () => {
  const its = { walk: A, sleep: B }, one = 'my-robin0000001', text = writeMade({ design: { ...plain(), group: 'Yours', id: one } });
  return stand(['duck'], async live => {
    const { runtime } = live, made = createMade({ runtime, host: createKept({ setOnScreen() {} }) });
    await made.ready;
    assert.equal((await made.takeIn(text)).id, one);
    runtime.setCompanion(one, { skin: 'gold', size: 1, plays: its, does: { [`${one}.${madeId(5)}`]: false, chair: false } });
    assert.deepEqual([runtime.getCompanion(one).plays, runtime.getCompanion(one).does], [its, { [`${one}.${madeId(5)}`]: false, chair: false }]);
    const { id: copy } = await made.takeIn(text, { how: 'both', like: one }), { plays, does, skin, size } = runtime.getCompanion(copy);
    assert.notEqual(copy, one);
    assert.deepEqual([plays, does, skin, size], [{}, { chair: false }, 'gold', 1]);
    assert.deepEqual([textOf(live, copy).plays, textOf(live, copy).does], [{}, { chair: false }]);
  });
});
