// What a build writes again, and what it leaves alone (web/built-files.mjs).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { keepOnly, put } from '../web/built-files.mjs';

const folder = t => { const dir = fs.mkdtempSync(path.join(tmpdir(), 'built-files-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const files = dir => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter(e => e.isFile()).map(e => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();
const LONG_AGO = new Date('2020-01-01T00:00:00Z');

test('a file that holds the same is left alone, and any other is written, also one of the same size', async t => {
  const dir = folder(t), file = path.join(dir, 'a/b.js');
  assert.equal(await put(file, 'one ü'), true);
  for (const same of ['one ü', new TextEncoder().encode('one ü')]) {
    fs.utimesSync(file, LONG_AGO, LONG_AGO);
    assert.equal(await put(file, same), false);
    assert.equal(fs.statSync(file).mtimeMs, LONG_AGO.getTime(), 'not touched');
  }
  for (const other of ['two ü', '', 'longer than before']) {
    assert.equal(await put(file, other), true);
    assert.equal(fs.readFileSync(file, 'utf8'), other);
  }
});

test('only the files named stay, with the folders they are in', async t => {
  const dir = folder(t), at = name => path.join(dir, name);
  for (const name of ['.mark', 'a.js', 'old.js', 'pictures-1/x.png', 'pictures-2/x.png', 'pictures-2/old.png', 'deep/er/old.js']) await put(at(name), name);
  await keepOnly(dir, ['.mark', 'a.js', 'pictures-2/x.png', 'comes-later.js'].map(at));
  assert.deepEqual(files(dir), ['.mark', 'a.js', 'pictures-2/x.png']);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['.mark', 'a.js', 'pictures-2']);
  await keepOnly(at('not there yet'), [at('not there yet/a.js')]);
});
