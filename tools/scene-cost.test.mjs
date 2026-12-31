import assert from 'node:assert/strict';
import test from 'node:test';
import { atScale, mostAtOnce, placeAt } from '../engine/scene-times.js';
import { loadScene } from './lib/scene-loads.mjs';

test('the timing scenes fit the file and exercise the same sizes at every scale', () => {
  for (const [kind, count, squares] of [['straight', 5, 7968], ['growing', 3, 7969], ['small', 24, 1872]]) {
    const scene = loadScene(kind);
    assert.equal(scene.rows.length, count);
    for (const s of [4, 5, 10]) {
      const scaled = atScale(scene, s, 2);
      assert.equal(mostAtOnce(scaled), squares);
      for (const row of scaled.rows.slice(0, -1)) {
        const { turn, size } = placeAt(row, 1000);
        assert.equal(turn, kind === 'growing' ? 3.14 : 0);
        assert.deepEqual(size, kind === 'growing' ? [1.25, 1.25] : [1, 1]);
      }
    }
  }
});
