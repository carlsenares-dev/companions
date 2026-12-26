// Snowmen of a person's own balls (engine/weather/stacks.js, stacklook.js, gaze.js, gift.js) and those of the companions (building.js), held against what was promised for them and never against the code:
// what stays on what and what rolls off, that it comes to life and where it looks, how it is taken apart, what a companion brings it, when two of them build one, and that no snow comes from nowhere or goes there.
// Numbers are the ones promised, or those snow.js has for it; close to a limit nothing is tested. The page: tools/lib/hand-desk.mjs. One seed again: HAND_SEED=7 node --test tools/weather-stack-outside.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { between, eachSeed, handDesk, hooks, MINUTE, oneOf, SECOND, SNOW_WEATHER } from './lib/hand-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';

const { stack, gaze, building: { sizes: KINDS, beside }, ball: balls, colors: { man: { coal, carrot, twig } } } = SNOW_WEATHER;
const HOLDS = 0.6, SNAPS = 1.15, BREAKS = 30, WAKES = 500, FACE = 1200, FORGETS = 20 * SECOND, WITHIN = 250, GIFT = [5 * SECOND, 20 * SECOND], ALOOF = 30;      // (of the lower radius; of both; units; ms; ms; ms; points; ms; units)
// Hit by a ball so large (its radius, in the snowman's pixels) it is hit by a middle one, or by a large one. Two of them begin after so much snow, or so much later; for a tiny one, a small one and a big one they need so many of its pixels above the edge.
const HITS = [6, 11], BEGINS = [80 * SECOND, 100 * SECOND], ROOM = { tiny: 16, small: 28, big: 31 };
const SIZES = [[2, 1], [3, 1], [5, 1], [3, 2], [5, 2], [2, 2]], A = [160, 640, 1180, 860];
const quiet = async (seed, { windows = { a: A }, ...more } = {}) => { const [size, unit] = SIZES[seed % SIZES.length], desk = await handDesk({ size, unit, high: 900, seed: `stack ${seed}`, windows, ago: 4.98 * MINUTE, ...more }); await desk.dry(); return desk; };
const sizes = man => man.stack.map(one => one.r), away = desk => desk.mouse.to({ x: 5, y: 5 });
// All that is at that head now: where the middle of each color is beside its own, in its radii.
function looks(desk, man, all = true) {
  const t = desk.top(man), at = colors => { const all = desk.find(colors, t); return all.length ? [all.reduce((sum, [x]) => sum + x, 0) / all.length - t.x, all.reduce((sum, [, y]) => sum + y, 0) / all.length - t.y].map(v => v / t.r) : null; };
  return { carrot: at(carrot), eyes: at([coal]), arms: all && desk.find([twig], { ...t, y: t.y + t.r, r: 2.6 * t.r }).length > 0 };
}

test('one ball stays on another when it is let go near its place or falls softly onto its middle; further out it rolls off to that side, and out of the air it hits', async () => {
  await eachSeed('sits', 32, async (random, seed) => {
    const desk = await quiet(seed), { S } = desk, how = ['held near', 'falls softly', 'beside it', 'from high up'][seed % 4];
    try {
      const R = between(random, 6, 12), r = between(random, 3.5, 12), man = await desk.stack(620 * desk.unit, [R]), side = random() < 0.5 ? -1 : 1, t = desk.top(man);
      const seat = desk.seat(man, r), said = `${r.toFixed(1)} on ${R.toFixed(1)} units, ${how}`;
      if (how === 'held near') {
        const far = between(random, 0.9, SNAPS - 0.06) * (R + r) * S, aside = (stack.pulls.wide[0] * R + stack.pulls.wide[1] * r - 0.5) * S, angle = side * random() * Math.min(1, Math.asin(Math.min(1, aside / far)));
        await desk.holds(man, r, t.x + Math.sin(angle) * far - seat.x, seat.y - t.y + Math.cos(angle) * far);
      } else if (how === 'falls softly') await desk.holds(man, r, side * random() * (HOLDS - 0.1) * R * S, between(random, 0.45 * (R + r), BREAKS - 6) * S);
      else if (how === 'beside it') await desk.holds(man, r, side * between(random, HOLDS + 0.15, 1) * R * S, between(random, 0.3 * (R + r) + 3, BREAKS - 6) * S);
      else await desk.holds(man, r, side * random() * 0.4 * R * S, between(random, BREAKS + 14, BREAKS + 30) * S);
      const before = desk.own().length;
      desk.mouse.up(); away(desk);
      let side2 = null; desk.each = () => { const one = desk.ball(); if (one && Math.abs(one.x - t.x) > (R + 1) * S) side2 ??= Math.sign(one.x - t.x); };
      await desk.play(2500);
      if (how === 'held near' || how === 'falls softly') {
        assert.deepEqual([man.stack.length, desk.ball()], [2, null], said);
        assert.ok(Math.abs(man.stack[1].r - r) < 1e-6 && Math.abs(man.stack[0].r - R) < 1e-6, `${said}: other sizes, ${sizes(man)}`);
        assert.ok(Math.abs(man.stack[1].off) <= Math.max(1, stack.rests[1] * R), `${said}: it sits ${man.stack[1].off} units beside the middle`);
        const top = desk.top(man);
        assert.ok(desk.shows(top.x, top.y) && Math.abs(top.y - seat.y) < 2 * S, `${said}: not at its place`);
      } else if (how === 'beside it') {
        assert.equal(man.stack.length, 1, said);
        assert.ok(side2 === null || side2 === side, `${said}: it rolled off to the other side`);
        assert.ok(desk.own().length <= before + 1);
      } else assert.ok(!desk.own().some(one => one.stack.length > 1), said);
    } finally { await desk.close(); }
  });
});

test('three balls high at the most, and no higher than a third of the page and the room above it: whatever is one too many rolls off', async () => {
  await eachSeed('high', 24, async (random, seed) => {
    const what = ['a fourth', 'a third of the page', 'the top of the screen'][seed % 3], [size, unit] = SIZES[seed % SIZES.length], S = size * unit;
    const rs = Array.from({ length: 3 }, () => between(random, 5, 9)), high = rs.reduce((sum, r, i) => sum + 2 * r - (i ? 2 * stack.sits * Math.min(r, rs[i - 1]) : 0), 0) * S, fits = random() < 0.5;
    // (Either there is a tenth more room than it needs, or it is an eighth too high.)
    const room = high * (fits ? 1.1 : 0.88), page = what === 'a third of the page' ? 3 * room / unit : 900, top = Math.round(what === 'the top of the screen' ? room / unit : Math.min(page - 60, 640));
    if (what === 'a third of the page' && room > top * unit) return;
    const desk = await quiet(seed, { high: page, windows: { a: [160, top, 1180, Math.max(top + 50, page - 20)] } });
    try {
      const man = await desk.stack(620 * unit, rs.slice(0, 2));
      assert.equal(man.stack.length, 2);
      await desk.holds(man, rs[2]); desk.mouse.up(); await desk.play(SECOND);
      if (what !== 'a fourth') { assert.equal(man.stack.length, fits ? 3 : 2, `${what}: ${high} pixels high, ${room} are free`); return; }
      assert.equal(man.stack.length, 3);
      const all = sizes(man);
      await desk.holds(man, between(random, 4, 8)); desk.mouse.up(); away(desk);
      desk.each = () => assert.ok(man.stack.length <= 3);
      await desk.play(3 * SECOND);
      assert.ok(man.stack.length === 3 && man.stack.every((one, i) => one.r === all[i]), `a fourth: ${all} became ${sizes(man)}`);
    } finally { await desk.close(); }
  });
});

test('three of them on the page at the most, single balls too: for a fourth the oldest single one goes', async () => {
  await eachSeed('most', 12, async (random, seed) => {
    const desk = await quiet(seed), xs = [320, 540, 760, 980].map(x => x * desk.unit), high = Array.from({ length: 3 }, () => (random() < 0.4 ? 2 : 1));
    try {
      if (!high.includes(1)) high[Math.floor(random() * 3)] = 1;
      const men = [];
      for (const [i, n] of high.entries()) men.push(await desk.stack(xs[i], Array.from({ length: n }, () => between(random, 4, 7))));
      assert.deepEqual(desk.own().map(man => man.stack.length), high);
      const oldest = men.find((man, i) => high[i] === 1), last = await desk.sets(xs[3], 5);
      await desk.play(3 * SECOND);
      assert.ok(desk.own().includes(last), 'the new one is gone');
      assert.deepEqual(men.filter(man => !desk.own().includes(man) || !man.shown), [oldest].filter(Boolean), `of ${high}`);
      assert.equal(desk.own().length, 3);
    } finally { await desk.close(); }
  });
});

test('it is taken apart from the top only, one ball after the other, as they were set on it, and also right after that', async () => {
  await eachSeed('apart', 18, async (random, seed) => {
    const desk = await quiet(seed), { S, mouse } = desk, rs = Array.from({ length: 2 + seed % 2 }, () => between(random, 5, 9));
    try {
      const man = await desk.stack(620 * desk.unit, rs);
      if (seed % 3) await desk.play(between(random, 600, 4000));
      while (man.stack.length > 1) {
        const was = sizes(man), seats = []; let y = man.heap ? desk.top(man).y : 0;
        // (Points well within the lower ones, and not on the uppermost.)
        for (let i = was.length - 1; i > 0; i--) { y += (was[i] + was[i - 1] - 2 * stack.sits * Math.min(was[i], was[i - 1])) * S; seats.push({ x: desk.top(man).x, y: y + 0.35 * was[i - 1] * S }); }
        for (const p of seats) {
          mouse.to(p); await desk.play(100);
          const took = mouse.down(); mouse.to({ x: p.x + 8 * S, y: p.y - 4 * S }); await desk.play(60);
          assert.ok(!/^snowman/.test(took?.thing), `a press on a lower ball took ${took?.thing}`);
          assert.deepEqual(sizes(man), was);
          mouse.up(); away(desk);
          if (desk.ball()) await desk.until(() => !desk.ball() || desk.ball().state === 'lying', 10 * SECOND);
        }
        await desk.play(1200);
        await desk.lifts(man);
        assert.equal(desk.ball()?.state, 'inHand');
        assert.ok(Math.abs(desk.ball().r - was.at(-1)) < 1e-6, `${was.at(-1)} units large on it, ${desk.ball().r} in the hand`);
        assert.deepEqual(sizes(man), was.slice(0, -1));
        // Away with it: over the page and off its side.
        await mouse.drag({ x: desk.W - 5, y: 60 }, 300); mouse.up(); await desk.play(2 * SECOND);
      }
    } finally { await desk.close(); }
  });
});

test('one that comes down between two others comes to rest, on them or beside them, and then nothing asks for frames', async () => {
  await eachSeed('between', 16, async (random, seed) => {
    const desk = await quiet(seed), { S, unit } = desk;
    try {
      // (From as near as they lie side by side to where it nearly falls through.)
      const [one, two, r] = [between(random, 5, 10), between(random, 5, 10), between(random, 4, 9)], gap = between(random, 0.5, 1.8 * r), x = 560 * unit;
      await desk.sets(x, one); await desk.sets(x + (one + gap + two) * S, two);
      if (desk.own().length < 2) return;
      await desk.takes({ r }); await desk.carries({ x: x + (one + gap / 2) * S, y: A[1] * unit - (2 * Math.max(one, two) + r + between(random, 1, 12)) * S }); desk.ball().r = r;
      desk.mouse.up(); away(desk);
      await desk.play(20 * SECOND);
      assert.deepEqual([desk.ball()?.state, desk.runtime.inspect.weatherLevel()], [undefined, 'still'], `${r.toFixed(1)} units large, 20 s after it came down between ${one.toFixed(1)} and ${two.toFixed(1)}, ${gap.toFixed(1)} apart`);
    } finally { await desk.close(); }
  });
});

test('hit by a thrown ball: a small one leaves it standing, a middle one takes the uppermost off, a large one all of it', async () => {
  await eachSeed('hits', 24, async (random, seed) => {
    const how = ['small', 'middle', 'large'][seed % 3], desk = await quiet(seed), { S } = desk;
    try {
      const rs = [between(random, 7, 9), between(random, 5, 7), ...(seed % 2 ? [between(random, 4, 6)] : [])], man = await desk.stack(670 * desk.unit, rs);
      away(desk); await desk.play(1500);
      const [from, to] = { small: [2.4, HITS[0] - 0.8], middle: [HITS[0] + 0.6, HITS[1] - 0.8], large: [HITS[1] + 0.8, 14] }[how], r = between(random, from, to) * man.u / S;
      await desk.throws(man, r, random() < 0.5 ? -1 : 1, between(random, 170, 320)); away(desk);
      await desk.play(3 * SECOND);
      const left = desk.own().includes(man) && man.shown && !man.leaves ? man.stack.length : 0;
      assert.equal(left, { small: rs.length, middle: rs.length - 1, large: 0 }[how], `${how}, ${(r * S / man.u).toFixed(1)} pixels on ${rs.map(q => q.toFixed(1))}`);
      if (how === 'small') assert.ok(looks(desk, man).carrot, 'it lost its face');
    } finally { await desk.close(); }
  });
});

test('two of them have a face, one has none: it comes thing by thing within 1.2 s, it is always the uppermost one\'s, and gone at once when that is taken', async () => {
  await eachSeed('face', 8, async (random, seed) => {
    const desk = await quiet(seed), { S } = desk;
    try {
      const man = await desk.stack(620 * desk.unit, [between(random, 7, 9)]);
      away(desk);
      desk.each = () => { const { carrot: c, eyes, arms } = looks(desk, man); assert.ok(!c && !eyes && !arms, 'one ball has something of a face'); };
      await desk.play(3 * SECOND, 300); desk.each = null;
      const wakes = async () => {
        const came = {}, from = man.set;
        desk.each = () => { if (came.arms) return; const { carrot: c, eyes, arms } = looks(desk, man, !!came.carrot); for (const [what, there] of Object.entries({ eyes, carrot: c, arms })) if (there) came[what] ??= desk.clock - from; };
        await desk.play(2500, 40); desk.each = null;
        assert.ok(came.eyes >= WAKES - 40 && came.eyes <= WAKES + 150, `the first of it after ${came.eyes} ms`);
        assert.ok(came.eyes < came.carrot && came.carrot < came.arms, JSON.stringify(came));
        assert.ok(came.arms <= WAKES + FACE, `the arms after ${came.arms} ms`);
        assert.ok(looks(desk, man).carrot, 'it has lost its face');
      };
      await desk.holds(man, between(random, 5, 7)); desk.mouse.up(); await desk.play(300); away(desk);
      await wakes();
      // On the third one, and no longer on the second.
      const second = desk.top(man);
      await desk.holds(man, between(random, 4, 6)); desk.mouse.up(); await desk.play(400); away(desk);
      assert.equal(man.stack.length, 3);
      await wakes();
      assert.deepEqual(desk.find(carrot, { ...second, r: second.r * 0.6 }), [], 'the one in the middle still has a face');
      await desk.lifts(man); await desk.frame();
      assert.equal(man.stack.length, 2);
      await desk.lifts(man).catch(() => {});
      desk.mouse.up(); away(desk);
      if (man.stack.length === 1 && desk.own().includes(man)) { await desk.play(100); const { carrot: c, eyes } = looks(desk, man); assert.ok(!c && !eyes, 'one ball alone, and it still has a face'); }
    } finally { await desk.close(); }
  });
});

test('its face goes where the pointer is, within 250 points; further away, and when that has rested for long, it looks ahead; and at rest nothing asks for frames', async () => {
  await eachSeed('gaze', 12, async (random, seed) => {
    const desk = await quiet(seed), { S, unit, mouse } = desk;
    try {
      const man = await desk.stack(620 * unit, [8, between(random, 6, 8)]);
      away(desk); await desk.play(4 * SECOND);
      const ahead = looks(desk, man), t = desk.top(man), level = () => desk.runtime.inspect.weatherLevel(), reach = p => Math.hypot(p.x - t.x, p.y - t.y);
      assert.ok(Math.abs(ahead.eyes[0]) < 0.12, `it doesn't look ahead: ${JSON.stringify(ahead)}`);
      assert.equal(level(), 'still');
      for (let i = 0; i < 3; i++) {
        // (To a side, for a little up or down shows less than a pixel in a small face.)
        const far = between(random, Math.max(60, 2.5 * t.r / unit), WITHIN - 20) * unit, angle = between(random, -0.5, 0.35), side = random() < 0.5 ? -1 : 1, p = { x: t.x + side * Math.cos(angle) * far, y: t.y + Math.sin(angle) * far };
        await mouse.drag(p, 300);
        await desk.play(1200);
        const now = looks(desk, man);
        assert.ok((now.carrot[0] - ahead.carrot[0]) * side > 0.15 && (now.eyes[0] - ahead.eyes[0]) * side > 0.08, `the pointer is ${far / unit} points to the ${side < 0 ? 'left' : 'right'}, and it looks at ${JSON.stringify(now)}`);
        assert.equal(level(), 'still', `the pointer rests for more than a second at ${reach(p) / unit} points`);
      }
      // Forgotten, when it doesn't move any more.
      await desk.play(FORGETS + 2 * SECOND, 100);
      assert.ok(Math.abs(looks(desk, man).eyes[0] - ahead.eyes[0]) < 0.12, 'it still looks at a pointer that rests');
      // And further away it is nobody's business.
      const side = random() < 0.5 ? -1 : 1; await mouse.drag({ x: t.x + side * (WITHIN * gaze.keeps + 40) * unit, y: t.y }, 300); await desk.play(1500);
      assert.ok(Math.abs(looks(desk, man).eyes[0] - ahead.eyes[0]) < 0.12, 'it looks at a pointer that is far away');
      assert.equal(level(), 'still');
    } finally { await desk.close(); }
  });
});

test('with the pointer at rest it lies there as the snow does: no frame is asked for, and its boxes don\'t change', async () => {
  await eachSeed('rest', 6, async (random, seed) => {
    const desk = await quiet(seed), its = () => JSON.stringify(desk.regions().filter(r => /^snowman/.test(r.id)));
    try {
      const man = await desk.stack(620 * desk.unit, [8, 6]);
      away(desk); await desk.play(30 * SECOND, 100);
      const boxes = its();
      desk.each = () => assert.deepEqual([desk.runtime.inspect.weatherLevel(), its()], ['still', boxes]);
      await desk.play(2 * MINUTE, 200);
      assert.ok(desk.own().includes(man));
    } finally { await desk.close(); }
  });
});

const its = man => { const { dc, top, tall, across } = man.balls.at(-1), s = man.s; return { x: man.x + dc * s, y: man.y + (top + tall / 2) * s, r: Math.max(tall, across) / 2 * s }; };
// Two who stand in the snow as far from each other as they like it, on a window that has so much room (in units) below what is over it.
async function pair(random, seed, { room = 60, ago, ...more }) {
  const [size, unit] = SIZES[seed % SIZES.length], S = size * unit, x = between(random, 350, 750) * unit, top = Math.round(room * S / unit);
  const desk = await handDesk({ who: ['clawd', 'bit'], size, unit, high: 900, seed: `pair ${seed}`, windows: { a: [60, top, 1140, Math.max(top + 60, 800)] }, ago, ...more, chosen: { balls: false, ...more.chosen } });
  desk.world.place('clawd', 'a:top', x); desk.world.place('bit', 'a:top', x + between(random, 34, 56) * S);
  await desk.play(3 * SECOND);                    // (A page that has just opened still puts them where they are.)
  const [a, b] = ['clawd', 'bit'].map(desk.me);
  return { desk, a, b, offer: () => hooks.weather.builds(a, b) ?? hooks.weather.builds(b, a) };
}
// How deep it lies from one to the other, on average.
const thick = desk => { const { x: from } = desk.me('clawd'), { x: to } = desk.me('bit'); let all = 0; for (let i = 0; i <= 20; i++) all += hooks.weather.depthAt(desk.edge('a'), from + (to - from) * i / 20); return all / 21; };
// (Now and then they find as they begin that it can't be just now. Then they ask again, as they do while they rest.)
async function built(desk, a, script, offer) {
  for (let i = 0; i < 40 && !desk.men().some(man => !man.own); i++) {
    if (script && a.idle) { const now = script; desk.runtime.commands.run(a, g => now(g)); }
    await desk.play(SECOND);
    script = a.idle ? offer() : null;
  }
  const man = desk.men().find(one => !one.own);
  await desk.until(() => !man.site && a.idle, 60 * SECOND);
  return man;
}

test('two of them build one in a snowfall: not before it has snowed for 80 s, by three minutes at the latest they may, and once it stands not another one, but beside a big one in time a tiny one', async () => {
  const [first, late] = BEGINS, firsts = [];
  await eachSeed('begins', 12, async (random, seed) => {
    // (Every other time snow of an earlier fall lies there: then it is deep enough from the start.)
    const old = seed % 2, { desk, a, offer } = await pair(random, seed, { ago: old ? 4.98 * MINUTE : between(random, 10, 70) * SECOND }), size = Object.keys(KINDS)[Math.floor(seed / 2) % 3];
    try {
      only(size);
      if (old) { await desk.dry(); desk.snows({ balls: false }); await desk.play(100); }
      const snows = () => Date.now() - desk.started;
      let script = null;
      while (!(script = offer())) { if (snows() > first + late && thick(desk) < KINDS[size].deep + 0.5) return; assert.ok(snows() < first + late + 2 * SECOND, `after ${Math.round(snows() / SECOND)} s of snow they still may not`); await desk.play(SECOND, 100); }
      assert.ok(snows() >= first, `they may after ${Math.round(snows() / SECOND)} s of snow`);
      firsts.push(Math.round(snows() / 10000));
      const man = await built(desk, a, script, offer);
      assert.ok(man.look.size === size && man.balls.length === (size === 'big' ? 3 : 2) && man.shown);
      const stands = Date.now();
      while (hooks.weather.falling() && (size !== 'big' || Date.now() - stands < beside.stood[0] - 5 * SECOND)) { assert.ok(!offer(), `another one, after ${Math.round(snows() / SECOND)} s`); await desk.play(SECOND, 100); }
      assert.equal(desk.men().length, 1);
    } finally { only(); await desk.close(); }
  });
  if (!process.env.HAND_SEED) assert.ok(new Set(firsts).size > 2, `always at the same time: ${firsts}`);
});

test('where a big one doesn\'t fit above the snow they build a small one, where that doesn\'t a tiny one, where none does none; and none of its balls is over the top of the screen or on a window above', async () => {
  const { tiny, small, big } = ROOM;
  await eachSeed('room', 24, async (random, seed) => {
    const [from, to, size, ...all] = [[big + 0.7, big + 5, 'big', 'big'], [small + 0.7, big - 0.7, 'small', 'small', 'big'], [tiny + 0.7, small - 1.5, 'tiny'], [12, tiny - 1.5, null]][Math.floor(seed / 2) % 4], room = between(random, from, to), above = seed % 2;
    const [scale, unit] = SIZES[seed % SIZES.length], S = scale * unit, limit = above ? 240 * unit : 0, top = limit / unit + Math.round(room * S / unit);
    const { desk, a, b } = await pair(random, seed, { room, ago: 3 * MINUTE + 5 * SECOND, windows: { a: [60, top, 1140, Math.max(top + 60, 800)] } });
    // (Somebody asks for it: then it may also be of the size that the last one had.)
    const offer = () => hooks.weather.builds(a, b, 'any') ?? hooks.weather.builds(b, a, 'any');
    try {
      only(...all);                                      // (none said: any)
      // (That window comes when the snow is there already: below it there would be little. It is in front; where theirs is, they stand before it.)
      if (above) { desk.windows.over = [100, 60, 1100, 240]; await desk.play(SECOND); }
      let script = null;
      for (let i = 0; i < 40 && !(script = offer()); i++) await desk.play(SECOND, 100);
      const said = `${room.toFixed(1)} units of room below ${above ? 'a window' : 'the top of the screen'}`;
      // (Where it is deep enough for one: it lies in hills and hollows.)
      if (size && !script && thick(desk) < KINDS[size].deep + 0.5) return;
      assert.equal(!!script, !!size, said);
      if (!script) return;
      let highest = Infinity;
      desk.each = () => { for (const man of desk.men()) if (man.balls?.length) highest = Math.min(highest, man.y + Math.min(...man.balls.map(one => one.top)) * man.s); };
      const man = await built(desk, a, script, offer);
      await desk.play(2 * SECOND);
      assert.deepEqual([man.look.size, man.balls.length], [size, size === 'big' ? 3 : 2], said);
      assert.ok(highest >= limit, `${said}: a ball is ${(limit - highest) / S} units too high`);
    } finally { only(); await desk.close(); }
  });
});

test('a snowman of the companions takes no press, and its face follows the pointer as well', async () => {
  await eachSeed('theirs', 6, async (random, seed) => {
    const { desk, a, offer } = await pair(random, seed, { ago: 3 * MINUTE + 5 * SECOND });
    try {
      let script = null;
      await desk.until(() => (script = offer()), MINUTE, 100);
      const man = await built(desk, a, script, offer), { mouse, unit } = desk;
      await desk.dry();
      const t = its(man), face = () => { const all = desk.find(carrot, { ...t, r: 1.7 * t.r }); return all.reduce((sum, [x]) => sum + x, 0) / all.length - t.x; }, seen = [];
      for (const side of [-1, 1]) {
        await mouse.drag({ x: t.x + side * 60 * unit, y: 20 * unit }, 100);
        await mouse.drag({ x: t.x + side * between(random, 60, WITHIN - 60) * unit, y: t.y }, 300);
        await desk.play(1500); seen.push(face());
        assert.equal(desk.runtime.inspect.weatherLevel(), 'still', 'frames for a pointer that rests');
      }
      assert.ok(seen[1] - seen[0] > 0.3 * t.r, `its carrot is at ${seen} with the pointer to the left and to the right`);
      for (const one of man.balls) {
        const p = { x: man.x + one.dc * man.s, y: man.y + (one.top + one.tall / 2) * man.s };
        await mouse.drag(p, 100); await desk.play(100);
        assert.ok(!/^snow/.test(mouse.down()?.thing), 'it took a press'); mouse.to({ x: p.x + 10 * desk.S, y: p.y }); await desk.frame(); mouse.up();
      }
      assert.ok(desk.men().includes(man) && man.shown);
    } finally { await desk.close(); }
  });
});

test('one who is near brings it a hat or a scarf, once, 5 to 20 s after its face; never where the pointer is, and never while the person works', async () => {
  const came = [];
  await eachSeed('gift', 8, async (random, seed) => {
    const how = ['nobody there', 'the pointer beside it', 'the person works', 'the pointer comes'][seed % 4], [size, unit] = SIZES[seed % SIZES.length], S = size * unit, x = 620 * unit;
    const desk = await handDesk({ who: ['clawd', 'bit'], size, unit, high: 900, seed: `gift ${seed}`, windows: { a: A }, ago: 4.98 * MINUTE });
    try {
      for (const [id, side] of [['clawd', -1], ['bit', 1]]) desk.world.place(id, 'a:top', x + side * between(random, 40, 60) * S);
      await desk.dry();
      const man = await desk.stack(x, [8, 7]), { mouse } = desk, gifts = [], at = desk.top(man);
      for (const id of ['clawd', 'bit']) desk.rests(id);
      const near = { x: at.x + (random() < 0.5 ? -1 : 1) * between(random, 0.7, 0.9) * ALOOF * S, y: at.y };
      if (how === 'the pointer beside it') { await mouse.drag({ x: near.x, y: 40 }, 200); await mouse.drag(near, 100); } else away(desk);
      let gift = null, works = how === 'the person works', typed = 0;
      desk.each = () => {
        if (works && desk.now - typed > 900) { typed = desk.now; desk.hears({ type: 'key' }); }
        if (!!man.gift !== !!gift) { gift = man.gift; if (gift) gifts.push(desk.clock - man.woke); }
      };
      await desk.until(() => man.woke, 5 * SECOND);
      if (how === 'the pointer beside it' || how === 'the person works') {
        // (Its pointer must have moved now and then to be somebody's.)
        for (let i = 0; i < 25; i++) { if (how === 'the pointer beside it') mouse.to({ x: near.x + (i % 2) * unit, y: near.y }); await desk.play(2 * SECOND); }
        assert.deepEqual([gifts, !!man.gets?.color], [[], false], how);
        works = false; away(desk);
        await desk.until(() => gifts.length, GIFT[1] + 15 * SECOND);
      } else {
        await desk.until(() => gifts.length, GIFT[1] + 5 * SECOND);
        assert.ok(gifts[0] >= GIFT[0], `after ${gifts[0]} ms`); came.push(gifts[0]);
      }
      if (how === 'the pointer comes') {
        await desk.play(between(random, 0, 1200));
        const had = man.gets.at === null;
        mouse.to({ x: near.x, y: 40 }); await mouse.drag(near, 60);
        await desk.play(1500);
        if (!had) assert.ok(!man.gift, 'it still comes with it, and the pointer is right there');
        away(desk);
      }
      await desk.until(() => man.gets.at === null && !man.gift, 90 * SECOND);
      const count = gifts.length;
      await desk.play(MINUTE, 50);
      assert.equal(gifts.length, count, `${how}: another one`);
      // (One of them may just be keeping it company, or building a tiny one beside it.)
      await desk.until(() => ['clawd', 'bit'].every(id => desk.me(id).idle), MINUTE);
      for (const id of ['clawd', 'bit']) assert.deepEqual(leftOn(desk.me(id)), [], id);
      assert.deepEqual([desk.errors, desk.odd, man.stack.length], [[], [], 2]);
    } finally { await desk.close(); }
  });
  if (!process.env.HAND_SEED) assert.ok(Math.max(...came) - Math.min(...came) > SECOND, `always after ${came} ms`);
});

// All the snow there is: what lies there, trodden or not, in units times columns, and what the balls are made of (each holds `gains` of what it took, as r²).
const lying = heap => { let all = 0; for (let c = 0; c < heap.n; c++) all += heap.h[c] + (heap.trod[c] ?? 0); return all; };
const inBalls = desk => [...desk.own().flatMap(man => man.stack.map(one => one.r)), desk.ball()?.r ?? 0].reduce((sum, r) => sum + r * r / balls.gains, 0);
test('snow is only moved: pressed out, carried, set down, stacked and taken off again it is as much as before, and however a ball ends never more', async () => {
  await eachSeed('counted', 14, async (random, seed) => {
    const desk = await quiet(seed), { S, unit, mouse } = desk, acts = [];
    try {
      await desk.play(MINUTE, SECOND);
      const heap = (await desk.stack(620 * unit, [null])).heap, all = () => lying(heap) + inBalls(desk), close = (a, b) => Math.abs(a - b) < 1e-6 * b + 1e-3;
      let now = all();
      const same = () => { const next = all(); assert.ok(close(next, now), `after ${acts.join(', ')}: ${now} units of snow, and now ${next}`); };
      const less = () => { const next = all(); assert.ok(next <= now + 1e-3, `after ${acts.join(', ')}: ${now} units of snow, and now ${next}`); now = next; };
      for (let i = 0; i < 7; i++) {
        const men = desk.own(), man = oneOf(random, men), high = man && man.stack.length > 1, what = oneOf(random, ['set down', 'on it', 'on it', ...(high ? ['taken off', 'taken off'] : []), 'dropped', 'thrown']);
        acts.push(what);
        if (what === 'taken off') {
          await desk.lifts(man); await desk.play(200); same();
          // (Down again on the snow, or back on it.)
          if (random() < 0.5 && desk.own().length < 3) await desk.carries({ x: between(random, 220, 1100) * unit, y: A[1] * unit - (desk.ball().r + 5) * S });
          else { const seat = desk.seat(man, desk.ball().r); await desk.carries(seat); }
        } else {
          // (After some of that no hill is left that is wide enough.)
          try { await desk.takes({ way: random() * 0.6, ms: between(random, 100, 700) }); } catch (e) { if (/^Still waiting/.test(e.message)) break; throw e; }
          same();
          if (what === 'on it' && man) { const seat = desk.seat(man, desk.ball().r); if (seat.y - desk.ball().r * S > 0) await desk.carries(seat); }
          else if (what === 'set down') await desk.carries({ x: between(random, 220, 1100) * unit, y: A[1] * unit - (desk.ball().r + 5) * S });
          else await desk.carries({ x: between(random, 300, 1000) * unit, y: 150 * unit });
        }
        same();
        if (what === 'thrown') await mouse.drag({ x: mouse.at.x + (random() < 0.5 ? -1 : 1) * 40 * S, y: mouse.at.y }, 150);
        const count = desk.own().reduce((sum, one) => sum + one.stack.length, 0);
        mouse.up(); away(desk);
        await desk.until(() => !desk.ball(), 6 * MINUTE, 50);
        await desk.play(1500, 50);
        // (One that lies there now where nothing went lies there with all its snow; else something burst or sank.)
        if (desk.own().reduce((sum, one) => sum + one.stack.length, 0) === count + 1) same(); else less();
      }
    } finally { await desk.close(); }
  });
});

test('of what bursts on the snow two fifths come back to it, and the rest is gone', async () => {
  await eachSeed('bursts', 6, async (random, seed) => {
    const desk = await quiet(seed), { S, unit } = desk;
    try {
      await desk.play(MINUTE, SECOND);
      const { heap } = await desk.stack(400 * unit, [6]), all = () => lying(heap) + inBalls(desk), before = all();
      await desk.takes({ way: 0.4, ms: 300 });
      const { r } = desk.ball();
      await desk.carries({ x: 800 * unit, y: (A[1] - 40) * unit - 40 * S }); desk.mouse.up(); await desk.play(3 * SECOND);
      const took = r * r / balls.gains, back = took - (before - all());
      assert.equal(desk.ball(), null);
      assert.ok(Math.abs(back - 0.4 * took) < 0.01 * before, `${back.toFixed(1)} of the ${took.toFixed(1)} units in it came back`);
    } finally { await desk.close(); }
  });
});
