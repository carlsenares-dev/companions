// "More snow now" when there is snow enough already (engine/weather/helpings.js, snowMore in field.js): that each press can be seen however many there were, that all of it settles back to where it stays, that nothing grows without
// end by it, and that every page has the same snow in the end. (What one helping is and when it settles: tools/weather-more.test.mjs. What is saved: tools/weather-slot.test.mjs.)   node --test tools/weather-more-full.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lands, weather, field, beginning, forSeeds, someWindows, hooks, world, SNOW, SECOND, MINUTE, S, W } from './lib/snow-lands.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { oneMore } from '../engine/weather-options.js';

const { heights, mounds, more: { helping, high, flurry }, settling: { lasts } } = SNOW;
// Three windows: a wide one, one in front of it close above its edge, and a small one.
const DESK = { wide: [40, 200, 520, 330], above: [260, 100, 420, 170], small: [440, 60, 580, 120] }, IDS = ['wide', 'above', 'small', 'floor'];
const sum = list => list.reduce((all, v) => all + v, 0), highest = list => list.reduce((a, b) => Math.max(a, b), 0), furthest = (a, b) => a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0);
const lies = page => IDS.flatMap(id => page.depths(id));
async function on(does, { at = beginning(1), windows = DESK, ...more } = {}) {
  const page = await weather(windows, { at, bottom: true, ...more }), its = { started: at, more: 0 };
  // One press, as the button does it.
  page.press = () => { const next = oneMore(its, page.wall); assert.ok(next, `there is no more after ${its.more}`); its.started = next.started ?? its.started; its.more = Number(next.more.split(':')[1]); page.set({ ...its }); };
  try { page.set({ ...its }); page.play(20 * SECOND, 50); return await does(page, its); } finally { page.close(); }
}
// All that is too much has gone, and the rest lies where it stays.
const SETTLES = lasts + flurry.lasts + flurry.goes + 3 * SECOND;

test('once all the snow was used up a press brings it back as the first one did, however many there were', () => on((page, its) => {
  const all = () => sum(lies(page)), ledge = id => world.discoverLedges().find(one => one.id === (id === 'floor' ? id : `${id}:top`));
  const brings = () => { const had = all(); page.press(); page.play(SETTLES, 50); return all() - had; };
  const uses = () => { for (const id of IDS) for (let x = S / 2; x < W; x += S) hooks.weather.take(ledge(id), x, 100); };
  uses(); const first = brings();
  assert.ok(first > 300, `${first} units`);
  for (const n of [8, 20]) {
    while (its.more < n) { page.press(); page.play(200, 50); }
    page.play(SETTLES, 50); uses(); assert.ok(all() < 0.1 * first, `${all()} units are left`);
    const again = brings();
    assert.ok(again > 0.8 * first && again < 2 * first, `${again} units after ${n} presses, the first one ${first}`);
  }
}));

test('each press can be seen, also the fortieth: it snows thicker for some seconds, the hills swell; and then it lies as it did before', () => on(page => {
  for (let i = 0; i < 39; i++) { page.press(); page.play(300, 50); }
  page.play(SETTLES, 50);
  const { level, counts } = page.weather, flakes = () => counts().flakes, calm = level(), had = flakes(), lay = lies(page), was = page.depths('wide');
  page.press();
  let snows = 0, up = 0, moves = 0;
  for (let ms = 0; ms < lasts + 2 * SECOND; ms += 33) { page.frame(33); snows = Math.max(snows, flakes()); up = Math.max(up, sum(page.depths('wide')) - sum(was)); moves += level() === 'active' ? 1 : 0; }
  // (As many more as in a big snowfall, and those are the large and fast ones.)
  assert.ok(snows > 1.25 * had, `${snows} flakes, and there were ${had}`);
  assert.ok(up > 0.03 * sum(was), `${up} units more for a moment on ${sum(was)}`);
  assert.ok(moves > 0);
  page.play(SETTLES, 33);
  assert.equal(level(), calm); assert.ok(flakes() < 1.15 * had, `${flakes()} flakes, and there were ${had}`);
  assert.ok(furthest(lay, lies(page)) < 0.6, `${furthest(lay, lies(page))} units apart from before`);
}));

test('what there is no room for goes over the ends of the edges in lumps, that leave nothing where they come down; at the bottom of the screen none', () => {
  const at = beginning(2), it = lands(DESK, { at, bottom: true }).snow(at), off = [];
  const press = seen => { for (const bottom of [false, true]) field.snowMore(it.field, helping, bottom, at, it.wall, seen); };
  const goes = ms => { for (let t = 0; t < ms; t += 50) { it.step(50); field.advance(it.field, it.wall, it.often, it.started); off.push(...field.goneOver(it.field)); } };
  for (let i = 0; i < 20; i++) press(false);
  goes(10 * SECOND); off.length = 0;
  const before = it.sum();
  goes(5 * SECOND); assert.equal(off.length, 0, 'nothing slides off by itself');
  press(true); goes(6 * SECOND);
  assert.ok(off.length > 2 && off.length <= 6 * SECOND / SNOW.more.every, `${off.length} lumps`);
  assert.ok(off.every(one => one.spare && one.off !== 'floor' && one.units <= SNOW.more.lump[1]), JSON.stringify(off[0]));
  assert.ok(new Set(off.map(one => one.side)).size === 2, 'over both ends');
  const lay = it.sum();
  for (const one of off) if (one.to !== null) field.land(it.field, one);
  assert.equal(it.sum(), lay); assert.ok(Math.abs(lay - before) < 0.02 * before + 10, `${before} units, and then ${lay}`);
});

test('only what was asked for gets higher than what falls by itself, and never beyond the second limit', () => {
  // (Twelve snowfalls one right after the other: more than enough.)
  const at = beginning(3), falls = lands({ a: [30, 200, 570, 380] }, { at, bottom: true });
  for (let i = 0; i < 12; i++) falls.snow(falls.wall).play(4 * MINUTE, SECOND);
  const plain = highest(falls.on('a')), bottom = highest(falls.on('floor'));
  assert.ok(plain <= heights.window + 1e-6 && plain > 0.75 * heights.window && bottom <= heights.floor + 1e-6, `${plain} and ${bottom}`);
  for (let i = 0; i < 40; i++) {
    for (const below of [false, true]) field.snowMore(falls.field, helping, below, falls.started, falls.wall, true);
    const [a, floor] = [highest(falls.on('a')), highest(falls.on('floor'))];
    assert.ok(a <= high * heights.window + 1e-6 && floor <= high * heights.floor + 1e-6, `${i + 1} presses: ${a} and ${floor}`);
  }
  assert.ok(highest(falls.on('a')) > 1.2 * plain && highest(falls.on('floor')) > 1.2 * bottom, `${highest(falls.on('a'))} and ${highest(falls.on('floor'))}, by itself ${plain} and ${bottom}`);
});

test('nothing grows into the window above or over the top of the screen, whatever is asked for', () => {
  forSeeds('grows into nothing', 12, (random, seed) => {
    // (The first one close under the top of the screen, the second one under the third, which stands in front of it.)
    const gap = 6 + Math.floor(random() * 70), top = Math.floor(random() * 50), at = beginning(seed), windows = { high: [20, top, 240, 330], under: [270, 120 + gap, 580, 370], over: [330, 60, 520, 120] };
    const it = lands(windows, { at, bottom: true }).snow(at); it.play(5 * SECOND, 250);
    for (let i = 0; i < 20; i++) { field.snowMore(it.field, helping, false, at, it.wall, true); it.step(50); }
    // (What lies on the window above hangs a little over its edge.)
    const { dots } = it.draw(), [l, edge, r, b] = windows.over, t = edge + Math.ceil(mounds.over * S);
    for (const key of dots.keys()) { const x = key % 10000, y = (key - x) / 10000; assert.ok(!(x >= l && x < r && y >= t && y < b), `gap ${gap}: snow at ${x}, ${y} in front of the window above`); }
    const free = it.on('high');
    assert.ok(highest(free) * S <= top + 1e-6, `${highest(free)} units, ${top} pixels from the top`);
  });
});

test('pressed very fast it is one calm rise: nothing jumps, and nothing goes down before the last one has come', async () => {
  // How much the highest place and any column change from one picture to the next (a tenth of a second) while somebody presses so often.
  const rises = (n, every, presses = true) => on(page => {
    let jump = 0, back = 0, flakes = 0, strips = page.weather.counts().strips, was = lies(page), all = sum(was), most = all;
    for (let ms = 0, told = 0; ms < n * every + lasts; ms += 50) {
      if (told < n && ms >= told * every) { if (presses) page.press(); told++; }
      page.frame(50);
      if (ms % 100) continue;
      const now = lies(page), units = sum(now);
      jump = Math.max(jump, furthest(now, was)); if (ms < n * every) { most = Math.max(most, units); back = Math.max(back, most - units); } was = now; flakes = Math.max(flakes, page.weather.counts().flakes);
    }
    strips = (page.weather.counts().strips - strips) / (n * every + lasts) * SECOND;
    page.play(SETTLES, 33);
    return { jump, back, flakes, strips, all: sum(lies(page)), level: page.weather.level(), later: page.weather.counts().flakes };
  });
  const one = await rises(1, 300), ten = await rises(10, 300), hundred = await rises(100, 600);
  // (How many flakes there are goes up and down by itself: so beside each of them a page where nobody pressed.)
  const calm = { ten: await rises(10, 300, false), hundred: await rises(100, 600, false) };
  for (const [what, its] of Object.entries({ ten, hundred })) {
    const says = `${what}: ${JSON.stringify(its)}, one: ${JSON.stringify(one)}, without any: ${JSON.stringify(calm[what])}`;
    assert.ok(its.jump < 2.5, says);
    assert.ok(its.flakes < 1.25 * one.flakes, says);
    assert.ok(its.strips <= IDS.length * SECOND / SNOW.settling.each + 1, says);
    assert.ok(its.level === calm[what].level && Math.abs(its.later - calm[what].later) < 0.1 * calm[what].later, says);
    assert.ok(its.all > one.all, says);
  }
  assert.ok(ten.back < 0.02 * ten.all, `it went down by ${ten.back} units in between, of ${ten.all}`);
});

test('a hundred presses in a minute take no more work in any frame than one does, and as little afterwards', () => on(page => {
  // (Counted in how often one of the sums is worked out.)
  const { exp } = Math; let n = 0;
  const most = (ms, does = () => {}) => { let all = 0; for (let t = 0; t < ms; t += 33) { does(t); n = 0; page.frame(33); all = Math.max(all, n); } return all; };
  Math.exp = v => { n++; return exp(v); };
  try {
    let told = 1;
    const one = most(SETTLES, t => { if (!t) page.press(); });
    const many = most(60 * SECOND, t => { if (t >= told * 600) { told++; page.press(); } });
    page.play(SETTLES, 33);
    const after = most(5 * SECOND);
    assert.ok(told > 90 && one > 0 && many <= 2.5 * one && after <= one, `${told} presses: ${many}, one: ${one}, later: ${after}`);
  } finally { Math.exp = exp; }
}));

test('a page that hears only of the last of thirty presses, or begins after them, has the same snow as one that was there', async () => {
  for (const seed of [1, 2, 3, 4]) {
    const at = beginning(seed), windows = someWindows(randomFrom(seedOf(`thirty ${seed}`)), 2 + seed % 2), ids = [...Object.keys(windows), 'floor'], open = () => weather(windows, { at, bottom: true, saves: true }), [there, late] = [await open(), await open()], told = { started: at };
    let later = null;
    try {
      for (const page of [there, late]) { page.set(told); page.play(20 * SECOND, 250); }
      for (let more = 1; more <= 30; more++) { there.set({ ...told, more }); for (const page of [there, late]) page.play(900, 50); }
      late.set({ ...told, more: 30 });
      later = await weather(windows, { at: there.wall, bottom: true, saves: true }); later.set({ ...told, more: 30 });
      for (const page of [there, late, later]) page.play(20 * SECOND, 250);
      const [a, b, c] = [there, late, later].map(page => ids.flatMap(id => page.depths(id)));
      for (const [what, its] of [['heard of the last', b], ['began later', c]]) assert.ok(sum(a) > 300 && Math.abs(sum(its) / sum(a) - 1) < 0.03 && furthest(a, its) < 1, `seed ${seed}, ${what}: ${sum(a)} and ${sum(its)} units, ${furthest(a, its)} apart`);
    } finally { for (const page of [later, late, there]) page?.close(); }
  }
});

test('with less motion only the snow itself is there, at once: no more flakes, nothing swells and nothing slides off', async () => {
  const [pressed, plain] = [await sees(true), await sees(false)];
  assert.ok(pressed.there >= pressed.was && pressed.most - pressed.there < 0.02 * pressed.there, JSON.stringify(pressed));
  assert.ok(pressed.was > plain.was + 300);
  // (One that comes down on higher snow is gone a little sooner.)
  const [most, plainly] = [pressed, plain].map(one => highest(one.flakes));
  assert.ok(Math.abs(most - plainly) <= 2, `${most} flakes, ${plainly} on a page where nobody pressed`);
  function sees(presses) {
    return on(page => {
      for (let i = 0; i < 12; i++) { if (presses) page.press(); page.frame(33); }
      page.play(2 * SECOND, 50);
      const { counts, level } = page.weather, was = sum(lies(page)), flakes = [];
      if (presses) page.press();
      page.frame(33);
      const there = sum(lies(page));
      let most = there;
      for (let ms = 0; ms < 4 * SECOND; ms += 50) { page.frame(50); assert.notEqual(level(), 'active'); most = Math.max(most, sum(lies(page))); flakes.push(counts().flakes); }
      return { was, there, most, flakes };
    }, { calm: true });
  }
});

test('a press while a page is hidden shows nothing when somebody comes back to it: all of it lies there', () => on(page => {
  for (let i = 0; i < 12; i++) page.press();
  page.frame(33, 8 * SECOND);
  const there = sum(lies(page)), flakes = page.weather.counts().flakes;
  page.play(3 * SECOND, 50);
  assert.ok(there > 500 && Math.abs(sum(lies(page)) - there) < 0.03 * there, `${there}, then ${sum(lies(page))} units`);
  assert.ok(page.weather.counts().flakes < 1.3 * Math.max(flakes, 1), `${flakes}, then ${page.weather.counts().flakes} flakes`);
}));
