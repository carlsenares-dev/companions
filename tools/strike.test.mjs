// Something hits a companion (runtime/strike.js; README.md: Hitting a companion): whom it can hit, what the reaction hears of the
// moment before, where the body is when it begins, and that what it changed is put back once, whatever ends it. The
// weather that hits is a stand-in.   node --test tools/strike.test.mjs
import test, { afterEach, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { startLive, design } from './live-runtime.mjs';
import * as weather from './lib/stand-in-weather.mjs';

const { travelTo, fallDown } = await import('../engine/travel.js');
const { FLOOR, discoverUndersides } = await import('../engine/world.js');
const { wait } = await import('../engine/core.js');
const { spotPoint } = await import('../engine/companion.js');
const { clickBoxes } = await import('../engine/clickable.js');
const { hooks } = await import('../engine/hooks.js');

const { calls, plan } = weather;
let live = null, host = null, me = null, said = [];
beforeEach(() => { host = null; said = []; plan.createWeather = given => { host = given; }; });
afterEach(async () => {
  await live?.stop(); live = null;
  calls.length = 0;
  for (const name of Object.keys(plan)) delete plan[name];
});

const SHELF = { id: 'shelf', kind: 'edge', x1: 100, x2: 900, y: 400 };
async function screen({ ids = ['bit'], on = ids, surfaces = [], undersides, alive = false } = {}) {
  live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, design(id)])), weather: async () => weather, surfaces, undersides,
    options: { companions: on, alive, gatherings: 'never', initialSpots: surfaces.length ? { bit: { surfaceId: 'shelf' } } : undefined } });
  live.runtime.setOptions({ weather: { kind: 'snow' } });
  await live.step(60);
  me = live.all.bit;
  return live.runtime;
}
const run = action => live.runtime.commands.run(me, action);
const forever = async g => { for (;;) await wait(1000, g); };
// A reaction that says when it begins, stops and is put back, and lasts until it's let go (`over`).
function reaction({ start, ...more } = {}) {
  const it = { begun: null, contact: null, over: false,
    async start(g, contact) {
      said.push('begins'); it.begun = { x: me.x, y: me.y, anchor: me.anchor, rot: me.rot, jump: me.jump, gen: g.n }; it.contact = contact;
      try { if (start) await start(g, contact); else while (!it.over) await wait(30, g); } finally { said.push('stops'); }
    },
    restore(who) { assert.equal(who, me); said.push('put back'); },
    ...more };
  return it;
}
const near = (a, b, by = 0.5) => assert.ok(Math.abs(a - b) <= by, `${a} is ${b}`);

// ---------- what it hears, and where it begins ----------

test('standing: it hears what was, begins in the next frames where it stands, and afterwards goes on with its life', async () => {
  await screen();
  const { x, y, anchor } = me, it = reaction();
  assert.equal(host.hittable(me), 'yes');
  assert.equal(host.strike(me, it), true);
  await live.step(3);
  assert.deepEqual({ ...it.contact, anchor: null }, { x, y, jump: 0, rot: 0, rotAround: 'feet', anchor: null, along: null, asleep: false, hanging: false, inAir: false });
  assert.deepEqual(it.contact.anchor, anchor);
  assert.deepEqual([it.begun.x, it.begun.y, it.begun.anchor.ledge], [x, y, FLOOR]);
  assert.equal(me.idle, false);
  it.over = true;
  await live.step(5);
  assert.deepEqual(said, ['begins', 'stops', 'put back']);
  assert.ok(me.idle && me.anchor && !me.moving);
  await live.step(30);
  assert.equal(said.length, 3);
});

test('walking: it stands where it was, not where it was going', async () => {
  await screen({ surfaces: [SHELF] });
  const goal = { ledge: me.anchor.ledge, dx: 700, rest: 'stand' };
  run(g => travelTo(goal, g, 'walk'));
  assert.ok(await live.until(() => me.moving && me.along && Math.abs(me.x - 500) > 40, 60));
  const x = me.x, it = reaction();
  assert.equal(me.anchor, null);
  host.strike(me, it);
  await live.step(3);
  assert.equal(it.contact.anchor, null);
  assert.deepEqual([it.contact.along.id, it.contact.inAir], ['shelf', false]);
  near(it.contact.x, x); near(it.begun.x, x);
  assert.deepEqual([it.begun.y, it.begun.anchor?.ledge.id, me.moving], [400, 'shelf', false]);
  it.over = true;
  await live.step(5);
  near(me.x, x);
});

test('in the air: it begins there with nothing under it, and comes down when nobody else brings it down', async () => {
  await screen();
  live.runtime.commands.hold('bit', { x: 500, y: 200, pointerId: 1 });
  await live.step(3);
  live.input({ type: 'up', x: 500, y: 200, pointerId: 1 });
  assert.ok(await live.until(() => !me.held && me.moving && me.y > 330, 60));
  const { x } = me, y = me.y - me.jump, it = reaction({ start: g => wait(200, g) });
  host.strike(me, it);
  await live.step(3);
  assert.deepEqual([it.contact.anchor, it.contact.along, it.contact.inAir], [null, null, true]);
  near(it.begun.x, x); near(it.begun.y, y);
  assert.equal(it.begun.anchor, null);
  assert.ok(await live.until(() => me.anchor && me.idle, 200));
  near(me.y, FLOOR.geom().y);
  assert.deepEqual(said, ['begins', 'stops', 'put back']);
});

test('in the middle of a hop: from as high as its body was', async () => {
  await screen();
  const { x, y } = me;
  run(async g => { me.jump = 60; await forever(g); });
  await live.step(3);
  const it = reaction();
  host.strike(me, it);
  await live.step(3);
  assert.deepEqual([it.contact.jump, it.contact.y, !!it.contact.anchor, it.contact.inAir], [60, y, true, true]);
  assert.deepEqual(it.begun, { ...it.begun, x, y: y - 60, jump: 0, anchor: null });
});

test('a step or a little hop that lifts it is no flight: it stands there', async () => {
  await screen();
  const { x, y } = me;
  run(async g => { me.jump = 3 * me.s; await forever(g); });
  await live.step(3);
  const it = reaction();
  host.strike(me, it);
  await live.step(3);
  assert.equal(it.contact.inAir, false);
  assert.deepEqual([it.begun.x, it.begun.y, it.begun.jump, it.begun.anchor.ledge], [x, y, 0, FLOOR]);
});

test('on its way through the air to another surface: it is not there yet', async () => {
  await screen({ surfaces: [SHELF] });
  const ledge = me.anchor.ledge;
  run(async g => { Object.assign(me, { moving: true, anchor: null, along: ledge, x: 1000, y: 600 }); await forever(g); });
  await live.step(3);
  const it = reaction();
  host.strike(me, it);
  await live.step(3);
  assert.equal(it.contact.inAir, true);
  assert.deepEqual([it.begun.x, it.begun.y, it.begun.anchor], [1000, 600, null]);
});

// Hanging by its feet, in the way of a bat.
const UNDER = { id: 'under', ownerId: null, x1: 300, x2: 700, y: 200, room: 600, scale: 3 };
function hangUp() {
  const [ledge] = discoverUndersides();
  assert.equal(ledge.id, 'under');
  run(async g => {
    Object.assign(me, { moving: false, anchor: { ledge, dx: 100, rest: 'hang' }, x: 400, y: 200 }); me.rot = Math.PI + 0.05; me.sleeping = true;
    await forever(g);
  });
  return { ledge, long: (me.shape.bh + me.shape.leg) * me.s };
}

test('hanging: it lets go, upright where its body was, with nothing under it', async () => {
  await screen({ undersides: [UNDER] });
  const { long } = hangUp();
  await live.step(3);
  const it = reaction();
  host.strike(me, it);
  await live.step(3);
  assert.deepEqual([it.contact.hanging, it.contact.asleep, it.contact.x, it.contact.y, it.contact.rot], [true, true, 400, 200, Math.PI + 0.05]);
  assert.deepEqual(it.begun, { ...it.begun, x: 400, y: 200 + long, rot: 0, anchor: null });
  assert.equal(me.sleeping, false);
});

test("hanging, with keep: 'hanging': it goes on hanging as it did, also when the reaction is over", async () => {
  await screen({ undersides: [UNDER] });
  const { ledge } = hangUp();
  await live.step(3);
  const it = reaction({ keep: 'hanging' });
  host.strike(me, it);
  await live.step(5);
  assert.deepEqual(it.begun, { ...it.begun, x: 400, y: 200, rot: Math.PI + 0.05 });
  assert.equal(it.begun.anchor.ledge, ledge);
  assert.equal(me.sleeping, false);
  it.over = true;
  await live.step(60);
  assert.deepEqual([me.anchor?.ledge, me.x, me.y, me.rot, me.moving], [ledge, 400, 200, Math.PI + 0.05, false]);
});

test('with a life of its own it lets go after a while, and comes down from where it hung', async () => {
  await screen({ undersides: [UNDER], alive: true });
  const { ledge } = hangUp();
  await live.step(3);
  host.strike(me, reaction({ keep: 'hanging', start: g => wait(200, g) }));
  await live.step(60);
  assert.deepEqual([me.anchor?.ledge, me.idle], [ledge, false], 'it still hangs, and nobody asks it to play');
  const tall = (me.shape.bh + me.shape.leg) * me.s, ys = [];
  assert.ok(await live.until(() => { ys.push(me.y); return !me.anchor && me.rot === 0; }, 600), 'it lets go');
  assert.ok(Math.max(...ys) <= 200 + 1.2 * tall, 'turning over where it hung');
  assert.ok(await live.until(() => me.anchor?.ledge === FLOOR && !me.moving, 300), 'it came down');
  assert.deepEqual(live.errors, []);
});

test("standing, with keep: 'hanging': as without", async () => {
  await screen();
  const { x, y } = me, it = reaction({ keep: 'hanging' });
  me.rot = 0.3;
  host.strike(me, it);
  await live.step(3);
  assert.deepEqual([it.begun.x, it.begun.y, it.begun.rot, it.contact.rot], [x, y, 0, 0.3]);
});

// ---------- whom it can hit ----------

const at = () => { const q = clickBoxes(me.hit)[0]; return { x: q.x + q.width / 2, y: q.y + q.height / 2, pointerId: 1 }; };
const together = async (gs) => { for (;;) await wait(1000, gs[0]); };
const NOT_HIT = {
  'off screen': ['no', () => live.runtime.setOnScreen('bit', false)],
  'just pressed': ['no', () => live.input({ type: 'down', ...at() })],
  'in the hand': ['no', async () => { live.runtime.commands.hold('bit', { x: 500, y: 200, pointerId: 1 }); await live.step(3); assert.ok(me.held); }],
  'at home': ['no', () => { me.atHome = true; }],
  'riding along out of sight': ['no', () => { me.riding = true; }],
  'hardly to be seen': ['no', () => { me.alpha = 0.49; }],
  'while the runtime is paused': ['no', () => live.runtime.pause()],
  'in a group': ['busy', () => live.runtime.commands.runGroup([me, live.all.duck], together)],
  'the host of a party, before it began': ['busy', () => { me.hosting = true; }],
  'dancing': ['busy', () => { me.dancing = true; }],
  'in a Show me': ['busy', async () => { live.runtime.showMe.play('bit', 'nap'); await live.step(2); }],
  'waiting for its part in one': ['busy', async () => { live.runtime.showMe.play('duck', 'party.join', { with: 'bit' }); await live.step(1); }],
  'busy with the chat': ['busy', () => live.runtime.commands.setBusy('bit', true)],
};
for (const [how, [why, begin]] of Object.entries(NOT_HIT)) {
  test(`${how}: ${why}, and nobody is touched`, async () => {
    await screen({ ids: ['bit', 'duck'] });
    await begin();
    const it = reaction(), before = [me.gen, me.x, me.y, me.idle, live.all.duck.gen];
    assert.equal(host.hittable(me), why);
    assert.equal(host.strike(me, it), false);
    assert.deepEqual([me.gen, me.x, me.y, me.idle, live.all.duck.gen], before);
    if (how.includes('paused')) live.runtime.resume();
    me.hosting = false;
    await live.step(3);
    assert.deepEqual(said, []);
  });
}

test('one that only visits, and one that has let go again', async () => {
  const runtime = await screen({ ids: ['duck', 'bit'], on: ['duck'] });
  runtime.showMe.play('bit', 'nap');
  await live.until(() => live.cast.includes(me), 30);
  assert.equal(host.hittable(me), 'busy');
  assert.equal(host.hittable(live.all.duck), 'yes');
});

test('after the weather has ended it hits nobody', async () => {
  await screen();
  plan.step = () => { throw new Error('broken'); };
  await live.step();
  assert.equal(host.strike(me, reaction()), false);
});

// ---------- putting back ----------

const END = {
  'another run': () => run(async () => { said.push('next'); }),
  'a click': () => { live.input({ type: 'down', ...at() }); live.input({ type: 'up', ...at() }); },
  'the person picks it up': () => { const p = at(); live.input({ type: 'down', ...p }); live.input({ type: 'move', ...p, x: p.x + 30 }); },
  'the host puts it in the hand': () => live.runtime.commands.hold('bit', { x: 500, y: 200, pointerId: 1 }),
  'a game with a friend': () => live.runtime.commands.runGroup([me, live.all.duck], async gs => { said.push('next'); await together(gs); }),
  'its ground is gone': ({ surfaces }) => { surfaces.length = 0; },
  'the activity Still': () => live.runtime.setCompanion('bit', { activity: 'still' }),
};
// Before its first wait (it never began), and in the middle of it.
for (const [how, end] of Object.entries(END)) for (const begun of [true, false]) {
  test(`${how} ends it ${begun ? 'on the way' : 'before it began'}: put back once, before that begins`, async () => {
    const surfaces = [SHELF];
    await screen({ ids: ['bit', 'duck'], surfaces });
    host.strike(me, reaction());
    if (begun) { await live.step(3); assert.deepEqual(said, ['begins']); }
    end({ surfaces });
    await live.step(12);
    assert.deepEqual(said.filter(w => w !== 'next'), begun ? ['begins', 'stops', 'put back'] : ['put back']);
    if (said.includes('next')) assert.equal(said.at(-1), 'next');
    assert.deepEqual(live.errors, []);
  });
}

test('while it reacts nobody takes it along for something of their own; afterwards they do', async () => {
  await screen({ ids: ['bit', 'fox'] });
  const { fox } = live.all, it = reaction();
  let went = 0;
  const asks = () => hooks.takeAlong(fox, [me], async () => { went++; });
  host.strike(me, it);
  assert.equal(asks(), false, 'before it begins');
  await live.step(3);
  assert.equal(asks(), false, 'in the middle of it');
  assert.equal(hooks.takeAlong(me, [fox], async () => { went++; }), false, 'nor does it take somebody along');
  await live.step(3);
  assert.deepEqual([said, went], [['begins'], 0]);
  it.over = true;
  await live.until(() => me.idle && fox.idle);
  assert.equal(asks(), true);
  await live.step(3);
  assert.equal(went, 1);
});

test('hit again while it reacts: each is put back once, the first before the second begins', async () => {
  await screen();
  host.strike(me, reaction());
  await live.step(3);
  const it = reaction({ restore: () => said.push('second put back') });
  assert.equal(host.strike(me, it), true);
  await live.step(4);
  assert.deepEqual(said, ['begins', 'stops', 'put back', 'begins']);
  it.over = true;
  await live.step(4);
  assert.deepEqual(said.slice(4), ['stops', 'second put back']);
});

const GONE = {
  'taken off the screen': () => live.runtime.setOnScreen('bit', false),
  'removed for good': () => live.runtime.removeDesign('bit'),
  'handed to another screen': () => live.runtime.commands.remove('bit'),
};
for (const [how, end] of Object.entries(GONE)) {
  test(`${how}: put back at once`, async () => {
    await screen();
    host.strike(me, reaction());
    await live.step(3);
    end();
    assert.deepEqual(said, ['begins', 'put back'], 'before anything else happens');
    await live.step(5);
    assert.deepEqual(said, ['begins', 'put back', 'stops']);
  });
}

test('it fails while it is drawn: put back in that frame', async () => {
  await screen({ ids: ['bit', 'duck'] });
  host.strike(me, reaction());
  await live.step(3);
  me.pose.swap = () => { throw new Error('broken'); };
  await live.step();
  assert.deepEqual(live.failed().map(c => c.id), ['bit']);
  assert.equal(said.filter(w => w === 'put back').length, 1);
});

test('a new design takes its place: the old one is put back, the new one goes on', async () => {
  const runtime = await screen();
  host.strike(me, reaction());
  await live.step(3);
  const change = runtime.replaceDesign('bit', design('bit'));
  await live.step(10);
  assert.equal(await change, true);
  assert.equal(said.filter(w => w === 'put back').length, 1);
  assert.notEqual(live.all.bit, me);
  assert.ok(live.cast.includes(live.all.bit));
});

test('the runtime goes: put back once, while the weather is still there', async () => {
  await screen();
  plan.destroy = () => said.push('the weather goes');
  host.strike(me, reaction());
  await live.step(3);
  await live.stop(); live = null;
  assert.deepEqual(said, ['begins', 'stops', 'put back', 'the weather goes']);
});

test('the weather ends: the reaction goes on by itself, and is put back', async () => {
  await screen();
  const it = reaction();
  host.strike(me, it);
  await live.step(3);
  live.runtime.setOptions({ weather: { kind: 'off' } });
  await live.step(3);
  assert.equal(calls.at(-1)[0], 'destroy');
  it.over = true;
  await live.step(3);
  assert.deepEqual(said, ['begins', 'stops', 'put back']);
});

// What a reaction may leave behind on it, however it ends.
const TILTED = { rot: 0.7, rotAround: 'center', sink: 0.4, bob: 3, alpha: 0.6 };
const POSED = { eyes: 'closed', legs: 'kick', armL: 'up' };
const LEAVES = {
  'simply ends': async () => {},
  'ends in an error': async () => { throw new Error('broken'); },
  'waits, then ends in an error': async g => { await wait(100, g); throw new Error('broken'); },
};
const looks = () => ({ rot: me.rot, rotAround: me.rotAround, sink: me.sink, jump: me.jump, alpha: me.alpha, eyes: me.pose.eyes, legs: me.pose.legs, armL: me.pose.armL });
for (const [how, ends] of Object.entries(LEAVES)) for (const alive of [false, true]) for (const hangs of [false, true]) {
  test(`a reaction that leaves it tilted and sunk and ${how}: ${hangs ? 'it hangs' : 'it stands'} as before, ${alive ? 'with' : 'without'} a life of its own`, async () => {
    await screen({ undersides: [UNDER], alive });
    if (hangs) hangUp();
    await live.step(3);
    const before = looks(), { anchor } = me;
    let ended = 0;
    host.strike(me, { keep: 'hanging', restore: () => { ended++; }, start: async g => {
      if (hangs) before.rot = me.rot;
      Object.assign(me, TILTED, { jump: 9 }); Object.assign(me.pose, POSED);
      await ends(g);
    } });
    assert.ok(await live.until(() => ended, 20));
    if (alive && !hangs && me.pose.eyes !== 'closed') before.eyes = me.pose.eyes;   // (where it looks is its life's again)
    assert.deepEqual(looks(), { ...before, rotAround: 'feet' });
    assert.equal(me.anchor.ledge, anchor.ledge);
    await live.step(3);
    assert.deepEqual([me.rot, me.sink, me.jump], [before.rot, 0, 0]);
    assert.equal(ended, 1);
  });
}

test('hanging and hit again while it is still tilted: in the end it hangs as before the first', async () => {
  await screen({ undersides: [UNDER] });
  hangUp();
  await live.step(3);
  const before = looks(), hit = () => reaction({ keep: 'hanging', start: async g => { Object.assign(me, TILTED); Object.assign(me.pose, POSED); await wait(400, g); } });
  before.rot = me.rot;
  for (let i = 0; i < 3; i++) { host.strike(me, hit()); await live.step(4); }
  assert.notEqual(me.rot, before.rot);
  assert.ok(await live.until(() => said.filter(w => w === 'put back').length === 3, 60));
  await live.step(3);
  assert.deepEqual(looks(), { ...before, rotAround: 'feet' });
});

// ---------- what goes wrong ----------

for (const what of ['start', 'restore']) {
  test(`an error in ${what} is the weather's: that is over, and the companion goes on`, async () => {
    await screen();
    const it = reaction({ [what]: async () => { throw new Error('broken'); } });
    if (what === 'restore') it.restore = () => { said.push('put back'); throw new Error('broken'); };
    it.over = true;
    host.strike(me, it);
    await live.step(6);
    assert.equal(said.filter(w => w === 'put back').length, 1);
    assert.deepEqual(live.errors.map(e => e.message), ['broken']);
    assert.equal(live.changes.filter(c => c.type === 'weather-failed').length, 1);
    assert.deepEqual(live.failed(), []);
    assert.ok(live.cast.includes(me) && me.idle);
  });
}

test('one without a restore, and one that brings it down itself', async () => {
  await screen({ surfaces: [SHELF] });
  host.strike(me, { start: async g => { me.anchor = null; me.x = 950; await fallDown(g); } });
  await live.until(() => me.idle, 200);
  assert.deepEqual([me.anchor.ledge, live.errors], [FLOOR, []]);
  near(spotPoint(me, me.anchor).x, me.x);
});
