// Puts one fault after the other into the giant's fight and says what the tests make of it.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const FIGHT = 'engine/abilities/playergiantfight.js', BODY = 'engine/abilities/playergiantbody.js', T = 'tools/skins-giant.test.mjs';
const DUEL = 'tools/skins-giant-duel.test.mjs';
const faults = [
  ['who was struck is struck again when the ground goes', FIGHT, 'if (due.delete(o)) { its(o);', 'if (due.has(o)) { its(o);'],
  ['the legs of whoever ran stay as they were', FIGHT, 'if (p.stride === F.stride) p.stride = 0;', ''],
  ['nobody left: what lands then is seen as long as ever', BODY, 'b.until && SHORT', 'undefined'],
  ['the last blow strikes nobody', FIGHT, 'if (due.delete(o)) { its(o);', 'if (due.delete(o) && o !== foe) { its(o);'],
  ['the giant stays when it is cut short', FIGHT, 'M.giant?.letGo(); if', 'if'],
  ['its builder stays up there when it is cut short', FIGHT, 'me.y -= me.jump; settled(me); if (me !== owner) falls(me, duel);', ''],
  ['somebody in a hand is moved on', FIGHT, 'foe.gen === gen && !foe.held &&', 'cast.includes(foe) &&'],
  ['the giant is late by a tenth of a radian', FIGHT, "['arm' + N]: Math.max(0, P['arm' + N])", "['arm' + N]: Math.max(0, P['arm' + N] - 0.1)"],
  ['no room behind it', FIGHT, 'BEHIND = 10', 'BEHIND = -6'],
  ['it hops as high as it likes', FIGHT, '/ u - tall - 6, 4, 24)', '/ u - tall + 60, 4, 60)'],
  ['larger than there is room for', FIGHT, 'Math.min(me.s, Math.floor((above(ledge) - highOf(me, made, 0) - 4 * me.s) / made.tall));', 'me.s;'],
  ['behind a window', FIGHT, ' && all.every(x => visibleOn(ledge, clamp(x, 1, env.W - 1), y, me.s));', ';'],
  ['two giants closer together', FIGHT, 'APART = 21', 'APART = 2'],
  ['the last blow from too near', FIGHT, '[LAST, 21, late]', '[LAST, 40, late]'],
  ['the arm stays on', BODY, 'parts.splice(parts.indexOf(p), 1);', ''],
  ['the first of the two always wins', FIGHT, '< 0.5 ? 0 : 1]', '< 2 ? 0 : 1]'],
  ['the draw looks at the duel', FIGHT, 'hash(Math.floor(clockNow()), ...D', 'hash(D.calm ?? 0, Math.floor(clockNow()), ...D'],
  ['a last stand as often as the others', 'engine/plans.js', ', stands: 0.1,', ',', DUEL],
  ['nobody asks how often', 'engine/fights.js', '(stats.stands ?? 0.35)', '0.35', DUEL],
  ['somebody else is not seen when the place is chosen', FIGHT, 'covers = others.filter(o => o[1] > from && o[0] < to).length', 'covers = 0'],
  ['over somebody else also in a duel', FIGHT, '(shown ? Infinity : 1)', 'Infinity'],
  ['only its feet have to be where nothing passes under it', FIGHT, 'Math.max(first, l - out[0]), Math.min(last, r + out[1])', 'Math.min(...xs), Math.max(...xs)'],
  ['all but its arms', FIGHT, 'Math.max(first, l - out[0]), Math.min(last, r + out[1])', 'from, to'],
  ['without room it stands on the narrow ledge all the same', FIGHT, 'return ends && ends[1] - ends[0] > way + made.half;', 'return ends;'],
  ['no room any more, and a small giant all the same', FIGHT, '|| (shown && (roomFor', '|| (true && (roomFor'],
  ['one shown by itself is drawn for, too', FIGHT, 'if (D.alone) return !stands;', ''],
  ['either of two skins lets them loose', FIGHT, 'winnerOf(D) !== me :', 'false :'],
  ['the duel does not ask', 'engine/fights.js', ' && !ability(f.ultra).barred?.(D, f);', ';', DUEL],
  ['too narrow now, and it goes on', FIGHT, 'if (!fits(S)) throw GONE;', 'if (!S.ledge.geom()) throw GONE;'],
  ['the ground may go', FIGHT, 'if (!fits(S)) throw GONE;', ''],
  ['one goes on without the other', FIGHT, '    if (!B.mine) throw GONE;', ''],
  ['in the middle of a hop', FIGHT, 'if (foe.jump) Object.assign(foe, { y: foe.y - foe.jump, jump: 0, anchor: null });', ''],
  ['its loser stays without its giant', FIGHT, 'if (!landed && !B.mine) throw GONE;', ''],
  ['nobody left: what is in the air stays there', BODY, '    leftAlone(now);\n', ''],
  ['nobody left: the feathers take their time', FIGHT, 'cast.length ? Infinity : prop.ends ??= now + 400', 'Infinity'],
  ['two falls of one', FIGHT, 'if (duel?.fighters.includes(o)) return;', 'if (duelOn()?.fighters.includes(o)) return;', DUEL],
  ['seen to be struck without being asked', FIGHT, '?? o.x, hit = strike(foe);', '?? o.x, hit = (strike(foe), true);'],
  ['not struck, and it stays in the fist', FIGHT, '} else F.opens(t);', '}'],
  ['two: thrown without being struck', FIGHT, 'if (!hit) throw SAVED;', ''],
  ['two: down before it has landed', FIGHT, 'B.frees = keeps(foe, me, duel);', '', DUEL],
  ['cushions follow whoever does something else', BODY, 'o = b.its(b.o);', 'o = cast.includes(b.o) && b.o;'],
  ['the window goes: cushions for whoever does something else', FIGHT, 'giant.fling(o, 260, 5, from, strike.its);', 'giant.fling(o, 260, 5, from, q => q);'],
  ['the giant below the floor', FIGHT, 'lives: [360, 680], aboveFloor: true }', 'lives: [360, 680] }'],
  ['cracks below the floor', FIGHT, "{ kind: 'crash', owner: me, aboveFloor: true,", "{ kind: 'crash', owner: me,"],
  ['the trail below the floor', FIGHT, 'layer: -1, aboveFloor: true,', 'layer: -1,'],
  ['a wide hat is forgotten', FIGHT, 'return known.get(marks);', 'return 92;'],
  ['small: it leans out of a narrow screen', FIGHT, 'wideL - 2 * me.s)', '0)'],
  ['small: only its width is asked for', FIGHT, ' && above(ledge) >= high;', ';'],
  ['small: cushions follow whoever was struck', FIGHT, 'o.gen === q.gen) q.at', '(q.took || o.gen === q.gen)) q.at'],
  ['small: its feet are put together whoever moves them', FIGHT, 'if (p.stride === F.stride) p.stride = 0;', 'p.stride = 0;'],
  ['the joke in a duel', 'engine/abilities/playergiant.js', '  async idle(g) {', '  async ultra() {},\n  async idle(g) {', 'tools/playergiant.test.mjs'],
];
// (One part of so many, 1,3, or those with one of these words.)
const [part, of] = /^\d+,\d+$/.test(process.argv[2] ?? '') ? process.argv[2].split(',').map(Number) : [];
for (const [i, [what, file, from, to, test = T]] of faults.entries()) {
  if (of ? i % of !== part - 1 : process.argv[2] && !process.argv[2].split(',').some(k => what.includes(k))) continue;
  const was = readFileSync(file, 'utf8');
  if (was.split(from).length !== 2) { console.log(`?? ${what}: ${was.split(from).length - 1} places`); continue; }
  writeFileSync(file, was.replace(from, to));
  const out = spawnSync(process.execPath, ['--test', test], { encoding: 'utf8', timeout: 240000 }).stdout, at = out.indexOf('failing tests:');
  writeFileSync(file, was);
  console.log(`## ${what}`);
  console.log(at < 0 ? '   NOTHING FAILS' : out.slice(at).split('\n').filter(l => /^✖|AssertionError|Error:/.test(l)).map(l => '   ' + l.slice(0, 260)).join('\n'));
}
