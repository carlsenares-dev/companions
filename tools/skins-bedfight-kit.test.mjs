// What the two bring, where it takes them, and what happens if a blow gets there first.
import test from 'node:test';
import assert from 'node:assert/strict';
import { all, beats, fight, FLOOR, ours, over, ready, RULES, WINDOW } from './lib/bedfights.mjs';

const windowTop = { screen: WINDOW, on: 'window' };
const using = name => ({ kinds: ['wool', 'stone'], brings: [name], rush: 0 });
const beforeHalf = async ({ world, D }, what) => {
  await world.until(() => all(D, what).length || D.result, RULES.last / 2);
  const event = all(D, what)[0];
  assert.ok(event && event.t < RULES.last / 2, `${what} missing or late in ${D.beds.told.map(e => e.what).join(', ')}`);
  return event;
};

for (const name of ['speed', 'leap', 'unseen']) test(`${name} takes it to the other cover, empty handed while unseen`, async () => {
  await fight(name, using(name), async run => {
    const { D, world } = run, q = D.beds.sides.find(p => p.has.food === name);
    if (name === 'speed') beats(D, q.foe);
    RULES.brings.length = 0;
    assert.equal((await beforeHalf(run, 'drank')).name, name);
    if (name === 'unseen') {
      assert.ok(q.me.veil);
      assert.equal(q.held.shown, false);
      await world.until(() => all(D, 'at prints').length, 3000);
    }
    const arrived = await beforeHalf(run, 'arrived');
    assert.equal(arrived.name, name);
    assert.ok(arrived.t - all(D, 'drinks')[0].t >= 880);
    if (name === 'leap') assert.ok(D.ground.feet(q.me) > 8 * q.s);
    if (name === 'speed') {
      assert.equal(all(D, 'back').length, 0);
      assert.ok(D.beds.moves.sees(q).goal < 4.5, 'at the foot of the cover');
    }
    assert.ok(!q.me.veil);
    assert.equal(q.has.food, null);
  });
});

test('one bite with one hit left buys just one more hit', async () => {
  await fight('hungry', using('fruit'), async run => {
    const { D } = run, q = D.beds.sides.find(p => p.has.food);
    q.f.hp = 1;
    const event = await beforeHalf(run, 'ate');
    assert.equal(event.hits, 2);
    assert.ok(event.t - all(D, 'bites')[0].t >= 980);
    assert.equal(q.has.food, null);
  });
});

test('a stagger at sword range is no time for a pear, a wall buys that time', async () => {
  await fight('a place to eat', { brings: [] }, async run => {
    await ready(run);
    const { D, left } = run;
    const { moves } = D.beds;
    left.has.food = 'fruit';
    left.f.hp = 1;
    const k = { ...moves.sees(left), stunned: true, far: 1.8, walled: false };
    const [, likes] = moves.ROWS.find(([name]) => name === 'takes a mouthful');
    assert.equal(likes(left, k), 0);
    assert.ok(likes(left, { ...k, walled: true }) > 0);
  });
});

for (const name of ['fruit', 'speed']) test(`a hit knocks the ${name} out of its hand`, async () => {
  await fight(`drops ${name}`, { brings: [], rush: 0 }, async run => {
    const { world, D, left, right } = run;
    left.has.food = name;
    if (name === 'speed') beats(D, right);
    else {
      assert.equal(D.beds.moves.ROWS.find(([title]) => title === 'takes a mouthful')[1](left, D.beds.moves.sees(left)), 0);
      left.f.hp = 1;
      right.next = world.now + 3000;
    }
    await beforeHalf(run, name === 'fruit' ? 'bites' : 'drinks');
    await world.play(190);
    D.beds.hurts(left, 1, { x: left.me.x, y: left.me.y - 7 * left.s }, 'ball', [-36, 44]);
    await world.play(80);
    assert.ok(ours().includes('spilt'));
    assert.equal(all(D, 'dropped')[0]?.name, name);
    await world.play(1100);
    assert.equal(all(D, 'ate').length + all(D, 'drank').length, 0);
    assert.ok(!ours().includes('spilt'));
  });
});

for (const [name, hit] of [['bow', 'pierced'], ['rod', 'hooked']]) test(`${name} hits and sends the other one the right way`, async () => {
  await fight(name, using(name), async run => {
    const { D } = run;
    const event = await beforeHalf(run, hit), q = D.beds.sides.find(p => p.me.design.id === event.who);
    assert.equal(all(D, 'shot')[0].kind, name);
    const way = Math.sign(q.foe.me.x - q.me.x);
    assert.ok(q.foe.b.vx * way * (name === 'bow' ? 1 : -1) > 0);
    assert.equal(all(D, 'hurt').at(-1).n, name === 'bow' ? 1 : 0);
  });
});

for (const name of ['save', 'fall']) test(`${name} at a window with room below`, async () => {
  await fight(name, using(name), async run => {
    const { D, world } = run, event = await beforeHalf(run, 'over edge');
    const q = D.beds.sides.find(p => p.me.design.id === event.who);
    await world.until(() => D.ground.feet(q.me) < -5 * q.s, 1800);
    if (name === 'fall') {
      const fell = await beforeHalf(run, 'fell');
      assert.equal(q.state, 'out');
      await world.until(() => q.me.alpha === 0 && ours().includes('light'), 80);
      await world.until(() => q.state === 'up' && q.me.anchor, 5500);
      assert.ok(Math.abs(all(D, 'back').find(e => e.who === q.me.design.id && e.t >= fell.t).t - fell.t - RULES.back[0]) < 120);
    } else {
      await beforeHalf(run, 'saved');
      assert.ok([2, 3].includes(all(D, 'foothold').length));
      assert.equal(all(D, 'out').length, 0);
      assert.ok(D.ground.feet(q.me) >= 0);
    }
    assert.ok(!ours().includes('foothold'));
  }, windowTop);
});

test('no fall on a floor or over another surface too close below', async () => {
  const close = { ...WINDOW, surfaces: [...WINDOW.surfaces, { id: 'below', kind: 'edge', x1: 0, x2: 1600, y: 600 }] };
  for (const screen of [FLOOR, close]) await fight('no fall', using('fall'), async run => {
    const { D } = run;
    assert.ok(D.beds.sides.every(q => !D.beds.kit.edge(q)));
    await over(run);
    assert.equal(all(D, 'over edge').length, 0);
  }, { screen, on: screen === FLOOR ? 'floor' : 'window' });
});

for (const [how, what] of [['edge', 'fell'], ['arrow', 'pierced'], ['blast', 'blast']]) test(`with its bed gone, beaten by ${how}`, async () => {
  await fight(how, { brings: [], kinds: ['wool', 'stone'], ends: [how], rush: 0 }, async run => {
    const { world, D, right } = run;
    right.cover.breaks(world.now);
    right.f.hp = 1;
    await over(run);
    assert.equal(all(D, 'ends')[0]?.how, how);
    const last = all(D, what).at(-1);
    assert.ok(last);
    if (how === 'blast') assert.ok(last.hit.some(([who]) => who === last.who));
    assert.equal(all(D, 'back').length, 0);
    assert.deepEqual(ours(), []);
  }, how === 'edge' ? windowTop : {});
});
