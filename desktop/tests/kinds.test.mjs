// What a person can make, and how much of it, is said twice: in engine/made-file.js for the pages, and in
// src-tauri/src/made.rs for the app, which has it before it opens the first file. Both have to say the same.
// node --test desktop/tests/kinds.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { KINDS, LIMITS } from '../../engine/made-file.js';

const rust = readFileSync(new URL('../src-tauri/src/made.rs', import.meta.url), 'utf8');

test('the app and the pages know the same kinds of files', () => {
  const [, count, table] = rust.match(/^static KINDS: \[Kind; (\d+)\] = \[\n([\s\S]*?)^\];$/m);
  const kinds = [...table.matchAll(/^ {4}Kind \{ format: "([a-z-]+)", version: (\d+), on_screen: (true|false) \},$/gm)]
    .map(([, format, version, onScreen]) => [format, { version: Number(version), onScreen: onScreen === 'true' }]);
  assert.equal(kinds.length, Number(count), 'every line of the table is read');
  assert.equal(table.trim().split('\n').length, kinds.length);
  assert.deepEqual(kinds, Object.entries(KINDS));
  for (const [format, { version }] of kinds) assert.ok(/^[a-z-]{1,32}$/.test(format) && version >= 1, format);
});

test('and the same limits', () => {
  const value = name => rust.match(new RegExp(`^pub const ${name}: \\w+ = ([\\d *]+);$`, 'm'))[1].split('*').reduce((all, n) => all * Number(n), 1);
  assert.deepEqual({ file: value('MAX_FILE'), count: value('MAX_COUNT'), together: value('MAX_TOTAL') }, LIMITS);
});
