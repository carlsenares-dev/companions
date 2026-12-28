// Takes one line of the code away at a time, and says which tests notice it.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const F = 'tools/gods-finish.test.mjs', M = 'tools/ultra-missed.test.mjs', T = 'tools/fights-together.test.mjs', G = 'tools/fights-gods.test.mjs', W = 'tools/getaway.test.mjs', A = 'tools/ultra-artemis.test.mjs', P = 'tools/ultra-apart.test.mjs';
const ALL = [
  ['never tries first', 'engine/gods-finish.js', 'MISSES = 0.3', 'MISSES = 0', F, 'three times in ten'],
  ['tries first although somebody comes', 'engine/gods-finish.js', '!attack?.clear || saved', '!attack?.clear', F, 'Ares still comes'],
  ['its awe goes on', 'engine/gods-finish.js', 'U.claimed.add(winner);', '', F, '^(zeus|apollo) against ares'],
  ['nobody gets away', 'engine/gods-finish.js', 'if (goes) await getAway(', 'if (0) await getAway(', F, '^(zeus|apollo) against ares'],
  ['the blow counts all the same', 'engine/fights.js', 'if (slips || !U.on', 'if (!U.on', F, '^(zeus|apollo) against ares'],
  ['a god that is struck pops', 'engine/fights.js', '(D.gods ? !f.me.evil : D.friendly)', '(!D.gods && D.friendly)', F, '^zeus against ares|an evil one'],
  ['an evil god is knocked out too', 'engine/fights.js', 'D.gods ? !f.me.evil', 'D.gods ? true', F, 'an evil one'],
  ['no big attack says where it is clear', 'engine/gods-finish.js', 'if (!attack?.clear', 'if (!attack', F, 'never tried first'],
  ['only straight up', 'engine/getaway.js', '...beside.map(way => ({ ...way, most: NEAR })), ...beside, ', '', W, '.'],
  ['no further than near', 'engine/getaway.js', 'most: NEAR })), ...beside, ', 'most: NEAR })), ', W, '.'],
  ['its own way ends where it stood', 'engine/getaway.js', "if (spotPoint(me, way.spot)) arrive(me, way.spot); else me.moving = false;", 'me.moving = false; arrive(me, { ...way.spot, dx: place.x });', W, '.'],
  ['nothing is low', 'engine/getaway.js', 'way.low ? 4 * S : ', '', W, 'low to the side'],
  ['nothing is early', 'engine/getaway.js', 'clockNow() + ms - (way.early ?? 0)', 'clockNow() + ms', W, 'early'],
  ['it waits for nothing', 'engine/getaway.js', 'while (clockNow() < last)', 'while (0)', W, 'time to spare'],
  ['beaten by two it gets up by itself', 'engine/fight-help.js', 'if (D.friendly || D.gods) await lies(D, f.me);', 'f.down = false; resetPose(f.me); setShape(f.me, "normal", "front");', T, 'beaten by two'],
  ['an attack that has thrown it down itself throws it twice', 'engine/fights.js', 'f.back || f.thrown', 'f.back', T, 'beaten by two'],
  ['the hunt waits for no arrow', 'engine/abilities/moonbow.js', 'scene.waits = scene.waitFor(', 'scene.waitFor(', A, 'ahead of the arrow'],
  ['one that is held comes down by itself', 'engine/fights.js', "if (D.ultra?.on && D.ultra.claimed.has(me)", "if (0", 'tools/fights-footing.test.mjs', 'takes hold of and lifts'],
  ['no room for each in the row', 'engine/abilities/heartquake.js', 'x.forEach((at, k) => { x[k] = Math.max(at, k ? x[k - 1] + next(k - 1) : lo); });\n    for (let k = x.length - 1; k >= 0; k--)', 'x = x.map(at => Math.min(Math.max(at, lo), hi));\n    for (let k = -1; k >= 0; k--)', P, '^aphrodite'],
  ['the leap ends in a moment', 'engine/abilities/heartquake.js', 'clamp(off(mark), 1, 2.2)', 'clamp(Math.min(off(mark), off(o.x)), 1, 2.2)', P, '^aphrodite'],
  ['nobody is put back where it was seen', 'engine/fight-help.js', 'restore(me, before, cut);', '', T, 'picked up'],
  ['two gods end it with a draw', 'engine/fights.js', 'ability(fighterOf(D, me).ultra)?.ultra)', 'ability(fighterOf(D, me).ultra)?.meets)', G, 'two gods, or a god'],
  ['still a way through it where there is too little room', 'engine/getaway.js', 'if (way.over > top) continue;', 'if (way.over && top < Math.min(way.over, 0.32 * H)) continue;', W, 'less room'],
  ['still a way through it, in a fight', 'engine/getaway.js', 'if (way.over > top) continue;', 'if (way.over && top < Math.min(way.over, 0.32 * H)) continue;', F, 'winner high up'],
  ['Ares may still come after the first attack', 'engine/fight-help.js', 'D.gods?.saved !== false && ', '', F, 'whether Ares comes'],
  ['still nobody held by an evil one', 'engine/abilities/heartquake.js', 'else if (fighter) {', 'else if (fighter && fight.friendly) {', F, 'under her paper'],
  ['still nobody held by an evil one, against anybody', 'engine/abilities/heartquake.js', 'else if (fighter) {', 'else if (fighter && fight.friendly) {', 'tools/ultra-aphrodite.test.mjs', 'springs out of it'],
  ['a defeat that still waits for nothing', 'engine/fights.js', 'if (fighterOf(D, me)?.heldBy) await inGrip(D, me);', '', F, 'under her paper'],
  ['a defeat that still waits for nothing, against anybody', 'engine/fights.js', 'if (fighterOf(D, me)?.heldBy) await inGrip(D, me);', '', 'tools/ultra-aphrodite.test.mjs', 'springs out of it'],
  ['skybreak still breaks over it', 'engine/abilities/skybreak.js', 'if (q.missed || strike(foe) !== false) {', 'if (q.missed || (strike(foe), true)) {', M, '^skybreak: asks'],
  ['whitehorses still cracks the ground', 'engine/abilities/whitehorses.js', 'if (!no) slam(', 'slam(', M, '^whitehorses: asks'],
  ['whitehorses still goes up over the others', 'engine/abilities/whitehorses.js', 'if (no && !first) return;', 'if (no && !first) slam(me, o.x, o.y, 1);', M, '^whitehorses: asks'],
  ['ultracode still lands it', 'engine/abilities/ultracode.js', 'one.struck = strike(foe) !== false && own;', 'one.struck = (strike(foe), own);', M, '^ultracode: asks'],
  ['ultracode still ticks it', 'engine/abilities/ultracode.js', 'if (one.struck && on > 0', 'if (on > 0', M, '^ultracode: asks'],
  ['ultracode still flashes where nobody is', 'engine/abilities/ultracode.js', ' || at >= one.lost', '', 'tools/ultra-clawd.test.mjs', 'picked up in the middle'],
  ['wrath still asks again', 'engine/abilities/wrath.js', '!blow.asked && ', '!blow.struck && ', M, '^wrath: asks'],
  ['wrath still breaks the ground under it', 'engine/abilities/skyspear.js', 'if (blow.struck && floor', 'if (floor', M, '^wrath: asks'],
  ['still nobody looks again where it lands', 'engine/getaway.js', 'if (!sp) return way;', 'return way;', W, 'looked at once more|dragged away'],
  ['still only a look whether it is taken', 'engine/getaway.js', 'Math.abs(now.x - to.x) <= 2 * half(me) && ok', 'ok', W, 'looked at once more|dragged away'],
  ['without slips it still fails', 'engine/abilities/miss.js', 'slips?.(', 'slips(', M, 'no way to ask'],
  ...[['wrath', 'wrath'], ['skybreak', 'skybreak'], ['whitehorses', 'whitehorses'], ['ultracode', 'ultracode'], ['sunwheel', 'sunwheel'], ['heartquake', 'heartquake'], ['moonbow', 'moonbow']]
    .map(([file, name]) => [`${name} doesn't ask`, `engine/abilities/${file}.js`, /slips = \(\) => null\) \{/, 'slips_) { const slips = () => null;', M, `^${name}: whoever`]),
];
const [part = 1, of = 1, words] = process.argv.slice(2);
for (const [name, file, from, to, test, pattern] of ALL.filter(([name]) => !words || words.split(',').some(w => name.includes(w))).filter((_, i) => i % of === part - 1)) {
  const source = readFileSync(file, 'utf8'), changed = source.replace(from, to);
  if (changed === source) { console.log(`WITHOUT ${name}: NOT FOUND`); continue; }
  writeFileSync(file, changed);
  try {
    const { stdout } = spawnSync('node', ['--test', `--test-name-pattern=${pattern}`, test], { encoding: 'utf8', timeout: 600000, maxBuffer: 1 << 28 });
    const count = k => Number(new RegExp(`^ℹ ${k} (\\d+)`, 'm').exec(stdout)?.[1] ?? NaN), failing = stdout.split('failing tests:')[1] ?? '';
    console.log(`WITHOUT ${name}: ${count('fail')} red, ${count('pass')} green`);
    for (const line of [...new Set(failing.split('\n').filter(l => /^✖|Error/.test(l.trim())).map(l => l.trim().slice(0, 230)))].slice(0, 6)) console.log(`    ${line}`);
  } finally { writeFileSync(file, source); }
}
