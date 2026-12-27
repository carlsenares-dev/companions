// The snowball rolled up big (engine/weather/ball.js, hits.js, ride.js): how large it gets, whom it bowls over and whom it takes along inside it, and how that
// ends. In the real runtime with the real snow and a mouse that takes the ball, rolls it and throws it.
//   node --test tools/weather-big.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { lowestOf, spin, watchDrawing } from './lib/in-the-ball.mjs';
import { designs, ids } from './lib/live.mjs';
import { block } from './lib/plain-blocks.mjs';
import { env, tick, wait } from '../engine/core.js';
import { holdIdle } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { props } from '../engine/stage.js';
import { arrive, travelTo } from '../engine/travel.js';
import { FLOOR as GROUND } from '../engine/world.js';
import * as particles from '../engine/particles.js';
import { insideOf, middleOf } from '../engine/weather/inside.js';
import { createBallLook } from '../engine/weather/balllook.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const { ball: own } = SNOW_WEATHER, S = 4, TOP = 520, FLOOR = 880, SECOND = 1000;
let desk = null;
afterEach(async () => {
  holdIdle(false);
  const wrong = desk?.errors ?? [];
  await desk?.close(); desk = null;
  assert.deepEqual(wrong.map(String), []);
});
// (One that the person let go of on lying snow is a snowman of one ball: weather-stack.test.mjs.)
const ball = () => desk.one(), R = (r = ball().r) => r * S;

// A desktop on which a ball lies, and it's in the hand: at rest at a point, made to be so large.
async function inHand(x, y, r = null, { who = ['bit'], at = 'floor', from = 60, ...more } = {}) {
  await desk?.close();
  desk = await snowballDesk(who, { every: 50, lies: 5, ...more });
  who.forEach((id, i) => desk.world.place(id, at, from + 90 * i));
  await desk.aBall();
  desk.every = 16;
  assert.deepEqual(await desk.grab(), { thing: 'snowball' });
  await desk.mouse.moves([{ x: desk.mouse.at.x, y: Math.min(200, y), ms: 160 }]); await desk.play(200);
  if (r) ball().r = r;
  await desk.mouse.moves([{ x, y: Math.min(200, y), ms: 400 }, { x, y, ms: 240 }]);
  await desk.play(160);
}
// All the snow there is on a window, or on the floor (i = 'floor'), between two places.
function snow(from = 0, to = 1600, i = 0) {
  if (i !== 'floor') return desk.snow(from, to, i);
  let sum = 0;
  for (let x = from + 2; x < to; x += S) sum += hooks.weather.depthAt(GROUND, x);
  return sum;
}

// ---------- how large it gets ----------












// ---------- whom it hits ----------
const { hits, riding } = SNOW_WEATHER;
// (There is little snow on its way: it stays about as large as that.)
// Rolls it at somebody who is on the window (or wherever `gets` puts them), so fast (units a second), from so far beside them (pixels). Then it has been let go.
async function rolls(who, r, { speed = 260, from = 300, at = 800, apart = 60, every = 16, gets = () => {}, windows = [[200, 1400, TOP]], lies = 2.5, ...more } = {}) {
  await inHand(at - from - speed * own.throws.over / SECOND * S, TOP - R(r) - 2, null, { who: [].concat(who), at: 'w0:top', from: at, windows, lies, ...more });
  [].concat(who).forEach((id, i) => desk.world.place(id, 'w0:top', at + apart * i));
  ball().r = r;
  await gets();
  desk.every = every;
  await fling(speed, 0);
}
// Another one like it on the same desk, from as far beside it.
async function again(r, { speed = 340, from = 300, at = 800 } = {}) {
  await desk.another();
  const x = at - from - speed * own.throws.over / SECOND * S, y = TOP - R(r) - 2;
  await desk.mouse.moves([{ x: desk.mouse.at.x, y: 200, ms: 160 }, { x, y: 200, ms: 400 }, { x, y, ms: 240 }]);
  await desk.play(160);
  ball().r = r;
  await fling(speed, 0);
}
async function fling(vx, vy) {
  const { x, y } = desk.mouse.at, part = own.throws.over / SECOND * S;
  await desk.mouse.moves([{ x: x + vx * part, y: y + vy * part + (vy ? 0 : 6), ms: own.throws.over }]);
  desk.mouse.up();
}
// Until somebody is in it (true), or it has met everybody there is and hasn't got anybody a moment later.
const inside = () => !!ball()?.riders?.some(one => one.since !== null);
// Since when somebody has been in it.
const since = () => Math.min(...ball().riders.filter(one => one.since !== null).map(one => one.since));
async function takes(met = 1, most = 3 * SECOND) {
  for (const end = desk.world.now + most; ball() && !inside() && desk.world.now < end; await desk.play(1)) if (ball().met?.size >= met) { await desk.play(3 * desk.every); break; }
  return inside();
}
// Each frame until then, and how fast the ball was in each.
async function frames(ms, look = () => {}) { for (const end = desk.world.now + ms; desk.world.now < end;) { await desk.play(1); look(); } }
// How much of its speed it lost when it met somebody, beyond what it loses anyway (a share), and whether it was still there after that.
async function meets(id, most = 3 * SECOND) {
  const me = desk.me(id);
  let was = null, now = null;
  for (const end = desk.world.now + most; ball() && !ball().met.has(me) && desk.world.now < end;) { was = ball().vx; await desk.play(1); }
  now = ball()?.vx ?? null;
  return { lost: now === null ? null : 1 - now / (was - Math.sign(was) * own.slows * S * desk.every / SECOND), there: !!ball() };
}
// Whether it lies or stands on its head within the next moments.
async function tips(id, ms = 700) { const me = desk.me(id); let most = 0; await frames(ms, () => { most = Math.max(most, Math.abs(me.rot)); }); return most; }
const wellAgain = async (id, most = 30 * SECOND) => { const me = desk.me(id); await desk.until(() => me.idle && !leftOn(me).length, most).catch(() => {}); assert.deepEqual(leftOn(me), [], id); };

const bare = () => { for (let x = 202; x < 1400; x += S) desk.take(x, 9); };      // (so that it stays as large as it is)
// How somebody can be there, on something.
const THERE = {
  stands: () => {},
  sits: id => { const me = desk.me(id); arrive(me, { ...me.anchor, rest: 'sit' }); },
  sleeps: id => { const me = desk.me(id); desk.runtime.commands.run(me, async g => { me.sleeping = true; me.pose.eyes = 'sleep'; for (;;) await wait(1000, g); }); },
  walks: id => { const me = desk.me(id), { ledge } = me.anchor; desk.runtime.commands.run(me, g => travelTo({ ledge, dx: 900, rest: 'stand' }, g, 'walk')); },
};


// (One under 11 of its pixels: weather-caught.test.mjs.)


// Everybody it can't take along: how they get there, and what comes of it: whether it costs the ball some speed, whether they fall over and whether the ball goes on.
const nowhere = (id, kind, rest = 'stand') => { const me = desk.me(id), ledge = { id: 'made-up', ownerId: null, kind, geom: () => ({ x1: 700, x2: 900, y: me.y, room: 500 }) }; return { ledge, dx: 100, rest }; };
const goesOn = (id, fn) => { const me = desk.me(id); desk.runtime.commands.run(me, async g => { fn(me); for (;;) await wait(1000, g); }); };
const LINES = {
  'one that can\'t be hit': { host: { hittable: () => 'no' }, costs: false, falls: false },
  'one that is busy with others': { host: { hittable: () => 'busy' }, costs: false, falls: false, specks: true },
  'one that hangs': { gets: id => goesOn(id, me => { const spot = nowhere(id, 'edge', 'hang'); me.y -= 90; me.rot = Math.PI; me.anchor = spot; }), costs: true },
  'one high up in a jump': { gets: id => goesOn(id, me => { me.jump = 40; }), costs: true, falls: true },
  'one on somebody\'s head': { gets: id => goesOn(id, me => { me.anchor = nowhere(id, 'top'); }), costs: true, falls: true },
  'one that hovers': { id: 'ghost', gets: id => goesOn(id, me => { me.anchor = nowhere(id, 'air'); }), costs: true, falls: true },
  'one at Still': { gets: id => desk.runtime.setCompanion(id, { activity: 'still' }), costs: false, falls: false, specks: true },
  'one that sleeps at Still': { gets: id => { desk.runtime.setCompanion(id, { activity: 'still' }); THERE.sleeps(id); }, costs: true, falls: true },
  // (Nobody there is today has so large a face.)
  'one whose face is too large for it': { id: block('broad', 44, 10, { eyes: [2, 40] }), costs: true, falls: true },
};
for (const [who, { id = 'bit', gets = () => {}, host = {}, costs, falls, specks = costs }] of Object.entries(LINES)) {
  test(`${who} isn't taken along: the ball goes on${costs ? ', a share slower' : ''}`, async () => {
    await rolls(id, 13, { host, gets: async () => { gets(id); await desk.play(50); } });
    const me = desk.me(id), { gen } = me, { lost, there } = await meets(id);
    assert.ok(there, 'it goes on');
    assert.deepEqual(ball().riders, [], 'its seat is still free');
    assert.ok(Math.abs(lost - (costs ? hits.costs : 0)) < 0.02, `it lost ${lost}`);
    assert.equal([...props].some(o => o.kind === 'specks'), specks, 'snow sticks to it');
    if (host.hittable) assert.equal(me.gen, gen, 'it goes on with what it does');
    const x = ball().x, tilt = await tips(id, 500);
    assert.ok(!ball() || (!inside() && ball().x > x), 'nobody is in it');
    if (falls !== undefined) assert.ok(falls ? tilt > 1.2 : tilt < 0.6, `turned by ${tilt}`);
  });
}




test('two that it touches at once: the nearer one gets in first, and both are in it', async () => {
  // How far one that stands upright is from the ball, or from such a point, by the parts that take clicks; and where that is as it comes from the left and touches them.
  const far = ({ hit: { x, y, s, parts } }, at = ball()) => Math.min(...parts.map(([l, t, r, b]) => Math.hypot(Math.max(x + l * s - at.x, 0, at.x - x - r * s), Math.max(y + t * s - at.y, 0, at.y - y - b * s))));
  const touches = me => { const at = { x: me.x - 300, y: TOP - R() }; while (far(me, at) > R()) at.x += 0.25; return at.x; };
  const nearer = new Set();
  // (Both at once, but for a pixel or two: which of them is the nearer one goes by that.)
  for (const shift of [-2, -1, 0, 1, 2]) {
    const asked = [];
    await rolls(['bit', 'terminal'], 13, { speed: 440, host: { hittable: me => { asked.push({ id: me.design.id, x: ball().x, far: far(me) }); return 'yes'; } },
      gets: async () => { const [bit, terminal] = ['bit', 'terminal'].map(desk.me); desk.world.place('terminal', 'w0:top', 800); await desk.play(50); desk.world.place('terminal', 'w0:top', 800 + touches(bit) - touches(terminal) + shift); await desk.play(50); } });
    await desk.until(() => asked.length === 2);
    const [first, second] = asked;
    console.log('SAW', shift, JSON.stringify(asked), ['bit','terminal'].map(id => { const m = desk.me(id); return [m.x, m.y, m.jump, m.moving, m.idle].join(' '); }).join(' | '));
    await desk.play(400);
    assert.deepEqual(ball().riders.map(({ rider, since: at }) => [rider.me.design.id, at !== null]), [[first.id, true], [second.id, true]]);
    for (const { id } of asked) assert.ok(Math.abs(desk.me(id).x - ball().x) < R(), `${id} is in it`);
    if (first.x !== second.x) continue;
    assert.ok(first.far <= second.far, `${first.id} at ${first.far}, ${second.id} at ${second.far}`);
    nearer.add(first.id);
  }
  assert.equal(nearer.size, 2, 'each of them was the nearer one once, at the same place of the ball');
});

// ---------- in the ball ----------
// Looks at every frame of a ride, from when it's in the ball on: what is wrong with it, and how it went.
function ridesWell(me, edge = TOP) {
  const wrong = new Set(), got = { frames: 0, turns: 0, lifted: 0, wrong, off: null, first: null };
  got.look = drawing => {
    const b = ball(), deep = lowestOf(me) - edge;
    if (!inside()) return;
    if (deep > 1.1 && b.y < edge) wrong.add(`${deep.toFixed(1)} px of it are under the edge`);
    if (got.first === null) { got.first = spin(me.rot); if (Math.abs(got.first) > 0.3) wrong.add(`it gets in turned by ${got.first}`); }
    if (desk.world.now <= since() + riding.draws + desk.every) return;           // (it is on its way in)
    if (b.lift && b.lift === b.needed && deep < -2.1) wrong.add(`it is lifted ${-deep.toFixed(1)} px too high`);
    const shown = drawing.nearest(b.x + b.vx * b.rest / SECOND, b.y + b.vy * b.rest / SECOND - b.lift), mine = drawing.all.find(d => d !== shown && Math.abs(d.x - Math.round(me.x)) < 0.01 && Math.abs(d.y - Math.round(me.y)) < 0.01) ?? { x: Math.round(me.x), y: Math.round(me.y), rot: 0 };
    // (The middle of its body, or what else of it is to be in the middle of one of that size.)
    const { x, y } = middleOf(insideOf(me, SNOW_WEATHER), Math.round(2 * b.r) * S / 2 / me.s, 0), cos = Math.cos(mine.rot), sin = Math.sin(mine.rot), far = Math.hypot(mine.x + (x * cos - y * sin) * me.s - shown.x, mine.y + (x * sin + y * cos) * me.s - shown.y);
    got.frames++;
    if (far > 1.6) wrong.add(`its middle is ${far.toFixed(1)} px off that of the ball`);
    got.off ??= spin(mine.rot - shown.rot);
    if (Math.abs(spin(mine.rot - shown.rot - got.off)) > 0.002) wrong.add(`turned by ${mine.rot}, the ball by ${shown.rot}`);
    const beside = Math.abs(shown.x - b.x - b.vx * b.rest / SECOND);            // (where it would be by now, with what is left of the time)
    if (Math.abs(beside - (b.trembles ? riding.shakes * S : 0)) > 0.6) wrong.add(`the ball is drawn ${beside} px beside its place`);
    got.lifted = Math.max(got.lifted, b.y - shown.y); got.turns = Math.max(got.turns, (mine.rot - got.off) / (2 * Math.PI), Math.abs(b.angle) / (2 * Math.PI));
  };
  return got;
}






// ---------- how it ends ----------
// Kept as fast as that from the first frame of the ride on.
const keeps = speed => () => { if (inside()) ball().vx = speed * S; };
// Plays on until nobody is in it any more. What the ball was like at the end, and how long that took.
async function rideOut(each = () => {}) {
  const from = since();
  let last = null;
  for (let k = 0; inside(); k++) { if (k > 3000) throw new Error('It never ends'); last = { ...ball(), at: desk.world.now }; each(); await desk.play(1); }
  return { ...last, took: desk.world.now - from };
}
const ENDS = {
  'when it gets slow, after it trembled for a moment': { speed: 200, async check(end) { assert.ok(end.trembles > 200 && end.trembles < riding.trembles + 20 && end.vx === 0 && end.state === 'rolling', `${end.trembles}`); } },
  'after six seconds, however fast it is': { keeps: 45, from: 100, at: 350, speed: 120, async check(end) { assert.ok(Math.abs(end.took - riding.lasts) < 50 && end.trembles === 0, `after ${end.took}`); } },
  'at the side of a window, however slow': { keeps: 25, windows: [[200, 1400, TOP], [960, 1300, 300]], async check(end) { assert.ok(end.x > 860 && end.x <= 960 - end.r * S + 1 && !end.trembles, `at ${end.x}`); } },
  'at the side of the screen, however slow': { keeps: 25, at: 1400, windows: [[200, 1600, TOP]], async check(end) { assert.ok(end.x > 1480 && end.x <= 1600 - end.r * S + 1 && !end.trembles, `at ${end.x}`); } },
  'where it comes down after a long fall': { keeps: 120, at: 600, windows: [[200, 800, TOP]], async check(end) { assert.ok(end.state === 'flying' && end.y > FLOOR - end.r * S - 40, `at ${end.y}`); } },
  'with the weather': { after: 400, ends: () => desk.choose({ kind: 'off' }) },
  'when balls are switched off': { after: 400, ends: () => desk.choose({ balls: false }) },
  'with the weather, while all of it stands still': { after: 400, paused: true, ends: () => desk.choose({ kind: 'off' }) },
  'when balls are switched off, while all of it stands still': { after: 400, paused: true, ends: () => desk.choose({ balls: false }) },
  'with a new size of the page': { after: 400, ends: () => { desk.screen.width = 1200; desk.let([[200, 1000, TOP]]); } },
  'when the weather fails': { after: 400, fails: true, ends: () => { ball().vx = 0; Object.defineProperty(ball(), 'angle', { enumerable: false, get() { throw new Error('made up'); } }); } },
};
for (const [size, name] of [[13, 'the ride'], [8, 'the ride in a middle one']]) for (const [how, { keeps: speed = null, check = () => {}, after = null, ends = () => {}, paused = false, fails = false, ...more }] of Object.entries(ENDS)) {
  test(`${name} ends ${how}: then it stands upright on something, dizzy, and is itself again`, async () => {
    await rolls('bit', size, { lies: size < hits.large ? 1.4 : 2.5, ...more });
    assert.ok(await takes()); assert.equal(!!ball().shell, size < hits.large, 'it has grown for that');
    const me = desk.me('bit'), each = speed ? keeps(speed) : () => {};
    if (after) {
      await desk.play(after);
      assert.ok(inside());
      if (paused) { desk.runtime.pause(); const { x, y, rot } = me; ends(); await desk.play(500); assert.deepEqual([me.x, me.y, me.rot], [x, y, rot], 'nothing moves'); desk.runtime.resume(); } else ends();
    }
    const end = await rideOut(each);
    await check(end);
    if (!after || how.includes('balls')) assert.equal(ball(), null);
    const { x } = me, dizzy = () => [...props].some(o => o.kind === 'dizzy' && o.owner === me) || ['left', 'up', 'right', 'down'].includes(me.pose.eyes);
    assert.ok(Math.abs(x - end.x) < end.r * S + 20, `it comes out at ${x}, the ball was at ${end.x}`);
    // It turns upright without a jerk, and never into the ground.
    let turns = 0, deep = -Infinity;
    for (let { rot } = me, k = 0; !(me.anchor && dizzy()); k++) {
      assert.ok(k < 400, 'dizzy');
      await desk.play(1);
      turns = Math.max(turns, Math.abs(spin(me.rot - rot))); ({ rot } = me);
      if (me.moving && !me.anchor) deep = Math.max(deep, lowestOf(me) - FLOOR);
    }
    assert.ok(turns < 0.8, `turned by ${turns} in a frame`); assert.ok(deep < 2, `${deep} px under the floor`);
    assert.ok(Math.abs(me.rot) < 0.3 && me.y <= FLOOR + 1);
    await wellAgain('bit', 60 * SECOND);
    if (fails) { assert.ok(desk.errors.some(e => /made up/.test(e))); desk.errors.length = 0; }
    let ran = false;
    desk.runtime.commands.run(me, async () => { ran = true; });
    await desk.until(() => ran, SECOND);
  });
}






// ---------- cut short ----------
const middle = () => { const { l, r, t, b } = desk.me('bit').bbox; return { x: (l + r) / 2, y: (t + b) / 2, pointerId: 1 }; };
const CUTS = {
  'picked up': { now() { const at = middle(); desk.runtime.commands.hold('bit', at); return async () => { for (let i = 1; i < 6; i++) { desk.hears({ type: 'move', ...at, x: at.x - 6 * i, y: at.y - 20 * i, pressed: true }); await desk.play(16); } assert.ok(desk.me('bit').held); desk.hears({ type: 'up', ...at, x: at.x - 36, y: at.y - 100 }); }; } },
  'clicked': { now() { const at = middle(); desk.runtime.commands.hold('bit', at); return async () => { desk.hears({ type: 'up', ...at }); await desk.play(16); }; } },
  'given something else to do': { now() {
    // (It begins right there where it was shown last, upright with its middle where that was.)
    const me = desk.me('bit'), { rig: { top, bottom }, s, rot } = me, x = me.x - (top + bottom + 1) / 2 * s * Math.sin(rot);
    desk.runtime.commands.run(me, async g => { assert.ok(Math.abs(me.x - x) < 1 && me.rot === 0, `it begins at ${me.x}, and it was at ${x}`); await wait(300, g); });
  } },
  'sent off': { who: ['bit', 'fox'], now() { desk.runtime.setOnScreen('bit', false); return async () => { await desk.play(400); desk.runtime.setOnScreen('bit', true); }; } },
  'asked for in a duel': { who: ['bit', 'fox'], now() { desk.shown = false; desk.runtime.showMe.play('bit', 'fight.duel', { with: 'fox' }).then(() => { desk.shown = true; }); return () => desk.until(() => desk.shown, 120 * SECOND); } },
  'put at Still': { now() { desk.runtime.setCompanion('bit', { activity: 'still' }); } },
  'given another design': { now() { const done = desk.runtime.replaceDesign('bit', { ...designs.bit, name: 'Bit 2' }); return () => done; } },
};
// (A middle one that caught it has grown for that: nobody gets that ball, it bursts.)
for (const [size, goes] of [[13, 'rolls on alone'], [8, 'bursts, a middle one']]) for (const [how, { who = ['bit'], now }] of Object.entries(CUTS)) for (const when of ['before it is in', 'in the first frame', 'in the middle of a ride']) {
  test(`${how} ${when}: the ball never moves it again and ${goes}, and nothing of it is left`, async () => {
    let after = null, gen = null;
    const cut = () => { ({ gen } = desk.me('bit')); after = now() ?? (() => {}); };
    const sudden = { wraps: ({ strike }) => ({ strike(me, it) { const did = strike(me, it); if (did && !after) Promise.resolve().then(cut); return did; } }) };
    await rolls(who, size, { lies: size < hits.large ? 1.4 : 2.5, host: when === 'before it is in' ? sudden : {}, gets: () => { if (who[1]) desk.world.place(who[1], 'floor', 1300); } });
    if (when === 'before it is in') await desk.until(() => after); else { assert.ok(await takes()); if (when !== 'in the first frame') await desk.play(450); cut(); }
    const me = desk.me('bit');
    if (how === 'asked for in a duel') await desk.until(() => me.gen !== gen, SECOND);      // (that takes a moment to load)
    const { x, vx } = ball(), at = me.x;
    await desk.play(1);
    if (size === 13) {
      assert.deepEqual([ball().riders.length, ball().lift < 60], [0, true], 'its seat is empty');
      assert.ok(ball().x > x && ball().vx > 0.8 * vx, 'it rolls on');
    } else { if (how === 'given another design') await desk.play(48); assert.ok(!ball()); }
    const does = after();
    await desk.play(32);
    assert.ok(!desk.me('bit').hit || Math.abs(desk.me('bit').x - at) < 160, 'it begins where it was');
    await does;
    await desk.until(() => !ball() || !['flying', 'rolling'].includes(ball().state));
    await wellAgain('bit', 120 * SECOND);
    assert.ok(![...props].some(o => ['dizzy', 'snowball'].includes(o.kind)));
  });
}



// ---------- everybody ----------
// (In three parts, so that none of them takes long.)
for (const part of [0, 1, 2]) test(`each of them fits into one that is just large enough to take somebody along, and into larger ones; a whole ride for each (${part + 1} of 3)`, async () => {
  const wrong = [];
  for (const id of ids.filter((_, i) => i % 3 === part)) {
    await rolls(id, 11.2, { gets: bare, speed: 340, every: 33 });
    const me = desk.me(id);
    if (!await takes()) { wrong.push(`${id} isn't taken along`); continue; }
    const drawing = watchDrawing(), got = ridesWell(me);
    try { while (inside()) { drawing.clear(); await desk.play(1); if (inside()) got.look(drawing); } } finally { drawing.stop(); }
    if (got.wrong.size) wrong.push(`${id}: ${[...got.wrong].slice(0, 3)}`);
    if (got.frames < 15) wrong.push(`${id}: only ${got.frames} frames`);
    await desk.until(() => me.idle && !leftOn(me).length, 60 * SECOND).catch(() => {});
    if (leftOn(me).length) wrong.push(`${id} after it: ${leftOn(me)}`);
    if (desk.errors.length) wrong.push(`${id}: ${desk.errors.splice(0).map(String)}`);
  }
  assert.deepEqual(wrong, []);
});
