// Takes one change out at a time and says which tests are red then.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const F = 'engine/fights.js', G = 'engine/abilities/godsclash.js';
const TAKEN = [
  ['they do not wait for each other', G, '  while (M.due.size < 2) { await tick(g); idle(); }\n  M.at ??= clockNow() + Math.max(...M.due.values());\n  while (clockNow() < M.at - ms) { await tick(g); idle(); }\n  return Math.max(1, M.at - clockNow());', '  return Math.max(1, ms);', 'ares,poseidon'],
  ['the crash stays behind the attacks', G, ' props.delete(crash); props.add(crash); }', ' }', 'poseidon,clawd'],
  ['the crash stays when it is cut', F, '  } finally { props.delete(crash); }\n  return D.live();', '  } finally { /* */ }\n  return D.live();', 'ares,zeus'],
  ['whoever has fewer hits left wins', F, ': left(A) > left(B) ? A : B;\n  D.settled', ': left(A) < left(B) ? A : B;\n  D.settled', 'none'],
  ['the last blow does not count', F, 'left(A) === left(B) ? G.last :', 'left(A) === left(B) ? null :', 'none'],
  ['an evil one kneels like the others', F, ', ...(foeOf(D, winner).evil && { ko: true })', '', 'none'],
  ['nobody kneels', F, 'const knee = meetsOf(me).clash.knee(me, toward, armed);', 'const knee = { leans: 0.2, lift: 0 };', 'ares,zeus'],
  ['the deciding blow decides', F, 'f.hp = Math.max(D.gods ? Math.min(f.hp, NEXT_TO_NOTHING) : last', 'f.hp = Math.max(last', 'none'],
  ['no crash before a deciding blow', F, 'D.gods.due ||= f.hp <= power;', '', 'none'],
  ['both skies as dark as alone', 'engine/abilities/wrath.js', 'meeting ? 0.5 : 1), own', '1), own', 'ares,zeus'],
  ['a time that is wrong', 'engine/abilities/wrath.js', /lands: \d+/, 'lands: 4000', 'ares,zeus'],
  ['thrown back in one jump', F, 'flies(away * far * easeOut(t));', 'flies(away * far);', 'ares,zeus'],
  ['the attacks are not cut', F, 'savedFeet: me.y - me.jump, cut: true }); }\n      })().catch', 'savedFeet: me.y - me.jump }); }\n      })().catch', 'ares,zeus'],
];
const [part, of] = process.argv[2].split('/').map(Number);
for (const [said, file, from, to, pair] of TAKEN.filter((_, i) => i % of === part - 1)) {
  const was = readFileSync(file, 'utf8'), now = was.replace(from, () => to);
  if (now === was) { console.log(`@red ${said}: NOT FOUND`); continue; }
  writeFileSync(file, now);
  const { stdout } = spawnSync(process.execPath, ['--test-timeout=60000', 'tools/gods-clash.test.mjs', `--pair=${pair}`], { encoding: 'utf8', timeout: 240000 });
  writeFileSync(file, was);
  const end = stdout.slice(stdout.indexOf('failing tests:'));
  console.log(`@red ${said} (${pair}): ${stdout.match(/^. fail (\d+)/m)?.[1] ?? '?'} red`);
  for (const line of end.split('\n').filter(l => /^✖ |Error/.test(l) && !/failing/.test(l)).slice(0, 10)) console.log(`@red     ${line.slice(0, 220)}`);
}
