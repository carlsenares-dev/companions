// Dances somebody made for companions of ours, laid in and switched (runtime/own.js, engine/plays.js, engine/catalog.js), and what a dance
// begins with (engine/beginnings.js). Beside it runs a count of its own of who has room, in which order. Written from what is promised,
// without looking at how it works.
//   node --test tools/dances-from-outside.test.mjs
//   node tools/dances-from-outside.test.mjs 3000        so many sets by chance (else 300)
import { marked, read, stand } from './lib/marked-plays.mjs';   // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { ability } from '../engine/abilities.js';
import { limbColors } from '../engine/arms.js';
import { mainOf } from '../engine/at-rest.js';
import * as beginnings from '../engine/beginnings.js';
import { asDrawing } from '../engine/block.js';
import { actionsFor, airborne, can, ownDance } from '../engine/catalog.js';
import { LIMITS } from '../engine/design-check.js';
import { cleanAnimation, cleanPlay } from '../engine/own-file.js';
import { playName } from '../engine/play-pictures.js';
import { withPlays } from '../engine/plays.js';
import { standingFigure } from '../engine/standing.js';
import { effective, pushedOut } from '../runtime/own.js';
import { byChance, idFor, roundOf } from './lib/dances-outside.mjs';
import { leaningOf, madeOf, momentsOf } from './lib/our-plays.mjs';

const MANY = Number(process.env.DANCE_SETS ?? process.argv[2]) || 300, catalogue = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url)));
const PICKED = ['walk', 'fly', 'sleep', 'attack'], idsOf = list => (list ?? []).map(({ id }) => id), byId = (a, b) => (a < b ? -1 : a > b ? 1 : 0), copy = value => structuredClone(value);
const frozen = value => { if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.freeze(value); Object.values(value).forEach(frozen); } return value; };
const bad = (list, says) => assert.equal(list.length, 0, `${says} (${list.length}): ${list.slice(0, 8).join(' | ')}`);
const off = (id, ...ns) => Object.fromEntries(ns.map(n => [`${id}.${idFor(n)}`, false]));

// ---------- a companion of paper, and files for it ----------
const sheet = (n = 0) => Array.from({ length: 6 }, (_, r) => Array.from({ length: 10 }, (_, c) => (n >> (r * 10 + c) % 12 & 1 && r < 2 ? 'B' : 'A')).join(''));
const paper = (room = LIMITS.looks) => ({ id: 'paper', name: 'Paper', moves: { idle: ['peekaboo'] }, body: { kind: 'art', art: sheet(), palette: { A: '#637484', B: '#c25521' }, eyes: { style: 'none', at: [] }, arms: { style: 'none' }, legs: { cols: [], length: 0 },
  ...(room < LIMITS.looks && { variants: Object.fromEntries(Array.from({ length: LIMITS.looks - room }, (_, i) => [`look${i}`, { art: sheet(i + 1) }])) }) } });
const NUMBER = { walk: { stride: 8 }, idle: { times: 1 }, attack: { hit: 0 } };
function fileOf(n, as, { count = as === 'walk' ? 2 : 1, name = `Mine ${n}`, ...more } = {}) {
  const got = cleanAnimation({ for: 'paper', colors: { A: '#637484', B: '#c25521' }, follows: { A: 'A' }, on: { view: 'front', palette: { A: '#637484', B: '#c25521' }, art: sheet() }, play: { id: idFor(n), name, as, view: 'front', ...NUMBER[as], pictures: Array.from({ length: count }, (_, i) => ({ art: sheet((n * 24 + i) % 4095 + 1), ms: 100 })), ...more } });
  assert.ok(got && !got.left, 'a clean file');
  return frozen({ colors: got.colors, follows: got.follows, on: got.on, play: got.play });
}

// Who has room, counted here: the picked ones, then those for now and then that are on, the dances that are on, and the same two that are off. Twelve of
// each kind, sixteen in all, and as many pictures as there is room for.
function whoFits(design, { animations, plays = {}, does = {} }) {
  const isOn = ({ play }) => does[`${design.id}.${play.id}`] !== false, its = as => animations.filter(({ play }) => play.as === as).sort((a, b) => byId(a.play.id, b.play.id)), idles = its('idle'), dances = its('dance');
  const order = [...PICKED.flatMap(as => animations.filter(({ play }) => play.as === as && play.id === plays[as])), ...idles.filter(isOn), ...dances.filter(isOn), ...idles.filter(one => !isOn(one)), ...dances.filter(one => !isOn(one))];
  let left = LIMITS.looks - Object.keys(design.body.variants ?? {}).length;
  const count = {}, fit = [], out = [];
  for (const { play } of order) {
    if ((count[play.as] ?? 0) >= (['idle', 'dance'].includes(play.as) ? 12 : 1) || fit.length >= 16 || play.pictures.length > left) { out.push(play.id); continue; }
    count[play.as] = (count[play.as] ?? 0) + 1;
    left -= play.pictures.length;
    fit.push(play.id);
  }
  return { order: order.map(({ play }) => play.id), fit, out };
}
const names = ids => ids.map(id => `paper.${id}`).sort(byId);

test('Whatever dances there are, on, off and beside whatever else: those play that have room in the order that is told, and each other one is named.', () => {
  const wrong = [], seen = { room: 0, dances: 0, twelve: 0 };
  for (let n = 0; n < MANY; n++) {
    const { whole, one, chance } = byChance(`sets ${n}`), design = frozen(paper(one([LIMITS.looks, LIMITS.looks, whole(1, 30)]))), numbers = Array.from({ length: 60 }, (_, i) => i + 1).sort(() => whole(0, 1) - 0.5);
    const animations = Array.from({ length: whole(0, 30) }, () => fileOf(numbers.pop(), one(['dance', 'dance', 'dance', 'idle', 'idle', 'walk', 'sleep', 'attack']), {}));
    const some = animations.map(file => (chance(0.3) && file.play.as !== 'walk' ? fileOf(Number(file.play.id.slice(3)), file.play.as, { count: whole(2, 6) }) : file)), plays = {}, does = {};
    for (const as of ['walk', 'sleep', 'attack']) { const its = some.filter(({ play }) => play.as === as); if (its.length && chance(0.7)) plays[as] = one(its).play.id; }
    for (const { play } of some) if (chance(0.3)) does[`paper.${play.id}`] = false;
    const set = frozen({ animations: some, plays: { ...plays, ...(chance(0.3) && { dance: idFor(whole(1, 60)) }) }, does }), { design: got, rests } = effective(design, set), { fit, out } = whoFits(design, set), says = `set ${n}`;
    if (!isDeepStrictEqual(idsOf(got.plays).sort(byId), [...fit].sort(byId))) wrong.push(`${says}: ${idsOf(got.plays).map(id => id.slice(-2))} play, not ${fit.map(id => id.slice(-2))}`);
    if (!isDeepStrictEqual(rests, some.filter(({ play }) => out.includes(play.id)).map(({ play }) => ({ id: play.id, why: 'room' })))) wrong.push(`${says}: ${JSON.stringify(rests)}, not ${out}`);
    const dances = fit.filter(id => some.some(({ play }) => play.id === id && play.as === 'dance')), nowAndThen = fit.filter(id => some.some(({ play }) => play.id === id && play.as === 'idle'));
    if (!isDeepStrictEqual(got.moves.dance?.toSorted(byId), dances.length ? names(dances) : undefined)) wrong.push(`${says}: moves.dance is ${got.moves.dance}`);
    if (!isDeepStrictEqual(got.moves.idle.filter(name => name.startsWith('paper.')).sort(byId), names(nowAndThen))) wrong.push(`${says}: moves.idle is ${got.moves.idle}`);
    seen.room += out.length; seen.dances += dances.length; if (dances.length === 12) seen.twelve++;
    // And what is said beforehand of one more is what comes of it.
    const next = fileOf(whole(61, 90) * one([1, 0]) || numbers.pop(), one(['dance', 'dance', 'idle']), { count: whole(1, 6) }), said = pushedOut(design, set, next), after = whoFits(design, { ...set, animations: [...some, next] });
    if (said.why !== (after.out.includes(next.play.id) ? 'room' : null)) wrong.push(`${says}: ${said.why} is said of one more (${next.play.as})`);
    if (!isDeepStrictEqual([...said.out].sort(byId), fit.filter(id => after.out.includes(id)).sort(byId))) wrong.push(`${says}: ${said.out} are pushed out, it is said, and not ${fit.filter(id => after.out.includes(id))}`);
  }
  bad(wrong, 'sets');
  assert.ok(seen.room > MANY && seen.dances > MANY && seen.twelve > 0, JSON.stringify(seen));
});

test('Thirteen dances: the last by its id waits, comes in when any other is switched off or gone, and waits again.', () => {
  const design = frozen(paper()), animations = Array.from({ length: 13 }, (_, i) => fileOf(i + 1, 'dance')), last = idFor(13), now = (more = {}) => { const { design: got, rests } = effective(design, { animations, ...more }); return [got.moves.dance.length, idsOf(rests)]; };
  assert.deepEqual(now(), [12, [last]]);
  for (const n of [1, 6, 12]) {
    assert.deepEqual(now({ does: off('paper', n) }), [12, [idFor(n)]], 'the one that is off has to wait now');
    assert.deepEqual(now({ animations: animations.filter(({ play }) => play.id !== idFor(n)) }), [12, []]);
    assert.deepEqual(now(), [12, [last]], 'and as before');
  }
  assert.deepEqual(now({ does: off('paper', 13) }), [12, [last]]);
});

test('One picked in `plays` as a dance means nothing: the switch counts, whatever stands there.', () => {
  const design = frozen(paper()), animations = [fileOf(1, 'dance'), fileOf(2, 'dance'), fileOf(3, 'idle')];
  for (const does of [{}, off('paper', 1), off('paper', 1, 2)]) {
    const without = effective(design, { animations, does });
    for (const dance of [idFor(1), idFor(2), idFor(3), idFor(9), null, [idFor(1)]]) { const got = effective(design, { animations, does, plays: { dance } }); assert.deepEqual([got.design, got.rests], [without.design, without.rests]); }
  }
  // Nor is one played at another moment because it's picked there.
  for (const as of PICKED) assert.deepEqual(idsOf(effective(design, { animations: [animations[0]], plays: { [as]: idFor(1) }, does: off('paper', 1) }).design.plays), [idFor(1)]);
});

test('While all of them have room, switches change neither the order nor one of the objects that play.', () => {
  const wrong = [];
  for (let n = 0; n < Math.min(MANY, 60); n++) {
    const { whole, chance } = byChance(`still ${n}`), design = frozen(paper()), animations = [...Array.from({ length: whole(1, 9) }, (_, i) => fileOf(i * 2 + 1, 'dance')), ...Array.from({ length: whole(0, 5) }, (_, i) => fileOf(i * 2 + 2, 'idle')), fileOf(50, 'sleep')], plays = { sleep: idFor(50) };
    const first = effective(design, { animations, plays, does: {} }).design, order = idsOf(first.plays);
    for (let step = 0; step < 6; step++) {
      const does = Object.fromEntries(animations.filter(() => chance(0.5)).map(({ play }) => [`paper.${play.id}`, false])), { design: now, rests } = effective(design, { animations, plays, does });
      if (rests.length || !isDeepStrictEqual(idsOf(now.plays), order) || now.plays !== first.plays || now.body !== first.body || now.moves !== first.moves) wrong.push(`${n}.${step}: ${idsOf(now.plays)}, before ${order}`);
    }
  }
  bad(wrong, 'another order');
});

test('A dance that somebody broke rests alone, and one of another companion\'s moment is no pick.', () => {
  const design = frozen(paper()), good = [fileOf(1, 'dance'), fileOf(3, 'dance'), fileOf(4, 'idle')], broken = { ...fileOf(2, 'dance'), on: null }, errors = [];
  const { design: got, rests } = effective(design, { animations: [good[0], broken, good[1], good[2]] }, error => errors.push(error));
  assert.deepEqual([idsOf(got.plays).sort(byId), rests, errors.length], [[1, 3, 4].map(idFor), [{ id: idFor(2), why: 'wrong' }], 1]);
  assert.deepEqual(got.moves.dance.toSorted(byId), names([1, 3].map(idFor)));
});

// ---------- the names and the menu's list ----------
test('Each companion of ours can have a dance: it is in the list of what it does as the last thing, as one of its own, and all else in that list is as without it.', () => {
  const wrong = [];
  let some = 0;
  for (const id of catalogue) {
    const design = frozen(read(id)), files = momentsOf(design), before = actionsFor(design), one = files.dance, two = { ...one, play: { ...one.play, id: idFor(5), name: 'Bounce' } }, animations = [two, files.idle, one].filter(Boolean);
    const { design: got, rests } = effective(design, { animations }), list = actionsFor(got), isTheirs = ({ id: name }) => name.includes('.my-'), dances = list.filter(isTheirs).filter(({ id: name }) => name !== `${id}.${files.idle?.play.id}`), ids = [idFor(5), one.play.id].map(play => `${id}.${play}`).sort(byId);
    if (rests.some(({ why }) => why !== 'room')) wrong.push(`${id}: ${JSON.stringify(rests)}`);
    if (rests.length) continue;
    some++;
    if (files.idle && list.filter(isTheirs).length !== 3) wrong.push(`${id}: ${list.filter(isTheirs).length} of three are in the list`);
    if (!dances.every(({ own, group }) => own === true && group === 'dance')) wrong.push(`${id}: ${JSON.stringify(dances)}`);
    if (!isDeepStrictEqual(list.filter(one => !isTheirs(one)), before)) wrong.push(`${id}: the others in the list are other ones`);
    if (!isDeepStrictEqual(dances.map(({ id }) => id).sort(byId), ids) || !isDeepStrictEqual(list.slice(-2), dances)) wrong.push(`${id}: ${list.slice(-3).map(({ id }) => id)} are the last ones`);
    if (!isDeepStrictEqual(dances.map(({ id, label }) => [id, label]).sort(([a], [b]) => byId(a, b)), [[ids[0], idFor(5) < one.play.id ? 'Bounce' : one.play.name], [ids[1], idFor(5) < one.play.id ? one.play.name : 'Bounce']])) wrong.push(`${id}: called ${dances.map(({ label }) => label)}`);
    if (before.some(isTheirs)) wrong.push(`${id}: has one somebody made without any`);
    if (!isDeepStrictEqual(ids.map(name => ability(name)?.label).sort(), ['Bounce', one.play.name].sort())) wrong.push(`${id}: the abilities are ${ids.map(name => ability(name)?.label)}`);
    if (withPlays(design).moves?.dance !== undefined || effective(design, { animations: [files.idle].filter(Boolean) }).design.moves?.dance !== undefined) wrong.push(`${id}: has dances without any`);
  }
  bad(wrong, 'in the list');
  assert.ok(some > 100, `${some} of ${catalogue.length}`);
  assert.equal(typeof ownDance, 'function');
});

test('A dance called like a ready one is another entry than that, and two companions with a dance of the same id have one each.', () => {
  const [bit, cat] = ['bit', 'cat'].map(id => frozen(read(id))), ready = actionsFor(bit).filter(({ group, id }) => group === 'dance' && id.startsWith('dance.')), like = ready[0];
  assert.ok(ready.length > 2, 'Bit has ready dances');
  const labels = ready.map(({ id }) => ability(id)?.label), its = (design, name) => ({ ...madeOf(design, 'breathe', 'dance', { n: 1 }), play: { ...madeOf(design, 'breathe', 'dance', { n: 1 }).play, name } });
  const one = effective(bit, { animations: [its(bit, like.label)] }).design, two = effective(cat, { animations: [its(cat, 'Tail')] }).design, all = actionsFor(one).filter(({ group }) => group === 'dance');
  assert.deepEqual(all.filter(({ label }) => label === like.label).map(({ id, own }) => [id, !!own]), [[like.id, false], [`bit.${idFor(1)}`, true]]);
  assert.deepEqual([playName(one, one.plays[0]), playName(two, two.plays[0])], [`bit.${idFor(1)}`, `cat.${idFor(1)}`]);
  assert.deepEqual([ability(`bit.${idFor(1)}`).label, ability(`cat.${idFor(1)}`).label], [like.label, 'Tail']);
  assert.deepEqual(ready.map(({ id }) => ability(id)?.label), labels, 'the ready ones are as they were');
});

test('Its switch is kept as any other, also while the file isn\'t here, and a dance in the picks isn\'t kept at all.', async () => {
  const design = read('bit'), dance = madeOf(design, 'hop', 'dance', { n: 21 }), other = madeOf(design, 'wave', 'dance', { n: 22 }) ?? leaningOf(design, 'dance', { n: 22 }), name = `bit.${dance.play.id}`;
  let saved = {};
  const set = (live, its) => live.runtime.setCompanion('bit', its), does = live => JSON.parse(live.saved.get('companion.bit') ?? '{}').does ?? {};
  await stand(['bit'], async (live, me) => {
    const { runtime } = live;
    runtime.setOwn('bit', { animations: [dance, other] });
    assert.deepEqual([can(me, name), runtime.getCompanion('bit').does, me.design.moves.dance.length], [true, {}, 2]);
    set(live, { plays: { dance: dance.play.id, sleep: idFor(77) } });
    assert.deepEqual(runtime.getCompanion('bit').plays, { sleep: idFor(77) });
    set(live, { does: { [name]: false } });
    assert.deepEqual([can(me, name), can(me, `bit.${other.play.id}`), does(live)[name]], [false, true, false]);
    runtime.setOwn('bit', { animations: [other] });
    set(live, { size: 1 });
    assert.deepEqual([does(live)[name], me.design.moves.dance], [false, [`bit.${other.play.id}`]]);
    saved = Object.fromEntries(live.saved);
  });
  await stand(['bit'], async (live, me) => {
    const { runtime } = live;
    set(live, { size: 0 });
    runtime.setOwn('bit', { animations: [dance, other] });
    assert.deepEqual([can(me, name), can(me, `bit.${other.play.id}`), runtime.getOwn('bit').rests], [false, true, []]);
    set(live, { does: { ...runtime.getCompanion('bit').does, [name]: true } });
    assert.deepEqual([can(me, name), name in does(live)], [true, false]);
    runtime.setOwn('bit', { animations: [] });
    assert.deepEqual([me.design.moves.dance, me.design === runtime.baseOf('bit')], [undefined, true]);
  }, { saved });
});

test('Alone for minutes it never takes a dance for something to do now and then.', () => {
  // (Its pictures can be told apart: they have the marks of another version.)
  const design = read('terminal'), [hop, other] = [31, 32].map(n => { const file = madeOf(design, 'hop', 'idle', { n: 1 }); return { ...file, play: { ...file.play, id: idFor(n) } }; }), shown = marked(hop, 1), { colors, play: { times, ...play } } = marked(other, 2);
  const danced = { ...other, colors, play: { ...play, as: 'dance' } };
  assert.equal(cleanAnimation({ for: 'terminal', ...danced })?.left, false);
  return stand(['terminal'], async live => {
    const { runtime } = live, seen = new Set();
    runtime.setCompanion('terminal', { activity: 'lively' });
    runtime.setOwn('terminal', { animations: [danced, shown] });
    runtime.setOptions({ alive: true });
    for (let i = 0; i < 20000 && !(i > 7000 && seen.size); i++) {
      if (i % 300 === 0) live.input({ type: 'move', x: 100 + i % 700, y: 60, pointerId: 1, pointerType: 'mouse', pressed: false });
      await live.step();
      for (const mark of live.seen()) seen.add(mark.split('.')[0]);
    }
    assert.deepEqual([...seen], ['idle 1']);
  });
});

// ---------- how one begins ----------
const { begin, retimed } = beginnings;
test('Hop, breathe, wave and still begin a dance for each companion that can begin them for now and then, with the same pictures and no number.', () => {
  const wrong = [], seen = {};
  for (const id of catalogue) {
    const design = frozen(read(id));
    for (const view of ['front', 'side']) {
      const figure = standingFigure(design, view);
      if (!figure) continue;
      for (const way of ['still', 'breathe', 'hop', 'wave']) {
        const [idle, dance] = ['idle', 'dance'].map(as => begin(way, figure, { design, view, floats: airborne(design), as })), says = `${id}, ${way}, ${view}`;
        if (!idle !== !dance) { wrong.push(`${says}: only one of them begins`); continue; }
        if (!dance) continue;
        seen[way] = (seen[way] ?? 0) + 1;
        const play = { id: idFor(1), name: 'Mine', ...dance }, got = cleanPlay(play, figure.colors), ms = dance.pictures.map(one => one.ms), were = idle.pictures.map(one => one.ms);
        if (dance.as !== 'dance' || !got || got.left || 'times' in dance) wrong.push(`${says}: isn't a clean dance`);
        if (!isDeepStrictEqual(dance.pictures.map(({ art }) => art), idle.pictures.map(({ art }) => art))) wrong.push(`${says}: other pictures`);
        if (roundOf(were, idle.back) <= 8000 && !isDeepStrictEqual(ms, were)) wrong.push(`${says}: ${ms}, and ${were} for now and then`);
        if (roundOf(ms, dance.back) > 8000) wrong.push(`${says}: ${roundOf(ms, dance.back)} ms`);
      }
    }
  }
  bad(wrong, 'beginnings');
  assert.ok(seen.still > 100 && seen.breathe > 50 && seen.hop > 50 && seen.wave > 10, JSON.stringify(seen));
});

test('Made a dance, any animation keeps all its pictures in their order; a round over 8 s gets shorter, one that is short enough stays as it is.', t => {
  const wrong = [], seen = { long: 0, short: 0 }, ours = ['bit', 'cat', 'jellyfish', 'clawd'].flatMap(id => { const design = frozen(read(id)); return ['front', 'side'].flatMap(view => { const figure = standingFigure(design, view); return figure ? [{ id, design, view, figure, floats: airborne(design) }] : []; }); });
  for (let n = 0; n < MANY * 3; n++) {
    const { whole, one, chance } = byChance(`retimed ${n}`), as = one(['idle', 'idle', 'walk', 'fly', 'sleep', 'attack']), count = whole(['walk', 'fly'].includes(as) ? 2 : 1, 24), back = chance(0.5), top = one([200, 800, 5000]), { id, design, view, figure, floats } = one(ours), COLORS = figure.colors;
    const { back: _, ...begun } = begin('still', figure, { design, view, floats, as: 'idle' }), [{ art, ...its }] = begun.pictures, letters = Object.keys(COLORS), cells = art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r]])));
    const ms = Array.from({ length: count }, () => whole(80, top)), pictures = ms.map((time, i) => { const [c, r] = cells[(i * 5) % cells.length]; return { ...its, art: art.with(r, art[r].slice(0, c) + letters[i % letters.length] + art[r].slice(c + 1)), ms: time }; });
    const { times, ...rest } = begun, play = { id: idFor(1), name: 'Mine', ...rest, as, ...(as === 'idle' && { times: whole(1, 4) }), ...(as === 'walk' && { stride: whole(2, 40) }), ...(as === 'attack' && { hit: whole(0, count - 1) }), ...(back && { back: true }), pictures };
    if (cleanPlay(play, COLORS)?.left !== false) continue;     // (too long for its own moment)
    const before = copy(play), answer = retimed(play, { design, view, floats, as: 'dance' }), got = answer.play ?? { ...play, ...answer, ...(!answer.pictures && { pictures: play.pictures.map((picture, i) => ({ ...picture, ms: answer.ms?.[i] ?? picture.ms })) }) };
    if (!seen.long && !seen.short) t.diagnostic(`it answers ${JSON.stringify(answer, (name, value) => (name === 'art' ? '…' : value)).slice(0, 300)}`);
    const clean = cleanPlay(copy(got), COLORS), now = got.pictures.map(picture => picture.ms), round = roundOf(ms, back), says = `${n}: ${id}, ${as}, ${count} pictures, ${round} ms${back ? ' there and back' : ''}`;
    if (!isDeepStrictEqual(play, before)) wrong.push(`${says}: what was given is another one now`);
    if (!clean || clean.left) wrong.push(`${says}: isn't a clean dance`);
    if (!isDeepStrictEqual([got.id, got.name, got.view, got.back, got.pictures.map(({ art }) => art)], [play.id, play.name, play.view, play.back, play.pictures.map(({ art }) => art)])) wrong.push(`${says}: lost something`);
    if (round <= 8000) { seen.short++; if (!isDeepStrictEqual(now, ms)) wrong.push(`${says}: ${now}`); } else {
      seen.long++;
      const its = roundOf(now, back);
      if (its < 7000) wrong.push(`${says}: only ${its} ms are left of it`);
      if (now.some((time, i) => time > ms[i])) wrong.push(`${says}: a picture stays longer than before`);
    }
  }
  bad(wrong, 'retimed');
  assert.ok(seen.long > MANY / 10 && seen.short > MANY / 4, JSON.stringify(seen));
});
