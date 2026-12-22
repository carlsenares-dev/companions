// Moves cut short at moments that once went wrong: each of these left something behind or threw an error, mostly
// because a script for two waited for one of them and then went on with the other, who had left meanwhile.
// (tools/soak/interrupt.mjs looks for more of them, at random.)
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, trial } from './soak/interrupt.mjs';

const E = await open();
await E.loadAbilities(E.designs);

// Who, its move, how it's cut short and when (ms into the move), the seed and who is there.
const CASES = [
  ['elf', 'far', 'window', [730, 1480], 2, 'its window closes under the pogo stick', ['santa', 'clawd', 'duck']],
  ['chicken', 'fight.duel', 'friendwin', [8490], 1, 'it is stopped while the other flies'],
  ['robot', 'bitride', 'window', [1060], 5, 'Bit loses its place as the robot comes over', ['bit', 'clawd', 'duck']],
  ['glyph', 'dotbit', 'clicked', [840, 3950, 4000, 4050], 1, 'it is called away before Bit is there, and as Bit looks at it', ['bit', 'clawd', 'duck']],
  ['glyph', 'dotbit', 'friendwin', [4910, 7870], 5, 'the window goes while it stands on Bit', ['bit', 'clawd', 'duck']],
  ['byte', 'ninthbit', 'window', [550], 5, 'the window goes before Bit is there', ['bit', 'clawd', 'duck']],
  ['android', 'highfive', 'clicked', [1680], 2, 'it is called away before Tux is there', ['tux', 'clawd', 'duck']],
  ['persephone', 'gatherflowers', 'friend', [600, 1200, 1800], 1, 'Hades is picked up as she comes over', ['hades', 'clawd', 'duck']],
  ['hannah', 'leadtohoney', 'window', [7290], 5, 'the window goes as she leaps onto the stump'],
  ['hannah', 'leadtohoney', 'window', [9100, 9250, 9400], 5, 'the window goes as she hops off it again, alone', []],
  ['hannah', 'leadtohoney', 'clicked', [13320], 5, 'she is called away while the friend eats', ['bee', 'clawd', 'duck']],
  ['baku', 'dreameat', 'picked', [230], 5, 'it is picked up while the friend yawns'],
  ['tardigrade', 'hitchhike', 'clicked', [1070], 5, 'it is called away before its lift is there'],
  ['cursor', 'clickfriend', 'window', [310], 5, 'the friend falls before it is clicked'],
  ['capybara', 'company', 'friendwin', [8100, 8200], 5, 'the window goes as its friends climb down'],
  ['cupid', 'lovematch', 'friendclicked', [1000, 2500], 5, 'one of the two he brings together is called away', ['ares', 'aphrodite', 'duck']],
  ['cerberus', 'nap', 'window', [2970], 1, 'one head on watch'],
  ['persephone', 'nap', 'picked', [12330], 1, 'asleep in the bud'],
  ['yoyo', 'nap', 'window', [2990], 1, 'on its string'],
  ['hermit-crab', 'nap', 'picked', [620], 2, 'before its light is out'],
];
const REMEMBERS = /^robot\.swapParts: /;       // (its battery and wheel, after any move)

// One screen at a time: a rejection nobody handles ends its test at once, with its screen still there.
let last = Promise.resolve();
const next = play => { const now = last.then(play); last = now.catch(() => {}); return now; };
for (const [id, key, kind, at, seed, what, company = ['clawd', 'duck']] of CASES) {
  test(`${id}, ${key}, ${kind}: ${what}`, async () => {
    for (const ms of at) {
      const got = await next(() => trial(E, id, key, { kind, when: 1, length: ms, company, seed }));
      assert.equal(got.tested, true, got.note);
      assert.deepEqual([got.left.filter(f => !REMEMBERS.test(f)), got.errors], [[], []], `at ${ms} ms`);
    }
  });
}
