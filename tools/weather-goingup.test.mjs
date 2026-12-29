// Companions go up into the snow (engine/weather/goingup.js): from where none lies onto an edge with some, alone, or two for a fight or a snowman; for the person's first snowball, too (offers.js); and one that
// has the page to itself builds this snowfall's snowman there. In the real runtime with the real snow.   node --test tools/weather-goingup.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { discoverLedges, FLOOR, planRoute, refreshWorld } from '../engine/world.js';
import { stackDesk } from './lib/stack-desk.mjs';
import { previewDesk } from './lib/preview-desk.mjs';
import { only } from './lib/snow-sizes.mjs';
import { hooks } from '../engine/hooks.js';
import { pace } from '../engine/activity.js';
import { props } from '../engine/stage.js';
import { distanceTo } from '../engine/pointer.js';
import { baseOf } from '../engine/travel.js';
import { fightsBegun } from '../engine/abilities/snowballfight.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { doing, during } from '../engine/records.js';
import { had } from '../engine/weather/moves.js';

const S = 4, SECOND = 1000, MINUTE = 60 * SECOND, { playing, up, offers, building } = SNOW_WEATHER;
building.late = 0;                                       // (each snowfall has a time of its own for it: here they all have the same)
only('big');                                             // (and only the size that needs the most room)
let desk = null;
afterEach(async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; pace.activity = pace.gatherings = 'normal'; assert.deepEqual(wrong.map(String), []); });
const WINDOWS = [[200, 760, 420, 760], [820, 1400, 420, 760]];
// A page on whose windows snow lies (three units everywhere), and none at the bottom, where they stand: what lay there is cleared away first.
let began = 0, start = 1e9;                                // since when it snows; each page's clock begins later than the last one's ended (a fight or a snowman keeps the next one waiting)
const page = async (who, more = {}) => {
  await desk?.close(); desk = null;
  desk = await snowballDesk(who, { every: 32, windows: WINDOWS, host: { idle: () => Infinity }, start: start += 1e8, ...more });
  desk.snows({ bottom: false }); began = desk.world.now;
  await desk.until(() => hooks.weather?.depthAt); await desk.play(500);
  for (let x = S / 2; x < 1600; x += S) hooks.weather.take(FLOOR, x, 99);
  who.forEach((id, i) => desk.world.place(id, 'floor', 300 + i * 200));
  await desk.play(100);
  return desk;
};
const deep = me => (me.anchor ? hooks.weather.depthAt(baseOf(me.anchor), me.x) : 0);
const names = me => hooks.weather.things(me).map(([, share]) => share);
// What one of them would do next in the snow, done at once: the n-th of its things.
const does = (id, n = 0) => { const [, , act] = hooks.weather.things(desk.me(id)).at(n); let over = false; desk.runtime.commands.run(desk.me(id), async g => { await act(g); over = true; }); return () => over; };

// Pick an offered trip directly. The command supplies a live run for recruitment,
// but the climb is the companion's own choice, so all mode checks still apply.
async function climb(me, [, , act, , id]) {
  assert.equal(id, 'up');
  desk.runtime.commands.run(me, g => during(g, { id, turn: true, asked: false }, act));
  assert.equal(me.idle, false);
  let ball = false;
  await desk.until(() => {
    ball ||= [...props].some(p => p.kind === 'snowball' && p.owner === me);
    return me.idle;
  });
  return { ball, builders: hooks.weather.snowmen().men[0]?.who.length ?? 0 };
}

test('a Relaxed friend rules out an eager climb before anyone is called or moved', async t => {
  await page(['clawd', 'cat'], { options: { mode: 'lively' } });
  await desk.play(101 * SECOND);
  const me = desk.me('clawd'), friend = desk.me('cat');
  const pair = hooks.weather.things(me).find(play => play[6]);
  assert.equal(pair[1], playing.falling * up.eager);
  friend.mode = 'relaxed';
  const calls = t.mock.method(hooks, 'playWith');
  const clears = t.mock.method(hooks, 'makeRoom');
  const before = [me.x, me.y, friend.x, friend.y, friend.gen];
  // Even a choice made when both could play must ask again before setting out.
  assert.deepEqual(await climb(me, pair), { ball: false, builders: 0 });
  assert.deepEqual([calls.mock.callCount(), clears.mock.callCount()], [0, 0]);
  assert.deepEqual([me.x, me.y, friend.x, friend.y, friend.gen], before);
  assert.ok(!me.dest && !friend.dest && !had(me) && !had(friend));
  assert.deepEqual(names(me), [playing.falling]);
  assert.deepEqual(names(friend), [playing.falling]);
  friend.mode = 'lively';
  assert.equal(names(me)[1], playing.falling * up.eager);
  assert.equal((await climb(me, pair)).builders, 2);
  assert.ok(calls.mock.callCount() && clears.mock.callCount());
});

test('alone in Relaxed it goes up for a ball without the snowman weight', async t => {
  only('small'); // Clawd can reach the head of this one without a friend.
  t.after(() => only('big'));
  await page(['clawd'], { options: { mode: 'lively' } });
  await desk.play(101 * SECOND);
  const builder = desk.me('clawd');
  assert.deepEqual(names(builder), [playing.falling * up.eager]);
  assert.equal((await climb(builder, hooks.weather.things(builder)[0])).builders, 1);

  await page(['clawd'], { options: { mode: 'relaxed' } });
  await desk.play(101 * SECOND);
  const me = desk.me('clawd'), draw = {};
  const plays = hooks.weather.things(me, draw);
  assert.deepEqual(plays.map(p => p[1]), [playing.falling]);
  assert.equal(draw.noSite, undefined);
  // From the floor to these high windows Clawd has only its big to-do list.
  assert.deepEqual(await climb(me, plays[0]), { ball: false, builders: 0 });
  assert.equal(baseOf(me.anchor), FLOOR);
  assert.ok(!had(me));

  // The rise is only 40 px, but a window down to y=860 hides the
  // takeoff (the floor's visibility check reaches up to y=852).
  await page(['clawd'], { windows: [[600, 1400, 840]], options: { mode: 'relaxed' } });
  await desk.play(101 * SECOND);
  const walker = desk.me('clawd');
  const edge = discoverLedges().find(l => l.id === 'w0:top');
  assert.ok(desk.snow(600, 1400));
  assert.equal(planRoute(FLOOR, edge, S), null);
  // Keep the snow and the long walk. Clear just the takeoff.
  desk.let([[600, 1400, 840, 848]]);
  refreshWorld();
  const route = planRoute(FLOOR, edge, S);
  assert.equal(route?.length, 1);
  assert.ok(route[0].takeoff - walker.x > 120);
  assert.deepEqual(await climb(walker, hooks.weather.things(walker)[0]), { ball: true, builders: 0 });
  assert.equal(baseOf(walker.anchor), edge);
  assert.ok(had(walker));
});

test('six in Relaxed with snow on two edges climb only alone, two set out without a mode', async t => {
  const ids = ['bit', 'cat', 'clawd', 'fox', 'clock', 'baku'];
  async function watch(mode, seed) {
    await page(ids, { options: { mode }, seed });
    await desk.play(101 * SECOND);
    assert.ok(desk.snow(200, 760, 0) && desk.snow(820, 1400, 1));
    const people = ids.map(desk.me);
    desk.runtime.setOptions({ alive: true });
    const pairs = new Set(), solos = new Set();
    for (let ms = 0; ms < 3 * MINUTE; ms += 50) {
      // The snow desk owns the input subscription. Keep the six awake.
      if (ms % 10000 === 0) desk.hears({ type: 'key' });
      await desk.world.frame(50);
      for (const me of people) for (let r = doing(me); r; r = r.outer) if (r.id === 'up') {
        if (r.runs.size > 1) pairs.add(r);
        else if (deep(me) >= playing.deep) solos.add(r);
      }
    }
    assert.deepEqual(desk.errors, []);
    if (!mode) assert.ok(pairs.size > 0, 'two set out together');
    else assert.equal(pairs.size, 0, 'no pair sets out for a forbidden play on ' + seed);
    return solos.size;
  }
  await watch(null, 'x2');
  // Only one in four solo medium draws goes ahead in Relaxed.
  const reached = [];
  for (const seed of ['x1', 'x2', 'x3', 'x4']) reached.push(await watch('relaxed', seed));
  t.diagnostic('Solo arrivals in three minutes per seed: ' + reached.join(', '));
  assert.ok(reached.some(n => n > 0), 'someone reached the snow alone');
});

test('one that stands where no snow lies goes up into it and plays there', async () => {
  for (const id of ['clawd', 'bit', 'snail', 'ghost']) {
    await page([id], { seed: id });
    const me = desk.me(id);
    assert.equal(deep(me), 0);
    assert.deepEqual(names(me), [playing.falling], id);
    const over = does(id);
    let played = false;
    await desk.until(() => { played ||= [...props].some(o => o.owner === me && deep(me) >= playing.deep); return over(); }, 90 * SECOND);
    assert.ok(deep(me) >= playing.deep, `${id} stands in ${deep(me)}`);
    assert.deepEqual(names(me), [], `${id} lets it be for a while then`);
    assert.ok(played, id);
  }
});

test('nobody goes where none lies, while somebody else is on such a way, or in the evil one\'s skin', async () => {
  await page(['clawd', 'bit'], { lies: null });
  hooks.weather.take && assert.deepEqual(names(desk.me('clawd')), [], 'nothing lies yet');
  await page(['clawd', 'bit']);
  desk.me('clawd').evil = true;
  assert.deepEqual(names(desk.me('clawd')), []);
  desk.me('clawd').evil = false;
  does('clawd');
  await desk.play(200);
  assert.ok(desk.me('clawd').moving || desk.me('clawd').dest);
  assert.deepEqual(names(desk.me('bit')), [], 'one at a time');
});

test('two go up to the same edge and have a fight there, once it has snowed for a minute; a third one\'s turn comes later', async () => {
  await page(['clawd', 'cat', 'bit'], { seed: 'two' });
  desk.runtime.setOnScreen('bit', false); await desk.play(1500);
  const [a, b] = ['clawd', 'cat'].map(desk.me);
  assert.equal(names(a).length, 1, 'too early for two');
  await desk.play(playing.first);
  assert.deepEqual(names(a), [playing.falling, playing.falling * up.eager]);
  const before = fightsBegun(), thrown = new Set();
  does('clawd', 1);
  await desk.until(() => { for (const o of props) if (o.kind === 'snowball') thrown.add(o.owner); return thrown.size === 2; }, 90 * SECOND);
  assert.equal(fightsBegun(), before + 1, 'at each other, not each one by itself');
  assert.equal(baseOf(a.anchor).id, baseOf(b.anchor).id);
  assert.match(baseOf(a.anchor).id, /^w\d:top$/);
  assert.ok(deep(a) > 0 && deep(b) > 0);
  assert.ok(Math.abs(a.x - b.x) / a.s >= up.apart[0] - 1 && Math.abs(a.x - b.x) / a.s <= up.apart[2] + 1, `${Math.abs(a.x - b.x) / a.s} apart`);
});

test('two never have a third one standing between them', async () => {
  await page(['clawd', 'cat', 'bit'], { seed: 'between', windows: [[230, 730, 420, 760]] });
  desk.world.place('clawd', 'floor', 420); desk.world.place('cat', 'floor', 540); desk.world.place('bit', 'w0:top', 480);
  await desk.play(playing.first);
  const [a, b, c] = ['clawd', 'cat', 'bit'].map(desk.me);
  does('clawd', -1);
  const thrown = new Set();
  await desk.until(() => { for (const o of props) if (o.kind === 'snowball') thrown.add(o.owner); return thrown.size === 2; }, 90 * SECOND);
  const [one, two] = [...thrown], other = [a, b, c].find(me => !thrown.has(me));
  assert.ok((other.x - one.x) * (other.x - two.x) > 0, `${other.x} between ${one.x} and ${two.x}`);
});

test('where the window has gone by the time they set out for a snowman, nothing comes of it, and both stay', async () => {
  for (const next of ['the window goes', 'it stays']) {
    await page(['clawd', 'cat'], { seed: 'gone' });
    await desk.play(101 * SECOND);
    // (It goes after they have chosen their places on it, and before they take the first step.)
    const together = hooks.playWith;
    let went = 0;
    hooks.playWith = (me, friends, script) => together(me, friends, gs => { went++; if (next === 'the window goes') { desk.let([[], []]); refreshWorld(); } return script(gs); });
    does('clawd', 1);
    await desk.play(3 * SECOND);
    assert.equal(went, 1, `${next}: two set out`);
    assert.deepEqual(desk.runtime.getOptions().companions, ['clawd', 'cat'], next);
    assert.deepEqual(desk.errors.map(String), [], next);
    assert.equal(['clawd', 'cat'].some(id => deep(desk.me(id)) > 0 || desk.me(id).dest), next === 'it stays', next);
  }
});

test('two who are asked for a snowball fight don\'t stand in front of a snowman for it, where there is another place', async () => {
  for (const [x, at] of [[800, [700, 900]], [800, [800, 980]], [640, [500, 640]], [980, [980, 1160]]]) {
    await desk?.close(); desk = null;
    desk = await stackDesk({ who: ['clawd', 'cat'], windows: [[200, 1400, 520]], host: { idle: () => Infinity }, start: start += 1e8 });
    ['clawd', 'cat'].forEach((id, i) => desk.world.place(id, 'floor', 60 + 60 * i));
    const man = await desk.stack(x, [12, 9, 6]);
    desk.mouse.to({ x: 5, y: 5 }); await desk.lie();
    ['clawd', 'cat'].forEach((id, i) => desk.world.place(id, 'w0:top', at[i])); await desk.play(200);
    const [a, b] = ['clawd', 'cat'].map(desk.me), before = fightsBegun();
    desk.runtime.commands.run(a, async g => { await hooks.weather.plays(g, 'fight', b, { falls() {}, tells() {} }); });
    await desk.until(() => fightsBegun() > before, 60 * SECOND);
    const half = 12 * S;
    for (const me of [a, b]) assert.ok(Math.abs(me.x - man.x) > half + me.shape.bw / 2 * me.s - S, `${me.design.id} at ${Math.round(me.x)}, the snowman at ${Math.round(man.x)}`);
  }
});

test('two come together for a snowman, as soon as it is time for one', async () => {
  await page(['clawd', 'cat'], { seed: 'man' });
  await desk.play(101 * SECOND);
  // (Whatever they did meanwhile: nothing keeps them busy here, they only live when asked.)
  does('clawd', 1);
  await desk.until(() => hooks.weather.snowmen().men.some(man => man.has.has('hat')), 90 * SECOND);
  const [man] = hooks.weather.snowmen().men;
  assert.deepEqual([man.who.length, man.look.size], [2, 'big']);
});

test('for the one snowman of a snowfall also two that have just played in the snow come together, and for nothing else', async () => {
  await page(['clawd', 'cat'], { seed: 'again' });
  await desk.play(20 * SECOND);
  for (const id of ['clawd', 'cat']) { const over = does(id); await desk.until(over, 60 * SECOND); await desk.play(up.after + SECOND); }
  const [a, b] = ['clawd', 'cat'].map(desk.me);
  assert.deepEqual([deep(a) > 0, deep(b) > 0], [true, true]);
  assert.deepEqual([names(a), names(b)], [[], []], 'they let it be for a while');
  while (!names(a).length) { await desk.play(SECOND); assert.ok(desk.world.now - began < building.first + 5 * SECOND); }
  assert.ok(desk.world.now - began > building.first - SECOND, 'no sooner than it is time for one');
  assert.deepEqual(names(a), [playing.falling * up.eager]);
  does('clawd');
  await desk.until(() => hooks.weather.snowmen().men.some(man => man.has.has('hat')), 90 * SECOND);
  assert.deepEqual(hooks.weather.snowmen().men[0].who.map(me => me.design.id).sort(), ['cat', 'clawd']);
  assert.deepEqual([names(a), names(b)], [[], []], 'there is no second one');
});

test('where others stand about on the edge they step aside for the snowman; one that can\'t is left alone', async () => {
  for (const asleep of [false, true]) {
    await page(['clawd', 'cat', 'bit', 'duck'], { seed: 'aside', windows: [[230, 730, 420, 760]] });
    desk.world.place('bit', 'w0:top', 450); desk.world.place('duck', 'w0:top', 540);
    await desk.play(building.first + SECOND);
    const others = ['bit', 'duck'].map(desk.me), at = others.map(me => me.x);
    if (asleep) for (const me of others) me.sleeping = true;
    does('clawd', -1);
    const built = () => hooks.weather.snowmen().men.find(man => man.has.has('hat'));
    if (asleep) { await desk.play(30 * SECOND); assert.deepEqual([built(), others.map(me => me.x)], [undefined, at]); for (const me of others) me.sleeping = false; continue; }
    await desk.until(built, 60 * SECOND);
    assert.deepEqual(built().who.map(me => me.design.id).sort(), ['cat', 'clawd']);
    assert.ok(others.every(me => !me.anchor || baseOf(me.anchor).id !== 'w0:top' || Math.abs(me.x - built().x) > 14 * S), 'nobody stands where it is');
  }
});

// (So close to the top of the screen that there is room for no snowman above it; and one with room.)
const LOW = [200, 760, 25 * S, 760], ROOMY = [820, 1400, 33 * S, 760], on = id => { const { anchor } = desk.me(id); return anchor && baseOf(anchor).id; };
const stands = () => hooks.weather.snowmen().men.find(man => man.has.has('hat'));

test('for a snowman two go where there is room for one, also past an edge that is nearer', async () => {
  for (const seed of ['r1', 'r2', 'r3']) {
    await page(['clawd', 'cat'], { seed, windows: [LOW, ROOMY] });
    await desk.play(building.first + SECOND);
    does('clawd', -1);
    await desk.until(stands, 60 * SECOND);
    assert.deepEqual([stands().heap.owner, stands().who.length], ['w1', 2], seed);
  }
});

test('two who stand in the snow where there is no room for one go over to where there is, though they could have a fight there', async () => {
  await page(['clawd', 'cat'], { seed: 'over', windows: [LOW, ROOMY] });
  desk.world.place('clawd', 'w0:top', 400); desk.world.place('cat', 'w0:top', 600);
  await desk.play(building.first + SECOND);
  assert.deepEqual(names(desk.me('clawd')), [playing.falling / 2, playing.falling / 2, playing.falling * up.eager]);
  does('clawd', -1);
  await desk.until(stands, 60 * SECOND);
  assert.equal(stands().heap.owner, 'w1');
});

test('where there is no room for a snowman anywhere it is looked for once, and not again for a while', async () => {
  await page(['clawd', 'cat'], { seed: 'nowhere', windows: [LOW] });
  await desk.play(45 * SECOND);
  for (const id of ['clawd', 'cat']) { const over = does(id); await desk.until(over, 60 * SECOND); await desk.play(up.after + SECOND); }
  const [a, b] = ['clawd', 'cat'].map(desk.me);
  while (!names(a).length) { await desk.play(SECOND); assert.ok(desk.world.now - began < building.first + 5 * SECOND); }
  // (They have just played: the snowman is all they would do now.)
  assert.deepEqual([names(a), names(b)], [[playing.falling * up.eager], [playing.falling * up.eager]]);
  const over = does('clawd');
  await desk.until(over, 10 * SECOND);
  assert.deepEqual([on('clawd'), on('cat'), names(a), names(b)], ['w0:top', 'w0:top', [], []]);
  await desk.play(up.later - 5 * SECOND);
  assert.deepEqual([names(a), names(b)], [[], []]);
  await desk.play(6 * SECOND);
  assert.deepEqual(names(a), [playing.falling * up.eager], 'then again: snow and windows change');
});

test('with somebody asleep between them, or a snowball, they build it on the free side of that', async () => {
  for (const what of ['duck', 'ball']) {
    await page(['clawd', 'cat', ...(what === 'duck' ? ['duck'] : [])], { seed: `free ${what}`, windows: [[200, 1100, 420, 760]], ...(what === 'ball' ? { host: {} } : {}) });
    if (what === 'ball') await desk.aBall();
    const at = what === 'ball' ? desk.ball().x : 640, lies = () => (what === 'duck' ? desk.me('duck').x : desk.ball()?.x);
    if (what === 'duck') { desk.world.place('duck', 'w0:top', at); desk.me('duck').sleeping = true; }
    await desk.play(building.first + SECOND - (desk.world.now - began));
    desk.world.place('clawd', 'w0:top', at - 100); desk.world.place('cat', 'w0:top', at + 100); await desk.play(100);
    assert.equal(hooks.weather.builds(desk.me('clawd'), desk.me('cat'), 'any'), null, `${what}: not where they stand`);
    does('clawd', -1);
    await desk.until(stands, 60 * SECOND);
    const { x, who } = stands();
    assert.deepEqual(who.map(me => me.design.id).sort(), ['cat', 'clawd']);
    assert.ok(Math.abs(lies() - at) < 1, `${what}: it lies where it lay`);
    assert.ok(who.every(me => (me.x - at) * (x - at) > 0), `${what} at ${at}, the snowman at ${x}, they at ${who.map(me => me.x)}`);
  }
});

test('without get-togethers nobody asks a friend, and one goes up alone all the same', async () => {
  await page(['clawd', 'cat']);
  pace.gatherings = 'never';
  await desk.play(playing.first + building.first);
  assert.deepEqual(names(desk.me('clawd')), [playing.falling]);
});

test('one that has the page to itself builds a snowman in every snowfall, whether the person works all the while or not, and none of its snowballs lies about', async () => {
  // (Somebody at work is given no snowball, so none that is left goes into a snowman.)
  const built = { false: 0, true: 0 };
  for (const works of [false, true]) for (const [id, seed] of [['bit', 'a1'], ['clawd', 'a2'], ['chrome', 'a3'], ['ghost', 'a4']]) {
    await desk?.close(); desk = null;
    desk = await snowballDesk([id], { every: 50, seed, start: start += 1e8, alive: true, lies: null, windows: WINDOWS, host: { idle: () => 0 } });
    only();                                                  // (whichever size there is room for)
    desk.snows({ bottom: false }); desk.mouse.to({ x: 40, y: 860 });
    for (const end = desk.world.now + 8 * MINUTE; desk.world.now < end && !hooks.weather?.snowmen().finished;) { if (works) desk.hears({ type: 'key' }); await desk.play(200); assert.ok((desk.ball()?.state ?? 'offered') === 'offered', `${id}: a ball is ${desk.ball()?.state}`); }
    if (works) assert.equal(hooks.weather.gifts().held, 0);
    built[works] += hooks.weather.snowmen().finished > 0;
  }
  only('big');
  assert.ok(built.false >= 3 && built.true >= 3, `${built.false} and ${built.true} of 4`);
});

test('they don\'t go to where the pointer is', async () => {
  for (const seed of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']) {
    await page(['clawd'], { seed, windows: [[200, 760, 420, 760]] });
    const me = desk.me('clawd'), at = { x: 300 + 60 * seed.at(-1), y: 410 };
    desk.mouse.to(at); await desk.play(200);
    const over = does('clawd');
    let least = Infinity;
    await desk.until(() => { if (!me.moving && me.anchor && baseOf(me.anchor).id !== 'floor') least = Math.min(least, distanceTo(me, at)); return over(); }, 90 * SECOND);
    assert.ok(least >= 14 * S, `${seed}: ${least / S} units from it`);
  }
});

test('when nobody stands in the snow somebody goes up for the person\'s first snowball, and holds it out as near to the pointer as snow lies', async () => {
  for (const seed of ['f1', 'f2', 'f3', 'f4']) {
    await page(['clawd', 'bit'], { seed, host: { idle: () => 0 }, alive: true });
    desk.mouse.to({ x: 480, y: 470 }); await desk.play(200);
    for (const end = desk.world.now + 60 * SECOND; !desk.ball()?.offer?.ready;) {
      await desk.play(100); assert.ok(desk.world.now < end, `${seed}: none after a minute`);
      assert.equal(desk.ball()?.state ?? 'offered', 'offered');
    }
    const { me } = desk.ball().offer.g;
    assert.ok(deep(me) >= playing.deep, seed);
    const far = Math.hypot(desk.ball().x - 480, desk.ball().y - 470) / S;
    assert.ok(far > offers.clear && far < 60, `${seed}: ${far} units from the pointer`);
  }
});

test('whoever goes up for the first snowball stands where it lies in front of nobody, if there is such a place', async () => {
  for (const seed of ['h1', 'h2', 'h3']) {
    // Two who stand about up there so far from each other that somebody could just stand between them, and the pointer above that place.
    await page(['clawd', 'bit', 'tux'], { seed, host: { idle: () => 0 }, alive: true, options: { activity: 'background' }, windows: [WINDOWS[0]] });
    ['bit', 'tux'].forEach((id, i) => { desk.runtime.setCompanion(id, { does: { weather: false } }); desk.world.place(id, 'w0:top', 322 + i * 164); });
    desk.world.place('clawd', 'floor', 1000);
    desk.mouse.to({ x: 404, y: 280 }); await desk.play(200);
    await desk.until(() => desk.ball()?.state === 'offered', 60 * SECOND);
    assert.equal(desk.ball().offer.g.me.design.id, 'clawd');
    let most = 0;
    for (; desk.ball()?.state === 'offered'; await desk.play(1)) for (const id of ['bit', 'tux']) {
      const { l, r, t, b } = desk.me(id).bbox, { x, y } = desk.ball(), R = desk.ball().r * S;
      most = Math.max(most, Math.min(x + R - l, r - x + R, y + R - t, b - y + R));
    }
    assert.equal(most, 0, `${seed}: ${most} px of somebody are behind it`);
  }
});

test('after a first one that nobody took beside the pointer there is no other for a while, for a pointer that stays there or goes to the other side', async () => {
  let beside = 0;
  for (let k = 1; k <= 12 && beside < 4; k++) {
    await page(['clawd'], { seed: `q${k}`, host: { idle: () => 0 }, alive: true });
    desk.world.place('clawd', 'w0:top', 480);
    await desk.play(200);
    const me = desk.me('clawd');
    desk.mouse.to({ x: me.x + 22 * S, y: 400 });
    await desk.until(() => desk.ball()?.offer?.ready, 60 * SECOND);
    if (Math.hypot(desk.ball().x - desk.mouse.at.x, desk.ball().y - desk.mouse.at.y) / S > offers.away) continue;
    beside++;
    await desk.until(() => !desk.ball());
    const from = desk.world.now;
    if (beside % 2) desk.mouse.to({ x: me.x - 22 * S, y: 400 });
    while (desk.world.now - from < offers.ignored[0] - 8 * SECOND) { await desk.play(100); if (me.idle && !me.moving && Math.abs(me.x - 480) > 8) desk.world.place('clawd', 'w0:top', 480); assert.equal(desk.ball(), null, `q${k}: another one already`); }
  }
  assert.ok(beside >= 3, `${beside} were held out beside it`);
});

test('for a pointer that rests further away than beside somebody nobody makes one, and none comes over to lie there', async () => {
  // (The window ends so far before the pointer that nobody gets beside that by themselves, whatever they do meanwhile: there one would be right.)
  const END = 380, windows = [[200, END, 420, 760], WINDOWS[1]];
  for (const [far, seed] of [[45, 1], [45, 2], [90, 3]]) {
    await page(['clawd'], { seed: `far ${far} ${seed}`, windows, host: { idle: () => 0 }, alive: true });
    desk.world.place('clawd', 'w0:top', 300);
    // (The first one of the snowfall is not what this is about.)
    await desk.until(() => desk.ball()?.offer?.ready, 60 * SECOND);
    await desk.until(() => !desk.ball(), 30 * SECOND);
    await desk.until(() => desk.me('clawd').idle);
    const me = desk.me('clawd'), at = { x: 300 + far * S + 7 * S, y: 400 };
    assert.ok(at.x - END > offers.near * S);
    desk.mouse.to(at);
    // Until it has rested in the snow for so long that it would have made one ten times over.
    let rests = 0;
    for (const end = desk.world.now + 5 * MINUTE; rests < 20 * SECOND; await desk.play(100)) {
      assert.ok(desk.world.now < end, `${far} ${seed}: it only rested in the snow for ${rests} ms`);
      if (me.idle && !me.moving) assert.ok(distanceTo(me, at) > offers.near * S, `${far} ${seed}: it rests beside the pointer`);
      if (me.idle && !me.moving && deep(me) >= offers.deep) rests += 100;
      assert.equal(desk.ball(), null, `${far} ${seed}, after ${rests} ms in the snow`);
    }
  }
});

test('on a page like the preview\'s, with companions inside the windows, there is something to play with soon', async () => {
  let ball = 0, play = 0;
  for (const seed of [1, 2, 3]) {
    await desk?.close();
    desk = await previewDesk(['clawd', 'chrome', 'terminal', 'explorer'], { seed });
    await desk.play(2000); desk.snows({ bottom: false });
    const from = desk.world.now;
    let a = null, b = null;
    await desk.lives(2 * MINUTE, () => {
      const it = desk.ball();
      if (it?.offer?.ready) a ??= desk.world.now - from;
      if ([...props].some(o => o.kind === 'snowball' && o.owner.anchor && deep(o.owner) >= playing.deep)) b ??= desk.world.now - from;
      return a !== null && b !== null;
    });
    if (a !== null && a <= 90 * SECOND) ball++;
    if (b !== null) play++;
  }
  assert.ok(ball >= 2 && play >= 2, `a ball in ${ball} of 3, play in ${play} of 3`);
});
