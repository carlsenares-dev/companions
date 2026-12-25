// What companions do together, when one of them is taken away in the middle of it: it's no longer the
// others' to move, and they go back to their own lives. Runs on the real runtime (tools/lib/live.mjs):
//   node --test tools/together.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { ability } from '../engine/abilities.js';
import { basketball } from '../engine/together.js';
import { spotScale, scaleOf } from '../engine/companion.js';

const LONG = { id: 'window', kind: 'edge', x1: 60, x2: 1840, y: 500 };

// `id` does its `key` with its friends (asked to, not of its own accord), `ms` into it. Some do it alone now
// and then (by chance): `others` is empty. (`chance`: what every throw of the dice comes up with until they
// have started.)
async function together(id, key, friends, ms, { surfaces = [LONG], at = [900, 640, 1160, 400], chance = null } = {}) {
  const world = await live([id, ...friends], { surfaces, width: 1900, seed: `${id} ${key} ${ms}` });
  await world.play(1500);
  [id, ...friends].forEach((o, i) => world.place(o, surfaces[0].id, at[i]));
  await world.play(300);
  const random = Math.random;
  if (chance !== null) Math.random = () => chance;                          // (it does ask them, this time)
  const me = world.me(id), others = friends.map(world.me);
  world.runtime.commands.run(me, g => ability(key).idle(g));
  const joined = () => others.some(o => o.running === me.running);
  for (let waited = 0; !joined() && waited < 9000; waited += 50) await world.play(50);
  Math.random = random;
  if (!joined()) return { world, me, others: [] };
  await world.play(ms);
  return { world, me, others };
}

// Two at a time: what one does ends when the other is picked up, wherever in it they are. (Last: where they start.)
const PAIRS = [
  ['cat', 'headbunt', 'bit'], ['fox', 'tailtap', 'bit'], ['dog', 'fetchball', 'bit'], ['raccoon', 'honeyheist', 'bee'],
  ['frog', 'wrongsnack', 'bee'], ['jellyfish', 'bighug', 'bit'], ['ghost', 'spook', 'bit'], ['slime', 'lostfound', 'bit'],
  ['coffee', 'aroma', 'bit'], ['yoyo', 'walkthedog', 'bit'], ['elf', 'helpsanta', 'santa'], ['gingerbread', 'foxride', 'fox'],
  ['steam', 'steamachievement', 'bit'], ['dino', 'dinogame', 'bit'], ['koro', 'berrychase', 'bit'],
  ['unicorn', 'hornmagic', 'bit'], ['kasa-obake', 'licksurprise', 'bit'], ['chicken-hut', 'turnround', 'bit'],
  ['jiangshi', 'holdbreath', 'bit'], ['lisp-alien', 'flagwave', 'bit', [900, 780]],
];
for (const [id, key, friend, at] of PAIRS) {
  test(`${id} (${key}): a friend picked up is let go of, and the game is over`, async () => {
    assert.ok(designs[id].moves.idle.includes(key), `${id} has no ${key}`);
    let taken = 0;
    for (const ms of [900, 2200, 4000, 6500, 9500]) {
      const { world, me, others: [f] } = await together(id, key, [friend], ms, { at });
      try {
        if (!f || f.running !== me.running || !f.bbox || f.alpha < 1) continue;   // alone, over by now, or nothing to pick up
        world.pickUp(friend); taken++;
        await world.play(300);                                   // (a run is given this long to stop)
        const wrong = new Set();
        for (let k = 0; k < 40; k++) {
          await world.play(50);
          const { x, y, alpha, jump, s, pose } = f;
          if (!f.held || alpha !== 1 || jump || s !== scaleOf(f) || Math.abs(f.rot) > 0.45 || pose.eyes !== 'wide' || pose.armL !== 'up' || pose.legs !== 'kick') {
            wrong.add(JSON.stringify({ held: f.held, x, y, alpha, jump, s, rot: f.rot, eyes: pose.eyes, armL: pose.armL, legs: pose.legs }));
          }
        }
        assert.deepEqual([...wrong].slice(0, 2), [], `${friend} changed while held, picked up ${ms} ms into it`);
        assert.ok(me.idle, `${id} still busy 2 s after ${friend} was picked up, ${ms} ms into it`);
        assert.deepEqual(world.errors, []);
      } finally { await world.close(); }
    }
    assert.ok(taken >= 2, `picked up only ${taken} times`);
  });
}

// One that was walking over when its friend was picked up stops there: no jump to the far end.
test('whoever is on its way to a friend that is picked up stops where it is', async () => {
  const { world, me } = await together('cat', 'headbunt', ['bit'], 700, { at: [1500, 300] });
  try {
    assert.ok(me.moving && Math.abs(me.x - 300) > 400, 'the cat should still be on its way');
    world.pickUp('bit');
    for (let k = 0, x = me.x; k < 120; k++, x = me.x) {
      await world.play(16);
      assert.ok(Math.abs(me.x - x) < 8 * me.s, `the cat jumped from ${x} to ${me.x}`);
    }
    assert.ok(me.idle && me.anchor && !me.moving);
  } finally { await world.close(); }
});

// The same in a Show me, when the friend it was kept for is taken off the screen.
test('a Show me that ends early leaves the other where it is', async () => {
  const world = await live(['bit', 'explorer'], { surfaces: [LONG], width: 1900, seed: 'thrower gone' });
  try {
    await world.play(1500);
    world.place('bit', LONG.id, 640); world.place('explorer', LONG.id, 660);
    await world.play(300);
    const me = world.me('explorer'), shown = world.runtime.showMe.play('bit', 'basketball.throw', { with: 'explorer' });
    for (let waited = 0; !(me.moving && me.dest) && waited < 9000; waited += 16) await world.play(16);
    assert.ok(me.moving && me.dest, 'the catcher should be on its way into position');
    world.runtime.setOnScreen('bit', false);
    for (let k = 0, x = me.x; k < 120; k++, x = me.x) {
      await world.play(16);
      assert.ok(Math.abs(me.x - x) < 8 * me.s, `it jumped from ${x} to ${me.x}`);
    }
    await shown;
    assert.ok(me.idle && me.anchor && !me.moving);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// No catcher, no game: the thrower doesn't go on throwing by itself.
test('file basketball is over soon after its catcher is picked up', async () => {
  const world = await live(['bit', 'explorer'], { surfaces: [LONG], width: 1900, seed: 'catcher gone' });
  try {
    await world.play(1500);
    world.place('bit', LONG.id, 500); world.place('explorer', LONG.id, 900);
    await world.play(300);
    const me = world.me('bit'), f = world.me('explorer');
    world.runtime.commands.runPair(me, f, basketball);
    await world.until(() => me.pose.hold === 'file', 9000);
    assert.equal(me.running, f.running, 'they should be playing');
    world.pickUp('explorer');
    await world.play(1500);
    assert.ok(f.held && me.idle, 'the thrower is still busy');
    assert.equal(f.pose.eyes, 'wide');
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

// The size is the visitor's to change at any time.
test('the bee comes out of the frog at the size that is set by then', async () => {
  const { world, me, others: [bee] } = await together('frog', 'wrongsnack', ['bee'], 0);
  try {
    assert.ok(await world.until(() => bee.alpha === 0, 20000), 'she was never swallowed');
    world.runtime.setOptions({ size: 7 });
    assert.ok(await world.until(() => me.idle && bee.idle, 40000));
    assert.equal(bee.s, spotScale(bee, bee.anchor));
    assert.equal(bee.s, 7);
  } finally { await world.close(); }
});

// ---------- a few at a time ----------
// Three listeners, or watchers: with one gone, nobody stands there waiting for the end of it.
for (const [id, key] of [['anansi', 'storybox'], ['corner', 'cornerdrift']]) {
  test(`${id} (${key}): when one of the others goes off the screen, the rest are free again`, async () => {
    for (const ms of [3000, 8000]) {
      const { world, me, others } = await together(id, key, ['bit', 'clawd', 'hamster'], ms, { chance: 0 });
      try {
        assert.equal(others.length, 3, 'nobody came');
        world.runtime.setOnScreen('clawd', false);
        const rest = [me, others[0], others[2]];
        const busy = await world.until(() => rest.every(o => o.idle && !o.moving), 40000);
        assert.ok(busy < 2500, `the others were kept for ${busy} ms`);
        assert.deepEqual(world.errors, []);
      } finally { await world.close(); }
    }
  });
}

// What they stand on goes away while they're still coming together (the sheep, near its end, has to walk
// to its place in the line, too).
for (const [id, key, friends, at] of [['koro', 'berrychase', ['bit']], ['sheep', 'countsheep', ['pig', 'cow'], [1700, 1500, 1300]]]) {
  test(`${id} (${key}): the window closing while they gather ends it quietly`, async () => {
    for (const ms of [200, 600, 1000, 1500, 2200]) {
      const { world, me, others } = await together(id, key, friends, ms, { at });
      try {
        assert.equal(others.length, friends.length, 'nobody came');
        world.screen.surfaces = [];
        await world.until(() => [me, ...others].every(o => o.idle && o.anchor), 60000);
        assert.deepEqual(world.errors.map(String), [], `closed ${ms} ms into it`);
      } finally { await world.close(); }
    }
  });
}

// ---------- who is asked ----------
// One that keeps still (or is busy with someone else's Show me) isn't asked, and spoils nothing for the others.
test('one companion at Still doesn\'t keep the others away', async () => {
  for (const [id, key, still, friends] of [['bastet', 'catcourt', 'cat', ['fox', 'dog']], ['corner', 'cornerdrift', 'bit', ['clawd', 'hamster']],
    ['anansi', 'storybox', 'bit', ['clawd', 'hamster']], ['ghost', 'spook', 'bit', ['clawd']], ['cat', 'headbunt', 'bit', ['clawd']]]) {
    const world = await live([id, still, ...friends], { surfaces: [LONG], width: 1900, seed: `still ${id}` });
    try {
      world.runtime.setCompanion(still, { activity: 'still' });
      await world.play(1500);
      [id, still, ...friends].forEach((o, i) => world.place(o, 'window', [900, 760, 1160, 500][i]));
      await world.play(300);
      Math.random = () => 0.2;
      world.runtime.showMe.run(id, key);
      const me = world.me(id), came = friends.map(world.me);
      await world.play(600);
      assert.deepEqual(came.map(o => o.running === me.running), friends.map(() => true), `${id}: ${key} without the others`);
      assert.notEqual(world.me(still).running, me.running, `${still} at Still was taken along`);
    } finally { await world.close(); }
  }
});

test('asked for by Show me, an own thing is done with the friend that was kept for it', async () => {
  // (Two of a kind on screen: Show me keeps the first of `partners`, whoever comes first in the cast.)
  for (const [id, key, all] of [['gingerbread', 'foxride', ['fox', 'kitsune']], ['gingerbread', 'foxride', ['kitsune', 'fox']], ['sheep', 'countsheep', ['cow', 'pig']]]) {
    const world = await live([...all, id], { surfaces: [LONG], width: 1900, seed: `kept ${id}` });
    try {
      await world.play(1500);
      [id, ...all].forEach((o, i) => world.place(o, 'window', [900, 640, 1160][i]));
      await world.play(300);
      world.runtime.showMe.run(id, key);
      const me = world.me(id), kept = world.me(world.runtime.showMe.partner(id, key));
      await world.play(1000);
      assert.equal(kept.running, me.running, `${id} (${key}) went alone, though ${kept.design.id} was kept for it (${all})`);
    } finally { await world.close(); }
  }
});
