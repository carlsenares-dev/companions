// Puts one fault after the other into the giant's fight and says what the tests make of it.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const FIGHT = 'engine/abilities/playergiantfight.js', BODY = 'engine/abilities/playergiantbody.js', T = 'tools/skins-giant.test.mjs';
const faults = [
  ['who was struck is struck again when the ground goes', FIGHT, 'due.delete(o) && blow(o)', 'blow(o)'],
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
  ['the one that begins always wins', FIGHT, '< 0.5 ? 0 : 1]', '< 2 ? 0 : 1]'],
  ['a last stand as often as the others', 'engine/plans.js', ', stands: 0.1,', ',', 'tools/skins-giant-duel.test.mjs'],
  ['nobody asks how often', 'engine/fights.js', '(stats.stands ?? 0.35)', '0.35', 'tools/skins-giant-duel.test.mjs'],
  ['somebody else is not seen when the place is chosen', FIGHT, 'others.every(([l, r]) => Math.max(a, b) < l || Math.min(a, b) > r)', 'true'],
  ['it runs off the end of the window', FIGHT, 'x = clamp(along(t, way), lo - q.x1, hi - q.x1), down', 'x = along(t, way), down'],
  ['without room it stands on the narrow ledge all the same', FIGHT, 'return ends && ends[1] - ends[0] > way + made.half;', 'return ends;'],
  ['whoever falls stays as it came down', FIGHT, 'if (o.gen === n && !o.held) settled(o);', ''],
  ['one shown by itself is drawn for, too', FIGHT, 'if (D.alone) return !stands;', ''],
  ['either of two skins lets them loose', FIGHT, 'winnerOf(D) !== me :', 'false :'],
  ['the duel does not ask', 'engine/fights.js', ' && !ability(f.ultra).barred?.(D, f);', ';', 'tools/skins-giant-duel.test.mjs'],
  ['the ground may go', FIGHT, 'if (!ledge.geom()) throw GONE;', ''],
  ['one goes on without the other', FIGHT, 'if (!B.mine) throw GONE;', ''],
  ['in the middle of a hop', FIGHT, 'if (foe.jump) Object.assign(foe, { y: foe.y - foe.jump, jump: 0, anchor: null });', ''],
  ['its loser stays without its giant', FIGHT, 'if (!landed && !B.mine) throw GONE;', ''],
];
for (const [what, file, from, to, test = T] of faults) {
  if (process.argv[2] && !process.argv[2].split(',').some(k => what.includes(k))) continue;
  const was = readFileSync(file, 'utf8');
  if (was.split(from).length !== 2) { console.log(`?? ${what}: ${was.split(from).length - 1} places`); continue; }
  writeFileSync(file, was.replace(from, to));
  const out = spawnSync(process.execPath, ['--test', test], { encoding: 'utf8', timeout: 240000 }).stdout, i = out.indexOf('failing tests:');
  writeFileSync(file, was);
  console.log(`## ${what}`);
  console.log(i < 0 ? '   NOTHING FAILS' : out.slice(i).split('\n').filter(l => /^✖|AssertionError|Error:/.test(l)).map(l => '   ' + l.slice(0, 260)).join('\n'));
}
