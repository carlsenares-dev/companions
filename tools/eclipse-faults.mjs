// Each fault is tried in a separate process and the move is restored before the next.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = 'engine/abilities/eclipse.js', original = readFileSync(file, 'utf8');
for (const [pattern, from, to] of [
  ['same two', "stand: 'across'", "stand: 'beside'"],
  ['one contact on each body at 760', 'm.hit = strike(m.me)', 'm.hit = strike(m.me); strike(m.me)'],
  ['one contact on each body at 1920', 'owner: g.me', 'owner: gF.me'],
  ['one contact on each body at 2560', 'aboveFloor: true', 'aboveFloor: false'],
  ['each twin removed', 'still(gF);', ''],
  ['each twin removed', 'props.delete(scene);', ''],
  ['refused hit', 'm.hit = strike(m.me);', 'm.hit = strike(m.me); if (!m.hit) m.me.jump = 42;'],
  ['lights in their own outfits', 'night = moonOf(gF.me)', 'night = moonOf(g.me)'],
  ['inside every opponent', 'scene.impact = middle(seen,', 'scene.impact = middle({ ...seen, x: 0 },'],
  ['pickup after contact', 'if (!mark.seen().here) return;', ''],
  ['pickup after contact', 'const at = mark.seen();', 'const at = { ...mark.me, here: true };'],
  ['on a narrow window', "stand: 'across'", "stand: 'beside'"],
  ['one contact on each body at 760', 'strike.claim?.(me);', ''],
  ['one contact on each body at 760', 'me.y = (at ? at.y : y) - height;', 'me.jump = height;'],
  ['one contact on each body at 760', "art.show(c, 'moon', 0, 0, m, m,", "art.show(c, 'shadow', 0, 0, m); art.show(c, 'moon', 0, 0, m, m,"],
]) {
  const changed = original.replace(from, to);
  if (changed === original) throw new Error('Missing line: ' + from);
  try {
    writeFileSync(file, changed);
    const run = spawnSync(process.execPath, ['--test', '--test-reporter=spec', '--test-name-pattern=' + pattern, 'tools/together-eclipse.test.mjs'], { encoding: 'utf8', timeout: 60000 });
    const output = run.stdout + run.stderr;
    const caught = run.status === 1 && output.includes(pattern) && (output.includes('AssertionError') ||
      pattern === 'on a narrow window' && output.includes('Still waiting after 2500 ms'));
    console.log(caught ? 'CAUGHT' : 'MISSED', pattern, from, output.split('\n').filter(l => l.includes('AssertionError'))[0]?.slice(0, 130));
    if (!caught) { process.exitCode = 1; console.log(output.slice(-800)); }
  } finally { writeFileSync(file, original); }
}
