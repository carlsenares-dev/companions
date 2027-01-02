import test from 'node:test';
import assert from 'node:assert/strict';

test('the website build can load mode rules in plain Node', async () => {
  assert.equal(globalThis.document, undefined);
  const { ownTravel } = await import('../engine/catalog.js');
  const { companionParts } = await import('../web/parts.mjs');
  const { sizeOf } = await import('../engine/mode-rules.js');
  const { admit } = await import('../engine/records.js');
  const { setMode } = await import('../engine/modes.js');
  const { designs } = await companionParts(['clawd']);
  const design = designs.clawd;
  const me = { design };
  assert.ok(Array.isArray(ownTravel(design)));
  setMode('ambient', [me]);
  assert.equal(sizeOf(me, { id: 'think' }), 'small');
  assert.equal(admit(me, 'think')?.size, 'small');
});
