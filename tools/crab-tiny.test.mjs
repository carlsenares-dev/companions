// Clawd's little ones (engine/abilities/crabparts.js) have two eyes, whatever they do: two separate patches with room between them, on the face.
//   node --test tools/crab-tiny.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({}) }) };
const { buildCompanion } = await import('../engine/rig.js'), { TINY } = await import('../engine/abilities/crabparts.js');
const clawd = JSON.parse(readFileSync(new URL('../companions/clawd/design.json', import.meta.url), 'utf8'));

const ARMS = ['side', 'up', 'down', 'head', 'hold', 'reach'], LEGS = ['stand', 'walkA', 'walkB', 'spread', 'kick'], EYES = ['center', 'left', 'right', 'up', 'down', 'wide', 'closed'];
test('two eyes with at least two squares between them, in every pose', () => {
  for (const eyes of EYES) for (const legs of LEGS) for (const armL of ARMS) for (const armR of ARMS) {
    const { px } = buildCompanion(clawd, { legs, armL, armR, eyes, face: 1, view: 'front', sit: false, outfit: { body: 'none', head: 'none' }, ...TINY }, 0);
    const said = `${eyes}, ${legs}, ${armL}, ${armR}`, columns = [...new Set(px.filter(([, , tag]) => tag === 'E' || tag === 'C').map(([c]) => c))].sort((a, b) => a - b);
    assert.equal(columns.length, 2, `${said}: eyes in columns ${columns}`);
    assert.ok(columns[1] - columns[0] > 2, `${said}: ${columns[1] - columns[0] - 1} squares between them`);
    const face = px.filter(([, , tag]) => /^@[\^_]?body$/.test(tag)).map(([c]) => c);
    assert.ok(columns[0] > Math.min(...face) && columns[1] < Math.max(...face), `${said}: on its face`);
  }
});
