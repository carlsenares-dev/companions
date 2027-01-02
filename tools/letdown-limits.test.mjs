// How long and how fast the shared way down (engine/abilities/letdown.js) may be, for everybody who comes down on it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { drop } from './lib/letdown-drop.mjs';
import { ways } from './lib/ways-down.mjs';

for (const id of Object.keys(ways)) test(id + ' is quick on a tiny drop, never too fast on a huge one, and goes on when the end moves away', async () => {
  const { ms } = await drop({ id, height: 6 });
  const landing = (await drop({ id, height: 0.5 })).ms;
  assert.ok(ms - landing <= 900, `6 pixels took ${Math.round(ms - landing)} ms`);
  const { frames } = await drop({ id, s: 2, height: 900 });
  // (The runtime takes more than 1000 of its pixels a second for a leap, and starts the fall again: fallOn in travel.js.)
  for (const [k, q] of frames.entries()) if (k) assert.ok(q.y - frames[k - 1].y <= 2 * 1000 * (q.ms - frames[k - 1].ms) / 1000, `${Math.round((q.y - frames[k - 1].y) / 2)} pixels in a frame`);
  let moved = 0;
  const away = await drop({ id, height: 60, move(goal, now, me) { if (!moved && goal.y - me.y < 4 * me.s) { goal.y += 150 * me.s; moved = now; } } });
  const down = away.frames.find(q => q.y === away.frames.at(-1).y).ms;
  assert.ok(down - moved <= 4500, `down ${Math.round(down - moved)} ms after the end moved away`);
});
