// How often companions get together (the runtime's option `gatherings`): a person's choice is there again at the next start, a host's own
// is never replaced or saved.
//   node --test tools/together-saved.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { gatherings } from '../engine/activity.js';

async function page(run, saved = {}, options = {}) {
  const live = await startLive({ designs: { bit: design('bit') }, saved, options: { companions: ['bit'], alive: false, ...options } });
  try { return await run(live); } finally { await live.stop(); }
}

test('what somebody chooses is saved, and the next page starts with it', async () => {
  const kept = await page(({ runtime, saved }) => {
    assert.deepEqual([runtime.getOptions().gatherings, saved.has('together')], ['normal', false], 'nobody chose any');
    runtime.setOptions({ gatherings: 'rarely' });
    runtime.setOptions({ gatherings: 'all day' });
    return saved.get('together');
  });
  assert.equal(kept, 'rarely');
  assert.deepEqual(await page(({ runtime }) => [runtime.getOptions().gatherings, gatherings().wait], { together: kept }), ['rarely', 8]);
});

test('a host that says how often keeps that: nothing saved goes over it, and nothing is saved', () => page(({ runtime, saved }) => {
  assert.equal(runtime.getOptions().gatherings, 'never');
  runtime.setOptions({ gatherings: 'often' });
  assert.deepEqual([runtime.getOptions().gatherings, saved.get('together')], ['often', 'rarely']);
}, { together: 'rarely' }, { gatherings: 'never' }));

test('what an old version saved, or anything damaged, is nobody’s choice', async () => {
  for (const saved of [{ gatherings: 'often' }, { together: 'constructor' }, { together: '' }]) assert.equal(await page(({ runtime }) => runtime.getOptions().gatherings, saved), 'normal', JSON.stringify(saved));
  assert.equal(await page(({ runtime }) => runtime.getOptions().gatherings, { together: 'sometimes' }, { gatherings: 'daily' }), 'sometimes', 'a host’s word that isn’t one counts for nothing');
});
