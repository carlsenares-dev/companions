// Breaks one rule at a time in a copy of the tree and says whether its test fails.   node red.mjs <from> <to>
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
const DIR = process.cwd();
const H = 'engine/weather/hits.js', R = 'engine/weather/reactions.js', B = 'engine/weather/bury.js';
const M = [
  ['away from the ball', H, 'Math.sign(Math.abs(vx) >', '-Math.sign(Math.abs(vx) >', 'a small one from the|a middle one from the'],
  ['small or middle by its size', H, 'const size = ball.r * env.S / me.s;', 'const size = ball.r;', 'from which size on'],
  ['from above', H, 'Math.abs(vx) > aslant * Math.hypot(vx, vy) ? vx : me.x - x', 'vx', 'comes from above'],
  ['four seconds', H, 'clockNow() - mark.at < again', 'clockNow() - mark.at < again - 60', 'for four seconds'],
  ['four seconds, not less', H, 'clockNow() - mark.at < again', 'clockNow() - mark.at < again + 60', 'for four seconds'],
  ['through who is held', H, ': hittable(me); };', ': (hittable(me), "yes"); };', 'in the hand'],
  ['busy goes on', H, "if (how === 'yes') takes", 'if (true) takes', 'in a game|host of a party|dancing|is not asked'],
  ['one in three wakes', H, 'if (chance(wakes)) me.wakeRequest = true; return;', 'me.wakeRequest = true; return;', 'asleep: from a small'],
  ['asleep, small: sleeps on', H, 'if (me.sleeping && !hard)', 'if (false)', 'asleep: from a small|asleep and hanging'],
  ['small in the air: its way goes on', H, 'if (flies(me) && !hard) return;', '', 'falling: a small'],
  ['a hop is no flight', H, 'const HOP = 4;', 'const HOP = 1;', 'high up in a jump'],
  ['Still only flinches', H, '(loose || !keepsStill(me))', 'true', 'at Still it only flinches'],
  ['Still asleep and falling', H, '(loose || !keepsStill(me))', '!keepsStill(me)', 'a middle one wakes it|at Still and falling'],
  ['hanging swings', H, 'hangs(me) ? swings : flinches', 'hangs(me) ? bowled : flinches', 'hanging: a small one'],
  ['hanging, middle', R, "if (hangs(me)) await turnDown(g, dir, lets);", 'if (hangs(me)) return swings(g, it);', 'hanging: a middle one'],
  ['ducks from the third on', H, 'mark.times.length >= many', 'mark.times.length > many', 'after the third'],
  ['within a minute', H, 'mark.times.filter(then => now - then < within)', 'mark.times', 'three hits in more'],
  ['ducking: through', H, 'mark && (mark.ducks || ', 'mark && (', 'after the third'],
  ['ducking picked up: over', H, 'restore() { mark.ducks = false; }', 'restore() {}', 'ducking and picked up'],
  ['ducks for 20 s', 'engine/weather/snow.js', 'ducks: 20 * SECOND', 'ducks: 15 * SECOND', 'after the third|the numbers'],
  ['hides from one that flies over', H, 'if (mark.ducks) mark.over = now;', '', 'after the third'],
  ['counted anew', H, 'begin() { mark.times = [];', 'begin() {', 'after the third'],
  ['ten units from the edge', R, '> edge * env.S', '> (edge - 1) * env.S', 'units from the'],
  ['not further', R, '> edge * env.S', '> (edge + 1) * env.S', 'units from the'],
  ['only on that side', R, "end = dir > 0 ? q?.x2 : q?.x1;", "end = dir > 0 ? q?.x1 : q?.x2;", 'units from the|next to one end'],
  ['never off the floor', R, 'base === FLOOR || ', '', 'where the floor|a host can make'],
  ['never off the screen', R, 'x < wide || x > env.W - wide ? null : x', 'x', 'where the floor'],
  ['held still: no turning', R, 'if (still) await wait(jolt, g);', 'if (false) ;', 'host holds everybody'],
  ['held still: not bowled over', R, 'if (still) return flinches(g, it);', '', 'host holds everybody'],
  ['the system setting', R, "import { FLOOR }", "globalThis.matchMedia ??= () => ({}); const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;\nimport { FLOOR }", 'host holds everybody', s => s.replaceAll('still = idleIsHeld()', 'still = idleIsHeld() || calm()')],
  ['specks for two seconds', 'engine/weather/snow.js', 'sticks: 2 * SECOND', 'sticks: 1 * SECOND', 'the snow sticks'],
  ['specks on the body', H, 'const left = q[0] * s,', 'const left = (q[0] + 3) * s,', 'the snow sticks'],
  ['specks leave with it', H, 'cast().includes(me) && ', '', 'taken off the screen'],
  ['ten units bury', B, '>= enough', '> enough + 0.5', '10 units at once'],
  ['9.9 do not', B, '>= enough', '>= enough - 0.5', '9.9 units at once'],
  ['within half a second', B, '.filter(({ at }) => now - at < within)', '', 'the units count for'],
  ['a lump counts once', B, 'for (const one of caught) chunks.splice(chunks.indexOf(one), 1);', '', 'each lump counts once|units at once'],
  ['the first it meets', B, 'end = Math.min(to, b.b, first?.y ?? Infinity)', 'end = Math.min(to, b.b)', 'each lump counts once|falling past two'],
  ['who stands in the snow', B, ' || amid.includes(me)', '', 'who stands in the snow'],
  ['the ball first', H, '(mark.ducks || clockNow() - mark.at < again)', '(mark.ducks)', 'a ball and enough snow'],
  ['who hangs or flies is not buried', B, "if (!stands(me)) return;", '', 'hanging by its feet'],
  ['held: falls through', B, " && hits.open(me) !== 'no'", "", 'busy with others'],
  ['only its eyes move', B, "Object.assign(p, { eyes: 'closed', pace: 0 });\n  me.steady = true;", "p.eyes = 'closed'; me.bob = 2;", '10 units at once'],
  ['up to its eyes', B, 'Math.floor(eyeLine(me) * me.s / env.S)', '2', '10 units at once'],
  ['its snow lies there', B, 'return [...landed, ...caught.map(({ lump }) => lump)];', 'return landed;', 'units at once'],
];
const [from = 0, to = M.length] = process.argv.slice(2).map(Number);
for (const [name, file, a, b, tests, more] of M.slice(from, to)) {
  const path = `${DIR}/${file}`, was = fs.readFileSync(path, 'utf8');
  if (was.split(a).length !== 2) { console.log(`?? ${name}: found ${was.split(a).length - 1} times`); continue; }
  let s = was.replace(a, () => b); if (more) s = more(s);
  fs.writeFileSync(path, s);
  const r = spawnSync(process.execPath, ['--test', '--test-name-pattern', tests, 'tools/weather-hits.test.mjs'], { cwd: DIR, encoding: 'utf8', timeout: 60000 });
  fs.writeFileSync(path, was);
  const failed = [...new Set([...r.stdout.matchAll(/^✖ (.*?) \(/gm)].map(m => m[1]))], passed = [...r.stdout.matchAll(/^✔ /gm)].length;
  const why = (r.stdout.match(/^ {2}(\w*Error.*)$/m) ?? [])[1];
  console.log(`${failed.length ? 'red  ' : 'GREEN'} ${name}: ${failed.join(' | ').slice(0, 160)} (${passed} others pass) ${why?.slice(0, 90) ?? ''}`);
}
