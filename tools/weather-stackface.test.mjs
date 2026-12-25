// The face of a snowman and what it is given (engine/weather/gaze.js, gift.js): where it looks, how softly, what that costs, and how a companion brings one of the person's own a hat or a scarf. In the
// real runtime with the real snow.
//   node --test tools/weather-stackface.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { stackDesk } from './lib/stack-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { ids } from './lib/live.mjs';
import { distanceFrom } from '../engine/clickable.js';
import { holdIdle } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { colorsFor } from '../engine/weather/building.js';
import { AHEAD, createGaze, faceAhead } from '../engine/weather/gaze.js';
import { GIFTS } from '../engine/weather/gift.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const { stack: own, gaze, building } = SNOW_WEATHER, S = 4, TOP = 520, SECOND = 1000, MINUTE = 60 * SECOND;
building.late = 0;                                       // (each snowfall has a time of its own for it: here they all have the same)
let desk = null;
const closes = async () => { holdIdle(false); const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);
const snowy = async more => { await closes(); desk = await stackDesk(more); return desk; };
// Two balls with a face on them, the mouse far away.
async function awake(x = 700, rs = [9, 7]) {
  const man = await desk.stack(x, rs);
  desk.mouse.to({ x: 5, y: 5 });
  await desk.play(own.wakes.after + own.wakes.lasts);
  assert.notEqual(man.woke, null);
  return man;
}

// ---------- where it looks ----------
test('its eyes go after the pointer and its carrot after them, to every side, within 250 points and no further', async () => {
  await snowy();
  const man = await awake();
  await desk.until(() => man.face.eyes === AHEAD, 5 * SECOND);
  const { x, y } = desk.top(man);
  for (const [dx, dy] of [[150, 0], [-150, 0], [0, -150], [110, 90]]) {
    await desk.mouse.moves([{ x: x + dx, y: y + dy, ms: 60 }]);
    const first = [...man.face.eyes], after = [...man.face.nose];
    await desk.play(80);
    const way = ([a, b]) => (a * dx + b * dy) / Math.hypot(dx, dy), e = way(man.face.eyes) - way(first), n = way(man.face.nose) - way(after);
    assert.ok(e >= 0 && way(man.face.eyes) >= way(man.face.nose) - 1e-9, `to ${dx}, ${dy}: the eyes first (${e}, ${n})`);
    await desk.play(900);
    const there = Math.hypot(dx, dy) / (Math.hypot(dx, dy) + gaze.close * man.balls.at(-1).across / 2 * man.s);
    for (const at of [man.face.eyes, man.face.nose]) assert.ok(Math.abs(way(at) - there) < 0.05, `to ${dx}, ${dy}: ${at}`);
  }
  desk.mouse.to({ x: x - 330, y }); await desk.play(1200);
  assert.deepEqual([man.face.eyes, man.face.nose].map(at => at.map(v => +v.toFixed(3))), [[0, 0], [0, 0]], 'too far away');
});

test('it is one soft movement: it never jumps, however fast the pointer does, and comes to rest', () => {
  const turns = createGaze({ kind: SNOW_WEATHER, cast: () => [] }), face = faceAhead();
  let last = [0, 0], most = 0;
  for (let i = 0; i < 150; i++) {
    turns.begins();
    turns.turns(face, { x: 0, y: 0 }, 20, 16, { told: { x: i < 45 ? 200 : -200, y: 30 } });
    most = Math.max(most, Math.hypot(face.eyes[0] - last[0], face.eyes[1] - last[1])); last = [...face.eyes];
  }
  assert.ok(most < 0.3, `${most} in a frame`);
  assert.equal(turns.busy(), false);
  // (The same after as long, whatever the frames are.)
  const slow = faceAhead(), fast = faceAhead(), at = { x: 200, y: 30 };
  for (let t = 0; t < 320; t += 64) turns.turns(slow, { x: 0, y: 0 }, 20, 64, { told: at });
  for (let t = 0; t < 320; t += 16) turns.turns(fast, { x: 0, y: 0 }, 20, 16, { told: at });
  assert.ok(Math.abs(slow.eyes[0] - fast.eyes[0]) < 0.12 && Math.abs(slow.nose[0] - fast.nose[0]) < 0.12, `${slow.eyes} and ${fast.eyes}`);
});

test('without a pointer it looks at whoever stands near, else ahead, and blinks now and then', async () => {
  await snowy({ who: ['bit'] });
  desk.world.place('bit', 'w0:top', 1300);
  const man = await awake();
  desk.me('bit').alwaysHere = true;
  assert.ok(Math.abs(man.face.eyes[0]) < 0.05);
  desk.world.place('bit', 'w0:top', 700 + 45 * S);
  let sees = 0, blinks = 0, shut = false;
  for (let t = 0; t < 20 * SECOND; t += 50) {
    desk.every = 50; await desk.play(1);
    if (Math.abs(desk.me('bit').x - man.x) < 50 * S && !desk.me('bit').moving && Math.sign(man.face.eyes[0]) === Math.sign(desk.me('bit').x - man.x)) sees++;
    if (man.winks !== null && !shut) blinks++;
    shut = man.winks !== null;
  }
  assert.ok(sees > 5, 'it looks at Bit');
  assert.ok(blinks >= 2 && blinks <= 10, `${blinks} times in 20 seconds`);
});

test('the companions\' own snowmen take no press, and their faces go after the pointer the same way', async () => {
  await snowy({ who: ['clawd', 'bit'], at: [690, 910] });
  await desk.until(() => ['clawd', 'bit'].every(id => desk.me(id).idle));
  desk.world.place('clawd', 'w0:top', 690); desk.world.place('bit', 'w0:top', 910);
  desk.world.pass(building.first + 10 * SECOND); await desk.play(100); await desk.lie();
  const script = hooks.weather.builds(desk.me('clawd'), desk.me('bit'), true);
  assert.ok(script);
  desk.runtime.commands.run(desk.me('clawd'), async g => { await script(g); });
  await desk.until(() => hooks.weather.snowmen().finished > 0, 60 * SECOND);
  await desk.play(6 * SECOND);
  const [man] = hooks.weather.snowmen().men, i = man.balls.length - 1, y = man.y + (man.balls[i].top + 3) * man.s;
  assert.equal(man.own, false);
  assert.deepEqual(desk.regions(), []);
  for (const [dx, wants] of [[160, 1], [-160, -1]]) {
    const [was] = man.gaze, seen = [];                    // (it may look at somebody there already)
    desk.mouse.to({ x: man.x + dx, y });
    for (let t = 0; t < 900; t += 16) { await desk.play(1); seen.push(`${man.gaze[0]}/${man.nose[0]}`); }
    assert.deepEqual([man.gaze[0], man.nose[0]], [wants, wants]);
    assert.ok(was === wants || seen.some(one => one.startsWith(`${wants}/`) && one !== `${wants}/${wants}`), 'its eyes first');
  }
  const { n } = man;
  desk.mouse.press({ x: man.x, y }); await desk.mouse.moves([{ x: man.x + 80, y: y - 60, ms: 200 }]); desk.mouse.up(); await desk.play(200);
  assert.deepEqual([man.n, desk.ball()?.state === 'inHand'], [n, false]);
  // And it costs what the person's own does: a few frames while the pointer moves near it, none and no pictures once that rests.
  await desk.dry(); await desk.play(10 * SECOND);
  assert.equal(desk.level(), 'still');
  for (let i = 0; i < 10; i++) { await desk.mouse.moves([{ x: man.x + 150 - 20 * i, y: y - 60, ms: 32 }]); assert.equal(desk.level(), 'drift'); }
  await desk.play(gaze.lasts + 900);
  assert.equal(desk.level(), 'still', 'a pointer that rests costs nothing');
  const { pictures } = hooks.weather.snowmen();
  await desk.play(10 * SECOND);
  assert.deepEqual([desk.level(), hooks.weather.snowmen().pictures], ['still', pictures]);
  // (After a while it looks ahead again, its eyes and then its carrot: a picture each, once.)
  await desk.play(60 * SECOND);
  assert.ok(desk.level() === 'still' && hooks.weather.snowmen().pictures <= pictures + 2, `${hooks.weather.snowmen().pictures - pictures} pictures`);
});

test('with some of the person\'s own on the page the companions still build theirs, beside them on the same edge, too, and not where there is no room', async () => {
  for (const [what, at, builds] of [['at the other end', [420], true], ['on both sides of them', [330, 1290], true], ['between the two', [800], false]]) {
    await snowy({ who: ['clawd', 'bit'], at: [690, 910] });
    await desk.until(() => ['clawd', 'bit'].every(id => desk.me(id).idle));
    desk.world.place('clawd', 'floor', 30); desk.world.place('bit', 'floor', 90);      // (out of the way of the hand)
    for (const x of at) await desk.stack(x, [8, 6]);
    desk.mouse.to({ x: 5, y: 5 });
    desk.world.place('clawd', 'w0:top', 690); desk.world.place('bit', 'w0:top', 910);
    desk.world.pass(building.first + 10 * SECOND); await desk.play(100); await desk.lie();
    const before = desk.own().length, script = hooks.weather.builds(desk.me('clawd'), desk.me('bit'), true);
    assert.equal(before, at.length);
    assert.equal(!!script, builds, what);
    if (!script) continue;
    desk.runtime.commands.run(desk.me('clawd'), async g => { await script(g); });
    await desk.until(() => hooks.weather.snowmen().finished > 0, 60 * SECOND);
    const theirs = hooks.weather.snowmen().men.find(man => !man.own), wide = man => Math.max(...man.balls.map(({ across }) => across)) / 2 * man.s;
    assert.equal(desk.own().length, before, `${what}: the person's stay`);
    for (const man of desk.own()) assert.ok(Math.abs(man.x - theirs.x) > wide(man) + wide(theirs), `${what}: at ${theirs.x}, in the one at ${man.x}`);
  }
});

test('it asks for a few frames while the pointer moves near it, and for none half a second after', async () => {
  await snowy();
  await desk.dry();
  const man = await awake();
  await desk.play(2 * SECOND);
  assert.equal(desk.level(), 'still');
  const { x, y } = desk.top(man);
  desk.mouse.to({ x: x + 200, y });
  await desk.play(20);
  for (let i = 0; i < 20; i++) { await desk.mouse.moves([{ x: x + 200 - 10 * i, y: y - 60, ms: 32 }]); assert.equal(desk.level(), 'drift'); }
  await desk.play(gaze.lasts + 900);
  assert.equal(desk.level(), 'still', 'a pointer that rests costs nothing');
  desk.mouse.to({ x: x + 700, y: 300 });
  await desk.play(1500);
  for (let i = 0; i < 10; i++) { await desk.mouse.moves([{ x: x + 600 - 5 * i, y: 200, ms: 32 }]); assert.equal(desk.level(), 'still', 'nor one far away'); }
});

// ---------- what it is given ----------
// One stands on that edge, and it is time for it.
async function due(who = 'bit', { x = 700, at = 820, rs } = {}) {
  await snowy({ who: [who] });
  desk.world.place(who, 'w0:top', 1330);
  const man = await awake(x, rs);
  await desk.lie();
  desk.world.place(who, 'w0:top', at);
  desk.rests(who);
  man.gets.at = desk.world.now;
  return man;
}
const given = man => (['hat', 'scarf'].find(part => man.has.has(part)) ?? null);
const gets = (man, most = 40 * SECOND) => desk.until(() => given(man), most);

test('somebody who stands in the snow there brings it a hat or a scarf in its own color between 5 and 20 seconds after it woke, and only one', async () => {
  for (const what of GIFTS) {
    const man = await due();
    man.gets.what = what;
    await desk.until(() => man.gift, 40 * SECOND);
    assert.equal(man.gift.me, desk.me('bit'));
    let held = 0;
    for (const end = desk.world.now + 20 * SECOND; !given(man) && desk.world.now < end;) { for (const { x, y } of man.gift?.things ?? []) { held++; assert.ok(Math.hypot(x - desk.me('bit').x, y - desk.me('bit').y) < 45 * S, 'out of its reach'); } await desk.play(1); }
    assert.ok(held > 10, 'it is seen in its hand');
    assert.deepEqual([given(man), man.gets.color, man.gets.at], [what === 'scarf' ? 'scarf' : 'hat', colorsFor([desk.me('bit')]).cap, null]);
    await desk.until(() => !man.gift && desk.me('bit').idle, 20 * SECOND);
    assert.deepEqual(leftOn(desk.me('bit')), []);
    assert.ok(Math.abs(desk.me('bit').x - man.x) > man.balls[0].across / 2 * man.s, 'it stands in it');
    await desk.play(40 * SECOND);
    assert.deepEqual([man.gift, man.has.has('hat') && man.has.has('scarf')], [null, false], 'once');
  }
});

test('it comes no sooner than 5 seconds and no later than 20 after the face, when somebody is there', async () => {
  const [least, most] = own.gift.after;
  assert.deepEqual([least, most], [5 * SECOND, 20 * SECOND]);
  await snowy({ who: ['bit'] });
  desk.world.place('bit', 'w0:top', 1330);
  for (let i = 0; i < 6; i++) {
    const man = await desk.stack(420 + 150 * (i % 3), [6, 5]);
    await desk.until(() => man.woke !== null, 3 * SECOND);
    assert.ok(man.gets.at - man.woke >= least && man.gets.at - man.woke <= most, `${man.gets.at - man.woke}`);
    await desk.takesTop(man); await desk.mouse.moves([{ x: 1390, y: 300, ms: 200 }]); desk.mouse.up(); await desk.play(1500);
  }
});

test('nobody comes while the pointer is within 30 units of it, nor while the person works; one who has begun stops then, what it held falls, and it comes again later', async () => {
  const man = await due();
  desk.mouse.to({ x: man.x - 60, y: man.y - 30 });
  await desk.play(10 * SECOND);
  assert.deepEqual([man.gift, given(man)], [null, null], 'with the pointer there');
  desk.mouse.to({ x: 5, y: 5 });
  for (let t = 0; t < 10 * SECOND; t += 500) { desk.hears({ type: 'key' }); await desk.play(500); }
  assert.deepEqual([man.gift, given(man)], [null, null], 'while somebody types');
  await desk.until(() => man.gift?.things.length, 40 * SECOND);
  desk.mouse.to({ x: man.x + 40, y: man.y - 30 });
  await desk.play(100);
  assert.deepEqual([man.gift, given(man), hooks.weather.snowmen().air.length], [null, null, 1]);
  assert.ok(man.gets.at > desk.world.now + own.gift.after[0] - 200);
  await desk.play(1500);
  assert.deepEqual(leftOn(desk.me('bit')), []);
  desk.mouse.to({ x: 5, y: 5 });
  await gets(man, 90 * SECOND);
});

test('its window is dragged while somebody is on the way with a present, and then it stops: it stays where it is on that window', async () => {
  for (const [dx, dy] of [[5, 0], [-3, 0], [2, 4]]) {
    await snowy({ who: ['clawd'], windows: [[200, 1400, TOP, 860]] });
    const { world } = desk, me = desk.me('clawd');
    world.place('clawd', 'w0:top', 300);
    await desk.play(300);
    const man = await desk.stack(700, [10, 8, 6]);
    desk.mouse.to({ x: 5, y: 5 });
    world.place('clawd', 'w0:top', 300);
    desk.rests('clawd');
    await desk.until(() => man.gift && me.along, 90 * SECOND);
    await desk.play(100);
    let x = 0, y = 0, last = me.x;
    const looks = async (n, moves) => {
      for (let k = 0; k < n; k++) {
        if (moves) { x += dx; y += dy; desk.let([[200 + x, 1400 + x, TOP + y, 860 + y]]); }
        await world.frame(16);
        assert.ok(Math.abs(me.x - x - last) < 12 && me.y === TOP + y, `dragged by ${x}, ${y}: from ${last} to ${me.x - x}, ${me.y - y}`);
        last = me.x - x;
      }
    };
    await looks(12, true);
    assert.ok(me.moving, 'still on its way');
    desk.mouse.to({ x: man.x + 30, y: man.y - 60 });
    await looks(60, false);
    assert.deepEqual([man.gift, me.moving, me.anchor?.ledge.ownerId], [null, false, 'w0']);
  }
});

test('taken apart, what it was given falls beside it, is gone in a while, and it gets nothing more', async () => {
  const man = await due();
  await gets(man);
  await desk.until(() => !man.gift, 20 * SECOND);
  const what = given(man);
  await desk.takesTop(man);
  assert.equal(given(man), null);
  if (what === 'hat') assert.equal(hooks.weather.snowmen().air.filter(one => one.hat).length, 1);
  await desk.over(man); desk.mouse.up();
  await desk.play(own.wakes.after + 200);
  assert.notEqual(man.woke, null);
  desk.mouse.to({ x: 5, y: 5 });
  await desk.play(45 * SECOND);
  assert.deepEqual([given(man), man.gets.at, hooks.weather.snowmen().air.length], [null, null, 0]);
});

test('its head taken off while it looks at whoever brings it something, it soon asks for no frames any more', async () => {
  for (const after of [false, true]) {
    const man = await due();
    await desk.dry();
    man.gets.at = desk.world.now;
    await desk.until(() => man.gift && man.watches, 40 * SECOND);
    if (after) { await desk.until(() => !man.gift, 20 * SECOND); assert.ok(man.watches, 'it still looks'); } else await desk.play(400);
    await desk.takesTop(man);
    await desk.mouse.moves([{ x: 1390, y: 300, ms: 200 }]); desk.mouse.up();
    desk.mouse.to({ x: 5, y: 5 });
    await desk.play(12 * SECOND);
    assert.deepEqual([man.stack.length, man.watches, desk.level()], [1, null, 'still'], after ? 'right after it' : 'in the middle of it');
  }
});

test('whatever happens to the two while it is at it, nothing is left of it on anybody', async () => {
  const happens = {
    'its head is taken': async man => { await desk.takesTop(man); await desk.mouse.moves([{ x: 1390, y: 300, ms: 200 }]); desk.mouse.up(); },
    'it is picked up': () => { desk.runtime.commands.run(desk.me('bit'), async () => {}); },
    'the window closes': () => desk.let([[]]),
    'it is switched off': () => desk.choose({ kind: 'off', often: 'rarely', started: 0 }),
    'all is held still': () => holdIdle(true),
  };
  for (const [how, does] of Object.entries(happens)) for (const wait of [100, 1500, 2600]) {
    const man = await due();
    await desk.until(() => man.gift, 40 * SECOND);
    await desk.play(wait);
    await does(man);
    await desk.play(2 * SECOND); holdIdle(false);
    await desk.play(9 * SECOND);
    assert.ok(!man.gift || desk.own().includes(man), `${how} after ${wait}: it is still at it`);
    if (!man.gift) { await desk.until(() => desk.me('bit').idle, 20 * SECOND); assert.deepEqual(leftOn(desk.me('bit')), [], `${how} after ${wait}`); }
  }
});

test('every companion can bring something, with whatever body it has, and neither hides its face nor stands in it', async () => {
  const wrong = [];
  for (const [n, id] of ids.entries()) {
    const man = await due(id, { at: n % 2 ? 560 : 850, rs: n % 3 ? [9, 7] : [6, 9] });
    if (!desk.me(id).anchor) continue;
    try { await gets(man, 60 * SECOND); } catch { wrong.push(`${id} brings nothing`); continue; }
    await desk.until(() => !man.gift && desk.me(id).idle, 20 * SECOND);
    const me = desk.me(id), left = leftOn(me).filter(one => !['a prop: trail', 'a prop: pawprints'].includes(one)), head = desk.top(man);
    if (left.length) wrong.push(`${id}: ${left}`);           // (A snail's trail and pawprints fade by themselves.)
    if (me.hit && distanceFrom(me.hit, head.x, head.y) < 2 * S) wrong.push(`${id} stands before its face`);
  }
  assert.deepEqual(wrong, []);
});
