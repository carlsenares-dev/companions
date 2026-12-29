import { branches } from './lib/mode-branches.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Each of these has a quieter branch already. Its advertised size
// covers that branch, and the louder one asks while the script runs.
for (const [quiet, louder, names] of branches) {
  for (const id of names.split(' ')) test(id + ' starts ' + quiet + ' and asks before going ' + louder, () => {
    const source = readFileSync(new URL('../engine/abilities/' + id + '.js', import.meta.url), 'utf8');
    assert.ok(source.includes("  size: '" + quiet + "',"));
    const questions = [...source.matchAll(/\bmay\(g\w*, '(\w+)'\)/g)];
    assert.deepEqual(questions.map(m => m[1]), [louder]);
  });
}
