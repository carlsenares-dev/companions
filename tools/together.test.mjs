// What companions do together, when one of them is taken away in the middle of it: it's no longer the
// others' to move, and they go back to their own lives. Runs on the real runtime (tools/lib/live.mjs):
//   node --test tools/together.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { ability } from '../engine/abilities.js';
import { basketball, partyOn } from '../engine/together.js';
import { handPoint, heightOf, spotScale, scaleOf } from '../engine/companion.js';
import { armsSeen } from '../engine/arms.js';
import { spawnBabies } from '../engine/acts.js';
import { movesOf } from '../ui/menu/pages/moves-list.js';
import { can, possible } from '../engine/catalog.js';
import { wait } from '../engine/core.js';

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

// The file there is on the screen in file basketball, or none.
const fileIn = world => [...world.runtime.inspect.props].find(p => p.kind === 'file');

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
  const world = await live(['clawd', 'explorer'], { surfaces: [LONG], width: 1900, seed: 'thrower gone' });
  try {
    await world.play(1500);
    world.place('clawd', LONG.id, 640); world.place('explorer', LONG.id, 660);
    await world.play(300);
    const me = world.me('explorer'), shown = world.runtime.showMe.play('clawd', 'basketball.throw', { with: 'explorer' });
    for (let waited = 0; !(me.moving && me.dest) && waited < 9000; waited += 16) await world.play(16);
    assert.ok(me.moving && me.dest, 'the catcher should be on its way into position');
    world.runtime.setOnScreen('clawd', false);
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
  const world = await live(['clawd', 'explorer'], { surfaces: [LONG], width: 1900, seed: 'catcher gone' });
  try {
    await world.play(1500);
    world.place('clawd', LONG.id, 500); world.place('explorer', LONG.id, 900);
    await world.play(300);
    const me = world.me('clawd'), f = world.me('explorer');
    world.runtime.commands.runPair(me, f, basketball);
    await world.until(() => fileIn(world), 9000);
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

// ---------- file basketball, now and then ----------
// These on a screen with a life of their own, nobody fighting. `turn(ms)`: it's file basketball's turn from now on; the answer is
// who throws and who catches, or null when nobody has begun by then.
async function games(t, ids, more = {}) {
  const world = await live(ids, { surfaces: [LONG], width: 1900, alive: true, seed: ids.join(), ...more }), { runtime } = world, { inspect, commands, showMe } = runtime;
  t.after(() => world.close());
  Object.assign(inspect.clocks, { fightDue: Infinity, evilDue: Infinity, playDue: Infinity });
  await world.play(1500);
  const calm = async () => { for (const id of ids) commands.run(world.me(id), async () => {}); await world.play(100); };
  return { world, runtime, showMe, me: world.me, calm,
    async turn(ms = 40000) {                    // (from one end of the window to the other they have a way to go first)
      Object.assign(inspect.clocks, { played: 'party', play: 0, playDue: 0 });
      for (const end = world.now + ms; world.now < end && !fileIn(world);) await world.play(50, 50);
      inspect.clocks.playDue = Infinity;
      const file = fileIn(world);
      return file ? [file.owner.design.id, inspect.cast.find(o => o !== file.owner && o.running === file.owner.running)?.design.id] : null;
    } };
}

test('whoever has an arm throws to one that opens up, without anybody switching it on', async t => {
  const own = structuredClone(designs.terminal), mine = 'my-000000000001', { runtime, turn, world } = await games(t, ['explorer']);
  delete own.does;
  assert.equal(await turn(3000), null, 'nobody is there to throw');
  await runtime.addDesign({ ...own, id: mine });
  await runtime.setOnScreen(mine, true);
  assert.deepEqual(await turn(), [mine, 'explorer']);
  assert.deepEqual(world.errors, []);
});

test('nobody throws without arms, nor without one that catches', async t => {
  const { runtime, turn, world } = await games(t, ['bit', 'explorer', 'terminal']);
  await runtime.setOnScreen('terminal', false);
  assert.equal(await turn(10000), null, 'Bit has no arms');
  await runtime.setOnScreen('terminal', true);
  assert.deepEqual(await turn(), ['terminal', 'explorer']);
  await runtime.setOnScreen('explorer', false);
  await world.play(3000);
  assert.equal(await turn(10000), null, 'nobody catches');
  assert.deepEqual(world.errors, []);
});

test('one at Still takes no part', async t => {
  const { runtime, turn, world, calm } = await games(t, ['explorer', 'terminal']);
  for (const id of ['terminal', 'explorer']) {
    runtime.setCompanion(id, { activity: 'still' });
    assert.equal(await turn(10000), null, `${id} at Still`);
    runtime.setCompanion(id, { activity: null });
  }
  await calm();
  assert.deepEqual(await turn(), ['terminal', 'explorer']);
  assert.deepEqual(world.errors, []);
});

test('one with babies takes no part either', async t => {
  const { runtime, turn, world, me, calm } = await games(t, ['explorer', 'clawd']);
  runtime.setCompanion('clawd', { does: { 'party.host': false } });
  runtime.commands.run(me('clawd'), spawnBabies);
  await world.until(() => me('clawd').babies.length > 1);
  assert.equal(await turn(10000), null);
  me('clawd').babies.length = 0;
  await calm();
  assert.deepEqual(await turn(), ['clawd', 'explorer']);
  assert.deepEqual(world.errors, []);
});

test('one that is only here for a Show me takes no part in another game', async t => {
  const { runtime, showMe, turn, world, me } = await games(t, ['clawd', 'terminal', 'recycle-bin']);
  await runtime.setOnScreen('recycle-bin', false);
  await world.play(2000);
  showMe.run('clawd', 'basketball.throw', { with: 'recycle-bin' });
  await world.until(() => me('recycle-bin').running && me('recycle-bin').running === me('clawd').running);
  runtime.inspect.clocks.play = runtime.inspect.clocks.playDue = 0;
  let others = false;
  const over = await world.until(() => { others ||= me('terminal').running && me('terminal').running === me('recycle-bin').running; return !runtime.inspect.cast.includes(me('recycle-bin')); });
  assert.deepEqual([over > 5000, others], [true, false], 'Termi waits its turn, and there is nobody to throw to any more');
  await runtime.setOnScreen('clawd', false);
  await runtime.setOnScreen('recycle-bin', true);
  assert.deepEqual(await turn(), ['terminal', 'recycle-bin']);
  assert.deepEqual(world.errors, []);
});

// They were switches once. What somebody chose there is nobody's to delete, and it counts for nothing.
test('an old "off" for throwing, catching or a nap changes nothing, and stays as it was saved', async t => {
  const old = { terminal: { 'basketball.throw': false }, explorer: { 'basketball.catch': false, 'basketball.throw': true } };
  const saved = new Map(Object.entries(old).map(([id, does]) => [`companion.${id}`, JSON.stringify({ does: { ...does, nap: false } })]));
  const { runtime, turn, world, me } = await games(t, ['explorer', 'terminal'], { storage: { get: key => saved.get(key) ?? null, set: (key, value) => { saved.set(key, value); } } });
  assert.deepEqual([can(me('terminal'), 'basketball.throw'), can(me('explorer'), 'basketball.catch'), can(me('terminal'), 'nap')], [true, true, true]);
  assert.deepEqual(await turn(), ['terminal', 'explorer']);
  for (const id of ['terminal', 'explorer']) {
    runtime.setCompanion(id, { skin: 'red' });
    assert.deepEqual(runtime.getCompanion(id).does, { ...old[id], nap: false });
  }
  await world.play(3000);
  for (const id of ['terminal', 'explorer']) {
    const { skin, does } = JSON.parse(saved.get(`companion.${id}`));
    assert.deepEqual([skin, does], ['red', { ...old[id], nap: false }], id);
  }
});

test('file basketball plays by role and appears only on the bin’s page, without a switch', async t => {
  const { runtime, showMe, me } = await games(t, ['terminal', 'explorer', 'kasa-obake', 'bit', 'yoyo', 'recycle-bin'], { alive: false });
  for (const [id, key] of [['terminal', 'basketball.throw'], ['explorer', 'basketball.throw'], ['kasa-obake', 'basketball.catch'], ['bit', null], ['yoyo', null]]) {   // (the last one's arm is its string)
    const ours = showMe.list(id).filter(k => k.key.startsWith('basketball'));
    assert.deepEqual(ours, key ? [{ key, action: null, partner: true }] : [], id);
    assert.ok(!movesOf(runtime, me(id)).some(group => group.rows.some(row => row.key.startsWith('basketball'))));
  }
  const ball = movesOf(runtime, me('recycle-bin')).flatMap(group => group.rows).filter(row => row.id === 'basketball');
  assert.equal(ball.length, 1);
  for (const row of ball) assert.deepEqual([!!row.isSwitch, row.label], [false, 'Plays file basketball']);
});

for (const [id, key, friend, roles] of [['terminal', 'basketball.throw', 'recycle-bin', ['terminal', 'recycle-bin']], ['kasa-obake', 'basketball.catch', 'terminal', ['terminal', 'kasa-obake']]]) {
  test(`Show me (${id}): with nobody else on screen its partner comes over, and leaves again`, async t => {
    const { runtime, showMe, world } = await games(t, [id, friend, 'bit'], { alive: false });
    for (const other of [friend, 'bit']) await runtime.setOnScreen(other, false);
    await world.play(2000);
    let file = null;
    const shown = showMe.play(id, key);
    await world.until(() => (file ??= fileIn(world)));
    assert.deepEqual([file.owner.design.id, runtime.inspect.cast.map(c => c.design.id).sort()], [roles[0], [...roles].sort()]);
    let answer = null;
    shown.then(a => { answer = a; });
    await world.until(() => answer);
    assert.equal(answer.played, true);
    await world.until(() => runtime.inspect.cast.length === 1, 20000);
    assert.deepEqual(world.errors, []);
  });
}

test('Show me: with nobody anywhere who catches, it says so', async t => {
  const { showMe, world } = await games(t, ['terminal', 'bit'], { alive: false });
  let answer = null;
  showMe.play('terminal', 'basketball.throw').then(a => { answer = a; });
  await world.until(() => answer, 5000);
  assert.deepEqual([answer.played, answer.reason, fileIn(world)], [false, 'partner', undefined]);
});

// Three hours at the usual activity, a quarter of a second at a time, with one that throws parties and everybody throwing.
test('over a long time there are no more games than parties, and about four an hour of each', async t => {
  const HOURS = 3, { world, runtime } = await games(t, ['clawd', 'explorer', 'terminal', 'duke']), { clocks } = runtime.inspect, begun = [];
  clocks.playDue = 60000;
  let was = null, seen = 0;                                      // the last one there was, and when it was last to be seen
  for (const end = world.now + HOURS * 3600000; world.now < end;) {
    await world.play(2000, 250);
    world.touch();                                               // (somebody is there: they don't all nap)
    const now = partyOn() ? 'party' : fileIn(world) ? 'ball' : null;
    if (now && (now !== was || world.now - seen > 60000)) begun.push([now, world.now]);   // (a long game, or its file out of sight for a moment, is still the same one)
    if (now) [was, seen] = [now, world.now];
  }
  const count = kind => begun.filter(([k]) => k === kind).length, parties = count('party'), balls = count('ball');
  const said = `${balls} games and ${parties} parties: ${begun.map(([kind, at]) => `${kind} ${Math.round((at - begun[0][1]) / 60000)}`).join(', ')}; now ${JSON.stringify(clocks)} ${world.errors.slice(0, 2)}`;
  t.diagnostic(said);
  assert.ok(balls <= parties, said);
  assert.ok(balls >= 2.5 * HOURS && balls <= 4.5 * HOURS, said);
});

test('a party\'s turn waits for the one who throws it, and no game comes in its place', async t => {
  const { world, runtime } = await games(t, ['clawd', 'explorer', 'terminal']), { clocks } = runtime.inspect;
  const drop = world.pickUp('clawd');
  Object.assign(clocks, { played: 'ball', play: 0, playDue: 0 });
  await world.play(15000);
  assert.deepEqual([clocks.played, partyOn(), fileIn(world)], ['ball', null, undefined], 'Clawd is in the hand');
  drop();
  await world.until(() => partyOn(), 30000);
  await world.play(50);
  assert.equal(clocks.played, 'party');
});

test('a party that came to nothing is still to come: no second game before it', async t => {
  const { world, runtime, me } = await games(t, ['clawd', 'explorer', 'terminal']), { clocks } = runtime.inspect;
  Object.assign(clocks, { played: 'ball', play: 0, playDue: 0 });
  await world.until(() => me('clawd').hosting, 30000);
  world.pickUp('clawd')();                                       // (before there is any music)
  await world.play(3000);
  assert.equal(partyOn(), null);
  Object.assign(clocks, { play: 0, playDue: 0 });
  await world.until(() => partyOn() || fileIn(world), 60000);
  assert.ok(partyOn(), 'a game came first');
});

// Three hours of games and parties, a quarter of a second at a time: how many of each began. every(): also done all the while.
async function hours(world, every = () => {}) {
  const count = { ball: 0, party: 0 };
  let was = null, last = null;
  for (const end = world.now + 3 * 3600000; world.now < end;) {
    await world.play(1000, 250);
    world.touch(); every();
    const P = partyOn(), file = fileIn(world);
    if (P && P !== was) count.party++;
    was = P;
    if (file && (last === null || world.now - last > 60000)) count.ball++;
    if (file) last = world.now;
  }
  return count;
}

test('where a party has no place, its turns are over at once, and the games go on', async t => {
  // (A small screen, with content all over its floor, as a phone's page has: two narrow windows to stand on.)
  const surfaces = [{ id: 'a', kind: 'edge', x1: 10, x2: 150, y: 300 }, { id: 'b', kind: 'edge', x1: 200, x2: 350, y: 500 }];
  const { world, runtime } = await games(t, ['clawd', 'explorer', 'terminal'], { surfaces, floor: { rest: [] }, width: 390, height: 700 }), { clocks } = runtime.inspect;
  Object.assign(clocks, { played: 'ball', play: 0, playDue: 0 });
  await world.until(() => clocks.playDue > 0, 30000);
  await world.play(100);
  assert.deepEqual([clocks.played, partyOn()], ['party', null], 'one look for a place was enough');
  clocks.playDue = 60000;
  const { ball, party } = await hours(world), said = `${ball} games and ${party} parties`;
  t.diagnostic(said);
  assert.ok(ball >= 7 && ball <= 14, said);
  assert.deepEqual([party, world.errors], [0, []]);
});

test('a party cut short before its music has one more try, and no third one before a game', async t => {
  const { world, runtime, me } = await games(t, ['clawd', 'explorer', 'terminal']), { clocks } = runtime.inspect;
  clocks.played = 'ball';
  for (const played of ['ball', 'party']) {
    Object.assign(clocks, { play: 0, playDue: 0 });
    await world.until(() => me('clawd').hosting, 60000);
    world.pickUp('clawd')();                                     // (before there is any music)
    await world.play(3000);
    assert.deepEqual([partyOn(), clocks.played], [null, played]);
  }
  Object.assign(clocks, { play: 0, playDue: 0 });
  await world.until(() => partyOn() || fileIn(world), 60000);
  assert.ok(fileIn(world), 'a party came first');
});

test('one who throws parties and rides along out of sight keeps nobody from a game', async t => {
  const HIGH = { id: 'high', kind: 'edge', x1: 60, x2: 1840, y: 300 }, surfaces = [HIGH, LONG];
  const { world, runtime, me } = await games(t, ['clawd', 'explorer', 'terminal'], { surfaces, options: { ride: true } }), { clocks } = runtime.inspect;
  world.place('clawd', 'high', 900); world.place('explorer', 'window', 700); world.place('terminal', 'window', 1100);
  await world.play(100);
  Object.assign(world.screen.surfaces[0], { y: -400, riding: true });   // (the page is scrolled: what it stands on is out of sight)
  await world.until(() => me('clawd').riding, 5000);
  const turns = [];
  for (let k = 0; k < 2; k++) {
    Object.assign(clocks, { play: 0, playDue: 0, ...(k === 0 && { played: 'ball' }) });
    await world.until(() => clocks.playDue > 0, 60000);
    turns.push(clocks.played);
  }
  await world.until(() => fileIn(world), 20000);
  assert.deepEqual([turns, me('clawd').riding, world.errors], [['party', 'ball'], true, []]);
});

test('one who throws parties and finds no place on the page keeps nobody from a game', async t => {
  const { world, runtime, me } = await games(t, ['spotify', 'explorer', 'terminal'], { width: 1000, height: 800, size: 4 }), { clocks } = runtime.inspect;
  // (Low places over a floor of content: high enough for the two others, not for Spotify.)
  const room = Math.round(heightOf(me('spotify'))) - 1, low = (id, y) => ({ id, kind: 'text', x1: 20, x2: 900, y, room, sit: false });
  assert.ok(heightOf(me('explorer')) < room && heightOf(me('terminal')) < room);
  Object.assign(world.screen, { floor: { rest: [] }, surfaces: [low('a', 300), low('b', 500)] });
  await world.until(() => me('spotify').alpha === 0 && !me('spotify').moving, 120000);
  Object.assign(clocks, { played: 'ball', play: 0, playDue: 60000 });
  const { ball, party } = await hours(world), said = `${ball} games and ${party} parties`;
  t.diagnostic(said);
  assert.ok(ball >= 7, said);
  assert.deepEqual([party, world.errors], [0, []]);
});

test('one who throws parties and is at home keeps its turn until it comes out', async t => {
  const { world, runtime, me } = await games(t, ['clawd', 'explorer', 'terminal']), { clocks } = runtime.inspect, clawd = me('clawd');
  runtime.commands.run(clawd, async g => { Object.assign(clawd, { alpha: 0, atHome: true, anchor: null }); while (true) await wait(1000, g); });
  await world.play(100);
  Object.assign(clocks, { played: 'ball', play: 0, playDue: 0 });
  await world.play(20000);
  assert.deepEqual([clocks.played, fileIn(world), world.errors], ['ball', undefined, []]);
});

test('one who throws parties and is asleep has its turn when it is up', async t => {
  const { world, runtime, me, showMe } = await games(t, ['clawd', 'explorer', 'terminal']), { clocks } = runtime.inspect;
  showMe.run('clawd', 'nap');
  await world.until(() => me('clawd').sleeping, 20000);
  Object.assign(clocks, { played: 'ball', play: 0, playDue: 0 });
  await world.play(5000);
  assert.deepEqual([me('clawd').sleeping, clocks.played, fileIn(world)], [true, 'ball', undefined]);
  await world.until(() => partyOn() || fileIn(world), 90000);
  assert.ok(partyOn(), 'a game came first');
});

test('without anybody who throws parties a game comes only every other time', async t => {
  const { world, runtime } = await games(t, ['explorer', 'terminal'], { alive: true }), { clocks } = runtime.inspect, turns = [];
  for (let k = 0; k < 4; k++) {
    Object.assign(clocks, { play: 0, playDue: 0 });
    await world.until(() => clocks.playDue > 0, 30000);
    turns.push(clocks.played);
    await world.play(1000);
    if (clocks.played === 'party') assert.equal(fileIn(world), undefined);
    await world.until(() => runtime.inspect.cast.every(me => me.idle || !me.running) && !fileIn(world), 60000);
  }
  assert.deepEqual(turns, ['ball', 'party', 'ball', 'party']);
});

// ---------- the throw ----------
// Everybody with an arm, to both sides: the file starts at the side the catcher is on, or at the arm there is, above the
// ground, bounces once on it (or goes up, from a hand that is close to it), and comes down again after it was thrown.
test('every one of ours with an arm can throw, to either side', async t => {
  const wrong = [], seen = [];
  for (const id of Object.keys(designs).filter(id => possible(designs[id], 'basketball.throw'))) {
    const catcher = id === 'explorer' ? 'recycle-bin' : 'explorer', world = await live([id, catcher], { surfaces: [LONG], width: 1900, seed: id }), me = world.me(id);
    try {
      for (const at of [1300, 400]) {
        world.place(id, 'window', 850); world.place(catcher, 'window', at);
        await world.play(300);
        world.runtime.commands.runPair(me, world.me(catcher), (a, b) => basketball(a, b, 1));
        await world.until(() => fileIn(world), 9000);
        const file = fileIn(world), arm = me.pose.holdArm, dir = Math.sign(at - 850), hand = { x: (file.x - me.x) / me.s, y: (me.y - file.y) / me.s };
        let low = -Infinity, up = Infinity, high = Infinity, reach = null;
        while (fileIn(world) === file && !me.idle && (reach === null || file.y <= reach)) {
          await world.play(16);
          if (me.pose['arm' + arm] === 'reach') { reach ??= file.y; high = Math.min(high, file.y); } else { low = Math.max(low, file.y); up = Math.min(up, file.y); }
        }
        seen.push(`${id} ${dir > 0 ? 'right' : 'left'} ${arm} hand ${hand.x.toFixed(1)}/${hand.y.toFixed(1)} up ${((me.y - reach) / me.s).toFixed(1)}`);
        const bottom = (me.y - low) / me.s, tossed = (me.y - up) / me.s - hand.y;
        if (hand.y < 1.5 || (tossed < 4 && (hand.y < 4 || Math.abs(bottom - 1.5) > 1)) || high > reach - 10 * me.s || Math.abs(hand.x) > me.shapes.normal.bw / 2 + 10 || (hand.x * dir < 0 && (me.design.body.faces || armsSeen(me.design.body).length > 1))) wrong.push(`${seen.at(-1)}, down to ${bottom.toFixed(1)}, up by ${tossed.toFixed(1)}`);
        await world.until(() => me.idle, 90000);
      }
      if (world.errors.length) wrong.push(`${id}: ${world.errors[0]}`);
    } finally { await world.close(); }
  }
  t.diagnostic(seen.join('; '));
  assert.ok(seen.length > 100, `only ${seen.length} throws`);
  assert.deepEqual(wrong, []);
});

// Until it flies the file is in the hand of an arm of its own that can be seen, as large as it draws things itself.
const oneArmed = only => { const d = structuredClone(designs.duke); d.body.arms = { ...d.body.arms, only }; return d; };
for (const [what, id, change, size, at, arm] of [
  ['drawn arms', 'clawd', null, 0, 1200, 'R'], ['drawn arms, to the left', 'clawd', null, 0, 500, 'L'], ['a very small one', 'terminal', null, -2, 1200, 'R'], ['a very large one', 'terminal', null, 2, 1200, 'R'],
  ['one whose front looks to a side', 'dino', null, 0, 500, 'R'], ['one that carries a thing', 'leprechaun', null, 0, 1200, 'R'],
  ['only a right arm, to the left', 'duke', oneArmed('right'), 0, 500, 'R'], ['only a left arm, to the right', 'duke', oneArmed('left'), 0, 1200, 'R'], ['only a left arm, to the left', 'duke', oneArmed('left'), 0, 500, 'L']]) {
  test(`the throw: ${what}`, async t => {
    const { world, runtime, me } = await games(t, ['explorer', ...(change ? [] : [id])], { alive: false });
    if (change) { await runtime.addDesign({ ...change, id }); await runtime.setOnScreen(id, true); await world.play(1500); }
    const thrower = me(id);
    if (size) runtime.setCompanion(id, { size });
    world.place(id, 'window', 850); world.place('explorer', 'window', at);
    await world.play(300);
    runtime.commands.runPair(thrower, me('explorer'), basketball);
    await world.until(() => fileIn(world), 9000);
    const file = fileIn(world), key = `arm${arm}`;
    for (const end = world.now + 250; world.now < end;) {
      await world.frame();
      const hand = handPoint(thrower, arm);
      assert.deepEqual([thrower.pose[key], file.x, file.y, file.s, thrower.pose.grip], ['hold', hand.x, hand.y, thrower.s, 'none']);
    }
    const turned = thrower.view === 'side';
    assert.ok(turned ? thrower.face === Math.sign(at - 850) : armsSeen(thrower.design.body).includes(arm), 'an arm that is there');
    await world.until(() => thrower.pose[key] === 'reach', 3000);
    await world.until(() => file.y < handPoint(thrower, arm).y - 8 * thrower.s, 3000);
    await world.until(() => thrower.idle, 90000);
    assert.deepEqual([thrower.pose.grip, thrower.view, thrower.pose[key]], [null, 'front', 'side']);
    assert.deepEqual(world.errors, []);
  });
}

test('after a throw to either side what a companion carries is back in the hand that had it', async () => {
  for (const id of ['zeus', 'hermes', 'cupid', 'leprechaun']) for (const at of [1300, 400]) {
    const world = await live([id, 'explorer'], { surfaces: [LONG], width: 1900, seed: id }), me = world.me(id);
    try {
      world.place(id, 'window', 850); world.place('explorer', 'window', at);
      await world.play(300);
      const { holdArm: before } = me.pose, hands = [];
      world.runtime.commands.runPair(me, world.me('explorer'), (a, b) => basketball(a, b, 1));
      await world.until(() => me.pose.grip === 'none', 9000);
      await world.until(() => me.pose.grip !== 'none', 90000);
      for (; !me.idle; await world.frame()) hands.push(me.pose.holdArm);
      assert.ok(hands.length > 20, `${id} is on the spot for ${hands.length} frames more`);
      assert.deepEqual([...new Set(hands)], [before], `${id}, thrown to the ${at > 850 ? 'right' : 'left'}`);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});
