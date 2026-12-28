// Takes one line of the code away at a time, and says which tests notice it.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const F = 'tools/gods-finish.test.mjs', M = 'tools/ultra-missed.test.mjs', W = 'tools/getaway.test.mjs';
const LOOKS = ['  return [0, 0.25, 0.5, 0.75, 1].every(', '  return true || [0, 0.25, 0.5, 0.75, 1].every('];
const ALL = [
  ['a defeat asks for a list of fighters', 'engine/fights.js', [['D.f?.get(me)', 'D.f.get(me)']], 'tools/fights.test.mjs', 'a host that stages'],
  ['two that were struck are kept apart whatever they do', 'engine/fight-help.js', [[' || !seen.get(me)().here', '']], 'tools/ultra-watch.test.mjs', 'is not pushed aside'],
  ['somebody is seen wherever they are', 'engine/abilities/miss.js', [['    here &&= foe.gen === gen && !foe.held && cast.includes(foe);\n', '']], M, 'where somebody was last:'],
  ['a tick goes along with somebody', 'engine/abilities/ultracode.js', [['its && its.here && its.alpha', 'its && its.alpha']], 'tools/ultra-clawd.test.mjs', 'gets no tick'],
  ['a tick on somebody who was not struck', 'engine/abilities/ultracode.js', [['its = one.struck && one.seen()', 'its = one.seen()']], M, '^ultracode: asks'],
  ['cracks go along with somebody', 'engine/abilities/skyspear.js', [['const { x, floor } = blow, foe = blow.foe(),', 'const { x, floor } = blow, foe = target,']], M, '^wrath: whoever is carried'],
  ['the spear follows somebody', 'engine/abilities/skyspear.js', [['const foe = blow.foe(), side', 'const foe = target, side']], M, 'the sky breaks open'],
  ['the rift follows somebody', 'engine/abilities/skybreak.js', [['const { x, y } = rift.its(), feet', 'const { x, y } = foe, feet']], M, 'the sky breaks open'],
  ['skybreak breaks over whoever it has not struck', 'engine/abilities/skybreak.js', [['if (q.missed || strike(q.foe) !== false) {', 'if (q.missed || (strike(q.foe), true)) {']], M, '^skybreak: asks'],
  ['gold goes along with somebody', 'engine/abilities/whitehorses.js', [['const { x, y } = his();', 'const { x, y } = foe;']], M, '^whitehorses: whoever is carried'],
  ['nobody looks whether it is high enough', 'engine/getaway.js', [LOOKS], W, '^(sunwheel|whitehorses): as long'],
  ['nobody looks whether it is high enough, in a fight', 'engine/getaway.js', [LOOKS], F, 'winner high up'],
  ['it comes down at the blow already', 'engine/getaway.js', [LOOKS, ['const most = Math.max(20 * S, top), stays = way.early + way.after, ms = rise + stays + FALLS;', 'const most = Math.max(20 * S, top), stays = 0, ms = rise + way.early + way.after + FALLS;']], W, '^(moonbow|sunwheel): as long|and down again'],
  ['the sun is leapt over later', 'engine/abilities/sunwheel.js', [['1.35 * 0.305 * unit() + 10 * env.S', '1.2 * 0.305 * unit() + 8 * env.S'], ['UP, HIT - ROLLS);', 'UP, 1050);']], W, 'the sun rolls through'],
  ['straight up over the sun, and down again at once', 'engine/abilities/sunwheel.js', [['early, after: 300 }', 'early, after: 0 }']], W, 'the sun rolls through'],
  ['thrown down by two it gets up again first', 'engine/fight-help.js', [['      if (stays(D, me)) { f.down = true; await dazed(D, f.g, () => true); }\n', '']], 'tools/fights-together.test.mjs', 'thrown down by the attack'],
  ['thrown down by two it is lit up again', 'engine/fights.js', [['if (!sits) { resetPose(me); me.tint = litUp(me, 420); }', 'resetPose(me); me.tint = litUp(me, 420);']], 'tools/fights-together.test.mjs', 'thrown down by the attack'],
  ['thrown down by two and to pop it is lit up again', 'engine/fights.js', [['if (!thrown) me.tint = litUp(me, 260);', 'me.tint = litUp(me, 260);']], 'tools/fights-together.test.mjs', 'thrown down by the attack'],
  ['thrown down by two it opens its eyes', 'engine/fight-help.js', [["      if (thrown && me.gen === before.gen) me.pose.eyes = 'closed';\n", ''], ["      me.pose.eyes = 'closed';\n      if (stays", '      if (stays']], 'tools/fights-together.test.mjs', 'thrown down by the attack'],
  ['nothing is early', 'engine/getaway.js', [['clockNow() + ms - way.early;', 'clockNow() + ms;']], W, 'every god gets away: up and over it'],
];
const [part = 1, of = 1, words] = process.argv.slice(2);
for (const [name, file, pairs, test, pattern] of ALL.filter(([name]) => !words || words.split(',').some(w => name.includes(w))).filter((_, i) => i % of === part - 1)) {
  const source = readFileSync(file, 'utf8'), changed = pairs.reduce((text, [from, to]) => (text.includes(from) ? text.replace(from, () => to) : null) ?? '', source);
  if (!changed) { console.log(`WITHOUT ${name}: NOT FOUND`); continue; }
  writeFileSync(file, changed);
  try {
    const { stdout } = spawnSync('node', ['--test', `--test-name-pattern=${pattern}`, test], { encoding: 'utf8', timeout: 600000, maxBuffer: 1 << 28 });
    const count = k => Number(new RegExp(`^ℹ ${k} (\\d+)`, 'm').exec(stdout)?.[1] ?? NaN), failing = stdout.split('failing tests:')[1] ?? '';
    console.log(`WITHOUT ${name}: ${count('fail')} red, ${count('pass')} green`);
    for (const line of [...new Set(failing.split('\n').filter(l => /^✖|Error/.test(l.trim())).map(l => l.trim().slice(0, 230)))].slice(0, 6)) console.log(`    ${line}`);
  } finally { writeFileSync(file, source); }
}
