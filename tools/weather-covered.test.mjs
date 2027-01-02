// Snow where windows lie over each other, as on a desktop (engine/weather/hidden.js, engine/cover.js): what becomes of a game in it when a window is put in front of somebody in the middle of it, and that nothing of it is seen in front of that
// window. In the real runtime with the real snow. (Who is covered begins nothing: covered.test.mjs.)   node --test tools/weather-covered.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { PaintedCanvas } from './live-runtime.mjs';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';
import { previewDesk } from './lib/preview-desk.mjs';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { pace } from '../engine/activity.js';
import { fight, fighters } from '../engine/abilities/snowballfight.js';
import { cutOff, unseen } from '../engine/cover.js';
import { isCurrent } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { FLOOR } from '../engine/world.js';

const SECOND = 1000, MINUTE = 60 * SECOND, S = 4, { throws, building } = SNOW_WEATHER, HAD = { ...throws }, LATE = building.late;
// For all but what is about time: somebody throws as soon as somebody can, always a small one, and nobody throws one back.
const SOON = { again: [300, 300], turns: 0, free: 500, more: [0, 0], looksFor: 100, middle: 0, back: 0 };
// A window that all of them are on, one beside it, and the floor in front of both. [left, right, top, bottom], the later the further in front.
const WINDOW = [100, 1000, 500, 860], OTHER = [1100, 1500, 420, 860], DESK = { z: 90 };
let desk = null, canvas = null, start = 1e9;                // (each page's clock begins later than the last one's ended: a fight or a snowman keeps the next one waiting)
const closes = async () => {
  const wrong = desk?.errors ?? [];
  await desk?.close(); desk = null; pace.gatherings = 'normal'; building.late = LATE; Object.assign(throws, HAD); only();
  assert.deepEqual(wrong.map(String), []);
};
afterEach(closes);

// They stand there, each { id: [on, x] }, and do nothing by themselves. Nobody works at the computer, and no pointer is there.
async function page(who, { windows = [WINDOW, OTHER], how = SOON, ...more } = {}) {
  await closes();
  Object.assign(throws, how);
  canvas = new PaintedCanvas();
  desk = await snowballDesk(Object.keys(who), { every: 32, windows, layered: true, floor: DESK, canvas, start: start += 1e8, ...more, host: { idle: () => Infinity, ...more.host } });
  await desk.until(() => all().every(me => me.idle));
  for (const [id, [on, x]] of Object.entries(who)) desk.world.place(id, on, x);
  desk.mouse.out(); desk.windows = windows;
  await desk.play(200);
}
const all = () => desk.runtime.inspect.cast, weather = () => hooks.weather;
// A window in front of everything where these are, `by` page pixels to every side, and its place { l, t, r, b }, but for its rim: flakes fall onto that and past it. Gone again: uncover().
function cover(who, by = 12 * S) {
  const boxes = [who].flat().map(it => (typeof it === 'string' ? desk.me(it).bbox : it)), at = { l: Math.min(...boxes.map(b => b.l)) - by, t: Math.min(...boxes.map(b => b.t)) - by, r: Math.max(...boxes.map(b => b.r)) + by, b: Math.max(...boxes.map(b => b.b)) + by };
  desk.let([...desk.windows, [at.l, at.r, at.t, at.b]]);
  return { l: at.l + 2 * S, t: at.t + 2 * S, r: at.r - 2 * S, b: at.b };
}
// The same for one that is on its way: in front of wherever it is by now, until it stays there.
async function coversAsItGoes(id, by = 4 * S) {
  let at = null;
  for (let k = 0; k < 200 && !(at && unseen(desk.me(id)) && !desk.me(id).moving); k++) { at = cover(id, by); await desk.play(desk.every); }
  assert.ok(unseen(desk.me(id)), `${id} is covered`);
  return at;
}
const uncover = () => desk.let(desk.windows);
// What is painted within a place in the next frame, and in each for so long: how much of it at most. (But for the snow that lies on an edge: that is one picture as wide as the edge, and what isn't seen of it isn't in that.)
const meet = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.01 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.01;
const isEdge = m => [...desk.screen.occluders, ...desk.windows.map(([l, r]) => ({ l, r }))].some(({ l, r }) => m.l <= l && m.r >= r && m.b - m.t < 16 * S);
async function painted(box, ms = desk.every, each = () => {}) {
  let most = 0;
  canvas.ctx.marks = [];
  for (const end = desk.world.now + ms; desk.world.now < end;) { await desk.play(desk.every); const its = canvas.ctx.marks.filter(m => meet(m, box) && !isEdge(m)); most = Math.max(most, its.length); each(); }
  canvas.ctx.marks = null;
  return most;
}
const balls = () => [...props].filter(o => o.kind === 'snowball'), flying = () => balls().filter(o => !o.held && o.drawFront && Math.hypot(o.x - o.owner.x, o.y - o.owner.y) > 12 * S);
// This one does it, as anybody who rests is given it (`notice`, `things`).
function does(id, script) {
  const it = { over: false }, me = desk.me(id);
  desk.runtime.commands.run(me, async g => { it.g = g; try { await script(g); } finally { it.over = true; } });
  return it;
}
async function begins(id, most = 20 * SECOND) {
  let script = null;
  for (const end = desk.world.now + most; !script && desk.world.now < end;) { await desk.play(desk.every); script = weather().notice(desk.me(id)); }
  assert.ok(script, `${id} throws one`);
  return does(id, script);
}
// All of them are in a life of their own again, with nothing on them of what they did: at the latest so much later.
async function free(ms = 1500) {
  await desk.play(ms);
  for (const me of all()) assert.deepEqual([me.design.id, me.idle, me.moving, leftOn(me)], [me.design.id, true, false, []]);
}

const TWO = { clawd: ['w0:top', 800], chrome: ['w1:top', 1180] };
const count = () => { const { throws = 0, hits = 0, misses = 0 } = weather().throws(); return { throws, hits, misses }; };

// (Specks that flew already when the window came are seen for so long.)
const SPECKS = 700;
test('a throw at somebody: a window put in front of either while the ball is made ends it, nothing of it is left, and whoever still can be seen is free at once', async () => {
  for (const covered of ['clawd', 'chrome']) for (const wait of [300, 900, 1500]) {
    await page(TWO);
    const it = await begins('clawd'), said = `${covered} covered after ${wait} ms`;
    await desk.play(wait);
    assert.deepEqual([it.over, count().throws], [false, 0], 'it makes the ball');
    const at = cover(covered);
    await desk.play(2 * desk.every);
    assert.ok(unseen(desk.me(covered)));
    if (covered === 'clawd') assert.deepEqual([it.over, balls().length, weather().thrower()], [true, 0, null], said);
    await desk.play(SPECKS);
    assert.equal(await painted(at, 3 * SECOND), 0, `${said}: nothing before that window`);
    assert.deepEqual([count().throws, it.over, balls().length, weather().thrower()], [0, true, 0, null], said);
    await free(500);
  }
});

test('its ball is in the air as a window is put in front of either: it falls apart there, in front of whom nobody sees nothing goes on', async () => {
  for (const covered of ['clawd', 'chrome']) {
    await page(TWO);
    const it = await begins('clawd');
    await desk.until(() => flying().length, 10 * SECOND);
    await desk.play(4 * desk.every);
    const [ball] = flying(), at = cover(covered);
    await desk.play(2 * desk.every);
    assert.deepEqual([flying().length, props.has(ball)], [0, false], `${covered} covered`);
    await desk.play(SPECKS);
    assert.equal(await painted(at, 3 * SECOND), 0, `${covered} covered: nothing before that window`);
    assert.deepEqual([count(), it.over, weather().thrower()], [{ throws: 1, hits: 0, misses: 0 }, true, null], `${covered} covered`);
    await free(500);
  }
});

// ---------- what falls off a window ----------
test('a window with snow on it goes: whoever is below it is buried, but not when another one comes in that moment that covers the whole screen', async () => {
  const buried = () => [...props].some(o => o.kind === 'snowHeap'), covers = [0, 1600, 0, 900];
  for (const [what, windows, falls] of [['it is closed', [[], OTHER], true], ['it is switched off', null, true], ['one comes that covers all', [[], OTHER, covers], false]]) {
    await page({ bit: ['floor', 500] });
    assert.ok(desk.depth(500) > 1, 'snow lies above it');
    if (windows) desk.let(windows);
    else {
      desk.screen.surfaces = desk.screen.surfaces.filter(s => s.ownerId !== 'w0');
      desk.screen.occluders = desk.screen.occluders.map(w => w.id === 'w0' ? { ...w, walkable: false } : w);
    }
    let was = false;
    for (const end = desk.world.now + 3 * SECOND; desk.world.now < end;) { await desk.play(desk.every); was ||= buried(); }
    assert.equal(was, falls, what);
  }
});

// ---------- the ball for the person ----------
const ball = () => desk.ball();
// A pointer that comes to rest beside somebody gets one: it is held out, or lies beside their feet.
async function offered(id = 'clawd', more = {}) {
  await page({ [id]: ['w0:top', 500] }, { how: { again: [1e9, 1e9] }, host: { idle: () => 0 }, ...more });
  const { r, t, b } = desk.me(id).bbox;
  desk.mouse.to({ x: r + 60, y: (t + b) / 2 });
  let script = null;
  for (const end = desk.world.now + MINUTE; !script && desk.world.now < end;) { await desk.play(desk.every); script = weather().notice(desk.me(id)); }
  const it = does(id, script);
  await desk.until(() => ball()?.offer?.ready, 10 * SECOND);
  return it;
}
test('whoever holds one out to the person is covered: it is gone with its holder, and nothing of it bursts or comes down in front of that window', async () => {
  for (const id of ['clawd', 'snail']) {
    const it = await offered(id);
    await desk.play(SPECKS);
    const at = cover([id, { l: ball().x - 40, t: ball().y - 40, r: ball().x + 40, b: ball().y + 40 }]);
    await desk.play(desk.every);
    assert.equal(await painted(at, 3 * SECOND, () => assert.deepEqual([unseen(desk.me(id)), ball(), balls().length], [true, null, 0], id)), 0, `${id}: nothing before that window`);
    assert.deepEqual([it.over, weather().thrower()], [true, null], id);
    await free(500);
  }
});

// The person hit somebody, who throws one back.
async function thrownBack() {
  await page({ clawd: ['w0:top', 800] }, { windows: [[100, 1500, 500, 860]], how: { again: [1e9, 1e9] }, host: { idle: () => 1e4 }, every: 16 });
  await desk.aBall(); await desk.grab(); await desk.throwsAt('clawd');
  await desk.until(() => ball()?.from && ball().state === 'flying', 30 * SECOND);
}
test('one that somebody throws back to the person: its thrower and it are covered while it is in the air, and it is gone', async () => {
  await thrownBack();
  await desk.play(SPECKS);
  assert.deepEqual([ball().state, ball().behind], ['flying', []]);
  const at = cover(['clawd', { l: ball().x - 100, t: ball().y - 100, r: ball().x + 100, b: ball().y + 100 }]);
  await desk.play(2 * desk.every);
  assert.deepEqual([ball(), weather().thrower()], [null, null]);
  assert.equal(await painted(at, 2 * SECOND), 0);
  await free(500);
});
test('and covered while it makes that ball it throws none', async () => {
  await page({ clawd: ['w0:top', 800] }, { windows: [[100, 1500, 500, 860]], how: { again: [1e9, 1e9] }, host: { idle: () => 1e4 }, every: 16 });
  await desk.aBall(); await desk.grab(); await desk.throwsAt('clawd');
  await desk.until(() => balls().some(o => o.owner === desk.me('clawd')), 30 * SECOND);
  const at = cover('clawd');
  await desk.play(3 * desk.every);
  assert.deepEqual([balls().length, weather().thrower(), ball()?.from ?? null], [0, null, null]);
  await desk.play(SPECKS);
  assert.equal(await painted(at, 5 * SECOND, () => assert.equal(ball()?.from ?? null, null)), 0);
  await free(500);
});
test('one that somebody threw back, at the bottom of a screen whose windows reach down in front of that: where one of them is it isn\'t there to be taken', async () => {
  await thrownBack();
  desk.screen.floor = { z: -1 }; desk.let([]);
  await desk.until(() => ball().state === 'lying', 6 * SECOND); await desk.play(300);
  const { x, y } = ball();
  assert.ok(y > 800 && desk.boxes()?.length);
  desk.windows = []; desk.let([[x - 200, x + 200, 300, 900]]); await desk.play(100);
  assert.deepEqual([ball().state, desk.boxes() ?? []], ['lying', []]);
  desk.let([[x, x + 200, 300, 900]]); await desk.play(100);
  assert.ok(desk.boxes().length && desk.boxes().every(q => q.x + q.width <= x + 0.01), 'up to that window');
});
test('one that lies on an edge is covered with it, up to that window\'s side, can\'t be taken there, and is there again when that one goes', async () => {
  await thrownBack();
  desk.world.screen.floor = { z: 90 };
  await desk.until(() => ball().state === 'lying', 4 * SECOND); await desk.play(SPECKS);
  const { x, y, r } = ball(), box = { l: x - r * S, t: y - r * S, r: x + r * S, b: y + r * S }, its = (l, w) => ({ l: x + l, r: x + w, t: y - r * S, b: 495 });
  assert.ok(desk.boxes());
  const at = cover(box);
  assert.equal(await painted(at, SECOND), 0, 'nothing of it before that window');
  assert.deepEqual([ball()?.state, desk.boxes() ?? []], ['lying', []]);
  assert.ok(Math.abs(ball().x - x) < 0.01 && Math.abs(ball().y - y) <= 3 * S, 'it lies where it lay');
  // Half of it.
  desk.let([...desk.windows, [x, x + 200, 300, 700]]);
  assert.equal(await painted(its(4, r * S), 100), 0, 'cut off');
  assert.ok(await painted(its(-r * S, -4), 100) > 0, 'and the other half shows');
  uncover();
  assert.ok(await painted(box, 100) > 0);
  // It crumbles in its time, also where nobody sees it.
  const again = cover(box);
  assert.equal(await painted(again, SNOW_WEATHER.ball.lies.back + SECOND), 0);
  assert.equal(ball(), null);
});

test('its window closes behind that one: it falls behind it, until it is clear of that', async () => {
  await page({ clawd: ['w1:top', 1300] }, { lies: 4, every: 16 });
  await desk.aBall();
  const it = ball(), R = it.r * S, over = [it.x - 200, it.x + 200, 300, 700];
  desk.let([...desk.windows, over]); await desk.play(SPECKS);
  desk.let([[], OTHER, over]);
  const at = { l: over[0] + 7 * S, r: over[1] - 7 * S, t: over[2] + 2 * S, b: over[3] };
  assert.equal(await painted(at, 100), 0);
  await desk.until(() => it.state === 'flying', SECOND);
  while (it.y + R < at.b) assert.equal(await painted(at), 0, `at ${it.y}`);
  await desk.until(() => it.state === 'lying', SECOND);
  assert.deepEqual([it.behind, ball() === it], [[], true]);
});

// ---------- two of them ----------
const PAIR = { clawd: ['w0:top', 400], bit: ['w0:top', 620] };
let began = 0;                                             // (that snowfall)
async function pair(more = {}) {
  await page(PAIR, { lies: 5, how: { again: [1e9, 1e9] }, ...more });
  building.late = 0; only('small');
  desk.snows({ started: began = Date.now() - 3 * MINUTE, balls: false }); await desk.play(300); await desk.lie();
  for (const [id, [on, x]] of Object.entries(PAIR)) desk.world.place(id, on, x);
  await desk.play(50);
}
test('a fight: a window put in front of one of them ends it for both, no ball is left, and nobody waits for it to go on', async () => {
  for (const covered of ['clawd', 'bit']) for (const ms of [1500, 4000]) {
    await pair();
    const said = `${covered} after ${ms} ms`;
    assert.ok(weather().fights(desk.me('clawd'), desk.me('bit')), 'they can have one');
    await desk.play(ms);
    assert.ok(fighters(), `${said}: they fight`);
    const at = cover(covered);
    await desk.play(3 * desk.every);
    assert.deepEqual([fighters(), balls().length, weather().thrower()], [null, 0, null], said);
    await desk.play(SPECKS);
    assert.equal(await painted(at, 2 * SECOND), 0, said);
    await free(500);
  }
});

const men = () => weather().snowmen(), site = () => men().men.find(man => man.site);
test('two who build a snowman: a window put in front of one of them, or of it, ends it as when their window closes, and both go on with their life', async () => {
  for (const covered of ['clawd', 'bit']) for (const until of ['on its way', 'rolls', 'carries']) {
    await pair();
    const script = weather().builds(desk.me('clawd'), desk.me('bit'), 'any'), said = `${covered} as it ${until}`;
    assert.ok(script, `${said}: there is room for one`);
    does('clawd', script);
    await desk.until(() => site() && (until === 'on its way' || (until === 'rolls' ? site().site.rolling.some(one => one.x !== one.from) : site().site.rolling.some(one => one.held))), 30 * SECOND);
    await desk.play(200);
    const at = await coversAsItGoes(covered);
    await desk.play(4 * desk.every);
    assert.deepEqual([site(), weather().midst(desk.me('clawd')), weather().midst(desk.me('bit'))], [undefined, false, false], said);
    await free(2 * SECOND);
    assert.equal(await painted(at, SECOND), 0, said);
  }
});

test('one that plays by itself, with what only it does, too: it stops as soon as nothing of it can be seen', async () => {
  for (const id of ['clawd', 'cat', 'tux', 'capybara']) {
    await page({ [id]: ['w0:top', 500] }, { how: { again: [1e9, 1e9] } });
    const [[, , script]] = weather().things(desk.me(id)), it = does(id, script);
    await desk.play(900);
    assert.equal(it.over, false, `${id} plays`);
    const at = await coversAsItGoes(id, 12 * S);
    await desk.play(3 * desk.every);
    assert.deepEqual([it.over, [...props].filter(o => o.owner === desk.me(id)).length], [true, 0], id);
    await desk.play(SPECKS);
    assert.equal(await painted(at, SECOND), 0, id);
    await free(500);
  }
});
test('two that go up into the snow together: one is covered where it has got to, and the other doesn\'t wait there for it', async () => {
  await pair();
  for (const id of ['clawd', 'bit']) desk.world.place(id, 'floor', id === 'clawd' ? 30 : 60);
  for (let x = 2; x < 1600; x += S) weather().take(FLOOR, x, 99);
  const two = weather().things(desk.me('clawd')).at(-1);
  assert.equal(two[3], 2, 'something for two');
  does('clawd', two[2]);
  await desk.until(() => all().every(me => me.anchor && !me.moving && me.y < 600), 30 * SECOND);
  cover('bit');
  await free(SECOND);
  assert.equal(site(), undefined);
});
test('with everybody else behind a window it is on its own: it builds the snowman alone', async () => {
  await pair();
  desk.world.place('bit', 'w1:top', 1300);
  const [[, , script]] = weather().things(desk.me('clawd')); does('clawd', script); await desk.play(100);      // (it had its play for this snowfall)
  desk.runtime.commands.run(desk.me('clawd'), async () => {}); await desk.play(100);
  cover('bit', 6 * S); await desk.play(100);
  const its = weather().things(desk.me('clawd'));
  assert.equal(its.length, 1);
  does('clawd', its[0][2]);
  await desk.until(() => men().finished, MINUTE);
  assert.equal(unseen(desk.me('bit')), true);
});
test('the Snowman\'s own fight goes on behind a window, and nobody else waits for that; with one of the two in sight they do', async () => {
  await page({ snowman: ['w0:top', 300], bit: ['w0:top', 520], clawd: ['w0:top', 850], chrome: ['w1:top', 1180] });
  assert.ok(fight(desk.me('snowman'), desk.me('bit')));
  await desk.play(1500);
  cover('bit'); await desk.play(100);
  assert.deepEqual(fighters()?.map(me => me.design.id), ['snowman', 'bit']);
  assert.equal(weather().thrower(), desk.me('snowman'), 'he is there to be seen');
  cover(['bit', 'snowman']); await desk.play(100);
  assert.ok(fighters(), 'it goes on, as before the snow');
  assert.equal(weather().thrower(), null);
  Object.assign(throws, SOON);
  await begins('clawd');
});

// ---------- what somebody chose to see ----------
function asks(id, options) { const it = { answer: null }; desk.runtime.showMe.play(id, 'weather', options).then(answer => { it.answer = answer; }, error => { it.answer = error; }); return it; }
const PLAYED = { played: true, reason: null };
const bare = (windows = desk.windows) => { for (let x = 2; x < 1600; x += S) { for (const i of windows.keys()) desk.take(x, 99, i); weather().take(FLOOR, x, 99); } };
// They have come together, and wait for snow: what falls is taken away again until then.
async function waits(what, windows = [WINDOW, OTHER], frames = 5) {
  await page(PAIR, { windows, how: { again: [1e9, 1e9] } });
  building.late = 0; only('small');
  desk.snows({ started: Date.now() - 3 * MINUTE, balls: false }); await desk.play(300);
  const it = asks('clawd', { with: 'bit', what });
  let long = 0;
  for (const end = desk.world.now + 40 * SECOND; long < frames; await desk.play(desk.every)) {
    assert.ok(desk.world.now < end && !it.answer, `${what}: they wait`);
    bare(windows);
    long = all().every(me => me.anchor && !me.moving && me.pose.eyes === 'up') ? long + 1 : 0;
  }
  return it;
}
test('a chosen fight or snowman: a window is put in front of one or both of them before it begins, they come out from there, and have it where they can be seen', async () => {
  for (const what of ['fight', 'snowman']) for (const covered of [['clawd'], ['bit'], ['clawd', 'bit']]) {
    // (For one of them nearly as long as they wait for snow at all: where they come out they have as much time again.)
    const it = await waits(what, undefined, covered.length === 1 ? (SNOW_WEATHER.playing.settles - SECOND) / 32 : 5), said = `${what}, ${covered} covered`;
    cover(covered, 6 * S);
    await desk.play(desk.every);                         // (in a moment they are on their way out)
    assert.ok(covered.every(id => unseen(desk.me(id))), said);
    if (covered.length === 1) for (const end = desk.world.now + 3 * SECOND; desk.world.now < end; await desk.play(desk.every)) bare([...desk.windows, []]);
    await desk.lie();
    let begun = false, hid = false;
    await desk.until(() => { const on = what === 'fight' ? fighters() : site(); begun ||= !!on; if (on) hid ||= all().some(me => unseen(me)); return it.answer; }, 2 * MINUTE);
    assert.deepEqual([it.answer, begun, hid], [PLAYED, true, false], said);
    await free(2 * SECOND);
  }
});
test('one that is to show what it does in the snow is covered while it still waits for that: it comes out, and does it there', async () => {
  await page({ clawd: ['w0:top', 500] }, { how: { again: [1e9, 1e9] } });
  bare();
  const it = asks('clawd', {});
  for (let k = 0; k < 40; k++) { await desk.play(desk.every); bare(); }
  assert.equal(it.answer, null);
  cover('clawd', 6 * S);
  await desk.until(() => desk.me('clawd').moving, 5 * SECOND);      // (it doesn't wait there for snow that nobody sees)
  await desk.play(100); await desk.lie();
  let made = 0;
  await desk.until(() => { made += !unseen(desk.me('clawd')) && [...props].some(o => o.owner === desk.me('clawd')); return it.answer; }, MINUTE);
  assert.deepEqual([it.answer, made > 10, unseen(desk.me('clawd'))], [PLAYED, true, false]);
});
test('one that somebody wants to see play is covered in the middle of it: that is over, as if it was put somewhere else', async () => {
  await page({ clawd: ['w0:top', 500] }, { how: { again: [1e9, 1e9] } });
  const it = asks('clawd', {});
  await desk.until(() => balls().length, 20 * SECOND);
  cover('clawd'); await desk.play(200);
  assert.deepEqual([it.answer, balls().length], [PLAYED, 0]);
  await free(500);
});
test('and where there is no room for them beside that window, the answer says so', async () => {
  for (const what of ['fight', 'snowman']) {
    const it = await waits(what, [WINDOW]);
    desk.screen.floor = { z: -1 };                       // (the floor lies behind that window, too)
    desk.let([...desk.windows, [0, 1600, 0, 900]]);
    await desk.until(() => it.answer, SECOND);
    assert.deepEqual(it.answer, { played: false, reason: 'room' }, what);
  }
});

// ---------- in a ball ----------
const riding = () => ball()?.riders.some(one => one.since !== null);
// The person has a ball in the hand that they rubbed together, and somebody stands on the window, with another one in front of that. What it covers (without its rim, where flakes lie).
async function inFrontOf(id, window) {
  await page({ [id]: ['w0:top', 800] }, { windows: [[100, 1500, 500, 860]], how: { again: [1e9, 1e9] }, every: 16 });
  desk.world.place(id, 'floor', 60);
  await desk.aBall(); await desk.grab(); await desk.play(SPECKS);
  await desk.mouse.moves([{ x: desk.mouse.at.x, y: 180, ms: 160 }]);
  desk.world.place(id, 'w0:top', 800); await desk.play(100);
  desk.let([...desk.windows, window]); await desk.play(50);
  assert.deepEqual([desk.me(id).behind, unseen(desk.me(id))], [['w1'], false]);
  const [l, r, t, b] = window;
  return { l: l + 2 * S, r: r - 1, t: t + 2 * S, b };
}
test('somebody half behind a window is taken along by a big ball: it and who is in it are behind the same window, until all of both has been clear of that, and before everything from then on', async () => {
  for (const id of ['bit', 'fox']) {
    const at = await inFrontOf(id, [110, 800, 40, 700]), me = desk.me(id), was = new Set();
    await desk.throwsAt(id, { r: 16 });
    await desk.until(() => riding(), 6 * SECOND);
    let cut = 0;
    while (riding()) {
      cut = Math.max(cut, ball().behind.length ? await painted(at) : (await desk.play(desk.every), 0));
      if (!riding()) break;
      const { behind } = ball();
      was.add(behind.join());
      assert.deepEqual(me.behind, behind, `${id}: both behind the same`);
      if (!behind.length) assert.ok(ball().x - ball().r * S >= at.r, `${id}: clear of it`);
    }
    assert.deepEqual([[...was], cut], [['w1', ''], 0], id);
    await desk.until(() => me.idle, 10 * SECOND);
    assert.deepEqual([leftOn(me), me.carrier ?? null], [[], null], id);
  }
});
test('stuck in one, they are behind the windows in front of that edge with it, also behind one that comes only then; it falls in two there, unseen, and out they come', async () => {
  for (const covers of ['its upper half', 'all']) {
    const at = await inFrontOf('bit', [600, 1000, 40, 430]), me = desk.me('bit');
    const { x, bbox } = me;
    await desk.mouse.moves([{ x: x - 6, y: 180, ms: 300 }, { x: x - 6, y: bbox.t - 7 * S - 40, ms: 200 }]); await desk.play(160);
    ball().r = 7; desk.mouse.up();
    await desk.until(() => ball()?.state === 'stuck' && riding(), 5 * SECOND);
    let box = at;
    if (covers === 'all') { desk.let([...desk.windows, [500, 1100, 300, 700]]); box = { l: 508, r: 1092, t: 308, b: 700 }; await desk.play(SPECKS); }
    let most = 0, both = true;
    for (; riding(); both &&= !riding() || me.behind.join() === ball().behind.join()) most = Math.max(most, await painted(box));
    assert.deepEqual([most, both], [0, true], covers);
    // (The halves lie there for a moment.)
    assert.equal(await painted(box, SECOND), 0, `${covers}: the halves`);
    await desk.until(() => me.idle, 10 * SECOND);
    assert.deepEqual([leftOn(me), balls().length], [[], 0], covers);
  }
});

// ---------- what stands and lies there ----------
// A snowman on the window, and whoever built it on the one beside it.
async function stood() {
  await pair();
  does('clawd', weather().builds(desk.me('clawd'), desk.me('bit'), 'any'));
  await desk.until(() => men().finished && all().every(me => me.idle), MINUTE);
  Object.keys(PAIR).forEach((id, i) => desk.world.place(id, 'w1:top', 1160 + 100 * i));
  await desk.play(SECOND);
  const [man] = men().men, half = 5 * S, t = man.y + man.balls.at(-1).top * man.s;
  assert.deepEqual([men().men.length, man.shown], [1, true]);
  return { man, left: { l: man.x - half, r: man.x, t, b: man.y }, right: { l: man.x, r: man.x + half, t, b: man.y } };
}
test('a snowman is behind the windows in front of its edge as whoever stands there: half covered it is cut off there, wholly covered it is gone, and there again after that', async () => {
  const { man, left, right } = await stood(), shows = async box => (await painted(box, 100)) > 0;
  assert.deepEqual([await shows(left), await shows(right)], [true, true]);
  desk.let([...desk.windows, [man.x - 200, man.x, 300, 700]]); await desk.play(100);
  assert.deepEqual([await shows(left), await shows(right), man.shown], [false, true, true], 'half');
  desk.let([...desk.windows, [man.x - 200, man.x, 300, 700], [man.x - 100, man.x + 200, 350, 900]]); await desk.play(100);
  assert.deepEqual([await shows(left), await shows(right), man.shown], [false, false, false], 'by both');
  uncover(); await desk.play(100);
  assert.deepEqual([await shows(left), await shows(right), man.shown, men().men.length], [true, true, true, 1]);
  // One behind its own window is in front of nothing.
  desk.screen.occluders.unshift({ ...desk.screen.occluders.at(-1), id: 'under', l: man.x - 200, r: man.x + 200, t: 300, b: 700, z: 1 }); await desk.play(100);
  assert.deepEqual([await shows(left), await shows(right)], [true, true], 'behind');
});
test('its window closes behind one that is in front of it: it comes down behind that one, with its balls, its hat and its specks', async () => {
  for (const how of ['half', 'nearly all']) {
    const { man } = await stood();
    // (Those who are beside it are in front of all windows. What they are behind says nothing of it.)
    for (const [i, me] of all().entries()) desk.world.place(me.design.id, 'floor', man.x + 120 + 80 * i);
    const over = [man.x - 300, man.x + (how === 'half' ? 0 : 5 * S), 300, 900], at = { l: man.x - 200, r: man.x - 5 * S, t: over[2] + 2 * S, b: how === 'half' ? 800 : 900 };      // (lumps of snow that fall beside it are a few pixels wide)
    desk.let([...desk.windows, over]); await desk.play(SPECKS);
    assert.equal(man.shown, true, how);
    desk.let([[], OTHER, over]);
    await desk.until(() => !men().men.length, 5 * SECOND);
    let most = 0, flew = 0;
    while (men().air.length) { flew = Math.max(flew, men().air.length); most = Math.max(most, await painted(at)); }
    assert.ok(flew >= 3, how);
    assert.equal(Math.max(most, await painted(at, SECOND)), 0, how);
  }
});
test('a ball of the person\'s goes past in front of the window that covers a snowman, and hits what shows of it', async () => {
  for (const covers of ['its left half', 'all']) {
    const { man } = await stood();
    desk.every = 16; desk.snows({ started: began, balls: true }); await desk.play(200);
    await desk.aBall(); await desk.grab();
    const y = man.y - 22 * S;
    await desk.mouse.moves([{ x: man.x - 260, y: 120, ms: 200 }]);
    desk.let([...desk.windows, [man.x - 250, man.x + (covers === 'all' ? 60 : 0), 300, 700]]); await desk.play(200);
    await desk.mouse.moves([{ x: man.x - 260, y, ms: 200 }]); await desk.play(160);
    ball().r = 5;
    await desk.mouse.moves([{ x: man.x - 200, y, ms: 60 }]);
    desk.mouse.up();
    let x = 0;
    while (ball()?.state === 'flying' && ball().x < man.x + 200) { x = ball().x; await desk.play(1); }
    assert.equal(!!ball(), covers === 'all', `${covers}, last at ${x - man.x}`);
    assert.ok(x >= man.x - 8, `${covers}: not before it is past the window, ${x - man.x}`);
  }
});
test('"More snow now" while half an edge is covered: what is covered shows none, what isn\'t as much as ever, and what lay there before is there again after that', async () => {
  await page({ clawd: ['w1:top', 1300] }, { lies: null });
  const chosen = { started: Date.now() - MINUTE, balls: false };
  desk.snows(chosen); await desk.play(200);
  const was = desk.depth(500), beside = desk.depth(200);
  desk.let([...desk.windows, [300, 700, 300, 700]]); await desk.play(100);
  desk.snows({ ...chosen, more: 1 });
  for (let k = 0; k < 20; k++) { await desk.play(500); for (let x = 302; x < 700; x += 20) assert.equal(desk.depth(x), 0, `at ${x}`); }
  assert.ok(desk.depth(200) > beside + 1, 'more of it');
  uncover(); await desk.play(100);
  assert.ok(was > 0 && desk.depth(500) >= was - 0.1, `${desk.depth(500)}, before ${was}`);
});
test('its window closes, and what lay there falls: nothing of it where another window was in front of that edge', async () => {
  await page({ clawd: ['w1:top', 1300] }, { lies: 5 });
  const over = [300, 700, 300, 900], box = (l, r) => ({ l, r, t: 510, b: 800 });
  desk.let([...desk.windows, over]); await desk.play(SPECKS);
  desk.let([[], OTHER, over]);
  let before = 0, beside = 0;
  for (const end = desk.world.now + 2 * SECOND; desk.world.now < end;) { before = Math.max(before, await painted(box(318, 682))); beside = Math.max(beside, await painted(box(120, 270))); }
  assert.ok(beside > 0, 'it falls beside that window');
  assert.equal(before, 0);
});
test('the snow on whoever keeps still is behind the same windows as they are, and under them the snow they stand in', async () => {
  await page({ clawd: ['w0:top', 500] }, { how: { again: [1e9, 1e9] } });
  desk.snows({ started: Date.now(), balls: false });
  await desk.until(() => weather().cap(desk.me('clawd'))?.length > 3, 5 * MINUTE);
  const { l, r, t, b } = desk.me('clawd').bbox, x = (l + r) / 2, box = (from, to) => ({ l: from, r: to, t: t - 6 * S, b });
  assert.ok(await painted(box(l, x - 4), 200) > 0);
  desk.let([...desk.windows, [x - 200, x, 300, 700]]); await desk.play(SPECKS);
  assert.deepEqual([await painted(box(l, x - 4), 3 * SECOND), await painted(box(x + 4, r), 200) > 0], [0, true], 'half');
  const at = cover('clawd'); await desk.play(SPECKS);
  assert.equal(await painted(at, 3 * SECOND), 0, 'all of it');
});

// ---------- all of it ----------
// Five that live on the preview's two windows as they like, a quarter of an hour of snow, and a person who works there now and then. `half`: another window lies in front of the one and then of the other, a minute and a half each.
async function lives(seed, half) {
  await closes();
  desk = await previewDesk(['clawd', 'chrome', 'bit', 'cat', 'tux'], { seed, layered: true, floor: { y: 594, z: 90 }, start: start += 1e8 });
  const { screen, windows: { browser, writer } } = desk, { surfaces } = screen, since = desk.world.now, seen = new WeakSet(), n = { frames: 0, hidden: 0, throws: 0, both: 0, longest: 0 }, busy = new Map(), late = new Map();
  let turn = 0, fought = false, snows = 0, made = 0;
  await desk.lives(15 * MINUTE, () => {
    const t = desk.world.now - since;
    if (t >= snows * 7 * MINUTE) { snows++; desk.snows(); }
    if (half && t >= turn * 1.5 * MINUTE) {
      const { l, r, b } = [browser, writer][turn++ % 2], over = { id: 'over', l: l - 25, r: r + 25, t: 30, b: b + 30, z: 9 };
      screen.occluders = [browser, writer, over];
      screen.surfaces = [...surfaces, { id: 'over:top', ownerId: 'over', kind: 'edge', x1: over.l + 4, x2: over.r - 4, y: over.t, weight: 2 }];
    }
    n.frames++;
    for (const o of balls()) if (!seen.has(o)) { seen.add(o); n.throws++; }
    const fight = !!fighters(), men = weather()?.snowmen().finished ?? 0;
    if ((fight && !fought) || men > made) n.both++;
    fought = fight; made = men;
    for (const me of all()) {
      const hides = unseen(me) && !me.moving, frames = hides ? (late.get(me) ?? 0) + 1 : 0, run = busy.get(me);
      late.set(me, frames); n.hidden += hides;
      if (frames > 3) assert.deepEqual([balls().some(o => o.owner === me), !!weather()?.midst(me), !!fighters()?.includes(me)], [false, false, false], `${me.design.id} is covered, after ${t} ms: a ball, in the middle of something, in a fight`);
      if (run?.gen !== me.gen || me.idle || me.sleeping) busy.set(me, { gen: me.gen, t }); else n.longest = Math.max(n.longest, t - run.t);
    }
  });
  return { ...n, hidden: n.hidden / n.frames / 5 };
}
// (Seeds with which some would be in the middle of a fight, a throw or a snowman behind that window, if it didn't end there.)
for (const seed of ['c', 'd']) test(`with half of the screen covered those who can be seen do as much as ever, those who can't do nothing in the snow, and nobody is stuck: ${seed}`, async () => {
  const free = await lives(seed, false), half = await lives(seed, true), said = JSON.stringify({ free, half });
  assert.ok(half.hidden > 0.2 && free.hidden < 0.01, said);
  assert.ok(half.throws >= (1 - half.hidden) * free.throws * 0.7 && half.both >= 2, said);
  assert.ok(half.longest < 1.5 * MINUTE, said);
});
