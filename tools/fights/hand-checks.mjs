// Take one change out at a time. Each case must fail the corresponding assertion.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = 'engine/abilities/handfrombelow.js', original = readFileSync(file, 'utf8');
const cases = [
  ['the hand closes where', 'x: place.x, y: place.y', 'x: place.x + 80, y: place.y'],
  ['the hand claims each', 'strike.claim?.(foe);', ''],
  ['the hand claims each', 'foe.y = home.y - height', 'foe.jump = height'],
  ['a refused landing', '!v.hit || v.gone', 'v.gone'],
  ['the first one to land', 'if (v.gone) { v.lose(); return; }', 'if (!v.done && v.gone) { v.lose(); return; }'],
  ['the first frame back', 'if (foe.bbox?.t > env.H) foe.bbox = null;', ''],
  ['Hades raises his arm', 'p.armR = 2.7 * easeInOut(t);', ''],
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
