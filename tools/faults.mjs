// Each thing the player skins have with them in a duel taken out once, by itself: then the tests of it have to fail.
//   node tools/faults.mjs [words of the ones to try, comma separated; or 0-20: these numbers]
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const A = 'engine/abilities/', FAULTS = [
  ['nothing taken out', A + 'playerextras.js', '', ''],
  ['armor is drawn more often', A + 'playerextras.js', "roll < 1 / 3 ? 'armor'", "roll < 0.4 ? 'armor'"],
  ['the armor stays on after the duel', A + 'playersuit.js', 'if (mine) dropSuit(me, mine, !putSince(D.raw.get(me)));', ''],
  ['its own armor stays on without a piece', A + 'playerarmor.js', 'if (me.over && q.gone.length === set.pieces.length)', 'if (false)'],
  ['a duel takes off what somebody has chosen', A + 'playerarmor.js', 'if (me.over !== its) return;', ''],
  ['the armor takes its time', A + 'playersuit.js', 'putOn(paced(g, PACE[set.id])', 'putOn(paced(g, 0.3)'],
  ['nobody looks at the armor', A + 'playerextras.js', 'await other(g.me)?.bowed?.(g);', ''],
  ['a second cup after a spilt one', A + 'playerdrink.js', "if (!drunk) { state = 'over'; tell.spilt = true; }", "if (!drunk) { state = 'waits'; tell.spilt = true; }"],
  ['the cup is gone instead of falling', A + 'playerdrink.js', 'if (me.alpha >= 0.5 && !putSince(', 'if (me.alpha > 5 && !putSince('],
  ['it stays quick', A + 'playerdrink.js', 'f.pace = 1; f.quick *= PACE;', ''],
  ['the pace changes in the middle of a move', A + 'playerdrink.js', 'f.pace = 1; f.quick *= PACE;', 'f.pace = 1; f.quick *= PACE; if (f.act) f.act.tempo = 1;'],
  ['quick takes as long as ever', 'engine/fights.js', 'cut: false, tempo: f.pace }', 'cut: false, tempo: 1 }'],
  ['it goes on jumping high', A + 'playerdrink.js', 'delete me.leap;', ''],
  ['high also with no sky over it', A + 'playerdrink.js', '> SKY ? LEAP : 1', '> -1e9 ? LEAP : 1'],
  ['its body shows while it is unseen', 'engine/companion.js', 'me.veil?.(rig, now) ?? drawing.layers', 'drawing.layers'],
  ['the other one sees it all the same', A + 'playerextras.js', 'D.sees = me => other(me)?.ghost?.();', 'D.sees = () => undefined;'],
  ['a hit does not end it', A + 'playerunseen.js', 'if (S?.connected || struck?.connected || f.hurt || ', 'if ('],
  ['time does not end it', A + 'playerunseen.js', 'if (now > until && (!S || now > until + LATE))', 'if (now > until + 60000)'],
  ['a big attack does not end it', 'engine/fights.js', '  D.undo?.(true);\n', ''],
  ['weapons in its hands while it is unseen', A + 'playerunseen.js', 'Object.assign(kit, { fits: () => false, may: () => false, guards: () => false });', ''],
  ['the drink also with armor on', A + 'playerdrink.js', "if (kind === 'unseen' && armored(me)) { state = 'over'; return null; }", ''],
  ['the charm does not break', 'engine/fights.js', ' && !D.saves?.(B, S);', ';'],
  ['the charm breaks again and again', A + 'playercharm.js', "if (state !== 'worn') return false;", ''],
  ['a big attack goes past the charm', 'engine/fights.js', ' || D.saves?.(foe))', ')'],
  ['it is put on its feet in the middle of a big attack', A + 'playercharm.js', "if (state === 'struck' && !U?.on) {", "if (state === 'struck') {"],
  ['the other one stays where it is', A + 'playercharm.js', 'return stare > clockNow() && D.support', 'return stare > Infinity && D.support'],
  ['the charm hangs there after the duel', A + 'playercharm.js', 'if (props.delete(cord) && ', 'if (props.has(cord) && '],
  ['nothing is put back at the end', 'engine/fights.js', 'finally { D.undo?.(); }', 'finally { }'],
  ['the mace is only half a mace while it jumps high', A + 'playerdrink.js', '{ ...m, duel: 3 * m.duel }', 'Object.create(m, { duel: { value: 3 * m.duel } })'],
  ['the first go is its own once the charm is broken', A + 'playercharm.js', 'o.next = Math.min(o.next, now + 250);', 'f.next = now;'],
  ['a blow on its way goes after it', A + 'playerdrink.js', "state === 'sips' ? last?.ghost : undefined", 'undefined'],
  ['cushions in the hands of nobody', A + 'playerunseen.js', "T.way === 'block' || ", ''],
  ['the cup falls where it was put', A + 'playerdrink.js', ' && !putSince(g)', ''],
  ['pieces of one that is gone', A + 'playerdressing.js', 'if (me.over && !putSince(g))', 'if (me.over)'],
  ['the gold goes where it was put', A + 'playercharm.js', 'const seen = lastSeen(me),', 'const seen = () => ({ here: true, x: me.x, y: me.y, jump: me.jump, alpha: me.alpha }),'],
  ['the armor keeps hold of the duel', A + 'playerarmor.js', 'q.duel = new WeakRef(duel);', 'q.duel = { deref: () => duel };'],
  ['the armor remembers what it lost', A + 'playerarmor.js', '  me.over = null;\n  lost.delete(me);\n', '  me.over = null;\n'],
  ['a charm although the other one is beaten', A + 'playerextras.js', 'D.fighters.every(q => D.f.get(q).hp > 0) && ', ''],
  ['the time runs out under the charm', A + 'playercharm.js', 'off = true; D.endAt += OFF;', ''],
  ['the duel never ends once a charm is broken', A + 'playercharm.js', 'if (off) D.endAt = Math.max(D.endAt - OFF, clockNow());', ''],
  ['pieces of all of it where it was put', A + 'playersuit.js', '!putSince(D.raw.get(me))', 'true'],
  ['back from where it was put', 'engine/fights.js', 'me.alpha < 0.5 || putSince(D.raw.get(me))) return;', 'me.alpha < 0.5) return;'],
  ['itself again only with the next picture', A + 'playerextras.js', 'for (const g of D.raw.values()) g.waiting?.add(D.undo);', ''],
  ['out of the top of the screen', A + 'playerleap.js', ' && me.y - rise(foe, up) - tall(me) > 0', ''],
  ['a leap out of the top of the screen', A + 'playerunseen.js', " || (T.way === 'over' && !clearOver(me, foe, room, OVER))", ''],
  ['the clock stays off after two charms', A + 'playercharm.js', 'const waits = () => { off = true; D.endAt += OFF; }, goesOn = () => { if (off) D.endAt = Math.max(D.endAt - OFF, clockNow()); off = false; };', 'let ends = null; const waits = () => { ends ??= D.endAt; D.endAt = Infinity; }, goesOn = () => { if (ends !== null) D.endAt = Math.max(ends, clockNow()); ends = null; };'],
  ['armor chosen anew has the old pieces missing', A + 'playerarmor.js', ' || q.dressed !== me.dressed', ''],
  ['armor chosen anew falls to pieces at once', A + 'playerarmor.js', 'hits: f ? f.max - f.hp : 0', 'hits: 0'],
  ['under a low sky it stays where it was seen', A + 'playerunseen.js', 'hides = !done && !behind();', ''],
  ['the mace goes by what is true up there', A + 'playermace.js', 'PEAK * held.leap', 'PEAK * (me.leap ?? 1)'],
];
let missed = 0;
const [, , words] = process.argv, [, from1, to1] = /^(\d+)-(\d+)$/.exec(words ?? '') ?? [];
for (const [name, file, from, to] of FAULTS.filter(([name], n) => !words || (from1 ? n >= +from1 && n < +to1 : words.split(',').some(word => name.includes(word))))) {
  const was = readFileSync(file, 'utf8');
  if (from && was.split(from).length !== 2) { console.log(`?? ${name}: not to be found`); missed++; continue; }
  writeFileSync(file, from ? was.replace(from, () => to) : was);
  const { stdout } = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'tools/skins-extras.test.mjs'], { encoding: 'utf8', maxBuffer: 1 << 28, timeout: 300000 });
  writeFileSync(file, was);
  const red = stdout.split('\n').filter(l => l.startsWith('not ok')).map(l => l.replace(/^not ok \d+ - /, '').slice(0, 90));
  if (!from !== !red.length) missed++;
  console.log(`${red.length ? 'fails' : 'PASSES'}: ${name}: ${red.join(' | ')}`);
}
process.exitCode = missed ? 1 : 0;
