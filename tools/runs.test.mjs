import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Nothing is drawn here: canvases that only exist.
globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
globalThis.window = { devicePixelRatio: 1 };
const { startRun, Cancelled } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { makeCompanion } = await import('../engine/companion.js');
const { travelTo } = await import('../engine/travel.js');
const { say } = await import('../engine/speech.js');
const { props } = await import('../engine/stage.js');
useClock({ now: () => 0, frame: cb => setImmediate(cb) });

const clawd = JSON.parse(readFileSync(new URL('../companions/clawd/design.json', import.meta.url)));
const ledge = { id: 'shelf', kind: 'edge', geom: () => ({ x1: 0, x2: 900, y: 100 }) };

// A script for two goes on for a moment under the other one's token after one of them got something
// else to do. What it then asks of that one must not happen at all, not only stop halfway.
test('a run that was replaced sends its companion nowhere', async () => {
  const me = makeCompanion(clawd, 3), old = startRun(me), spot = { ledge, dx: 100, rest: 'stand' };
  me.anchor = spot;
  startRun(me);
  await assert.rejects(travelTo({ ledge, dx: 400, rest: 'stand' }, old), Cancelled);
  assert.equal(me.anchor, spot);
  assert.equal(me.moving, false);
});

test('a run that was replaced puts up no bubble', async () => {
  const me = makeCompanion(clawd, 3), old = startRun(me);
  startRun(me);
  await assert.rejects(say(old, 'Hi!', 500), Cancelled);
  assert.equal([...props].length, 0);
});
