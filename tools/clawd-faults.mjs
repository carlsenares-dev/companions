// Run isolated counterexamples. Every one should fail an assertion when one line changes.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const beam = 'ultrathink', giant = 'ultracode';
for (const [file, match, from, to, test] of [
  [beam, 'drawn beam', 'S.speed = Math.max(S.speed, reach / TRAVEL);', ''],
  [beam, 'drawn beam', 'next ? next.a : ', ''],
  [beam, 'refused beam', 'strike(foe) !== false', '(strike(foe), true)'],
  [beam, 'refused beam', 'const seen = one.seen();', 'const seen = { ...foe, here: true }; one.at = center(foe);'],
  [beam, 'watcher running', 'along: base', 'along: null', 'clawd-duels'],
  [beam, 'on a miss', 'one.at = center(place)', 'one.at = { x: 0, y: 0 }'],
  [giant, 'on a refusal', 'strike(foe) !== false', '(strike(foe), true)'],
  [giant, 'crew and its flashes', ' || (k.one && !mine(k.one))', ''],
  [giant, 'crew and its flashes', 'if (!one.struck) continue;', 'if (!one.landed) continue;'],
  [giant, 'gets no tick', 'its.here && its.alpha >= 0.5 && its.bbox', 'one.foe.bbox'],
  [giant, 'opacity', 'own + color.slice(7)', 'own'],
  [giant, 'both attacks keep', 'owner: me, aboveFloor: true, alpha: 1', 'owner: me, aboveFloor: false, alpha: 1'],
  ['ultraparts', 'both attacks keep', "kind: 'square', owner,", "kind: 'square',"],
  ...[beam, giant].map(name => [name, name + ' stays clear', name === beam ? 'foe.y >= floorY()' : 'foe.y < floorY()', name === beam ? 'true' : 'false', 'clawd-getaway']),
]) {
  const path = 'engine/abilities/' + file + '.js', text = readFileSync(path, 'utf8');
  const spec = test || (file === beam ? 'ultra-ultrathink' : 'ultra-clawd');
  if (!text.includes(from)) throw Error(file + ' missing ' + from);
  try {
    writeFileSync(path, text.replace(from, to));
    const r = spawnSync(process.execPath, ['--test', '--test-name-pattern=' + match, 'tools/' + spec + '.test.mjs'], { encoding: 'utf8' });
    const output = r.stdout + r.stderr, caught = r.status === 1 && /AssertionError|ERR_ASSERTION/.test(output);
    console.log(caught ? 'caught' : 'unexpected', file, match, from);
    if (!caught) { process.exitCode = 1; console.log(output.slice(-800)); }
  } finally { writeFileSync(path, text); }
}
