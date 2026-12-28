// Puts one fault at a time into the hand from below, runs the test that is there for it, and says what it answers.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const file = 'engine/abilities/handfrombelow.js', good = readFileSync(file, 'utf8'), tests = 'tools/ultra-hades.test.mjs';
const faults = [
  ['everybody starts at the blow', 'for (const { foe } of spared) foe.held = true;', '', 'whoever it does not get does not start'],
  ['back onto a closed window', 'Object.assign(foe, { anchor: null, moving: home.moving });', 'Object.assign(foe, home);', 'a window that is moved takes'],
  ['no sparks at the fist', 'i < (hole.hand ? 26 : 8)', 'i < 0', 'the grab is the blow'],
  ['the watchers never go down', 'duel.watchHits.set(run, attack); else', '0; else', 'in a friendly or evil duel'],
  ['the watchers go down at once', 'duel.watchHits.delete(run);', '', 'in a friendly or evil duel'],
];
let wrong = 0;
try {
  for (const [said, from, to, name] of faults) for (const bad of [false, true]) {
    if (good.split(from).length !== 2) { console.log(`FAULT ${said}: its line is not there`); wrong++; break; }
    writeFileSync(file, bad ? good.replace(from, () => to) : good);
    const out = spawnSync(process.execPath, ['--test', `--test-name-pattern=${name}`, tests], { encoding: 'utf8' }).stdout;
    const n = key => Number(new RegExp(`^ℹ ${key} (\\d+)`, 'm').exec(out)?.[1]), pass = n('pass'), fail = n('fail'), as = bad ? fail > 0 : !fail && pass > 0;
    wrong += !as;
    console.log(`FAULT ${said}, ${bad ? 'put in' : 'without it'}: ${pass} pass, ${fail} fail${as ? '' : '   <-- NOT AS IT SHOULD BE'}`);
    if (fail) console.log(out.slice(out.lastIndexOf('failing tests:')).split('\n').filter(l => /Error|^\s+[+-] /.test(l)).slice(0, 8).map(l => '      ' + l.slice(0, 220)).join('\n'));
  }
} finally { writeFileSync(file, good); }
process.exitCode = wrong ? 1 : 0;
