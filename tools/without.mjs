// Each test without what it tests: takes one thing out, runs the test by its name, and puts it back. node tools/without.mjs 0,1,2
import { readFile, writeFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
const F = 'engine/fights.js', B = 'engine/blows.js', T = 'tools/fights-blows.test.mjs';
const LIST = [
  ['own attack twice running', F, 'weigh = m => (last(m) ? 0 : ', 'weigh = m => (last(m) ? 1 : ', T, 'the own attack comes'],
  ['own attack without an end', F, 'used >= 2 ? 0 :', 'used >= 99 ? 0 :', T, 'the own attack comes'],
  ['kick for everybody', B, 'kick: hooves || fours || slow || feet < 1 || feet > 2 || round ? 0 :', 'kick: false ? 0 :', T, 'everybody has blows'],
  ['blows like the own attack', B, 'w: not.includes(blow.id) ? 0 :', 'w: false ? 0 :', T, 'everybody has blows'],
  ['hits one that dodges', F, "g => dodge(D, g, S), true]", "g => guard(D, g, 400), true]", T, 'plain blows: one that lands'],
  ['not kept apart', F, 'if (ALL_BLOWS.some(m => m.id === move)) duelBegins(D);', '', T, 'plain blows: one that lands'],
  ['shot through the other', B, "if (k.way !== 'under') shatter(ball, ground);", 'if (false) shatter(ball, ground);', T, 'a shot reaches'],
  ['no bait', B, 'ways: {}, baits: true,', 'ways: {}, baits: false,', T, 'a shot reaches'],
  ['too little room under a high one', F, "(S.hits?.flat ? 17 : 11) * env.S;", '4 * env.S;', T, 'a shot reaches'],
  ['ducking under a high one', B, 'ways: { back: 1 }, hits: { far: 10, high: 4, flat: true }', 'ways: { under: 1 }, hits: { far: 10, high: 4, flat: true }', T, 'a sweep at the feet'],
  ['no push', F, 'chance(0.55) ?', 'chance(0) ?', T, 'one that shoots pushes'],
  ['jump attack hangs in the air', 'engine/pests.js', 'get h() { return mite.goneAt === undefined ? h : h * clamp(1 - (clockNow() - mite.goneAt) / 200, 0, 1); }', 'get h() { return h; }', T, 'an own attack that jumps'],
  ['seeds fly on', 'engine/abilities/seedspit.js', 'if (mite.missed) {  ', 'if (false) {  ', T, 'an own attack that jumps'],
  ['pixels fly on', 'engine/abilities/pixelfight.js', 'if (mite.missed) {', 'if (false) {', T, 'an own attack that jumps'],
  ['snowballs fly on', 'engine/abilities/snowvolley.js', 'if (mite.missed) { if (!fell)', 'if (false) { if (!fell)', T, 'an own attack that jumps'],
  ['small pixels', 'engine/abilities/pixelfight.js', 'const CHUNK = 4,', 'const CHUNK = 1,', T, 'what flies in a duel'],
  ['small snowballs', 'engine/abilities/snowvolley.js', 'const BIGGER = 2.6;', 'const BIGGER = 1;', T, 'what flies in a duel'],
  ['small seeds', 'engine/abilities/seedspit.js', '(mite.foe ? FAT : SEED)', 'SEED', T, 'what flies in a duel'],
  ['small shots', B, 'const BALL = 3;', 'const BALL = 1;', T, 'what flies in a duel'],
  ['no awe', F, "if (D.ultra) return ['stands in awe', g => awe(D, g)];", '', T, 'while one lets go'],
  ['the winner walks', F, 'same ? bound(g, spot) :', "same ? travelTo(spot, g, 'walk') :", T, 'a winner far off'],
  ['any surface will do', F, '(shootout && l === baseUnder(foe) ? 0.3 : 1)', '(shootout && l === baseUnder(foe) ? 3 : 1)', T, 'two that shoot mostly'],
  ['ducks under what rolls', F, 'low: T.low,', 'low: false,', T, 'what comes along the ground'],
  ['an archer throws a ball', F, '(far ? 1 : 0.88)', '0.88', T, 'one with many shots'],
  ['a run held for ever', 'engine/bodies.js', 'if (to !== null) q.over', 'if (false) q.over', 'tools/fights-apart.test.mjs', 'a run past the other'],
  ['a way without an end', F, '(clockNow() > end ? NaN : g.n)', 'g.n', 'tools/fights-apart.test.mjs', 'a way to somewhere else that never ends'],
  ['leaping into a high one', B, 'ways: { hop: 1 }, hits: { far: 13, high: 4 },', 'ways: { through: 1 }, hits: { far: 13, high: 4 },', T, 'a shot reaches'],
  ['leaping into the next one', F, 'through: S.more ? 0 : 2', 'through: 2', T, 'an own attack that jumps'],
  ['no own attack in some duels', F, "!used && (f.moves.length >= (how === 'quick' ? 3 : 2)", "!used && (false", T, 'the own attack comes'],
  ['a bigger part', B, "label: 'Shoves it',", `label: 'Shoves it', pad: '${randomBytes(3000).toString('base64')}',`, 'tools/web-build.test.mjs', 'the fights, the plain blows'],
];
const which = process.argv[2] ? process.argv[2].split(',').map(Number) : LIST.map((_, i) => i);
for (const i of which) {
  const [what, file, from, to, test, name] = LIST[i], was = await readFile(file, 'utf8');
  if (was.split(from).length !== 2) { console.log(`!! ${i} ${what}: found ${was.split(from).length - 1} times`); process.exitCode = 1; continue; }
  await writeFile(file, was.replace(from, () => to));
  const r = spawnSync(process.execPath, ['--test', '--test-concurrency=1', `--test-name-pattern=${name}`, test], { encoding: 'utf8' });
  await writeFile(file, was);
  const why = r.stdout.split('\n').filter(l => /AssertionError|^\s+\w*Error:/.test(l)).map(l => l.trim().slice(0, 170));
  console.log(`${r.status ? '== red' : '!! STILL GREEN'}: ${i} ${what} | ${[...new Set(why)].slice(0, 2).join(' | ')}`);
  if (!r.status) process.exitCode = 1;
}
