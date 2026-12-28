// Each mend taken out again, one at a time, and the test that is there for it: it has to fail.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const F = 'engine/fights.js', P = 'engine/abilities/playerfight.js', M = 'runtime/showme-play.js', W = 'tools/skins-weapons.test.mjs', L = 'tools/skins-weapons-late.test.mjs';
const MENDS = [
  ['nobody is told that it is over', F, [['finally { D.result = { off: true }; duelEnds(D); }\n  return D.hits;', 'finally { duelEnds(D); }\n  return D.hits;']], W, 'whoever watches a weapon'],
  ['the pick at a pest', 'engine/acts.js', [['weighted(moves.filter(m => m.id !== me.lastMove), weigh) ?? weighted(moves, weigh) ?? pick(moves)', '(o => weighted(o.length ? o : moves, weigh) ?? pick(o.length ? o : moves))(moves.filter(m => m.id !== me.lastMove))']], W, 'at a pest it goes only'],
  ['just as high is the same', P, [['same: same(foe)', 'same: !drop(foe)']], W, 'between two windows just as high'],
  ['no word when it can not be had', M, [["    if (move.ready && !move.blow) { couldnt(me, 'failed'); return; }\n", '']], L, 'Show me of a weapon that'],
  ['waiting for good', M, [['Promise.race([move.ready?.(), wait(PARTNER_WAIT, gA)])', 'move.ready?.()']], L, 'Show me of a weapon that'],
  ['coming late', M, [['if (![gA, gB].every(isCurrent) || !me.anchor', 'if (!me.anchor']], L, 'one that comes when'],
  ['a blow that is not there', P, [["move: 'charge', fate", "move: 'punch', fate"]], W, 'Show me plays each weapon'],
  ['a clash across windows', F, [[' && inReach(me, foe, DASH + 6) && chance(0.12)', ' && chance(0.12)']], W, 'two that stand on windows'],
  ['the last stand', F, [[' || (o.hp <= 1 && o.stands && mayUnleash(D, o))', '']], W, 'down to its last stand'],
  ['nowhere to go, and it lands each time', F, [["wayOut(D, foe, S) ?? (how === 'again' ? 'back' : null)", 'wayOut(D, foe, S)']], W, 'at the end of a narrow window'],
  ['the arms after the guard', 'engine/abilities/playertower.js', [['resetPose(me); press(me, 0);', 'me.rot = 0; press(me, 0);']], W, 'a cushion held up in time'],
  ['the first landing, 65 of 100', P, [['odds: 0.6,', 'odds: 0.65,']], W, 'the mace hits six times'],
  ['the later landings, 50 and 35 of 100', 'engine/abilities/playermace.js', [['odds: [0.4, 0.25]', 'odds: [0.5, 0.35]']], W, 'a landing that hits throws it up'],
];
let bad = 0;
for (const [what, file, swaps, test, name] of MENDS) {
  const was = readFileSync(file, 'utf8');
  let now = was;
  for (const [a, b] of swaps) { if (now.split(a).length !== 2) throw new Error(`${what}: not there once`); now = now.replace(a, () => b); }
  writeFileSync(file, now);
  const { stdout, status } = spawnSync(process.execPath, ['--test', '--test-reporter=tap', `--test-name-pattern=${name}`, test], { encoding: 'utf8', timeout: 300000 });
  writeFileSync(file, was);
  const failed = /^not ok/m.test(stdout) && status !== 0;
  if (!failed) bad++;
  console.log(`WITHOUT ${what}: ${failed ? 'fails' : 'STAYS GREEN'}  ${(stdout.match(/^ *(error: .*|  error: \|-\n.*)/m)?.[0] ?? '').replace(/\s+/g, ' ').slice(0, 260)}`);
}
console.log(`${MENDS.length} mends, ${bad} without a test that fails`);
process.exitCode = bad ? 1 : 0;
