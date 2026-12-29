import { branches } from './lib/mode-branches.mjs';
import { allAbilities } from './lib/sizes.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const abilities = await allAbilities();
// Each of these has a quieter way already. Its advertised size (with somebody else it can have another one) covers that way, or a quieter one
// still that it comes up from, and it asks for the louder one while the script runs.
for (const [quiet, louder, names] of branches) {
  for (const id of names.split(' ')) test(id + ' starts ' + quiet + ' and asks before going ' + louder, () => {
    const alone = [abilities.get(id).size].flat()[0];
    const source = readFileSync(new URL('../engine/abilities/' + id + '.js', import.meta.url), 'utf8');
    const questions = [...source.matchAll(/\bmay\(g\w*, '(\w+)'/g)].map(m => m[1]);     // (alone, or for a way with a friend)
    assert.ok(questions.includes(louder), `${id} asks for ${questions}`);
    assert.ok(alone === quiet || questions.includes(quiet), `${id} is ${alone}`);
    assert.ok(!questions.includes(alone), `${id} asks for its own size`);
  });
}
