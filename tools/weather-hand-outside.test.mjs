// A person's hand in the snow (engine/weather/press.js, ball.js, stacks.js), held against what was promised for it and never against the code: whatever somebody does there, and whatever the windows do
// meanwhile, a box that takes presses lies on snow, on a ball or on the uppermost one of a stack that can be seen there, and nowhere near what a person needs of the windows. The hand can lose everything
// at any moment. And the snow is only moved, never made. The page and what is drawn on it: tools/lib/hand-desk.mjs. One seed again: HAND_SEED=7 node --test tools/weather-hand-outside.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { between, eachSeed, handDesk, hooks, MINUTE, oneOf, SECOND, SNOW_WEATHER } from './lib/hand-desk.mjs';      // (first: it brings the page)
import { leftOn } from './lib/left-on.mjs';

// What was measured on real computers and agreed on, in points: where a window is pulled at to make it larger, and its title bar. And how many of everything there are.
const ABOVE = 6, ENDS = 14, BESIDE = 8, TITLE = 44, DEEP = 3, HIGH = 12, HILLS = 4, EACH = 2, STACKS = 3, BALLS = 3, PARTS = 3, STILL = 500, AGAIN = 10 * SECOND, BEGINS = 3;
const SIZES = [[2, 1], [3, 1], [5, 1], [8, 1], [2, 2], [3, 2], [5, 2], [8, 2]], NEAR = 0.02;
const boxOf = ({ x, y, width, height }) => ({ l: x, t: y, r: x + width, b: y + height }), isHill = r => /^snow-\d$/.test(r.id);
const meet = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > NEAR && Math.min(a.b, b.b) - Math.max(a.t, b.t) > NEAR;
const inside = (box, { x, y }) => x >= box.l && x <= box.r && y >= box.t && y <= box.b;
// One is just coming to its place there, or came a moment ago. (Then a box is where it will lie: a test of its own.)
const coming = (desk, man) => man.stack.some(ball => ball.comes) || desk.clock - man.set < 1000;
const inHand = desk => desk.ball()?.state === 'inHand';
const middle = ({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 });
const some = (random, { x, y, width, height }) => ({ x: x + random() * width, y: y + random() * height });

// What is wrong with a box over a hill, as a list of words. It belongs to the edge below it for which the least is wrong (the bottom of the screen is one, too).
function hillFaults(desk, part, stirred = new Map()) {
  const u = desk.unit, box = boxOf(part), wrong = [];
  let best = null;
  for (const own of [...desk.seen, { id: 'floor', z: -1, l: 0, r: desk.W, t: desk.H - 20 * u }]) {
    if (own.t < box.b || own.l > box.r || own.r < box.l) continue;
    const said = [];
    if (box.b > own.t - ABOVE * u + NEAR) said.push(`only ${(own.t - box.b) / u} points above ${own.id}`);
    if (box.l < own.l + ENDS * u - NEAR || box.r > own.r - ENDS * u + NEAR) said.push(`${(box.l - own.l) / u} and ${(own.r - box.r) / u} points from the ends of ${own.id}`);
    if (desk.clock - (stirred.get(own.id) ?? -Infinity) < STILL) said.push(`${own.id} moved ${desk.clock - stirred.get(own.id)} ms ago`);
    // (All the way down to the edge: snow lies there, and it isn't in the air.)
    let bare = 0;
    for (let x = box.l; x < box.r + desk.S; x += desk.S) for (let y = own.t - 0.5; y > box.t; y -= desk.S / 2) if (!desk.shows(Math.max(box.l + 0.5, Math.min(x, box.r - 0.5)), y)) bare++;
    if (bare) said.push(`${bare} places without snow on ${own.id}`);
    for (const w of desk.seen) {
      if (w.id === own.id) continue;
      if (w.z > own.z && meet(box, w)) said.push(`over ${w.id}, in front of ${own.id}`);
      const m = BESIDE * u, all = { l: w.l - m, r: w.r + m, t: w.t - ABOVE * u, b: w.b + m };
      for (const [what, zone] of Object.entries({ 'title bar': { ...all, b: w.t + TITLE * u }, left: { ...all, r: w.l + m }, right: { ...all, l: w.r - m }, 'lower edge': { ...all, t: w.b - m } })) if (meet(box, zone)) said.push(`at the ${what} of ${w.id}`);
    }
    if (!best || said.length < best.length) best = said;
  }
  if (box.l < 0 || box.t < 0 || box.r > desk.W || box.b > desk.H) wrong.push('outside of the screen');
  if (desk.over.some(([l, t, r, b]) => meet(box, { l: l * u, t: t * u, r: r * u, b: b * u }))) wrong.push('over a palette');
  return [...wrong, ...best ?? ['over no edge']];
}
// And with one over a ball. (What is just coming to its place there has tests of its own. Its corners may be off by two units, since the ball is round and gives a little under a finger, and one at the screen's end hangs out of it together with its window: the app counts only what is on the screen.)
function ballFaults(desk, id, part) {
  const box = boxOf(part), wrong = [], { S } = desk, man = id === 'snowball' ? null : desk.own().filter(m => m.shown).find(m => { const { x, y, r } = desk.top(m); return Math.hypot(x - Math.max(box.l, Math.min(x, box.r)), y - Math.max(box.t, Math.min(y, box.b))) < r / 2; });
  if (id !== 'snowball' && !man) return desk.own().some(m => coming(desk, m)) ? [] : ['on no uppermost ball'];
  const sets = man && coming(desk, man);
  const by = Math.max(0.5, Math.min(2 * S, part.width / 2 - 0.5, part.height / 2 - 0.5));
  if (!sets) for (const x of [box.l + by, (box.l + box.r) / 2, box.r - by]) for (const y of [box.t + by, (box.t + box.b) / 2, box.b - by]) if (!desk.shows(x, y)) wrong.push(`nothing is drawn at ${x}, ${y}`);
  if (box.r < 0 || box.b < 0 || box.l > desk.W || box.t > desk.H) wrong.push('outside of the screen');
  const owner = (man ? man.heap : desk.ball()?.on?.heap)?.owner, own = desk.seen.find(w => w.id === owner);
  if (own && !sets) for (const w of desk.seen) if (w.z > own.z && meet(box, w)) wrong.push(`over ${w.id}, in front of ${own.id}`);
  if (!desk.mouse.pressed && desk.over.some(([l, t, r, b]) => meet(box, { l: l * desk.unit, t: t * desk.unit, r: r * desk.unit, b: b * desk.unit }))) wrong.push('over a palette');
  return wrong;
}
// All of it that can be said of a moment. `stirred`: when each window moved last.
function look(desk, stirred) {
  const regions = desk.regions(), hills = regions.filter(isHill), wrong = [], say = (id, list) => { for (const what of list) wrong.push(`${id}: ${what}`); };
  if (hills.length > HILLS || hills.some(r => r.parts.length > EACH)) wrong.push(`${hills.map(r => r.parts.length)} boxes on hills`);
  if (hills.some(r => !r.lets)) wrong.push('a hill that does not give way');
  if (regions.filter(r => /^snowman/.test(r.id)).length > STACKS || regions.some(r => !isHill(r) && r.parts.length > PARTS)) wrong.push('too many boxes on balls');
  if (inHand(desk) && !desk.mouse.pressed) wrong.push('in the hand with no button down');
  if (desk.own().length > STACKS || desk.own().some(man => man.stack.length > BALLS)) wrong.push(`${desk.own().map(man => man.stack.length)} balls on one another`);
  if (!hooks.weather?.on() && regions.length) wrong.push('boxes without weather');
  if (desk.errors.length || desk.odd.length) wrong.push(...[...desk.errors, ...desk.odd].map(e => e.stack));
  // (While something is in the hand nobody else can press, and all boxes stay as they were.)
  if (!desk.mouse.pressed) {
    for (const r of regions) for (const part of r.parts) say(r.id, isHill(r) ? hillFaults(desk, part, stirred) : ballFaults(desk, r.id, part));
    const all = regions.flatMap(r => r.parts.map(part => ({ id: r.id, box: boxOf(part) })));
    // (Two balls that lie against each other may meet by less than one of the squares they are drawn with: they stand on whole pixels, each for itself.)
    const touch = (a, b) => [a, b].every(({ id }) => /^snowman-/.test(id)) && Math.min(a.box.r, b.box.r) - Math.max(a.box.l, b.box.l) < desk.S;
    for (const [i, a] of all.entries()) for (const b of all.slice(0, i)) if (meet(a.box, b.box) && !touch(a, b) && (a.id !== b.id || /^snow-/.test(a.id)) && !desk.own().some(man => coming(desk, man))) wrong.push(`${a.id} over ${b.id}`);
  }
  return wrong;
}

// A window that nobody can miss, and some others. In points.
const someWindow = random => { const w = Math.round(between(random, 80, 700)), h = Math.round(between(random, 60, 450)), l = Math.round(between(random, -60, 1100)), t = Math.round(between(random, 20, 700)); return [l, t, l + w, t + h]; };
function someWindows(random) {
  const l = Math.round(between(random, -40, 250)), big = [l, Math.round(between(random, 110, 560)), l + Math.round(between(random, 500, 1000)), 760], all = { big };
  for (let i = Math.floor(random() * 4); i > 0; i--) all[`w${i}`] = someWindow(random);
  return all;
}
// Snow that has come down and lies there (some more of it settles).
const lies = async desk => { await desk.until(() => !hooks.weather.falling(), MINUTE, 100); await desk.play(2 * SECOND, 100); };
// To a hill, as a person comes there: what of it can be pressed.
async function toHill(desk, random, wide = 0) {
  desk.mouse.to({ x: 3, y: 3 });
  await desk.until(() => desk.regions().some(r => isHill(r) && r.parts.some(q => q.width > wide)), 15 * SECOND);
  await desk.play(200);
  const hill = oneOf(random, desk.regions().filter(r => isHill(r) && r.parts.some(q => q.width > wide))), part = oneOf(random, hill.parts.filter(q => q.width > wide));
  return { hill, part };
}
async function takes(desk, random, { way = 0.6, ms = 500 } = {}) {
  const { part } = await toHill(desk, random, 30 * desk.unit), y = part.y + part.height / 2;
  desk.mouse.press({ x: part.x + 5, y });
  await desk.mouse.drag({ x: part.x + 5 + Math.max(8 * desk.unit, (part.width - 10) * way), y }, ms);
  return inHand(desk);
}

test('whatever the hand and the windows do, each box lies on what can be seen there, away from the windows\' own edges, and nothing stays in the hand', async () => {
  const seen = { hills: 0, stacks: 0, hand: 0, pressed: 0 };
  await eachSeed('hand', 20, async (random, seed) => {
    const [size, unit] = SIZES[seed % 8], alive = seed % 5 === 0, who = alive ? ['clawd', 'fox'] : ['bit'];
    const desk = await handDesk({ who, alive, size, unit, seed: `hand ${seed}`, windows: someWindows(random), ago: oneOf(random, [2, 4, 4.5, 4.98]) * MINUTE, chosen: { bottom: random() < 0.4 } });
    try {
      const stirred = new Map(), acts = [];
      let was = {}, held = null, count = 0, same = '', calm = 0;
      const check = desk.each = () => {
        for (const w of desk.seen) { const old = was[w.id]; if (old && (Math.abs(old.l - w.l) > 1 || Math.abs(old.t - w.t) > 1)) stirred.set(w.id, desk.clock); }
        was = Object.fromEntries(desk.seen.map(w => [w.id, w]));
        // (As long as nothing moves it is enough to look now and then.)
        const now = JSON.stringify([desk.regions(), desk.seen, desk.own().length, desk.mouse.pressed, inHand(desk)]);
        if (now === same && ++calm % 5) return;
        same = now;
        const wrong = look(desk, stirred), its = held && inHand(desk) && desk.regions().find(r => r.id === held.id);
        if (its && JSON.stringify(its.parts) !== held.parts) wrong.push(`${held.id} has other boxes while it is held`);
        seen.hills += desk.regions().filter(isHill).length; seen.stacks += desk.own().length; seen.hand += inHand(desk);
        assert.deepEqual(wrong, [], `after ${acts.slice(-8).join(', ')} (${desk.now - desk.began} ms)`);
      };
      const id = () => oneOf(random, Object.keys(desk.windows)), { mouse } = desk;
      const press = button => {
        const { at } = mouse, on = desk.regions().filter(r => r.parts.some(q => inside(boxOf(q), at))), took = mouse.down(button);
        // (What takes a press is what the host was told of, and nothing else; `over`: one that was on its way when the box went.)
        if (took?.thing && !took.over) assert.ok(on.some(r => r.id === took.thing), `${took.thing} took a press where it had no box`);
        // (Another button than the left on somebody who stands in it is the host's: its menu opens there.)
        const theirs = button && desk.world.runtime.inspect.cast.some(({ bbox: b }) => b && at.x >= b.l && at.x <= b.r && at.y >= b.t && at.y <= b.b);
        if (on.length && !(theirs && !took)) { assert.ok(took, `nobody took a press on ${on.map(r => r.id)}`); seen.pressed++; }
        held = took?.thing && !took.over ? { id: took.thing, parts: JSON.stringify(desk.regions().find(r => r.id === took.thing)?.parts) } : null;
      };
      const does = {
        async aim() { const r = oneOf(random, desk.regions()); if (r) await mouse.drag(some(random, oneOf(random, r.parts)), 120); },
        async goes() { await mouse.drag({ x: random() * desk.W, y: random() * desk.H }, between(random, 40, 300)); },
        async press() { if (mouse.pressed) return; await does.aim(); press(random() < 0.12 ? 2 : 0); },
        async drag() { const { x, y } = mouse.at; await mouse.drag({ x: x + between(random, -300, 300) * unit, y: y + between(random, -40, 40) * unit }, between(random, 50, 500)); },
        async up() { mouse.up(); held = null; check(); },
        async click() { if (mouse.pressed) return; await does.aim(); press(0); if (random() < 0.5) await desk.play(60); await does.up(); },
        // One out of a hill, set down beside or on another one, or thrown.
        async ball() {
          await does.up();
          const r = oneOf(random, desk.regions().filter(isHill));
          if (!r) return;
          mouse.to({ x: 3, y: 3 }); await desk.play(150); mouse.to(some(random, oneOf(random, r.parts))); press(0);
          await does.drag();
          if (!inHand(desk)) return;
          const on = random() < 0.7 && oneOf(random, desk.own()), high = desk.ball().r * desk.S;
          if (on) { const t = desk.top(on), y = Math.max(5, t.y - t.r - high); await mouse.drag({ x: t.x + between(random, -0.6, 0.6) * t.r, y: Math.max(3, y - 30 * unit) }, 250); await mouse.drag({ x: mouse.at.x, y }, 100); }
          else await mouse.drag({ x: mouse.at.x + between(random, -100, 100) * unit, y: mouse.at.y - high - 20 * unit }, 200);
          if (random() < 0.7) await desk.play(250);
          await does.up();
        },
        async wheel() { mouse.wheel(); }, async out() { mouse.out(); }, async key() { desk.hears({ type: 'key' }); }, async cancel() { mouse.cancel(); held = null; },
        async second() { assert.ok(!mouse.pressed || !inHand(desk) || !desk.hears({ type: 'down', pointerId: 2, x: random() * desk.W, y: random() * desk.H }), 'a second pointer took something'); },
        async moves() { const it = id(), n = oneOf(random, [1, 1, 8]), dx = Math.round(between(random, -150, 150) / n), dy = Math.round(between(random, -100, 100) / n); for (let i = 0; it && i < n; i++) { desk.windows[it] = desk.windows[it].map((v, k) => v + (k % 2 ? dy : dx)); await desk.frame(); } },
        async wider() { const it = id(); if (it) { const [l, t, r, b] = desk.windows[it]; desk.windows[it] = [l, t, Math.max(l + 40, r + Math.round(between(random, -120, 120))), b]; } },
        async raise() { const it = id(); if (it) desk.raise(it); },
        async closes() { const it = id(); if (it && it !== 'big') delete desk.windows[it]; },
        async opens() { if (Object.keys(desk.windows).length < 6) desk.windows[`n${++count}`] = someWindow(random); },
        async palette() { desk.over = random() < 0.4 ? [] : [someWindow(random)]; },
        async waits() { await desk.play(between(random, 100, 2500)); },
        async sleeps() { desk.world.pass(oneOf(random, [10 * SECOND, 20 * MINUTE])); },
        async clock() { desk.shift += oneOf(random, [-60, 1, 45]) * MINUTE; },
        async snows() { desk.choose({ started: Date.now() }); },
        async bottom() { desk.choose({ bottom: random() < 0.5 }); },
        async off() { desk.choose(oneOf(random, [{ kind: 'off' }, { balls: false }])); held = null; assert.deepEqual(desk.regions(), [], 'boxes of what is switched off'); await desk.play(between(random, 0, SECOND)); assert.deepEqual(desk.regions(), []); desk.choose({ kind: 'snow', balls: true, started: Date.now() - 4.8 * MINUTE }); },
        async pause() { desk.runtime.pause(); held = null; assert.deepEqual(desk.regions(), [], 'boxes while the app is paused'); mouse.up(); desk.world.pass(between(random, 0, MINUTE)); desk.runtime.resume(); },
        async size() { held = null; desk.runtime.setOptions({ size: oneOf(random, [2, 2.5, 3, 5, 8]) }); },
        async screen() { desk.W = Math.round(between(random, 800, 1500)) * unit; desk.H = Math.round(between(random, 600, 950)) * unit; },
        async nobody() { held = null; for (const one of who) desk.runtime.setOnScreen(one, false); await desk.frame(); await desk.frame(); assert.deepEqual(desk.regions(), [], 'boxes with nobody there'); for (const one of who) desk.runtime.setOnScreen(one, true); },
      };
      const often = { aim: 4, goes: 4, press: 10, drag: 10, up: 7, click: 4, ball: 14, wheel: 2, out: 1, key: 1, cancel: 1, second: 1, moves: 4, wider: 1, raise: 1, closes: 1, opens: 1, palette: 1, waits: 9, sleeps: 0.4, clock: 0.3, snows: 0.5, bottom: 0.4, off: 0.5, pause: 0.7, size: 0.3, screen: 0.3, nobody: 0.3 };
      const all = Object.values(often).reduce((a, b) => a + b);
      for (let i = 0; i < 80; i++) { let at = random() * all; const what = Object.keys(often).find(one => (at -= often[one]) < 0); acts.push(what); await does[what](); await desk.frame(); }
      await does.up();
      desk.choose({ kind: 'off' });
      assert.deepEqual(desk.regions(), []);
      await desk.play(SNOW_WEATHER.clearing.heaps + 2 * SECOND, 100);
      assert.equal(hooks.weather, undefined, 'the weather is still there after it was switched off');
    } finally { await desk.close(); }
  });
  // (It would be easy to keep all rules by never having a box.)
  if (!process.env.HAND_SEED) for (const [what, least] of Object.entries({ hills: 1000, stacks: 400, hand: 200, pressed: 60 })) assert.ok(seen[what] >= least, `${what}: only ${seen[what]}`);
});

test('where the sides, the title bar or the lower edge of another window cross a hill, and at both ends of its own, all that a person pulls at stays free', async () => {
  let boxes = 0;
  await eachSeed('edges', 20, async (random, seed) => {
    const [size, unit] = SIZES[seed % 8], l = 160 + Math.round(random() * 60), r = l + Math.round(between(random, 300, 900));
    const desk = await handDesk({ size, unit, seed: `edges ${seed}`, windows: { a: [l, 420, r, 760] }, ago: 4.98 * MINUTE });
    try {
      await lies(desk);
      const stirred = new Map([['a', -Infinity]]);
      for (let i = 0; i < 4; i++) {
        delete desk.windows.b;
        await desk.play(2500, 100);
        assert.deepEqual(look(desk, stirred), []);
        const parts = desk.regions().filter(isHill).flatMap(one => one.parts);
        if (!parts.length) return;
        // (One of its edges somewhere in that box, or a little beside it.)
        const part = oneOf(random, parts), x = Math.round((part.x + random() * part.width) / unit), y = part.y / unit, w = Math.round(between(random, 90, 400)), h = Math.round(between(random, 90, 300));
        const b = [[x, y - h / 2, x + w, y + h / 2], [x - w, y - h / 2, x, y + h / 2], [x - w / 2, y - between(random, -12, 60), x + w / 2, y + h], [x - w / 2, y - h, x + w / 2, y + between(random, -20, 12)]][(seed + i) % 4].map(Math.round);
        desk.windows.b = b;
        if (random() < 0.5) desk.raise('a');
        await desk.frame(); stirred.set('b', desk.clock);
        desk.each = () => assert.deepEqual(look(desk, stirred), [], `b is ${b}, ${Object.keys(desk.windows).join(' below ')}`);
        await desk.play(2500, 50); desk.each = null;
        boxes += desk.regions().filter(isHill).length;
      }
    } finally { await desk.close(); }
  });
  // (The snow is thin at both ends: none of the boxes came nearer to those than 25 points by itself.)
  if (!process.env.HAND_SEED) assert.ok(boxes > 80, `only ${boxes}`);
});

test('a click, a turn of the wheel or another button costs one press at most: that hill gives way until the pointer has left it and ten seconds are over', async () => {
  await eachSeed('gives way', 16, async (random, seed) => {
    const [size, unit] = SIZES[seed % 8], how = ['click', 'wheel', 'right button', 'nearly a drag'][seed % 4], stays = seed % 8 < 4;
    const desk = await handDesk({ size, unit, seed: `click ${seed}`, windows: { a: [160, 300, 1180, 760] }, ago: 4.98 * MINUTE });
    try {
      await lies(desk);
      const { hill, part } = await toHill(desk, random), { mouse } = desk, p = some(random, { x: part.x + 3 * unit, y: part.y, width: part.width - 6 * unit, height: part.height });
      await mouse.drag(p, 200);
      const before = desk.lies('a'), others = desk.regions().filter(r => r.id !== hill.id).map(r => r.id), from = desk.now;
      if (how === 'wheel') mouse.wheel();
      else {
        const took = mouse.down(how === 'right button' ? 2 : 0);
        assert.equal(took?.thing, hill.id);
        if (how === 'nearly a drag') mouse.to({ x: p.x + (BEGINS - 0.5) * unit, y: p.y });
        mouse.up();
      }
      assert.equal(desk.lies('a'), before, `${how} took snow away`);
      const covered = () => desk.regions().filter(isHill).some(r => r.parts.some(q => hill.parts.some(old => meet(boxOf(q), boxOf(old)))));
      assert.ok(!covered(), `${how}: the hill still has boxes`);
      assert.ok(!mouse.down(), `${how}: the next press is ours, too`); mouse.up();
      assert.equal(desk.ball(), null);
      if (!stays) await mouse.drag({ x: p.x, y: 20 }, 200);
      await desk.play(200);
      assert.deepEqual(desk.regions().filter(r => others.includes(r.id)).map(r => r.id), others, 'other hills gave way, too');
      while (desk.now - from < AGAIN - 50) { assert.ok(!covered(), `${how}: boxes again after ${desk.now - from} ms`); await desk.frame(100); }
      if (stays) {
        for (const end = desk.now + 6 * SECOND; desk.now < end; await desk.frame(100)) assert.ok(!covered(), 'boxes again though the pointer never left');
        await mouse.drag({ x: p.x, y: 20 }, 200);
      }
      await desk.play(2 * SECOND + 200);
      assert.ok(covered(), 'that hill never takes a press again');
      assert.deepEqual(look(desk), []);
    } finally { await desk.close(); }
  });
});

test('a ball is in the hand on the drag\'s third point, under the pointer, grows without a jump, and holds just what the hill gave', async () => {
  const { ball } = SNOW_WEATHER;
  await eachSeed('drag', 16, async (random, seed) => {
    const [size, unit] = SIZES[seed % 8], high = 760 - between(random, 60, 400);
    const desk = await handDesk({ size, unit, seed: `drag ${seed}`, windows: { a: [160, high, 1180, 780] }, ago: 4.98 * MINUTE });
    try {
      await lies(desk);
      const { part } = await toHill(desk, random, 60 * unit), { mouse } = desk, p = { x: part.x + between(random, 4, 20) * unit, y: part.y + random() * part.height }, S = desk.S, before = desk.lies('a');
      assert.ok(mouse.press(p)?.thing);
      mouse.to({ x: p.x + (BEGINS - 1) * unit, y: p.y }); await desk.frame();
      assert.equal(desk.ball(), null, 'a ball before it is a drag');
      mouse.to({ x: p.x + (BEGINS + 0.5) * unit, y: p.y }); await desk.frame();
      assert.ok(inHand(desk), 'no ball in the hand after three points');
      const under = () => { const { x, y, r } = desk.ball(), { at } = mouse; return Math.hypot(at.x - x, at.y - y) / S - r; };
      assert.ok(desk.ball().r >= ball.scoop.least && desk.ball().r <= ball.scoop.size + 1, `${desk.ball().r} units large at once`);
      assert.ok(under() < 1, `the pointer is ${under()} units beside it`);
      const most = Math.min(ball.most.window, ball.most.page * Math.min(desk.W, desk.H) / S / 2 + 0.5);      // (as large across as that share of the page, at the most)
      const from = desk.clock;
      let r = desk.ball().r, last = before;
      desk.each = () => {
        const now = desk.ball(), all = desk.lies('a') + now.r ** 2 / ball.gains;
        assert.ok(now.r >= r - 1e-9 && now.r <= ball.scoop.size + 1 + (desk.clock - from) / ball.scoop.swells, `from ${r} to ${now.r} units, ${desk.clock - from} ms after it was there`);
        assert.ok(Math.abs(all - before) < 1e-6 * before + 1e-6, `${before} units of snow, and now ${all} with the ball`);
        assert.ok(desk.lies('a') <= last + 1e-6, 'the hill grows');
        assert.ok(under() < 1.5, `the pointer is ${under()} units beside it`);
        r = now.r; last = desk.lies('a');
      };
      for (let i = 0; i < 6; i++) await mouse.drag({ x: between(random, part.x, part.x + part.width), y: part.y + random() * part.height }, between(random, 100, 900));
      assert.ok(r <= Math.max(most, ball.scoop.size + 1), `${r} units large, ${most} is the most`);
      assert.ok(r > ball.scoop.size, 'it did not grow');
      desk.each = null;
    } finally { await desk.close(); }
  });
});

test('let go moving it flies, let go still it lies there until the snow is gone', async () => {
  await eachSeed('lets go', 16, async (random, seed) => {
    const [size, unit] = SIZES[seed % 8], desk = await handDesk({ size, unit, seed: `go ${seed}`, windows: { a: [160, 500, 1180, 780] }, ago: 4.98 * MINUTE });
    try {
      await lies(desk);
      assert.ok(await takes(desk, random));
      const { mouse } = desk, S = desk.S, edge = 500 * unit, { throws, lies: stays } = SNOW_WEATHER.ball;
      if (seed % 2) {
        const way = random() < 0.5 ? -1 : 1, fast = Math.min(between(random, 1.5 * throws.least, throws.most) * S, desk.W * 2);
        await mouse.drag({ x: desk.W / 2, y: 250 * unit }, 400);
        await mouse.drag({ x: mouse.at.x + way * fast * 0.15, y: mouse.at.y }, 150);
        const from = desk.ball().x;
        mouse.up(); await desk.frame();
        assert.equal(desk.ball()?.state, 'flying');
        assert.ok((desk.ball().x - from) * way > 0, 'it flies the other way');
        await desk.until(() => !desk.ball() || desk.ball().state === 'lying', 10 * SECOND);
      } else {
        const x = between(random, 0.3, 0.8) * desk.W;
        await mouse.drag({ x, y: 300 * unit }, 300); await mouse.drag({ x, y: edge - (desk.ball().r + 4) * S }, 200); await desk.play(300);
        mouse.up();
        await desk.play(SECOND);
        assert.deepEqual([desk.ball(), desk.own().map(man => man.stack.length)], [null, [1]]);
        const [man] = desk.own();
        assert.ok(Math.abs(desk.top(man).x - x) < 6 * S, 'it lies somewhere else');
        await desk.play(stays.other + MINUTE, 2 * SECOND);                                          // (longer than any ball lay there before)
        assert.deepEqual(desk.own(), [man]);
        assert.ok(desk.shows(desk.top(man).x, desk.top(man).y));
        await desk.play(SNOW_WEATHER.melting.lies + SNOW_WEATHER.melting.melts + SNOW_WEATHER.snowman.melts, 10 * SECOND);
        assert.deepEqual([desk.own(), desk.regions()], [[], []], 'the snow is gone, and it is still there');
      }
    } finally { await desk.close(); }
  });
});

test('snow that only lies tells the host nothing: in a minute its boxes don\'t change once', async () => {
  await eachSeed('calm', 8, async (random, seed) => {
    const [size, unit] = SIZES[seed % 8], desk = await handDesk({ size, unit, seed: `calm ${seed}`, windows: someWindows(random), ago: 4.98 * MINUTE });
    try {
      await desk.until(() => !hooks.weather.falling(), MINUTE, 100);
      await desk.play(2 * MINUTE, 250);
      let told = 0, last = JSON.stringify(desk.regions());
      desk.told = list => { const now = JSON.stringify(list); if (now !== last) { told++; last = now; } };
      await desk.play(MINUTE, 100);
      assert.equal(told, 0);
      assert.equal(desk.runtime.inspect.weatherLevel(), 'still');
    } finally { await desk.close(); }
  });
});

test('four hills take a press at the most, with two boxes each, however much snow there is', async () => {
  await eachSeed('four', 4, async (random, seed) => {
    // (Side by side, for each keeps the snow off those below it.)
    const [size, unit] = SIZES[seed % 2 ? 1 : 5], windows = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`w${i}`, [160 + 340 * i, 700 - 90 * i, 480 + 340 * i, 760 - 90 * i]]));
    const desk = await handDesk({ size, unit, wide: 2240, seed: `four ${seed}`, windows, ago: 4.98 * MINUTE });
    try {
      let most = 0;
      await lies(desk);
      for (let i = 0; i < 6; i++) { await desk.play(SECOND); most = Math.max(most, desk.regions().filter(isHill).length); assert.deepEqual(look(desk), []); }
      assert.equal(most, HILLS);
    } finally { await desk.close(); }
  });
});

test('nothing takes a press at the bottom of the screen while a window covers all of it, also when it snows in front of that, and there again when it is gone', async () => {
  for (const [size, unit, overFull] of [[3, 1, false], [5, 2, false], [5, 2, true]]) {
    const desk = await handDesk({ size, unit, windows: {}, ago: 4.5 * MINUTE, chosen: { bottom: true, overFull } });
    try {
      await desk.until(() => desk.regions().some(isHill), 10 * SECOND);
      assert.deepEqual(look(desk), []);
      desk.windows.film = [0, 0, desk.W / unit, desk.H / unit];
      await desk.frame(); await desk.frame();
      desk.each = () => assert.deepEqual(desk.regions(), []);
      await desk.play(10 * SECOND, 100);
      desk.each = null;
      delete desk.windows.film;
      await desk.until(() => desk.regions().some(isHill), 10 * SECOND);
      assert.deepEqual(look(desk), []);
    } finally { await desk.close(); }
  }
});

// What can be going on, and what can come in between. Each of these begins with snow that lies on window a, two companions who stand in it, and a hand that has nothing in it.
const GOES_ON = {
  'a press': async desk => { const q = desk.regions().find(isHill).parts[0]; desk.mouse.press(middle(q)); await desk.play(700); },
  'a drag': async desk => { await desk.takes({ way: 0.8, ms: 900 }); },
  'a ball held high': async desk => { await desk.takes({ way: 0.3, ms: 300 }); await desk.carries({ x: desk.W / 2, y: 100 * desk.unit }, 500); await desk.play(300); },
  'a throw': async desk => { await desk.takes({ way: 0.7, ms: 300 }); await desk.mouse.drag({ x: desk.mouse.at.x + 60 * desk.S, y: desk.mouse.at.y - 20 * desk.S }, 160); desk.mouse.up(); await desk.play(1200); },
  'a ball that rolls': async desk => { await desk.takes({ r: 9 }); const y = 380 * desk.unit - 14 * desk.S; await desk.mouse.drag({ x: desk.W / 2, y }, 200); await desk.mouse.drag({ x: desk.W / 2 + 40 * desk.S, y }, 200); desk.mouse.up(); await desk.play(1500); },
  'a ball that settles on another one': async desk => { const man = await desk.stack(560 * desk.unit, [8]); await desk.holds(man, 6, 2 * desk.S, 12 * desk.S); desk.mouse.up(); await desk.play(700); },
  'a face that comes': async desk => { await desk.stack(560 * desk.unit, [7, 6]); await desk.play(1700); },
  'a head taken off': async desk => { const man = await desk.stack(560 * desk.unit, [7, 6, 5]); await desk.play(SECOND); await desk.lifts(man); await desk.play(500); },
  'a hat brought': async desk => { const man = await desk.stack(560 * desk.unit, [7, 6]); desk.mouse.to({ x: 5, y: 5 }); await desk.until(() => man.gift, MINUTE); await desk.play(6 * SECOND); },
  'a snowman built': async desk => { let script = null; await desk.until(() => (script = hooks.weather.builds(desk.me('clawd'), desk.me('bit'))), MINUTE); desk.runtime.commands.run(desk.me('clawd'), g => script(g)); await desk.play(18 * SECOND); },
};
const LASTS = { 'a hat brought': [3 * SECOND, 26 * SECOND], 'a snowman built': [0, 18 * SECOND], 'a ball that settles on another one': [2300, 4500], 'a face that comes': [2300, 6500], 'a head taken off': [3 * SECOND, 8 * SECOND] };
const ENDS_IT = {
  'weather off': desk => desk.choose({ kind: 'off' }),
  'snowballs off': desk => desk.choose({ balls: false }),
  'a pause': (desk, random) => { desk.runtime.pause(); desk.world.pass(random() * 5 * MINUTE); desk.runtime.resume(); },
  'the window closed': desk => { delete desk.windows.a; },
  'the window moved': (desk, random) => { desk.windows.a = desk.windows.a.map((v, i) => v + (i % 2 ? Math.round(between(random, -60, 60)) : Math.round(between(random, -90, 90)))); },
  'a window over all': desk => { desk.windows.z = [0, 0, desk.W / desk.unit, desk.H / desk.unit]; },
  'everybody sent off': desk => { for (const id of ['clawd', 'bit']) desk.runtime.setOnScreen(id, false); },
  'three hours gone': desk => desk.world.pass(180 * MINUTE),
  'the clock put on': (desk, random) => { desk.shift += (random() < 0.5 ? -1 : 1) * 300 * MINUTE; },
  'another size': (desk, random) => desk.runtime.setOptions({ size: oneOf(random, [2, 4, 8]) }),
  'another screen': desk => { desk.W *= 0.8; desk.H *= 0.75; },
  'the pointer gone': desk => { desk.mouse.cancel(); desk.mouse.out(); },
  'the app closed': desk => { desk.gone = desk.runtime.destroy(); },
};
test('everything can end at any moment: nothing breaks, nobody stays hidden, tilted or with something in its hands, and nothing stays where nothing should be', async () => {
  const things = Object.keys(GOES_ON), ends = Object.keys(ENDS_IT);
  // (Each of them with each end, at a moment by chance.)
  await eachSeed('ends', things.length * ends.length, async (random, nth) => {
    const what = things[(nth - 1) % things.length], how = ends[Math.floor((nth - 1) / things.length) % ends.length], [size, unit] = SIZES[nth % 3], [from, to] = LASTS[what] ?? [0, 1500];
    const desk = await handDesk({ who: ['clawd', 'bit'], size, unit, seed: `ends ${nth}`, windows: { a: [40, 380, 1160, 640] }, ago: 4.98 * MINUTE }), said = `${what}, then ${how}`;
    try {
      const { runtime, world } = desk, failed = [];
      runtime.on('change', change => { if (change.type === 'weather-failed') failed.push(change.text); });
      for (const [id, x] of [['clawd', 330], ['bit', 460]]) world.place(id, 'a:top', x * unit);
      await desk.dry();
      if (what === 'a hat brought') for (const id of ['clawd', 'bit']) desk.rests(id);
      const at = desk.clock + between(random, from, to);
      let over = false;
      desk.each = () => { if (!over && desk.clock >= at) { over = true; ENDS_IT[how](desk, random); } };
      // (The hand goes on as if nothing had happened, and finds nothing there.)
      try { await GOES_ON[what](desk); } catch (e) { if (!over || !/^(Nothing is in the hand|Still waiting|Cannot read)/.test(e.message)) throw e; }
      if (how === 'the app closed') {
        let done = false;
        if (!over) { over = true; ENDS_IT[how](desk); }
        desk.gone.then(() => { done = true; });
        for (let i = 0; i < 60 && !done; i++) await world.frame(33);
        assert.ok(done, `${said}: it never closes`);
        assert.deepEqual([desk.regions(), hooks.weather, desk.errors, desk.odd, failed], [[], undefined, [], [], []], said);
        return;
      }
      await desk.until(() => over, 30 * SECOND);
      await desk.play(100);
      if (/off$/.test(how)) assert.deepEqual(desk.regions(), [], said);
      desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 });
      if (how === 'everybody sent off') for (const id of ['clawd', 'bit']) runtime.setOnScreen(id, true);
      await desk.play(SNOW_WEATHER.clearing.heaps + 3 * SECOND, 50);
      assert.deepEqual([desk.errors, desk.odd, failed], [[], [], []], said);
      assert.ok(!inHand(desk), `${said}: in the hand`);
      for (const id of ['clawd', 'bit']) {
        const me = desk.me(id);
        try { await desk.until(() => me.idle && !me.moving, 30 * SECOND, 50); } catch { assert.fail(`${said}: ${id} never rests again`); }
        assert.deepEqual(leftOn(me), [], `${said}: ${id}`);
      }
      if (how === 'weather off') assert.deepEqual([hooks.weather, desk.regions()], [undefined, []], said);
      else {
        assert.deepEqual(look(desk), [], said);
        if (how === 'snowballs off') assert.deepEqual([desk.regions(), desk.ball()?.state], [[], undefined], said);
        if (how === 'the window closed') assert.deepEqual([desk.men().filter(man => man.shown).length, desk.regions()], [0, []], said);
        // (What was in the hand all that time, and is let go of now, lies there for its time.)
        if (how === 'three hours gone') { await desk.play(SNOW_WEATHER.ball.lies.other + 10 * SECOND, SECOND); assert.deepEqual([desk.men().filter(man => man.shown).map(man => [man.own, man.stage, man.sinks]), desk.regions()], [[], []], said); }
        // (And from there on it goes on as ever.)
        if (['a pause', 'the pointer gone'].includes(how)) { await desk.takes(); desk.mouse.up(); await desk.play(SECOND); assert.ok(!inHand(desk)); }
      }
    } finally { await desk.close(); }
  });
});

// What is promised without an exception. (Each says what it finds: how often, for how long, how far.)
test('a ball that comes to its place on another one takes a press only where it is seen', async () => {
  await eachSeed('comes', 16, async (random, seed) => {
    const [size, unit] = SIZES[seed % 8], desk = await handDesk({ size, unit, seed: `comes ${seed}`, windows: { a: [160, 500, 1180, 760] }, ago: 4.98 * MINUTE });
    try {
      await desk.dry();
      const man = await desk.stack(600 * unit, [between(random, 7, 10)]);
      await desk.holds(man, between(random, 4, 7), 0, between(random, 0, 6) * desk.S);
      desk.mouse.up();
      const from = desk.clock, bare = [];
      desk.each = () => { for (const r of desk.regions().filter(one => /^snowman/.test(one.id))) for (const part of r.parts) {
        // (From the top on, down to where the first of it is drawn.)
        const { x } = middle(part); let y = part.y + 0.5; while (y < part.y + part.height && !desk.shows(x, y)) y++;
        if (y - part.y > 1.5 * desk.S) bare.push([Math.round(desk.clock - from), (y - part.y) / part.height]);
      } };
      await desk.play(1500);
      assert.ok(!bare.length, `up to ${Math.round(100 * Math.min(1, Math.max(...bare.map(([, share]) => share))))} % of a box empty, from ${bare[0]?.[0]} to ${bare.at(-1)?.[0]} ms after it was let go`);
    } finally { await desk.close(); }
  });
});

test('the box of a ball that was just set down lies over no box of a hill', async () => {
  await eachSeed('beside', 16, async (random, seed) => {
    const [size, unit] = SIZES[seed % 8], desk = await handDesk({ size, unit, seed: `beside ${seed}`, windows: { a: [160, 500, 1180, 760] }, ago: 4.98 * MINUTE });
    try {
      await desk.dry();
      await desk.takes();
      const part = oneOf(random, desk.regions().filter(isHill).flatMap(r => r.parts));
      await desk.carries({ x: part.x + random() * part.width, y: 500 * unit - (desk.ball().r + 5) * desk.S });
      desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 });
      const from = desk.clock, both = [];
      desk.each = () => { const all = desk.regions().flatMap(r => r.parts.map(q => [isHill(r), boxOf(q)])); if (all.some(([hill, a]) => hill && all.some(([other, b]) => !other && meet(a, b)))) both.push(desk.clock - from); };
      await desk.play(4 * SECOND);
      assert.ok(!both.length, `one over the other from ${Math.round(both[0])} to ${Math.round(both.at(-1))} ms after it was let go`);
    } finally { await desk.close(); }
  });
});

test('no box of one\'s own balls lies over a window in front of it, however little room there is below that', async () => {
  const { sits } = SNOW_WEATHER.stack;
  await eachSeed('below', 24, async (random, seed) => {
    const [size, unit] = SIZES[seed % 8], S = size * unit, two = seed % 3 > 0, rs = [between(random, 5, 8), between(random, 4, 6)], high = two ? 2 * rs[0] + 2 * rs[1] * (1 - sits) : 2 * rs[0], room = (two ? high + between(random, -4, 2) : high * between(random, 0.3, 0.9)) * S;
    const desk = await handDesk({ size, unit, seed: `below ${seed}`, windows: { a: [160, 600, 1180, 760] }, ago: 4.98 * MINUTE }), front = [450, 100, 750, 600 - room / unit];
    try {
      await desk.dry();
      const man = two ? await desk.stack(600 * unit, [rs[0]]) : null;
      desk.windows.front = front;
      await desk.play(SECOND);
      if (two && (!desk.own().includes(man) || !man.shown)) return;
      if (two) await desk.holds(man, rs[1]);
      else { await desk.takes({ r: rs[0] }); await desk.carries({ x: 600 * unit, y: 600 * unit - (rs[0] + 1) * S }); desk.ball().r = rs[0]; }
      let from = null, to = 0, most = 0;
      const start = desk.clock, over = () => {
        const it = desk.seen.find(w => w.id === 'front');
        for (const box of desk.regions().filter(r => !isHill(r)).flatMap(r => r.parts).map(boxOf)) if (meet(box, it)) { to = desk.clock - start; from ??= to; most = Math.max(most, (it.b - box.t) / unit); }
      };
      desk.each = over;
      desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 });
      await desk.play(5 * SECOND);
      assert.ok(from === null, `${two ? 'two' : 'one'}, size ${size}, ${unit} pixels a point: up to ${most.toFixed(1)} points over it, from ${Math.round(from)} to ${Math.round(to)} ms`);
    } finally { await desk.close(); }
  });
});

test('a ball that is set down where a window in front leaves too little room for it rolls off or goes, and never lies there unseen', async () => {
  await eachSeed('unseen', 8, async (random, seed) => {
    const [size, unit] = SIZES[seed % 8], S = size * unit, r = between(random, 5, 8), desk = await handDesk({ size, unit, seed: `unseen ${seed}`, windows: { a: [160, 600, 1180, 760] }, ago: 4.98 * MINUTE });
    try {
      await desk.dry();
      desk.windows.front = [450, 100, 750, 600 - 2 * r * between(random, 0.4, 0.8) * size];
      await desk.play(SECOND);
      const unseen = [];
      for (let i = 0; i < 2; i++) {
        await desk.takes({ r }); await desk.carries({ x: 600 * unit, y: 600 * unit - (r + 1) * S }); desk.ball().r = r;
        desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 }); await desk.play(2 * SECOND);
        unseen.push(desk.own().filter(man => !man.shown).length);
      }
      delete desk.windows.front;
      await desk.play(2 * SECOND);
      const boxes = desk.regions().filter(one => /^snowman/.test(one.id)).map(boxOf);
      assert.deepEqual([unseen, boxes.some((a, i) => boxes.slice(0, i).some(b => meet(a, b)))], [[0, 0], false], 'how many lie there unseen after each, and whether one lies in another in the end');
    } finally { await desk.close(); }
  });
});
