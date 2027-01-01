// The things that are there to put into an animation (maker/objects.json), and what tools/objects.mjs finds in them.
//   node --test tools/objects.test.mjs
import './lib/pretend-page.mjs';                              // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { markOf } from '../engine/made-file.js';
import { objectParts, PLACES, sceneParts } from '../engine/scene-file.js';
import { objectGroupName, objectName } from '../ui/content.js';
import { setLanguage } from '../engine/i18n.js';
import { asFile, problemsIn, readPack } from './objects.mjs';

const PACK = readPack(), GROUPS = ['Home', 'Building', 'Outdoors', 'Play', 'Food', 'Treasure', 'Fight'];
const byId = Object.fromEntries(PACK.map(one => [one.id, one]));
// A pack of the armchair and the ball, the way `change` leaves it.
function changed(change) {
  const pack = structuredClone([byId.armchair, byId.ball]);
  return problemsIn(change(pack) ?? pack);
}

test('all of them are as they have to be, in seven groups one after the other', () => {
  assert.deepEqual(problemsIn(PACK), []);
  assert.deepEqual([...new Set(PACK.map(({ group }) => group))], GROUPS);
  assert.deepEqual(PACK.map(({ group }) => GROUPS.indexOf(group)), PACK.map(({ group }) => GROUPS.indexOf(group)).sort((a, b) => a - b));
  assert.equal(PACK.filter(({ id }) => !id.endsWith('-side')).length, 59);
});

test('the chair and the table are there from the side as well, right behind the ones from the front', () => {
  const sides = PACK.flatMap(({ id }, i) => (id.endsWith('-side') ? [[PACK[i - 1].id, id]] : []));
  assert.deepEqual(sides, [['table', 'table-side'], ['chair', 'chair-side']]);
  for (const [front, side] of sides) assert.notDeepEqual(byId[side].object.pictures, byId[front].object.pictures);
});

test('a place to sit, stand or hold is on something that is painted', () => {
  const open = [];
  for (const { id, object: { pictures: [{ art }], places = {} } } of PACK) for (const [name, [c, r]] of Object.entries(places)) {
    assert.ok(PLACES.includes(name), `${id}: ${name}`);
    if (art[r][c] === '.') open.push(`${id} ${name}`);
  }
  assert.deepEqual(open, []);
});

test('in every language each has a name of its own, and so has each group', t => {
  const folder = new URL('../i18n/', import.meta.url), codes = readdirSync(folder).filter(name => name.endsWith('.json')).map(name => name.slice(0, -5));
  t.after(() => setLanguage('en', {}));
  assert.equal(codes.length, 9);
  for (const code of codes) {
    const table = JSON.parse(readFileSync(new URL(`${code}.json`, folder), 'utf8'));
    setLanguage(code, table);
    for (const [names, keys] of [[PACK.map(objectName), PACK.map(({ id }) => `object.${id}`)], [GROUPS.map(objectGroupName), GROUPS.map(group => `objectGroup.${group}`)]]) {
      assert.deepEqual(names, keys.map(key => table[key]), code);
      assert.deepEqual(names.filter((name, i) => names.findIndex(other => other.toLowerCase() === name.toLowerCase()) !== i), [], `${code}: two with the same name`);
    }
  }
});

test('each can be put into an animation as it is, with the name it has here', () => {
  for (const { id, object } of PACK) {
    const { colors, pictures, places, name } = object, its = pictures.map(({ art }) => ({ art })), from = { id, mark: markOf({ colors, pictures, ...(places && { places }) }) };
    const thing = { is: 'thing', name, from, colors, pictures: its, ...(places && { places }), steps: its.map((_, pic) => ({ ms: pictures[pic].ms ?? 1000, pic })) };
    const file = { format: 'companion-scene', version: 1, for: 'bit', scene: { id: 'my-000000000002', name: 'With it', as: 'idle', times: 1, rows: [{ is: 'self', steps: [{ ms: 1000 }] }, thing] } };
    assert.deepEqual(sceneParts(file)?.scene.rows[1], thing, id);
  }
});

test('it says what is wrong with one', () => {
  assert.deepEqual(changed(() => {}), []);
  assert.deepEqual(changed(pack => { pack[1].id = 'armchair'; }), ['armchair: its id is there twice']);
  assert.deepEqual(changed(pack => { pack[1].id = 'Big Ball'; }), ['Big Ball: its id is no word of a to z, 0 to 9 and -, 40 letters at most']);
  assert.deepEqual(changed(pack => { pack[1].object.name = 'Armchair'; }), ['ball: Armchair is there twice']);
  assert.deepEqual(changed(pack => { pack[1].object.name = ' '; }), ['ball: it has no name']);
  assert.deepEqual(changed(pack => { pack[1].object.name = 'Ball '; }), ['ball: it comes out of the reader another way than it is here']);
  assert.deepEqual(changed(pack => { delete pack[1].object.name; }), ["ball: it can't be read as an object"]);
  assert.deepEqual(changed(pack => { pack[1].size = 'small'; }), ['ball: nobody reads size']);
  assert.deepEqual(changed(pack => { delete pack[1].group; }), ['ball: it is in no group']);
  assert.deepEqual(changed(pack => [...pack, { ...structuredClone(byId.bed) }]), ['bed: the others of Home are further up']);
  // What the reader of the files refuses: one of several pictures without its time, a letter without a color, a field it doesn't know.
  for (const spoil of [object => { delete object.pictures[2].ms; }, object => { object.pictures[0].art[5] = 'zzzzzzzz'; }, object => { object.sound = 'boing'; }])
    assert.deepEqual(changed(pack => { spoil(pack[1].object); }), ["ball: it can't be read as an object"]);
});

test('an edge counts as empty only when it is in all pictures', () => {
  const wider = (art, i) => ({ art: art.map(row => (i ? `.${row}` : `${row}.`)) });
  assert.deepEqual(changed(pack => { const { pictures } = pack[1].object; pictures.forEach((one, i) => Object.assign(one, wider(one.art, i))); }), []);
  assert.deepEqual(changed(pack => { for (const one of pack[1].object.pictures) Object.assign(one, wider(one.art, 1)); }), ['ball: empty in every picture: left']);
  assert.deepEqual(changed(pack => { const { pictures: [one] } = pack[0].object; one.art = ['.'.repeat(23), ...one.art, '.'.repeat(23)].map(row => `${row}.`); }), ['armchair: empty in every picture: top, bottom, right']);
});

test('the reader gives each back just as it is, with nothing left out', () => {
  for (const one of PACK) {
    const { object: { id, ...its }, left } = objectParts(asFile(one));
    assert.deepEqual([its, left], [one.object, false], one.id);
  }
});
