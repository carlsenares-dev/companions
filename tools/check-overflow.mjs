import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
const move = 'engine/abilities/overflow.js';
const source = readFileSync(move);
console.log('Overflow source',source.length,'gzip',gzipSync(source).length);
for (const [test, before, after, file = move] of [
  ['ninth bit', 'strike.claim?.(foe);', 'void 0;'],
  ['ninth bit', 'caught = strike(foe);', 'caught = strike(foe); strike(foe);'],
  ['ninth bit', '.32 - .08', '.88 - .18'],
  ['ninth bit', 'foe.y = byte.y - w.lift', 'foe.jump = w.lift; foe.y = byte.y'],
  ['one strike each', '(struck && !caught)', 'false'],
  ['against an evil opponent', 'sit: !foe.evil', 'sit: true'],
  ['spectator struck', 'fighterOf(D, me)?.heldBy) await inGrip', 'fighterOf(D, me).heldBy) await inGrip', 'engine/fights.js'],
  ['opens the guard', 'thrown: true', 'thrown: false'],
  ['opens the guard', 'if (!cut && D.friendly && h.move.thrown && U.struck.has(loser)) await lies(D, loser);', '', 'engine/fight-help.js'],
  ['ares comes down.*run', 'foe.anchor = foe.moving ? null : landing;', ''],
  ['opens the guard', 'f.thrown && f.down ?', 'false ?', 'engine/fight-help.js'],
]) {
  const saved = readFileSync(file, 'utf8');
  if (!saved.includes(before)) throw new Error(before);
  try {
    writeFileSync(file,saved.replace(before,after));
    const r = spawnSync(process.execPath,['--test','--test-name-pattern='+test,'tools/duo-bit-byte.test.mjs'],{encoding:'utf8'});
    console.log(test,before, r.status, r.stdout.split('failing tests:').at(-1).slice(0,600),r.stderr.slice(0,200));
    if (r.status !== 1 || !r.stdout.includes('AssertionError')) process.exitCode = 1;
  } finally { writeFileSync(file,saved); }
}
