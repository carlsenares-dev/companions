// Take one change out at a time. Each case must fail the corresponding assertion.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const cases = [
  ['overlapping fingers upload once', 'if (front.used) finish(front);', 'if (front.used) { finish(front); finish(front); }', 'shadowhand'],
  ['with eight targets the fingers fit', 'Math.min(tall / FAR, Math.max(s, W / foes.length / (2 * NARROW)))', 'tall / FAR'],
  ['a window moved after the tap', 'for (const hole of holes) { where(hole); shaft', 'for (const hole of holes) { if (!hole.limb) where(hole); shaft'],
  ['the hand claims each before touching it', 'colors.clear();', ''],
];
function run(name) {
  const result = spawnSync(process.execPath, ['--test', '--test-name-pattern=' + name, 'tools/ultra-hades.test.mjs'], { encoding: 'utf8', timeout: 60000 });
  return { status: result.status, log: result.stdout + result.stderr };
}
for (const [name, before, after, id = 'handfrombelow'] of cases) {
  const file = 'engine/abilities/' + id + '.js', original = readFileSync(file, 'utf8');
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
