// Take one change out at a time. Each case must fail the corresponding assertion.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = 'engine/abilities/handfrombelow.js', original = readFileSync(file, 'utf8');
const cases = [
  ['on windows the closing fingers', 'x: hole.x, y: hole.y - limb.wrist', 'x: hole.x + (limb.ahead ? hole.away * room() : 0), y: hole.y - limb.wrist'],
  ['when the landing is refused', 'hole.light = 1 - part(k, 0.58, 1);', 'hole.light = k < 1 ? 1 : 0;'],
];
function run(name) {
  const result = spawnSync(process.execPath, ['--test', '--test-name-pattern=' + name, 'tools/ultra-hades.test.mjs'], { encoding: 'utf8', timeout: 60000 });
  return { status: result.status, log: result.stdout + result.stderr };
}
for (const [name, before, after] of cases) {
  if (!original.includes(before)) throw new Error(before);
  const good = run(name);
  if (good.status !== 0 || !good.log.includes(name)) { console.log(good.log); throw new Error(name); }
  try {
    writeFileSync(file, original.replace(before, after));
    const { status, log } = run(name);
    console.log(name, 'without', before, status, log.slice(-1300));
    if (status !== 1 || !log.includes('ERR_ASSERTION')) process.exitCode = 1;
  } finally { writeFileSync(file, original); }
}
