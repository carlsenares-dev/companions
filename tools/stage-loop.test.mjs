// The live preview does one animation of a design over and over (maker/stage-loop.js, stage-show.js), with the real runtime on
// a pretend clock: what every kind of round is, what goes on with a newer design, and what ends it.
//   node --test tools/stage-loop.test.mjs            LOOP_ORDERS=3000: that many random orders at its end, instead of 300
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { design } from './live-runtime.mjs';
import { MY, MY_OTHER, animated, dotted } from './lib/animated.mjs';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { SIZES, open } from './lib/open-stage.mjs';
import { whole } from './lib/whole-stage.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { clockNow } from '../engine/clock.js';
import * as fx from '../engine/particles.js';
import { props } from '../engine/stage.js';
import { arrive } from '../engine/companion.js';
import { FLOOR, discoverLedges } from '../engine/world.js';
import { layPlays } from '../engine/lay-plays.js';
import { build } from '../maker/plans/free.js';
import { REST, ends } from '../maker/stage-loop.js';
import { nameOnStage } from '../maker/stage-name.js';

const FRAME = 33, ORDERS = Number(process.env.LOOP_ORDERS) || 300;
const EYES = marked([2, 2, 3, 2], [6, 2, 7, 2]), ROUND = ['..BBBBBB..', '.BBBBBBBB.', '.BWKBBWKB.', '.BBBBBBBB.', '..BBBBBB..'], ASIDE = { art: ['..BBBBB...', '.BBBBBBB..', '.BBBBWKB..', '.BBBBBBB..', '..BBBBB...'] };
const WALKER = ['..BBBBBB..', '.BBBBBBBB.', '.BWKBBWKB.', '.BBBBBBBB.', '.BBBBBBBB.', '..BB..BB..', '..BB..BB..'], WALKS = { art: ['..BBBBB...', '.BBBBBBB..', '.BBBBWKB..', '.BBBBBBB..', '.BBBBBBB..', '..BB.BB...', '..BB.BB...'], legs: marked([2, 5, 3, 6], [5, 5, 6, 6]) };
const made = (rows, more) => ({ ...build(drawing(rows, { eyes: EYES, ...more }), { name: 'Made' }).design, id: 'my-000000000009' });
const walker = () => made(WALKER, { kind: 'legs', legs: marked([2, 5, 3, 6], [6, 5, 7, 6]), side: WALKS }), floater = (...travel) => made(ROUND, { kind: 'floats', side: ASIDE, picks: { travel } });
// Pictures to fly with as large as its drawing, each of one color: for one whose arms or wings nobody can make a beginning of.
function flown(d, view = 'front', ms = 200) {
  const { art } = view === 'side' ? d.body.side : d.body, full = ch => art.map(row => ch.repeat(row.length));
  return layPlays(d, [{ id: MY, name: 'Mine', as: 'fly', view, back: false, pictures: [{ art: full('A'), ms }, { art: full('B'), ms }] }], { colors: { A: '#ff0000', B: '#00ff00' } }).design;
}
const shape = play => play.steps.map(([, ms]) => ms), roundOf = play => shape(play).reduce((a, b) => a + b, 0) + (play.back ? shape(play).slice(1, -1).reduce((a, b) => a + b, 0) : 0);

// A stage with one design that is there, no tour, and what is drawn every frame: { at, me: the companion, look: the number of
// the picture (null: none), view, face, x, y, up: rows above the floor, bugs, zeds, box }.
async function staged(t, d, size, more) {
  const it = await open(t, size, more), seen = [];
  it.show.tour(false);
  assert.ok(await it.shown(it.put(d)));
  await it.step(30);                                           // (the dust of its landing settles)
  it.show.runtime().on('frame', at => {
    const me = it.me();
    if (!me) return;
    const look = me.pose.variant || me.pose.fly?.(clockNow(), me.view) || null, pests = [...props].filter(p => p.kind === 'pest');
    seen.push({ at, me, look: look?.startsWith('my-') ? Number(look.split('-')[2]) : null, other: look && !look.startsWith('my-') ? look : null, view: me.view, face: me.face, x: me.x, y: me.y, up: (it.fit().floor.y - me.y) / me.s, bugs: pests, effects: fx.count(), box: { ...me.bbox } });
  });
  return { ...it, seen, frames: async n => { seen.length = 0; await it.step(n); return [...seen]; } };
}
// What was drawn as one row of stretches: { look, from, to } for every picture, and those without one.
const stretches = (seen, of = f => f.look) => seen.reduce((all, f) => { const last = all.at(-1); if (last && last.what === of(f)) { last.n++; last.to = f; } else all.push({ what: of(f), n: 1, from: f, to: f }); return all; }, []);
const near = (is, to, by, what) => assert.ok(Math.abs(is - to) <= by, `${what}: ${is}, not about ${to}`);
const inside = (seen, [width, height]) => { for (const { box: b } of seen) assert.ok(b.l >= 0 && b.t >= 0 && b.r <= width && b.b <= height, `out of the picture at ${JSON.stringify(b)}`); };
const lastLoop = told => told.findLast(m => m.type === 'looping');

// ---------- which picture is on ----------
const marks = told => told.filter(m => m.type === 'picture').map(m => m.look), nameOf = what => (what === null ? null : `${MY}-${what}`);
for (const as of ['idle', 'dance', 'walk', 'sleep', 'fly']) {
  test(`the editor hears which picture is on, each time it is another one, and when none is: ${as}`, async t => {
    const { loop, frames, told } = await staged(t, animated(design(as === 'fly' ? 'jellyfish' : 'bit'), as));
    assert.equal(await loop(MY), 'played');
    const from = told.length, seen = stretches(await frames(200)).map(({ what }) => nameOf(what));
    assert.ok(new Set(seen).size >= 2);
    assert.deepEqual(marks(told.slice(from)), seen.slice(1));
    // Over, there is none, and that is said once, before it's said that it's over.
    told.length = 0;
    await loop(null);
    await frames(60);
    assert.deepEqual(told.filter(m => ['picture', 'looping'].includes(m.type)).map(m => [m.type, m.look ?? m.key ?? null]), [...(seen.at(-1) ? [['picture', null]] : []), ['looping', null]]);
  });
}

test('... a newer design says so only when another picture is on, and one after the other says no more than that', async t => {
  const [having] = KINDS.map(([, make]) => make), { loop, frames, put, shown, step, seen, told, until } = await staged(t, having(0)), begins = { id: MY, picture: CHANGED };
  assert.equal(await loop(MY), 'played');
  await until(() => seen.at(-1).look === 1);
  told.length = 0;
  await shown(put(having(1), begins));
  assert.deepEqual(marks(told), [nameOf(CHANGED)], 'nothing between the two');
  for (let n = 2; n < 12; n++) { put(having(n), begins); await step(3); }
  assert.deepEqual(marks(told), [nameOf(CHANGED)], 'the same all the time');
  await shown(put(design('bit')));
  await frames(30);
  assert.deepEqual(marks(told), [nameOf(CHANGED), null], 'gone');
});

test('... and another animation, or one that fails, leaves none behind', async t => {
  const both = animated(design('bit'), 'sleep', ['idle', { id: MY_OTHER }]), { loop, put, step, told, until } = await staged(t, both);
  await loop(MY); await step(3); await loop(MY_OTHER); await step(1);
  assert.deepEqual(marks(told), [`${MY}-0`, null, `${MY_OTHER}-0`]);
  const bad = animated(design('bit'), 'sleep', ['idle', { id: MY_OTHER, change: play => dotted(play, 1) }]);
  bad.body.variants[`${MY_OTHER}-0`].art[2] = null;           // (no check would let that through)
  put(bad);
  assert.ok(await until(() => told.some(m => m.type === 'failed')));
  assert.equal(marks(told).at(-1), null);
});

for (const as of ['hop', 'travel', 'pointer', 'win', 'lose']) test(`${as} in the editor repeats and can be cut during a picture`, async t => {
  const { loop, frames, fit, arrow, me, until } = await staged(t, animated(design('bit'), as));
  assert.equal(await loop(MY), 'played');
  const seen = await frames(360), on = seen.filter(one => one.look !== null);
  assert.ok(on.length > 10);
  if (as === 'hop' || as === 'travel') {
    const xs = on.map(one => one.x);
    assert.ok(xs.some((x, i) => x > xs[i - 1]) && xs.some((x, i) => x < xs[i - 1]));
    if (as === 'travel') assert.ok(seen.some(one => fit().shelves.some(ledge => one.y === ledge.y)));
    else assert.ok(on.some(one => one.box.b < fit().floor.y - 2));
  } else {
    assert.ok(on.every(one => one.y === fit().floor.y));
    if (as === 'pointer') assert.ok(arrow() && Math.abs(arrow().x - me().x) > me().s);
    else assert.equal(on.some(one => one.effects > 0), as === 'lose');
  }
  assert.ok(await until(() => me().pose.variant?.startsWith(MY)));
  await loop(null);
  const stopped = await frames(60);
  assert.ok(stopped.slice(-20).every(one => one.look === null && !one.effects));
  assert.equal(arrow(), null);
  assert.equal(me().jump, 0);
});

// ---------- what every kind of round is ----------
for (const [who, d] of [['Bit', design('bit')], ['Medusa', design('medusa')], ['one that hovers', design('jellyfish')], ['one somebody made', walker()]]) {
  test(`now and then, ${who}: turn after turn on the floor, a short rest between them, and nothing else`, async t => {
    const mine = animated(d, 'idle'), [play] = mine.plays, { loop, frames, fit } = await staged(t, mine);
    assert.equal(await loop(MY), 'played');
    const seen = await frames(500), parts = stretches(seen, f => f.look !== null), whole = parts.slice(1, -1);
    assert.ok(whole.length >= 5, `${whole.length} turns and rests`);
    for (const { what, n } of whole) near(n * FRAME, what ? play.times * roundOf(play) : REST, 2.5 * FRAME, what ? 'a turn' : 'a rest');
    for (const f of seen) assert.deepEqual([f.x, f.y, f.bugs.length, f.effects, f.other], [seen[0].x, fit().floor.y, 0, 0, null]);
    inside(seen, SIZES[0]);
  });
}

// (The beat of a party is 120 a minute, half a second each, and a companion can have a slower one. Four beats at least, or a round.)
const BEAT = 500, slow = { ...design('bit'), moves: { ...design('bit').moves, danceTempo: 0.5 } }, timed = (...ms) => play => ({ ...play, back: false, pictures: ms.map((ms, i) => ({ ...dotted(play, i).pictures[0], ms })) });
for (const [who, d, more, beats, beat = BEAT] of [['Bit', design('bit'), {}, 4], ['one that hovers', design('jellyfish'), {}, 4], ['Medusa, seen from the side', design('medusa'), { view: 'side', way: 'still', change: timed(300, 600) }, 4], ['one somebody made, with a long round', walker(), { change: timed(1000, 1500, 1200) }, 8], ['one with a slower beat', slow, { change: timed(500, 500) }, 4, 2 * BEAT]]) {
  test(`dancing, ${who}: move after move on the floor to the beat, and nothing between them`, async t => {
    const mine = animated(d, ['dance', more]), [play] = mine.plays, { loop, frames, fit } = await staged(t, mine), round = roundOf(play), pace = 2 ** Math.round(Math.log2(round / beat)) * beat / round;
    assert.equal(await loop(MY), 'played');
    await frames(60);
    const seen = await frames(900), parts = stretches(seen).slice(1, -1), { floor } = fit();
    for (const f of seen) assert.deepEqual([f.look === null, f.x, f.bugs.length, f.effects, f.other], [false, seen[0].x, 0, 0, null]);
    assert.ok(seen.every(f => f.y === floor.y)); inside(seen, SIZES[0]);
    if (!play.back) for (const { what, n } of parts) near(n * FRAME, shape(play)[what] * pace, 2.5 * FRAME, `picture ${what}`);
    // (One of them can have several rounds. Each move begins with the next frame, so it can be that much later.)
    const rounds = Math.round(beats * beat / (round * pace)), begun = seen.filter((f, i) => i && f.look === 0 && seen[i - 1].look !== 0 && (play.back ? seen[i - 1].look === 1 : true)).filter((_, i) => i % rounds === 0);
    assert.ok(begun.length >= 3, `${begun.length} moves, ${rounds} rounds each`);
    near((begun.at(-1).at - begun[0].at) / (begun.length - 1), beats * beat, 1.5 * FRAME, 'a move');
  });
}

test('a fight repeats the pictures from the one just changed, and a click in the list brings an opponent', async t => {
  const change = play => ({ ...play, pictures: [play.pictures[0], dotted(play).pictures[0]], hit: 1 });
  const { loop, frames, play, show, seen } = await staged(t, animated(walker(), ['fight', { change }]));
  assert.equal(await loop(MY, 1, 1), 'played');
  // (null: it rests between two rounds. The first one begins with the picture that was changed and is as long as any other.)
  assert.deepEqual(stretches(await frames(160)).map(one => one.what).slice(0, 8), [1, 0, null, 0, 1, null, 0, 1]);
  await loop(null);
  let paired = false;
  const runtime = show.runtime();
  const off = runtime.on('frame', () => { if (runtime.inspect.cast.length > 1 && seen.at(-1)?.look === 1) paired = true; });
  assert.equal((await play(nameOnStage(MY))).played, true);
  off();
  assert.ok(paired);
});

test('dancing with a single picture it hops on every beat', async t => {
  const { loop, frames, fit, me } = await staged(t, animated(design('bit'), ['dance', { way: 'still' }]));
  assert.equal(await loop(MY), 'played');
  await frames(30);
  const hops = stretches(await frames(300), f => f.box.b < fit().floor.y - 0.5 * me().s).filter(({ what }) => what);
  near(hops.length, 300 * FRAME / BEAT, 1, 'hops');
});

test('... and in the other preview, where it is clicked in the list, it dances as well', async t => {
  const { play, seen, step } = await staged(t, animated(design('bit'), 'dance'));
  assert.equal((await play(nameOnStage(MY))).played, true);
  await step(20); assert.ok(seen.some(f => f.look !== null));
});

for (const [who, d, more] of [['Bit', design('bit')], ['Medusa', design('medusa'), { way: 'still' }], ['one with a left side of its own', design('goldfish')], ['one somebody made', walker()]]) {
  test(`walking, ${who}: along the floor at its pace, and at the end it turns and comes back`, async t => {
    const mine = animated(d, ['walk', more]), [play] = mine.plays, { loop, frames, fit, me } = await staged(t, mine), { x1, x2, y } = fit().floor;
    assert.equal(await loop(MY), 'played');
    const seen = await frames(900), trips = stretches(seen.filter(f => f.look !== null), f => f.face), pace = 11 * me().s * (mine.moves?.pace ?? 1);
    assert.ok(trips.length >= 4, `${trips.length} trips`);
    assert.deepEqual(new Set(seen.map(f => `${f.y} ${f.view} ${f.bugs.length} ${f.other}`)), new Set([`${y} side 0 null`]));
    for (const { what, from, to } of trips.slice(1, -1)) {
      assert.equal(Math.sign(to.x - from.x), what, 'it looks where it goes');
      near(Math.abs(to.x - from.x) / ((to.at - from.at) / 1000), pace, pace / 20, 'its pace');
      assert.ok((what > 0 ? x2 - to.x : to.x - x1) < 14 * me().s, `it goes to the end: ${to.x} of ${x1} to ${x2}`);
    }
    // Which picture there is goes by the distance: one round for as far as its stride.
    const trip = seen.filter(f => f.look !== null && f.at >= trips[1].from.at && f.at <= trips[1].to.at), rounds = stretches(trip).filter(({ what }) => what === 0).length;
    if (new Set(play.steps.map(([look]) => look)).size > 1) near(rounds, Math.abs(trips[1].to.x - trips[1].from.x) / (play.stride * me().s), 1.1, 'rounds in a trip');
    inside(seen, SIZES[0]);
  });
}

const flights = [['Mallow from the front', flown(design('ghost')), true], ['Mallow from the side', flown(design('ghost'), 'side')], ['a jellyfish', animated(design('jellyfish'), 'fly'), true], ['a star', animated(design('spark'), 'fly'), true], ['a bee', animated(design('bee'), ['fly', { view: 'side' }])],
  ['a flower with wings', flown(design('camelia'), 'side')], ['a whale that swims', flown(design('docker'))], ['one somebody made', animated(floater('fly'), ['fly', { view: 'side' }])], ['one of those that sinks', flown(floater('driftdown', 'waft')), true]];
for (const [who, d, upright = false] of flights) {
  test(`flying, ${who}: its own way through the air, seen from there`, async t => {
    for (const size of SIZES) await t.test(size.join('x'), async t => {
      const { loop, frames, me, told } = await staged(t, d, size), [{ view }] = d.plays;
      assert.equal(await loop(MY), 'played');
      const seen = await frames(700), on = seen.filter(f => f.look !== null), xs = seen.map(f => f.x), across = Math.max(...xs) - Math.min(...xs), high = Math.max(...seen.map(f => f.up));
      assert.ok(on.length > seen.length * 0.55, `${on.length} of ${seen.length} frames show a picture`);
      assert.ok(on.every(f => f.view === view) && new Set(on.map(f => f.look)).size > 1);
      if (upright) assert.ok(high >= 4 && across < 12 * me().s, `up and down: ${high} rows, ${across} aside`); else assert.ok(across > size[0] / 3, `there and back: ${across}`);
      assert.ok(seen.every(f => !f.bugs.length && !f.other));
      assert.ok(stretches(seen, f => f.up > 0.5).length >= (upright ? 4 : 1), 'again and again');
      inside(seen, size);
      assert.equal(told.filter(m => m.type === 'failed').length, 0);
    });
  });
}

for (const [who, d] of [['Bit', design('bit')], ['Mallow', design('ghost')], ['Medusa', design('medusa')], ['one somebody made', walker()]]) {
  test(`sleeping, ${who}: it lies there asleep with its z's, and stays asleep`, async t => {
    const mine = animated(d, 'sleep'), [play] = mine.plays, { loop, frames, fit } = await staged(t, mine);
    assert.equal(await loop(MY), 'played');
    const seen = await frames(1800);                           // (a minute)
    for (const f of seen) assert.deepEqual([f.look === null, f.x, f.y, f.bugs.length, f.view], [false, seen[0].x, fit().floor.y, 0, play.view]);
    assert.ok(stretches(seen, f => f.effects > 0).filter(({ what }) => what).length > 3 || seen.filter(f => f.effects).length > 600, 'z\'s all the time');
    assert.deepEqual(new Set(seen.map(f => f.look)), new Set(play.steps.map((_, i) => i)));
  });
}

for (const [who, d, more] of [['Bit', design('bit')], ['Medusa', design('medusa')], ['Mallow', design('ghost')], ['one somebody made', walker()]]) {
  test(`a bug, ${who}: a new one each round, hit where it stands, and the last one is gone by then. It's soon there`, async t => {
    const mine = animated(d, ['attack', { way: 'still', ...more }]), { loop, seen, step, fit } = await staged(t, mine);
    assert.equal(await loop(MY), 'played');
    await step(900);
    const bugs = [...new Set(seen.flatMap(f => f.bugs))], [play] = mine.plays;
    assert.ok(bugs.length >= 4, `${bugs.length} bugs`);
    assert.ok(seen.every(f => f.bugs.length <= 1), 'one at a time');
    for (const bug of bugs.slice(0, -1)) {
      const its = seen.filter(f => f.bugs[0] === bug), last = its.at(-1), after = seen.slice(seen.indexOf(last) + 1);
      assert.equal(last.effects, 0, 'nothing is left of the one before');
      assert.ok(its.some(f => f.look === play.hit) || after[0]?.look !== undefined, 'a picture hits it');
      assert.ok(Math.abs(bug.x - last.x) / last.me.s < 26 && bug.x >= 0 && bug.x <= SIZES[0][0], `it was in reach: ${bug.x} from ${last.x}`);
    }
    assert.ok(seen.every(f => f.y === fit().floor.y));
    const without = stretches(seen).slice(1, -1).filter(({ what }) => what === null).map(({ n }) => n * FRAME);
    assert.ok(Math.max(...without) <= 1500, `${without} ms without a picture`);
  });
}

// ---------- a newer design ----------
// (turns: so near to an end of the floor, in its pixels, it may be about to turn.)
const NEWER = [['now and then', 'bit', 'idle'], ['dancing', 'bit', 'dance'], ['dancing, seen from the side', walker, ['dance', { view: 'side', way: 'still' }]], ['walking', 'medusa', ['walk', { way: 'still' }], 16], ['walking, one somebody made', walker, 'walk', 16], ['flying up and down', 'spark', 'fly'], ['flying aside', 'docker', 'fly', 16], ['sleeping', 'ghost', 'sleep']];
for (const [what, who, wanted, turns = 0] of NEWER) {
  test(`${what}: a newer design goes on with it where it is, with no other picture of it between`, async t => {
    const d = typeof who === 'string' ? design(who) : who(), [as, more] = [wanted].flat(), changed = n => animated(d, [as, { ...more, change: play => dotted(play, n) }]);
    const { loop, seen, put, shown, step, me, told, until, fit } = await staged(t, animated(d, wanted));
    const skipped = [];
    let whole = 0;
    assert.equal(await loop(MY), 'played');
    for (let n = 0; n < 24; n++) {
      await step(7 + 5 * n);
      const ready = await until(() => seen.at(-1).look !== null);
      const last = seen.at(-1), old = me();
      seen.length = 0;
      const design = put(changed(n));
      assert.ok(await shown(design), `change ${n}, design ${design} never shown: ${JSON.stringify(told.slice(-3))}`);
      await step(2);
      const fresh = seen.filter(f => f.me !== old), before = [last, ...seen.filter(f => f.me === old)].at(-1), { x1, x2 } = fit().floor;
      const trace = JSON.stringify({ n, design, ready, x1, x2, scale: me()?.s, turns,
        frames: [before, ...fresh].map(({ at, look, other, view, face, x, y }) => ({ at, look, other, view, face, x, y })) });
      assert.equal(fresh[0]?.look, 0, `from its first picture: ${trace}`);
      if (Math.min(before.x - x1, x2 - before.x) < turns * me().s) {
        skipped.push({ n, x: before.x, face: before.face, x1, x2, scale: me().s });
        continue;
      }
      whole++;
      assert.ok(fresh.length >= 2 && fresh.every(f => f.look !== null), trace);
      assert.ok(Math.hypot(fresh[0].x - before.x, fresh[0].y - before.y) < 7 * me().s, trace);
      assert.deepEqual([fresh[0].view, fresh[0].face], [before.view, before.face], trace);
    }
    assert.ok(whole >= 7, `${whole} in the middle of it, skipped near turns: ${JSON.stringify(skipped)}`);
    assert.deepEqual(told.filter(m => m.type === 'looping').map(m => m.key), [MY], 'it was never over');
  });
}

test('... and a walk goes on in the direction it had, also at the end of the floor', async t => {
  const { loop, seen, put, shown, step, until, fit } = await staged(t, animated(design('bit'), 'walk'));
  assert.equal(await loop(MY), 'played');
  for (let n = 0; n < 14; n++) {
    await until(() => seen.at(-1).look !== null);
    const { face } = seen.at(-1);
    await shown(put(animated(design('bit'), ['walk', { change: play => dotted(play, n) }])));
    await step(20);
    const { x, face: now } = seen.at(-1);
    if (x > fit().floor.x1 + 90 && x < fit().floor.x2 - 90) assert.equal(now, face, `${n}`);
  }
  assert.ok(new Set(seen.filter(f => f.look !== null).map(f => f.face)).size === 2, 'and it still turned at the ends');
});

for (const [who, d, view] of [['Bit', design('bit')], ['Bit from the front', design('bit'), 'front'], ['Mallow', design('ghost')], ['a goldfish with a left side of its own', design('goldfish')], ['one somebody made', walker()]]) {
  test(`a bug, ${who}: with a newer design it's the same one, there at once where it's hit from, and a picture with it`, async t => {
    const having = n => animated(d, ['attack', { way: 'still', ...(view && { view }), change: play => ({ ...dotted(play, n), pictures: [...dotted(play, n).pictures, { ...play.pictures[0], ms: 300 }], hit: 1 }) }]);
    const { loop, seen, put, step, told, until } = await staged(t, having(0));
    assert.equal(await loop(MY), 'played');
    // Where the bug is as it's hit, seen from it, when it came by itself: [to the right or the left, how far].
    const away = f => [Math.sign(f.bugs[0].x - f.x), Math.round(Math.abs(f.bugs[0].x - f.x) / f.me.s)];
    await until(() => seen.at(-1)?.look === 0 && seen.at(-1).bugs.length, 200);
    const [side, far] = away(seen.at(-1)), its = ({ look, seed }) => [look, seed];
    for (let n = 1; n < 6; n++) {
      const old = seen.findLast(f => f.bugs.length);
      seen.length = 0;
      put(having(n));
      await until(() => seen.at(-1) && seen.at(-1).me !== old.me, 60);
      const first = seen.at(-1), last = seen.findLast(f => f.me === old.me && f.bugs.length) ?? old;   // (one can have turned up until it came)
      assert.deepEqual([first.look, first.bugs.length], [0, 1], 'the first frame of it');
      const [, now] = away(first);
      assert.ok(Math.abs(now - far) <= 1, `${now} of its pixels away, ${far} when it comes by itself`);
      assert.deepEqual(its(first.bugs[0]), its(last.bugs[0]), 'the same bug');
      assert.ok(first.bugs[0].rise === undefined && first.face === Math.sign(first.bugs[0].x - first.x), 'all of it, and it looks there');
      await step(n * 7);
      assert.ok(seen.every(f => f.bugs.length <= 1));
    }
    assert.ok(side);
    assert.equal(told.filter(m => m.type === 'looping').length, 1);
  });
}

// ---------- flights, one after the other ----------
// Pictures of that many ms, each of one color.
const LETTERS = 'ABCDEF';
const lasting = (d, view, back, ...times) => layPlays(d, [{ id: MY, name: 'Mine', as: 'fly', view, back, pictures: times.map((ms, i) => ({ art: (view === 'side' ? d.body.side : d.body).art.map(row => LETTERS[i].repeat(row.length)), ms })) }],
  { colors: Object.fromEntries(times.map((_, i) => [LETTERS[i], `#ff00${(i * 40).toString(16).padStart(2, '0')}`])) }).design;
for (const [who, view] of [['jellyfish', 'front'], ['spark', 'front'], ['bee', 'side']]) for (const [what, times, back = false] of [['six', Array(6).fill(200)], ['six slow ones', Array(6).fill(400)], ['four, there and back', Array(4).fill(300), true], ['one longer than a flight', [200, 5000, 200]]]) {
  test(`flying, the ${who} from the ${view}: a flight goes on in the pictures where the last one ended: ${what}`, async t => {
    const mine = lasting(design(who), view, back, ...times), { loop, frames } = await staged(t, mine), n = times.length;
    assert.equal(await loop(MY), 'played');
    const order = back ? [...times.keys(), ...[...times.keys()].slice(1, -1).reverse()] : [...times.keys()], seen = await frames(Math.ceil(3 * roundOf(mine.plays[0]) / FRAME));
    // (Between two flights there can be a moment without one, and the same goes on.)
    const turn = stretches(seen.filter(f => f.look !== null)).map(({ what }) => what);
    const trace = JSON.stringify({ order, turn, pictures: stretches(seen).map(({ what, n, from }) => [from.at, what, n, from.view, from.face, from.x, from.y]) });
    assert.deepEqual(new Set(turn), new Set(order), trace);
    const from = order.findIndex((one, i) => one === turn[0] && order[(i + 1) % order.length] === turn[1]);
    assert.deepEqual(turn, turn.map((_, i) => order[(from + i) % order.length]), `one after the other: ${trace}`);
    assert.ok(stretches(seen, f => f.up > 0.5).length > 2 || new Set(seen.map(f => f.face)).size === 2, 'in several flights');
  });
}

test('a flight whose view is another one in the newer design is seen from there', async t => {
  const { loop, seen, put, shown, step } = await staged(t, flown(design('ghost'), 'front'));
  assert.equal(await loop(MY), 'played');
  await shown(put(flown(design('ghost'), 'side')));
  await step(200);
  seen.length = 0;
  await step(200);
  const on = seen.filter(f => f.look !== null);
  assert.ok(on.length > 110 && on.every(f => f.view === 'side'), `${on.length} of ${seen.length}`);
});

test('a design without it ends it, and says so once; with the tour off it stands there', async t => {
  const { loop, frames, put, shown, step, told, me } = await staged(t, animated(design('bit'), 'walk'));
  assert.equal(await loop(MY), 'played');
  await step(100);
  await shown(put(design('bit')));
  await step(60);
  assert.deepEqual(told.filter(m => m.type === 'looping').map(({ key, reason }) => [key, reason]), [[MY, null], [null, 'gone']]);
  const seen = await frames(300);
  assert.ok(seen.every(f => f.look === null && f.x === seen[0].x && f.view === 'front') && me().anchor, 'it stands');
  assert.equal(await loop(MY), 'unknown');
});

test('while it does one on the floor there are no shelves to be seen, and they are back for whatever goes to them', async t => {
  const it = await staged(t, animated(design('bit'), 'walk')), shelves = () => it.fit().shelves.length, bare = [];
  assert.equal(shelves(), 2);
  assert.equal(await it.loop(MY), 'played');
  bare.push(shelves());
  await it.shown(it.put(animated(design('bit'), ['walk', { change: dotted }]))); bare.push(shelves());
  it.space.width = 300; it.show.refit(); bare.push(shelves());
  it.show.loop(null); await it.step(30); bare.push(shelves());   // (it was stopped, and stands there)
  assert.equal(await it.loop(MY), 'played'); bare.push(shelves());
  assert.deepEqual(bare, [0, 0, 0, 0, 0]);
  assert.ok((await it.play('hop')).played); assert.equal(shelves(), 2, 'a move');
  assert.equal(await it.loop(MY), 'played'); assert.equal(shelves(), 0);
  it.show.tour(true); await it.step(5); it.show.loop(null); assert.equal(shelves(), 2, 'the tour');
});

// ---------- beginning at another picture ----------
// The same with five pictures, each with a square of its own that is another color, and picture CHANGED with n more: what is
// there after somebody clicked on that so often. (300 ms each, so it's seen when one is cut short.)
const CHANGED = 3, MS = 300, PICTURES = 5, DANCED = 400;    // (DANCED: as long as they take to the beat: a round of 1.5 seconds is danced in four)
const five = (n = 0) => play => {
  const one = { ...play.pictures[0], ms: MS }, dots = (...at) => at.reduce((all, k) => dotted({ pictures: all }, k).pictures, [one])[0];
  return { ...play, back: false, ...(play.as === 'idle' && { times: 2 }), ...(play.as === 'walk' && { stride: 15 }), pictures: Array.from({ length: PICTURES }, (_, i) => (i === CHANGED ? dots(i, ...Array.from({ length: n }, (_, k) => PICTURES + k)) : dots(i))) };
};
const KINDS = Object.entries({
  'now and then': n => animated(design('bit'), ['idle', { change: five(n) }]), 'now and then, from the side': n => animated(design('bit'), ['idle', { view: 'side', way: 'still', change: five(n) }]),
  dancing: n => animated(design('bit'), ['dance', { change: five(n) }]), 'dancing, from the side': n => animated(design('bit'), ['dance', { view: 'side', way: 'still', change: five(n) }]),
  walking: n => animated(design('bit'), ['walk', { way: 'still', change: five(n) }]), 'walking, one with a left side of its own': n => animated(design('goldfish'), ['walk', { way: 'still', change: five(n) }]),
  sleeping: n => animated(design('bit'), ['sleep', { change: five(n) }]), 'sleeping on its side': n => animated(design('medusa'), ['sleep', { view: 'side', way: 'still', change: five(n) }]),
  'a bug': n => animated(design('bit'), ['attack', { way: 'still', change: play => ({ ...five(n)(play), hit: PICTURES - 1 }) }]), 'a bug, from the front': n => animated(design('ghost'), ['attack', { view: 'front', way: 'still', change: play => ({ ...five(n)(play), hit: 1 }) }]),
  'flying up and down': n => animated(design('spark'), ['fly', { way: 'still', change: five(n) }]), 'flying aside': n => animated(design('jellyfish'), ['fly', { view: 'side', way: 'still', change: five(n) }]), 'swimming': n => animated(design('docker'), ['fly', { way: 'still', change: five(n) }]),
});
// The pictures one after the other, without the moments of its usual look: [[number, frames], ...]
const inTurn = seen => stretches(seen).filter(({ what }) => what !== null).map(({ what, n }) => [what, n]);

for (const [what, having] of KINDS) {
  test(`${what}: it begins at the picture that was asked for, for its full time, and the next round at the first`, async t => {
    const { loop, seen, step, put, shown } = await staged(t, having(0)), begins = { id: MY, picture: CHANGED };
    const wants = (pictures, how) => {
      assert.deepEqual(pictures.slice(0, 2).map(([one]) => one), [CHANGED, CHANGED + 1], how);
      near(pictures[0][1] * FRAME, what.startsWith('dancing') ? DANCED : MS, 2 * FRAME, how);
    };
    assert.equal(await loop(MY, 1, CHANGED), 'played');
    await step(90);
    wants(inTurn(seen), 'the first time');
    // The next round. (Asleep and on a walk it's the one that follows, else the next after a rest or a turn.)
    assert.equal(inTurn(seen)[2][0], 0, `${inTurn(seen)}`);
    await step(400);
    const rounds = stretches(seen, f => f.look !== null).filter(({ what }) => what);
    for (const { from } of rounds.slice(1)) assert.equal(from.look, 0, 'and every later one');
    // A newer design brings it along.
    const n = put(having(1), begins);
    seen.length = 0;
    await shown(n);
    const old = seen[0].me;
    await step(60);
    const fresh = seen.filter(f => f.me !== old);
    assert.equal(fresh[0].look, CHANGED, 'at once');
    wants(inTurn(fresh), 'with a newer design');
    // ... and one that doesn't begins at the first again.
    await shown(put(having(2)));
    seen.length = 0;
    await step(2);
    assert.equal(seen[0].look, 0);
  });

  test(`${what}: design after design with the same picture changed, and nothing but that and what follows it is seen`, async t => {
    const { loop, seen, step, put, until } = await staged(t, having(0)), begins = { id: MY, picture: CHANGED };
    assert.equal(await loop(MY), 'played');
    // From twenty moments of it on, a second of clicks, ten of them: while it turns, too, rests, or comes to the end of its way.
    let usual = 0, others = 0, all = 0, its = 0;
    for (let round = 0; round < 20; round++) {
      await step(37 + 11 * round);
      const { me: old } = seen.at(-1);
      seen.length = 0;
      for (let n = 1; n <= 10; n++) { put(having(n), begins); await step(3); }
      const fresh = seen.filter(f => f.me !== old);
      assert.ok(fresh.length >= 28, `${fresh.length} frames`);
      all += fresh.length;
      usual += fresh.filter(f => f.look === null).length;
      others += fresh.filter(f => f.look !== null && f.look < CHANGED).length;
      its += fresh.filter(f => f.look === CHANGED).length;
    }
    assert.deepEqual({ usual, others, its }, { usual: 0, others: 0, its: all }, `of ${all} frames`);
    // And nobody has to click for it to go on.
    await until(() => seen.at(-1).look === 0, 200);
    assert.equal(seen.at(-1).look, 0);
  });
}

test('a picture that comes after the hit: the bug flies off with it, and the next one is hit as ever', async t => {
  const having = n => animated(design('bit'), ['attack', { way: 'still', change: play => ({ ...five(n)(play), hit: 2 }) }]);
  const { loop, seen, step, put, shown } = await staged(t, having(0));
  assert.equal(await loop(MY), 'played');
  await step(100);
  await shown(put(having(1), { id: MY, picture: CHANGED }));
  seen.length = 0;
  await step(100);
  assert.deepEqual(inTurn(seen).slice(0, 5).map(([one]) => one), [3, 4, 0, 1, 2]);
  const [next] = seen.find(f => f.bugs.length).bugs, last = seen.findLastIndex(f => f.bugs[0] === next);
  assert.deepEqual([seen[last].look, seen[last + 1].look], [1, 2], 'and hit with the third picture');
});

test('what isn\'t the number of one of its pictures is no picture: it begins with the first, as without it', async t => {
  const [[, having]] = KINDS, { loop, seen, step, put, shown, told } = await staged(t, having(0));
  for (const picture of [-1, PICTURES, 2.5, NaN, Infinity, 1e9, '3', '', null, true, {}, [3], undefined]) {
    assert.equal(await loop(MY, undefined, picture), 'played', String(picture));
    assert.equal(seen.at(-1).look, 0, `asked with ${String(picture)}`);
    await step(40);
    for (const begins of [{ id: MY, picture }, picture, { id: MY_OTHER, picture: CHANGED }, { picture: CHANGED }, { id: [MY], picture: CHANGED }]) {
      await shown(put(having(1 + told.length % 9), begins));
      seen.length = 0;
      await step(1);
      assert.equal(seen[0].look, 0, `brought along: ${JSON.stringify(begins)}`);
    }
    await loop(null);
    await step(10);
  }
  assert.equal(told.filter(m => m.type === 'failed').length, 0);
});

test('asked for after its design has begun, it begins at that picture then, once', async t => {
  const [[, having]] = KINDS, { loop, seen, step, put, shown, told } = await staged(t, having(0));
  assert.equal(await loop(MY), 'played');
  await shown(put(having(1)));
  await step(4);
  assert.equal(seen.at(-1).look, 0);
  const before = seen.length;
  assert.equal(await loop(MY, 2, CHANGED), 'played');
  assert.equal(seen.at(-1).look, CHANGED, 'the requested picture is on when the editor hears played');
  assert.ok(seen.slice(before).every(f => f.look !== null), 'no bare drawing during the change');
  seen.length = 0;
  await step(12);
  assert.deepEqual(inTurn(seen).map(([one]) => one).filter(one => one), [CHANGED, CHANGED + 1]);
  assert.ok(seen.every(f => f.look !== null));
  // Again, with it or with another: it goes on.
  for (const picture of [CHANGED, 1, 0]) {
    const before = seen.at(-1).look;
    assert.equal(await loop(MY, 2, picture), 'played');
    await step(1);
    assert.equal(seen.at(-1).look, before, `${picture}`);
  }
  assert.equal(told.filter(m => m.type === 'looping').length, 1);
  // Stopped and begun again it's a new one.
  await loop(null);
  await step(20);
  seen.length = 0;
  assert.equal(await loop(MY, 2, 2), 'played');
  assert.equal(seen.at(-1).look, 2);
});

test('a newer design while it turns at the end of the floor: it is turned at once, with no moment of its usual look', async t => {
  const having = n => animated(design('bit'), ['walk', { change: play => dotted(play, n) }]), { loop, seen, step, put, shown, until, fit } = await staged(t, having(0));
  assert.equal(await loop(MY), 'played');
  for (let n = 1; n < 7; n++) {
    await step(40);
    assert.ok(await until(() => seen.at(-1).look === null), 'it turns');
    await step(n % 4);
    const { x, me: old } = seen.at(-1);
    seen.length = 0;
    await shown(put(having(n)));
    await step(12);
    const fresh = seen.filter(f => f.me !== old);
    assert.ok(fresh.length > 8 && fresh.every(f => f.look !== null), `${n}: ${fresh.map(f => f.look)}`);
    assert.equal(fresh.at(-1).face, x > (fit().floor.x1 + fit().floor.x2) / 2 ? -1 : 1, 'it comes back');
  }
});

for (const [what, having] of KINDS.filter(([what]) => what === 'flying aside' || what === 'swimming')) {
  test(`${what}: when a newer design goes the other way, to have room for its picture, it looks there from its first frame`, async t => {
    const { loop, seen, step, put, shown, until } = await staged(t, having(0));
    assert.equal(await loop(MY), 'played');
    let others = 0;
    for (let n = 1; n <= 40; n++) {
      await step(5 + (n * 7) % 23);
      const { me: old, face } = seen.at(-1);
      seen.length = 0;
      await shown(put(having(n % 15), { id: MY, picture: CHANGED }));
      await until(() => seen.filter(f => f.me !== old).length >= 9);
      const fresh = seen.filter(f => f.me !== old).slice(0, 9), [{ face: way }] = fresh;
      if (way !== face) others++;
      assert.deepEqual(new Set(fresh.map(f => f.face)), new Set([way]), `${n}: it doesn't turn on the way`);
      assert.equal(Math.sign(fresh.at(-1).x - fresh[0].x), way, `${n}: it goes where it looks`);
    }
    assert.ok(others > 3, `${others} of them went the other way`);
  });
}

// Where the floor ends for the one animation it has: at the left (1) or at the right (-1).
const endOf = (c, side) => ends(c, c.design.plays[0])[side > 0 ? 0 : 1];
// A bee swings out to both sides of where she begins and ends a flight, so she can't do that at the very end of the floor. (far: from
// there, in her pixels.)
for (const [end, side] of [['left', 1], ['right', -1]]) {
  test(`flying, a bee at the ${end} end of the floor: she stays in the picture, and nothing of her way is left out`, async t => {
    const having = n => animated(design('bee'), ['fly', { view: 'side', way: 'still', change: five(n) }]);
    for (const size of SIZES) for (const far of [0, 3, 5.1]) await t.test(`${size.join('x')}, ${far} from it`, async t => {
      const { loop, seen, step, put, shown, until, me, fit } = await staged(t, having(0), size), c = me(), { floor } = fit();
      const x = endOf(c, side) + side * far * c.s;
      arrive(c, { ledge: FLOOR, dx: x - floor.x1, rest: 'stand' });
      await step(2);
      assert.equal(await loop(MY), 'played');
      near(seen.find(f => f.look !== null).x, x, 1.5 * c.s, 'she begins where she stood');
      await step(250);
      assert.ok(new Set(seen.map(f => f.face)).size === 2 && stretches(seen, f => f.x > (floor.x1 + floor.x2) / 2).length > 2, 'there and back');
      inside(seen, size);
      // Newer designs, while she is at that end again.
      for (let n = 1; n <= 12; n++) {
        await until(() => side * (seen.at(-1).x - x) < (12 - far) * c.s, 400);
        await step(n % 4);
        const last = seen.at(-1);
        seen.length = 0;
        await shown(put(having(n), { id: MY, picture: CHANGED }));
        await step(35);
        inside(seen, size);
        const fresh = seen.filter(f => f.me !== last.me).slice(0, 8);
        assert.deepEqual([new Set(fresh.map(f => f.look)), new Set(fresh.map(f => f.face)).size], [new Set([CHANGED]), 1], `${n}: with its picture at once, and it looks where it goes`);
        near(fresh[0].x, last.x, 5 * c.s, `${n}: where it was`);
      }
    });
  });
}

// Those that go straight up sway on the way, some of them further than they stand from the edge of the picture.
for (const [who, d] of flights.filter(([, , upright]) => upright)) {
  test(`flying up and down, ${who}: from the very ends of the floor, too, it stays in the picture`, async t => {
    for (const size of SIZES) for (const side of [1, -1]) await t.test(`${size.join('x')}, ${side > 0 ? 'left' : 'right'}`, async t => {
      const { loop, seen, step, me, fit } = await staged(t, d, size), c = me(), { floor } = fit(), x = endOf(c, side);
      arrive(c, { ledge: FLOOR, dx: x - floor.x1, rest: 'stand' });
      await step(2);
      assert.equal(await loop(MY), 'played');
      await step(500);
      assert.ok(Math.max(...seen.map(f => f.up)) >= 4, 'it flies');
      inside(seen, size);
    });
  });
}

// So little of its way is left that it would drift there, facing you and without a picture: it turns back instead.
for (const [what, having] of KINDS.filter(([what]) => what === 'flying aside' || what === 'swimming')) {
  test(`${what}: a newer design that comes just before the end of its way has a picture at once, too`, async t => {
    const { loop, seen, put, shown, step, until, me } = await staged(t, having(0)), both = new Set();
    assert.equal(await loop(MY), 'played');
    const left = ({ me: c, x, face }) => face * (endOf(c, -face) - x) / c.s;
    for (let n = 1; n <= 12; n++) {
      const near = 1 + n % 7;
      assert.ok(await until(() => { const f = seen.at(-1); return f?.look !== null && left(f) > 0.3 && left(f) < near; }, 900), `${n}: it gets there`);
      const { me: old, face } = seen.at(-1);
      both.add(face);
      seen.length = 0;
      await shown(put(having(n)));
      await step(12);
      const fresh = seen.filter(f => f.me !== old);
      assert.ok(fresh.length >= 10 && fresh.every(f => f.look !== null), `${n}, ${near} before the end: ${fresh.map(f => f.look)}`);
      assert.ok(me().s === old.s);
      await step(60);
    }
    assert.equal(both.size, 2, 'at both ends');
  });
}

// Far wider than the companion, or higher: there is room for that in the picture, and it is shown, never what it would do in its place.
const large = (as, view, w, h) => {
  const more = { walk: { stride: 6 }, idle: { times: 1 } }[as], d = walker(), { art: [row] } = view === 'side' ? d.body.side : d.body, wide = w + (row.length - w) % 2;   // (even or odd as its drawing is)
  const { design, left } = layPlays(d, [{ id: MY, name: 'Large', as, view, back: false, ...more, pictures: ['A', 'B'].map(ch => ({ art: Array(h).fill(ch.repeat(wide)), ms: 200 })) }], { colors: { A: '#ff0000', B: '#00ff00' } });
  assert.deepEqual(left, []);
  return design;
};
for (const as of ['walk', 'sleep', 'hop', 'idle', 'dance', 'travel', 'win', 'lose', 'pointer']) test(`${as}: pictures much larger than the companion are shown whole, also from the end of the floor`, async t => {
  for (const size of SIZES) for (const [w, h] of [[48, 14], [16, 40]]) await t.test(`${size.join('x')}, ${w} by ${h}`, async t => {
    const { loop, frames, fit, me, step } = await staged(t, large(as, as === 'walk' ? 'side' : 'front', w, h), size);
    if (fit().still) { assert.equal(await loop(MY), 'room'); return; }
    // From the very end of the floor.
    arrive(me(), { ledge: FLOOR, dx: 9 * me().s, rest: 'stand' });
    await step(2);
    assert.equal(await loop(MY), 'played');
    const seen = await frames(400), on = seen.filter(f => f.look !== null);
    assert.ok(on.length > 60, `${on.length} of ${seen.length} frames`);
    assert.deepEqual([...new Set(on.map(f => f.look))].sort(), [0, 1]);
    inside(on, size);
    // (It walks in without them, and never without them again.)
    if (as === 'walk') assert.ok(seen.slice(seen.indexOf(on[0])).every((f, i, all) => f.look !== null || all[i - 1].look !== null || Math.abs(f.x - all[i - 1].x) < 0.01), 'it never walks without them');
  });
});

test('a design that comes before the first had begun with it goes on where the one before both was', async t => {
  const having = n => animated(design('bit'), ['walk', { way: 'still', change: five(n) }]), { show, loop, seen, step, put, until, fit } = await staged(t, having(0));
  assert.equal(await loop(MY), 'played');
  await until(() => seen.at(-1).face === -1 && seen.at(-1).look !== null && seen.at(-1).x < (fit().floor.x1 + fit().floor.x2) / 2);
  // The next is there as soon as one takes the stage, five times.
  let left = 5;
  const off = show.runtime().on('change', ({ type }) => { if (type === 'designs' && left-- > 0) put(having(6 - left), { id: MY, picture: CHANGED }); });
  const last = seen.at(-1);
  seen.length = 0;
  put(having(1), { id: MY, picture: CHANGED });
  await step(3);
  off();
  const fresh = seen.filter(f => f.me !== last.me);
  assert.ok(left <= 0 && fresh.length, `${left} left`);
  for (const f of fresh) assert.deepEqual([f.look, f.face, Math.abs(f.x - last.x) < 4 * f.me.s], [CHANGED, last.face, true]);
});

test('both ends of the preview together: ten clicks in a second, and that picture stands there', async t => {
  const [[, having]] = KINDS, { stage, pass, drawn, me, told } = whole(t), looks = [];
  stage.tour(false);
  stage.loop(MY, { design: stage.show(having(0)) });
  for (let i = 0; i < 200 && !told.some(m => m.state === 'looping'); i++) await pass();
  await pass(20);
  const first = me(), answers = [], stop = drawn(c => { const look = c?.pose.variant ?? null; if (c && c !== first) looks.push(look && Number(look.split('-')[2])); });
  for (let n = 1; n <= 10; n++) { stage.loop(MY, { design: stage.show(having(n)), picture: CHANGED }).then(answer => answers.push(answer)); await pass(3); }
  await pass(4);
  assert.ok(looks.length > 24 && looks.every(look => look === CHANGED), `${looks}`);
  await pass(36);
  stop();
  assert.deepEqual([...new Set(looks)].slice(0, 4), [CHANGED, CHANGED + 1, 0, 1], `${looks}`);
  assert.deepEqual(answers.at(-1), { played: true, reason: null });
  assert.equal(answers.length, 10);
});

// ---------- what is asked for last ----------
test('null ends it: it comes down and stands there, and the same one can begin again', async t => {
  const { loop, frames, step, told, me } = await staged(t, animated(design('spark'), 'fly'));
  assert.equal(await loop(MY), 'played');
  await step(20);
  assert.equal(await loop(null), 'stopped');
  await step(60);
  const seen = await frames(200);
  assert.deepEqual([new Set(seen.map(f => `${f.look} ${f.up}`)), !!me().anchor], [new Set(['null 0']), true], 'on the floor, not on a shelf it came by');
  assert.deepEqual([lastLoop(told).key, lastLoop(told).reason], [null, 'stopped']);
  assert.equal(await loop(null), 'stopped', 'also when there is none');
  assert.equal(await loop(MY), 'played');
});

test('with the tour on, that goes on after it, and not before', async t => {
  const { show, loop, step, frames, told } = await staged(t, animated(design('bit'), 'sleep'));
  show.tour(true);
  await step(50);
  assert.equal(await loop(MY), 'played');
  told.length = 0;
  assert.ok((await frames(600)).every(f => f.look !== null), 'it sleeps on');
  assert.ok(!told.some(m => m.type === 'playing' && m.key));
  await loop(null);
  await step(200);
  assert.ok(told.some(m => m.type === 'playing' && m.key), 'the tour');
});

test('a move takes its place, and one that can\'t be had doesn\'t', async t => {
  const { loop, play, frames, told, step } = await staged(t, animated(design('bit'), 'sleep'));
  assert.equal(await loop(MY), 'played');
  assert.equal((await play('nothing')).reason, 'unknown');
  assert.ok((await frames(60)).every(f => f.look !== null), 'it sleeps on');
  const move = play('hop');
  await step(2);
  assert.deepEqual([lastLoop(told).key, lastLoop(told).reason], [null, 'replaced']);
  assert.equal((await move).played, true);
  assert.ok((await frames(200)).every(f => f.look === null), 'it stays awake');
});

test('another animation of the same design takes its place; the same one again just goes on', async t => {
  const both = animated(design('bit'), 'sleep', ['idle', { id: MY_OTHER }]), { loop, frames, told, me } = await staged(t, both);
  assert.equal(await loop(MY), 'played');
  const before = told.length;
  assert.equal(await loop(MY), 'played');
  assert.equal(told.slice(before).filter(m => m.type === 'looping').length, 0);
  assert.ok((await frames(30)).every(f => f.look !== null), 'it didn\'t get up');
  assert.equal(await loop(MY_OTHER), 'played');
  assert.ok(me().pose.variant.startsWith(MY_OTHER));
  assert.deepEqual(told.filter(m => m.type === 'looping').map(m => m.key), [MY, null, MY_OTHER]);
});

test('of a thousand at once only the last counts, and each has its answer', async t => {
  const both = animated(design('bit'), 'sleep', ['idle', { id: MY_OTHER }]), { show, told, step, until, asks } = await staged(t, both);
  const from = told.length, calls = [];
  for (let i = 0; i < 1000; i++) { if (i % 7 === 3) show.loop(null, 1, undefined); else calls.push(asks(i % 2 ? MY : i % 5 ? MY_OTHER : 'my-00000000000f')); }
  calls.push(asks(MY));
  await until(() => calls.every(call => told.some(m => m.call === call)));
  await step(30);
  const answers = calls.map(call => told.filter(m => m.type === 'played' && m.call === call));
  assert.ok(answers.every(all => all.length === 1), 'one answer each');
  assert.equal(answers.at(-1)[0].played, true);
  assert.ok(answers.slice(0, -1).every(([{ played }]) => !played));
  assert.deepEqual(told.slice(from).filter(m => m.type === 'looping').map(m => m.key), [MY], 'the others never began');
});

test('it belongs to a design: one of an older or a newer one never begins, and neither does what isn\'t in it', async t => {
  const { loop, put, shown, step, told } = await staged(t, animated(design('bit'), 'idle')), first = 1;
  const second = put(animated(design('bit'), ['idle', { change: play => dotted(play, 2) }]));
  await shown(second);
  assert.equal(await loop(MY, first), 'dropped');
  assert.equal(await loop(MY, second + 1), 'dropped');
  for (const id of ['my-000000000003', 'idle', '', '__proto__', 'constructor', 0, 7, true, undefined, {}, ['x'], [MY]]) assert.equal(await loop(id), 'unknown', JSON.stringify(id));
  await step(60);
  assert.equal(told.filter(m => m.type === 'looping').length, 0);
  assert.equal(await loop(MY, second), 'played');
});

// ---------- when it can't be ----------
test('an animation that throws is named once, the last good design is back, and it isn\'t tried again by itself', async t => {
  const { loop, put, step, told, until, me, frames } = await staged(t, { ...animated(design('bit'), 'walk'), name: 'Good' });
  assert.equal(await loop(MY), 'played');
  const bad = animated(design('bit'), ['walk', { change: play => dotted(play, 1) }]);
  bad.body.side.variants[`${MY}-0`].art[2] = null;            // (no check would let that through)
  const n = put(bad);
  assert.ok(await until(() => told.some(m => m.type === 'failed')));
  await step(100);
  assert.deepEqual(told.filter(m => m.type === 'failed').map(({ design, key, empty }) => [design, key, empty]), [[n, MY, false]]);
  assert.deepEqual([lastLoop(told).key, lastLoop(told).reason, me()?.design.name], [null, 'failed', 'Good']);
  const seen = await frames(100);
  assert.ok(seen.length === 100 && seen.every(f => f.look === null && f.x === seen[0].x), 'it stands there');
  assert.equal(await loop(MY, 1), 'played', 'the good one\'s own can be asked for');
});

test('... also when it fails while it plays: that move is broken in this design, and a newer one may have it', async t => {
  const good = animated(design('bit'), 'idle'), it = await staged(t, good), { loop, put, shown, step, told, until, me, frames, play } = it;
  const n = put(animated(design('bit'), ['idle', { change: play => dotted(play, 1) }]));
  assert.ok(await shown(n));
  // Its third picture can't be drawn while it plays.
  const { variants } = me().design.body, third = variants[`${MY}-2`];
  Object.defineProperty(variants, `${MY}-2`, { enumerable: true, get() { if (me()?.pose.variant === `${MY}-2`) throw new Error('no such picture'); return third; } });
  assert.equal(await loop(MY, n), 'played');
  assert.ok(await until(() => told.some(m => m.type === 'failed'), 200), 'it failed');
  await step(200);
  assert.deepEqual(told.filter(m => m.type === 'failed').map(({ design, key, empty }) => [design, key, empty]), [[n, MY, false]]);
  assert.deepEqual([lastLoop(told).key, lastLoop(told).reason], [null, 'failed']);
  assert.ok(me(), 'the design is back');
  assert.ok((await frames(100)).every(f => f.look === null), 'and stands there');
  assert.equal(await loop(MY, n), 'failed');
  assert.equal((await play('hop')).played, true, 'the rest of it still can be had');
  const next = put(good);
  await shown(next);
  assert.equal(await loop(MY, next), 'played');
});

test('in a skin it rests in it doesn\'t begin; one put on under way holds it for as long', async t => {
  const mine = animated(design('bit'), 'walk'), skin = Object.keys(mine.skins)[0];
  mine.plays[0].notIn = [skin];
  const { show, loop, step, frames, told } = await staged(t, mine);
  show.wear({ skin });
  await step(3);
  assert.equal(await loop(MY), 'skin');
  show.wear({});
  await step(3);
  assert.equal(await loop(MY), 'played');
  await step(30);
  show.wear({ skin });
  await step(120);
  const seen = await frames(60);
  assert.ok(seen.every(f => f.look === null && f.x === seen[0].x), 'it waits');
  show.wear({});
  await step(40);
  assert.ok((await frames(30)).some(f => f.look !== null), 'and goes on');
  assert.equal(told.filter(m => m.type === 'looping').length, 1);
});

test('a flight that is never seen from the view of its pictures is "unseen"', async t => {
  const { loop, step, told, frames } = await staged(t, flown(design('docker'), 'side'));
  assert.equal(await loop(MY), 'unseen');
  await step(100);
  assert.ok((await frames(60)).every(f => f.up === 0));
  assert.equal(told.filter(m => m.type === 'looping').length, 0);
});

for (const [who, d] of [['a bee, which flies seen from the side', flown(design('bee'))], ['a flower, whose way down has a look of its own', flown(design('camelia'))]]) {
  test(`... and so is one of which there is only a glimpse: ${who}`, async t => {
    const { loop, told, until, frames, step } = await staged(t, d);
    await loop(MY);
    assert.ok(await until(() => lastLoop(told)?.reason === 'unseen' || told.some(m => m.reason === 'unseen'), 400));
    await step(60);
    assert.ok((await frames(200)).every(f => f.look === null && !f.up), 'it stands');
  });
}

test('the floor is all there is to stand on while it goes on, whatever it puts on, and the shelves are back after it', async t => {
  const { show, loop, step } = await staged(t, animated(design('bit'), 'sleep')), shelves = () => discoverLedges().filter(({ id }) => String(id).includes('shelf')).length;
  assert.equal(shelves(), 2);
  assert.equal(await loop(MY), 'played');
  for (const worn of [{ hat: 'crown' }, { hat: 'crown', skin: 'galaxy' }, {}]) { show.wear(worn); await step(3); assert.equal(shelves(), 0); }
  await loop(null);
  await step(5);
  assert.equal(shelves(), 2);
});

test('one too big for the frame is a still picture: "room", also when it gets that big under way', async t => {
  const { loop, show, space, step, told, last } = await staged(t, animated(design('bit'), 'idle'));
  assert.equal(await loop(MY), 'played');
  space.height = 30;
  show.refit();
  await step(5);
  assert.equal(last('shown').still, true);
  assert.deepEqual([lastLoop(told).key, lastLoop(told).reason], [null, 'room']);
  assert.equal(await loop(MY), 'room');
});

test('large pictures and a hat: it gets smaller, and stays in the frame', async t => {
  const tall = play => ({ ...play, pictures: play.pictures.map(({ art, ...rest }) => { const w = art[0].length, wide = Math.min(48, w + 20) - (Math.min(48, w + 20) - w) % 2, pad = (wide - w) / 2; return { ...rest, art: [...Array(18).fill('.'.repeat(wide)).map((row, i) => (i < 2 ? art[art.length - 3].match(/[^.]/)[0].repeat(wide) : row)), ...art.map(row => '.'.repeat(pad) + row + '.'.repeat(pad))] }; }) });
  for (const as of ['idle', 'sleep', 'walk']) for (const hat of ['none', 'crown']) await t.test(`${as}, ${hat}`, async t => {
    const { show, loop, frames, step } = await staged(t, animated(design('bit'), [as, { change: tall }]));
    show.wear({ hat });
    await step(5);
    assert.equal(await loop(MY), 'played');
    inside(await frames(400), SIZES[0]);
  });
});

test('another size of the frame: the walk goes on, to its new end', async t => {
  const { loop, show, space, step, told, frames, fit } = await staged(t, animated(design('bit'), 'walk'));
  assert.equal(await loop(MY), 'played');
  await step(60);
  Object.assign(space, { width: 260, height: 170 });
  show.refit();
  await step(5);
  const seen = await frames(700), xs = seen.map(f => f.x);
  inside(seen, [260, 170]);
  assert.ok(Math.max(...xs) - Math.min(...xs) > (fit().floor.x2 - fit().floor.x1) / 3);
  assert.equal(told.filter(m => m.type === 'looping').length, 1);
});

// ---------- while nobody sees it ----------
test('during a rest nothing is drawn, and it goes on after it; asked for meanwhile, it begins then', async t => {
  const { loop, show, step, seen, told, asks } = await staged(t, animated(design('bit'), 'sleep'));
  show.rest(true);
  const call = asks(MY);
  await step(100);
  assert.deepEqual([seen.length, told.filter(m => m.call === call).length], [0, 0]);
  show.rest(false);
  await step(60);
  assert.equal(told.find(m => m.call === call).played, true);
  show.rest(true);
  await step(2);
  seen.length = 0;
  await step(100);
  assert.equal(seen.length, 0);
  show.rest(false);
  await step(30);
  assert.ok(seen.length > 20 && seen.every(f => f.look !== null), 'still asleep');
  assert.equal(await loop(null), 'stopped');
});

test('with less motion asked for in the system it plays when somebody asks, and not by itself', async t => {
  const { loop, show, frames, step } = await staged(t, animated(design('bit'), 'walk'));
  show.tour(null); show.reducedMotion(true);
  assert.ok((await frames(200)).every(f => f.look === null && f.x === 0 + f.me.x));
  assert.equal(await loop(MY), 'played');
  assert.ok(new Set((await frames(60)).map(f => f.x)).size > 30, 'it walks');
  await loop(null);
  await step(30);
  const seen = await frames(200);
  assert.ok(seen.every(f => f.look === null && f.x === seen[0].x), 'and stands');
});

// ---------- anything in any order ----------
const change = n => play => dotted(play, n), MAKES = [
  // Six of three companions that have it, for another moment each, some with a second one; and what has none, throws or is refused.
  ...[0, 1, 2].flatMap(n => [animated(design('bit'), ['walk', { change: change(n) }]), animated(design('bit'), ['idle', { change: change(n) }], ['sleep', { id: MY_OTHER }]), animated(design('jellyfish'), ['fly', { change: change(n) }]), animated(design('medusa'), ['sleep', { change: change(n) }]), animated(design('bit'), ['attack', { way: 'still', change: change(n) }], ['idle', { id: MY_OTHER }]), animated(design('bit'), ['dance', { change: change(n) }], ['idle', { id: MY_OTHER }])]),
].map(d => ({ d, has: d.plays.map(({ id }) => id) }));
const NONE = [design('bit'), design('medusa')].map(d => ({ d, has: [] })), BAD = [{ ...design('bit'), body: { ...design('bit').body, eyes: [null] } }, { ...design('bit'), refuse: true }].map(d => ({ d, has: [], bad: true }));

test(`after ${ORDERS} random orders of designs, loops, moves, rests and faults it does what was asked for last`, async t => {
  for (let seed = 1; seed <= ORDERS; seed++) await t.test(`${seed}`, async t => {
    const random = randomFrom(seedOf(`orders ${seed}`)), below = n => Math.floor(random() * n), one = list => list[below(list.length)], did = [];
    const { stage, pass, told, me, drawn, hang, again } = whole(t, { check: async d => { if (d.refuse) throw Object.assign(new Error('no'), { code: 'no' }); return { design: d, notes: [] }; } });
    const answers = [], asks = (what, promise) => { const entry = { what, all: [] }; answers.push(entry); promise.then(answer => entry.all.push(answer)); return entry; };
    let count = 0, resting = false, hung = false;
    const show = make => { const n = stage.show(make.d); did.push(`show ${n} ${make.d.id} ${make.bad ? 'bad' : make.d.plays?.map(p => p.as).join('+') ?? 'none'}`); return n; };
    const loop = (id, about, picture) => { did.push(`loop ${String(id).at(-1)} ${about}${picture === undefined ? '' : ` from ${picture}`}`); return asks('loop', stage.loop(id, { design: about, picture })); };
    const orders = [
      () => { count = show(one(MAKES)); }, () => { count = show(one(MAKES)); loop(MY, count); }, () => { count = show(one(NONE)); }, () => { count = show(one(BAD)); }, () => { stage.drop(); did.push('drop'); },
      () => { count = show(one(MAKES)); loop(MY, count, one([0, 1, 2, 77, -1, '1'])); }, () => loop(one([MY, MY_OTHER]), undefined, one([undefined, 1])), () => loop(MY, Math.max(1, count - below(3))), () => loop(null), () => loop(one(['nothing', 5, 'my-00000000000f'])), () => { did.push('hop'); asks('play', stage.play(one(['hop', 'near', 'dance.sway', 'nothing']))); },
      () => { resting = !resting; did.push(`rest ${resting}`); stage.rest(resting); }, () => { did.push('wear'); stage.wear({ hat: one(['none', 'crown']) }); }, () => { did.push('tour'); stage.tour(random() < 0.5); }, () => { if (random() < 0.3) { did.push('hang'); hung = true; hang(); } }, () => { if (random() < 0.4) { did.push('again'); again(); } },
    ];
    for (let i = below(18); i > 0; i--) { one(orders)(); if (random() < 0.8) await pass(1 + below(random() < 0.2 ? 60 : 8)); }
    // What is asked for last, and what is to be seen of it then.
    stage.rest(false); stage.tour(false);
    if (hung) await pass(330);                                 // (a frame that has stopped answering is there again by then)
    const ends = {
      'a design and it': () => { const make = one(MAKES), n = show(make); return { asked: loop(MY, n), sees: MY }; },
      'the other one of a design': () => { const make = one(MAKES.filter(({ has }) => has.length > 1)); show(make); return { asked: loop(MY_OTHER), sees: MY_OTHER }; },
      'it, and a newer design with it': () => { show(one(MAKES)); loop(MY); show(one(MAKES)); return { sees: MY }; },
      'it, and a design without it': () => { show(one(MAKES)); loop(MY); show(one(NONE)); return { sees: null }; },
      'null after it': () => { loop(MY, show(one(MAKES))); return { asked: loop(null), sees: null }; },
      'it after null': () => { const n = show(one(MAKES)); loop(null); return { asked: loop(MY, n), sees: MY }; },
      'a move after it': () => { const n = show(one(MAKES)); loop(MY, n); return { asked: asks('play', stage.play('hop', { design: n })), sees: null }; },
      'one of a design that is refused': async () => { show(one(NONE)); loop(null); await pass(40); return { asked: loop(MY, show(BAD[1])), sees: null }; },
    }, [what, end] = one(Object.entries(ends)), { asked, sees } = await end();
    await pass(150);
    const seen = new Set(), stop = drawn(c => { const name = c && (c.pose.variant || c.pose.fly?.(clockNow(), c.view)); seen.add(name?.startsWith('my-') ? name.slice(0, 15) : 'none'); });
    await pass(110);
    for (let i = 0; i < 5 && !seen.has(sees ?? 'none'); i++) await pass(60);   // (from one bug to the next it can take longer)
    stop();
    const detail = JSON.stringify({ seed, what, did, sees, seen: [...seen], answers,
      states: told.slice(-20).map(({ state, design, key, look, reason, code }) => [state, design, key ?? look, reason ?? code]) });
    assert.ok(me(), detail);
    assert.equal(seen.has(sees ?? 'none'), true, detail);
    assert.deepEqual([...seen].filter(name => name !== 'none' && name !== sees), [], detail);
    if (asked && sees) assert.deepEqual(asked.all, [{ played: true, reason: null }], detail);
    assert.ok(answers.every(({ all }) => all.length === 1), `one answer each: ${detail}`);
    assert.equal(told.findLast(({ state }) => state === 'looping')?.key ?? null, sees, detail);
  });
});
