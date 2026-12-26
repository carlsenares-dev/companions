// A skin that was once in the app and is gone: somebody's settings still name it, on the companion and on its parachute.
// It then looks as it does without a skin, and everything else that person chose stays.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage } from './lib/pretend-stage.mjs';

const { applySettings, settingsOf } = await import('../engine/settings.js');
const { skinsFor } = await import('../engine/skins.js');
const { squareColor } = await import('../engine/drawings.js');

const GONE = { terminal: ['powershell'], 'recycle-bin': ['classic', 'eleven'] };
const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url), 'utf8'));
const colors = me => me.design.body.art.map((row, r) => [...row].map((_, c) => squareColor(me, 'front', c, r, 0) ?? null));

for (const [id, names] of Object.entries(GONE)) for (const name of names) {
  test(`${id}: saved with "${name}", which is gone`, () => {
    const stage = makeStage({ s: 3 }), design = read(id);
    assert.ok(!skinsFor(design).includes(name), 'it is gone');
    const plain = stage.add(design, 'floor', 60), me = stage.add(design, 'floor', 160);
    applySettings(plain, {});
    const saved = { skin: name, parachute: { color: name, pattern: 'stripes' }, outfit: { head: 'crown', body: 'none' }, size: 1, activity: 'calm', does: { hook: false } };
    applySettings(me, saved);
    assert.deepEqual(colors(me), colors(plain), 'its own colors');
    const now = settingsOf(me);
    assert.equal(now.skin, 'original');
    assert.deepEqual(now.parachute, { color: 'match', pattern: 'stripes' });
    assert.deepEqual([now.outfit, now.size, now.activity, now.does], [saved.outfit, saved.size, saved.activity, saved.does], 'the rest as chosen');
  });
}
