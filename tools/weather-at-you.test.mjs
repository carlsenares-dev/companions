// The big snowballs in the real runtime.   node --test tools/weather-at-you.test.mjs
import { designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
import { FLOOR } from '../engine/world.js';
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { useClock } from '../engine/clock.js';
import { doing, during, env, tick } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import { baseOf } from '../engine/companion.js';
import { props } from '../engine/stage.js';
import { screenMode } from '../engine/modes.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { createCover, placesFor } from '../engine/weather/cover.js';
import { BIG_SNOW } from '../engine/weather/snow-big.js';

const { big: own, cover: glass } = BIG_SNOW, SECOND = 1000, WHO = ['clawd', 'terminal', 'explorer'], ALL = [...WHO, 'ghost', 'tux', 'bit', 'fox'], WINDOW = [200, 1400, 520], REST = { x: 1330, y: 300 };
let desk = null, alone = true, told = [], asked = 0;
const closes = async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);
const now = () => desk.big.now(), scene = () => now().scene, team = () => scene()?.site.teams[0], balls = () => scene()?.site.teams.reduce((sum, { it }) => sum + (it?.balls.length ?? 0), 0), has = piece => scene()?.site.teams.find(({ it }) => it?.has[piece] > 0)?.it.has[piece] ?? 0, lies = () => now().cover.lying.length, any = () => !!scene() || lies() > 0 || now().cover.flying.length > 0;
const things = () => [...props].filter(o => o.kind === 'catapult').length;

// They stand there in the snow, and each of those was hit so many times by the person. (That a real throw counts is the first test.)
async function page({ who = WHO, hit = [0, 1, 2, 0], bigSnow = { alone: () => { asked++; return alone; }, covers: what => { told.push(what); } }, windows = [WINDOW], lives = true, host = {}, ...more } = {}) {
  await closes();
  alone = true; told = []; asked = 0;
  desk = await snowballDesk(who, { every: 50, windows, alive: false, host: { bigSnow, ...host }, options: { activity: 'background', gatherings: 'never' }, ...more });
  await desk.until(() => who.every(id => desk.me(id).idle), 30 * SECOND);
  who.forEach((id, i) => desk.world.place(id, 'w0:top', 560 + 190 * i));
  desk.mouse.to(REST); await desk.play(5 * SECOND);
  for (const i of hit) desk.big?.struck(desk.me(who[i]));
  if (lives) desk.runtime.setOptions({ alive: true });
}
function earn() { for (const i of [0, 1, 0, 1]) desk.big.struck(desk.me(WHO[i])); }
const begins = (ms = 60 * SECOND) => desk.until(scene, ms);
const never = async (ms = 15 * SECOND) => { for (const end = desk.world.now + ms; desk.world.now < end;) { await desk.world.frame(desk.every); if (any()) return false; } return true; };
const STEPS = { 'on the way there': () => scene(), 'their heads together': () => scene().n, 'the first ball': () => balls(), 'a piece in the air': () => has('frame') > 0, 'all is there': () => has('arm') >= 1, 'before the first one': () => scene().loads,
  'one in the air': () => now().cover.flying.length, 'the first one there': () => lies(), 'the next one in the air': () => lies() && now().cover.flying.length, 'they cheer': () => scene().done };

test('whoever hits several of them with real throws gets them back: all three huddle, build, throw one after the other, cheer, and nothing of it stays', async () => {
  await page({ hit: [], lives: false });
  for (const id of [...WHO, WHO[0]].slice(0, now().needed)) {
    await desk.aBall(); await desk.grab(); await desk.throwsAt(id, { from: -200 });
    await desk.until(() => !desk.ball() || desk.ball().let === 'gently', 9 * SECOND);
    await desk.mouse.moves([{ ...REST, ms: 300 }]);
  }
  assert.equal(now().hits, 0);
  await begins();
  const its = scene().site.members;
  assert.deepEqual(its.map(me => me.design.id).sort(), [...WHO].sort(), 'everybody helps');
  desk.every = 16;
  let first = null, clear = null;
  const bursts = [];
  await desk.until(() => { if (now().cover.flying.length) first ??= [desk.world.now, [...told]]; while (bursts.length < now().cover.burst) bursts.push(desk.world.now); if (first && told.at(-1) === false) clear ??= desk.world.now; return !any(); }, 60 * SECOND);
  assert.ok(bursts.length >= 2 && bursts.length <= glass.most, `${bursts.length} of them`);
  assert.ok(bursts.slice(1).every((at, k) => at - bursts[k] >= own.every), `${bursts}: one after the other`);
  assert.ok(clear - first[0] < 7.2 * SECOND, `${clear - first[0]} ms from the first one to a clear screen`);
  assert.ok(desk.world.now - clear < 3 * SECOND, `and ${desk.world.now - clear} ms until they have put it all away`);
  assert.deepEqual([first[1], told], [['building', 'glass'], ['building', 'glass', false]], 'the host hears of the glass before one flies');
  assert.equal(things(), 0); assert.equal(now().cover.ready, 0, 'no picture is kept');
  for (const me of its) { await desk.until(() => !me.moving, 9 * SECOND); assert.ok(Math.abs(me.rot) < 0.2 && me.jump >= 0, me.design.id); }
  // Once in a snowfall.
  for (const i of [0, 1, 2, 0]) desk.big.struck(desk.me(WHO[i]));
  assert.ok(await never(20 * SECOND), 'no second time');
});

test('where the person was hit back is up to them: only with All, only for several, never for one alone or too few hits', async () => {
  for (const [what, more, choice] of [['Small', {}, 'small'], ['Off', {}, 'off'], ['one of them hit four times', { hit: [0, 0, 0, 0] }], ['one hit', { hit: [0] }], ['one on the page', { who: ['clawd'], hit: [0, 0, 0, 0] }]]) {
    await page({ ...more, lives: false });
    if (choice) { desk.snows({ atYou: choice }); await desk.play(100); for (const i of [0, 1, 2, 0]) desk.big.struck(desk.me(WHO[i])); }
    desk.runtime.setOptions({ alive: true });
    assert.ok(await never(), what);
    assert.deepEqual(told, [], what);
  }
  await page({ who: WHO.slice(0, 2), hit: [0, 1, 0, 1] });
  await begins();
});

test('never where the host has nothing to say about who else is watching, says no or cannot tell, with a window over the page or in front of that stretch, or with less motion', async () => {
  await page({ bigSnow: null });
  assert.equal(desk.big, null);
  await page({ bigSnow: { covers() {} , alone: () => undefined } });
  assert.ok(await never(), 'no answer');
  await page({ lives: false });
  alone = null; desk.runtime.setOptions({ alive: true });
  assert.ok(await never(), "can't tell"); assert.ok(asked > 3, 'it is asked again');
  alone = false; earn(); assert.ok(await never(), 'no');
  alone = true; assert.ok(await never(), 'new hits are needed');
  const { occluders } = desk.screen;
  desk.screen.occluders = [...occluders, { id: 'film', l: 0, r: 1600, t: 0, b: 900, z: 9 }];
  earn(); assert.ok(await never(), 'a film');
  desk.screen.occluders = [...occluders, { id: 'front', l: 0, r: 1600, t: 400, b: 700, z: 9 }];
  earn(); assert.ok(await never(), 'a window in front of them'); desk.screen.occluders = occluders;
  await page({ lives: false, hit: [] });
  WHO.forEach((id, i) => desk.world.place(id, 'w0:top', 560 + 190 * i));
  for (const i of [0, 1, 2, 0]) desk.big.struck(desk.me(WHO[i]));
  await begins();
  const had = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({ matches: true, addEventListener() {}, removeEventListener() {} });
    await page();
    assert.ok(await never(), 'less motion');
  } finally { if (had) globalThis.matchMedia = had; else delete globalThis.matchMedia; }
});

test('whatever ends it, at any step, ends all of it within a moment: the thing, the balls and what lies on the glass', async () => {
  const ENDS = { 'somebody may be watching': () => { alone = false; }, "it can't tell any more": () => { alone = null; }, 'Small': () => desk.snows({ atYou: 'small', started: undefined }),
    'a window comes in front': () => { desk.screen.occluders = [...desk.screen.occluders, { id: 'front', l: 100, r: 1500, t: 300, b: 700, z: 9 }]; } };
  let k = 0;
  for (const [step, there] of Object.entries(STEPS)) {
    // (What only ends their scene doesn't matter any more once the last one has landed.)
    const names = Object.keys(ENDS).slice(0, step === 'they cheer' ? 4 : undefined), what = names[k++ % names.length];
    await page();
    await begins(); desk.every = 16;
    await desk.until(() => !scene() || there(), 40 * SECOND);
    assert.ok(scene(), `${step}: over too soon`);
    await desk.play(60);
    const thrown = now().thrown;
    ENDS[what]();
    await desk.play(glass.sooner + 80);
    assert.deepEqual([!!scene(), lies(), now().cover.flying.length, things(), told.at(-1)], [false, 0, 0, 0, false], `${step}, ${what}`);
    assert.equal(now().thrown, thrown, `${step}, ${what}: none comes after that`);
    assert.ok(await never(2 * SECOND), `${step}, ${what}: nor later`);
  }
});

test('nobody throws from a place that has gone, with one in the air a window in front ends that one, too', async () => {
  for (const [what, ends] of Object.entries({ 'a window over the catapult only': () => { const { x } = team(); desk.screen.occluders = [...desk.screen.occluders, { id: 'front', l: x.middle - 20, r: x.middle + 20, t: 440, b: 700, z: 9 }]; },
    'their window goes': () => { desk.let([[]]); } })) {
    await page(); await begins(); desk.every = 16; await desk.until(STEPS['one in the air'], 40 * SECOND); await desk.play(100);
    const { burst } = now().cover;
    ends();
    await desk.play(120);
    assert.deepEqual([!!scene(), now().cover.flying.length, things()], [false, 0, 0], what);
    assert.ok(await never(3 * SECOND), what); assert.equal(now().cover.burst, burst, `${what}: it never bursts`);
  }
});

test('each end at the step where most lies there', async () => {
  for (const [what, ends] of Object.entries({ key: () => desk.hears({ type: 'key', key: 'a' }), 'the wheel in another app': () => desk.hears({ type: 'idle', ms: 0, worked: 0 }), press: () => { desk.mouse.to({ x: 900, y: 100 }); desk.mouse.down(); }, alone: () => { alone = null; }, film: () => { desk.screen.occluders = [...desk.screen.occluders, { id: 'film', l: 0, r: 1600, t: 0, b: 900, z: 0 }]; }, off: () => desk.choose({ kind: 'off' }), destroyed: () => desk.weather.destroy() })) {
    const { mode } = screenMode;
    try {
      await page(); await begins(); await desk.until(() => scene()?.done, 40 * SECOND); desk.every = 16; await desk.play(300);
      assert.ok(lies() >= 2, what);
      const { big } = desk;
      ends();
      await desk.play(glass.sooner + 60);
      assert.deepEqual([big.now().cover.lying.length, told.at(-1)], [0, false], what);
      if (['key', 'the wheel in another app', 'press'].includes(what)) await desk.play(own.packs);
      assert.equal(big.busy(), false, what);
    } finally { screenMode.mode = mode; }
  }
});

test("a page that stood still for a while shows none of it when it goes on, however little of the page's own time went by, and throws none that is overdue", async () => {
  for (const step of ['the first one there', 'they cheer']) {
    await page(); await begins(); await desk.until(STEPS[step], 40 * SECOND); await desk.play(100);
    const clock = Date.now; let late = 0;
    Date.now = () => clock() + late;
    try { late = glass.gap + 200; await desk.play(100); assert.equal(lies(), 0, step); await desk.play(200); assert.ok(!lies(), step); } finally { Date.now = clock; }
  }
});

test('a page that slept in the middle of it, or can hardly draw, throws no more: with the next frame all of it is over, and none flies or lies there later than it may', async () => {
  for (const step of ['the first ball', 'before the first one', 'the first one there', 'they cheer']) {
    await page(); await begins(); await desk.until(STEPS[step], 40 * SECOND); await desk.play(100);
    const clock = Date.now, { burst } = now().cover;
    try {
      Date.now = () => clock() + 60 * 60 * SECOND;
      await desk.play(150);
      assert.deepEqual([any(), things(), told.at(-1)], [false, 0, false], step);
      await desk.play(5 * SECOND);
      assert.deepEqual([now().cover.burst, any()], [burst, false], `${step}: it doesn't go on`);
    } finally { Date.now = clock; }
  }
  await page(); await begins(); await desk.until(STEPS['one in the air'], 40 * SECOND);
  const from = desk.world.now;
  desk.every = 800;
  let last = 0;
  for (let was = now().thrown; desk.world.now - from < 20 * SECOND;) { await desk.world.frame(desk.every); if (now().thrown > was) { was = now().thrown; last = desk.world.now - from; } if (desk.world.now - from > glass.longest + desk.every) assert.ok(!lies() && !now().cover.flying.length, `${desk.world.now - from} ms`); }
  assert.ok(last <= glass.longest, `the last one after ${last} ms`);
  assert.deepEqual(told, ['building', 'glass', false]);
});

test('the snow on the glass goes when everyone or the last stretch is gone', async () => {
  for (const [what, ends] of Object.entries({ 'all of them leave': () => { for (const id of WHO) desk.runtime.setOnScreen(id, false); },
    'their window ends before the place': ({ teams: [{ x1 }] }) => { desk.screen.surfaces = desk.screen.surfaces.map(s => ({ ...s, x2: x1 + 60 })); desk.screen.occluders = desk.screen.occluders.map(o => ({ ...o, r: x1 + 60 })); },
    'a window only over the place': ({ teams: [{ x }] }) => { desk.screen.occluders = [...desk.screen.occluders, { id: 'front', l: x.middle - 20, r: x.middle + 20, t: 440, b: 700, z: 9 }]; } })) {
    await page(); await begins(); await desk.until(() => scene()?.done, 40 * SECOND); desk.every = 16; await desk.play(100);
    const { big } = desk;
    assert.ok(lies() >= 2, what);
    ends(scene().site);
    await desk.play(glass.sooner + 100);
    assert.deepEqual([big.busy(), big.now().cover.lying.length, told.at(-1)], [false, 0, false], what);
  }
});

test('the host is asked once in a frame, and a no that is said only once ends all of it, too', async () => {
  for (const no of [false, null]) for (const step of Object.keys(STEPS)) {
    let once = false, asks = 0;
    await page({ bigSnow: { alone: () => { asks++; if (once) { once = false; return no; } return true; }, covers: what => { told.push(what); } } });
    await begins(); await desk.until(STEPS[step], 40 * SECOND); desk.every = 16; await desk.play(60);
    for (let k = 0; k < 10; k++) { asks = 0; await desk.world.frame(desk.every); assert.equal(asks, 1, step); }
    const { thrown } = now();
    once = true;
    await desk.play(glass.sooner + 80);
    assert.deepEqual([once, any(), things(), told.at(-1)], [false, false, 0, false], `${step}, ${no}`);
    await desk.play(3 * SECOND);
    assert.equal(now().thrown, thrown, `${step}, ${no}: none comes after that`);
  }
});

test('with the first frame after a sleep their catapult is gone, too, and an error while they clear away leaves nobody waiting for ever', async () => {
  await page(); await begins(); await desk.until(STEPS['all is there'], 40 * SECOND);
  const clock = Date.now, { it } = team(), frames = [];
  const draws = Object.keys(it).filter(k => /^draw/.test(k));
  assert.ok(draws.length);
  for (const k of draws) { const was = it[k]; it[k] = (...all) => { frames.push(desk.world.now); return was.apply(it, all); }; }
  await desk.play(100); assert.ok(frames.length, 'it was drawn'); frames.length = 0;
  try { Date.now = () => clock() + 5 * SECOND; await desk.play(200); assert.equal(frames.length, 0); } finally { Date.now = clock; }
  await page(); await begins(); await desk.until(STEPS['the first one there'], 40 * SECOND);
  team().it.place = () => { throw new Error('on purpose'); };
  alone = false;
  await desk.play(glass.sooner + 200);
  assert.deepEqual([desk.big.busy(), hooks.weather.thrower(), lies(), told.at(-1)], [false, null, 0, false]);
  assert.deepEqual(desk.errors.splice(0).map(e => /on purpose/.test(String(e))).filter(is => !is), []);
});

test('one that was only dropped on somebody is no throw, and without snow at their feet there is none to throw', async () => {
  await page({ hit: [], lives: false });
  await desk.aBall(); await desk.grab();
  const { bbox } = desk.me('clawd');
  await desk.mouse.moves([{ x: (bbox.l + bbox.r) / 2, y: bbox.t - 180, ms: 600 }]); await desk.play(300); desk.mouse.up();
  let how = null;
  await desk.until(() => { how ??= desk.ball()?.let; return !desk.ball() || desk.ball().state === 'lying'; }, 9 * SECOND);
  assert.deepEqual([how, now().hits], ['dropped', 0]);
  await page({ lives: false });
  for (let x = 200; x < 1400; x += 2) desk.take(x, 99);
  desk.runtime.setOptions({ alive: true });
  for (const end = desk.world.now + 15 * SECOND; desk.world.now < end;) { await desk.world.frame(desk.every); for (let x = 200; x < 1400; x += 8) if (desk.depth(x) > 0) desk.take(x, 99); assert.ok(!any()); }
});

test('nobody plays anything else with a snowball meanwhile, neither for the person nor with each other, until the glass is clear', async () => {
  await page({ who: [...WHO, 'tux'] }); desk.me('tux').evil = true;
  await begins();
  const third = desk.me('tux');
  assert.ok(!scene().site.members.includes(third)); third.evil = false;
  let asks = 0;
  while (told.at(-1) !== false) {
    await desk.world.frame(desk.every);
    if (told.at(-1) === false) break;
    assert.ok(hooks.weather.thrower(), 'a fight that somebody chose waits for them');
    if (third.bbox) desk.mouse.to({ x: third.bbox.r + 30, y: third.bbox.t });
    assert.equal(desk.ball(), null);
    if (third.anchor && !third.moving) { asks++; assert.equal(hooks.weather.notice(third), null, `${told.at(-1)}`); }
  }
  assert.ok(asks > 20, `${asks}`);
});

test('everybody who can helps, those who float or were never hit, too: in teams that have room beside each other, each with a catapult and a ball of its own, and they still throw one after the other', async () => {
  for (const [n, wide, catapults] of [[2, WINDOW, 1], [4, WINDOW, 2], [5, WINDOW, 2], [6, [20, 1580, 520], 3], [10, [20, 1580, 520], 4]]) {
    const who = [...ALL, 'zeus', 'snail', 'docker'].slice(0, n);
    await page({ who, windows: [wide], hit: n > 2 ? [0, 1, 2, 0] : [0, 1, 0, 1], lives: false });
    who.forEach((id, i) => desk.world.place(id, 'w0:top', wide[0] + (wide[1] - wide[0]) * (i + 1) / (n + 1)));
    desk.runtime.setOptions({ alive: true });
    await begins();
    const { site } = scene(), { teams, members, aims, turns } = site;
    assert.deepEqual(members.map(me => me.design.id).sort(), [...who].sort(), `all ${n}`);
    assert.equal(teams.length, catapults, `${n} of them`);
    assert.ok(teams.every(({ x1, x2 }, i) => x1 >= wide[0] - 1 && x2 <= wide[1] + 1 && (!i || x1 >= teams[i - 1].x2 - 1)), 'side by side');
    assert.ok(teams.every(({ members: its, loads, builds }) => loads && builds && its.length >= 2 && its.length <= 4));
    assert.ok(aims.length <= glass.most && teams.every((_, i) => turns.includes(i)) && turns.length === aims.length, `${turns}`);
    await desk.until(() => !scene() || scene().loads, 60 * SECOND);
    assert.ok(scene(), `${n}: they get that far`);
    assert.equal(things(), catapults);
    teams.forEach(({ it }, i) => assert.equal(it.balls.length, turns.filter(k => k === i).length, 'each has the balls it throws'));
    for (const { x, off, ...team } of teams) for (const name of ['loads', 'makes', 'builds', 'holds']) if (team[name]) assert.ok(Math.abs(team[name].x - x[name]) < 4 * env.S, `${team[name].design.id} is where it ${name}`);
    desk.every = 16;
    const bursts = [];
    let first = null, clear = null;
    await desk.until(() => { if (now().cover.flying.length) first ??= desk.world.now; if (first && told.at(-1) === false) clear ??= desk.world.now; assert.ok(now().cover.flying.length < 2, 'one in the air'); while (bursts.length < now().cover.burst) bursts.push(desk.world.now); return !any(); }, 60 * SECOND);
    assert.equal(bursts.length, aims.length);
    assert.ok(bursts.slice(1).every((at, k) => at - bursts[k] >= own.every), `${n}: ${bursts}`);
    assert.ok(clear - first < glass.longest, `${n}: ${clear - first} ms`);
    assert.deepEqual([things(), told], [0, ['building', 'glass', false]]);
  }
});

test('whoever does something by itself is called away for it, but nobody from something with somebody else, or from what the person asked for', async () => {
  const plays = async g => { for (;;) await tick(g); };
  // (Sent aside by one that leaves at once: nobody asked for what it does then.)
  await page({ lives: false, hit: [] });
  const me = desk.me(WHO[1]);
  hooks.makeRoom([{ x: me.x, y: me.y }], 2, plays); await desk.play(200);
  assert.deepEqual([me.idle, doing(me)?.id, !!doing(me)?.asked], [false, 'makeRoom', false]);
  desk.runtime.setOptions({ alive: true }); earn();
  await begins();
  assert.ok(scene().site.members.includes(me), 'what it did by itself');
  await page({ lives: false, hit: [] });
  desk.runtime.commands.run(desk.me(WHO[1]), plays); await desk.play(200);
  assert.equal(doing(desk.me(WHO[1])).asked, true);
  const { gen } = desk.me(WHO[1]);
  desk.runtime.setOptions({ alive: true }); earn();
  await begins();
  assert.ok(!scene().site.members.includes(desk.me(WHO[1])) && desk.me(WHO[1]).gen === gen, 'what it was asked for');
  // Two that play with each other go on with that, and the third one alone throws nothing.
  await page({ lives: false, hit: [] });
  const [, one, other] = WHO.map(desk.me);
  desk.runtime.commands.run(one, async g => { hooks.playWith(g.me, [other], async ([a]) => plays(a)); }); await desk.play(200);
  assert.deepEqual([one.idle, other.idle], [false, false]);
  const gens = [one.gen, other.gen];
  desk.runtime.setOptions({ alive: true }); earn();
  assert.ok(await never(20 * SECOND), 'those two go on');
  assert.deepEqual([one.gen, other.gen], gens);
});

// ---------- called away, left alone, in time ----------
const plays = async g => { for (;;) await tick(g); }, FOUR = [...WHO, 'ghost'];
test('two never burst sooner after each other than they may, however long the frames are', async () => {
  for (let run = 0; run < 4; run++) {
    const random = randomFrom(seedOf(`burst${run}`)), bursts = [];
    await page({ who: FOUR }); await begins(); desk.every = 16; await desk.until(() => now().cover.flying.length, 60 * SECOND);
    let { burst } = now().cover;
    for (let k = 0; k < 900 && told.at(-1) !== false; k++) {
      desk.every = 5 + Math.floor(34 * random());
      await desk.world.frame(desk.every);
      if (now().cover.burst > burst) { burst = now().cover.burst; bursts.push(desk.world.now); }
    }
    assert.ok(bursts.length > 2 && bursts.slice(1).every((at, k) => at - bursts[k] >= own.every), `${run}: ${bursts}`);
  }
});

test('nothing lies there any more in the frame in which the time for it is up', async () => {
  await page({ who: FOUR }); await begins(); desk.every = 16; await desk.until(() => now().cover.flying.length, 60 * SECOND);
  // (It flew in the frame that was just played.)
  const end = desk.world.now + glass.longest;
  await desk.world.frame(16);
  while (desk.world.now < end) await desk.world.frame(Math.min(500, end - desk.world.now));
  assert.deepEqual([desk.world.now, lies(), told.at(-1)], [end, 0, false]);
});

test('called away while they cheer, one of them leaves the others cheering', async () => {
  await page({ who: FOUR }); await begins(); await desk.until(() => scene()?.done, 60 * SECOND); desk.every = 16; await desk.play(100);
  assert.ok(lies() >= 2 && scene().site.teams.length === 2);
  desk.runtime.commands.run(scene().site.teams[1].builds, plays);
  await desk.play(glass.sooner + 100);
  assert.deepEqual([any(), things(), told.at(-1)], [true, 2, 'glass']);
  await desk.until(() => !any(), 10000);
});

test('nobody is called away from a game with somebody else, whatever they do in it by themselves', async () => {
  await page({ who: [...FOUR, 'tux'], lives: false, hit: [] });
  const ghost = desk.me('ghost'), tux = desk.me('tux');
  // (Whoever is switched to having a life of its own stops what it does: so that comes first, and a no until they play.)
  alone = false; desk.runtime.setOptions({ alive: true }); desk.hears({ type: 'key' }); earn();
  const game = async g => { hooks.playWith(g.me, [tux], async ([, its]) => during(its, 'look', () => plays(its))); };
  await desk.until(() => { hooks.makeRoom([{ x: ghost.x, y: ghost.y }], 2, game); return doing(ghost)?.runs.size === 2; }, 30 * SECOND);
  await desk.play(300);
  assert.deepEqual([doing(tux).runs.size, doing(tux).outer.runs.size, doing(tux).outer.asked ?? false], [1, 2, false]);
  const gens = [ghost.gen, tux.gen];
  alone = true; earn();
  await begins(); await desk.play(300);
  assert.deepEqual([scene().site.members.some(me => me === ghost || me === tux), ghost.gen === gens[0], tux.gen === gens[1]], [false, true, true]);
});

test('nor sent aside from what the person asked for', async () => {
  for (const x of [415, 800]) {
    await page({ who: [...FOUR, 'tux'], lives: false, hit: [] });
    const tux = desk.me('tux');
    desk.world.place('tux', 'w0:top', x); desk.runtime.commands.run(tux, plays); await desk.play(100);
    const { gen } = tux;
    desk.runtime.setOptions({ alive: true }); earn();
    await begins(); await desk.play(300);
    assert.deepEqual([scene().site.members.includes(tux), tux.gen], [false, gen], `at ${x}`);
  }
});

test('and whoever only stands beside such a one, far from all of it, is left alone, too', async () => {
  await page({ who: [...FOUR, 'tux', 'bit'], lives: false, hit: [] });
  const tux = desk.me('tux'), bit = desk.me('bit');
  for (const [id, x] of [['tux', 245], ['bit', 295], ...FOUR.map((id, k) => [id, 650 + 190 * k])]) desk.world.place(id, 'w0:top', x);
  desk.runtime.setCompanion('bit', { does: { weather: false } });
  desk.runtime.commands.run(tux, plays); await desk.play(100);
  const sent = [], { makeRoom } = hooks;
  hooks.makeRoom = (...all) => { const was = bit.gen, done = makeRoom(...all); if (bit.gen !== was) sent.push('bit'); return done; };
  desk.runtime.setOptions({ alive: true }); earn();
  await begins(); await desk.play(300);
  assert.ok(scene().site.teams.every(({ x1 }) => x1 > 400), 'far from there');
  assert.deepEqual(sent, []);
});

test('a no that comes while one of them still tidies up what it did sends nobody aside', async () => {
  let asked = 0, lets = null;
  await page({ who: FOUR, lives: false, hit: [] });
  const ghost = desk.me('ghost'), { makeRoom, snowRun } = hooks;
  makeRoom([{ x: ghost.x, y: ghost.y }], 2, async g => { try { await plays(g); } finally { await new Promise(go => { lets = go; }); } });
  await desk.play(200);
  let begun = false;
  hooks.snowRun = (me, script) => { if (me === ghost && script) begun = true; return snowRun(me, script); }; hooks.makeRoom = (...all) => { asked++; return makeRoom(...all); };
  desk.runtime.setOptions({ alive: true }); earn();
  await desk.until(() => begun && lets, 60 * SECOND);
  assert.equal(scene(), null);
  alone = false; await desk.play(100); lets(); await desk.play(500);
  assert.deepEqual([asked, scene(), told], [0, null, []]);
});

test('whoever finds no room in it steps aside, where they stand in the way of all the others', async () => {
  const who = [...ALL, 'zeus', 'snail', 'docker'];
  await page({ who, lives: false });
  who.forEach((id, i) => desk.world.place(id, 'w0:top', WINDOW[0] + (WINDOW[1] - WINDOW[0]) * (i + 1) / (who.length + 1)));
  desk.runtime.setOptions({ alive: true });
  await begins();
  const { teams, members } = scene().site, rest = who.map(desk.me).filter(me => !members.includes(me));
  assert.ok(members.length >= 5 && rest.length > 0, `${members.length} of them`);
  await desk.until(() => scene()?.loads, 60 * SECOND);
  for (const me of rest) for (const { x1, x2 } of teams) assert.ok(!me.anchor || me.anchor.ledge.id !== 'w0:top' || me.x < x1 || me.x > x2, `${me.design.id} at ${me.x} stands between ${x1} and ${x2}`);
  await desk.until(() => lies() > 0, 20 * SECOND); assert.ok(lies(), 'they throw');
});

// Any of these at any moment, one to three in a run. What says that it has to end (`no`), and how long it goes on saying so, is checked in every frame. RUNS=500 plays more of them.
test('nobody who has no part in it stays standing where they build, in any mode', async () => {
  const who = [...ALL, 'robot', 'frog'];
  for (const mode of [null, 'ambient', 'relaxed', 'lively', 'wild']) {
    await page({ who, hit: [], lives: false, windows: [[200, 900, 520]], seed: 'room', size: 4, layered: true, snow: false, options: { mode, snowByMode: true } });
    desk.snows({ calm: 'snow' }); await desk.lie();
    who.forEach((id, i) => desk.world.place(id, 'w0:top', 40 + 75 * i)); await desk.play(500);
    for (const i of [0, 1, 0, 1]) desk.big.struck(desk.me(who[i]));
    await desk.until(() => scene()?.loads, 70 * SECOND);
    const { teams, members } = scene().site;
    assert.ok(members.length < who.length, 'some have no part in it');
    const inside = who.filter(id => { const me = desk.me(id); return !members.includes(me) && teams.some(({ ledge, off, x1, x2 }) => {
      const by = ledge.geom().x1 - off;
      return me.anchor && baseOf(me.anchor).id === ledge.id && me.x > x1 + by && me.x < x2 + by;
    }); });
    assert.deepEqual(inside, [], String(mode));
  }
});

test('whatever happens whenever: the host hears of the glass before anything is there, nothing lies there longer than it may or a moment after a no, and in the end nothing of it is left and nobody is stuck', async () => {
  const clock = Date.now, { mode } = screenMode;
  for (let run = 0; run < Number(process.env.RUNS ?? 30); run++) {
    const random = randomFrom(seedOf(`at you ${run}`)), pick = list => list[Math.floor(random() * list.length)], did = [];
    let late = 0, no = null, until = 0, first = null, who = WHO, burst = -Infinity, seen = 0;
    // Work only stops a shot once one has flown.
    const says = (ms = Infinity) => { if (no === null || desk.world.now > until) no = desk.world.now; until = Math.max(until, desk.world.now + ms); }, site = () => scene()?.site;
    const HAPPENS = {
      key: () => { desk.hears({ type: 'key', key: 'a' }); if (now().thrown) says(); }, wheel: () => { desk.hears({ type: 'activity', wheel: true }); if (now().thrown) says(); }, watched: () => { alone = pick([false, null, undefined]); says(); },
      small: () => { desk.snows({ atYou: 'small', started: undefined }); says(); }, off: () => { desk.choose({ kind: 'off' }); says(); }, quiet: () => { screenMode.mode = 'ambient'; },
      sleep: () => { late += pick([1200, 60 * SECOND, 3600 * SECOND]); says(own.rests); }, back: () => { late -= 5 * SECOND; says(own.rests); }, slow: () => { desk.every = pick([120, 400, 900]); }, quick: () => { desk.every = 16; },
      leaves: () => desk.runtime.setOnScreen(pick(who), false), 'all leave': () => { for (const id of who) desk.runtime.setOnScreen(id, false); says(); }, comes: () => desk.runtime.setOnScreen(pick(who), true),
      placed: () => { const me = pick(who.map(desk.me).filter(me => me?.anchor)); if (me) desk.world.place(me.design.id, pick(desk.screen.surfaces.length ? ['floor', 'w0:top'] : ['floor']), 300 + 900 * random()); }, 'a window': () => { const l = 1500 * random(), t = 700 * random(); desk.screen.occluders = [...desk.screen.occluders, { id: 'front', l, r: l + 600 * random(), t, b: t + 400 * random(), z: 9 }]; },
      'window goes': () => { desk.let([[]]); }, 'window moves': () => { desk.let([[100 + 300 * random(), 1100 + 400 * random(), 300 + 400 * random()]]); }, 
      picked: () => { const b = (pick([...(site()?.members ?? []), desk.me(pick(who))]) ?? {}).bbox; if (b && desk.mouse.press({ x: (b.l + b.r) / 2, y: (b.t + b.b) / 2 })) desk.mouse.to({ x: b.l, y: b.t - 60 }); }, let: () => desk.mouse.up(),
      pointer: () => desk.mouse.to({ x: 1600 * random(), y: 900 * random() }), hit: () => { const me = desk.me(pick(who)); if (me) desk.big.struck(me); }, asks: () => { for (const id of who) if (desk.me(id)?.anchor) hooks.weather?.notice?.(desk.me(id)); },
    };
    try {
      who = ALL.slice(0, [3, 3, 2, 5, 7][run % 5]);
      await page({ who, hit: who.length > 2 ? [0, 1, 2, 0] : [0, 1, 0, 1] });
      Date.now = (was => () => was() + late)(Date.now);
      await begins(); desk.every = pick([16, 50]);
      const { big } = desk, went = () => `run ${run}: ${did.join(', ')}; ${told}`, plan = Array.from({ length: 3 + Math.floor(4 * random()) }, () => [desk.world.now + 22 * SECOND * random(), pick(Object.keys(HAPPENS))]).sort((x, y) => x[0] - y[0]);
      if (run % 3 === 0) {
        const at = desk.world.now + random() * 9000;
        plan.push([at, 'picked'], [at + 500 + random() * 2000, 'let'], [at + random() * 6000, 'leaves']);
        plan.sort((a, b) => a[0] - b[0]);
      }
      for (const end = desk.world.now + 40 * SECOND; desk.world.now < end;) {
        while (plan.length && plan[0][0] <= desk.world.now) { const [, what] = plan.shift(); did.push(`${what} at ${scene()?.done ? 'done' : scene()?.fires ? 'fires' : scene()?.loads ? 'loads' : scene() ? 'building' : lies() ? 'lies' : 'over'}`); HAPPENS[what](); }
        await desk.world.frame(desk.every);
        const { cover } = big.now(), there = cover.lying.length + cover.flying.length > 0;
        // (Never two at once, from however many catapults.)
        if (cover.burst > seen) { assert.ok(cover.burst === seen + 1 && desk.world.now - burst >= own.every, `${went()}: ${desk.world.now - burst} ms after the last one`); seen = cover.burst; burst = desk.world.now; }
        if (there) { first ??= desk.world.now; assert.equal(told.at(-1), 'glass', went()); assert.ok(desk.world.now - first <= glass.longest + desk.every, `${went()}: ${desk.world.now - first} ms`); } else first = null;
        if (no !== null && desk.world.now < until && desk.world.now - no > glass.sooner + 2 * desk.every) assert.ok(!there && (!big.busy() || !!scene()?.packing && told.at(-1) === false), `${went()}: still there`);
      }
      // (One that began anew meanwhile has its time, at a good pace: a frame a second is slow to build in.)
      desk.every = 50;
      for (const end = desk.world.now + 60 * SECOND; big.busy() && desk.world.now < end;) await desk.world.frame(desk.every);
      assert.deepEqual([big.busy(), things(), told.at(-1)], [false, 0, false], went());
      assert.match(told.join(), /^(building,(glass,)?false,?)+$/, went());
      desk.mouse.up();
      await desk.play(6 * SECOND);
      // (Some hide for a moment in a move of their own.)
      for (const id of who) { const me = desk.me(id); if (me && !me.moving && me.anchor) { await desk.until(() => me.alpha > 0, 20 * SECOND); assert.ok(Number.isFinite(me.rot), `${went()}: ${id}`); } }
      assert.deepEqual(desk.errors.map(String), [], went());
    } finally { Date.now = clock; screenMode.mode = mode; await closes(); }
  }
});

// ---------- from the last hit to the first flight ----------
const key = () => desk.hears({ type: 'key', key: 'a' });
const untilReady = async () => { await begins(5000); await desk.until(STEPS['before the first one'], 45000); };
const finishes = async (n, what) => {
  await desk.until(() => !desk.big.busy(), 65000);
  assert.deepEqual([now().thrown, now().cover.burst, now().cover.ready, things(), told.at(-1)], [n, n, 0, 0, false], what);
  assert.ok(![...props].some(p => p.kind === 'place'));
};

test('a count drawn once per snowfall, two different companions and fresh hits after a no', async () => {
  const counts = new Set();
  for (let k = 0; k < 18; k++) {
    await page({ lives: false, hit: [], seed: 'counts' + k });
    const { needed } = now();
    counts.add(needed);
    for (let i = 0; i < needed - 1; i++) desk.big.struck(desk.me(WHO[0]));
    assert.ok(await never(200));
    assert.equal(asked, 0);
    alone = false;
    desk.big.struck(desk.me(WHO[1]));
    await desk.play(100);
    assert.deepEqual([asked, now().hits, now().needed, now().tried], [1, 0, needed, null]);
    alone = true;
    for (let i = 0; i < needed; i++) desk.big.struck(desk.me(WHO[i % 2]));
    await begins(5000);
    assert.equal(now().needed, needed);
  }
  assert.deepEqual([...counts].sort(), [2, 3, 4]);
});

test('every mode brings the same requested runs, even to a far empty window in Ambient', async () => {
  for (const mode of [null, 'ambient', 'relaxed', 'lively', 'wild']) {
    const windows = [[10, 510, 720], [750, 1590, 300]];
    const initialSpots = Object.fromEntries(WHO.map((id, i) => [id, { surfaceId: 'w0:top', at: .2 + .3 * i }]));
    await page({ windows, hit: [], lives: false, snow: false, options: { mode, snowByMode: true, initialSpots } });
    desk.snows({ calm: 'snow', bottom: false });
    await desk.lie();
    await desk.play(500);
    WHO.forEach((id, i) => desk.world.place(id, 'w0:top', 100 + 125 * i));
    for (let x = 10; x < 510; x++) desk.take(x, 99);
    for (let x = 0; x < 1600; x++) hooks.weather.take(FLOOR, x, 99);
    desk.me(WHO[0]).anchor.rest = 'sit'; desk.me(WHO[1]).anchor.rest = 'lounge';
    earn();
    await begins(5000);
    const { members, ledge, aims } = scene().site;
    assert.equal(members.length, 3, mode);
    assert.equal(ledge.id, 'w1:top', mode);
    const trips = new Set();
    await desk.until(() => {
      for (const me of members) {
        const r = doing(me);
        assert.equal(r?.asked, true, mode);
        if (r.outer && me.moving) trips.add(me);
      }
      return scene()?.loads;
    }, 40000);
    assert.equal(trips.size, 3, mode);
    for (const me of members) assert.deepEqual([me.anchor.ledge.id, me.anchor.rest], ['w1:top', 'stand']);
    await finishes(aims.length, mode);
  }
});

test('a no between two yeses during the reactions ends the attempt in that frame', async () => {
  await page({ hit: [], lives: false, who: WHO.slice(0, 2) });
  for (const id of WHO.slice(0, 2)) assert.ok(desk.given.strike(desk.me(id), { start: async g => {
    const until = desk.world.now + 3200;
    while (desk.world.now < until) await tick(g);
  } }, assert.fail));
  earn();
  for (const answer of [true, false, true]) { alone = answer; await desk.world.frame(16); }
  assert.deepEqual([asked, now().hits, desk.big.busy(), told], [2, 0, false, []]);
  earn();
  await begins(5000);
  assert.ok(asked > 50);
});

test('typing through the building and a held drag leave the glass free until a whole second at rest', async () => {
  await page({ lives: false });
  const began = desk.world.now;
  while (!scene()?.loads && desk.world.now - began < 40000) {
    key(); await desk.world.frame(desk.every);
    if (desk.world.now - began >= 4900) assert.ok(scene());
  }
  assert.ok(scene()?.loads);
  desk.mouse.press(REST);
  await desk.play(3000);
  assert.deepEqual([now().tried, now().thrown, told], [null, 0, ['building']]);
  desk.mouse.up();
  await desk.play(own.rests - 100);
  assert.equal(now().thrown, 0);
  await desk.until(() => now().thrown, 1200);
  assert.ok(now().tried);
  assert.equal(desk.mouse.press(team().loads), false);
  key(); await desk.play(glass.sooner + desk.every);
  assert.deepEqual([now().thrown, lies(), now().cover.flying.length, told.at(-1)], [1, 0, 0, false]);
  await desk.play(own.packs);
  earn();
  assert.ok(await never(5000));
});

test('work late in the swing puts the first ball back, with the original deadline and no glass', async () => {
  await page({ lives: false });
  await untilReady();
  desk.every = 10;
  await desk.until(() => scene().shot?.swung > 0.75, 3000);
  const { ready, shot: { ball, was } } = scene();
  key(); await desk.play(50);
  assert.deepEqual([ball, now().tried, now().thrown, told], [was, null, 0, ['building']]);
  desk.every = 100;
  while (desk.world.now - ready < own.ready + own.packs + 100) { key(); await desk.world.frame(desk.every); }
  assert.deepEqual([desk.big.busy(), things(), now().cover.ready, now().tried, told], [false, 0, 0, null, ['building', false]]);
  earn(); await begins(5000);
  await finishes(scene().site.aims.length);
});

const skins = ['gardener', 'keeper'].map(key => {
  const design = testDesign(key);
  designs[design.id] = design;
  return design.id;
});
const crowd = [...ALL, 'zeus', 'snail', 'docker', 'cat', 'robot', 'frog', 'bee', 'pig', 'ares'];
test('one visible snowy edge for the largest group that fits, including player skins', async t => {
  const four = ['bit', 'ares', ...skins], three = [[100, 700, 640], [20, 1580, 340, 480], [780, 1550, 670]];
  for (const [who, windows, expected] of [[four, [[350, 1250, 520]], 4], [four, [[550, 1050, 520]], 2], [crowd.slice(0, 8), three, 8], [crowd, three, 11]]) {
    await page({ who, hit: [], windows, lives: false });
    const [l, r] = windows[0];
    who.forEach((id, i) => desk.world.place(id, 'w0:top', l + (r - l) * (i + 1) / (who.length + 1)));
    if (r - l === 500) for (let x = 0; x < 1600; x++) hooks.weather.take(FLOOR, x, 99);
    for (const id of who.slice(0, 4)) desk.big.struck(desk.me(id));
    await begins(5000);
    const { members, teams, ledge, aims } = scene().site;
    t.diagnostic(`${who.length} on ${r - l}: ${members.length} on ${ledge.id} with ${teams.length} catapults`);
    assert.equal(members.length, expected);
    assert.equal(ledge.id, windows.length > 1 ? 'w1:top' : 'w0:top');
    for (const team of teams) {
      assert.equal(team.ledge, ledge);
      for (const name of team.names) assert.ok(hooks.weather.depthAt(ledge, team.x[name]) > 0);
    }
    await untilReady();
    for (const me of members) assert.equal(me.anchor?.ledge.id, ledge.id);
    await finishes(aims.length);
  }
});

// ---------- one run at a time ----------
function pickUp(me) {
  const { l, r, t, b } = me.bbox;
  assert.equal(desk.mouse.press({ x: (l + r) / 2, y: (t + b) / 2 }), me.design.id);
  desk.mouse.to({ x: 470, y: 310 });
}
function leave(me) { desk.runtime.setOnScreen(me.design.id, false); }
async function atStep(there, who = WHO) {
  await page({ lives: false, who });
  await begins(5000);
  await desk.until(there, 40000);
  return scene().site.aims.length;
}

test('picked up before release or interrupted without work after it, one returns while the others go on', async () => {
  for (const [step, there] of Object.entries(STEPS)) {
    const n = await atStep(there), a = scene(), { builds, loads } = team(), gen = loads.gen;
    if (now().thrown) desk.runtime.commands.run(builds, async g => { for (let k = 0; k < 4; k++) await tick(g); });
    else {
      pickUp(builds);
      await desk.play(300);
      assert.ok(builds.held, step);
      desk.mouse.up();
    }
    await desk.until(() => team()?.workers.some(w => w.me === builds && w.g?.n === builds.gen && w.at === team().x.builds), 18000);
    assert.ok(scene() === a && loads.gen === gen, step);
    await finishes(n, step);
    await desk.play(500);
    for (const me of a.site.members) assert.deepEqual(leftOn(me), [], step);
  }
});

test('a loose twig disappears in the first frame and a teammate takes over the same catapult', async () => {
  const n = await atStep(STEPS['a piece in the air']);
  const { builds, it, place } = team();
  assert.ok(it.has.frame < 1);
  pickUp(builds);
  let again = false;
  for (let k = 0; k < 200; k++) {
    await desk.world.frame(50);
    assert.ok(props.has(it) && props.has(place));
    assert.equal(it.has.base, 1);
    if (team().piece?.builder.me !== builds && team().piece?.name === 'frame') {
      again = true;
      assert.equal(it.has.frame, undefined);
      break;
    }
    assert.equal(it.has.frame, undefined);
  }
  assert.ok(again);
  desk.mouse.up();
  await finishes(n);
});

test('the loader, builder or helper can leave at every step, even with just one worker left', async () => {
  for (const [step, there] of Object.entries(STEPS)) {
    for (const role of ['loads', 'builds', 'holds']) {
      const n = await atStep(there, role === 'holds' ? crowd.slice(0, 8) : WHO);
      const group = scene().site.teams.find(t => t[role]);
      assert.ok(group, role);
      leave(group[role]);
      if (role !== 'holds') leave(group.makes);
      await finishes(n, step + ' ' + role);
    }
  }
});

test('a team gone for good drops only its unthrown balls, even when it had the last turn', async () => {
  for (const at of ['the first ball', 'one in the air', 'the next one in the air']) {
    await atStep(STEPS[at], FOUR);
    const { teams, turns } = scene().site, gone = turns.at(-1), thrown = now().thrown;
    const expected = thrown + turns.slice(thrown).filter(i => i !== gone).length;
    const flying = now().cover.flying[0];
    for (const me of teams[gone].members) leave(me);
    await desk.play(100);
    assert.ok(!props.has(teams[gone].it) && !props.has(teams[gone].place));
    await finishes(expected, at);
    if (flying) assert.equal(flying.state, 'burst');
  }
});

test('all gone at every step clears the props and the glass and ends the runs', async () => {
  for (const [step, there] of Object.entries(STEPS)) {
    await atStep(there);
    const { members } = scene().site;
    for (const me of members) leave(me);
    await desk.play(200);
    assert.deepEqual([any(), things(), now().cover.ready, told.at(-1)], [false, 0, 0, false], step);
    assert.ok(![...props].some(p => p.kind === 'place'));
    for (const me of members) {
      assert.equal(doing(me), null);
      desk.runtime.setOnScreen(me.design.id, true);
    }
    await desk.until(() => members.every(me => me.idle), 20000);
    for (const me of members) assert.deepEqual(leftOn(me), [], step);
  }
});

test('a real throw at the builder interrupts it and it returns to the same team', async () => {
  await page({ lives: false, hit: [] });
  await desk.aBall();
  earn(); await begins(5000); await desk.until(STEPS['the first ball'], 20000);
  const a = scene(), { builds } = team(), gen = builds.gen;
  await desk.grab(); await desk.throwsAt(builds.design.id, { from: -200 });
  await desk.until(() => doing(builds)?.id === 'hit', 3000);
  assert.notEqual(gen, builds.gen);
  await desk.until(() => doing(builds)?.id === 'bigSnow', 15000);
  assert.equal(a, scene());
  await finishes(a.site.aims.length);
});

test('hits are counted by age across the hourly draw and after a companion leaves', async () => {
  await page({ lives: false, hit: [], snow: false });
  desk.snows({ often: 'always', started: Date.now() - 3600000 + 3000 });
  await desk.lie();
  await desk.play(1000);
  desk.big.struck(desk.me(WHO[2]));
  leave(desk.me(WHO[2]));
  await desk.play(3000);
  assert.equal(now().hits, 1);
  for (let k = 1; k < now().needed; k++) desk.big.struck(desk.me(WHO[0]));
  await begins(5000);
  alone = false;
  await desk.play(500);
  desk.big.struck(desk.me(WHO[1]));
  await desk.world.frame(own.within);
  assert.equal(now().hits, 0);
});

test('one held at the start has a place to return to, a newcomer does not', async () => {
  await page({ who: FOUR, lives: false, hit: [] });
  const held = desk.me(WHO[2]);
  leave(desk.me('ghost'));
  pickUp(held);
  earn();
  await begins(5000);
  const a = scene();
  assert.ok(a.site.members.includes(held));
  desk.runtime.setOnScreen('ghost', true);
  await desk.until(STEPS['the first ball'], 20000);
  desk.mouse.up();
  await desk.until(() => doing(held)?.id === 'bigSnow', 15000);
  assert.ok(!a.site.members.includes(desk.me('ghost')));
  await finishes(a.site.aims.length);
});

test('a team with two temporarily busy waits ten seconds while the other builds', async () => {
  await page({ who: FOUR, lives: false });
  await begins();
  const a = scene(), { teams, turns } = a.site;
  for (const me of teams[0].members) desk.runtime.commands.run(me, plays);
  await desk.play(own.returns - 500);
  assert.ok(!teams[0].gone && teams[1].it?.has.base === 1);
  await desk.play(700);
  assert.ok(teams[0].gone);
  await finishes(turns.filter(i => i === 1).length);
});

test('losing the team with the first turn does not let the next fly through a held press', async () => {
  await page({ who: FOUR, lives: false });
  await untilReady();
  const { turns, teams } = scene().site;
  desk.mouse.press(REST);
  teams[turns[0]].members.forEach(leave);
  await desk.play(3000);
  assert.deepEqual([now().thrown, told], [0, ['building']]);
  desk.mouse.up();
  await finishes(turns.filter(i => i !== turns[0]).length);
});

test('when the last unthrown ball is lost the one in the air still bursts and slides off', async () => {
  await page({ who: FOUR, lives: false });
  await untilReady();
  const { turns, teams } = scene().site, n = turns.length - 1;
  await desk.until(() => now().thrown === n);
  const flying = now().cover.flying[0];
  teams[turns.at(-1)].members.forEach(leave);
  await desk.until(() => now().cover.slides != null, glass.flies + glass.stays + 500);
  assert.equal(flying.state, 'burst');
  await finishes(n);
});

test('the catapult and its crew follow the moving window', async () => {
  await page({ lives: false });
  await untilReady();
  const { it, loads } = team(), x = loads.x, at = it.at();
  desk.let([[250, 1450, 500]]);
  await desk.play(200);
  assert.deepEqual([loads.x, loads.y, it.at()], [x + 50, 500, { x: at.x + 50, y: at.y - 20 }]);
  await finishes(scene().site.aims.length);
});

test('the first answer can take a moment, then glass is announced exactly one frame before flight', async () => {
  await page({ lives: false });
  alone = null;
  await desk.play(1900);
  assert.deepEqual([asked, told], [38, []]);
  alone = true;
  await begins(500);
  await desk.until(() => told.at(-1) === 'glass', 30000);
  assert.deepEqual([now().thrown, now().cover.flying.length, now().tried], [0, 0, null]);
  await desk.world.frame(16);
  assert.deepEqual([now().thrown, now().cover.flying.length], [1, 1]);
  key();
  await desk.play(glass.sooner + desk.every);
  assert.deepEqual([now().thrown, now().cover.flying.length, told.at(-1)], [1, 0, false]);
  await desk.play(own.packs);
  earn();
  assert.ok(await never(5000));
});

test('without an answer of the host it is soon over, hits and all', async () => {
  await page({ lives: false });
  alone = null;
  await desk.play(own.asks + 150);
  assert.deepEqual([now().hits, desk.big.busy(), told], [0, false, []]);
});

test('two at least have to be free: it waits for that, and after too long a wait the next hit calls them again', async () => {
  for (const reason of ['busy', 'hit']) for (const long of [false, true]) {
    await page({ lives: false });
    let over = false;
    const stays = async g => { while (!over) await tick(g); };
    for (const id of WHO.slice(1)) {
      if (reason === 'hit') desk.given.strike(desk.me(id), { start: stays }, assert.fail);
      else desk.runtime.commands.run(desk.me(id), stays);
    }
    await desk.play(long ? own.gathers + 150 : own.gathers / 2);
    assert.deepEqual([now().hits, desk.big.busy(), scene(), told], [4, !long, null, []], `${reason}, ${long}`);
    over = true;
    if (long) {
      assert.ok(await never(3 * SECOND), 'not by itself later on');
      desk.big.struck(desk.me(WHO[0]));
    }
    await begins(3 * SECOND);
    assert.equal(now().hits, 0);
  }
});

test('with no snow to throw nobody begins, and the hits still count once there is some', async () => {
  await page({ lives: false, hit: [] });
  const had = hooks.weather.depthAt;
  hooks.weather.depthAt = () => 0;
  earn(); assert.ok(await never(3 * SECOND));
  hooks.weather.depthAt = had;
  assert.deepEqual([desk.big.busy(), now().hits, told], [false, 4, []]);
  desk.big.struck(desk.me(WHO[0])); await begins(3 * SECOND);
});

test('less room after a permanent change leaves the rest of the crew at work', async () => {
  await page({ lives: false, who: FOUR });
  await begins();
  const { teams, turns } = scene().site;
  const [a, b] = teams[0].members;
  desk.runtime.setCompanion(a.design.id, { activity: 'still' });
  desk.runtime.setCompanion(b.design.id, { does: { weather: false } });
  await desk.play(100);
  assert.ok(teams[0].gone);
  await finishes(turns.filter(i => i === 1).length);
});

test('twenty companions and ten windows find an edge within the gathering time', async t => {
  const who = [...crowd, 'cow', 'cursor', 'byte', 'skin-keeper'];
  const windows = Array.from({ length: 10 }, (_, i) => [20, 1580, 190 + i * 65, 245 + i * 65]);
  await page({ who, windows, lives: false, hit: [] });
  who.forEach((id, i) => desk.world.place(id, 'w0:top', 100 + 72 * i));
  const { step } = desk.big;
  let frames = 0, peak = 0;
  desk.big.step = () => {
    const start = performance.now();
    step();
    peak = Math.max(peak, performance.now() - start);
    frames++;
  };
  earn(); await begins(own.gathers);
  t.diagnostic(`Until building, ${frames} steps, longest ${peak.toFixed(2)} ms`);
  assert.ok(scene().site.members.length >= 10);
});

// ---------- the glass by itself ----------
// A picture that knows which of its pixels are filled.
class Picture {
  #w = 0; #h = 0;
  get width() { return this.#w; } set width(v) { this.#w = v; this.cells = new Uint8Array(this.#w * this.#h); }
  get height() { return this.#h; } set height(v) { this.#h = v; this.cells = new Uint8Array(this.#w * this.#h); }
  getContext() {
    const fills = (x, y, w, h, v) => { for (let r = Math.max(0, y); r < Math.min(this.#h, y + h); r++) for (let c = Math.max(0, x); c < Math.min(this.#w, x + w); c++) this.cells[r * this.#w + c] = v; };
    return { fillRect: (x, y, w, h) => fills(x, y, w, h, 1), clearRect: (x, y, w, h) => fills(x, y, w, h, 0) };
  }
}
test('the pointer wipes off what is near its way and nothing else; the places cover the page and keep off where they may not be', () => {
  const had = globalThis.document, was = { ...env };
  globalThis.document = { createElement: () => new Picture() };
  Object.assign(env, { W: 1600, H: 900, S: 4 });
  try {
    const cover = createCover({ kind: BIG_SNOW }), at = performance.now();
    while (!cover.makes(1)) assert.ok(performance.now() - at < 5000);
    cover.flies({ x: 800, y: 500, r: 4 }, { x: 800, y: 400 });
    const [one] = cover.now().flying;
    one.from -= glass.flies; cover.step(null);
    const { canvas, size, x, y } = cover.now().lying[0], before = canvas.cells.slice(), S = 4;
    cover.step({ x: 700, y: 380 }); cover.step({ x: 900, y: 420 });
    let off = 0, wrong = 0;
    for (let r = 0; r < 2 * size; r++) for (let c = 0; c < 2 * size; c++) {
      const i = r * canvas.width + c;
      if (!before[i]) continue;
      const px = x + (c + 0.5 - size) * S, py = y + (r + 0.5 - size) * S, t = Math.max(0, Math.min(1, ((px - 700) * 200 + (py - 380) * 40) / (200 ** 2 + 40 ** 2))), far = Math.hypot(px - 700 - 200 * t, py - 380 - 40 * t) / S;
      if (!canvas.cells[i]) off++;
      if (far < glass.wipes - 3 ? canvas.cells[i] : far > glass.wipes + 1.5 && !canvas.cells[i]) wrong++;
    }
    assert.ok(off > 1500, `${off} came off`); assert.equal(wrong, 0);
    cover.ends(); cover.clear();
    assert.equal(canvas.width, 0, 'and its picture is given back');
    for (const [W, H] of [[400, 225], [853, 480], [860, 360], [200, 400]]) {
      const R = Math.min(W, H) * glass.reach * 0.76, places = placesFor(W, H, R, glass), off = placesFor(W, H, R, glass, Math.random, x => x > W / 2);
      assert.ok(places.length >= 2 && places.length <= glass.most, `${W} x ${H}: ${places.length}`);
      assert.ok(off.every(p => p.x > W / 2));
    }
  } finally { Object.assign(env, was); globalThis.document = had; }
});

test('called off while one still opens softly, it only gets less from then on: no larger and no whiter', () => {
  const had = globalThis.document, was = { ...env }, drawn = [];
  globalThis.document = { createElement: () => new Picture() };
  const ctx = { globalAlpha: 1, saved: [], save() { this.saved.push(this.globalAlpha); }, restore() { this.globalAlpha = this.saved.pop(); }, drawImage(...all) { drawn.push([this.globalAlpha, all.length === 5 ? all[3] : Infinity]); } };
  Object.assign(env, { W: 1600, H: 900, S: 4, ctx });
  let at = 1000;
  useClock({ now: () => at });
  try {
    for (const soft of [true, false]) for (const after of [40, soft ? 250 : 60]) {
      const cover = createCover({ kind: BIG_SNOW, lessFlashing: () => soft });
      while (!cover.makes(1));
      cover.flies({ x: 800, y: 500, r: 4 }, { x: 800, y: 400 });
      at += glass.flies; cover.step(null);
      const looks = () => { drawn.length = 0; cover.draw(at); return drawn[0] ?? [0, 0]; };
      at += after; let last = looks();
      cover.ends();
      for (let k = 0; k < 20; k++) {
        at += 10;
        const next = looks();
        assert.ok(next[0] <= last[0] + 0.001 && next[1] <= last[1] + 1, `${soft ? 'soft' : 'quick'}, ${after} + ${10 * k} ms: ${last} -> ${next}`);
        last = next;
      }
      cover.clear();
    }
  } finally { useClock(null); Object.assign(env, was); globalThis.document = had; }
});
