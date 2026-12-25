// Animations somebody made for companions of ours: fitted to the companion as it is drawn today (engine/own-play.js), and laid in
// beside the skins (runtime/own.js).
//   node --test tools/own-play.test.mjs
import { design as read } from './live-runtime.mjs';           // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ability } from '../engine/abilities.js';
import { likeness } from '../engine/carry.js';
import { fitPlay, layOwn, restsIn } from '../engine/own-play.js';
import { fitSkin } from '../engine/own-skin.js';
import { colorOf } from '../engine/pixels.js';
import { playNow, playOf, shapeIn } from '../engine/play-pictures.js';
import { buildCompanion } from '../engine/rig.js';
import { SKINS, lookFor } from '../engine/skins.js';
import { standsAtRest, underLimb } from '../engine/at-rest.js';
import { effective, pushedOut } from '../runtime/own.js';
import { PLAYED } from './lib/hostile-designs.mjs';
import { madeId, madeOf, paintedOf, sixOf } from './lib/our-plays.mjs';

const [ONE, TWO, THREE] = [1, 2, 3].map(madeId);
const frozen = value => { if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); } return value; };
const never = error => { throw error; };
const idsIn = design => (design.plays ?? []).map(({ id }) => id);
const looksIn = ({ body }) => Object.keys(body?.variants ?? {}).filter(look => look.startsWith('my-'));
const renamed = ({ play, ...file }, more) => ({ ...file, play: Object.fromEntries(Object.entries({ ...play, ...more }).filter(([, value]) => value !== undefined)) });   // (with other values, or without those that are undefined)
const NAMES = JSON.parse(readFileSync(new URL('../companions/index.json', import.meta.url)));

// A companion that is only a drawing, without limbs and eyes, and an animation of it as it stands.
const PAPER = { A: '#637484', B: '#c25521', C: '#215fc2', D: '#3e9b65' };
const paper = (art = Array(10).fill('AAAAABBBBB'), more = {}, body = {}) => ({ id: 'paper', name: 'Paper', ...more,
  body: { kind: 'art', art, palette: PAPER, eyes: { style: 'none', at: [] }, arms: { style: 'none' }, legs: { cols: [], length: 0 }, ...body } });
const still = (design, n = 1, more = {}) => renamed(madeOf(design, 'still', 'idle', { n }), more);

// What the engine draws of it in a skin, "column,row" -> color: standing, or in picture i of a play.
function shown(design, skin, view, play, i) {
  const look = lookFor(design, skin), worn = look.design || design, { design: at, pose } = standsAtRest(worn, view), out = new Map();
  const { layers } = buildCompanion(at, { ...pose, extra: look.extra, ...(look.eyes && { eyeColors: look.eyes }), ...(play && { variant: play.steps[i][0], ...shapeIn(worn, play, i) }) }, 0);
  const put = (c, r, [, , tag, ink]) => out.set(`${c},${r}`, colorOf(tag, c, r, 0, look, ink).slice(0, 7).toLowerCase());
  for (const { px, limb } of layers) if (px) for (const q of px) put(q[0], q[1], q); else for (const [c, r, one] of underLimb(limb)) put(c, r, limb.px[one]);
  return out;
}
const differing = (a, b) => [...new Set([...a.keys(), ...b.keys()])].filter(at => a.get(at) !== b.get(at)).length;

// ---------- drawn anew since ----------
test('where less than 0.8 of the drawing it was made on is left it rests, and the companion is as if it wasn\'t there', () => {
  const file = frozen(still(paper())), another = rows => frozen(paper(Array.from({ length: 10 }, (_, r) => (r < rows ? 'CDCDCDCDCD' : 'AAAAABBBBB')))), alike = rows => likeness(file.on.art, another(rows).body.art);
  assert.deepEqual([alike(2), alike(3)], [0.8, 0.7]);
  const near = layOwn(another(2), [file]);
  assert.deepEqual([near.left, idsIn(near.design), fitPlay(file, another(2)).why], [[], [ONE], null]);
  const far = another(3), got = layOwn(far, [file]);
  assert.deepEqual([got.left, fitPlay(file, far).why], [[{ id: ONE, why: 'redrawn' }], 'redrawn']);
  assert.equal(got.design, far);
});

test('a letter goes along with ours, and one we don\'t have any more has the color it had', () => {
  const file = still(paper()), look = design => { const { design: laid, left } = layOwn(design, [file]); assert.deepEqual(left, []); return shown(laid, 'original', 'front', laid.plays[0], 0); };
  const blue = look(paper(undefined, {}, { palette: { ...PAPER, A: '#0000ff' } })), gone = look(paper(Array(10).fill('AAAAACBBBB'), {}, { palette: { A: PAPER.A, B: PAPER.B, C: PAPER.C } }));
  assert.deepEqual([blue.get('-5,-1'), blue.get('0,-1')], ['#0000ff', PAPER.B]);
  assert.equal(gone.get('0,-1'), PAPER.B);
  const { B, ...without } = PAPER, other = look(paper(Array.from({ length: 10 }, () => 'AAAAABBBBB'), {}, { palette: { ...without, B: '#00ff00' } }));
  assert.equal(other.get('0,-1'), '#00ff00');
  const mostlyA = still(paper(Array(10).fill('AAAAAAAAAB'))), noB = paper(Array(10).fill('AAAAAAAAAA'), {}, { palette: without });
  const { design } = layOwn(noB, [mostlyA]), drawn = shown(design, 'original', 'front', design.plays[0], 0);
  assert.deepEqual([drawn.get('4,-1'), drawn.get('3,-1')], [PAPER.B, PAPER.A]);
});

test('several files for one companion: each keeps its colors, whatever letters it has them under', () => {
  const bit = read('bit'), a = madeOf(bit, 'hop', 'idle', { n: 1 }), b = madeOf(bit, 'breathe', 'sleep', { n: 2 }), [x, y] = Object.keys(b.colors), turned = ch => (ch === x ? y : ch === y ? x : ch);
  const swap = map => Object.fromEntries(Object.entries(map).map(([ch, value]) => [turned(ch), value])), other = { ...b, colors: swap(b.colors), follows: swap(b.follows), play: { ...b.play, pictures: b.play.pictures.map(one => ({ ...one, art: one.art.map(row => [...row].map(turned).join('')) })) } };
  assert.notDeepEqual(other.play, b.play);
  assert.deepEqual(layOwn(bit, [a, other]), layOwn(bit, [a, b]));
  assert.deepEqual(layOwn(bit, [other, a]).left, []);
});

// ---------- in our skins ----------
test('it rests in a skin in which more than a tenth of the figure is something else, or in which a thing of six squares would go or come', () => {
  const added = n => ({ label: 'Hat', extra: { front: [[0, -2, ['A'.repeat(10), 'A'.repeat(10)].map((row, r) => row.slice(0, Math.max(0, n - 10 * r)).padEnd(10, '.'))]] } });
  const letters = n => ({ label: 'Letters', body: { art: Array.from({ length: 10 }, (_, r) => (r === 0 ? 'C'.repeat(Math.min(5, n)).padEnd(5, 'A') : r === 1 ? 'C'.repeat(Math.max(0, n - 5)).padEnd(5, 'A') : 'AAAAA') + 'BBBBB') } });
  const without = n => ({ label: 'Without', body: { art: Array.from({ length: 10 }, (_, r) => (r === 0 ? 'AAAAABBBBB'.slice(n).padStart(10, '.') : 'AAAAABBBBB')) } });   // (n squares gone)
  const skins = { plain: { label: 'Plain', colors: { A: '#000000', B: '#ffffff' } }, hat10: added(10), hat11: added(11), other10: letters(10), none5: without(5), none6: without(6), behind: { label: 'Cape', body: { behind: [[-3, 0, Array(6).fill('CC')]] } } };
  const design = frozen(paper(undefined, { skins })), file = still(design);
  assert.deepEqual(restsIn(design, 'front'), ['hat11', 'none6', 'behind']);
  assert.deepEqual(fitPlay(file, design).notIn, ['hat11', 'none6', 'behind']);
  assert.deepEqual(layOwn(design, [file]).design.plays[0].notIn, ['hat11', 'none6', 'behind']);
  // The other way round: what the skin has in its own drawing, and the pictures haven't.
  const fruit = n => ({ label: 'Fruit', body: { art: ['.'.repeat(4) + 'C'.repeat(n) + '.'.repeat(6 - n), ...Array(10).fill('AAAAABBBBB')] } });
  assert.deepEqual(restsIn(frozen(paper(undefined, { skins: { fruit5: fruit(5), fruit6: fruit(6) } })), 'front'), ['fruit6']);
  // By its letter, not by its color: the same drawing in letters of another color is another one.
  const twins = frozen(paper(undefined, { skins: { same: { label: 'Same', body: { art: Array(10).fill('DDDDDBBBBB') } } } }, { palette: { ...PAPER, D: PAPER.A } }));
  assert.deepEqual(restsIn(twins, 'front'), ['same']);
});

test('ours: in Jupiter\'s crown, under Zeus\'s halo or with Nessie\'s key it rests, in a skin of other colors it doesn\'t', () => {
  const at = (id, look, more) => { const design = read(id), { design: laid } = layOwn(design, [madeOf(design, 'hop', 'idle')]), me = { design: laid, look: lookFor(laid, look), ...more }; return !!playOf(me, `${id}.${ONE}`); };
  assert.deepEqual([['zeus', 'original'], ['zeus', 'jupiter'], ['zeus', 'golden'], ['nessie', 'windup'], ['zeus', 'gold'], ['bit', 'rainbow'], ['duck', 'pirate'], ['capybara', 'yuzu'], ['capybara', 'black']].map(([id, look]) => at(id, look)), [true, false, false, false, true, true, false, false, true]);
});

test('in all our skins it plays in it looks as the companion stands there, also in those with looks of their own', () => {
  let seen = 0, withLooks = 0;
  const far = [];
  for (const id of NAMES) for (const view of ['front', 'side']) {
    const design = read(id), file = design.skins && design.body.kind === 'art' ? madeOf(design, 'still', 'idle', { view }) : null;
    if (!file) continue;
    const { design: laid, left } = layOwn(design, [file]), [play] = laid.plays ?? [];
    assert.deepEqual(left, [], id);
    for (const [name, skin] of Object.entries(laid.skins)) if (!SKINS[name] && !play.notIn?.includes(name)) {
      assert.equal(playOf({ design: laid, look: lookFor(laid, name) }, `${id}.${ONE}`), play, `${id} ${name}`);
      const stands = shown(laid, name, view), off = differing(stands, shown(laid, name, view, play, 0));
      if (off > stands.size / 9) far.push(`${id} ${name}`);
      seen++; if ((view === 'side' ? skin.body?.side : skin.body)?.variants) withLooks++;
    }
  }
  // ("almost" has more colors than a picture can have.)
  assert.deepEqual([...new Set(far)].filter(one => !one.startsWith('almost')), []);
  assert.ok(seen > 500 && withLooks > 30, `${seen} ${withLooks}`);
});

// ---------- one list of reasons ----------
test('why each rests, in one list and in the order they were given, and nothing of them is in the design', () => {
  const design = frozen(paper()), files = [still(design, 1), renamed(still(design, 2), { as: 'fly', times: undefined }), still(paper(Array(10).fill('CCCCCDDDDD')), 3), ...[4, 5].map(n => madeOf(design, 'still', 'walk', { n }))];
  const few = still(design, 6), odd = still(paper(Array(10).fill('AAAAABBBB')), 7);
  few.play.pictures = [{ ms: 200, art: ['aaa.......', ...Array(9).fill('..........')].map(row => row.replaceAll('a', Object.keys(few.colors)[0])) }];
  const { design: laid, left } = layOwn(design, [...files, few, odd]);
  assert.deepEqual(left, [{ id: TWO, why: 'kind' }, { id: THREE, why: 'redrawn' }, { id: madeId(5), why: 'room' }, { id: madeId(6), why: 'empty' }, { id: madeId(7), why: 'size' }]);
  assert.deepEqual(laid, layOwn(design, [files[0], files[3]]).design);
  // Clawd, whose body is a block, has them as everybody has. One that was made on another companion is none of his.
  const clawd = frozen(read('clawd')), his = still(clawd, 1);
  assert.deepEqual(layOwn(clawd, [files[0]]), { design: clawd, left: [{ id: ONE, why: 'redrawn' }] });
  const got = layOwn(clawd, [his, renamed(still(clawd, 2), { as: 'fly', times: undefined })]);
  assert.deepEqual([got.left, got.design.plays.map(({ id }) => id), got.design.body.kind], [[{ id: TWO, why: 'kind' }], [ONE], 'block']);
});

// ---------- which of them, and in which order ----------
const bit = frozen(read('bit')), hop = madeOf(bit, 'hop', 'idle'), twelve = frozen(Array.from({ length: 12 }, (_, i) => sixOf(hop, i + 11))), off = (...ids) => Object.fromEntries(ids.map(id => [`bit.${id}`, false]));
const WALK = frozen(madeOf(bit, 'still', 'walk', { n: 90 })), SLEEP = frozen(madeOf(bit, 'breathe', 'sleep', { n: 91 })), BUG = frozen(madeOf(bit, 'still', 'attack', { n: 92 })), picked = { walk: WALK.play.id, sleep: SLEEP.play.id, attack: BUG.play.id };

const dance = file => renamed(file, { as: 'dance', times: undefined });

test('dances go in after those for now and then that are on, and those that are off after both; their names are among its own dances', () => {
  const [a, b, c, d] = twelve, ids = [a, b, c, d].map(({ play }) => play.id), animations = [dance(d), b, dance(a), c], names = ids.map(id => `bit.${id}`);
  const { design, rests } = effective(bit, { animations }, never);
  assert.deepEqual([idsIn(design), rests, design.moves], [[1, 2, 0, 3].map(i => ids[i]), [], { ...bit.moves, idle: [...bit.moves.idle, names[1], names[2]], dance: [names[0], names[3]] }]);
  // (Of the same companion the order stays as it was, as long as all have room.)
  assert.deepEqual(idsIn(effective(frozen(read('bit')), { animations, does: off(ids[1], ids[0]) }, never).design), [2, 3, 1, 0].map(i => ids[i]), 'switched off');
  assert.ok(!('dance' in bit.moves) && !('dance' in effective(bit, { animations: [b] }, never).design.moves));
  // More of both than have room: a dance waits before one for now and then does.
  const many = effective(bit, { animations: [...twelve.slice(0, 6).map(dance), ...twelve.slice(6)] }, never), first = twelve.map(({ play }) => play.id);
  assert.deepEqual([idsIn(many.design), many.rests], [[...first.slice(6), first[0]], first.slice(1, 6).map(id => ({ id, why: 'room' }))]);
});

test('the picked ones go in first, then those for now and then that are switched on, by their ids', () => {
  const animations = frozen([...twelve].reverse()), all = twelve.map(({ play }) => play.id), alone = effective(bit, { animations }, never);
  assert.deepEqual(idsIn(alone.design), all.slice(0, 7));
  assert.deepEqual(alone.rests, all.slice(7).reverse().map(id => ({ id, why: 'room' })));
  assert.deepEqual(idsIn(effective(bit, { animations, does: off(all[0], all[2]) }, never).design), [1, 3, 4, 5, 6, 7, 8].map(i => all[i]));
  const some = effective(bit, { animations: [...animations, BUG, SLEEP, WALK], plays: picked }, never), names = idsIn(some.design);
  assert.deepEqual(names.slice(0, 3), [WALK, SLEEP, BUG].map(({ play }) => play.id));
  assert.deepEqual(names.slice(3), all.slice(0, names.length - 3));
  // One that is switched off is there where there is room, and among its moves: Show me has it.
  const few = effective(bit, { animations: twelve.slice(0, 2), does: off(all[0]) }, never).design;
  assert.deepEqual([idsIn(few), few.moves.idle], [[all[1], all[0]], [...bit.moves.idle, `bit.${all[1]}`, `bit.${all[0]}`]]);
});

test('a pick counts only for one that is here and for that moment, and one that isn\'t picked isn\'t laid in', () => {
  const animations = frozen([WALK, SLEEP, BUG]), asked = plays => { const { design, rests } = effective(bit, { animations, plays }, never); assert.deepEqual(rests, []); return design; };
  assert.equal(asked({}), bit);
  assert.equal(asked({ walk: SLEEP.play.id, sleep: madeId(77), fly: WALK.play.id, idle: BUG.play.id }), bit);
  const design = asked(picked), me = { design, look: lookFor(design) };
  assert.deepEqual(['walk', 'sleep', 'attack', 'fly'].map(as => playNow(me, as)?.id), [WALK.play.id, SLEEP.play.id, BUG.play.id, undefined]);
  assert.equal(design.moves, bit.moves);
  // Of one that isn't picked it's said that we have drawn the companion anew.
  const redrawn = structuredClone(bit);
  redrawn.body.art = redrawn.body.art.map((row, r) => (r % 2 ? row.replace(/[^. ]/g, Object.keys(bit.body.palette)[0]) : row.replace(/[^. ]/g, Object.keys(bit.body.palette)[1])));
  assert.deepEqual(effective(redrawn, { animations }, never), { design: redrawn, again: {}, gone: [], rests: animations.filter(({ play }) => play.view === 'front').map(({ play: { id } }) => ({ id, why: 'redrawn' })) });
});

test('asked before it is kept: which ones wouldn\'t have room any more, and whether it has any itself', () => {
  const all = twelve.map(({ play }) => play.id), seven = twelve.slice(0, 7), before = effective(bit, { animations: seven }, never);
  assert.deepEqual(pushedOut(bit, { animations: seven }, sixOf(hop, 1)), { why: null, out: [all[6]] });
  assert.deepEqual(pushedOut(bit, { animations: seven }, sixOf(hop, 99)), { why: 'room', out: [] });
  assert.deepEqual(pushedOut(bit, { animations: twelve }, sixOf(hop, 1)), { why: null, out: [all[6]] }, 'those that had none before aren\'t named');
  const { out, why } = pushedOut(bit, { animations: seven, plays: {} }, renamed(sixOf(hop, 5), { as: 'attack', times: undefined, hit: 5 }));
  assert.deepEqual([why, out], [null, [all[6]]], 'one for a moment counts as picked');
  assert.deepEqual(pushedOut(bit, { animations: seven }, renamed(seven[3], { name: 'Again' })), { why: null, out: [] });
  // A dance has room after those for now and then: it takes none of theirs.
  assert.deepEqual(pushedOut(bit, { animations: seven }, dance(sixOf(hop, 1))), { why: 'room', out: [] });
  assert.deepEqual(pushedOut(bit, { animations: seven.map(dance) }, sixOf(hop, 99)), { why: null, out: [all[6]] });
  assert.deepEqual(pushedOut(bit, {}, renamed(WALK, { as: 'fly', stride: undefined })), { why: 'kind', out: [] });
  // Nothing comes of asking.
  assert.equal(effective(bit, { animations: seven }, never).design.plays, before.design.plays);
});

// ---------- what stays the very same ----------
test('what plays stays the same objects while something else changes, so nothing is interrupted', () => {
  const animations = [twelve[0], twelve[1], WALK], plays = { walk: WALK.play.id }, base = frozen(read('bit')), first = effective(base, { animations, plays }, never).design;
  const same = (what, set) => { const { design } = effective(base, { animations, plays, ...set }, never); assert.equal(design.plays, first.plays, what); assert.equal(design.body, first.body, what); assert.equal(design.moves, first.moves, what); return design; };
  same('the same again', {});
  same('copies of them', { animations: structuredClone(animations) });
  same('in another order', { animations: [WALK, twelve[1], twelve[0]] });
  same('a skin', { skins: [paintedOf(base, 50)] });
  same('one that isn\'t picked', { animations: [...animations, SLEEP] });
  same('one that can\'t play', { animations: [...animations, still(paper(), 60)] });
  same('switched off', { does: off(twelve[0].play.id) });
  // A new name goes where the menu reads it.
  const name = `bit.${twelve[0].play.id}`;
  assert.equal(ability(name).label, twelve[0].play.name);
  same('a name', { animations: [renamed(twelve[0], { name: 'Wing dance' }), twelve[1], WALK] });
  assert.deepEqual([ability(name).label, typeof ability(name).idle], ['Wing dance', 'function']);
  // And with what plays, they change.
  for (const set of [{ animations: [renamed(twelve[0], { times: 2 }), twelve[1], WALK] }, { plays: {} }, { animations: [twelve[0], WALK] }]) assert.notEqual(effective(base, { animations, plays, ...set }, never).design.plays, first.plays);
});

test('a switch lays in anew only where that changes what has room', () => {
  const base = frozen(read('bit')), all = twelve.map(({ play }) => play.id), ask = (...ids) => effective(base, { animations: twelve, does: off(...ids) }, never), first = ask(), last = ask(all[11]);
  assert.equal(last.design.plays, first.design.plays, 'one that had no room anyway');
  const without = ask(all[0]);
  assert.deepEqual(idsIn(without.design), all.slice(1, 8));
  assert.deepEqual(without.rests.map(({ id }) => id), [all[0], ...all.slice(8)]);
  assert.deepEqual(ask(), first);
});

// ---------- beside skins ----------
test('a skin somebody made is fitted without the pictures, and has its paint in them', () => {
  const skins = frozen([paintedOf(bit, 50), paintedOf(bit, 51, { color: '#ff00aa', every: (c, r) => r % 2 === 0 })]), without = effective(bit, { skins }, never), { design, again, gone } = effective(frozen(read('bit')), { skins, animations: [hop] }, never);
  assert.deepEqual([again, gone], [without.again, without.gone]);
  assert.deepEqual(Object.values(again), [[], []], 'nothing to look at again');
  for (const { id } of skins) {
    const stands = shown(design, id, 'front');
    assert.deepEqual(stands, shown(without.design, id, 'front'));
    assert.equal(differing(stands, shown(design, id, 'front', design.plays[0], 0)), 0, 'the hop begins as it stands');
    const { ink: { drawings, ...ink }, ...rest } = design.skins[id], { ink: { drawings: own, ...before }, ...others } = without.design.skins[id];
    assert.deepEqual([rest, ink.plain, Object.fromEntries(Object.entries(drawings).filter(([name]) => !name.includes('my-')))], [others, before.plain, own]);
  }
  // One skin changed, the others aren't worked out again.
  const [now, next] = ['#ff00aa', '#00aaff'].map(color => effective(bit, { skins: [skins[0], paintedOf(bit, 51, { color })], animations: [hop] }, never).design.skins);
  assert.equal(next[skins[0].id], now[skins[0].id]);
  assert.notDeepEqual(next[skins[1].id], now[skins[1].id]);
});

test('one made of a skin of ours rests where that rests, and else has the pictures among its looks', () => {
  let seen = 0;
  for (const id of ['capybara', 'axolotl', 'ghost', 'skeleton', 'athena', 'zeus', 'dog', 'cat']) {
    const base = frozen(read(id)), own = Object.keys(base.skins).filter(name => base.skins[name].label && !SKINS[name]), skins = own.map((from, i) => paintedOf(base, 50 + i, { from }));
    for (const view of ['front', 'side']) {
      const { design, gone } = effective(base, { skins, animations: [madeOf(base, 'still', 'idle', { view })] }, never), [play] = design.plays, rests = restsIn(base, view);
      assert.deepEqual(gone, []);
      for (const { id: mine, from } of skins) {
        const me = { design, look: lookFor(design, mine) }, does = !!playOf(me, `${id}.${ONE}`);
        assert.equal(does, !rests.includes(from), `${id} ${from} ${view}`);
        if (!does) continue;
        seen++;
        const painted = shown(design, mine, view), n = [...painted.values()].filter(color => color === '#12ab34').length, there = [...shown(design, mine, view, play, 0).values()].filter(color => color === '#12ab34').length;
        assert.ok(n > 10 && Math.abs(there - n) <= n / 4, `${id} ${from} ${view}: ${there} of ${n}`);
      }
    }
  }
  assert.ok(seen > 12, String(seen));
});

test('without an animation that plays the companion is the one that was loaded', () => {
  assert.equal(effective(bit, { animations: [] }).design, bit);
  assert.equal(effective(bit, { animations: [WALK], plays: {} }).design, bit);
  const skins = [paintedOf(bit, 50)], { id } = skins[0], { from: _, ...fitted } = { ...fitSkin(skins[0], bit).skin };
  assert.deepEqual(effective(bit, { skins, animations: [WALK] }, never).design, { ...bit, skins: { ...bit.skins, [id]: fitted } });
});

test('one with animations in its own design keeps those, and gets no other', () => {
  const base = frozen({ id: 'robin', ...structuredClone(PLAYED) }), file = still(paper());
  assert.deepEqual(effective(base, { animations: [file] }, never), { design: base, again: {}, gone: [], rests: [] });
  assert.equal(effective(base, { animations: [file] }, never).design, base);
  // Also with a skin on: that one is laid in as it's fitted, and the animations stay as they are.
  const laid = layOwn(bit, [hop]).design, skins = [paintedOf(bit, 50)], { design } = effective(laid, { skins, animations: [twelve[0]] }, never), { [skins[0].id]: skin, ...others } = design.skins;
  assert.deepEqual([design.plays === laid.plays, design.body === laid.body, others, skin.ink.plain], [true, true, laid.skins, fitSkin(skins[0], bit).skin.ink.plain]);
});

test('one that makes the fitting throw is left out alone, and nothing given is changed', () => {
  const errors = [], base = frozen(read('bit')), broken = frozen({ ...sixOf(hop, 40), play: { ...sixOf(hop, 40).play, pictures: [{ ms: 100, art: null }] } }), animations = frozen([twelve[0], broken, twelve[1]]);
  const { design, rests } = effective(base, { animations }, error => errors.push(error));
  assert.deepEqual([idsIn(design), rests, errors.length], [[twelve[0].play.id, twelve[1].play.id], [{ id: broken.play.id, why: 'wrong' }], 1]);
  // It's said once: a switch lays nothing in again where all have room.
  for (const does of [{}, off(twelve[0].play.id)]) assert.deepEqual(effective(base, { animations, does }, never), { design, again: {}, gone: [], rests });
  assert.deepEqual(effective(structuredClone(base), { animations: [twelve[0], twelve[1]] }, never).design, design);
});

test('twelve animations of six pictures each and twelve skins: a change takes at most 50 ms on Medusa, and 100 where most of them have room (three times that on a shared computer)', t => {
  for (const [id, most] of [['medusa', 50], ['spider', 100]]) {
    const base = read(id), first = madeOf(base, 'hop', 'idle'), animations = Array.from({ length: 12 }, (_, i) => sixOf(first, i + 1)), skins = Array.from({ length: 12 }, (_, i) => paintedOf(base, 50 + i));
    effective(base, { skins, animations }, never);
    const took = Array.from({ length: 6 }, (_, i) => { const changed = [renamed(sixOf(first, 30 + i), { id: ONE }), ...animations.slice(1)], began = performance.now(); effective(base, { skins, animations: changed }, never); return performance.now() - began; });
    t.diagnostic(`${id}: ${took.map(ms => ms.toFixed(0)).join(' ')} ms`);
    assert.ok(Math.min(...took) < most * (process.env.CI ? 3 : 1), `${id}: ${took} ms`);
  }
});
