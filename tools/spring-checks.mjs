import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const path = 'engine/abilities/queenbloom.js', clean = readFileSync(path, 'utf8');
for (const [pattern, before, after, unit = false] of [
  ['god on a window', 'return { x, y: lerp(ground', 'return { x: x + room() * grow, y: lerp(ground'],
  ['god on a window', 'const low = foe.y', 'const low = false && foe.y'],
  ['empty flower shrinks', '(o.wilt || o.here)', 'o.here', true],
  ['root stays', 'x: o.home, y: ground', 'x: o.foe.x, y: ground'],
  ['friendly.*opponent|evil.*opponent', 'if (fighter) {', 'if (fighter) return; if (fighter) {'],
  ['friendly.*opponent', 'duel.watchHits.delete(run);', ''],
  ['friends ride', 'attack.struck.delete(foe);\n    return', 'return'],
  ['losing .* mid-ride', '!duel.live() || duel.watchRuns', 'duel.watchRuns'],
  ['near an edge|in flight', 'o.release?.();', 'if (o.start) foe.x = o.start.x; o.release?.();'],
  ['below the window', 'o.release?.();', 'if (o.start) foe.y = o.start.y; o.release?.();'],
  ['leaves clicks', 'anchor: null, moving: true, jump: 0', 'anchor, moving: false, jump: 0'],
  ['called away', 'y: feet, rotAround:', 'y: o.start.y, jump: o.start.y - feet, rotAround:'],
  ['closing a window', 'const to = o.aim;', 'const to = spotPoint(foe, o.to) ?? {x: o.home, y: floorY()};'],
  ['flowers shrink', 'if (at) for', 'if (at && t < 8900) for'],
  ['refused bite', 'o.struck = strike(foe);', 'strike(foe); o.struck = true;', true],
  ['she directs', 'me.rot += dir * (0.12', 'me.rot += 0 * (0.12', true],
  ['each flower lifts', 'strike.claim?.(foe);', '', true],
  ['spectator that starts', 'seen = lastSeen(foe)', 'seen = () => lastSeen(foe)()', true],
  ['pollen stays', 'seen = lastSeen(foe)', 'seen = () => lastSeen(foe)()', true],
  ['pollen stays', 'front && o.burst', 'front && o.here && o.burst', true],
]) {
  const changed = clean.replace(before, after);
  if (clean === changed) throw new Error(before);
  const name = unit ? 'ultra-persephone' : 'queenbloom';
  try {
    writeFileSync(path, changed);
    const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', '--test-timeout=60000', '--test-name-pattern=' + pattern, 'tools/' + name + '.test.mjs'], { encoding: 'utf8' });
    console.log(pattern, r.status, (r.stdout + r.stderr).split('\n').filter(l => /✖|Error|fail |pass /.test(l)).slice(0, 20).join('\n'));
    if (r.status !== 1 || !/AssertionError/.test(r.stdout + r.stderr)) process.exitCode = 1;
  } finally { writeFileSync(path, clean); }
}
