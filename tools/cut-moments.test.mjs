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
  ['elf', 'far', 'window', [730, 1480], 3, 'its window closes under the pogo stick', ['santa', 'clawd', 'duck']],
  ['chicken', 'fight.duel', 'friendwin', [6540, 6650], 1, 'it is stopped while the other flies'],
  ['ares', 'fight.ultra', 'picked', [700, 2500, 5200, 7000, 9500], 1, 'he is picked up as he bows, up in his storm and as he helps the other up'],
  ['ares', 'fight.ultra', 'window', [700, 3500, 5600, 8000, 9500], 1, 'the window goes under both of them'],
  ['ares', 'fight.ultra', 'clicked', [1500, 4500, 8300, 10500], 1, 'he is called away from it'],
  ['ares', 'fight.ultra', 'removed', [2500, 5600, 9500], 1, 'he is taken off while the other is in awe, or down'],
  ['ares', 'fight.ultra', 'partner', [2500, 5600, 9500], 1, 'the other is taken off as it is struck, and before it is helped up'],
  ['ares', 'fight.ultra', 'friend', [2500, 5600, 7000, 10500], 1, 'the other is picked up, also while it sits there'],
  ['ares', 'fight.ultra', 'friendclicked', [3500, 6500, 8800], 1, 'the other is called away, also while it sits there'],
  ['poseidon', 'fight.ultra', 'picked', [700, 2500, 4800, 6300, 7200, 9500], 1, 'he is picked up as he bows, as the wave stands there, as it runs and as he helps the other up'],
  ['poseidon', 'fight.ultra', 'window', [700, 3500, 5600, 6400, 8000, 9500], 1, 'the window goes under both of them'],
  ['poseidon', 'fight.ultra', 'removed', [2500, 5600, 6600, 9500], 1, 'he is taken off, and the sea with him'],
  ['poseidon', 'fight.ultra', 'partner', [2500, 6100, 9500], 1, 'the other is taken off as the horses come'],
  ['poseidon', 'fight.ultra', 'friend', [2500, 5900, 6300, 7000, 10500], 1, 'the other is picked up, also in the middle of the wave'],
  ['zeus', 'fight.ultra', 'picked', [900, 2700, 4600, 6300, 7400, 9500], 1, 'he is picked up as he bows, as the sky cracks and is open, and as his thunderbolt drops'],
  ['zeus', 'fight.ultra', 'window', [900, 3500, 6300, 8300, 9500], 1, 'the window goes under both of them'],
  ['zeus', 'fight.ultra', 'removed', [2500, 6300, 9500], 1, 'he is taken off while the other is in awe, or down'],
  ['zeus', 'fight.ultra', 'partner', [2500, 6300, 9500], 1, 'the other is taken off as it is struck, and before it is helped up'],
  ['zeus', 'fight.ultra', 'friend', [2500, 5000, 6300, 10500], 1, 'the other is picked up, also while it sits there'],
  ['hades', 'fight.ultra', 'picked', [900, 3500, 6600, 7600, 9000, 10800], 1, 'he is picked up as the light runs, as the hand stands there, and while the other is under the ground or on its way out'],
  ['hades', 'fight.ultra', 'window', [900, 3500, 6600, 7600, 9000, 10800], 1, 'the window goes under both of them, also while the other is under it'],
  ['hades', 'fight.ultra', 'removed', [3500, 7600, 9000], 1, 'he is taken off while the other is under the ground'],
  ['hades', 'fight.ultra', 'partner', [3500, 7600, 9000, 10800], 1, 'the other is taken off from down there'],
  ['hades', 'fight.ultra', 'friend', [3500, 6100, 6250, 9000, 10800], 1, 'the other is picked up as the fingers close and after coming back up'],
  ['hades', 'fight.ultra', 'friendclicked', [6600, 7600, 9000], 1, 'the other is called away, out of the hand and out of the ground'],
  ['aphrodite', 'fight.ultra', 'picked', [1700, 3900, 6850, 9060], 1, 'she is picked up during the kiss, chase or recovery'],
  ['aphrodite', 'fight.ultra', 'window', [1940, 4630, 7570], 1, 'the window under her closes'],
  ['aphrodite', 'fight.ultra', 'removed', [3200, 6450, 8710], 1, 'she leaves with the heart'],
  ['aphrodite', 'fight.ultra', 'partner', [3650, 7150, 9410], 1, 'the admirer leaves'],
  ['aphrodite', 'fight.ultra', 'friend', [1900, 5120, 7560, 9540], 1, 'the other is picked up running, flat or in love'],
  ['apollo', 'fight.ultra', 'picked', [1630, 3980, 5770, 7560], 1, 'he is picked up as he whistles, rides or jumps off'],
  ['apollo', 'fight.ultra', 'window', [4190, 6740, 8230], 1, 'the window under the sun goes'],
  ['apollo', 'fight.ultra', 'removed', [4700, 7250, 8800], 1, 'Apollo goes away during the turn, the blow or the sunset'],
  ['apollo', 'fight.ultra', 'partner', [4400, 7150, 8530], 1, 'his opponent disappears during the ride'],
  ['apollo', 'fight.ultra', 'friendclicked', [6150, 8110], 1, 'his opponent is called away'],
  ['apollo', 'fight.ultra', 'friend', [3220, 7650], 1, 'his opponent is picked up before or after the sun hits'],
  ['artemis', 'fight.ultra', 'picked', [900, 2200, 3600, 5600, 6300, 7400, 8000, 9000], 1, 'she is picked up on the ground, as she leaps, in the air as she draws, as the arrow flies and as the hunt runs, and on her way down'],
  ['artemis', 'fight.ultra', 'window', [900, 2200, 3600, 5600, 6300, 7400, 8000, 9000], 1, 'the window goes under both of them, also while she is up in the air'],
  ['artemis', 'fight.ultra', 'removed', [2200, 5600, 6300, 7400], 1, 'she is taken off while she is up there'],
  ['artemis', 'fight.ultra', 'partner', [3600, 5300, 5600, 6300, 7400], 1, 'the other is taken off as she aims at it, right before and as it is struck, and as the hunt runs'],
  ['artemis', 'fight.ultra', 'friend', [3600, 5300, 5600, 6300, 7400], 1, 'the other is picked up'],
  ['bastet', 'fight.ultra', 'picked', [900, 2900, 4300, 5600, 6200, 7300], 1, 'she is picked up as she yawns, as the paw bats, pulls and slaps the other, and as that is off the screen and looks round its edge'],
  ['bastet', 'fight.ultra', 'window', [900, 3000, 4300, 5000, 5700, 7300], 1, 'the window goes under both of them'],
  ['bastet', 'fight.ultra', 'removed', [2900, 5600, 7300], 1, 'she is taken off, and the paw with her'],
  ['bastet', 'fight.ultra', 'partner', [2900, 5000, 5600, 6200], 1, 'the other is taken off as it is batted, runs, flies and is off the screen'],
  ['bastet', 'fight.ultra', 'friend', [2900, 5000, 5600, 8800], 1, 'the other is picked up in the middle of it, and while it sits there'],
  ['anubis', 'fight.ultra', 'picked', [900, 3600, 6100, 7300, 9800], 1, 'he is picked up as he weighs, strikes and writes'],
  ['anubis', 'fight.ultra', 'window', [900, 3600, 6200, 7400], 1, 'the window under the scales goes away'],
  ['anubis', 'fight.ultra', 'removed', [3500, 6300, 9000], 1, 'he goes away with the scales'],
  ['anubis', 'fight.ultra', 'partner', [3500, 6300, 9000], 1, 'the other goes away'],
  ['anubis', 'fight.ultra', 'friend', [3500, 4500, 9000], 1, 'the other is picked up from the pan or the floor'],
  ['anubis', 'fight.ultra', 'friendclicked', [3500, 6300, 9000], 1, 'the other is called away from the weighing'],
  ['hermes', 'fight.ultra', 'friendclicked', [5100, 5900, 6200, 6600, 7400], 1, 'the recipient is called away from the flight or the delivery'],
  ['persephone', 'fight.ultra', 'picked', [1550, 4390, 6800, 8710], 1, 'she is picked up in winter, as the flower opens, as it chews or after the spit'],
  ['persephone', 'fight.ultra', 'window', [4250, 6720, 8700], 1, 'the window under the flower goes'],
  ['persephone', 'fight.ultra', 'removed', [4700, 7010, 8760], 1, 'the queen goes away while the flower has a passenger'],
  ['persephone', 'fight.ultra', 'partner', [4300, 6300, 8730], 1, 'the passenger is taken off'],
  ['persephone', 'fight.ultra', 'friendclicked', [6500, 7730], 1, 'the passenger is called away from inside the bud'],
  ['persephone', 'fight.ultra', 'friend', [4900, 9100], 1, 'the passenger is picked up on the way up or down'],
  ['athena', 'fight.ultra', 'picked', [1200, 3900, 5200, 6450, 7400, 9300], 1, 'she is picked up as the eyes open, in flight, at the shield and with her scroll'],
  ['athena', 'fight.ultra', 'window', [1500, 4600, 5800, 6800, 9100], 1, 'the window closes under the owl and the shield'],
  ['athena', 'fight.ultra', 'removed', [3500, 5300, 6300, 7400], 1, 'she leaves during the dive, carry or drop'],
  ['athena', 'fight.ultra', 'partner', [2400, 5400, 6600, 8200], 1, 'the other leaves before or after the catch'],
  ['athena', 'fight.ultra', 'friend', [4500, 5500, 6350, 7200], 1, 'the other is picked up from the claws or the shield'],
  ['athena', 'fight.ultra', 'friendclicked', [5200, 6300, 6800], 1, 'the other is called away from the owl'],
  ['medusa', 'fight.ultra', 'picked', [1200, 3300, 5200, 7000, 8300, 9300, 10500], 1, 'she is picked up with her eyes shut, as the light runs, on her way to the statue, with her finger out and as all of it falls'],
  ['medusa', 'fight.ultra', 'window', [1200, 3300, 5200, 7000, 8300, 9300], 1, 'the window goes under both of them, also with one of them on a plinth'],
  ['medusa', 'fight.ultra', 'removed', [3300, 5200, 7000, 9300], 1, 'she is taken off, and the stone with her'],
  ['medusa', 'fight.ultra', 'partner', [3300, 5200, 7000, 9300], 1, 'the statue is taken off'],
  ['medusa', 'fight.ultra', 'friend', [3300, 5200, 7000, 9300, 10500], 1, 'the other is picked up half in stone, off its plinth, and while it sits there'],
  ['medusa', 'fight.ultra', 'friendclicked', [3300, 5200, 7000, 8600], 1, 'the other is called away out of the stone'],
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
  ['capybara', 'company', 'friendwin', [8500, 8600], 5, 'the window goes as its friends climb down'],
  ['capybara', 'company', 'clicked', [6000], 1, 'it is called away with a friend on its back', ['duck', 'clawd']],
  ['voxel', 'voxelstack', 'friendclicked', [3000], 1, 'the friend it stands on is called away', ['duck']],
  ['voxel', 'voxelstack', 'clicked', [3000], 1, 'it is called away on the friend\'s head', ['duck']],
  ['cupid', 'lovematch', 'friendclicked', [1000, 2500], 5, 'one of the two he brings together is called away', ['ares', 'aphrodite', 'duck']],
  ['hades', 'earthchariot', 'startwindow', [50, 150, 250], 1, 'the window he sets off from closes before the earth splits open'],
  ['leprechaun', 'rainbowslide', 'window', [100, 220, 400, 700], 7, 'the window goes before the rainbow is up'],
  ['leprechaun', 'rainbowslide', 'startwindow', [100, 220, 400, 700], 7, 'the window he sets off from goes before the rainbow is up'],
  ['cerberus', 'nap', 'window', [2970], 1, 'one head on watch'],
  ['persephone', 'nap', 'picked', [12330], 1, 'asleep in the bud'],
  ['yoyo', 'nap', 'window', [2990], 1, 'on its string'],
  ['hermit-crab', 'nap', 'picked', [620], 2, 'before its light is out'],
  ['ahuizotl', 'nap', 'clicked', [1500, 9000], 1, 'he holds his own hand, which is his tail again'],
  ['ahuizotl', 'nap', 'picked', [9000], 1, 'he holds his own hand, which is his tail again'],
  ['lull', 'nap', 'clicked', [12100, 12600, 13450], 28, 'its light comes on again as it wakes'],
  ['lull', 'nap', 'picked', [12300, 13400], 28, 'its light comes on again as it wakes'],
];
const REMEMBERS = /^robot\.swapParts: /;       // (its battery and wheel, after any move)

// One screen at a time: a rejection nobody handles ends its test at once, with its screen still there.
let last = Promise.resolve();
const next = play => { const now = last.then(play); last = now.catch(() => {}); return now; };
for (const [id, key, kind, at, seed, what, company = ['clawd', 'duck']] of CASES) {
  test(`${id}, ${key}, ${kind}: ${what}`, async () => {
    for (const ms of at) {
      // The pot has to be on a window for its window to close.
      const floorRest = key === 'rainbowslide' && kind === 'window' ? [] : undefined;
      const got = await next(() => trial(E, id, key, { kind, when: 1, length: ms, company, seed, floorRest }));
      assert.equal(got.tested, true, got.note);
      assert.deepEqual([got.left.filter(f => !REMEMBERS.test(f)), got.errors], [[], []], `at ${ms} ms`);
    }
  });
}

test('cassette, playtape, friendclicked: its song goes on to the end without its only listener', async () => {
  const got = await next(() => trial(E, 'cassette', 'playtape', { kind: 'friendclicked', when: 1, length: 1200, company: ['clawd'], seed: 1 }));
  assert.deepEqual([got.tested, got.errors], [true, []]);
  assert.ok(got.left.includes('cassette.pose.form: 0 -> sideb'), `the other side is up: ${got.left}`);
});

test('glyph, spellword, window: its window closes while it makes room for the friends', async () => {
  const { spell } = await import('../engine/abilities/spellword.js');
  const { hooks } = await import('../engine/acts.js');
  const { arrive, baseOf } = await import('../engine/travel.js');
  const own = E.ability('spellword'), was = own.idle;
  let walks = false;
  own.idle = async g => {                                      // (from the window's left end, where there's no room for a row)
    const me = g.me;
    arrive(me, { ledge: baseOf(me.anchor), dx: 10 * me.s, rest: 'stand' });
    hooks.playWith(me, E.companion.cast.filter(o => o !== me), tokens => { walks = true; return spell(tokens, 'Hi'); });
  };
  try {
    const got = await next(() => trial(E, 'glyph', 'spellword', { kind: 'window', when: 1, length: 400, company: ['duck', 'clawd'], seed: 1 }));
    assert.ok(walks, 'they get together');
    assert.deepEqual([got.tested, got.left, got.errors], [true, [], []], JSON.stringify(got));
  } finally { own.idle = was; }
});

test('every move that leaves a companion where it got to asks first whether it has a place at all', async () => {
  // (`me.anchor = { ...me.anchor, dx }` without one makes a place on nothing, and the next frame takes the companion away.)
  const { readdir, readFile } = await import('node:fs/promises');
  const dir = new URL('../engine/abilities/', import.meta.url), found = [];
  for (const name of (await readdir(dir)).filter(n => n.endsWith('.js'))) {
    const lines = (await readFile(new URL(name, dir), 'utf8')).split('\n');
    for (const [i, line] of lines.entries()) {
      const who = line.match(/\b(\w+)\.anchor = \{ \.\.\.\1\.anchor/)?.[1];
      // (Asked in the line itself, or just before it: `if (!me.anchor) return;`.)
      if (who && lines.slice(Math.max(0, i - 2), i).some(l => new RegExp(`^\\s*if \\((.*\\|\\| )?!${who}\\.anchor( \\|\\|.*)?\\) return;`).test(l))) continue;
      if (who && !new RegExp(`if \\(.*\\b${who}\\.anchor\\b.*\\) .*${who}\\.anchor = |if \\((.*&& )?${who}\\.anchor\\) `).test(line)) found.push(`${name}:${i + 1}`);
    }
  }
  assert.deepEqual(found, []);
});
