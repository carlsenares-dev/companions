import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
for (const [what, file, from, to, pattern, suite = 'ultra-anubis'] of [
  ['walk and hop', 'fight-help', 'if (run.move) run.move.stop', 'if (false) run.move.stop', 'anubis takes over a watcher during (walk|byte)', 'ultra-watch'],
  ['watching', 'abilities/heartscale', 'strike.claim?.(foe);', '', 'In a duel all'],
  ['the helping hand', 'fight-help', 'if (!me.anchor || me.jump || !spotPoint(me, me.anchor)) {', 'if (false) {', 'Bit and Byte land'],
  ['crossing', 'abilities/heartscale', '.sort((a, b) => a.foe.x - b.foe.x)', '', 'Passengers reach'],
  ['balance', 'abilities/heartscale', 'rock + 0.045', '0.045', 'Both sides, close'],
  ['refused', 'abilities/heartscale', 'if (strike(v.foe) && here)', 'if (strike(v.foe) || here)', 'The wings and verdict'],
  ['empty spot', 'abilities/heartscale', 'x: lerp(q.x, place.x,', 'x: lerp(q.x, 100,', 'The empty pan'],
]) {
  const path = 'engine/' + file + '.js', old = readFileSync(path, 'utf8');
  try {
    if (!old.includes(from)) { console.log('Missing', what); continue; }
    let changed = old.replace(from, to);
    if (what === 'balance') changed = changed.replace('0.006 * Math.sin', '0 * Math.sin');
    writeFileSync(path, changed);
    const run = spawnSync(process.execPath, ['--test', '--test-reporter=spec', '--test-name-pattern=' + pattern, 'tools/' + suite + '.test.mjs'], { encoding: 'utf8' });
    console.log(what, run.status, run.stdout.slice(0,1300), run.stderr.slice(0,300));
    if (run.status !== 1) process.exitCode = 1;
  } finally { writeFileSync(path, old); }
}
