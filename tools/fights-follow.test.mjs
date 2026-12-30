// Whole duels on the floor and a window, with the opponents on either side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs } from './lib/live.mjs';
import { targets } from './fights/targets.mjs';
const { loadAbilities } = await import('../engine/abilities.js');
const { observedDuel } = await import('./fights/observed-duel.mjs');
await loadAbilities(designs);

for (const [name, [id, move = 'own']] of Object.entries(targets)) {
  test(`${name} never strikes again unless the other is there`, async () => {
    let seen = 0;
    for (const [k, foe] of [[0, 'duck'], [15, 'capybara'], [4, 'bee'], [19, 'voxel'], [8, 'loose-shadow'], [13, 'duck']]) {
      const [a, b] = k % 2 ? [foe, id] : [id, foe];
      const r = await observedDuel(name, a, b, k, 40);
      assert.equal(r.errors, 0, r.error);
      assert.notEqual(r.end, 'never', `${a} and ${b}`);
      for (const attack of r.attacks) {
        if (attack.by !== id || attack.id !== move || attack.plain || !attack.blows.length) continue;
        seen++;
        // Only the first contact can cost hits, or the finish in a deciding flurry.
        for (const [i, hit] of attack.blows.entries()) {
          if (attack.finalFlurry ? hit.kind !== 'end' : i > 0) assert.equal(hit.damage, 0, JSON.stringify(attack));
          if (i && hit.kind === 'blow') assert.ok(hit.contact && hit.gap <= 11, `${a} and ${b}, ${k}: ${JSON.stringify(attack)}`);
        }
      }
      if (seen && k === 4) break;
    }
    assert.ok(seen, `never saw ${name}`);
  });
}
