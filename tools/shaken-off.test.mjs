// Whoever is on a window that a person drags (runtime/shake.js): at a normal pace they ride along as ever, quickly they hold on, and shaken too much
// they fly off and come down like anybody who falls. The runtime with a made-up window; when it is too much: tools/shake.test.mjs.
//   node --test tools/shaken-off.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';

const { arrive, fallDown, travelTo } = await import('../engine/travel.js');
const { sleep } = await import('../engine/acts.js');
const { wait } = await import('../engine/core.js');
const { snapShape, spotPoint, baseOf } = await import('../engine/companion.js'), { middleAt } = await import('../engine/thrown.js');
const { discoverLedges, discoverUndersides, FLOOR } = await import('../engine/world.js');
const { createGrip, holdsOn, brace } = await import('../engine/holdon.js');
const { hooks } = await import('../engine/hooks.js');

const W = 1600, FLOOR_Y = 880, WINDOW = [200, 500, 1100, 720];
const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
// To and fro `hz` times a second, `far` points each way.
const saw = (far = 300, hz = 3) => t => { const k = (t * hz / 1000) % 1; return { x: far * (k < 0.5 ? 2 * k : 2 - 2 * k) }; };

// A screen with one window, the app, and these companions on it (`on`: 'top', 'under' or 'floor'). `more`: edges that stay where they are.
async function desk(t, ids, { window = WINDOW, on = 'top', more = [], ...options } = {}) {
  let [l, top, r, b] = window, look = null, open = true, world = null;
  const snapshot = () => ({ viewport: { width: W, height: 900, dpr: 1 }, floor: { y: FLOOR_Y }, home: null,
    surfaces: [...(open ? [{ id: 'app:top', ownerId: 'app', kind: 'edge', x1: l + 4, x2: r - 4, y: top }] : []), ...more],
    undersides: open ? [{ id: 'app:under', ownerId: 'app', x1: l + 4, x2: r - 4, y: b, room: FLOOR_Y - b }] : [],
    occluders: open ? [{ id: 'app', z: 5, l, t: top, r, b, ...(look && { look }) }] : [] });
  world = await live(ids, { width: W, seed: 'shaken off', host: { world: { snapshot } }, ...options });
  t.after(() => world.close());
  await world.until(() => ids.every(id => world.me(id).idle));
  const everyone = ids.map(id => world.me(id));
  everyone.forEach((me, i) => {
    const ledge = on === 'floor' ? FLOOR : (on === 'under' ? discoverUndersides() : discoverLedges()).find(q => q.id === `app:${on}`), { x1, x2 } = ledge.geom();
    arrive(me, { ledge, dx: (x2 - x1) * (i + 1) / (ids.length + 1), rest: on === 'under' ? 'hang' : 'stand' }); snapShape(me);
  });
  const said = { looks: [] };
  // Everything as it is drawn, frame by frame, and where the middle of each body shows.
  world.runtime.on('draw', now => said.looks.push(new Map(everyone.map(me => [me, { rot: me.rot, jump: me.jump, eyes: me.pose.eyes, armL: me.pose.armL,
    armR: me.pose.armR, legs: me.pose.legs, ...middleAt(me, now) }]))));
  return Object.assign(said, { world, everyone, me: everyone[0],
    left: () => l, top: () => top, close() { open = false; look = null; },
    by: (me = everyone[0]) => me.x - l,
    // The person drags it to where path(ms) says ({ x, y } from where it is now), for `ms` or until `stops()`, seen every `every` ms. `held`: false: it moves by itself.
    async drag(path, ms, { every = 16, held = true, stops = () => false, each = () => {} } = {}) {
      const from = [l, top], start = world.now;
      for (let seen = -Infinity; world.now - start < ms && !stops();) {
        const at = world.now - start;
        if (at - seen >= every) {
          const { x = 0, y = 0 } = path(at), wide = r - l, high = b - top;
          seen = at; l = from[0] + x; top = from[1] + y; r = l + wide; b = top + high;
          look = held ? { at: world.now, x: l, y: top, w: wide, h: high } : null;
        }
        await world.frame();
        each();
      }
    },
    letGo() { look = null; },
    // The system puts it somewhere else, without the person.
    jumps({ x = 0, y = 0 }) { l += x; r += x; top += y; b += y; look = null; },
    // Shakes it until `done()`.
    async shake(done, far) { await this.drag(saw(far), 3000, { stops: done }); assert.ok(done(), 'it was shaken enough for that'); },
    // Until everybody is down again and does nothing any more.
    async settled(...them) { await world.until(() => (them.length ? them : everyone).every(me => me.anchor && !me.moving && !me.fall && me.idle), 30000); },
  });
}
const flies = me => !!me.fall?.thrown;
// Nothing of it is left on a companion that rests again.
function clean({ world }, me) {
  assert.deepEqual([me.rot, me.jump, me.bob, me.rotAround, me.braced, me.fall, me.held], [0, 0, 0, 'feet', 0, null, false], me.design.id);
  assert.ok(![...world.runtime.inspect.props].some(p => p.owner === me), 'and nothing it had with it');
  const at = spotPoint(me, me.anchor);
  near(me.x, at.x, 0.5, 'where it rests'); near(me.y, at.y, 0.5, 'and how high');
}

for (const every of [16, 50]) test(`at a normal pace they ride along, as far as it goes, seen every ${every} ms`, async t => {
  const d = await desk(t, ['bit', 'terminal'], { window: [20, 500, 820, 720] }), was = d.everyone.map(me => [me.gen, d.by(me), me.anchor]);
  await d.drag(at => ({ x: 0.9 * at, y: 0.05 * at }), 800, { every, each: () => d.everyone.forEach((me, i) => near(d.by(me), was[i][1], 0.5, 'its place on the window')) });
  await d.drag(at => ({ x: -0.9 * at }), 800, { every });
  assert.deepEqual(d.everyone.map((me, i) => [me.gen === was[i][0], me.anchor === was[i][2], me.braced]), [[true, true, 0], [true, true, 0]]);
  assert.ok(d.looks.every(look => d.everyone.every(me => look.get(me).rot === 0)), 'and nobody leans');
  assert.deepEqual(d.world.errors, []);
});

test('quickly they hold on: that is only how they look, and what they do goes on', async t => {
  const d = await desk(t, ['terminal'], { window: [20, 500, 820, 720] }), { me } = d, before = { ...me.pose };
  let beats = 0;
  d.world.runtime.commands.run(me, async g => { for (;;) { await wait(20, g); beats++; } });
  await d.world.play(100);
  const { gen, anchor } = me, by = d.by(), counted = beats;
  d.looks.length = 0;
  await d.drag(at => ({ x: 2.2 * at }), 320, { each: () => { assert.equal(me.rot, 0, 'only while it is drawn'); assert.deepEqual({ ...me.pose, blink: false }, { ...before, blink: false }); } });
  near(d.by(), by, 0.5, 'its place on the window');
  const leant = d.looks.map(look => look.get(me)).at(-1);
  assert.ok(leant.rot < -0.05 && leant.rot > -0.35, `it leans back as the window goes to the right: ${leant.rot}`);
  assert.deepEqual([leant.eyes, leant.legs], ['wide', 'spread']);
  assert.ok(['hold', 'reach'].includes(leant.armL) && ['hold', 'reach'].includes(leant.armR));
  assert.ok(me.braced !== 0, 'a host knows that it moves');
  // And back again: the other way.
  await d.drag(at => ({ x: -2.2 * at }), 320);
  assert.ok(d.looks.at(-1).get(me).rot > 0.05);
  await d.world.play(900);
  assert.deepEqual([d.looks.at(-1).get(me).rot, me.braced], [0, 0], 'the window stands still, and it is itself again');
  assert.deepEqual([me.gen, me.anchor], [gen, anchor]);
  assert.ok(beats > counted + 20, 'it never stopped what it does');
  assert.deepEqual(d.world.errors, []);
});

for (const every of [16, 50]) test(`shaken to and fro, seen every ${every} ms, it flies off from where it is seen, comes down and is itself again`, async t => {
  const d = await desk(t, ['terminal']), { me } = d;
  d.looks.length = 0;
  await d.drag(saw(), 900, { every, stops: () => flies(me) });
  assert.ok(flies(me), 'within the second');
  d.letGo();
  await d.settled();
  await d.world.play(200);
  clean(d, me);
  // The window goes some 30 points a frame, and nobody flies as quickly as that: it is nowhere else from one frame to the next.
  const way = d.looks.map(look => look.get(me)), jumps = way.slice(1).map((q, i) => Math.hypot(q.x - way[i].x, q.y - way[i].y)), most = Math.ceil(every / 16) * 30 + 16;
  assert.ok(Math.max(...jumps) <= most, `${Math.max(...jumps)} points in one frame`);
  assert.ok(way.some(q => Math.abs(q.rot) > 3), 'it turned over on the way');
  assert.ok(way.every(q => q.x > 0 && q.x < W && q.y > 0 && q.y < FLOOR_Y), 'on the screen all the way');
  assert.deepEqual(d.world.errors, []);
});

test('it comes down on what is there: the window again, an edge below, or the floor', async t => {
  const shelf = { id: 'shelf', kind: 'edge', x1: 0, x2: W, y: 700 }, d = await desk(t, ['bit', 'terminal', 'chrome'], { window: [500, 420, 900, 560], more: [shelf] });
  await d.shake(() => d.everyone.some(flies), 300);
  d.letGo();
  await d.settled();
  for (const me of d.everyone) { clean(d, me); assert.ok(['app:top', 'shelf'].includes(baseOf(me.anchor).id), baseOf(me.anchor).id); }
  assert.deepEqual(d.world.errors, []);
});

test('from high up one that has a parachute opens it, once it has turned over', async t => {
  // (One that a person made: ours go by their own ways only, and come down without one.)
  const id = 'my-robin0000001', { travel, ...moves } = designs.terminal.moves;
  designs[id] = { ...designs.terminal, id, moves };
  t.after(() => { delete designs[id]; });
  const d = await desk(t, [id], { window: [200, 200, 1100, 420] }), { me } = d;
  await d.shake(() => flies(me));
  d.close();                                                 // (nothing between it and the floor)
  let open = 0, turned = 0;
  await d.world.until(() => { open = Math.max(open, me.chute); if (me.chute) turned = Math.max(turned, Math.abs(me.rot)); return me.anchor; }, 20000);
  assert.deepEqual([open, turned, baseOf(me.anchor)], [1, 0, FLOOR]);
  await d.settled();
  clean(d, me);
  assert.deepEqual(d.world.errors, []);
});

test('several on one window don\'t go in step', async t => {
  const d = await desk(t, ['bit', 'terminal', 'chrome', 'explorer', 'snail']), when = new Map(), ways = new Set();
  await d.shake(() => { for (const me of d.everyone) if (flies(me) && !when.has(me)) { when.set(me, d.world.now); ways.add(me.fall.thrown.away.toFixed(3)); } return when.size === 5; });
  const times = [...when.values()];
  assert.ok(new Set(times).size >= 3, `they go at ${times}`);
  assert.ok(Math.max(...times) - Math.min(...times) <= 250, 'and all within a moment');
  assert.equal(ways.size, 5, 'each a little differently');
  d.letGo();
  await d.settled();
  for (const me of d.everyone) clean(d, me);
  assert.deepEqual(d.world.errors, []);
});

test('whoever sleeps goes on sleeping as long as they hold on, and wakes up when they fly off', async t => {
  const d = await desk(t, ['terminal'], { window: [20, 500, 820, 720] }), { me } = d, head = me.outfit.head;
  d.world.runtime.commands.run(me, g => sleep(g, () => false));
  await d.world.until(() => me.sleeping, 20000);
  const { gen } = me;
  await d.drag(at => ({ x: 2.2 * at }), 320);
  assert.deepEqual([me.sleeping, me.gen, d.looks.at(-1).get(me).eyes], [true, gen, 'sleep']);
  assert.ok(d.looks.at(-1).get(me).rot < -0.05, 'leaning');
  await d.world.play(400);
  await d.shake(() => flies(me), 400);
  assert.deepEqual([me.sleeping, me.outfit.head], [false, head]);
  d.letGo();
  await d.settled();
  clean(d, me);
  assert.deepEqual(d.world.errors, []);
});

test('what some do together ends for all of them, and each of them flies off', async t => {
  const d = await desk(t, ['bit', 'terminal', 'chrome']), flew = new Set();
  let ended = 0;
  d.world.runtime.commands.runGroup(d.everyone, async gs => { try { for (;;) await Promise.all(gs.map(g => wait(50, g))); } finally { ended++; } });
  await d.world.play(200);
  assert.equal(ended, 0);
  await d.shake(() => { for (const me of d.everyone) if (flies(me)) flew.add(me); return flew.size === 3; });
  assert.equal(ended, 1);
  d.letGo();
  await d.settled();
  for (const me of d.everyone) clean(d, me);
  assert.deepEqual(d.world.errors, []);
});

test('who hangs under a window goes along with it when it is dragged, holds on, and flies off as well', async t => {
  const d = await desk(t, ['bat'], { on: 'under', window: [20, 300, 820, 520] }), { me } = d, by = d.by(), { gen } = me;
  await d.drag(at => ({ x: 0.9 * at, y: 0.1 * at }), 500, { each: () => { near(d.by(), by, 0.5, 'its place'); near(me.y, d.top() + 220, 0.5, 'its height'); } });
  assert.deepEqual([me.gen, me.anchor.rest], [gen, 'hang']);
  await d.drag(at => ({ x: -2.2 * at }), 200);
  const { rot } = d.looks.at(-1).get(me);
  assert.ok(rot < Math.PI - 0.05 && rot > Math.PI - 0.45, `what hangs down stays behind, to the right: ${rot}`);
  assert.equal(me.gen, gen);
  await d.shake(() => flies(me), 400);
  d.letGo();
  await d.settled();
  clean(d, me);
  assert.notEqual(me.anchor.rest, 'hang');
  assert.deepEqual(d.world.errors, []);
});

test('a window that nobody drags is as ever, however it goes: who stands on it rides along, and who hangs there lets go', async t => {
  const d = await desk(t, ['terminal', 'bat']), [stands, hangs] = d.everyone, under = discoverUndersides()[0];
  arrive(hangs, { ledge: under, dx: 500, rest: 'hang' }); snapShape(hangs);
  const { gen } = stands, by = d.by(stands);
  await d.drag(saw(), 1500, { held: false, each: () => near(d.by(stands), by, 0.5, 'its place') });
  assert.deepEqual([stands.gen, stands.braced], [gen, 0]);
  assert.notEqual(hangs.anchor?.rest, 'hang');
  assert.deepEqual(d.world.errors, []);
});

test('one on the floor, or on another window, has nothing to do with it', async t => {
  const other = { id: 'other', ownerId: 'other', kind: 'edge', x1: 0, x2: 250, y: 300 }, d = await desk(t, ['terminal', 'bit'], { on: 'floor', more: [other] }), [, bit] = d.everyone;
  arrive(bit, { ledge: discoverLedges().find(l => l.id === 'other'), dx: 120, rest: 'stand' });
  const gens = d.everyone.map(me => me.gen);
  await d.drag(saw(), 1500);
  assert.deepEqual(d.everyone.map(me => me.gen), gens);
  assert.ok(d.looks.every(look => d.everyone.every(me => look.get(me).rot === 0)));
});

// Four on a window that was shaken enough: the first of them flies, and one that is about to is given back. (The window stays in the hand, and is held still.)
async function aboutToFly(t) {
  const d = await desk(t, ['bit', 'terminal', 'chrome', 'explorer']), gens = new Map(d.everyone.map(me => [me, me.gen]));
  await d.shake(() => d.everyone.some(me => me.gen !== gens.get(me)));
  const next = d.everyone.find(me => me.gen === gens.get(me));
  assert.ok(next, 'they go one after the other');
  return { d, next, gens };
}

test('one that is picked up before it lets go stays in the hand', async t => {
  const { d, next } = await aboutToFly(t), drop = d.world.pickUp(next.design.id);
  let flew = false;
  await d.world.until(() => { flew ||= flies(next); return next.held; }, 1000);
  for (let k = 0; k < 40; k++) { await d.world.frame(); flew ||= flies(next); }
  assert.deepEqual([next.held, flew, next.braced], [true, false, 0]);
  drop();
  await d.settled();
  clean(d, next);
  assert.deepEqual(d.world.errors, []);
});

test('one that begins something else before it lets go does that', async t => {
  const { d, next } = await aboutToFly(t);
  let flew = false, done = false;
  d.world.runtime.commands.run(next, async g => { await wait(800, g); done = true; });
  await d.world.until(() => { flew ||= flies(next); return done; }, 2000);
  assert.equal(flew, false);
  await d.settled();
  assert.deepEqual(d.world.errors, []);
});

test('while everything is paused nothing is left to come, nor for one that is taken off the screen', async t => {
  const { d, next } = await aboutToFly(t), { gen } = next;
  d.world.runtime.pause();
  d.world.pass(20000);
  d.world.runtime.resume();
  await d.world.play(600);
  assert.deepEqual([next.gen, next.anchor?.ledge.id, next.braced], [gen, 'app:top', 0]);
  await d.settled();
  await d.shake(() => d.everyone.some(flies));
  for (const me of d.everyone) d.world.runtime.setOnScreen(me.design.id, false);
  d.letGo();
  await d.world.play(600);
  assert.ok(d.everyone.every(me => !me.fall && me.braced === 0));
  assert.deepEqual([[...d.world.runtime.inspect.props], d.world.errors], [[], []]);
});

test('one that floats is only carried off a little, and comes back to its place once the window is calm', async t => {
  const d = await desk(t, ['ghost']), { me } = d, by = d.by(), { gen } = me;
  let flew = false, away = 0;
  await d.shake(() => me.gen !== gen && !me.anchor);
  await d.drag(saw(), 700, { each: () => { flew ||= flies(me); assert.ok(!me.anchor, 'it stays off while that goes on'); away = Math.max(away, Math.abs(me.rot)); } });
  d.letGo();
  await d.settled();
  assert.deepEqual([flew, me.anchor.ledge.id], [false, 'app:top']);
  assert.ok(away < 1, 'it never turns over');
  near(d.by(), by, 1, 'its place');
  assert.deepEqual([me.rot, me.jump, me.braced], [0, 0, 0]);
  assert.deepEqual(d.world.errors, []);
});

// How far everything of it that is drawn (its squares) reaches just now, however it is turned: { l, r, t }.
function extent(me, now) {
  const { x, y } = middleAt(me, now), { rig, s, rot } = me, row = rig.level?.[1] ?? (rig.top + rig.bottom + 1) / 2, sin = Math.sin(rot), cos = Math.cos(rot);
  const at = rig.px.flatMap(([c, r]) => [[c, r], [c + 1, r], [c, r + 1], [c + 1, r + 1]]).map(([c, r]) => [x + (c * cos - (r - row) * sin) * s, y + (c * sin + (r - row) * cos) * s]);
  return { l: Math.min(...at.map(q => q[0])), r: Math.max(...at.map(q => q[0])), t: Math.min(...at.map(q => q[1])) };
}

test('at the side of the screen and under its top nothing of anybody flies out of it, hat and arms included', async t => {
  // (It goes towards that side as they let go: 300 points there and back.)
  for (const id of ['terminal', 'zeus', 'leprechaun']) for (const [window, dx, shift] of [[[0, 160, 520, 440], 380, q => ({ x: -q.x })], [[1080, 160, 1600, 440], 140, q => q], [[500, 460, 1100, 740], 300, q => ({ y: -q.x })]]) {
    const d = await desk(t, [id], { window }), { me } = d, path = saw(), out = [];
    arrive(me, { ...me.anchor, dx });
    d.world.runtime.on('drawn', now => { if (flies(me)) out.push(extent(me, now)); });
    await d.drag(at => shift(path(at)), 3000, { stops: () => flies(me) });
    d.close();
    await d.world.until(() => me.anchor && !me.moving, 20000);
    assert.ok(out.length > 5);
    const [l, r, high] = [Math.min(...out.map(q => q.l)), Math.max(...out.map(q => q.r)), Math.min(...out.map(q => q.t))];
    assert.ok(l >= -2 && r <= W + 2 && high >= -2, `${id}, ${window}: ${l} to ${r}, up to ${high}`);
    assert.deepEqual(d.world.errors, []);
    await d.world.close();
  }
});

test('the snow on that window hears of it once, as the first of them goes, and not at all when nobody does', async t => {
  const d = await desk(t, ['terminal', 'bit', 'chrome']), heard = [], went = () => d.everyone.filter(flies).length;
  hooks.weather = { shaken: owner => heard.push([owner, went()]), falling: () => false, notice: () => null };
  t.after(() => { delete hooks.weather; });
  await d.drag(at => ({ x: 2.2 * at }), 200);
  assert.deepEqual(heard, [], 'not as long as they hold on');
  // Reverse the drag and keep the same two endpoints until all three fly.
  await d.drag(saw(-300), 3000, { stops: () => went() === 3, each() {
    assert.deepEqual(heard, went() ? [['app', 0]] : [], 'as the first of them goes');
  } });
  assert.equal(went(), 3);
  assert.equal(heard.length, 1);
});

test('holding on, nobody\'s feet or body go into the window, and all of it is taken back', async t => {
  const them = ['bit', 'snail', 'ghost', 'cthulhu', 'zeus', 'snake', 'clawd', 'chrome', 'terminal', 'explorer'], d = await desk(t, them, { window: [0, 500, 1600, 720] });
  assert.ok(them.every(id => designs[id]));
  await d.world.play(100);
  for (const me of d.everyone) for (const [vx, vy] of [[3000, 0], [-3000, 0], [1500, -2500], [0, 3000]]) {
    const grip = createGrip(), was = JSON.stringify([me.rot, me.jump, me.shape, me.pose]);
    assert.equal(holdsOn(grip, 1000, { vx, vy }), true);
    const undo = brace(me, grip, d.world.now), sin = Math.sin(me.rot), cos = Math.cos(me.rot);
    const lowest = Math.max(...me.rig.px.filter(([, r]) => r < 0).flatMap(([c, r]) => [c, c + 1].map(x => x * sin + (r + 1) * cos))) - me.jump / me.s;
    assert.ok(lowest <= 0.001, `${me.design.id}: ${lowest} of its pixels below the edge`);
    assert.ok(Math.abs(me.rot) <= 0.41 && (vx === 0 ? me.rot === 0 : me.rot * vx < 0), `${me.design.id} leans against the way it goes: ${me.rot}`);
    undo();
    assert.equal(JSON.stringify([me.rot, me.jump, me.shape, me.pose]), was, me.design.id);
    let n = 0;
    while (holdsOn(grip, 16, null)) assert.ok(++n < 60, 'and it lets up soon');
  }
});

// ---------- whoever is about to go stays, when something comes between ----------
test('a window that is put somewhere by the system, or closed, throws nobody off any more', async t => {
  for (const [how, does] of [['put somewhere', d => d.jumps({ x: 340, y: -120 })], ['let go of and moved by its program', d => d.jumps({ x: 12 })], ['closed', d => d.close()]]) {
    const { d, gens } = await aboutToFly(t), flying = new Set(d.everyone.filter(me => me.gen !== gens.get(me)));
    const waiting = d.everyone.filter(me => !flying.has(me));
    assert.ok(waiting.length > 0);
    does(d);
    let flew = false;
    for (let k = 0; k < 40; k++) { await d.world.frame(); flew ||= waiting.some(flies); }
    assert.equal(flew, false, how);
    if (how !== 'closed') for (const me of waiting) assert.deepEqual([me.gen, me.anchor?.ledge.id], [gens.get(me), 'app:top'], how);
    await d.settled();
    assert.deepEqual(d.world.errors, []);
    await d.world.close();
  }
});

// One whose last action takes a while to stop: `ms` from when it is to let go until it could.
async function slowToStop(t, ms) {
  const d = await desk(t, ['terminal']), { me } = d;
  d.world.runtime.commands.run(me, async g => { try { for (;;) await wait(50, g); } finally { await new Promise(done => setTimeout(done, ms)); } });
  await d.world.play(100);
  const { gen } = me;
  await d.shake(() => me.gen !== gen);
  assert.ok(!flies(me) && me.anchor, 'it is about to go, and still there');
  return { d, me };
}

test('one that is only pressed in that moment stays where it is, under the finger', async t => {
  const { d, me } = await slowToStop(t, 100), { l, r, t: top, b } = me.bbox;
  assert.ok(d.world.send({ type: 'down', pointerId: 1, x: (l + r) / 2, y: (top + b) / 2 }));
  let flew = false;
  for (let k = 0; k < 60; k++) { await d.world.frame(); flew ||= flies(me); }
  assert.deepEqual([flew, me.anchor?.ledge.id, me.held], [false, 'app:top', false]);
  d.world.send({ type: 'up', pointerId: 1, x: (l + r) / 2, y: (top + b) / 2 });
  await d.settled();
  assert.deepEqual(d.world.errors, []);
});

test('nor does one go whose window jumps in that moment; else it goes as soon as it can', async t => {
  for (const jumps of [true, false]) {
    const { d, me } = await slowToStop(t, 100);
    if (jumps) d.jumps({ x: 340, y: -120 });
    let flew = false;
    for (let k = 0; k < 40; k++) { await d.world.frame(); flew ||= flies(me); }
    assert.equal(flew, !jumps);
    await d.settled();
    assert.equal(me.rot, 0);
    assert.deepEqual(d.world.errors, []);
    await d.world.close();
  }
});

test('some who do something together go at once, and what one of them begins then isn\'t broken off', async t => {
  const d = await desk(t, ['bit', 'terminal', 'chrome']), [first, second] = d.everyone;
  d.world.runtime.commands.runGroup(d.everyone, async ([g]) => { for (;;) await wait(50, g); });
  await d.world.play(200);
  const gens = d.everyone.map(me => me.gen);
  await d.shake(() => d.everyone.some((me, i) => me.gen !== gens[i]));
  assert.ok(d.everyone.every((me, i) => me.gen !== gens[i]), 'all of them');
  // (By then it may be in the air already, from being thrown off: it comes down first. Nothing throws it off once it has begun.)
  let begun = false, done = false, flew = false;
  d.world.runtime.commands.run(second, async g => { begun = true; await wait(800, g); done = true; });
  await d.world.until(() => { flew ||= begun && flies(second); return done; }, 5000);
  assert.equal(flew, false);
  assert.ok(first.gen !== gens[0]);
  await d.settled();
  assert.deepEqual(d.world.errors, []);
});

// ---------- who walks there, and how it looks as they go ----------
test('who walks along the window flies off as well, however it is shaken', async t => {
  for (const [how, path] of [['to and fro', saw()], ['up and down', at => ({ y: -saw()(at).x })], ['slantwise', at => { const { x } = saw()(at); return { x, y: -0.6 * x }; }]]) {
    const d = await desk(t, ['terminal']), { me } = d, ledge = me.anchor.ledge;
    d.world.runtime.commands.run(me, async g => { for (;;) for (const dx of [150, 750]) await travelTo({ ledge: discoverLedges().find(l => l.id === ledge.id), dx, rest: 'stand' }, g, 'walk'); });
    await d.world.until(() => me.along && me.moving);
    await d.world.play(200);
    let walked = false;
    await d.drag(path, 900, { stops: () => { if (flies(me)) return true; walked = !!me.along && me.moving; return false; } });
    assert.deepEqual([flies(me), walked], [true, true], how);
    d.letGo();
    await d.settled();
    clean(d, me);
    assert.deepEqual(d.world.errors, []);
    await d.world.close();
  }
});

test('from the last picture on the window to the first in the air nobody jumps: standing, sitting, asleep or hanging', async t => {
  const does = {
    stands: ['terminal', {}, () => {}],
    sits: ['terminal', {}, me => { arrive(me, { ...me.anchor, rest: 'sit' }); snapShape(me); }],
    sleeps: ['terminal', {}, (me, d) => d.world.runtime.commands.run(me, g => sleep(g, () => false))],
    'the snail sleeps': ['snail', {}, (me, d) => d.world.runtime.commands.run(me, g => sleep(g, () => false))],
    hangs: ['bat', { on: 'under', window: [200, 300, 1100, 520] }, () => {}],
  };
  for (const [how, [id, options, begins]] of Object.entries(does)) {
    const d = await desk(t, [id], options), { me } = d;
    begins(me, d);
    await d.world.play(3000);
    if (how.includes('sleeps')) assert.ok(me.sleeping, how);
    if (how === 'sits') assert.ok(me.pose.sit, how);
    await d.shake(() => flies(me));
    // (Nothing has moved it yet: where it is now is where it begins.)
    const seen = d.looks.at(-1).get(me), is = middleAt(me, d.world.now);
    near(is.x, seen.x, 1.5, `${how}: its middle`); near(is.y, seen.y, 1.5, `${how}: how high that is`); near(me.rot, seen.rot, 1e-9, `${how}: how it is turned`);
    await d.settled();
    assert.deepEqual(d.world.errors, []);
    await d.world.close();
  }
});

test('one that comes down past the end of the window goes on down beside it, and never slides back onto it out of the air', async t => {
  // (The window comes up under it as it flies out over its end.)
  const window = [300, 420, 900, 560], d = await desk(t, ['terminal'], { window }), { me } = d, [, , right] = window;
  let caught = 0, beside = 0;
  for (let k = 0; k < 40; k++) {
    arrive(me, { ledge: discoverLedges().find(l => l.id === 'app:top'), dx: right - 8 - window[0] - 146 + k * 1.5, rest: 'stand' }); snapShape(me);
    d.world.runtime.commands.run(me, async g => { me.anchor = null; me.rotAround = 'center'; await fallDown(g, { thrown: { away: 130, up: 70, turns: 1 } }); });
    await d.world.until(() => flies(me), 1000);
    await d.world.play(220);
    d.jumps({ y: -40 });
    let wrong = null, was = true;
    await d.world.until(() => {
      const flying = !!me.fall;
      if (was && !flying && Math.abs(me.y - d.top()) < 1) { if (me.x > right - 4) wrong = me.x; else caught++; }
      was = flying;
      return me.anchor && !me.moving;
    }, 20000);
    assert.equal(wrong, null, `from ${k}: it landed at ${wrong}, and the window ends at ${right - 4}`);
    if (baseOf(me.anchor) === FLOOR) beside++;
    d.jumps({ y: 40 });
  }
  assert.ok(caught > 0 && beside > 0, `${caught} on the window, ${beside} beside it`);
  assert.deepEqual(d.world.errors, []);
});
