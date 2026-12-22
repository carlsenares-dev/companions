// What the website's build puts where (web/build.mjs): the shared script holds nothing that grows with each companion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { IDLE_REACH } from '../engine/idle-reach-data.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test("a companion's file brings how far its idle animations reach, and the script takes them from there", async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit,spark', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const script = await readFile(path.join(folder, 'c.js'), 'utf8'), parts = path.join(folder, 'companions');
  const files = (await readdir(parts)).filter(name => name.endsWith('.js'));
  const reachIn = text => [...text.matchAll(/\bup:(\d+),left:(\d+),right:(\d+),solo:/g)].map(m => m.slice(1).map(Number));
  assert.deepEqual(reachIn(script), [], 'the script has no reaches of its own');
  assert.match(script, /Object\.assign\([\w$]+,[\w$]+\.reach\)/, 'and adds those of each file it loads');
  for (const id of ['bit', 'spark']) {
    const text = await readFile(path.join(parts, files.find(name => name.startsWith(id + '-'))), 'utf8');
    assert.deepEqual(reachIn(text), Object.values(IDLE_REACH[id]).map(({ up, left, right }) => [up, left, right]), id);
  }
});
