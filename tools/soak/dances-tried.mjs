// Each new part taken out again, one at a time: which tests say so. And what an app from before dances does with them.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const root = process.cwd(), only = [];
const OUT = [
  ['file: no limit of 8 s', 'engine/own-file.js', "return round <= LONGEST.dance ? {} : null;", 'return {};', ['own-file', 'own-file-outside']],
  ['file: 8 s is 20 s', 'engine/play-moments.js', 'dance: 8000', 'dance: 20000', ['own-file', 'design-check']],
  ['check: one dance', 'engine/design-check.js', '(isSwitched(as) ? 12 : 1)', "(as === 'idle' ? 12 : 1)", ['design-check', 'made-plays']],
  ['source: picks as before', 'engine/made-source.js', '...SWITCHED])]', "'idle'])]", ['made-plays']],
  ['player: picks as before', 'engine/made-file.js', 'for (const as of SWITCHED)', "for (const as of ['idle'])", ['player-paint']],
  ['pick: takes the place of the other', 'maker/source.js', "if (!isSwitched(as)) return { ...picks, [as]: id };", "if (as !== 'idle') return { ...picks, [as]: id };", ['made-plays']],
  ['taken off: only now and then', 'maker/source.js', "if (!isSwitched(as)) return value === id ? [] : [[as, value]];", "if (as !== 'idle') return value === id ? [] : [[as, value]];", ['made-plays']],
  ['taken off: an empty list stays', 'maker/source.js', '!taken || !ready.length', '!taken', ['made-plays']],
  ['laid in: not at all', 'runtime/own.js', 'switched = SWITCHED.flatMap', "switched = ['idle'].flatMap", ['own-play', 'dances']],
  ['settings: asks for a pick', 'runtime/follow-own.js', "isSwitched(play.as) ? does", "play.as === 'idle' ? does", ['own-plays-kept', 'own-plays-from-outside']],
  ['runs: no moves.dance', 'engine/plays.js', 'for (const as of SWITCHED) {', "for (const as of ['idle']) {", ['plays', 'own-play', 'dances']],
  ['called as now and then it plays', 'engine/plays.js', "if (play?.as !== 'idle') return;", 'if (!play) return;', ['plays', 'dances']],
  ['name: not found', 'engine/play-pictures.js', 'isSwitched(play.as) &&', "play.as === 'idle' &&", ['plays', 'dances', 'own-plays-kept']],
  ['catalog: no switch', 'engine/catalog.js', "...ownDance(design)].map", '].map', ['plays', 'dances']],
  ['Show me lists it', 'runtime/showme.js', "if (ownDance(me.design).includes(a.id)) continue;", '', ['dances']],
  ['guard: none for a dance', 'runtime/own-guard.js', "safely(me, play, () => its.frame(me, beat), false)", 'its.frame(me, beat)', ['dances-guard']],
  ['ours: a switch is a pick', 'maker/own-animations.js', "(isSwitched(play.as) ? switchOf", "(play.as === 'idle' ? switchOf", ['own-animations']],
  ['begins: not for a dance', 'engine/beginnings.js', "hop: { as: ['idle', 'dance']", "hop: { as: ['idle']", ['beginnings']],
];
for (const [what, path, from, to, tests] of OUT) {
  if (only.length && !only.some(word => what.startsWith(word))) continue;
  const file = join(root, path), was = readFileSync(file, 'utf8');
  if (was.split(from).length !== 2) { console.log(`?? ${what}: that line is there ${was.split(from).length - 1} times`); continue; }
  writeFileSync(file, was.replace(from, () => to));
  try {
    for (const test of tests) {
      let out;
      try { out = execFileSync('node', ['--test', '--test-concurrency=1', '--test-timeout=60000', `tools/${test}.test.mjs`], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 90000, maxBuffer: 1 << 28 }); } catch (error) { out = `${error.stdout}`; }
      const red = out.slice(out.indexOf('failing tests:') + 1 || out.length).split('\n').filter(line => /^✖ (?!failing)/.test(line)), says = out.slice(out.indexOf('failing tests:') + 1 || out.length).split('\n').filter(line => /^  \S*Error/.test(line));
      console.log(`${red.length ? 'RED  ' : 'green'} ${what} | ${test}: ${red.length} ${red.slice(0, 3).map((line, i) => `${line.slice(0, 110)} -> ${(says[i] ?? '').trim().slice(0, 130)}`).join(' ; ')}`);
    }
  } finally { writeFileSync(file, was); }
}

execFileSync('git', ['fetch', '--quiet', '--depth=1', 'origin', process.argv[2]], { stdio: 'inherit' });
execFileSync('node', ['--test', 'tools/dances.test.mjs', 'tools/dances-guard.test.mjs'], { stdio: 'inherit', env: { ...process.env, BEFORE_DANCES: process.argv[2] } });
