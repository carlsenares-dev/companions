// Cthulhu asleep hangs a feeler over the edge it's on, but not over the letters of a website's line of text.
//   node --test tools/cthulhu.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeStage, ability, loadAbilities, env } from './lib/pretend-stage.mjs';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';

const design = JSON.parse(readFileSync(new URL('../companions/cthulhu/design.json', import.meta.url), 'utf8'));
await loadAbilities({ cthulhu: design });

// How far below its feet its feeler is drawn at most while it falls asleep and dreams on (its pixels).
async function hangs(at, window) {
  const stage = makeStage({ s: 3, w: 300, h: 160, seed: 'cthulhu', windows: [{ id: 'win', x1: 60, x2: 200, rise: 60, ...window }] }), me = stage.add(design, at, 120), { sleep } = ability('oldonedream');
  let most = -Infinity;
  try {
    stage.run(me, g => sleep.fallAsleep(g));
    await stage.play(8000, () => {
      if (!me.busy) sleep.sleeping(me, stage.now());
      const arm = me.napGear?.arm, real = env.ctx;
      if (!arm) return;
      env.ctx = new BoundsCanvas().getContext('2d');
      try { arm.drawFront(stage.now()); most = Math.max(most, (env.ctx.bounds[3] - me.y) / me.s); } finally { env.ctx = real; }
    });
    assert.deepEqual(stage.errors, []);
    return most;
  } finally { stage.done(); }
}

test('its feeler hangs over a window\'s edge, and lies flat on the floor and on a line of text', async () => {
  assert.ok(await hangs('win') > 5, 'over the edge of a window');
  for (const [what, most] of [['on the floor', await hangs('floor')], ['on a line of text', await hangs('win', { kind: 'text', sit: false })]]) assert.ok(most > -5 && most <= 1, `${what}: ${most}`);
});
