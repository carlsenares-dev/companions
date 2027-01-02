// The snowball fight in the snow (engine/weather/fight.js): who wins and how often, what they do in it, for every kind of body, at the end of a window, and
// whatever ends it. In the real runtime with the real snow.
//   node --test --test-timeout=60000 tools/weather-fight.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { randomFrom } from '../preview/gallery/random.js';
import { wait } from '../engine/core.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { arrive, baseOf } from '../engine/travel.js';
import { airSpot } from '../engine/wander.js';
import { fightsBegun } from '../engine/abilities/snowballfight.js';
import { ability } from '../engine/abilities.js';
import { EMPTY } from '../engine/abilities/weapons.js';
import { drawFight, snowFight } from '../engine/weather/fight.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const SECOND = 1000, MINUTE = 60 * SECOND, S = 4, TOP = 520, { fight: own, building } = SNOW_WEATHER;
building.late = 0;                                       // (each snowfall has a time of its own for it: here they all have the same)
const WINDOW = [200, 1400, TOP], OTHER = [20, 180, 200, 400];
let desk = null, start = 1e10, spots = {}, place = 'w0:top';
const closes = async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

// ---------- the rules ----------
test('whatever is drawn: they throw in turns, at most six times, never miss three times in a row, and it is over when one was hit twice', () => {
  const number = randomFrom(11), N = 20000, sum = { hits: 0, throws: 0, first: 0, begins: 0, last: 0, quick: 0, cross: 0, high: 0 }, long = new Set();
  for (let k = 0; k < N; k++) {
    const { begins, throws, loser, lastWord } = drawFight(number), hits = [0, 0];
    let misses = 0;
    for (const [n, { by, goes }] of throws.entries()) {
      assert.equal(by, (begins + n) % 2);
      assert.ok(Math.max(...hits) < 2, 'it goes on after its end');
      if (goes === 'hit') { hits[1 - by]++; misses = 0; } else { assert.ok(goes === 'high' || goes === 'short'); misses++; if (misses === 2) assert.notEqual(goes, throws[n - 1].goes, 'the same miss twice'); }
      assert.ok(misses < 3, 'three misses in a row');
      sum.hits += goes === 'hit'; sum.high += goes === 'high'; sum.cross += throws[n].cross;
    }
    assert.ok(throws.length <= 6 && hits[loser] === 2 && hits[1 - loser] < 2, JSON.stringify(throws));
    assert.ok(!lastWord || throws.length <= 4);
    long.add(throws.length);
    sum.throws += throws.length; sum.first += loser !== begins; sum.begins += begins; sum.last += lastWord; sum.quick += throws.length <= 4;
  }
  const about = (what, share, is, by = 0.015) => assert.ok(Math.abs(share - is) < by, `${what}: ${share}`);
  about('hits', sum.hits / sum.throws, 0.62);
  about('whoever begins wins', sum.first / N, 0.61);
  about('who begins', sum.begins / N, 0.5);
  about('a last word', sum.last / N, 0.255);
  about('of the short ones', sum.last / sum.quick, 0.5);
  about('cross', sum.cross / sum.throws, 0.5);
  about('too high, of the misses', sum.high / (sum.throws - sum.hits), 0.5);
  assert.deepEqual([...long].sort(), [3, 4, 5, 6]);
  assert.deepEqual(drawFight(randomFrom(5)), drawFight(randomFrom(5)), 'the same numbers, the same fight');
});

// ---------- in the snow ----------
// A desktop where these stand on the first window (`on`: somewhere else) in some snow.
async function snowy(who, { at = [690, 910], windows = [WINDOW, OTHER], sizes = [], on = 'w0:top', long = 10 * SECOND, ...more } = {}) {
  await closes();
  place = on;
  desk = await snowballDesk(who, { windows, snow: false, lies: 5, start: start += 1e8, ...more });      // (enough for several fights in the same place)
  await desk.until(() => who.every(id => desk.me(id).idle));
  who.forEach((id, i) => { if (sizes[i]) desk.runtime.setCompanion(id, { size: sizes[i] }); });
  await desk.play(200);
  spots = Object.fromEntries(who.map((id, i) => [id, at[i]]));
  for (const id of who) desk.world.place(id, place, spots[id]);
  desk.snows({ balls: false });                             // (nobody goes off to make one for the person)
  await desk.until(() => hooks.weather);
  await desk.play(50);
  desk.world.pass(building.first + long);
  await desk.play(100);
  await desk.lie();
}
// A fight by what it is to be: the throws of the first and the second in turns.
const game = (begins, goes, lastWord = false) => {
  const throws = goes.map((what, n) => ({ by: (begins + n) % 2, goes: what, cross: n % 2 === 0 })), hits = [0, 0];
  for (const { by, goes } of throws) if (goes === 'hit') hits[1 - by]++;
  assert.ok(hits.includes(2) && Math.min(...hits) < 2);
  return { begins, throws, loser: hits.indexOf(2), lastWord };
};
const LONG = game(0, ['high', 'short', 'hit', 'hit', 'high', 'hit']), QUICK = game(1, ['hit', 'short', 'hit']), WORD = game(0, ['hit', 'high', 'hit'], true), WORDY = game(0, ['short', 'hit', 'high', 'hit'], true);
const things = () => [...props].filter(p => ['snowball', 'bigSnowball', 'snowHeap', 'specks'].includes(p.kind)).map(p => p.kind);
// They begin where they are to stand, once neither has anything else to do (each catches a flake for itself some time, and goes a few steps for it): { over: how long it took, or null }. What it does with the snow is kept in `account`, in the order it is done.
async function begins(pair, drawn) {
  await desk.until(() => pair.every(id => desk.me(id).idle), 20 * SECOND);
  for (const id of pair) if (desk.me(id).anchor?.ledge.id !== place || Math.abs(desk.me(id).x - spots[id]) > 1) desk.world.place(id, place, spots[id]);
  const [me, friend] = pair.map(desk.me), it = { over: null, account: [] }, from = desk.world.now, { take, put } = hooks.weather;
  hooks.weather.take = (ledge, x, units) => { const got = take(ledge, x, units); it.account.push({ took: got, on: ledge.id, x }); return got; };
  hooks.weather.put = (ledge, x, units) => { it.account.push({ put: units, on: ledge.id, x }); return put(ledge, x, units); };
  assert.ok(hooks.playWith(me, [friend], async gs => { try { await snowFight(...gs, drawn); } finally { it.over = desk.world.now - from; } }), pair.join());
  return it;
}
const sum = (account, key) => account.reduce((all, one) => all + (one[key] ?? 0), 0);
const near = (a, b) => Math.abs(a - b) < 1e-6;

const BODIES = [['clawd', 'bit'], ['ghost', 'snail'], ['docker', 'fox'], ['slonik', 'clippy'], ['jellyfish', 'cactus'], ['spark', 'zeus'], ['frog', 'cursor'], ['krampus', 'duck'], ['voxel', 'snowman'], ['bat', 'tux']];
BODIES.forEach((pair, k) => test(`every way a throw can go and both ends, in time, and all of its snow is back: ${pair.join(' and ')}`, async () => {
  const sizes = [[0, 0], [2, -2], [-2, 1]][k % 3];
  await snowy(pair, { sizes });
  const [a, b] = pair.map(desk.me);
  for (const [n, drawn] of [LONG, QUICK, WORD, WORDY].entries()) {
    await desk.lie();                                        // (the last one trod down what lay there)
    const why = `${pair}, ${sizes}, fight ${n}`, it = await begins(pair, drawn), at = [a.x, b.x], saw = new Set(), places = new Map();
    let hits = 0, big = 0;
    while (it.over === null) {
      for (const me of [a, b]) {
        // Down it goes only where one is too high (and at the end), up in the air it is never lost.
        if (me.sink > 0.25 && me.steady && drawn.throws.some(t => t.goes === 'high' && t.by === (me === a ? 1 : 0))) saw.add('ducks');
        if (me.sink > 1 || me.jump > 14 * me.s) saw.add(`lost: ${me.sink}, ${me.jump / me.s}`);
      }
      // No ball is anywhere else for a frame.
      for (const p of props) if (p.kind === 'snowball' || p.kind === 'bigSnowball') {
        const { x, y } = p.held ? p.held() : p, was = places.get(p);
        if (!p.held && p.kind === 'snowball' && Math.hypot(x - p.owner.x, y - p.owner.y) < 1) saw.add('lost: a ball in the air is at the feet of who threw it');
        if (was && Math.hypot(x - was.x, y - was.y) > 14 * p.owner.s) saw.add(`lost: a ball leaps from ${was.x}, ${was.y} to ${x}, ${y}`);
        places.set(p, { x, y });
      }
      const kinds = things();
      assert.ok(kinds.filter(kind => kind === 'snowball').length <= 2, why);
      hits = Math.max(hits, kinds.filter(kind => kind === 'specks').length);
      big = Math.max(big, ...[...props].filter(p => p.kind === 'bigSnowball').map(p => p.r));
      if (kinds.includes('snowHeap')) saw.add('buried');
      await desk.world.frame(16);
    }
    assert.ok(it.over < (drawn.lastWord ? 18 : 17) * SECOND, `${why} takes ${it.over} ms`);
    assert.ok(it.over > 7 * SECOND, `${why} takes only ${it.over} ms`);
    assert.deepEqual([saw.has('ducks'), saw.has('buried'), big >= own.big[0]], [drawn.throws.some(t => t.goes === 'high'), drawn.lastWord, drawn.lastWord], why);
    assert.deepEqual([...saw].filter(word => word.startsWith('lost')), [], why);
    // The snow of a hit is on whoever was hit, all the time.
    assert.equal(hits, new Set(drawn.throws.filter(t => t.goes === 'hit').map(t => t.by)).size, why);
    // Every ball is made of what lay there, a unit at most, and gives just that back, once.
    const took = it.account.filter(one => one.took !== undefined), put = it.account.filter(one => one.put !== undefined);
    assert.ok(took.length >= drawn.throws.length && took.every(one => one.took >= 0 && one.took <= 1), why);
    assert.ok(near(sum(took, 'took'), sum(put, 'put')) && put.length <= took.length, `${why}: ${sum(took, 'took')} taken, ${sum(put, 'put')} given back`);
    assert.ok(sum(took, 'took') >= drawn.throws.length - 1, `${why}: hardly any snow in them`);
    await desk.play(500);
    assert.deepEqual([things(), leftOn(a), leftOn(b)], [[], [], []], why);
    assert.deepEqual([a.x, b.x], at, `${why}: they stand where they stood`);
  }
}));

test('it begins by itself where two stand in the snow, for the Snowman too, who has his own game where none lies', async () => {
  await snowy(['snowman', 'clawd']);
  const him = desk.me('snowman'), other = desk.me('clawd'), { idle } = ability('snowballfight');
  // (His friend puts away what it carries for the game in the snow, and only there.)
  const plays = async () => {
    let what = 'nothing';
    desk.runtime.commands.run(him, async g => { him.idle = false; await idle(g); });
    for (const end = desk.world.now + 25 * SECOND; desk.world.now < end;) { await desk.world.frame(); if (other.pose.grip === EMPTY) what = 'snow'; else if (what === 'nothing' && !other.idle) what = 'his'; if (what !== 'nothing' && him.idle && other.idle) break; }
    await desk.play(400);
    return what;
  };
  assert.equal(await plays(), 'snow');
  // (Nobody is in it who doesn't play in the snow: that would be against its switch.)
  for (const id of ['clawd', 'snowman']) {
    desk.runtime.setCompanion(id, { does: { weather: false } });
    await desk.lie();                                        // (each game takes some of it and treads on the rest)
    assert.equal(await plays(), 'his', `not with ${id}`);
    desk.runtime.setCompanion(id, { does: { weather: true } });
  }
  await desk.lie();
  assert.equal(await plays(), 'snow');
  desk.choose({ kind: 'off' });
  await desk.play(500);
  assert.equal(await plays(), 'his');
});

// ---------- where a ball goes ----------
// Every frame of a fight, with the ball of a throw that is in the air just then (`big`: the one of the last word).
const watch = async (it, look) => { while (it.over === null) { look([...props].find(p => p.kind === 'snowball' && !p.held), [...props].find(p => p.kind === 'bigSnowball')); await desk.world.frame(16); } };
test('a hit is on the body of whoever it hits', async () => {
  for (const [pair, sizes] of [[['clawd', 'bit'], []], [['zeus', 'snail'], [2, -2]], [['docker', 'jellyfish'], [-2, 1]]]) {
    await snowy(pair, { sizes });
    const both = pair.map(desk.me), it = await begins(pair, game(0, ['hit', 'hit', 'hit'])), ends = [];
    let was = null;
    // (One that is still being made is in the hands of its owner.)
    await watch(it, ball => { if (was && ball !== was.ball) { ends.push(was); was = null; } if (ball && Math.abs(ball.x - ball.owner.x) > 12 * ball.owner.s) was = { ball, x: ball.x, y: ball.y }; });
    assert.equal(ends.length, 3, pair.join());
    for (const [n, { x, y }] of ends.entries()) {
      const { x: at, y: feet, shape, s } = both[1 - n % 2], half = (shape.bw / 2 + 4) * s;
      assert.ok(Math.abs(x - at) <= half && y <= feet && y >= feet - (shape.bh + shape.leg + 10) * s, `${pair}, throw ${n}: at ${(x - at) / s}, ${(feet - y) / s}`);
    }
  }
});
test('one that is too high flies in an arc over all of the other one, its tail and its legs, too, to either side', async () => {
  // (A huge one right beside a tiny one could throw straight over it.)
  for (const [who, other, sizes = [0, 0], apart = 220] of [['krampus', 'clawd', [2, -2], 110], ['zeus', 'clawd'], ['clawd', 'fox'], ['bit', 'ratatoskr'], ['bit', 'anansi'], ['clawd', 'ziggy']]) for (const begun of [0, 1]) {
    const pair = begun ? [other, who] : [who, other], why = `${pair}, ${begun}`;
    await snowy(pair, { sizes: begun ? [...sizes].reverse() : sizes, at: [690, 690 + apart] });
    const it = await begins(pair, game(begun, ['high', 'hit', 'hit', 'hit'])), over = desk.me(other), { l, r, t } = over.bbox, way = [];
    let first = null;
    await watch(it, ball => { first ??= ball; if (ball && ball === first) way.push([ball.x, ball.y]); });
    assert.ok(way.length > 20, why);
    const [[x1, y1]] = way, [x2, y2] = way.at(-1), dir = Math.sign(x2 - x1);
    assert.ok(dir > 0 ? x2 > r : x2 < l, `${why}: behind it`);
    for (const [x, y] of way) if (x > l && x < r && (x - over.x) * dir >= 0) assert.ok(y <= t, `${why}: ${(y - t) / over.s} of its pixels too low at ${(x - over.x) / over.s}`);
    const arc = Math.max(...way.map(([x, y]) => y1 + (y2 - y1) * (x - x1) / (x2 - x1) - y));
    assert.ok(arc >= (own.least - 0.5) * desk.me(who).s, `${why}: an arc of ${arc / desk.me(who).s}`);
  }
});
test('one that is too short lies on the snow as it is drawn, on the floor in front of a window lower than what lies there', async () => {
  await snowy(['clawd', 'bit'], { on: 'floor', windows: [[100, 1500, 300, 878]], at: [690, 910], long: 150 * SECOND });
  const it = await begins(['clawd', 'bit'], game(0, ['short', 'hit', 'hit', 'hit'])), ground = desk.me('clawd').y, { ledge } = desk.me('clawd').anchor;
  let lies = null;
  while (it.over === null) {
    const ball = [...props].find(p => p.kind === 'snowball' && p.held && Math.abs(p.x - p.owner.x) > 20 * S);
    if (ball && !lies) lies = { up: (ground - ball.held().y) / S, seen: hooks.weather.seenAt(ledge, ball.x), deep: hooks.weather.depthAt(ledge, ball.x) };
    await desk.world.frame(16);
  }
  assert.ok(lies && lies.deep > lies.seen, `deeper there than is drawn: ${JSON.stringify(lies)}`);
  assert.ok(lies.up <= 3 + 1e-6 && lies.up > 0.5, `${lies.up} units up`);
});
test('the last word is had on either side: away from the winner where there is room, else towards it', async () => {
  // [where they stand, who loses, on which side of the loser its ball is]
  for (const [at, loses, side] of [[[640, 760], 0, -1], [[640, 760], 1, 1], [[600, 900], 0, -1], [[600, 900], 1, 1], [[225, 560], 0, 1], [[1040, 1375], 1, -1]]) {
    const why = `${at}, ${loses ? 'the right' : 'the left'} one`;
    await snowy(['clawd', 'bit'], { at });
    const it = await begins(['clawd', 'bit'], game(1 - loses, ['hit', 'high', 'hit'], true)), me = desk.me(loses ? 'bit' : 'clawd'), sides = new Set();
    let biggest = 0;
    await watch(it, (_, big) => { if (big) { biggest = Math.max(biggest, big.r); assert.equal(big.owner, me, why); if (big.y >= me.y - 1 && big.r < own.big[0]) sides.add(Math.sign(big.x - me.x)); } });
    assert.ok(biggest >= own.big[0], `${why}: it has none`);
    assert.deepEqual([...sides], [side], why);
  }
});

// ---------- at the end of a window ----------
test('one that flies over whoever stands at the end of a window comes down on what is under it, and its snow lies there', async () => {
  await snowy(['clawd', 'fox'], { at: [1140, 1360] });
  const it = await begins(['clawd', 'fox'], game(0, ['high', 'hit', 'hit', 'hit'])), low = { y: 0 };
  while (it.over === null) { for (const p of props) if (p.kind === 'snowball' && !p.held && p.y > low.y) Object.assign(low, { x: p.x, y: p.y }); await desk.world.frame(16); }
  const [first, thrown] = it.account.filter((one, k) => k < 2), { floor, height } = desk.screen, ground = floor.y ?? height;
  assert.ok(first.took > 0.5 && first.on === 'w0:top');
  assert.deepEqual([thrown.put, thrown.on], [first.took, 'floor']);
  assert.ok(low.x > 1400 && Math.abs(low.y - ground) < 40, `it went down to ${low.y} at ${low.x}, the ground is at ${ground}`);
  // From the left end, too.
  await snowy(['clawd', 'fox'], { at: [460, 235] });
  const left = await begins(['clawd', 'fox'], game(0, ['high', 'hit', 'hit', 'hit']));
  await desk.until(() => left.over !== null, 20 * SECOND);
  assert.equal(left.account[1].on, 'floor');
  assert.ok(left.account[1].x < 200, `at ${left.account[1].x}`);
});
test('the last word is left out where there is no room for such a ball', async () => {
  await snowy(['zeus', 'fox'], { windows: [[200, 1400, 84], OTHER] });
  const it = await begins(['zeus', 'fox'], game(1, ['hit', 'short', 'hit'], true));
  let big = false;
  while (it.over === null) { big ||= things().includes('bigSnowball'); await desk.world.frame(16); }
  assert.equal(big, false);
  await desk.play(500);
  assert.deepEqual([leftOn(desk.me('zeus')), leftOn(desk.me('fox'))], [[], []]);
});
test('no column gives more than it had, however often they throw', async () => {
  await snowy(['clawd', 'bit']);
  const it = [];
  for (let k = 0; k < 8; k++) { const one = await begins(['clawd', 'bit'], k % 2 ? LONG : WORD); await desk.until(() => one.over !== null, 20 * SECOND); await desk.play(400); it.push(...one.account); }
  assert.ok(near(sum(it, 'took'), sum(it, 'put')));
  for (let x = 204; x < 1400; x += S) assert.ok(desk.depth(x) >= 0, `at ${x}`);
});

// ---------- cut short ----------
const middle = id => { const { l, r, t, b } = desk.me(id).bbox; return { x: (l + r) / 2, y: (t + b) / 2 }; };
const CUTS = {
  async 'picked up'(a, b) { desk.mouse.press(middle(b)); await desk.play(20); desk.mouse.to({ x: desk.mouse.at.x + 20, y: desk.mouse.at.y - 60 }); await desk.play(200); },
  async clicked(a) { desk.mouse.press(middle(a)); await desk.play(20); desk.mouse.up(); await desk.play(40); },
  async 'sent off'(a, b) { desk.runtime.setOnScreen(b, false); await desk.play(40); },
  async 'a duel'(a, b) { desk.runtime.commands.startDuel(desk.me(a), desk.me(b)); await desk.play(40); },
  async 'the window closed'() { desk.let([[], OTHER]); await desk.play(40); },
  async 'the snow off'() { desk.choose({ kind: 'off' }); await desk.play(40); },
  async 'put on the floor'(a, b) { desk.world.place(b, 'floor', 1500); await desk.play(40); },
};
const NAMES = Object.keys(CUTS);
[['clawd', 'bit'], ['ghost', 'snail'], ['docker', 'fox'], ['krampus', 'duck']].forEach((pair, k) => {
  for (const [name, drawn, long] of [['a long one', LONG, 16500], ['a last word', WORD, 15500]]) test(`cut short at many moments: ${name} of ${pair.join(' and ')}`, async () => {
    let n = 0;
    for (let ms = 150 + 60 * k; ms < long; n++, ms += 790) {
      const cut = NAMES[(n + k) % NAMES.length], why = `${cut} after ${ms} ms`;
      await snowy(pair);
      const it = await begins(pair, drawn);
      await desk.play(ms);
      if (it.over !== null) break;
      await CUTS[cut](...pair);
      assert.notEqual(it.over, null, `${why}: it goes on`);
      const thrown = () => things().filter(kind => kind !== 'specks');
      assert.deepEqual(thrown(), [], why);
      if (cut !== 'the snow off') assert.ok(near(sum(it.account, 'took'), sum(it.account, 'put')), `${why}: ${sum(it.account, 'took')} taken, ${sum(it.account, 'put')} given back`);
      desk.mouse.up();
      const there = () => pair.filter(id => desk.runtime.inspect.cast.includes(desk.me(id)) && !desk.me(id).atHome);
      // (Twice: the snow of the window that closed can come down on one of them a moment later, and it has to dig itself out.)
      for (let i = 0; i < 2; i++) {
        await desk.until(() => there().every(id => desk.me(id).idle && !desk.me(id).moving && (cut !== 'a duel' || !leftOn(desk.me(id)).length)), 90 * SECOND);
        if (cut !== 'a duel') await desk.play(400);
      }
      for (const id of there()) if (cut !== 'sent off' || id === pair[0]) assert.deepEqual(leftOn(desk.me(id)), [], `${why}: ${id}`);
      if (cut !== 'a duel') assert.deepEqual(things(), [], why);
    }
    assert.ok(n > 15, `cut short only ${n} times`);
  });
});

test('a window that is moved takes the whole fight along: they, their balls and where those come down', async () => {
  let moved = 0;
  for (const drawn of [LONG, WORD]) for (let ms = 300; ms < 16000; ms += 1130, moved++) {
    await snowy(['clawd', 'fox']);
    const it = await begins(['clawd', 'fox'], drawn);
    await desk.play(ms);
    if (it.over !== null) break;
    desk.let([[230, 1430, TOP - 40], OTHER]);
    const kept = it.account.length;
    await desk.play(32);
    // Nothing is where the window was: no ball lies under the new edge, and none far over it.
    while (it.over === null) {
      for (const p of props) if (p.kind === 'snowball' || p.kind === 'bigSnowball') { const { x, y } = p.held ? p.held() : p; assert.ok(y <= TOP - 40 + 1 && x > 230, `after ${ms} ms one at ${x}, ${y}`); }
      await desk.world.frame(16);
    }
    for (const { x, on } of it.account.slice(kept)) assert.ok(on === 'w0:top' && x > 230, `after ${ms} ms something at ${x} on ${on}`);
    assert.ok(near(sum(it.account, 'took'), sum(it.account, 'put')), `after ${ms} ms`);
    await desk.play(400);
    for (const id of ['clawd', 'fox']) assert.deepEqual(leftOn(desk.me(id)), [], `after ${ms} ms: ${id}`);
  }
  assert.ok(moved > 22, `moved only ${moved} times`);
});

test('a snowball of the person that hits one of them bursts on it, sticks, and the fight goes on', async () => {
  await snowy(['clawd', 'fox'], { host: { offers: undefined } });
  desk.choose({ balls: true });
  await desk.aBall();
  await desk.grab();
  const it = await begins(['clawd', 'fox'], LONG);
  await desk.throwsAt('fox');
  await desk.until(() => !desk.ball() || desk.ball().state !== 'flying', 5 * SECOND);
  assert.equal(it.over, null);
  assert.ok(things().includes('specks'), 'it is on nobody');
  await desk.until(() => it.over !== null, 20 * SECOND);
  assert.ok(it.over > 14 * SECOND, `it was over after ${it.over} ms`);
  await desk.play(3 * SECOND);
  for (const id of ['clawd', 'fox']) assert.deepEqual(leftOn(desk.me(id)), [], id);
});

// ---------- asked for by name (a Show me) ----------
// A desktop where it has snowed for a while, and these stand far from each other and from any snow: at either end of the bottom of the screen.
const APART = [60, 1540];
async function page(who, { at = APART, snowed = 3 * MINUTE, windows = [WINDOW, OTHER], ...more } = {}) {
  await closes();
  desk = await snowballDesk(who, { windows, snow: false, lies: null, start: start += 1e8, ...more });
  await desk.until(() => who.every(id => !desk.runtime.inspect.cast.includes(desk.me(id)) || desk.me(id).idle));
  who.forEach((id, i) => { if (at[i] !== undefined) desk.world.place(id, 'floor', at[i]); });
  desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - snowed, balls: false });
  await desk.play(100);
}
// { answer, frames }: the Show me's answer once it is there.
function asks(id, options) { const it = { answer: null }; desk.runtime.showMe.play(id, 'weather', options).then(answer => { it.answer = answer; }, error => { it.answer = error; }); return it; }
const answers = async (id, options, most) => { const it = asks(id, options); await desk.until(() => it.answer, most); return it.answer; };
const PLAYED = { played: true, reason: null }, no = reason => ({ played: false, reason });
const here = me => desk.runtime.inspect.cast.includes(me) && !me.atHome, isOn = me => (me.anchor && !me.moving ? baseOf(me.anchor).id : null);
// Whether both throw at each other, until it is over.
async function sees(it, ...pair) {
  const threw = new Set(), all = pair.map(desk.me), begun = fightsBegun();
  await desk.until(() => { if (fightsBegun() > begun) for (const p of props) if (p.kind === 'snowball' && all.includes(p.owner)) threw.add(p.owner.design.id); return it.answer; }, 60 * SECOND);
  return { fights: fightsBegun() - begun, threw: [...threw].sort() };
}

test('asked for a fight with a friend: from either end of the screen both go to the same snow and have it, whoever else is about, where the pointer is and however many there were', async () => {
  for (const [a, b] of [['clawd', 'bit'], ['ghost', 'snail'], ['docker', 'cat']]) {
    await page([a, b, 'duck', 'spark'], { at: [...APART, 500, 900] });
    for (const id of ['duck', 'spark']) desk.world.place(id, 'w0:top', id === 'duck' ? 500 : 900);
    desk.mouse.to({ x: 700, y: TOP - 40 });
    for (let turn = 0; turn < 2; turn++) {
      const it = asks(a, { with: b, what: 'fight' }), saw = await sees(it, a, b);
      assert.deepEqual([it.answer, saw], [PLAYED, { fights: 1, threw: [a, b].sort() }], `${a} and ${b}, ${turn}`);
      assert.deepEqual([a, b].map(desk.me).map(isOn), ['w0:top', 'w0:top']);
      await desk.play(300);
      assert.deepEqual([a, b].map(id => leftOn(desk.me(id))), [[], []]);
    }
  }
});

test('asked for a fight where there is only just room for two: somebody who stands in the middle steps aside, and the pointer there keeps nobody away', async () => {
  await page(['clawd', 'bit', 'duck'], { windows: [[500, 820, TOP]] });
  desk.world.place('duck', 'w0:top', 660);
  desk.mouse.to({ x: 660, y: TOP - 30 });
  const it = asks('clawd', { with: 'bit', what: 'fight' }), { fights, threw } = await sees(it, 'clawd', 'bit');
  assert.deepEqual([it.answer, fights, threw], [PLAYED, 1, ['bit', 'clawd']]);
  assert.notEqual(isOn(desk.me('duck')), 'w0:top');
});

test('asked for a fight, one that has a way of its own with snow has a fight all the same; without a friend it is with the nearest one that may', async () => {
  await page(['cat', 'bit', 'clawd', 'duck'], { at: [60, 1540, 1200, 300] });
  desk.runtime.setCompanion('duck', { activity: 'still' });
  for (const what of ['fight', 'fight']) {
    // (Up on the window: behind it, on the bottom of the screen, nobody stays. The second time from the same places.)
    await desk.until(() => ['cat', 'bit', 'clawd', 'duck'].every(id => desk.me(id).idle), 30 * SECOND);
    desk.world.place('cat', 'floor', 60); desk.world.place('bit', 'floor', 1540); desk.world.place('clawd', 'w0:top', 900); desk.world.place('duck', 'w0:top', 300);
    const it = asks('cat', { what }), { fights, threw } = await sees(it, 'cat', 'clawd');
    assert.deepEqual([it.answer, fights, threw], [PLAYED, 1, ['cat', 'clawd']]);
  }
});

test('asked for a fight, both come from wherever they are: asleep, at home, on their way through the air, up in it, or not on the screen, to which they never belong then', async () => {
  const HOME = { x: 1480, doorX: 1530, scale: 3 }, show = (id, key) => { desk.runtime.showMe.run(id, key); };
  const FROM = {
    asleep: async id => { show(id, 'nap'); await desk.until(() => desk.me(id).sleeping); },
    'at home': async id => { show(id, 'home'); await desk.until(() => desk.me(id).atHome && desk.me(id).idle); },
    'on its way': async id => { show(id, 'far'); await desk.until(() => desk.me(id).moving && desk.me(id).y < 700); },
    'up in the air': async id => { arrive(desk.me(id), airSpot(desk.me(id), desk.me(id).x, 300)); await desk.play(100); },
    'off the screen': async id => { desk.runtime.setOnScreen(id, false); await desk.play(100); },
  };
  for (const [from, goes] of Object.entries(FROM)) for (const who of [['ghost'], ['bee'], ['ghost', 'bee']]) {
    await page(['ghost', 'bee', 'clawd'], { at: [60, 1300, 800], home: HOME });
    for (const id of who) await goes(id);
    const members = desk.runtime.getOptions().companions, it = asks('ghost', { with: 'bee', what: 'fight' }), { fights } = await sees(it, 'ghost', 'bee'), why = `${who}: ${from}`;
    assert.deepEqual([it.answer, fights], [PLAYED, 1], why);
    assert.deepEqual(desk.runtime.getOptions().companions, members, why);
    if (from !== 'off the screen') continue;
    await desk.until(() => who.every(id => !desk.runtime.inspect.cast.includes(desk.me(id))), 60 * SECOND);
  }
});

test('asked for a fight that can\'t be: nothing else is done instead, and the answer says why', async () => {
  const fight = { with: 'bit', what: 'fight' };
  // Who can't be the friend.
  await page(['clawd', 'bit']);
  const begun = fightsBegun();
  for (const [why, options] of [['itself', { with: 'clawd' }], ['nobody we know', { with: 'nobody' }], ['on another screen', { with: 'bit', elsewhere: ['bit'] }]]) assert.deepEqual(await answers('clawd', { what: 'fight', ...options }, SECOND), no('partner'), why);
  desk.runtime.setCompanion('bit', { activity: 'still' });
  assert.deepEqual(await answers('clawd', fight, SECOND), no('partner'), 'it keeps still');
  assert.deepEqual(await answers('clawd', { what: 'fight' }, 20 * SECOND), no('partner'), 'nobody else is there');
  desk.runtime.setCompanion('bit', { activity: null });
  desk.runtime.setOnScreen('bit', false);
  assert.deepEqual(await answers('clawd', { what: 'fight' }, 20 * SECOND), no('partner'), 'nobody is there');
  // (It only visits, for somebody else.)
  let visited = null;
  desk.runtime.showMe.run('bit', 'poppixel').then(did => { visited = did; });
  await desk.until(() => desk.runtime.inspect.cast.includes(desk.me('bit')));
  assert.deepEqual(await answers('clawd', fight, SECOND), no('partner'), 'it only visits');
  assert.equal(desk.me('clawd').moving, false);
  await desk.until(() => visited !== null, 60 * SECOND);
  assert.ok(visited, 'and goes on with that');
  // No edge is long enough for it, and those catch all that would come down at the bottom of the screen.
  await page(['clawd', 'bit'], { windows: Array.from({ length: 20 }, (_, i) => [80 * i, 80 * (i + 1), TOP + 40 * (i % 2)]) });
  assert.deepEqual(await answers('clawd', fight, 5 * SECOND), no('room'));
  assert.equal(fightsBegun(), begun);
  // What nobody knows.
  for (const [key, what] of [['weather', 'dance'], ['weather', ''], ['weather', 'constructor'], ['nap', 'fight']]) await assert.rejects(desk.runtime.showMe.play('clawd', key, { what }), /Unknown play/, `${key}, ${what}`);
  await assert.rejects(desk.runtime.showMe.run('clawd', 'weather', { what: 'dance' }), /Unknown play/);
});

test('asked for a fight as it only begins to snow, or with the weather off: they wait for the first of it where they stand, and have it in that', async () => {
  for (const off of [false, true]) {
    await page(['clawd', 'bit'], { snowed: 0 });
    if (off) { desk.choose({ kind: 'off' }); await desk.play(SECOND); }
    const it = asks('clawd', { with: 'bit', what: 'fight' }), { fights, threw } = await sees(it, 'clawd', 'bit');
    assert.deepEqual([it.answer, fights, threw], [PLAYED, 1, ['bit', 'clawd']], `off: ${off}`);
    assert.equal(desk.runtime.getOptions().weather.kind, off ? 'off' : 'snow');
  }
});

// (Deep enough to stand in is less than what can be seen, and only of that a ball is made: with hands in the middle, without beside the feet, on the friend's side.)
for (const pair of [['clawd', 'bit'], ['ghost', 'snail'], ['bee', 'cat']]) test(`asked for a fight before any snow lies, ${pair.join(' and ')} have one every time, wherever they stand and whenever they begin`, async () => {
  const without = [];
  for (let k = 0; k < 8; k++) {
    const x = 260 + 70 * k, off = k % 2 === 0;
    await page(pair, { snowed: 0, seed: `asked ${k}` });
    if (off) { desk.choose({ kind: 'off' }); await desk.play(SECOND); }
    pair.forEach((id, i) => desk.world.place(id, k % 3 === 2 ? 'floor' : 'w0:top', x + i * (120 + 23 * (k % 5))));
    const it = asks(pair[0], { with: pair[1], what: 'fight' }), { fights, threw } = await sees(it, ...pair);
    if (!it.answer.played || fights !== 1 || threw.length !== 2) without.push(`${k}, from ${x}${off ? ', weather off' : ''}: ${JSON.stringify(it.answer)}, ${fights}, ${threw}`);
  }
  assert.deepEqual(without, []);
});

test('while two wait for snow more of it comes down on both at once, and on one that went somewhere else where it is then', async () => {
  const LEDGE = { id: 'w0:top', ownerId: 'w0', geom: () => desk.world.screen.surfaces[0] }, deepAt = x => hooks.weather?.depthAt?.(LEDGE, x) ?? 0, { deep } = SNOW_WEATHER.playing;
  for (let k = 0; k < 4; k++) {
    await page(['clawd', 'bit'], { snowed: 0, seed: `both ${k}` });
    ['clawd', 'bit'].forEach((id, i) => desk.world.place(id, 'w0:top', 500 + 200 * i + 60 * k));
    const it = asks('clawd', { with: 'bit', what: 'fight' }), lies = () => ['clawd', 'bit'].map(id => deepAt(desk.me(id).x));
    await desk.until(() => lies().some(units => units >= deep), 14 * SECOND);
    assert.ok(Math.min(...lies()) > deep / 3, `${k}: ${lies()}`);
    await desk.until(() => it.answer, 60 * SECOND);
    assert.deepEqual(it.answer, PLAYED);
  }
  await page(['clawd'], { snowed: 0 });
  const me = desk.me('clawd');
  desk.world.place('clawd', 'w0:top', 500);
  let over = false;
  desk.runtime.commands.run(me, async g => {
    for (const x of [500, 1000]) { desk.world.place('clawd', 'w0:top', x); for (let t = 0; t < 6 * SECOND; t += 200) { hooks.weather.snowsOn(g); await wait(200, g); } }
    over = true;
  });
  await desk.until(() => over, 20 * SECOND);
  assert.ok(deepAt(1000) >= deep && deepAt(500) >= deep / 2, `${deepAt(500)}, ${deepAt(1000)}`);
});

// Until when they are at what: on their way; there, just before; with the first ball in a hand; with one in the air; as one of them was hit.
const MOMENTS = {
  'on their way': () => ['clawd', 'bit'].some(id => desk.me(id).moving), 'one is there already': () => ['clawd', 'bit'].filter(id => isOn(desk.me(id)) === 'w0:top').length === 1,
  'the first ball is made': () => [...props].some(p => p.kind === 'snowball' && p.held), 'one flies': () => [...props].some(p => p.kind === 'snowball' && !p.held), 'one was hit': () => [...props].some(p => p.kind === 'specks'),
};
const middleOf = id => { const { l, r, t, b } = desk.me(id).bbox; return { x: (l + r) / 2, y: (t + b) / 2 }; };
const ENDS = {
  async 'picked up'() { desk.mouse.press(middleOf('bit')); await desk.play(20); desk.mouse.to({ x: desk.mouse.at.x + 20, y: desk.mouse.at.y - 60 }); await desk.play(100); desk.mouse.up(); },
  async 'the friend goes off'() { desk.runtime.setOnScreen('bit', false); await desk.play(40); },
  async 'the window is closed'() { desk.let([[], OTHER]); await desk.play(40); },
  async 'the weather is switched off'() { desk.choose({ kind: 'off' }); await desk.play(40); },      // (it snows on for as long as the Show me lasts)
  async 'another Show me'() { asks('bit', { what: 'snowman' }); await desk.play(40); },
};
for (const [moment, isThere] of Object.entries(MOMENTS)) test(`asked for a fight, ended in the middle by whatever may: ${moment}`, async () => {
  for (const [why, ends] of Object.entries(ENDS)) {
    await page(['clawd', 'bit']);
    const before = fightsBegun(), it = asks('clawd', { with: 'bit', what: 'fight' });
    await desk.until(isThere, 30 * SECOND);
    const begun = fightsBegun() > before;
    await ends();
    await desk.until(() => it.answer, 60 * SECOND);
    // (Where they were only on their way and the window goes, or the snow, they may find another place, or none.)
    if (why === 'another Show me') assert.deepEqual(it.answer, no('replaced'), why);
    else if (begun || why === 'the weather is switched off') assert.deepEqual(it.answer, PLAYED, why);
    else assert.ok(!it.answer.played && ['nothing', 'room', 'partner'].includes(it.answer.reason), `${why}: ${JSON.stringify(it.answer)}`);
    // (At rest for a while: who is left behind a window goes on from there first.)
    let since = null;
    await desk.until(() => { since = ['clawd', 'bit'].map(desk.me).filter(here).every(me => me.idle) ? since ?? desk.world.now : null; return since !== null && desk.world.now - since >= 300; }, 60 * SECOND);
    for (const me of ['clawd', 'bit'].map(desk.me).filter(here)) assert.deepEqual([leftOn(me), me.pose.armL, me.pose.armR, things()], [[], 'side', 'side', []], `${why}: ${me.design.id}`);
  }
  // The runtime goes.
  await page(['clawd', 'bit']);
  const it = asks('clawd', { with: 'bit', what: 'fight' });
  await desk.until(isThere, 30 * SECOND);
  const { world } = desk;
  await closes();
  assert.ok(it.answer, 'it answers'); assert.deepEqual(world.errors, []);
});

test('with a friend named and nothing else, whatever a friend is needed for is done with that one, wherever it is', async () => {
  const did = { fight: 0, snowman: 0 };
  for (let k = 0; k < 6; k++) {
    await page(['clawd', 'bit', 'duck'], { seed: `named ${k}`, at: [60, 1540] });
    desk.world.place('clawd', 'w0:top', 700); desk.world.place('duck', 'w0:top', 900);
    const it = asks('clawd', { with: 'bit' }), { fights, threw } = await sees(it, 'clawd', 'bit', 'duck'), [man] = hooks.weather.snowmen().men;
    assert.deepEqual(it.answer, PLAYED);
    assert.ok(fights ? threw.join() === 'bit,clawd' && !man : man.who.map(me => me.design.id).sort().join() === 'bit,clawd', `${k}: ${fights}, ${threw}`);
    did[fights ? 'fight' : 'snowman']++;
  }
  assert.ok(did.fight && did.snowman, JSON.stringify(did));
});

test('without a friend and without a name it is as it always was: the menu offers nobody for it, and what is asked for goes nowhere near all this', async () => {
  await page(['clawd', 'bit'], { at: [800, 1000] });
  const { showMe } = desk.runtime, { weather } = hooks, { plays } = weather;
  assert.deepEqual([showMe.list('clawd').filter(({ key }) => key === 'weather'), showMe.partners('clawd', 'weather'), showMe.partner('clawd', 'weather')], [[{ key: 'weather', action: 'weather' }], [], null]);
  weather.plays = () => assert.fail('nobody asked for that');
  for (const options of [undefined, {}, { with: null, what: null }, { with: undefined }]) assert.deepEqual(await answers('clawd', options), PLAYED);
  weather.plays = plays;
});
