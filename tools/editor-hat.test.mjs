// A hat that somebody makes: what every action of its editor leaves (maker/editor/hat-work.js), and that the engine puts what comes out on
// everybody's head (hat-pictures.js).
//   node --test tools/editor-hat.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import './lib/play-companion.mjs';                             // (first: it sets up a page without a browser)

const { standsAtRest } = await import('../engine/at-rest.js'), { hatHeight } = await import('../engine/outfits.js');
const { applyPlan } = await import('../engine/plans.js'), { buildCompanion } = await import('../engine/rig.js');
const { headUnder, putIn } = await import('../maker/editor/hat-pictures.js'), { STARTS } = await import('../maker/editor/hat-starts.js');
const { aboveBy, COLUMNS, createHatWork, hatOf, ROWS, startHat } = await import('../maker/editor/hat-work.js');
const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url)));

const RED = '#e5484d', BLUE = '#2f6fd6', GREEN = '#2f9e5b', at = (c, r) => [c + 0.5, r + 0.5];
function hats(options = {}) {
  const kept = [], work = createHatWork({ id: 'my-000000000001', called: start => start ?? 'hat', ...options }, { kept: about => kept.push(about), changed() {}, release: () => false });
  return { work, kept, art: () => work.now().art, hat: () => hatOf(work.now(), work.id) };
}
const press = (work, ...places) => { work.down(places[0]); for (const place of places.slice(1)) work.move([place]); work.up(); };
const count = (art, letter) => art.join('').split(letter).length - 1;

test('a hat to begin with fills the grid, and another one takes its place', () => {
  const { work, kept, art, hat } = hats();
  assert.equal(work.now().start, null);
  assert.equal(hat(), null);
  for (const { key, art: rows, colors, mirrored } of STARTS) {
    work.begin(key);
    assert.deepEqual([art().length, art()[0].length], [ROWS, COLUMNS], key);
    assert.equal(count(art(), '.'), COLUMNS * ROWS - rows.join('').replaceAll('.', '').length, key);
    assert.deepEqual(work.now().colors, colors, key);
    assert.deepEqual([work.now().name, work.state().mirror], [key, mirrored], key);
    if (rows.length) assert.equal(aboveBy(art()), 0, `${key} is on the head`);
  }
  assert.equal(kept.length, STARTS.length);
  work.begin(STARTS.at(-1).key);                               // (the same one once more is no step)
  assert.equal(kept.length, STARTS.length);
});

test('every hat to begin with is small and clear', () => {
  assert.ok(STARTS.length <= 6);
  for (const { key, art, colors } of STARTS) {
    assert.ok(art.length <= ROWS && art.every(row => row.length === art[0].length && row.length <= COLUMNS && row.length % 2 === 0), key);
    assert.deepEqual([...new Set(art.join('').replaceAll('.', ''))].sort(), Object.keys(colors), key);
    assert.ok(Object.keys(colors).length <= 3, key);
  }
});

test('a color that is changed changes all its squares, and nothing else', () => {
  const { work, art } = hats();
  work.begin('cap');
  const before = art(), { b, c } = work.now().colors;
  work.change('a'); work.mix(GREEN);
  assert.equal(work.trial().colors.a, GREEN);
  assert.equal(work.now().colors.a, BLUE);                     // (not before it's done)
  work.mix('#123456'); work.end();
  assert.deepEqual(work.now().colors, { a: '#123456', b, c });
  assert.equal(art(), before);
  work.undo();
  assert.equal(work.now().colors.a, BLUE);
  work.change('a'); work.mix(GREEN); work.takeBack();
  assert.equal(work.now().colors.a, BLUE);
});
test('two colors that became the same one are still two', () => {
  const { work } = hats();
  work.begin('bow'); work.change('a'); work.mix(work.now().colors.b); work.end();
  assert.equal(work.own().length, 2);
  work.change('b'); work.mix(GREEN); work.end();
  assert.deepEqual(work.now().colors, { a: RED, b: GREEN });
});

test('with both sides at once a stroke and a fill have their other half', () => {
  const { work, art } = hats();
  work.begin('blank');
  press(work, at(2, 11), at(4, 11));
  assert.equal(art()[11], '..aaa......aaa..');
  work.mirror();
  press(work, at(0, 0));
  assert.equal(art()[0], 'a...............');
  work.choose(BLUE); work.tool('fill'); press(work, at(3, 11));
  assert.equal(art()[11], '..bbb......aaa..');
  work.mirror(); work.choose(GREEN); press(work, at(3, 11));
  assert.equal(art()[11], '..ccc......ccc..');
  assert.deepEqual(work.now().colors, { a: RED, c: GREEN });   // (what nothing has any more is gone)
  work.begin('cap');
  assert.equal(work.state().mirror, true);                     // (somebody said so themselves)
});

test('nothing is colored under the grid, but a color can be taken from there', () => {
  const { work, art } = hats({ behind: ([, r]) => (r >= ROWS ? GREEN : null) });
  work.begin('blank');
  press(work, at(5, ROWS), at(5, ROWS + 2));
  assert.equal(count(art(), '.'), COLUMNS * ROWS);
  work.tool('picker'); press(work, at(5, ROWS + 1));
  assert.deepEqual([work.colors().chosen, work.state().tool], [GREEN, 'pencil']);
});

test('one that is above the head goes down onto it', () => {
  const { work, art } = hats();
  work.begin('blank'); press(work, at(6, 4), at(9, 4));
  assert.equal(aboveBy(art()), ROWS - 5);
  assert.equal(hatOf(work.now(), 'x').rows.length, ROWS - 4);
  work.lower();
  assert.deepEqual([art()[ROWS - 1], count(art(), 'a'), aboveBy(art())], ['......aaaa......', 4, 0]);
});

test('Undo and Redo go step by step, back to the choice of a hat', () => {
  const { work, art } = hats();
  work.begin('crown'); const crown = art();
  press(work, at(0, 0)); const drawn = art();
  work.begin('duck'); const duck = art();
  work.undo(); assert.deepEqual([art(), work.now().start], [drawn, 'crown']);
  work.undo(); assert.equal(art(), crown);
  work.undo(); assert.deepEqual([work.now().start, work.can().undo], [null, false]);
  work.redo(); work.redo(); work.redo();
  assert.deepEqual([art(), work.can().redo], [duck, false]);
});

test('its name is that of what it began as, until somebody gives it one', () => {
  const { work } = hats();
  work.begin('cap'); assert.equal(work.now().name, 'cap');
  work.typing('  Sunday  hat '); work.end(); assert.equal(work.now().name, 'Sunday hat');
  work.begin('duck'); assert.equal(work.now().name, 'Sunday hat');
});

test('what comes out has its lowest row first and its middle where it was, and goes on from there', () => {
  const { work, hat } = hats();
  work.begin('blank'); work.mirror(); press(work, at(3, 11), at(5, 11)); press(work, at(3, 10));
  assert.deepEqual(hat(), { id: 'my-000000000001', name: 'blank', colors: { a: RED }, rows: ['aaa.......', 'a.........'] });
  const again = hats({ hat: hat() });
  assert.deepEqual([again.art(), again.work.now().name, again.work.id], [work.now().art, 'blank', 'my-000000000001']);
  const draft = hats({ draft: work.now() });
  assert.deepEqual(draft.hat(), hat());
  // One as wide as the engine takes, and one with a column in its middle.
  for (const rows of [['a'.repeat(24)], ['aaa', '.b.']]) assert.deepEqual(hats({ hat: { id: 'x', name: 'x', colors: { a: RED, ...(rows[1] && { b: BLUE }) }, rows } }).hat().rows, rows);
});

// ---------- on everybody ----------
const ids = await read('../companions/index.json'), designs = await Promise.all(ids.map(async id => applyPlan(await read(`../companions/${id}/design.json`))));
function worn(design, view, id, face = 1) {
  const { design: still, pose } = standsAtRest(design, view) ?? standsAtRest(design, 'front');
  return buildCompanion(still, { ...pose, face, outfit: { head: id, body: 'none' } }, 0).px;
}
const MARKS = { a: '#010a01', b: '#010b01', c: '#010c01' };    // colors nobody else has

test('everybody wears every one of them, square for square', () => {
  for (const start of STARTS.filter(({ art }) => art.length)) {
    const hat = { ...startHat(start, 'my-hat', start.key), colors: MARKS }, all = hat.rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, -r, MARKS[ch]]])));
    putIn(hat);
    assert.equal(hatHeight('my-hat'), hat.rows.length);
    for (const design of designs) for (const view of ['front', 'side']) {
      const on = worn(design, view, 'my-hat').filter(([, , tag]) => Object.values(MARKS).includes(tag)), left = Math.min(...on.map(([c]) => c)), low = Math.max(...on.map(([, r]) => r)), first = Math.min(...all.map(([c]) => c));
      const said = list => new Set(list.map(String));
      assert.deepEqual(said(on.map(([c, r, tag]) => [c - left, r - low, tag])), said(all.map(([c, r, tag]) => [c - first, r, tag])), `${start.key} on ${design.id}, ${view}`);
    }
  }
});

test('a wide one stays where it was drawn, a small one far to the side goes to where it rests on the head', () => {
  const none = new Set(['duke', 'firefox', 'paint', 'cerberus']);   // (whose head has fewer than two squares at the top)
  for (const [name, rows, isWide] of [['wide', ['aaaaaaaaaaaaaaaa'], true], ['left', ['aaaa............'], false], ['right', ['............aaaa'], false]]) {
    putIn({ id: 'my-hat', name, colors: MARKS, rows });
    for (const design of designs) for (const view of ['front', 'side']) {
      const top = new Set(headUnder(design, COLUMNS, view).filter(([, r]) => r === 0).map(([c]) => c));
      const on = () => worn(design, view, 'my-hat').filter(([, , tag]) => tag === MARKS.a).map(([c]) => c).sort((a, b) => a - b), where = on();
      assert.deepEqual(on(), where);
      putIn({ id: 'my-middle', name, colors: MARKS, rows: ['a'.repeat(COLUMNS)] });
      const zero = Math.min(...worn(design, view, 'my-middle').filter(([, , tag]) => tag === MARKS.a).map(([c]) => c)), columns = where.map(c => c - zero);
      const drawn = [...rows[0]].flatMap((ch, c) => (ch === 'a' ? [c] : [])), rests = columns.filter(c => top.has(c)).length;
      if (isWide) assert.deepEqual(columns, drawn, design.id);
      else if (!none.has(design.id)) assert.ok(rests >= 2, `${name} on ${design.id}, ${view}: ${rests}`);
      if (drawn.filter(c => top.has(c)).length >= 2) assert.deepEqual(columns, drawn, `${name} on ${design.id}, ${view}: it rests there already`);
      else if (!none.has(design.id)) assert.equal(rests, 2, `${name} on ${design.id}, ${view}: no further than it has to`);
    }
  }
});

test('one that reaches over the head to both sides stays, though its lowest row is only beside it', () => {
  putIn({ id: 'my-hat', name: 'headphones', colors: MARKS, rows: ['aa............aa', 'aaaaaaaaaaaaaaaa'] });
  putIn({ id: 'my-wide', name: 'wide', colors: MARKS, rows: ['a'.repeat(COLUMNS)] });
  for (const design of designs) {
    const columns = id => [...new Set(worn(design, 'front', id).filter(([, , tag]) => tag === MARKS.a).map(([c]) => c))].sort((a, b) => a - b);
    assert.deepEqual(columns('my-hat'), columns('my-wide'), design.id);
  }
});

test('one that is another now is seen as that', () => {
  const clawd = designs.find(({ id }) => id === 'clawd'), seen = () => worn(clawd, 'front', 'my-hat').filter(([, , tag]) => tag.startsWith('#01'));
  putIn({ id: 'my-hat', name: 'x', colors: { a: '#010203' }, rows: ['aa'] }); assert.deepEqual([seen().length, hatHeight('my-hat')], [2, 1]);
  putIn({ id: 'my-hat', name: 'x', colors: { a: '#010204' }, rows: ['aa', 'aa', 'aa'] }); assert.deepEqual([seen().length, seen()[0][2], hatHeight('my-hat')], [6, '#010204', 3]);
});
