// Whether a test sees a part that is missing: that part is taken out of the file, the test is run, and the file is put back.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const PLAYS = 'engine/plays.js', FIGHTS = 'engine/fights.js', SHOW = 'runtime/showme.js', PLAYER = 'runtime/showme-play.js', OWN = 'tools/own-fights.test.mjs', BLOWS = 'tools/fights-blows.test.mjs', LATER = 'tools/showme-later.test.mjs';
const PARTS = [
  ['a pixel or two above or below', PLAYS, '(k.way ? [0] : [0, 1, -1, TOUCHES, -TOUCHES]).some(', '[0].some(', OWN, 'one that hovers is hit'],
  ['only so far it catches up', PLAYS, 'const CATCHES = 3;', 'const CATCHES = 300;', OWN, 'the blow is judged by that picture'],
  ['closer than its body has room', PLAYS, 'left = CATCHES + Math.max(0, inside, ...', 'left = CATCHES + Math.max(0, ...', OWN, 'a picture that reaches less far than its body'],
  ['one that gets out of its way, exactly', PLAYS, '(k.way ? [0] : [0, 1, -1, TOUCHES, -TOUCHES]).some(', '[0, 1, -1, TOUCHES, -TOUCHES].some(', 'tools/own-fights-outside-playing.test.mjs', 'several attacks uses its new attack'],
  ['closer until it touches exactly', PLAYS, '&& (near() || !touches(k))) return;', '&& !touches(k)) return;', 'tools/own-fights-outside-playing.test.mjs', 'uses its new attack regularly'],
  ['shown, though it hits nobody', PLAYER, "&& rests('nothing')) return;", "&& move.drawn) { couldnt(me, 'nothing'); return; }", OWN, 'one that goes over the other one as it is drawn'],
  ['only those for a fight are asked', PLAYS, '(me.design.plays ?? []).filter(({ as }) => as === \'fight\').flatMap(play => {', 'playsOf(me).filter(({ as }) => as === \'fight\').flatMap(play => {', OWN, 'none of a duel’s business'],
  ['each one asked by itself', PLAYS, 'if (!fault(me, play, error)) throw error; return []; }', 'throw error; }', OWN, 'of two for a fight the one that is broken rests'],
  ['a single one keeps its place', PLAYS, ': other.own)) return null;', ': false)) return null;', 'tools/own-fights-outside-playing.test.mjs', 'with one attack uses its new attack'],
  ['a torn picture is whose it is', PLAYS, 'catch { return [Infinity, Infinity]; ', 'catch (error) { throw error; ', OWN, 'a picture of the other one that can’t be drawn'],
  ['a step back', PLAYS, 'from < 0 ? most * (last - now) : 0', '0', OWN, 'too close for a long arm'],
  ['a plain blow’s name keeps them apart', FIGHTS, 'if (ALL_BLOWS.some(m => m.id === move) || movesOf(A)?.some(m => m.id === move && m.blow)) duelBegins(D);', 'if (pickMove(D, A, B, move ?? \'any\').blow) duelBegins(D);', BLOWS, 'with the name of a plain blow'],
  ['a drawn one keeps them apart', PLAYS, 'if (move) duelBegins(D);', '', OWN, 'one up in the air is hit too'],
  ['the picture says whether it touches', PLAYS, 'Object.assign(S, { close: false, at:', 'Object.assign(S, { at:', OWN, 'one up in the air is hit too'],
  ['still for a fight when they stand there', PLAYER, 'move.drawn && playsFor(gA.me.design)?.playOf(gA.me, move.id)?.as !== \'fight\'', 'move.drawn && !playsFor(gA.me.design)?.playOf(gA.me, move.id)', OWN, 'for now and then by the time the two stand there'],
  ['still for a fight when all has come', SHOW, 'if (roleOf(me, key) !== role) return false;', '', LATER, 'while it loads, '],
];
for (const [what, file, from, to, tests, test] of PARTS) {
  const whole = readFileSync(file, 'utf8');
  if (whole.split(from).length !== 2) { console.log('@without', what, 'NOT FOUND'); continue; }
  try {
    for (const [how, text] of [['with', whole], ['without', whole.replace(from, () => to)]]) {
      writeFileSync(file, text);
      const { stdout } = spawnSync(process.execPath, ['--test', '--test-reporter=tap', `--test-name-pattern=${test}`, tests], { encoding: 'utf8', timeout: 180000 });
      const ran = (stdout.match(/^# (pass|fail) \d+/gm) ?? []).join(' '), red = Number(ran.match(/fail (\d+)/)?.[1] ?? NaN);
      console.log('@without', what, how, ran, (how === 'with' ? red === 0 && !/pass 0/.test(ran) : red > 0) ? 'AS IT SHOULD' : 'NOT AS IT SHOULD', (stdout.match(/error: .*/g) ?? []).slice(0, 2).join(' | ').slice(0, 300));
    }
  } finally { writeFileSync(file, whole); }
}
