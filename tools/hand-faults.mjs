// Puts one fault at a time into the hand from below, runs the test that is there for it, and says what it answers.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const file = 'engine/abilities/handfrombelow.js', good = readFileSync(file, 'utf8'), tests = 'tools/ultra-hades.test.mjs';
const faults = [
  ['the dark halfway up', 'n = 16, high = 0.92 * H / n', 'n = 10, high = 0.48 * H / n', 'the dark comes up over nearly'],
  ['coarse squares', 'Math.ceil(H / 135)', 'Math.round(H / 104)', 'the hand is drawn in fine squares'],
  ['no answer heard', 'if (!strike(foe) || !v.mine)', 'if (!(strike(foe), true) || !v.mine)', 'whoever the fist does not get'],
  ['no answer heard, others', 'if (!strike(foe) || !v.mine)', 'if (!(strike(foe), true) || !v.mine)', 'handfrombelow: asks once for each', 'tools/ultra-missed.test.mjs'],
  ['a mute grab', '      hole.flare = clockNow();\n      slam(me, hole.x, hole.y, hole.hand ? 2 : 1, false, true);\n', '', 'the grab is the blow'],
  ['no hold on it', 'free = duel && hold(duel, foe);', 'free = null;', 'in a friendly or evil duel'],
  ['in its own color', 'v.pale = paled(foe, foe.shape, 1900);', 'v.pale = { off() {}, back() {} };', 'the ground burps and spits'],
  ['upright', 'turn: -hole.away * 2 * Math.PI * k', 'turn: 0.001', 'the ground burps and spits'],
  ['late shadow', 'feels: t > 0.08', 'feels: t > 0.5', 'his foe is in the shadow'],
  ['no pause', 'limb.wrist = DOWN + 0.8 * Math.sin(clockNow() / 24) * (1 - t)', 'limb.wrist = DOWN - 9 * t', 'his foe is in the shadow'],
  ['no sparks', 'hole.runs = 1; scatter(me, hole.x, hole.y, fire.slice(0, 3), 12, 12, 20, 380);', 'hole.runs = 1;', 'sparks where the light arrives'],
  ['left behind', '(home.anchor ? spotPoint(foe, home.anchor) : home)', 'home', 'a window that is moved takes'],
  ['a high leap', 'low = foe.y < 50 * env.S', 'low = false', 'on windows the closing fingers miss the whole leap, even on a shared ledge at 1920'],
  ['through him', 'low: low && !past', 'low', 'near the top of the screen the way out'],
];
let wrong = 0;
try {
  for (const [said, from, to, name, of = tests] of faults) for (const bad of [false, true]) {
    if (good.split(from).length !== 2) { console.log(`FAULT ${said}: its line is not there`); wrong++; break; }
    writeFileSync(file, bad ? good.replace(from, () => to) : good);
    const out = spawnSync(process.execPath, ['--test', `--test-name-pattern=${name}`, of], { encoding: 'utf8' }).stdout;
    const n = key => Number(new RegExp(`^ℹ ${key} (\\d+)`, 'm').exec(out)?.[1]), pass = n('pass'), fail = n('fail'), as = bad ? fail > 0 : !fail && pass > 0;
    wrong += !as;
    console.log(`FAULT ${said}, ${bad ? 'put in' : 'without it'}: ${pass} pass, ${fail} fail${as ? '' : '   <-- NOT AS IT SHOULD BE'}`);
    if (fail) console.log(out.slice(out.lastIndexOf('failing tests:')).split('\n').filter(l => /Error|^\s+[+-] /.test(l)).slice(0, 5).map(l => '      ' + l.slice(0, 220)).join('\n'));
  }
} finally { writeFileSync(file, good); }
process.exitCode = wrong ? 1 : 0;
