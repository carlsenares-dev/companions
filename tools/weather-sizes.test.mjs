// The three sizes of snowmen that companions build (engine/weather/building.js, manlook.js): a big one of three balls, a small one of two and a tiny one of two little balls. Which one it is, who can build it, how, what it wears and how it melts,
// in the real runtime with the real snow. (What holds for each of them is in weather-man.test.mjs.)
//   node --test tools/weather-sizes.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { stackDesk } from './lib/stack-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';
import { hooks } from '../engine/hooks.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';
import { inTurn } from '../engine/weather/building.js';
import { DRESS, PIECES, STAGES, ballsOf, dressFor, dressOf, heightOf, manSquares, partSquares } from '../engine/weather/manlook.js';

const SECOND = 1000, MINUTE = 60 * SECOND, S = 4, TOP = 520, { building } = SNOW_WEATHER, SIZES = Object.keys(building.sizes);
building.late = 0;
const WINDOW = [200, 1400, TOP], OTHER = [20, 180, 200, 400];
let desk = null, start = 7e10;
const closes = async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; only(); assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

// These stand on the first window, and enough snow lies there. `size`: only such ones are built, or by chance any.
async function snowy(who, { at = [690, 910], windows = [WINDOW, OTHER], size = null, snowed = building.first + 10 * SECOND, ...more } = {}) {
  await closes();
  only(...(size ? [size] : []));
  desk = await snowballDesk(who, { windows, snow: false, start: start += 1e8, ...more });
  await desk.until(() => who.every(id => desk.me(id).idle));
  who.forEach((id, i) => desk.world.place(id, 'w0:top', who.length > 1 ? at[i] : 800));
  desk.snows();
  await desk.until(() => hooks.weather);
  await desk.play(50); desk.world.pass(snowed); await desk.play(100);
  await desk.lie();
}
const men = () => hooks.weather.snowmen(), man = () => men().men.at(-1);
const plan = (who, asked = 'any') => hooks.weather.builds(desk.me(who[0]), who[1] ? desk.me(who[1]) : null, asked);
function begins(who, asked) {
  const script = plan(who, asked);
  assert.ok(script, `${who.join(' and ')} can build one`);
  desk.runtime.commands.run(desk.me(who[0]), async g => { await script(g); });
}
const free = who => who.every(id => desk.me(id).idle);
// One is built, looked at in every frame.
async function builds(who, each = () => {}, asked = 'any') {
  const was = men().finished, from = desk.world.now;
  begins(who, asked);
  await desk.until(() => men().men.some(one => one.site));
  const it = man();
  while (it.site) { each(it); await desk.world.frame(); assert.ok(desk.world.now - from < 60 * SECOND); }
  assert.equal(men().finished, was + 1);
  const took = desk.world.now - from;
  await desk.until(() => free(who), 10 * SECOND); await desk.play(300);
  return { it, took };
}
const whole = it => it.site === null && it.balls.length === ballsOf(it.look).length && dressOf(it.look).every(part => it.has.has(part));
const span = squares => { const cs = squares.map(([c]) => c), rs = squares.map(([, r]) => r); return { wide: Math.max(...cs) - Math.min(...cs) + 1, high: -Math.min(...rs) }; };

// ---------- which one ----------
test('big ones come most often, then tiny ones, then small ones; the first one, too; and never two of a size one after the other', () => {
  const { sizes } = building, N = 60000, count = {}, first = {};
  let last = null;
  for (let k = 0; k < N; k++) {
    const order = inTurn(sizes, last, () => Math.random());
    assert.ok(order.length === (last ? 2 : 3) && !order.includes(last), `${order} after ${last}`);
    [last] = order;
    count[last] = (count[last] ?? 0) + 1 / N;
    const [one] = inTurn(sizes, null, () => Math.random());
    first[one] = (first[one] ?? 0) + 1 / N;
  }
  for (const [name, { often }] of Object.entries(sizes)) for (const n of [count[name], first[name]]) assert.ok(Math.abs(n - often) < 0.012, `${name}: ${n} of all`);
  // (The next one is known as long as the same is drawn; and where only one is to be had, it is that.)
  assert.deepEqual(inTurn(sizes, null, k => [0.3, 0.9, 0.5][k]), inTurn(sizes, null, k => [0.3, 0.9, 0.5][k]));
  assert.deepEqual(inTurn({ big: { often: 0 }, small: { often: 0 }, tiny: { often: 1 } }, 'tiny', () => 0.5), ['tiny']);
});

// The snow is taken away with all that stands in it, and comes again.
async function another() {
  desk.choose({ kind: 'off' }); await desk.play(12 * SECOND);
  desk.world.pass(building.again + SECOND); desk.snows(); await desk.play(100); desk.world.pass(building.first + 10 * SECOND); await desk.play(100); await desk.lie();
  desk.world.place('clawd', 'w0:top', 690); desk.world.place('bit', 'w0:top', 910); await desk.play(100);
}
test('on a page each next one is of another size, and one that somebody wants to see comes even where only that one fits', async () => {
  await snowy(['clawd', 'bit']);
  const seen = [];
  for (let k = 0; k < 4; k++) {
    seen.push((await builds(['clawd', 'bit'])).it.look.size);
    if (k) assert.notEqual(seen[k], seen[k - 1], seen.join());
    await another();
  }
  // No room for another size than the one there was: by themselves they build none, but do when they are asked.
  only('tiny'); await builds(['clawd', 'bit']); only();
  const { sizes } = building, high = [sizes.big.high, sizes.small.high];
  try {
    sizes.big.high = sizes.small.high = 1000;
    await another();
    assert.equal(plan(['clawd', 'bit'], false), null);
    assert.ok(plan(['clawd', 'bit'], true));
    [sizes.big.high] = high;
    assert.ok(plan(['clawd', 'bit'], false), 'a big one');
  } finally { [sizes.big.high, sizes.small.high] = high; }
});

test('somebody who chose to play gets one that is done quickly, a Show me also a big one that one builds alone', async () => {
  await snowy(['bit'], { size: 'big' });
  assert.deepEqual([!!plan(['bit'], true), !!plan(['bit'], 'any'), !!plan(['bit'], false)], [false, true, true]);
  for (const size of ['small', 'tiny']) { await snowy(['bit'], { size }); assert.ok(plan(['bit'], true), size); }
  // (Two of them take no longer for any.)
  for (const size of SIZES) { await snowy(['clawd', 'bit'], { size }); assert.ok(plan(['clawd', 'bit'], true), size); }
  // The Show me itself (half of the time it is something else).
  let shown = 0;
  for (let k = 0; k < 12 && !shown; k++) {
    await snowy(['bit'], { size: 'big', seed: `alone ${k}` });
    desk.runtime.showMe.run('bit', 'weather');
    await desk.play(2500);
    shown += men().claimed;
  }
  assert.deepEqual([shown, man()?.look.size], [1, 'big']);
});

// ---------- each of them ----------
for (const who of [['clawd', 'chrome'], ['ghost', 'fox'], ['zeus', 'snail'], ['bit'], ['dog'], ['jellyfish']]) test(`${who.join(' and ')} build${who.length > 1 ? '' : 's'} one of each size: whole, as large as it is said to be, and are themselves again`, async () => {
  for (const size of SIZES) {
    await snowy(who, { size });
    const { it, took } = await builds(who), { wide, high } = span(manSquares(it.look, 0)), balls = size === 'big' ? 3 : 2;
    assert.ok(whole(it) && it.look.size === size && it.balls.length === balls, size);
    assert.ok(size === 'tiny' ? wide <= 12 && high >= 7 && high <= 9 : high >= 15, `${size}: ${wide} by ${high}`);
    assert.ok(took > 7 * SECOND && took < (size === 'big' ? who.length > 1 ? 19 : 24 : 17) * SECOND, `${size}: ${took} ms`);
    for (const id of who) {
      const me = desk.me(id);
      assert.deepEqual([leftOn(me), me.pose.armL, me.pose.armR, me.pose.eyes], [[], 'side', 'side', 'center'], `${size}: ${id}`);
      assert.ok((me.x - it.x) * (id === who[0] && who.length > 1 ? -1 : 1) > 0 || who.length < 2, `${size}: ${id} is on the wrong side`);
      assert.deepEqual([me.target.bh, me.target.bw], [me.shapes.normal.bh, me.shapes.normal.bw], `${size}: ${id} still bows`);
    }
  }
});

test('two make a tiny one together: a ball each, the one takes the head up in its hands and sets it on, and both bow down to it and dress it by turns', async () => {
  await snowy(['zeus', 'chrome'], { size: 'tiny' });
  const seen = [], see = word => { if (!seen.includes(word)) seen.push(word); }, brings = new Map(), rolled = new Map(), [a, b] = ['zeus', 'chrome'].map(desk.me);
  let bowed = 0, overhead = -Infinity;
  const { it } = await builds(['zeus', 'chrome'], it => {
    for (const one of it.site.rolling) {
      see(`${one.held ? 'holds' : 'rolls'} ${one.i}`);
      if (one.front && !rolled.has(one.i)) rolled.set(one.i, Math.sign(one.x - it.x));
      if (one.held) overhead = Math.max(overhead, ...[a, b].map(me => (me.y - (me.shape.bh + me.shape.leg) * me.s) - one.y - one.tall / 2 * it.s));
    }
    if (it.n) see(`${it.n} there`);
    for (const { part, x } of it.site.things) { see(part); if (!brings.has(part)) brings.set(part, Math.sign(x - it.x)); }
    if (it.n === 2 && it.site.things.length && [a, b].every(me => me.target.bh === me.shapes.normal.bh - 2)) bowed++;
  });
  const wears = it.look.hat ? 'hat' : 'scarf';
  assert.deepEqual(seen, ['rolls 0', 'rolls 1', '1 there', 'holds 1', '2 there', 'coal', 'carrot', wears]);
  assert.equal(rolled.get(0), -rolled.get(1), 'both balls come from one side');
  assert.equal(brings.get('coal'), -brings.get('carrot'), 'one of them does it all');
  assert.ok(overhead < 0, 'its head is over somebody\'s head');
  assert.ok(bowed > 30, `${bowed} frames`);
});

test('one alone gets the last ball of a big one up with the second go: it slips down from before it, and isn\'t dropped', async () => {
  for (const id of ['bit', 'fox', 'zeus']) {
    await snowy([id], { size: 'big' });
    const heights = [], order = [];
    let lay = 0;
    await builds([id], it => {
      const one = it.site.rolling.find(ball => ball.held), last = it.site.rolling.find(ball => ball.i === 2), low = last && (it.y - last.y - last.tall / 2 * it.s) / it.s;
      if (one && !order.includes(one.i)) order.push(one.i);
      if (one?.i === 2) heights.push(low); else if (last) lay = low;
    });
    assert.deepEqual(order, [1, 2], id);
    // Up, down again by most of that, and then up for good.
    const top = heights.findIndex((h, k) => k > 3 && h < heights[k - 1] - 0.05), low = heights.findIndex((h, k) => k > top && h < 0.35 * heights[top - 1]);
    assert.ok(top > 0 && heights[top - 1] >= 1.8 && low > top, `${id}: ${heights.slice(0, 60).map(h => h.toFixed(1))}`);
    assert.ok(Math.min(...heights.slice(low)) > lay, `${id}: on the ground`);
    assert.ok(Math.max(...heights) > 9, `${id}: up on it`);
  }
});

test('a big one is built alone only by somebody whose head is high enough for its last ball', async () => {
  await snowy(['clawd'], { size: 'big' });
  assert.equal(plan(['clawd']), null);
  only(); assert.ok(plan(['clawd']), 'a smaller one');
  await snowy(['hamster'], { size: 'big' });
  assert.ok(plan(['hamster']));
  await snowy(['clawd', 'bit'], { size: 'big' });
  assert.ok(plan(['clawd', 'bit']), 'with a friend');
});

test('a tiny one has room where the others have none: low, and on a narrow edge', async () => {
  const fits = async (who, windows, at) => { const all = []; for (const size of SIZES) { await snowy(who, { windows, at, size }); if (plan(who)) all.push(size); } return all.join(); };
  assert.equal(await fits(['clawd', 'bit'], [[200, 1400, 17 * S], OTHER]), 'tiny');
  assert.equal(await fits(['clawd', 'bit'], [[200, 1400, 29 * S], OTHER]), 'small,tiny');
  assert.equal(await fits(['clawd', 'bit'], [[660, 916, TOP], OTHER], [700, 876]), 'tiny');
});

// ---------- what they look like ----------
test('a tiny one has a face, and a scarf or a hat, never both, one as often as the other; and has them all when it is finished early', async () => {
  let hats = 0;
  for (let k = 0; k < 400; k++) {
    const look = dressFor({ scarf: '#3D86E0', cap: '#D97757', size: 'tiny', face: k % 2 ? 1 : -1 }), wears = dressOf(look);
    assert.deepEqual(wears.map(part => partSquares(look, part).length > 0), [true, true]);
    assert.ok(wears.length === 2 && wears[0] === 'face' && ['scarf', 'hat'].includes(wears[1]), wears.join());
    if (look.hat) hats++;
    for (const part of DRESS) if (!wears.includes(part)) assert.deepEqual(partSquares(look, part), [], part);
    assert.deepEqual([partSquares(look, 'eye0').length, partSquares(look, 'eye1').length], [1, 1]);
  }
  assert.ok(hats > 150 && hats < 250, `${hats} of 400 have a hat`);
  // Its head on, somebody comes between: it stands there with all that it was going to wear, and nothing else.
  for (let k = 0, seen = new Set(); seen.size < 2; k++) {
    assert.ok(k < 20);
    await snowy(['clawd', 'bit'], { size: 'tiny', seed: `early ${k}` });
    begins(['clawd', 'bit']);
    await desk.until(() => man()?.n === 2, 20 * SECOND);
    desk.runtime.setOnScreen('bit', false); await desk.play(50);
    const it = man();
    assert.ok(whole(it) && it.has.size === 2, [...it.has].join());
    seen.add(it.look.hat ? 'hat' : 'scarf');
  }
});

test('melting, each has pictures of its own size, never higher than the last one, and in the end only the last thing it wore lies on what is left', () => {
  for (const size of SIZES) for (let k = 0; k < 40; k++) for (const rows of [-1, 0, 1]) {
    const look = dressFor({ scarf: k % 2 ? '#3D86E0' : null, cap: '#D97757', size, rows, face: k % 4 < 2 ? 1 : -1 });
    const all = Array.from({ length: STAGES }, (_, stage) => heightOf(look, stage)), kinds = new Set(Array.from({ length: STAGES }, (_, stage) => JSON.stringify([manSquares(look, stage), partSquares(look, 'hat', stage)])));
    assert.ok(all.every((high, stage) => !stage || high <= all[stage - 1]), `${size}, ${rows}: ${all}`);
    assert.equal(kinds.size, STAGES, `${size}: two pictures are the same`);
    if (size === 'tiny') assert.ok(all[0] <= 9 && ballsOf(look).every(({ across }) => across <= 7));
    const wears = dressOf(look), left = STAGES - 1, colors = part => new Set(partSquares(look, part, left).map(([,, color]) => color)), others = wears.slice(0, -1).flatMap(part => [part, ...(PIECES[part] ?? [])]);
    const seen = new Set(manSquares(look, left).map(([,, color]) => color));
    if (wears.at(-1) === 'scarf') assert.ok([...colors('scarf')].every(color => seen.has(color)), `${size}: its scarf is gone`);
    else assert.ok(partSquares(look, 'hat', left).length > 4, `${size}: its hat is gone`);
    assert.ok(!others.includes('scarf') || ![...colors('scarf')].some(color => seen.has(color)), `${size}: a scarf besides its hat`);
    assert.ok(!seen.has(SNOW_WEATHER.colors.man.coal) && !seen.has(SNOW_WEATHER.colors.man.twig), `${size}: coal or twigs are left`);
  }
});

test('one is a row higher or lower than the next, by where it stands, and as high as no other of its size there', async () => {
  const rows = new Set(), windows = [[100, 700, 300, 420], [900, 1500, 300, 420], [400, 1200, 700, 840]];
  for (const mid of [600, 700, 800, 900, 1000, 1100]) { await snowy(['clawd', 'bit'], { size: 'tiny', at: [mid - 60, mid + 60] }); const { it } = await builds(['clawd', 'bit']); rows.add(it.look.rows); assert.equal(heightOf(it.look), 8 + it.look.rows); }
  assert.ok(rows.size > 1, [...rows].join());
  // (Wherever the second one is, it is another height than the first.)
  for (const mid of [1100, 1120, 1140, 1160, 1200, 1230]) {
    await snowy(['clawd', 'bit'], { size: 'small', at: [310, 490], windows });
    await builds(['clawd', 'bit']);
    desk.world.place('clawd', 'w1:top', mid - 80); desk.world.place('bit', 'w1:top', mid + 80); await desk.play(100);
    await builds(['clawd', 'bit']);
    const [one, other] = men().men;
    assert.notEqual(one.look.rows, other.look.rows, `${mid}`);
  }
});

test('a tiny one keeps as far from one of the person\'s own as any other does', async () => {
  const nearest = {};
  for (const size of ['small', 'tiny']) {
    await closes();
    only(size);
    desk = await stackDesk({ who: ['bit'], start: start += 1e8, windows: [WINDOW, OTHER] });
    await desk.until(() => free(['bit']));
    desk.world.place('bit', 'floor', 60);
    await desk.stack(500, [8, 6]);
    desk.mouse.to({ x: 5, y: 5 });
    desk.world.pass(building.first + 10 * SECOND); await desk.play(100); await desk.lie();
    // It stands closer and closer to that one, and what it builds gets between the two as long as there is room.
    const [mine] = desk.own();
    for (let x = 720; x > 560; x -= 12) {
      desk.world.place('bit', 'w0:top', x); await desk.play(60);
      if (!plan(['bit'], true)) continue;
      begins(['bit'], true);
      await desk.until(() => men().men.some(one => one.site));
      const it = men().men.find(one => one.site);
      if (it.x < x) nearest[size] = Math.min(nearest[size] ?? Infinity, (it.x - mine.x) / S);
      desk.runtime.setOnScreen('bit', false); await desk.play(100); desk.runtime.setOnScreen('bit', true);
      await desk.until(() => desk.runtime.inspect.cast.includes(desk.me('bit')) && free(['bit']));
      await desk.lie();
    }
  }
  assert.ok(nearest.tiny >= nearest.small - 1, JSON.stringify(nearest));
  assert.ok(nearest.tiny > 0);
});
