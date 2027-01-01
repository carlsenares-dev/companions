// An idle that moves is drawn by the desktop app as it moves (desktop/app/pacing.js), also one that changes nothing but the companion's own
// drawing (`veil`, engine/companion.js): of a run at 30 pictures a second, no three that change fall between two of the app's.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { design, watch } from './lib/rest-watch.mjs';
import { ability } from '../engine/abilities.js';
import { clockNow } from '../engine/clock.js';

const root = new URL('../', import.meta.url), read = path => readFileSync(new URL(path, root), 'utf8');
const ids = JSON.parse(read('companions/index.json')), files = new Set(readdirSync(new URL('engine/abilities/', root)));
const own = (Array.isArray(ids) ? ids : ids.companions).flatMap(one => {
  const id = one.id ?? one;
  return (design(id).moves?.idle ?? []).filter(name => files.has(`${name}.js`) && /\bme\.veil = /.test(read(`engine/abilities/${name}.js`))).map(name => [id, name]);
});

async function play(id, name, steady) {
  let from = null, to = null, hooked = false;
  const { frames, errors } = await watch({ designs: { [id]: design(id) }, awake: [id], seconds: 24, steady, script: rt => rt.showMe.play(id, name),
    look() {
      const its = !hooked && ability(name);
      if (!its) return;
      hooked = true;
      const { idle } = its;
      its.idle = async g => { from = clockNow(); try { return await idle(g); } finally { to = clockNow(); its.idle = idle; } };
    } });
  assert.deepEqual(errors, []);
  assert.ok(from !== null && to !== null, `${name} played to its end`);
  return frames.filter(f => f.t >= from && f.t <= to).map(f => ({ at: f.t - from, changed: f.parts.size > 0 }));
}
test('there are such idles', () => assert.ok(own.length > 5, own.join(', ')));
for (const [id, name] of own) test(`${id}, ${name}: drawn as it moves`, async () => {
  const moves = (await play(id, name, true)).filter(f => f.changed).map(f => f.at), drawn = (await play(id, name, false)).map(f => f.at);
  let jerks = 0;
  for (let i = 1; i < drawn.length; i++) if (drawn[i] - drawn[i - 1] > 120 && moves.filter(at => at > drawn[i - 1] + 40 && at <= drawn[i]).length > 2) jerks += drawn[i] - drawn[i - 1];
  assert.ok(jerks < 1000, `${(jerks / 1000).toFixed(1)} s of it come in jerks of more than 120 ms`);
});
