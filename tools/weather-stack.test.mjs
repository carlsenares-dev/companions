// A snowman of the person's own (engine/weather/stacks.js, stacklook.js): snowballs that they set on one another. How one is set on, thrown on, comes to life and is taken apart again, how it melts,
// falls and is hit, what else can happen to it at any moment, and what it costs. In the real runtime with the real snow, and with what a hand really does. Its face and what it is given:
// weather-stackface.test.mjs.
//   node --test tools/weather-stack.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { stackDesk } from './lib/stack-desk.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { holdIdle } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { drawnRadius } from '../engine/weather/balllook.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const { ball: balls, stack: own, hits, melting, clearing, lumps } = SNOW_WEATHER, S = 4, TOP = 520, FLOOR = 880, SECOND = 1000, MINUTE = 60 * SECOND;
let desk = null;
const closes = async () => { holdIdle(false); const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);
const snowy = async more => { await closes(); desk = await stackDesk(more); return desk; };
const near = (a, b, by = 1e-6) => Math.abs(a - b) <= by;
const sizes = man => man.stack.map(({ r }) => Math.round(r * 10) / 10);

// ---------- set down, and one on another ----------
test('a ball of the person\'s let go still on lying snow stays there as long as there is snow, asks for no frames, and is the same ball when it is taken again', async () => {
  await snowy();
  await desk.dry();
  await desk.sets(500, 8);
  const [man] = desk.own();
  assert.deepEqual([sizes(man), man.woke, desk.ball()], [[8], null, null]);
  assert.ok(near(man.x, 500, 0.6 * S), `${man.x}`);
  assert.equal(desk.level(), 'still');
  await desk.pass(9 * MINUTE);                             // (one of nobody's is gone after five)
  assert.equal(desk.own()[0], man);
  const { r, angle } = man.stack[0], at = desk.top(man);
  desk.mouse.press(at);
  desk.mouse.to({ x: at.x, y: at.y - 14 });
  assert.deepEqual([desk.own().length, desk.ball().state, desk.ball().r, desk.ball().angle], [0, 'inHand', r, angle]);
});

test('one that is let go half behind the edge of a window, brought there from below or the side, hops up onto its snow instead of falling onto the title bar', async () => {
  for (const deep of [2, 6, 11]) {
    await snowy();
    await desk.holds(500, 200, 12);
    const { x1 } = desk.screen.surfaces[0], R = drawnRadius(12), y = TOP - R + deep * S;
    await desk.mouse.moves([{ x: x1 - 2 * R, y: 200, ms: 200 }, { x: x1 - 2 * R, y: TOP + 3 * R, ms: 200 }, { x: 500, y: TOP + 3 * R, ms: 300 }, { x: 500, y, ms: 200 }]);
    await desk.play(300);
    assert.deepEqual([desk.ball().state, desk.ball().hand.on], ['inHand', null]);
    assert.ok(near(desk.ball().y, y, S), `${desk.ball().y}, not ${y}`);
    desk.mouse.up();
    let last = y;
    for (let i = 0; i < 60 && desk.ball(); i++) { await desk.play(1); const now = desk.ball()?.y ?? last; assert.ok(Math.abs(now - last) <= 4 * S, `no jump: from ${last} to ${now}`); last = now; }
    const [man] = desk.own();
    assert.deepEqual([desk.ball(), desk.own().length], [null, 1]);
    assert.ok(near(man.x, 500, S) && man.y <= TOP && desk.top(man).y < TOP - R / 2, `${man.x}, ${desk.top(man).y}`);
  }
  // With its middle below the edge it was meant for something else.
  await snowy();
  await desk.holds(500, 200, 12);
  await desk.mouse.moves([{ x: 500, y: TOP + 200, ms: 300 }, { x: 500, y: TOP + 2 * S, ms: 200 }]);
  desk.mouse.up();
  await desk.play(1500);
  assert.equal(desk.own().length, 0);
});

test('any ball stands on any other, a large one on a small one, too; it comes to its place within a moment, both give, and snow flies', async () => {
  for (const [low, up] of [[9, 7], [5, 12], [13, 4], [4, 4]]) {
    await snowy();
    await desk.sets(500, low);
    await desk.holds(500, 200, up);
    const [man] = desk.own();
    await desk.over(man);
    assert.ok(desk.ball(), `${up} on ${low}: in the hand`);
    const before = props.size;
    desk.mouse.up();
    await desk.play(1);
    assert.deepEqual([sizes(man), desk.ball()], [[low, up], null]);
    let gave = 0;
    for (let t = 0; t < 600; t += 16) { await desk.play(1); gave = Math.max(gave, man.gives ? 1 : 0); }
    assert.ok(gave && props.size >= before, 'it gives');
    assert.deepEqual(man.stack.map(({ comes }) => comes), [null, null]);
    const [a, b] = man.balls;
    assert.ok(b.bottom > a.top && b.bottom - a.top <= 0.3 * Math.min(a.tall, b.tall), `${up} on ${low}: it sits ${b.bottom - a.top} rows in the other`);
  }
});

test('in the hand it is drawn to its place when that is near, softly, and not from further away', async () => {
  await snowy();
  await desk.sets(500, 9);
  await desk.holds(500, 200, 7);
  const [man] = desk.own(), { x, y } = desk.place(man, 7);
  await desk.over(man, 6 * S, -3 * S);
  const { near: its, drawnX, drawnY } = desk.ball().hand;
  assert.equal(its.man, man);
  assert.ok(drawnX < -2 * S && drawnX > -6 * S && drawnY > 0.5 * S, `drawn by ${drawnX}, ${drawnY}`);
  assert.ok(Math.hypot(desk.ball().x - x, desk.ball().y - y) < 5 * S);
  let was = desk.ball().x, most = 0;
  for (let i = 0; i < 40; i++) { await desk.mouse.moves([{ x: desk.mouse.at.x + 2, y: desk.mouse.at.y, ms: 16 }]); most = Math.max(most, Math.abs(desk.ball().x - was)); was = desk.ball().x; }
  assert.ok(most < 3 * S, `it jumps ${most} px on its way off`);
  assert.deepEqual([desk.ball().hand.near, Math.abs(desk.ball().hand.drawnX) < 0.5], [null, true]);
});

test('a third goes on top; the fourth rolls off and lies beside them', async () => {
  await snowy();
  const man = await desk.stack(700, [10, 8, 6]);
  assert.deepEqual(sizes(man), [10, 8, 6]);
  await desk.holds(700, 200, 6);
  await desk.over(man);
  assert.equal(desk.ball().hand.near, null);
  desk.mouse.up();
  await desk.until(() => !desk.ball(), 6 * SECOND);
  await desk.play(200);
  assert.equal(man.stack.length, 3);
  const beside = desk.own().find(one => one !== man);
  if (beside) assert.ok(Math.abs(beside.x - man.x) > (man.balls[0].across + beside.balls[0].across) / 2 * man.s * 0.9, 'clear of the others');
});

test('one that is let go too far beside the middle rolls off to that side, and further out than that it never holds', async () => {
  for (const to of [-1, 1]) {
    await snowy();
    await desk.sets(700, 9);
    const [man] = desk.own(), R = drawnRadius(9);
    await desk.holds(700, 200, 6);
    // (Let go high above it: nothing draws it from there.)
    await desk.mouse.moves([{ x: 700 + to * 0.85 * R, y: man.y - 2 * R - 15 * S, ms: 500 }]); await desk.play(200);
    assert.equal(desk.ball().hand.near, null);
    desk.mouse.up();
    await desk.until(() => !desk.ball(), 6 * SECOND);
    await desk.play(100);
    assert.deepEqual(sizes(man), [9]);
    const [, other] = desk.own();
    assert.ok(other && (other.x - man.x) * to > 0, `to that side: ${other?.x - man.x}`);
  }
});

test('one that drops on it from a little above stays, and so does one that is tossed onto it softly', async () => {
  await snowy();
  await desk.sets(700, 9);
  let [man] = desk.own();
  const { y } = desk.place(man, 6);
  await desk.holds(700, 200, 6);
  await desk.mouse.moves([{ x: 703, y: y - 16 * S, ms: 400 }]); await desk.play(200);
  assert.equal(desk.ball().hand.near, null);
  desk.mouse.up();
  await desk.until(() => !desk.ball(), 4 * SECOND); await desk.play(500);
  assert.deepEqual(sizes(man), [9, 6]);
  await snowy();
  await desk.sets(700, 9); [man] = desk.own();
  await desk.holds(630, 340, 6);
  await desk.fling(42, -30);
  await desk.until(() => !desk.ball(), 4 * SECOND); await desk.play(500);
  assert.deepEqual(sizes(man), [9, 6], 'tossed');
});

test('they never get higher than a third of the page or than the room above their edge', async () => {
  await snowy({ windows: [[200, 1400, 150]] });
  await desk.sets(700, 12);
  const [man] = desk.own();
  await desk.holds(700, 60, 12);
  await desk.over(man);
  assert.equal(desk.ball().hand.near, null, 'no room up there');
  await snowy();
  const it = await desk.stack(700, [16, 15]);
  assert.equal(it.stack.length, 2);
  await desk.holds(700, 200, 15);
  await desk.over(it);
  const high = -it.balls.at(-1).top * it.s;
  assert.ok(desk.ball().hand.near === null || high + 2 * drawnRadius(15) < own.page * 900 + 20 * S, 'too high');
});

test('there are three on the page at the most, a single ball counts: for a fourth the oldest single one goes, and with none of those it stays only for a while', async () => {
  await snowy();
  for (const x of [300, 500, 700]) await desk.sets(x, 6);
  const [first, ...others] = desk.own();
  await desk.sets(900, 6);
  await desk.play(1200);
  assert.deepEqual([desk.own().length, desk.own().includes(first), others.every(one => desk.own().includes(one))], [3, false, true]);
  await snowy();
  for (const x of [320, 620, 920]) await desk.stack(x, [7, 5]);
  await desk.sets(1200, 6, false);
  assert.deepEqual([desk.own().length, desk.ball()?.state], [3, 'lying']);
});

// ---------- where there is no room for it ----------
// All that stands there of one's own is gone, and whatever is on its way.
function away() {
  const { men } = hooks.weather.snowmen();
  for (const man of desk.own()) { men.splice(men.indexOf(man), 1); man.heap.stands = man.heap.stands.filter(one => one !== man.on); if (!man.heap.stands.length) man.heap.stands = null; }
  for (const balls of [false, true]) desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - 60 * MINUTE, bottom: true, balls });
}
// A page where a snowman of two companions stands at 800, and nobody does anything any more.
let later = 1e10;
async function withTheirs() {
  await snowy({ who: ['clawd', 'bit'], every: 33, start: later += 1e8 });
  desk.world.place('clawd', 'w0:top', 690); desk.world.place('bit', 'w0:top', 910);
  let script = null;
  await desk.until(() => (script = hooks.weather.builds(desk.me('clawd'), desk.me('bit'), true)), 4 * MINUTE);
  desk.runtime.commands.run(desk.me('clawd'), g => script(g));
  await desk.until(() => hooks.weather.snowmen().finished && desk.me('clawd').idle && desk.me('bit').idle, MINUTE);
  for (const [id, x] of [['clawd', 240], ['bit', 1340]]) { desk.runtime.setCompanion(id, { does: { weather: false } }); desk.world.place(id, 'w0:top', x); }
  await desk.dry();
  return hooks.weather.snowmen().men[0];
}
// [what is there, how often]
for (const [what, times] of [['two others', 16], ['three others', 8], ['another one and a wall', 16], ['another one and the end of the edge', 8], ['another one and the side of the screen', 8], ['two others at the bottom of the screen', 8], ['another one and the snowman of companions', 12]]) {
  test(`let go between ${what}, wherever that is and however far apart they are, it is at rest within two seconds, and after that nothing of it asks for frames`, async () => {
    const random = randomFrom(seedOf(what)), between = (a, b) => a + (b - a) * random(), theirs = /companions/.test(what), bottom = /bottom/.test(what), wrong = [], low = bottom ? FLOOR : TOP;
    const sizeFor = () => between(4, 11), high = r => Array.from({ length: random() < 0.3 ? 2 : 1 }, (_, i) => r * 0.85 ** i);
    let man = null, stuck = 0;
    for (let n = 0; n < times; n++) {
      if (theirs && !hooks.weather?.snowmen().men.includes(man)) man = await withTheirs(); else if (!desk) { await snowy({ every: 33 }); await desk.dry(); }
      const a = sizeFor(), b = sizeFor(), r = between(3.5, 10), gap = between(-1, 1.9 * r), side = /side/.test(what), at = side ? (a + Math.max(0.5, gap)) * S : man?.x ?? 700, right = 700 + (a + gap) * S;
      const windows = side ? [[-200, 1000, TOP]] : /end/.test(what) ? [[200, right, TOP]] : /wall/.test(what) ? [[200, 1400, TOP], [right, right + 200, between(250, 480), 700]] : [bottom ? [500, 1400, 200, 400] : [200, 1400, TOP]];
      desk.let(windows.slice(0, 1)); await desk.play(700); await desk.lie(); await desk.play(100);
      const on = async (x, rs) => {
        const [first, ...others] = rs;
        await desk.holds(x, 300, first); await desk.mouse.moves([{ x, y: low - drawnRadius(first) - 6 * S, ms: 300 }]); await desk.play(200); desk.ball().r = first; desk.mouse.up(); await desk.play(700);
        const one = desk.own().at(-1);
        if (!one) return;                                      // (it rolled off the end)
        for (const other of others) { await desk.holds(x, 200, other); await desk.over(one); desk.mouse.up(); await desk.play(400); }
      };
      if (!man) await on(at, high(a));
      if (/others/.test(what) || man) await on(at + ((man ? man.balls[0].across / 2 * man.s / S : a) + Math.max(0.3, gap) + b) * S, high(b));
      if (/three/.test(what)) await on(at - (2 * a + Math.max(0.3, between(0, 1.9 * r))) * S, [a]);
      // (What stood at a wall may be gone by now.)
      if (!hooks.weather.snowmen().men.length) continue;
      const said = `${n}: ${r.toFixed(1)} units, ${a.toFixed(1)} and ${b.toFixed(1)} are there, ${gap.toFixed(1)} apart`, stands = Math.max(...hooks.weather.snowmen().men.map(one => -one.balls.at(-1).top * one.s));
      await desk.holds(side ? 700 : 1100, 100, r);
      if (windows[1]) { desk.let(windows); await desk.play(600); }
      const x = at + (side ? -between(0, a + 0.5) : between(0.2, 1) * (a + r)) * S, y = low - stands - (r + between(0, theirs ? 2 : 20)) * S;
      await desk.mouse.moves([{ x, y: 60, ms: 200 }, { x, y, ms: 200 }]); await desk.play(150);
      desk.ball().r = r;
      // (Every fourth time not by the person: whatever took it out of their hand.)
      if (n % 4 === 3) desk.hears({ type: 'cancel', pointerId: 1, ...desk.mouse.at }); else desk.mouse.up();
      desk.mouse.to({ x: 5, y: 5 });
      let touched = false;
      for (const end = desk.world.now + 2 * SECOND; desk.world.now < end;) { await desk.play(1); touched ||= !!desk.ball()?.pushed; }
      if (touched) stuck++;
      if (desk.ball() && desk.ball().state !== 'lying') wrong.push(`${said}: still ${desk.ball().state} after two seconds`);
      // (What it woke has its face by then.)
      await desk.play(2500);
      for (let i = 0; i < 10; i++) { await desk.play(100); if (desk.level() !== 'still') { wrong.push(`${said}: '${desk.level()}' after five seconds`); break; } }
      away(); await desk.play(100);
    }
    assert.deepEqual(wrong, []);
    assert.ok(stuck >= times / 8, `it only touched one ${stuck} times`);
  });
}

test('with a window over it a stack only gets as high as there is room, and what is on it takes no press over that window or within 8 points of it', async () => {
  let held = 0, refused = 0;
  // (`more`: how much more room there is than it needs, in units.)
  for (const more of [-7, -4, -2, -0.5, 0.5, 1, 2, 6]) {
    await snowy();
    await desk.sets(700, 8);
    const [man] = desk.own();
    await desk.holds(1100, 100, 6);
    const { y } = desk.place(man, 6), front = [500, 900, 60, Math.round(y - drawnRadius(6) - more * S)];
    desk.let([[200, 1400, TOP], front]); await desk.play(700);
    assert.equal(man.shown, true, `${more}: the lower one is seen`);
    await desk.over(man);
    assert.equal(!!desk.ball().hand.near, more > 0, `${more}: drawn to its place`);
    desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 });
    await desk.play(3 * SECOND);
    assert.equal(man.stack.length, more > 0 ? 2 : 1, `with ${more} units more than it needs`);
    if (more > 0) held++; else refused++;
    for (const { parts } of desk.regions()) for (const one of parts) assert.ok(one.y >= front[3] + 8 || one.x >= front[1] + 8 || one.x + one.width <= front[0] - 8, `${more}: a box from ${one.y}, and the window ends at ${front[3]}`);
    if (more > 0) assert.ok(desk.regions().length > 0, `${more}: nobody can take it off again`);
    assert.ok(desk.own().every(({ shown }) => shown), `${more}: one lies there unseen`);
  }
  assert.deepEqual([held, refused], [4, 4]);
});

test('a ball set down where a window in front leaves too little room for it rolls out from under that when it isn\'t far, else it bursts and leaves some of its snow; at the bottom of the screen it lies before the windows', async () => {
  const R = drawnRadius(7), front = [600, 1000, 60, TOP - 9 * S];
  for (const [x, stays] of [[800, false], [front[0] + 20, true], [front[0] - R / 2, true], [front[1] - 20, true], [front[0] - R - 2, true]]) {
    await snowy();
    await desk.holds(1200, 100, 7);
    desk.let([[200, 1400, TOP], front]); await desk.play(700);
    // (With room in the snow there for more.)
    for (let c = front[0] + 2; c < front[1]; c += S) desk.take(c, 2);
    await desk.mouse.moves([{ x, y: 300, ms: 200 }, { x, y: TOP - R - 6 * S, ms: 200 }]); await desk.play(200);
    const before = desk.snow(200, 1400);
    desk.ball().r = 7; desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 });
    await desk.play(2 * SECOND);
    assert.deepEqual([desk.ball(), desk.own().length], [null, stays ? 1 : 0], `at ${x}`);
    if (!stays) { assert.ok(desk.snow(200, 1400) > before + 10, 'nothing of it is left'); continue; }
    const [man] = desk.own();
    assert.ok(man.shown && (man.x + R <= front[0] + S || man.x - R >= front[1] - S), `at ${x}: it lies at ${man.x}, ${man.shown}`);
    await desk.play(SECOND);
    assert.ok(desk.regions().length === 1 && desk.regions()[0].parts.every(one => one.x + one.width <= front[0] - 8 || one.x >= front[1] + 8 || one.y >= front[3] + 8), `at ${x}: ${JSON.stringify(desk.regions())}`);
  }
  // A window that reaches down to the bottom.
  await snowy({ windows: [[200, 1400, TOP], [500, 1100, 600, 900]] });
  await desk.holds(1300, 300, 7);
  await desk.mouse.moves([{ x: 800, y: 700, ms: 300 }, { x: 800, y: FLOOR - R - 5 * S, ms: 200 }]); await desk.play(200);
  desk.ball().r = 7; desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 });
  await desk.play(2 * SECOND);
  assert.deepEqual([desk.ball()?.state, desk.own().length], ['lying', 0]);
  assert.deepEqual(desk.mouse.press(desk.ball()), { thing: 'snowball' }, 'nobody can take it');
});

test('while a ball comes to its place on another one it only takes a press where it is by then, as large as the last one that did or not', async () => {
  for (const [low, r] of [[8, 5], [6, 6], [9, 9]]) {
    await snowy();
    await desk.sets(700, low);
    const [man] = desk.own();
    await desk.holds(1100, 100, r);
    const to = desk.place(man, r), R = drawnRadius(r);
    desk.mouse.up();
    // (It comes down as far beside the middle as it may.)
    Object.assign(desk.ball(), { x: to.x + 0.5 * low * S, y: to.y - R, top: to.y - R, r });
    let far = 0, seen = 0;
    for (const end = desk.world.now + SECOND; desk.world.now < end;) {
      await desk.play(1);
      const way = man.stack[1]?.comes;
      for (const { parts } of desk.regions()) for (const one of parts) {
        if (!man.stack[1]) { assert.ok(one.y >= to.y + R - 2 * S, `${low}, ${r}: a box from ${one.y} on before it is there`); continue; }
        seen++;
        const place = desk.top(man), x = place.x + (way?.x ?? 0), y = place.y + (way?.y ?? 0);
        far = Math.max(far, y - R - one.y, one.y + one.height - y - R, x - R - one.x, one.x + one.width - x - R);
      }
    }
    assert.equal(man.stack.length, 2);
    assert.ok(seen > 0 && desk.regions().length === 1, `${low}, ${r}: none in a second`);
    assert.ok(far <= S, `${low}, ${r}: a box ${(far / S).toFixed(1)} units beside it`);
  }
});

// ---------- it comes to life ----------
test('half a second after the second ball it gets its eyes one after the other, a carrot, buttons and arms, all within 1.2 seconds; the third takes the face to the top, and without that it is only balls', async () => {
  await snowy();
  await desk.sets(700, 10);
  const [man] = desk.own();
  await desk.play(3 * SECOND);
  assert.equal(man.woke, null, 'one ball is only a ball');
  await desk.holds(700, 200, 7); await desk.over(man); desk.mouse.up();
  await desk.until(() => man.stack.length === 2 && man.set < Infinity, 2 * SECOND);
  const set = man.set;
  await desk.until(() => man.woke !== null, 2 * SECOND);
  assert.ok(near(man.woke - set, own.wakes.after, 40), `after ${man.woke - set} ms`);
  const { face, buttons, arms, pop, lasts } = own.wakes, order = [...face, ...buttons, ...arms];
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'one after the other');
  assert.ok(Math.max(...order) + pop <= lasts && lasts <= 1200);
  assert.deepEqual([...man.has].sort(), ['arms', 'buttons', 'face']);
  await desk.play(lasts + 200);
  await desk.holds(700, 200, 5); await desk.over(man);
  assert.notEqual(man.woke, null, 'it keeps its face until the third is on it');
  desk.mouse.up(); await desk.play(20);
  assert.deepEqual([man.stack.length, man.woke, man.has.size], [3, null, 0]);
  await desk.until(() => man.woke !== null, 2 * SECOND);
  await desk.play(lasts);
  await desk.takesTop(man);
  assert.deepEqual([man.stack.length, man.woke, man.has.size], [2, null, 0], 'gone at once');
  await desk.until(() => man.woke !== null, 2 * SECOND);        // (two are left: a snowman again)
  await desk.mouse.moves([{ x: 1100, y: 300, ms: 300 }]); await desk.lets();
  await desk.takesTop(man);
  await desk.play(3 * SECOND);
  assert.deepEqual([man.stack.length, man.woke, man.has.size], [1, null, 0]);
});

// ---------- taken apart ----------
test('the uppermost can be taken at once, also right after it was set down and by a press that comes with the release', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]);
  for (const wait of [1, 60, 200, 700]) {
    await desk.takesTop(man);
    assert.deepEqual([man.stack.length, desk.ball().state, Math.round(desk.ball().r)], [1, 'inHand', 7], `after ${wait} ms`);
    await desk.over(man);
    desk.mouse.up();
    await desk.play(wait);
    assert.equal(man.stack.length, 2);
  }
});

test('a press on it without a move takes nothing, and a cancelled one lets it go where it is', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]), at = desk.top(man);
  assert.deepEqual(desk.mouse.press(at), { thing: desk.regionOf(man) });
  await desk.play(200); desk.mouse.up(); await desk.play(200);
  assert.deepEqual([sizes(man), desk.ball()], [[9, 7], null]);
  await desk.takesTop(man);
  desk.hears({ type: 'cancel', pointerId: 1, ...desk.mouse.at });
  await desk.until(() => !desk.ball(), 6 * SECOND);
});

test('a ball of any size has its boxes, also one that has melted, was taken up and has melted again until it is one square wide', async () => {
  // (In a program of its own: one that looks for them without end can only be stopped from outside.)
  const all = `await import(${JSON.stringify(new URL('./lib/live.mjs', import.meta.url).href)}); const { boxesOn, drawnRadius } = await import(${JSON.stringify(new URL('../engine/weather/balllook.js', import.meta.url).href)}); let sizes = 0;
    for (let r = 0; r < 20; r += 0.05, sizes++) { const R = drawnRadius(r), boxes = boxesOn(r, 100, 100, 0); if (!boxes.length || boxes.some(b => Math.hypot(b.x - 100, b.y - 100) > R * 1.42 + 1e-6 || !(b.height > 0))) throw new Error('of ' + r); }
    console.log(sizes);`;
  const ran = spawnSync(process.execPath, ['--input-type=module', '-e', all], { cwd: fileURLToPath(new URL('..', import.meta.url)), timeout: 20000, encoding: 'utf8' });
  assert.deepEqual([ran.signal, ran.stderr, Number(ran.stdout)], [null, '', 400]);
  await snowy();
  await desk.sets(500, 0.66);
  desk.mouse.to({ x: 5, y: 5 }); await desk.play(300);
  assert.ok(desk.regionOf(desk.own()[0]));
});

test('whoever clicks on it twice means what lies behind it: it gives way for ten seconds, and at once for the wheel and any other button; clicked once, or again after a while, it doesn\'t', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]), at = desk.top(man), mine = { thing: 'snowman-1' };
  const away = async () => { desk.mouse.to({ x: 5, y: 5 }); await desk.play(200); }, clicks = async () => { const took = desk.mouse.press(at); await desk.play(60); desk.mouse.up(); await desk.play(60); return took; };
  await away();
  assert.deepEqual(await clicks(), mine);
  await desk.play(2.5 * SECOND);
  assert.deepEqual([await clicks(), await clicks()], [mine, mine]);
  assert.deepEqual([desk.regions(), await clicks()], [[], false], 'the third is for the window');
  await away(); await desk.play(9 * SECOND);
  assert.deepEqual(desk.regions(), []);
  await desk.play(1500);
  assert.equal(desk.regionOf(man), 'snowman-1');
  for (const it of [{ type: 'activity', wheel: true }, { type: 'down', pointerId: 1, button: 2 }]) {
    desk.mouse.to(at);
    desk.hears({ ...it, ...at });
    assert.deepEqual([desk.regions(), man.stack.length], [[], 2], JSON.stringify(it));
    await away(); await desk.play(10.5 * SECOND);
    assert.equal(desk.regionOf(man), 'snowman-1');
  }
});

test('clicked, taken up, set down on it again and clicked, all within two seconds, it can be taken as before', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]), clicks = async () => { desk.mouse.press(desk.top(man)); await desk.play(40); desk.mouse.up(); await desk.play(40); }, from = desk.world.now;
  await clicks();
  await desk.takesTop(man);
  await desk.over(man); desk.mouse.up(); await desk.play(300);
  await clicks();
  assert.ok(desk.world.now - from < 2 * SECOND, `${desk.world.now - from} ms`);
  await desk.takesTop(man);
  assert.deepEqual([man.stack.length, desk.ball()?.state], [1, 'inHand']);
});

test('what lies over the windows without being one keeps its presses there, too, from the next frame on, and only as long as it does', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]), { x, y } = desk.top(man);
  desk.mouse.to({ x: 5, y: 5 }); await desk.play(300);
  assert.equal(desk.regionOf(man), 'snowman-1');
  desk.screen.over = [{ l: x - 100, t: y - 60, r: x + 100, b: y + 60 }];
  await desk.play(1);
  assert.deepEqual(desk.regions(), []);
  await desk.play(50);                                     // (a press that was on its way to us in that frame is nobody's)
  assert.notEqual(desk.mouse.press({ x, y })?.thing, 'snowman-1');
  desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 });
  desk.screen.over = [];
  await desk.play(300);
  assert.equal(desk.regionOf(man), 'snowman-1');
});

test('one that comes back under a pointer that rests there takes no click until that has left it, however long ago it was set down', async () => {
  for (const wait of [5 * SECOND, 3 * MINUTE]) {
    await snowy();
    await desk.sets(700, 9);
    const [man] = desk.own(), windows = [[200, 1400, 520]], { x, y } = desk.top(man);
    desk.mouse.to({ x: 5, y: 5 }); await desk.play(wait);
    desk.let([...windows, [600, 800, 300, 700]]); await desk.play(SECOND);
    desk.mouse.to({ x, y }); await desk.play(SECOND);
    desk.let(windows); await desk.play(2 * SECOND);
    assert.deepEqual([man.shown, desk.regions()], [true, []], `after ${wait}`);
    assert.notDeepEqual(desk.mouse.press({ x, y }), { thing: 'snowman-1' });
    desk.mouse.up(); desk.mouse.to({ x: 5, y: 5 }); await desk.play(300);
    assert.equal(desk.regionOf(man), 'snowman-1');
  }
});

test('with a ball there already: one that is held out ends, one in the air bursts, one that lies crumbles, and with somebody in it none is taken', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]);
  await desk.holds(1100, 300, 6); await desk.fling(120, -90); await desk.play(60);
  assert.equal(desk.ball().state, 'flying');
  await desk.takesTop(man);
  assert.deepEqual([desk.ball().state, Math.round(desk.ball().r), man.stack.length], ['inHand', 7, 1]);
});

test('thrown at it: snow stays on it where a small one bursts, a middle one takes its head, a large one all of it', async () => {
  const size = r => r * S;
  for (const [r, wants] of [[2.5, 2], [6, 1], [16, 0]]) {
    await snowy();
    const man = await desk.stack(800, [9, 7]);
    await desk.play(own.wakes.after + own.wakes.lasts);
    const { x, y } = desk.top(man), kinds = r * S / man.u;
    assert.equal(kinds < hits.middle ? 2 : kinds < hits.large ? 1 : 0, wants, `${kinds} of its pixels`);
    await desk.holds(400, 300, 5);
    await desk.throwsAt({ x, bbox: { l: x - 7 * S, r: x + 7 * S, t: y - size(7), b: TOP } }, { r });
    await desk.until(() => !desk.ball() || desk.ball().state === 'lying' || man.stack.length < 2 || man.snowed.length, 5 * SECOND);
    await desk.play(300);
    const left = desk.own().includes(man) ? man.stack.length : 0;
    assert.equal(left, wants, `with ${r}: ${left} left`);
    if (wants === 2) assert.ok(man.snowed.length > 3);
    if (wants < 2) assert.ok(!man.has.has('face'));
  }
});

// ---------- where it stands ----------
test('it goes along with its window, waits behind another one, and comes down when that closes', async () => {
  await snowy({ windows: [[200, 900, 520], [950, 1500, 700]] });
  const man = await desk.stack(500, [9, 7]), { x, y } = man;
  desk.let([[260, 960, 460], [970, 1500, 700]]); await desk.play(400);
  assert.ok(near(man.x - x, 60, 1) && man.y - y >= -61 && man.y - y <= -60 + balls.rides * S, `${man.x - x}, ${man.y - y}`);
  assert.equal(desk.own().length, 1);
  await desk.until(() => desk.regions().length, 3 * SECOND);
  desk.let([[260, 960, 460], [970, 1500, 700], [200, 900, 100, 860]]); await desk.play(400);
  assert.deepEqual([desk.own().length, man.shown, desk.regions()], [1, false, []]);
  desk.let([[260, 960, 460], [970, 1500, 700]]); await desk.play(400);
  assert.equal(man.shown, true);
  desk.let([[], [970, 1500, 700]]);
  await desk.until(() => !desk.own().length, 5 * SECOND);
  assert.equal(hooks.weather.snowmen().air.length > 0, true, 'its balls fall');
  await desk.until(() => !hooks.weather.snowmen().air.length, 5 * SECOND);
});

test('it melts with its snow, from one stage to the next, keeps its face until it is a heap and is gone in the end', async () => {
  await snowy();
  const man = await desk.stack(500, [9, 7]), seen = new Set();
  await desk.play(3 * SECOND);
  for (let t = 0; desk.own().length && t < 24 * 60; t++) { await desk.pass(MINUTE); seen.add(man.stage); }
  assert.deepEqual([...seen], [0, 1, 2, 3, 4, 5, 6, 7].filter(stage => seen.has(stage)));
  assert.ok(seen.size >= 6, `${[...seen]}`);
  assert.equal(desk.own().length, 0);
});

test('switched off it goes with the snow, within the time that has; without snowballs it stays and takes no press', async () => {
  await snowy();
  await desk.stack(500, [9, 7]);
  desk.choose({ kind: 'snow', often: 'rarely', started: Date.now(), bottom: true, balls: false }); await desk.play(300);
  assert.deepEqual([desk.own().length, desk.regions()], [1, []]);
  desk.choose({ kind: 'off', often: 'rarely', started: 0 });
  await desk.play(clearing.heaps + 2 * SECOND);
  assert.equal(desk.own().length, 0);
});

// ---------- its snow ----------
test('no snow is won or lost: set on and taken off again a ball is as large as before, and apart they leave what a ball of that size leaves', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]);
  for (let i = 0; i < 6; i++) { await desk.takesTop(man); assert.ok(near(desk.ball().r, 7, 1e-9), `${desk.ball().r}`); await desk.over(man); desk.mouse.up(); await desk.play(120); }
  await desk.play(800);
  for (const { r, snow } of man.stack) assert.ok(near(snow.units, balls.holds * r * r * lumps.leaves, 1e-9));
  const before = desk.snow(200, 1400), holds = man.stack.reduce((sum, { snow }) => sum + snow.units, 0);
  // (Its window drops a little and comes back: nothing. Then a large one knocks all of it down.)
  const { x, y } = desk.top(man);
  await desk.holds(400, 300, 5);
  await desk.throwsAt({ x, bbox: { l: x - 28, r: x + 28, t: y - 28, b: TOP } }, { r: 16 });
  await desk.until(() => !desk.own().length && !desk.ball() && !hooks.weather.snowmen().air.length, 8 * SECOND);
  const more = desk.snow(200, 1400) - before, most = holds + balls.holds * 16 * 16 * lumps.leaves;
  assert.ok(more > -5 && more <= most + 1, `${more} more of at most ${most}`);
});

// ---------- at any moment ----------
test('cut short at any moment nothing is left in the hand, half set down or half awake', async () => {
  const cuts = {
    'switched off': () => desk.choose({ kind: 'off', often: 'rarely', started: 0 }),
    'no snowballs': () => desk.choose({ kind: 'snow', often: 'rarely', started: Date.now(), bottom: true, balls: false }),
    'its window closes': () => desk.let([[], [20, 180, 700]]),
    'held still': () => holdIdle(true),
    'another window': () => desk.let([[200, 1400, 520], [20, 180, 700], [300, 1300, 100, 860]]),
  };
  let n = 0;
  for (const [how, cut] of Object.entries(cuts)) for (const at of [0, 16, 90, 300, 560, 900, 1300]) {
    await snowy({ windows: [[200, 1400, 520], [20, 180, 700]] });
    await desk.sets(700, 9);
    const [man] = desk.own();
    await desk.holds(700, 200, 7); await desk.over(man); desk.mouse.up();
    if (at) await desk.play(at);
    cut();
    await desk.play(2500 + clearing.heaps);
    const said = `${how} after ${at} ms`;
    assert.equal(desk.ball()?.state === 'inHand', false, said);
    for (const one of desk.own()) assert.ok(one.stack.every(({ comes }) => !comes) && !one.gives, `${said}: it still moves`);
    if (how === 'switched off') assert.equal(desk.own().length, 0, said);
    if (how === 'held still') { assert.equal(man.stack.length, 2, said); holdIdle(false); await desk.play(1200); assert.notEqual(man.woke, null, said); }
    n++;
  }
  assert.equal(n, 35);
});

test('with a new size of the screen they are gone, and nothing of them takes a press', async () => {
  await snowy();
  const man = await desk.stack(700, [9, 7]);
  await desk.takesTop(man);
  desk.world.resize?.(1200, 800); desk.world.screen.width = 1200;
  await desk.play(300);
  desk.mouse.up();
  await desk.play(500);
  for (const one of desk.regions()) assert.ok(desk.own().length, `${one.id}`);
});

// ---------- by chance ----------
// Every rule that holds at every moment.
function wrongs() {
  const found = [], all = desk.own();
  if (all.filter(man => man.leaves === null).length > own.most) found.push(`${all.length} of them`);
  for (const man of all) {
    if (man.stack.length < 1 || man.stack.length > own.high) found.push(`${man.stack.length} balls`);
    if (!Number.isFinite(man.x + man.y)) found.push('nowhere');
    if (man.stack.length < 2 && man.has.has('face')) found.push('a face on one ball');
    if ((man.woke === null) !== !man.has.has('face')) found.push('half awake');
    if (man.balls.length !== man.stack.length) found.push('other balls than it is drawn with');
    for (const [i, { r, comes }] of man.stack.entries()) if (!(r > 0) || (comes && i < man.stack.length - 1 && man.stack.length > 2 && desk.world.now - comes.at > 2000)) found.push(`ball ${i} hangs in the air`);
  }
  const ids = desk.regions().map(({ id }) => id);
  if (new Set(ids).size !== ids.length || ids.length > own.most) found.push(`takes presses at ${ids}`);
  return found;
}
for (const part of [0, 1, 2, 3]) test(`two hundred stacks by chance (${part + 1} of 4)`, async () => {
  let seed = 11 + part;
  const random = () => { seed = (Math.imul(seed, 48271) >>> 0) % 2147483647; return seed / 2147483647; }, between = (a, b) => a + (b - a) * random(), wrong = [];
  await snowy({ every: 33, lies: 5 });
  let made = 0;
  for (let n = 0; n < 50; n++) {
    const r = between(3, 15), all = desk.own(), man = all.length && random() < 0.75 ? all[Math.floor(random() * all.length)] : null;
    if (man && random() < 0.25 && desk.regionOf(man)) await desk.takesTop(man); else await desk.holds(between(260, 1340), 200, r);
    if (!desk.ball() || desk.ball().state !== 'inHand') { desk.mouse.up(); await desk.play(300); continue; }
    if (man && desk.own().includes(man)) await desk.over(man, between(-12, 12) * S, between(-9, 4) * S); else await desk.mouse.moves([{ x: between(260, 1340), y: between(300, 500), ms: 200 }]);
    if (random() < 0.3) await desk.fling(between(-160, 160), between(-80, 60)); else desk.mouse.up();
    for (let t = 0; t < 700; t += 33) { await desk.play(1); for (const one of wrongs()) wrong.push(`${n}: ${one}`); }
    made += desk.own().some(({ stack }) => stack.length > 1) ? 1 : 0;
    // (Enough snow for the next.)
    if (n % 10 === 9) await desk.lie();
  }
  assert.deepEqual([...new Set(wrong)].slice(0, 8), []);
  assert.ok(made > 10, `only ${made} times one stood there`);
});

// ---------- what it costs ----------
test('at rest it asks for nothing, and for every frame only while something of it moves', async () => {
  await snowy();
  await desk.dry();
  await desk.stack(700, [9, 7]);
  assert.equal(desk.level(), 'active');
  desk.mouse.to({ x: 5, y: 5 });
  await desk.play(own.wakes.after + own.wakes.lasts + 2500);
  assert.equal(desk.level(), 'still');
  const { pictures } = hooks.weather.snowmen();
  await desk.play(20 * SECOND);
  assert.equal(hooks.weather.snowmen().pictures, pictures);
  assert.equal(melting.replay > 0, true);
});
