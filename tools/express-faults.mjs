import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = 'engine/abilities/express.js', source = readFileSync(file, 'utf8');
for (const [pattern, from, to] of [
  ['above the dock', 'aboveFloor: true', 'aboveFloor: false'],
  ['side view', 'snapShape(me);', "me.view = 'side';"],
  ['cheer', 'strike.claim?.(foe);', ''],
  ['cheer', 'foe.rot = foe.jump = 0;', "foe.rot = 0; foe.jump = 9; own.armR = 'up';"],
  ['refused parcel', 'else if (letter.done && letter.home)', 'else if (false)'],
  ['refused parcel', 'if (letter.taken) land', 'if (letter.done) land'],
  ['last turn', 'fall = part(ms, KNOT + 960, HIT - KNOT - 960)', 'fall = part(ms, HIT - 310, 310)'],
  ['bounces where', 'ms - KNOT, now);', '9999, now);'],
  ['bounces where', 'const { x, y } = letter.empty;', 'const { x, y } = letter.foe;'],
  ['picked up at impact', 'if (letter.gone) continue;', 'if (!letter.here()) continue;'],
  ['picked up at impact', 'x = letter.x, y = letter.top', 'x = letter.foe.x, y = letter.top'],
  ['leap stays on screen', 'const low = foe.y < env.H / 2;', 'const low = false;'],
  ['leap stays on screen', 'unsigned(bag, x, y, Math.min', 'unsigned(bag, x - room(), y, Math.min'],
]) {
  if (!source.includes(from)) throw Error(from);
  try {
    writeFileSync(file, source.replace(from, to));
    const r = spawnSync(process.execPath, ['--test', '--test-name-pattern=' + pattern, 'tools/ultra-hermes.test.mjs'], { encoding: 'utf8' });
    console.log(pattern, from, r.status, r.stdout.slice(0, 800), r.stderr.slice(0, 300));
    if (r.status !== 1) process.exitCode = 1;
  } finally { writeFileSync(file, source); }
}
