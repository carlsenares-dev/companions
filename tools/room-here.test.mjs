// The room an animation takes that somebody drew (engine/room-here.js, playHere in engine/plays.js): a companion that has a large one goes
// wherever it would go without it, and the animation comes only where there is room for it. Else it does what it would do without.
//   node --test tools/room-here.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { env, FLOOR, makeStage, props } from './lib/pretend-stage.mjs';
import { KINDS, bird, figure } from './lib/bird.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const { ability, importMoves } = await import('../engine/abilities.js');
const { startRun } = await import('../engine/core.js');
const { playsFor } = await import('../engine/plays-here.js');
const { chooseSpot, findSpots, ownWays, pestFight, sleep } = await import('../engine/acts.js');
const { clearsTop, fits, heightOf, landsOn, marginOn, spotPoint } = await import('../engine/companion.js');
const { duel } = await import('../engine/fights.js');
const { idleFitsRoom } = await import('../engine/idle-room.js');
const { MADE_DEFAULTS } = await import('../engine/made-moves.js');
const { MOMENTS, isSwitched } = await import('../engine/play-moments.js');
const { playName } = await import('../engine/play-pictures.js');
const { boxIn, playHere, withPlays } = await import('../engine/plays.js');
const { play: playWithPointer } = await import('../engine/pointer-play.js');
const { calls, pointerInput, resetPointer } = await import('../engine/pointer.js');
const { roomHere } = await import('../engine/room-here.js');
const { dance } = await import('../engine/together.js');
const { travelTo } = await import('../engine/travel.js');
const { sleeperFor } = await import('../engine/abilities/playerbedgift.js');
await importMoves([...Object.values(MADE_DEFAULTS), { pointer: 'nekochase' }].map(moves => ({ moves })));

const S = 4, SIDE = ['walk', 'attack'];
// What the choice asks for: the moment, or the name of one with a switch.
const nameOf = (me, play) => (isSwitched(play.as) ? playName(me.design, play) : play.as);
const drawn = (kind, as, size, more = {}, how) => bird(kind, [{ as, size, view: SIDE.includes(as) ? 'side' : 'front', ...more }], how);
const showing = me => !!me.pose.variant?.startsWith('my-play');
const spotOn = (stage, id, x) => { const ledge = stage.ledge(id); return { ledge, dx: x * S - ledge.geom().x1, rest: 'stand' }; };

// ---------- where it goes ----------
// A window of 40 squares, one just under the top of the screen, one at its side, and one with a low room over it.
const WINDOWS = [{ id: 'narrow', x1: 30, x2: 70, rise: 40 }, { id: 'high', x1: 90, x2: 190, rise: 142 }, { id: 'side', x1: -20, x2: 24, rise: 70 }, { id: 'low', x1: 200, x2: 290, rise: 60, more: { room: 13 * S } }, { id: 'line', x1: 200, x2: 226, rise: 90, more: { inside: true, room: 20 * S } }];
function places(design, seed) {
  const stage = makeStage({ seed, windows: WINDOWS, ceiling: 0 }), me = stage.add(withPlays(design), 'floor', 60), told = [];
  for (const l of ['floor', ...WINDOWS.map(({ id }) => id)].map(stage.ledge)) told.push([l.id, marginOn(me, l.geom(), S), fits(me, l), clearsTop(me, l), landsOn(me, l)]);
  Math.random = randomFrom(seedOf(seed));
  const spots = [{}, { only: 'edge' }, { only: 'floor' }, { near: { x: 0, y: 0 } }].flatMap(options => findSpots(me, options).map(({ spot, ...more }) => ({ id: spot.ledge.id, dx: spot.dx, rest: spot.rest, ...more })));
  const chosen = Array.from({ length: 5 }, () => chooseSpot(me)).map(spot => spot && [spot.ledge.id, spot.dx, spot.rest]);
  stage.done();
  return { told, high: heightOf(me), spots, chosen };
}

test('it goes wherever it would go without its animations, however large they are', () => {
  for (const kind of Object.keys(KINDS)) {
    const id = 'my-000000000001', without = new Map();
    for (const as of MOMENTS) for (let seed = 0; seed < 8; seed++) {
      if (!without.has(seed)) without.set(seed, places({ ...bird(kind, []), id }, `seed ${seed}`));
      assert.deepEqual(places({ ...drawn(kind, as, [48, 48]), id }, `seed ${seed}`), without.get(seed), `${kind}, ${as}, seed ${seed}`);
    }
    const { told, spots } = without.get(0);
    assert.ok(told.find(([id]) => id === 'narrow').at(-1), 'the window of 40 squares is one of them');
    assert.ok(new Set(spots.map(spot => spot.id)).size >= 4);
  }
});

// ---------- whether there is room ----------
test('there is room at a place where it ends within the surface and the screen, give or take two squares, or goes no further than itself', () => {
  makeStage({ ceiling: 40 }).done();
  Object.assign(env, { W: 1200, H: 640 });
  const box = { left: 24, right: 20, up: 30 }, own = { left: 4, right: 5, up: 8 }, geo = { x1: 400, x2: 800, y: 300 }, at = more => roomHere({ ...box, ...more.box }, own, { x: 600, y: 300, s: S, ledge: { geom: () => geo }, ...more });
  const on = more => ({ ledge: { geom: () => ({ ...geo, ...more }) } });
  assert.ok(at({}));
  // Two squares over, and one pixel more than that. Where a surface names a room, or says that all of it has to stay within, none.
  for (const [exact, over] of [[{}, 8], [{ room: 120 }, 0], [{ inside: true }, 0]]) {
    for (const [side, edge, way] of [['x1', 600 - 24 * S, 1], ['x2', 600 + 20 * S, -1]]) {
      assert.ok(at(on({ ...exact, [side]: edge + way * over })), `${side}, ${JSON.stringify(exact)}`);
      assert.equal(at(on({ ...exact, [side]: edge + way * (over + 1) })), false, `${side}, ${JSON.stringify(exact)}`);
    }
  }
  assert.equal(at(on({ room: 119 })), false);
  assert.deepEqual([112, 111].map(clearance => at(on({ clearance }))), [true, false]);
  // The top of the screen, wherever it stands: 40 is where that begins. Where the window is told to be further down than it is shown, that counts.
  assert.deepEqual([152, 151].map(y => at({ y, ...on({ y }) })), [true, false]);
  assert.deepEqual([152, 151].map(told => at({ y: 100, ...on({ y: 100, told }) })), [true, false]);
  assert.deepEqual([152, 151].map(y => at({ y, ledge: null })), [true, false]);
  // The sides of the screen, with a surface that goes further and without any.
  for (const where of [on({ x1: -500, x2: 3000 }), { ledge: null }]) assert.deepEqual([88, 87, 1200 - 72, 1200 - 71].map(x => at({ x, ...where })), [true, false, true, false]);
  // No further than itself is always fine, each side for itself.
  const tight = on({ x1: 598, x2: 602, room: 10 });
  assert.ok(at({ ...tight, box: own }));
  for (const side of ['left', 'right', 'up']) assert.equal(at({ ...tight, box: { ...own, [side]: own[side] + 1 } }), false, side);
  // A single point has no ends, and one that is gone has no room.
  assert.ok(at(on({ x1: 600, x2: 600 })));
  assert.equal(at({ ledge: { geom: () => null } }), false);
});

test('one no larger than the companion itself plays at every place it can stand', () => {
  for (const kind of Object.keys(KINDS)) for (const as of MOMENTS.filter(as => as !== 'fly')) for (const view of ['front', 'side']) {
    const stage = makeStage({ windows: WINDOWS, ceiling: 0, seed: as }), me = stage.add(withPlays(drawn(kind, as, [8, kind === 'legs' ? 8 : 7], { view })), 'floor', 60), [play] = me.design.plays;
    for (const { spot } of Array.from({ length: 10 }, () => findSpots(me)).flat()) {
      stage.stand(me, spot);
      assert.ok(playHere(me, nameOf(me, play)), `${kind}, ${as}, ${view}: ${spot.ledge.id} at ${spot.dx / S}`);
    }
    // At the very end of a line of text with exactly as much room as it is high.
    const box = boxIn(me, play), geo = { x1: 400, x2: 400 + 2 * box.left * S, y: 300, room: box.up * S, inside: true };
    stage.stand(me, { ledge: { id: 'line', kind: 'text', geom: () => geo }, dx: box.left * S, rest: 'stand' });
    assert.ok(playHere(me, nameOf(me, play)), `${kind}, ${as}, ${view}`);
    stage.done();
  }
});

test('its room goes by where it will stand: sitting and leaning it gets up first, and hanging there is none', () => {
  const stage = makeStage({ windows: WINDOWS, ceiling: 0 }), me = stage.add(withPlays(drawn('legs', 'idle', [30, 20])), 'narrow', 50), [play] = me.design.plays, name = nameOf(me, play);
  for (const rest of ['stand', 'sit', 'lounge']) { stage.stand(me, { ...spotOn(stage, 'narrow', 50), rest }); assert.ok(playHere(me, name), rest); }
  stage.stand(me, { ...spotOn(stage, 'narrow', 41), rest: 'sit' });
  assert.equal(playHere(me, name), null);
  me.anchor = { ...spotOn(stage, 'narrow', 50), rest: 'hang' };
  assert.equal(playHere(me, name), null);
  // In the air, with nothing under it, only the screen counts.
  Object.assign(me, { anchor: null, x: 16 * S, y: 300 });
  assert.ok(playHere(me, name));
  me.x = 12 * S;
  assert.equal(playHere(me, name), null);
  stage.done();
});

test('it is measured as it is dressed: with the hat where the head is in each picture', () => {
  const stage = makeStage({ windows: WINDOWS }), wear = head => ({ body: 'none', head });
  // Wings as high as 24 squares go up beside its head. Its hat stays between them, and takes nothing away.
  const wings = drawn('legs', 'idle', [16, 24], {}, { body: { head: { cols: [2, 5], top: 0 } } });
  for (const [look] of wings.plays[0].steps) wings.body.variants[look].art = figure(16, 24).map((row, r) => (r < 14 ? 'aa............aa' : row));
  const me = stage.add(withPlays(wings), 'floor', 100), [play] = me.design.plays, name = nameOf(me, play), bare = boxIn(me, play);
  me.outfit = wear('tophat');
  assert.deepEqual([bare.up, boxIn(me, play).up], [24, 24]);
  const top = room => { me.anchor = { ledge: { geom: () => ({ x1: 0, x2: 1200, y: me.y, room }) }, dx: me.x, rest: 'stand' }; return !!playHere(me, name); };
  assert.deepEqual([top(24 * S), top(24 * S - 1)], [true, false]);
  // Its head goes to the side in one picture, and its hat with it, over the end of that.
  const leans = drawn('legs', 'idle', [12, 10], {}, { body: { head: { cols: [2, 5], top: 0 } } });
  leans.body.variants[leans.plays[0].steps[1][0]].head = { cols: [9, 12], top: 0 };
  const other = stage.add(withPlays(leans), 'floor', 200), plain = boxIn(other, other.design.plays[0]);
  other.outfit = wear('tophat');
  const hatted = boxIn(other, other.design.plays[0]);
  assert.ok(hatted.right > plain.right && hatted.up > plain.up && hatted.left === plain.left, JSON.stringify([plain, hatted]));
  other.outfit = wear('none');
  assert.deepEqual(boxIn(other, other.design.plays[0]), plain);
  stage.done();
});

test('a skin that adds to a picture counts where that one is worn', () => {
  const cape = { label: 'Cape', extra: { front: [[6, 2, ['a'.repeat(16)]]] } }, stage = makeStage({ windows: WINDOWS });
  const [plain, caped] = [undefined, 'cape'].map((skin, i) => stage.add(withPlays({ ...drawn('legs', 'idle', [12, 10], {}, { skins: { cape } }), id: `my-00000000000${i + 1}` }), 'floor', 60 + 60 * i, { skin }));
  const [a, b] = [plain, caped].map(me => boxIn(me, me.design.plays[0]));
  assert.ok(b.right >= a.right + 4, JSON.stringify([a, b]));
  stage.done();
});

// ---------- what comes instead ----------
// Each moment on a window it is too wide for, and in the middle of the floor. what(me, stage): what it does then; instead(me): seen when
// it does that without the pictures.
const HOW = {
  walk: { act: (me, stage, [a, b]) => g => travelTo(spotOn(stage, a, b + 12), g, 'walk'), instead: me => me.moving },
  sleep: { act: (me, stage) => { const until = stage.now() + 4000; return g => sleep(g, () => stage.now() > until, { minMs: 0, bed: false }); }, instead: me => me.sleeping },
  attack: { act: me => g => pestFight(g, me.anchor, 'bug'), instead: () => [...props].some(p => p.kind === 'pest' && p.hit) },
  hop: { act: (me, stage, [a, b]) => g => travelTo(spotOn(stage, a, b + 12), g, 'hop', true), instead: me => me.jump > 0 },
  dance: { act: () => g => dance(g, beatOf(), 9), instead: me => me.jump > 0 || me.pose.armL !== 'side' || me.rot !== 0 || me.shape.bh !== me.shapes.normal.bh },
};
let clock = null;
const beatOf = () => { const t0 = clock.now(); return { host: null, plain: true, t0, beatMs: 500, on: true, live: () => true, beat: now => { const k = Math.max(0, now - t0); return { n: Math.floor(k / 500), f: (k % 500) / 500 }; } }; };
for (const [as, { act, instead }] of Object.entries(HOW)) test(`${as}: its pictures where there is room for them, and without it what it does by itself`, async () => {
  for (const [at, wide, shows] of [[['w', 54], 66, false], [['floor', 150], 66, true], [['w', 54], 14, true]]) {
    const stage = clock = makeStage({ windows: [{ id: 'w', x1: 40, x2: 100, rise: 40 }], seed: as }), me = stage.add(withPlays(drawn('legs', as, [wide, 12])), ...at);
    let pictures = 0, own = 0;
    stage.run(me, act(me, stage, at));
    await stage.play(30000, () => { if (showing(me)) pictures++; else if (instead(me)) own++; return !me.busy; });
    assert.deepEqual([me.busy, stage.errors], [false, []]);
    assert.ok(shows ? pictures > 10 : pictures === 0 && own > 0, `${wide} wide on ${at}: ${pictures} frames with pictures, ${own} of its own`);
    stage.done();
  }
});

test('now and then: it is among the things it might do only where there is room', () => {
  const stage = makeStage({ windows: WINDOWS, ceiling: 0 }), me = stage.add(withPlays(drawn('legs', 'idle', [48, 48])), 'narrow', 50), [name] = me.design.moves.idle;
  const is = (id, x, rest = 'stand') => { stage.stand(me, { ...spotOn(stage, id, x), rest }); assert.equal(ownWays(me).includes(name), idleFitsRoom(me, name)); return idleFitsRoom(me, name); };
  assert.deepEqual([is('narrow', 50), is('floor', 50), is('floor', 21.5), is('floor', 22), is('floor', 278), is('floor', 278.5), is('high', 140), is('low', 245)], [false, true, false, true, true, false, false, false]);
  // Asked for, it plays wherever it is.
  me.askedFor = name;
  assert.ok(is('narrow', 50));
  me.askedFor = null;
  // A window that is made narrower counts the next time.
  stage.wins[0].x2 = 100;
  assert.ok(is('narrow', 65));
  stage.wins[0].x2 = 70;
  assert.equal(is('narrow', 50), false);
  // One that goes away in that moment has none.
  const gone = { ...stage.ledge('narrow'), geom: () => null };
  me.anchor = { ledge: gone, dx: 10, rest: 'stand' };
  assert.equal(playHere(me, name), null);
  stage.done();
});

test('a walk needs room at both of its ends, and one square over the end of a window is nothing', async () => {
  const walks = async (wide, from, to) => {
    const stage = makeStage({ windows: [{ id: 'w', x1: 40, x2: 100, rise: 40 }] }), me = stage.add(withPlays(drawn('legs', 'walk', [wide, 10])), 'w', from);
    let on = 0;
    stage.run(me, g => travelTo(spotOn(stage, 'w', to), g, 'walk'));
    await stage.play(20000, () => { if (showing(me)) on++; return !me.busy; });
    assert.deepEqual([stage.errors, Math.round(me.x / S)], [[], to]);
    stage.done();
    return on > 0;
  };
  assert.deepEqual([await walks(20, 70, 91), await walks(20, 70, 49), await walks(40, 60, 80), await walks(40, 58, 82), await walks(40, 57, 80), await walks(40, 60, 83)], [true, true, true, true, false, false]);
});

test('a hop and a trip need room at the highest point of their way as well', () => {
  const stage = makeStage({ windows: [{ id: 'left', x1: 20, x2: 90, rise: 130 }, { id: 'right', x1: 110, x2: 180, rise: 130 }], ceiling: 0 });
  const its = { hop: (me, spot) => { const player = playsFor(me.design); return !!player.hopHere(me, spotPoint(me, spot), S, spot.ledge); },
    travel: (me, spot) => ability(me.design.moves.travel.at(-1)).goes(me, spot, me.anchor.ledge) };
  // Both windows are 24 squares under the top. A hop from one to the other goes 14 higher, and a trip 6.
  for (const [as, high, there] of [['hop', 12, true], ['hop', 13, false], ['travel', 20, true], ['travel', 21, false]]) {
    const me = stage.add(withPlays(drawn('legs', as, [14, high])), 'left', 70), spot = spotOn(stage, 'right', 130);
    assert.equal(its[as](me, spot), there, `${as}, ${high} high`);
    assert.ok(playHere(me, nameOf(me, me.design.plays[0])), 'where it stands there is room');
    stage.leave(me);
  }
  stage.done();
});

test('a trip somebody drew is one of its ways only with room at both ends, and what it is asked for plays all the same', async () => {
  const stage = makeStage({ windows: WINDOWS.slice(0, 1), ceiling: 0 }), me = stage.add(withPlays(drawn('legs', 'travel', [48, 12])), 'floor', 100), [name] = me.design.moves.travel.slice(-1), way = ability(name);
  const goes = (from, to) => { stage.stand(me, spotOn(stage, ...from)); return way.goes(me, spotOn(stage, ...to), me.anchor.ledge); };
  assert.deepEqual([goes(['floor', 100], ['floor', 200]), goes(['floor', 100], ['narrow', 50]), goes(['narrow', 50], ['floor', 100]), goes(['floor', 100], ['floor', 290])], [true, false, false, false]);
  stage.stand(me, spotOn(stage, 'floor', 100));
  for (const asked of [false, true]) {
    let on = 0;
    me.askedFor = asked ? name : null;
    stage.run(me, g => travelTo(spotOn(stage, asked ? 'narrow' : 'floor', asked ? 50 : 285), g, name));
    await stage.play(20000, () => { if (showing(me)) on++; return !me.busy; });
    assert.deepEqual([on > 0, me.anchor.ledge.id, stage.errors], [asked, asked ? 'narrow' : 'floor', []]);
  }
  stage.done();
});

// (Who wins is up to the fight. So here are some of them, on a screen that is too narrow for the pictures wherever it stands, and on a wide one.)
for (const as of ['win', 'lose']) test(`${as} in a duel: its pictures only where it stands with room for them`, async () => {
  let shown = 0;
  for (const [w, wide] of [[100, 110], [300, 90]]) for (let seed = 0; seed < 6; seed++) {
    const stage = makeStage({ w, seed: `${as} ${seed}` }), me = stage.add(withPlays(drawn('legs', as, [wide, 12])), 'floor', w / 2 - 10), foe = stage.add(bird('legs', []), 'floor', w / 2 + 10), began = [];
    let on = false, over = false;
    stage.run(me, async g => { foe.idle = false; const gB = startRun(foe); await duel(g, gB, { hits: as === 'win' ? [9, 1] : [1, 9] }).finally(() => { over = true; }); });
    await stage.play(90000, () => { if (showing(me) && !on) began.push(me.x / S); on = showing(me); return over && !me.busy; });
    assert.deepEqual([over, stage.errors], [true, []]);
    assert.ok(began.every(x => x >= wide / 2 - 2 && x <= w - wide / 2 + 2), `${wide} wide on a screen of ${w}, at ${began}`);
    shown += w === 300 && began.length;
    stage.done();
  }
  assert.ok(shown > 0);
});

test('with no room for its pictures beside the pointer it plays with that in the ordinary way', async t => {
  t.after(resetPointer);
  for (const [at, x, size, shows] of [['narrow', 44, [48, 12], false], ['low', 230, [14, 20], false], ['floor', 150, [48, 12], true], ['low', 230, [14, 12], true]]) {
    resetPointer();
    const stage = makeStage({ windows: WINDOWS.filter(({ id }) => id === at), seed: at }), me = stage.add(withPlays({ ...drawn('legs', 'pointer', size), does: { pointer: true } }), at, x);
    let on = 0, jumps = 0;
    pointerInput({ type: 'move', x: me.x + 20 * S, y: me.y - 3 * S }, stage.now());
    await stage.play(3000);
    stage.run(me, g => playWithPointer(g));
    await stage.play(20000, () => { if (showing(me)) on++; else if (me.jump > 2 * S) jumps++; return !me.busy; });
    assert.deepEqual([on > 0, jumps > 0, stage.errors], [shows, !shows, []], `${size} on ${at}: ${on} frames with pictures, ${jumps} in the air`);
    stage.done();
  }
});

test('a pointer far away calls one that plays with it all over the screen, where there is no room for its pictures', t => {
  t.after(resetPointer);
  const stage = makeStage({ windows: WINDOWS }), design = drawn('legs', 'pointer', [48, 12]);
  const me = stage.add(withPlays({ ...design, does: { pointer: true }, moves: { ...design.moves, pointer: 'nekochase' } }), 'narrow', 50);
  const comes = (id, x) => { stage.stand(me, spotOn(stage, id, x)); resetPointer(); pointerInput({ type: 'move', x: 280 * S, y: 40 }, stage.now()); return Array.from({ length: 40 }, (_, i) => calls(me, stage.now() + i * 500)).some(Boolean); };
  assert.deepEqual([comes('narrow', 50), comes('floor', 50)], [true, false]);
  stage.done();
});

test('a sleeper without room for its pictures sleeps as others do, and may be given a bed', async () => {
  const design = drawn('legs', 'sleep', [60, 12], {}, { moves: { ...MADE_DEFAULTS.legs, sleep: undefined, idle: [] } });   // (it sleeps as one without a way of its own)
  for (const [at, x, own] of [['narrow', 40, false], ['floor', 100, true]]) {
    const stage = makeStage({ windows: WINDOWS.slice(0, 1) }), me = stage.add(withPlays(design), at, x), giver = stage.add(bird('legs', []), at, x + 21);
    stage.stand(me, spotOn(stage, at, x));
    me.napping = true;
    stage.run(me, g => sleep(g, () => false, { minMs: 0, bed: false }));
    await stage.play(6000);
    assert.deepEqual([me.sleeping, showing(me), sleeperFor(giver) === me], [true, own, !own], at);
    assert.deepEqual(stage.errors, []);
    stage.done();
  }
});

test('one that can\'t be measured has room nowhere, is told once and throws nothing', () => {
  const stage = makeStage({ windows: WINDOWS }), me = stage.add(withPlays(drawn('legs', 'idle', [12, 10])), 'floor', 100), [play] = me.design.plays, [name] = me.design.moves.idle, told = [];
  const part = me.design.body.variants[play.steps[1][0]], { art } = part;
  part.art = [...art];
  Object.defineProperty(part.art, 3, { get() { throw new Error('a torn picture'); } });
  const fault = (who, one, { message }) => { told.push([who === me, one === play, message]); return false; };
  assert.deepEqual([playHere(me, name, undefined, fault), playHere(me, name, undefined, fault), boxIn(me, play, fault)], [null, null, null]);
  assert.deepEqual(told, [[true, true, 'a torn picture']]);
  assert.equal(idleFitsRoom(me, name), false);
  stage.done();
});
