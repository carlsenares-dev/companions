import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./check-menu.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', timeout: 50000 });

test('pictures and named checks cannot be requested together', t => {
  const folder = mkdtempSync(join(tmpdir(), 'menu-pictures-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const { status, stdout, stderr, error } = run('page-frame', '--pictures', folder);
  assert.ifError(error);
  assert.deepEqual([status, stdout, stderr.trim(), readdirSync(folder)], [1, '', 'Use --pictures without check names.', []]);
});

for (const [name, codes, message] of [
  ['a repeated code in place of another language', 'en,de,de,fr,pt-BR,it,ja,zh-Hans,ko,ru', 'Language de was requested twice.'],
  ['an unknown code', 'en,xx', 'Unknown language "xx".'],
  ['an empty code', 'en,', 'Unknown language "".'],
]) test(`the text check refuses ${name}`, () => {
  // A bad engine name stops the command before any browser starts if it gets past the language checks.
  const { status, stdout, stderr, error } = run('texts', '--languages', codes, '--engine', 'unknown');
  assert.ifError(error);
  assert.deepEqual([status, stdout, stderr.trim()], [2, '', message]);
});
