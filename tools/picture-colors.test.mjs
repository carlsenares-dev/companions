// The colors that only the pictures of a companion's animations have (PICTURE_LETTERS in engine/play-pictures.js): a skin
// gives them a place, and does with all the others what it does without them.
//   node --test tools/picture-colors.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PICTURE_LETTERS } from '../engine/play-pictures.js';
import { COLOR_LETTERS, PAINT_LETTERS, cleanDesign } from '../engine/design-check.js';
import { SKINS, choicesOf, evilLook, lookFor } from '../engine/skins.js';
import { lightness } from '../engine/color.js';
import { randomDesign } from './lib/random-designs.mjs';

const read = path => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)));
const ours = read('companions/index.json').map(id => read(`companions/${id}/design.json`)).filter(({ body }) => body.kind === 'art'), byId = id => ours.find(design => design.id === id);
const letters = [...PICTURE_LETTERS], MOMENTS = [[0, 0, 0], [3, -5, 777], [-4, -9, 5210], [6, -2, 91234]], ROLES = ['', '^', '_', '~', '+'];
// 32 colors all over: light and dark, gray and bright, and some a hair away from one that is there.
const many = Object.fromEntries(letters.slice(0, 32).map((ch, i) => [ch, `#${((i * 0x2f1b3d + 0x10305) % 0x1000000).toString(16).padStart(6, '0')}`]));
const added = (design, more = many) => ({ ...design, body: { ...design.body, palette: { ...design.body.palette, ...more } } });
const tagsOf = ({ body }) => ['E', 'C', '@main', ...[...Object.keys(body.palette), 'arms', 'hands', 'legs', 'feet', 'armsR', 'handsR'].flatMap(k => ROLES.map(role => `@${role}${k}`))];
const both = (design, key) => [lookFor(design, key), evilLook(design, lookFor(design, key))];
const clean = seed => { try { return cleanDesign(randomDesign(seed), { made: true }).design; } catch { return null; } };   // (nothing left of it: no design)
const shown = (look, tags) => tags.flatMap(tag => MOMENTS.map(([c, r, now]) => look.color(tag, c, r, now)));

test('a palette can have these letters, no drawing of ours does, and no painted square gets one', () => {
  assert.equal(new Set(letters).size, 64);
  assert.ok(letters.every(ch => ch.length === 1 && !PAINT_LETTERS.includes(ch) && COLOR_LETTERS.includes(ch)));
  for (const { id, body } of ours) assert.deepEqual(Object.keys(body.palette).filter(ch => letters.includes(ch)), [], id);
});

test('32 more colors for its pictures change no other color, in any shared skin or as an evil one', () => {
  const made = Array.from({ length: Number(process.env.DESIGNS) || 60 }, (_, seed) => clean(seed)).filter(design => design?.body.kind === 'art');
  for (const [i, design] of [...ours, ...made].entries()) {
    const more = added(design), tags = tagsOf(design), name = design.id ?? `made ${i - ours.length}`;
    for (const key of Object.keys(SKINS)) both(design, key).forEach((look, evil) => {
      const other = both(more, key)[evil];
      assert.deepEqual([other.main, other.eye, other.closed, other.shares], [look.main, look.eye, look.closed, look.shares], `${name}, ${key}`);
      assert.deepEqual(shown(other, tags), shown(look, tags), `${name}, ${key}${evil ? ', evil' : ''}`);
    });
  }
});

// Some of what a person can choose to take the color or not: the main color stays, every other one is switched, and more by chance.
function choicesFor(design) {
  const { names, keep, main } = choicesOf(design), all = [...names], chosen = is => Object.fromEntries(all.flatMap(([ch, name], i) => { const on = is(ch, i); return on === undefined ? [] : [[name, on]]; }));
  return [chosen(ch => (ch === main ? false : undefined)), chosen(ch => keep.has(ch)), chosen((ch, i) => ch !== main && i % 2 === 0), chosen((ch, i) => [true, false, null][(i * 7 + all.length) % 3])];
}

test('nor with a person\'s choice of what takes the color, and none of them is one to choose', () => {
  for (const design of ours) {
    const more = added(design), tags = tagsOf(design);
    const [{ keep, ...choices }, { keep: usual, ...before }] = [more, design].map(choicesOf);
    assert.deepEqual([choices, [...keep].filter(ch => !letters.includes(ch))], [before, [...usual]], design.id);
    for (const paint of choicesFor(design)) for (const key of ['red', 'white', 'black', 'galaxy', 'aurora']) {
      const [look, other] = [design, more].map(one => lookFor(one, key, paint));
      assert.deepEqual([other.main, other.eye, other.closed, other.eyes], [look.main, look.eye, look.closed, look.eyes], `${design.id}, ${key}`);
      assert.deepEqual(shown(other, tags), shown(look, tags), `${design.id}, ${key}, ${JSON.stringify(paint)}`);
    }
  }
});

test('what a person wants to stay stays in the pictures too, and what is to take the color takes it there', () => {
  const [same, near, other] = letters, design = { body: { kind: 'art', art: ['aaab', 'aaac'], palette: { a: '#3060A0', b: '#E0C080', c: '#902020' }, paint: ['a', 'c'], eyes: { style: 'none', at: [] }, legs: { style: 'none', length: 0 } } };
  const more = added(design, { [same]: '#e0c080', [near]: '#dfbf82', [other]: '#20c040' }), color = (paint, key, ch, d = more) => lookFor(d, key, paint).color(`@${ch}`, 0, 0, 0);
  for (const key of ['red', 'white', 'galaxy', 'rainbow']) {
    // As its design says: what isn't in "paint" stays.
    assert.deepEqual([same, near, other].map(ch => color(null, key, ch).toLowerCase()), ['#e0c080', '#dfbf82', '#20c040'], key);
    // Switched on: the same color takes it, too, and so does one that can hardly be told from it.
    const on = { b: true };
    assert.equal(color(on, key, same), color(on, key, 'b'), key);
    assert.notEqual(color(on, key, near).toLowerCase(), '#dfbf82', key);
    // Switched off where the design would color it.
    const free = { ...design, body: { ...design.body, paint: undefined } }, all = added(free, { [same]: '#3060a0', [near]: '#3260a0', [other]: '#20c040' });
    assert.deepEqual([same, near].map(ch => color({ a: false }, key, ch, all).toLowerCase()), ['#3060a0', '#3260a0'], key);
    // (Its main color stays: a new one has nothing to be placed around.)
    assert.equal(color({ a: false }, key, other, all), '#20c040', key);
    assert.notEqual(color({ c: false }, key, other, all), '#20c040', key);
  }
});

test('one that the drawing has already goes where that one goes, also written in other letters, kept or painted', () => {
  const [a, b] = letters;
  for (const design of ['fox', 'santa', 'bit', 'tux', 'clippy'].map(byId)) for (const [ch, hex] of Object.entries(design.body.palette)) {
    const first = Object.entries(design.body.palette).find(([, one]) => one.toLowerCase() === hex.toLowerCase())[0];
    const more = added(design, { [a]: hex.toLowerCase(), [b]: hex.toUpperCase() });
    if (first === ch) for (const key of Object.keys(SKINS)) for (const look of [lookFor(more, key)]) for (const one of [a, b]) assert.deepEqual(shown(look, ROLES.map(role => `@${role}${one}`)), shown(look, ROLES.map(role => `@${role}${ch}`)), `${design.id} ${ch} ${key}`);
  }
});

test('a new one is as light or dark beside the main color as it is in the original, or on the other side with the rest', () => {
  const design = { body: { kind: 'art', art: ['aab', 'aac'], palette: { a: '#808080', b: '#C0C0C0', c: '#404040' }, eyes: { style: 'none', at: [] }, legs: { style: 'none', length: 0 } } };
  const [light, dark] = letters, look = key => lookFor(added(design, { [light]: '#a0a0a0', [dark]: '#606060' }), key), place = (key, ch) => lightness(look(key).color(`@${ch}`, 0, 0, 0)) - lightness(look(key).main);
  for (const [key, { color, fx }] of Object.entries(SKINS)) if (color && !fx) {
    const main = lightness(color), sides = [light, dark].map(ch => Math.sign(Math.round(place(key, ch) * 500)));
    assert.deepEqual(sides, main > 0.88 ? [-1, -1] : main < 0.12 ? [1, 1] : [1, -1], key);
    // (Never further from the main color than what the drawing has in the same direction and more of.)
    assert.ok(Math.abs(place(key, light)) <= Math.abs(place(key, main > 0.88 ? 'c' : 'b')) + 0.01, key);
  }
  assert.equal(look('original').color(`@${light}`, 0, 0, 0), '#a0a0a0');
});

test('one much lighter or darker than the main color stays clear in the busy skins, as a color of the drawing does', () => {
  const design = { body: { kind: 'art', art: ['aab', 'aac'], palette: { a: '#808080', b: '#C0C0C0', c: '#404040' }, eyes: { style: 'none', at: [] }, legs: { style: 'none', length: 0 } } };
  const [light, dark, near] = letters, more = added(design, { [light]: '#f0e8d0', [dark]: '#101010', [near]: '#8a8a70' });
  const colorsOver = (key, ch) => new Set(Array.from({ length: 400 }, (_, i) => lookFor(more, key).color(`@${ch}`, i % 20 - 10, -(i % 13), i * 137))).size;
  for (const key of ['sparkle', 'lava', 'galaxy']) assert.deepEqual([light, dark, 'b', near, 'a'].map(ch => colorsOver(key, ch) > 1), [false, false, false, true, true], key);
});

test('a skin that names the letter itself gives it that color', () => {
  const [a] = letters, design = added(byId('fox'), { [a]: Object.values(byId('fox').body.palette)[0] });
  assert.equal(lookFor({ ...design, skins: { 'my-000000000001': { colors: { [a]: '#123456' } } } }, 'my-000000000001').color(`@${a}`, 0, 0, 0), '#123456');
});
