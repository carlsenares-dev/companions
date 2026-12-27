// Puts one fault after the other into the giant's fight and says what the tests make of it.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const FIGHT = 'engine/abilities/playergiantfight.js', BODY = 'engine/abilities/playergiantbody.js', T = 'tools/skins-giant.test.mjs';
const faults = [
  ['each struck as often as it is asked', FIGHT, 'due.delete(o) && blow(o)', '(due.delete(o), blow(o))'],
  ['the last blow strikes nobody', FIGHT, '    F.struck = true;\n    strike(foe);', '    F.struck = true;'],
  ['the giant stays when it is cut short', FIGHT, 'M.giant?.letGo(); if', 'if'],
  ['its builder stays up there when it is cut short', FIGHT, 'me.y -= me.jump; settled(me); if (me !== owner) falls(me);', ''],
  ['somebody in a hand is moved on', FIGHT, "foe.gen === gen && !foe.held &&", 'cast.includes(foe) &&'],
  ['the giant is late by a tenth of a radian', FIGHT, "['arm' + N]: Math.max(0, P['arm' + N])", "['arm' + N]: Math.max(0, P['arm' + N] - 0.1)"],
  ['no room behind it', FIGHT, 'BEHIND = 10', 'BEHIND = -6'],
  ['it hops as high as it likes', FIGHT, '/ u - tall - 6, 4, 24)', '/ u - tall + 60, 4, 60)'],
  ['larger than there is room for', FIGHT, 'return Math.min(me.s, Math.floor((high - (made.tall / 7 + 4) * me.s) / made.tall));', 'return me.s;'],
  ['behind a window', FIGHT, "return all.every(x => visibleOn(ledge, clamp(x, 1, env.W - 1), y, me.s)) && ", 'return '],
  ['two giants closer together', FIGHT, 'APART = 21', 'APART = 2'],
  ['the last blow from too near', FIGHT, '[LAST, 21, late]', '[LAST, 40, late]'],
  ['the arm stays on', BODY, 'parts.splice(parts.indexOf(p), 1);', ''],
  ['the one that begins always wins', FIGHT, '< 0.5 ? a : b;', '< 2 ? a : b;'],
  ['the ground may go', FIGHT, 'if (!ledge.geom()) throw GONE;', ''],
  ['its loser stays without its giant', FIGHT, 'if (!landed && !B.mine) throw GONE;', ''],
];
for (const [what, file, from, to] of faults) {
  const was = readFileSync(file, 'utf8');
  if (was.split(from).length !== 2) { console.log(`?? ${what}: ${was.split(from).length - 1} places`); continue; }
  writeFileSync(file, was.replace(from, to));
  const out = spawnSync(process.execPath, ['--test', T], { encoding: 'utf8', timeout: 240000 }).stdout, i = out.indexOf('failing tests:');
  writeFileSync(file, was);
  console.log(`## ${what}`);
  console.log(i < 0 ? '   NOTHING FAILS' : out.slice(i).split('\n').filter(l => /^✖|AssertionError|Error:/.test(l)).map(l => '   ' + l.slice(0, 260)).join('\n'));
}
