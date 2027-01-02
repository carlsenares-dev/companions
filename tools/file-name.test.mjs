// What a file is called that somebody saves of what they made (maker/file-name.js). tools/file-names.json has the cases,
// for the desktop app's code too, which names its files itself.
// node --test tools/file-name.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileNameFor } from '../maker/file-name.js';

const CASES = JSON.parse(fs.readFileSync(new URL('./file-names.json', import.meta.url), 'utf8'));
const nameOf = file => file.replace(/\.(companion|skin|animation|hat|color|block|object|scene)\.json$/, '');

test('every case of the list', () => {
  for (const { kind, name, file } of CASES) assert.equal(fileNameFor(kind, name), file, JSON.stringify(name));
});

test('the list says nothing twice, and every file in it keeps the rules', () => {
  assert.equal(new Set(CASES.map(({ kind, name }) => kind + name)).size, CASES.length);
  for (const { file } of CASES) {
    const name = nameOf(file);
    assert.notEqual(name, file, file);
    assert.ok(name && [...name].length <= 80 && Buffer.byteLength(name) <= 200, file);
    assert.doesNotMatch(name, /^[. ]|[. ]$| {2}|[\p{Cc}\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/u, file);
  }
});

test('half a character goes, and one is never cut in two', () => {
  assert.equal(fileNameFor('companion', 'No\ud83dva\udc31'), 'Nova.companion.json');
  assert.equal(fileNameFor('companion', 'a'.repeat(79) + '\ud83d\udc31'), `${'a'.repeat(79)}\ud83d\udc31.companion.json`);
  for (let before = 0; before < 8; before++) {
    const file = fileNameFor('companion', 'a'.repeat(before) + '\ud83d\udc31'.repeat(80));
    assert.ok(file.isWellFormed(), file);
  }
});

test('no name at all, and the kinds by their own words', () => {
  for (const none of [null, undefined, '']) assert.equal(fileNameFor('companion', none), 'companion.companion.json');
  assert.equal(fileNameFor('skin', 'Sunset'), fileNameFor('companion-skin', 'Sunset'));
  assert.equal(fileNameFor('animation', ''), 'animation.animation.json');
});
