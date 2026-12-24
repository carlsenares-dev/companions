// The five whole drawings in tools/maker/ as companions in the real engine: each stands, looks around, turns, walks both
// ways and sleeps. (Its moves: tools/made-moves.test.mjs plays all of them for every kind of body. Not in
// tools/free-drawing.test.mjs, since both set up a page of their own.)
// node --test tools/free-drawing-day.test.mjs
import { play } from './lib/play-companion.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from '../maker/plans/free.js';

for (const name of ['bit', 'clawd', 'lamp', 'dachshund', 'jellyfish']) test(`${name} lives a day`, async () => {
  const { design } = build(JSON.parse(readFileSync(new URL(`./maker/${name}.json`, import.meta.url), 'utf8')), { name });
  const { seen } = await play({ ...design, id: 'my-0123456789ab' });
  for (const what of ['stands front 1', 'stands side 1', 'stands side -1', 'asleep']) assert.ok(seen.has(what), what);
});
