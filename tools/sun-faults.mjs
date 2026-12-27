// Check the tests with one deliberate mistake at a time in this temporary checkout.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = 'engine/abilities/sunwheel.js';
const source = readFileSync(file, 'utf8');
const errors = [
  ['rim rolls', 'x: o.x, y: Math.max', 'x: o.x + 5, y: Math.max'],
  ['pick up or remove', 'props.delete(scene);', 'if (scene.t >= END) props.delete(scene);'],
  ['no souvenir', 'strike(foe) && o.here()', '(strike(foe), true) && o.here()'],
  ['no souvenir', 'foe.gen === gen', 'true'],
  ['late frame', 'contact?.at ?? t', 't'],
  ['wheel paints', 'const [w, y, g, bronze, r] = sunOf(me);', "if (me.look) throw Error('missing palette'); const [w, y, g, bronze, r] = sunOf(me);"],
  ['afterimage includes', 'drawCompanion(picture, now);', ''],
  ['peak rectangles', 'j < 11', 'j < 1111'],
  ['god advantage', 'export default { label:', 'export default { label:'],
];
for (const [test, before, after] of errors) {
  const name = test === 'god advantage' ? 'companions/apollo/design.json' : file;
  const text = readFileSync(name, 'utf8');
  const changed = name === file ? source.replace(before, after) : text.replace('"sunwheel"', '"sunchariot"');
  if (text === changed) throw Error(test);
  try {
    writeFileSync(name, changed);
    const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', '--test-timeout=60000', '--test-name-pattern=' + test, 'tools/ultra-apollo.test.mjs'], { encoding: 'utf8' });
    const caught = r.status === 1 && r.stdout.includes(test);
    console.log(test, before, caught ? 'caught' : 'missed');
    if (!caught) { process.exitCode = 1; console.log(r.stdout.slice(-600)); }
  } finally { writeFileSync(name, text); }
}
