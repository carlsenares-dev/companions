import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const path = 'engine/abilities/heartloop.js', source = readFileSync(path, 'utf8');
for (const [name, before, after] of [
  ['a hand takes the opponent', 'b.seen().here && b.o.alpha', '!b.o.held && b.o.alpha'],
  ['both watchers', 'if (!b.up) strike.claim?.(o);', ''],
  ['from his hover', 'y: from.y, moving:', 'y, moving:'],
  ['from his hover', 'rotAround, rot, target, view', 'rotAround, rot, jump, bob, target, view'],
  ['refused blow', 'if (!opponent.done)', 'if (!scene.perched)'],
  ['one great heart on 760', 'part(t, DIVE, HIT)', 'part(t, DIVE + 320, HIT)'],
]) {
  const changed = source.replace(before, after);
  if (changed === source) throw Error(before);
  try {
    writeFileSync(path, changed);
    const run = spawnSync(process.execPath, ['--test', '--test-name-pattern=' + name, 'tools/ultra-cupid.test.mjs'], { encoding: 'utf8' });
    console.log(name, before, run.status, run.stdout.slice(-1350), run.stderr);
    if (run.status !== 1) process.exitCode = 1;
  } finally { writeFileSync(path, source); }
}
