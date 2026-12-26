// Takes one thing away at a time and runs the tests that should notice: each has to turn red.
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const T = 'tools/gods-clash.test.mjs', A = 'engine/abilities/', F = 'engine/fights.js', G = A + 'godsclash.js';
const LIST = [
  ['the first one\'s storm stays after the touch', [[G, 'touched = true; gone(way);', 'touched = true;']], '--pair=ares,zeus'],
  ['held for no time', [[G, 'const WATCHED = 420;', 'const WATCHED = 0;'], [F, 'const READY = 350;', 'const READY = 1200;']], '--pair=ares,zeus'],
  ['the other one goes first', [[F, "left(A) > left(B) ? A : B, loser = foeOf(D, winner);", "left(A) > left(B) ? B : A, loser = foeOf(D, winner);"]], '--pair=none'],
  ['the hit counts twice', [[F, 'if (M.blow || !D.live()) return;', 'if (!D.live()) return;'], [F, "D.hits++; D.gods.met", "D.hits += 2; D.gods.met"]], '--pair=ares,zeus'],
  ['it hits where it stood, not where it is', [[G, "export const middleOf = me => ({ x: me.x, y: me.y - me.jump - height(me) / 2 });", "export const middleOf = me => ({ x: me.x, y: me.y - height(me) / 2 });"]], '--pair=zeus,ares --only=2'],
  ['what is left of it stays when it is cut', [[F, '    M.clear();\n', '']], '--pair=ares,zeus'],
  ['its tint stays when it is picked up', [[F, '    if (lit && loser.tint === lit) loser.tint = null;\n', '']], '--pair=ares,zeus'],
  ['no coming down from where it was', [[F, "Object.assign(me, { anchor: null, y: fighterOf(D, me).feet, jump: 0 });", ';']], '--pair=zeus,ares'],
  ['two sceneries: the answer comes with a dark sky', [[A + 'skybreak.js', "kind: 'crack', owner: me", "kind: 'sky', owner: me"]], '--pair=zeus,ares'],
  ['an evil one pops at once', [[F, '        await kneels(D, g, how, !M.hold.unarmed);\n', '        if (!loser.evil) await kneels(D, g, how, !M.hold.unarmed);\n']], '--pair=none'],
  ['one that fails leaves the other waiting', [[F, "if (!(e instanceof Cancelled)) D.over = true; throw e; };", 'throw e; };']], '--pair=none'],
  ['the little ones his giant falls apart into stay when it is cut', [[A + 'crabfist.js', 'from.leaves(tumbles(', 'props.add(tumbles(']], '--pair=clawd,ares --only=2'],
  ['the ones that are thrown stay when it is cut', [[A + 'ultracode.js', 'hold.leaves(tumbles(', 'props.add(tumbles(']], '--pair=ares,clawd --only=1'],
  ['his windows stay after the touch', [[A + 'ultracode.js', "        props.delete(S);\n      }, hover);", "      }, hover);"]], '--pair=ares,clawd --only=1'],
  ['he comes down at once from up there', [[A + 'ultracode.js', 'aloft = true;', '']], '--pair=ares,clawd --only=1'],
];
let bad = 0;
for (const [what, changes, args] of LIST) {
  const was = new Map(changes.map(([f]) => [f, readFileSync(f, 'utf8')]));
  try {
    for (const [f, a, b] of changes) { const s = readFileSync(f, 'utf8'); if (s.split(a).length !== 2) throw new Error(`${what}: ${f} has it ${s.split(a).length - 1} times`); writeFileSync(f, s.replace(a, () => b)); }
    const { stdout } = spawnSync(process.execPath, [T, ...args.split(' ')], { encoding: 'utf8', timeout: 240000 }), red = stdout.split('\n').filter(l => l.startsWith('✖') && !l.includes('failing tests')), why = stdout.match(/\[ERR_ASSERTION\]: [^\n]*|  Error: [^\n]*/g) ?? [];
    console.log(red.length ? 'RED ' : 'GREEN', what, '|', [...new Set(red)].length, '|', [...new Set(why)].slice(0, 2).join(' / ').slice(0, 220));
    if (!red.length) bad++;
  } catch (e) { console.log('BROKEN', what, e.message); bad++; } finally { for (const [f, s] of was) writeFileSync(f, s); }
}
process.exitCode = bad ? 1 : 0;
