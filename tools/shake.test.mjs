// When a dragged window goes too quickly for whoever is on it (engine/shake.js): the rule alone, fed with the ways a window can take,
// looked at more and less often, from any moment on and unevenly.   node --test tools/shake.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { shaken, RULE } from '../engine/shake.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';

const EVERY = [16, 50, 100, 150], OFTEN = [16, 50, 100], WIDE = 1500, WIDEST = 12000;
const SIZE = { w: 600, h: 400 };
const UNEVEN = [0, 0.2, -0.15, 0.1, -0.2, 0.05, 0.18, -0.1];    // by how much of the time between two looks each of them comes too late

// What becomes of a window that goes where path(ms) says ({ x, y }, and anything else a look has) for `ms`, looked at every
// `every` ms: all that the rule said, one for each look. `skips(at)`: there was no look then. `phase`: when the first one is.
function told(path, ms, every, { skips = () => false, start = 1000, phase = 0, uneven = false } = {}) {
  const all = [];
  let is = null;
  for (let k = 0; phase + k * every <= ms; k++) {
    const t = Math.max(0, phase + (k + (uneven ? UNEVEN[k % UNEVEN.length] : 0)) * every);
    if (skips(t)) continue;
    is = shaken(is, { at: start + t, ...SIZE, y: 200, ...path(t) });
    all.push({ t, ...is });
  }
  return all;
}
const throws = all => all.filter(is => is.thrown).map(is => is.t), holds = all => all.some(is => is.holds);
// The same drag looked at from ten moments on, evenly and unevenly.
const phases = every => Array.from({ length: 10 }, (_, n) => n * every / 10);
const anyhow = (path, ms, every) => [false, true].flatMap(uneven => phases(every).map(phase => ({ how: `from ${phase} ms on${uneven ? ', unevenly' : ''}`, all: told(path, ms, every, { phase, uneven }) })));

// To and fro `hz` times a second, `far` points each way, at an even pace (saw) or as a hand does it (wave).
const saw = (hz, far) => t => { const k = (t * hz / 1000) % 1; return { x: 300 + far * (k < 0.5 ? 2 * k : 2 - 2 * k) }; };
const wave = (hz, far) => t => ({ x: 300 + far * (1 - Math.cos(2 * Math.PI * hz * t / 1000)) / 2 });
const straight = (far, ms) => t => ({ x: far * Math.min(1, t / ms) });
const circle = (hz, r) => t => ({ x: 600 + r * Math.cos(t * 2 * Math.PI * hz / 1000), y: 400 + r * Math.sin(t * 2 * Math.PI * hz / 1000) });
// From one place to the next: [ms, x] each.
const through = (...stops) => t => {
  const k = stops.findIndex(([at]) => at >= t);
  if (k < 0) return { x: stops.at(-1)[1] };
  if (!k) return { x: stops[0][1] };
  const [[t0, x0], [t1, x1]] = [stops[k - 1], stops[k]];
  return { x: x0 + (x1 - x0) * (t - t0) / (t1 - t0) };
};

// What a person does who only wants the window somewhere else, or looks for a place for it.
const ORDINARY = {
  'across at 1,000 points a second': [straight(WIDE, 1500), 1800],
  'across in half a second': [straight(WIDE, 500), 1200],
  'as far and as quickly as a very wide screen lets it': [straight(WIDEST, 1500), 1800],
  'at 2,600 points a second for a long while': [straight(WIDEST, 4600), 4800],
  'very quickly': [straight(WIDEST, 700), 1000],
  'past its place and back': [through([0, 0], [400, 1200], [520, 960]), 1200],
  'past it, back and a little on again': [through([0, 0], [400, 1500], [550, 1350], [700, 1450]), 1200],
  'there and back at once': [through([0, 0], [300, 900], [600, 0]), 1200],
  'there, back and there, with a look at it in between': [through([0, 0], [300, 600], [1000, 600], [1300, 0], [2000, 0], [2300, 600]), 2600],
  'to and fro without haste': [saw(1, 500), 3000],
  'to and fro at not quite 1,100 points a second': [saw(3, 180), 3000],
  'the same, further each way': [saw(2, 270), 3000],
  'trembling': [saw(8, 30), 2000],
  'trembling a lot': [saw(8, 120), 2000],
};
for (const every of EVERY) test(`every ${every} ms: no ordinary drag throws anybody off, whenever it is looked at`, () => {
  for (const [name, [path, ms]] of Object.entries(ORDINARY)) for (const { how, all } of anyhow(path, ms, every)) assert.deepEqual(throws(all), [], `${name}, ${how}`);
});

for (const every of EVERY) {
  test(`every ${every} ms: a window that is dragged at a normal pace doesn't bother anybody, wherever it goes`, () => {
    for (const pace of [100, 600, 1000, 1300]) {
      const all = told(t => ({ x: pace * t / 1000, y: 200 + 0.3 * pace * t / 1000 }), 3000, every);
      assert.deepEqual([holds(all), throws(all)], [false, []], `${pace} points a second`);
    }
  });

  test(`every ${every} ms: quickly from one end of the screen to the other they hold on, and stand as before once it is over`, () => {
    for (const way of [1, -1]) {
      const all = told(t => ({ x: way * WIDE * Math.min(1, t / 500) }), 1200, every);
      assert.deepEqual([holds(all), all.at(-1).holds], [true, false]);
      assert.ok(all.filter(is => is.holds).at(-1).t <= 500 + RULE.span + RULE.linger + 2 * every, 'soon after it');
    }
  });
}

const SHAKEN = { 'evenly, 2,000 points a second': saw(3, 333), 'evenly, 3,000': saw(3, 500), 'evenly, 4,000': saw(3, 667), 'as a hand does it': wave(3, 300), 'as a hand does it, further': wave(3, 450) };
for (const every of OFTEN) test(`every ${every} ms: to and fro three times a second is too much, whenever it is looked at`, () => {
  for (const [name, path] of Object.entries(SHAKEN)) for (const phase of phases(every)) {
    const [first] = throws(told(path, 1100, every, { phase }));
    assert.ok(first >= 2 * 1000 / 6 && first <= 1100, `${name}, from ${phase} ms on: ${first} ms`);
  }
  for (const [name, path] of [['evenly', saw(3, 667)], ['as a hand does it', wave(3, 600)]]) for (const { how, all } of anyhow(path, 1600, every)) assert.ok(throws(all).length >= 1, `${name}, ${how}`);
});

test('every 150 ms it is seen a little later, when the looks come where it turns', () => {
  for (const path of [saw(3, 500), saw(3, 667)]) for (const phase of phases(150)) assert.ok(throws(told(path, 2200, 150, { phase })).length >= 1, `from ${phase} ms on`);
});

for (const every of [16, 50]) {
  test(`every ${every} ms: half a second of it is enough, and it is too much once`, () => {
    for (const path of [saw(3, 333), saw(3, 667), wave(3, 300), wave(3, 230)]) {
      const all = told(path, 500, every);
      assert.equal(throws(all).length, 1);
      assert.ok(throws(all)[0] >= 2 * 1000 / 6, 'not before the second turn');
    }
  });

  test(`every ${every} ms: up and down, slantwise and round in circles counts as well`, () => {
    const slant = t => { const { x } = saw(3, 500)(t); return { x, y: x * 0.6 }; };
    for (const [name, path] of [['up and down', t => ({ x: 0, y: saw(3, 400)(t).x })], ['slantwise', slant], ['circles', circle(2.5, 160)]]) assert.ok(throws(told(path, 700, every)).length >= 1, name);
  });
}

for (const every of OFTEN) test(`every ${every} ms: after a pause it begins anew`, () => {
  const path = saw(3, 500), skips = t => t > 280 && t < 280 + RULE.gap + every;
  assert.ok(throws(told(path, 640, every)).length >= 1, 'without the pause it is too much by then');
  const all = told(path, 640, every, { skips }), next = all.find(is => is.t > 280);
  assert.deepEqual(throws(all), []);
  assert.deepEqual([next.holds, next.trail.length], [false, 1]);
});

test('looks that are too far apart say nothing', () => {
  const all = told(saw(3, 667), 6000, RULE.gap + 10);
  assert.deepEqual([holds(all), throws(all)], [false, []]);
});

test('with some of the looks left out it is never too much sooner than with all of them, however the window goes', () => {
  // (Holding on all the time here: this is about the to and fro.)
  const some = randomFrom(seedOf('looks left out')), rule = { ...RULE, quick: 0, slow: 0 };
  const first = looks => { let is = null; for (const look of looks) { is = shaken(is, look, rule); if (is.thrown) return look.at; } return Infinity; };
  let thrown = 0;
  for (let n = 0; n < 200; n++) {
    const looks = [];
    let x = 0, y = 0, vx = 0, vy = 0;
    for (let at = 0; at < 1500; at += 10) {
      if (some() < 0.07) { vx = 6000 * (some() - 0.5); vy = 3000 * (some() - 0.5); }
      x += vx / 100; y += vy / 100;
      looks.push({ at, x, y, ...SIZE });
    }
    const all = first(looks);
    for (const kept of [0.7, 0.3, 0.15]) {
      const seldom = first(looks.filter(() => some() < kept));
      assert.ok(seldom >= all, `${seldom} and ${all} ms`);
      if (seldom < Infinity) thrown++;
    }
  }
  assert.ok(thrown > 5, `${thrown} of them were too much`);
});

test('looks that come unevenly, and one that is missing, change nothing', () => {
  let k = 0;
  const uneven = [3, 30, 8, 25, 16, 50, 5, 14], all = [];
  let is = null;
  for (let t = 0; t <= 1500; t += uneven[k++ % uneven.length]) all.push(is = shaken(is, { at: t, x: t, y: 0, ...SIZE }));
  assert.ok(all.every(q => !q.holds && !q.thrown), 'a drag at 1,000 points a second');
  assert.equal(throws(told(saw(3, 500), 500, 16, { skips: t => t === 160 || t === 208 })).length, 1);
});

test('the same look again counts once', () => {
  const look = { at: 1000, x: 0, y: 0, ...SIZE }, is = shaken(null, look);
  assert.equal(shaken(is, look), is);
  assert.equal(shaken(is, { ...look, x: 900 }), is, 'also where it says something else for that time');
});

test('a clock that begins again begins anew', () => {
  const all = told(saw(3, 500), 300, 16, { start: 90000 }), is = shaken(all.at(-1), { at: 5, x: 0, y: 0, ...SIZE });
  assert.deepEqual([is.holds, is.trail.length], [false, 1]);
});

test('a window that gets another size isn\'t shaken: resized, zoomed or put into a half', () => {
  const resized = told(t => { const { x } = saw(3, 500)(t); return { x, w: 1400 - x }; }, 1000, 16);
  assert.deepEqual([holds(resized), throws(resized)], [false, []]);
  const zoomed = told(t => (t < 200 ? { x: 300 } : { x: 0, y: 0, w: 1500, h: 860 }), 400, 16);
  assert.deepEqual([holds(zoomed), throws(zoomed)], [false, []]);
  // (By a pixel it only seems so, and where nobody knows how high it is, that says nothing.)
  const rounded = told(t => ({ ...saw(3, 500)(t), w: 600 + (t / 16) % 2, h: t % 64 < 32 ? null : 400 }), 500, 16);
  assert.equal(throws(rounded).length, 1);
});

test('it says how the window goes, and how hard they are thrown off', () => {
  const gentle = told(saw(3, 300), 500, 16).find(is => is.thrown), hard = told(saw(3, 700), 500, 16).find(is => is.thrown);
  assert.ok(gentle.vx > 1500 && gentle.vx < 1900 && gentle.vy === 0, `${gentle.vx}`);
  assert.deepEqual([gentle.hard, hard.hard], [false, true]);
  assert.ok(hard.most > 4000 && hard.most >= hard.pace, 'the quickest it went before the turn counts');
  const up = told(t => ({ x: 0, y: 900 - 2 * t }), 300, 16).at(-1);
  assert.deepEqual([Math.round(up.vx), Math.round(up.vy), Math.round(up.pace)], [0, -2000, 2000]);
});

test('nothing it was given is changed', () => {
  const frozen = is => { Object.values(is).forEach(v => v && typeof v === 'object' && frozen(v)); return Object.freeze(is); };
  let is = null;
  for (let t = 0; t <= 600; t += 16) is = frozen(shaken(is, frozen({ at: t, y: 0, ...SIZE, ...saw(3, 500)(t) })));
  assert.ok(is.holds);
});
