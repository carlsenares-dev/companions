// Whoever the person hits with a snowball throws one back (engine/weather/throwback.js): in the real runtime, with real throws out of the hand of a mouse. It lies beside
// the pointer then, and is the next one to throw. tools/soak/ball.mjs counts how often that is in two hours, tools/soak/hits.mjs cuts it short on everybody.
//   node --test tools/weather-back.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { ids } from './lib/live.mjs';
import { leftOn } from './lib/left-on.mjs';
import { holdIdle } from '../engine/companion.js';
import { hooks } from '../engine/hooks.js';
import { fighters } from '../engine/abilities/snowballfight.js';
import { pointerInput, pointerWas, resetPointer } from '../engine/pointer.js';
import { props } from '../engine/stage.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const { ball: own, back, hits: rules, offers } = SNOW_WEATHER, S = 4, TOP = 520, SECOND = 1000, MIDDLE = 7;
let desk = null;
const closes = async () => { holdIdle(false); const wrong = desk?.errors ?? []; await desk?.close(); desk = null; assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

const ball = () => desk.ball(), me = (id = 'clawd') => desk.me(id);
const returns = () => ball()?.let === 'gently';                        // (in the air on its way back, or come down from there)
const makes = id => [...props].some(o => o.kind === 'snowball' && o.owner === me(id)), looks = id => [...props].some(o => o.kind === 'glint' && o.owner === me(id));

// Some on a window, and a ball that the person can take. at: how far from the left each stands.
async function withSome(at = { clawd: 1000 }, { on = 'w0:top', ...more } = {}) {
  await closes();
  desk = await snowballDesk(Object.keys(at), { every: 50, options: { activity: 'background', gatherings: 'never' }, ...more });
  for (const [id, x] of Object.entries(at)) desk.world.place(id, on, x);
  await desk.aBall();
  // (One that lives there may have gone somewhere else meanwhile.)
  if (more.alive) for (const [id, x] of Object.entries(at)) { await desk.until(() => me(id).idle && !me(id).moving); desk.world.place(id, on, x); }
  desk.every = 16;
}
// The person takes the ball that lies there, or rubs another one together, and hits somebody with it.
async function throwsAt(id = 'clawd', { r = own.size, takes = async () => { await desk.aBall(); return desk.grab(); }, ...more } = {}) {
  assert.deepEqual(await takes(), { thing: 'snowball' });
  const { gen } = me(id);
  await desk.throwsAt(id, { r, ...more });
  assert.equal(ball().from, null, 'the person let go of it');
  await desk.until(() => !ball(), 8 * SECOND);               // (a middle one may roll on with them first)
  assert.notEqual(me(id).gen, gen, `${id} takes notice of it`);
}
// Until its reaction is over: what came of it. (`flew`: back to the person, beside the pointer or, every second one, against the glass: tools/weather-glass.test.mjs.)
async function goesOn(id = 'clawd') {
  const got = { looked: false, made: false, held: false, flew: false };
  await desk.until(() => {
    got.looked ||= looks(id); got.made ||= makes(id) || ball()?.offer?.g.me === me(id); got.held ||= !!ball()?.offer?.ready; got.flew ||= (returns() && ball().state === 'flying') || !!hooks.weather.glass()?.ball;
    return me(id).idle || (got.held && desk.boxes());
  }, 30 * SECOND);
  return got;
}
const NOTHING = { looked: false, made: false, held: false, flew: false };
const lies = () => desk.until(() => ball()?.state === 'lying', 4 * SECOND);
// It doesn't throw or give it: what it has made goes somewhere else then (endings.js), and is no ball that lies there.
const gift = () => [...props].find(o => o.gift), gifts = () => hooks.weather.gifts();
async function usedUp() {
  await desk.until(() => { assert.ok(!ball() || ball().state === 'offered', 'none lies there'); return !ball() && !gift() && me().idle; }, 30 * SECOND);
  const { held, burst, ...ends } = gifts();
  assert.deepEqual([held, burst, Object.values(ends).reduce((a, b) => a + b)], [1, 0, 1], JSON.stringify(gifts()));
  assert.deepEqual([leftOn(me()), desk.left()], [[], []]);
}

// ---------- it comes back ----------
for (const r of [own.size, MIDDLE]) for (const every of [16, 100]) for (const from of [-440, 340]) {
  test(`hit by a ${r < rules.middle ? 'small' : 'middle'} one from the ${from < 0 ? 'left' : 'right'}, it throws one back that lies beside the pointer, with a frame every ${every} ms`, async () => {
    await withSome();
    await throwsAt('clawd', { r, from, every });
    const at = desk.mouse.at;
    await desk.until(() => looks('clawd'), 8 * SECOND);
    assert.equal(me().pose.eyes, from < 0 ? 'left' : 'right', 'it looks at the pointer');
    await desk.until(() => returns() && ball().state === 'flying', 5 * SECOND);
    assert.equal(hooks.weather.thrower(), me(), 'for as long as it is in the air nobody else throws one');
    let high = Infinity;
    await desk.until(() => { high = Math.min(high, ball().y); return ball().state !== 'flying'; }, 4 * SECOND);
    assert.equal(ball().state, 'lying');
    assert.ok(high < TOP - 20 * S, `it goes ${(TOP - high) / S} units high`);
    const meant = at.x + Math.sign(me().x - at.x) * back.beside * S;
    assert.ok(Math.abs(ball().x - meant) <= 3 * S, `at ${ball().x}, not ${meant}`);
    assert.ok(Math.hypot(ball().x - at.x, ball().y - at.y) > ball().r * S + 3, 'not under it');
    assert.equal(ball().r, own.size);
    await desk.until(() => me().idle, 4 * SECOND);
    assert.deepEqual([leftOn(me()), me().anchor.ledge.id], [[], 'w0:top']);
  });
}

test(`it lies there for ${own.lies.back / SECOND} seconds for the next throw, and crumbles then; one that the person had in their hand since lies as long as any of theirs`, async () => {
  for (const takes of [false, true]) {
    await withSome();
    await throwsAt();
    await desk.until(returns, 8 * SECOND); await lies();
    const from = desk.world.now;
    if (takes) {
      // (Where no snow lies it stays a ball.)
      assert.deepEqual(await desk.grab(), { thing: 'snowball' });
      for (let x = 560; x < 700; x += S) desk.take(x, 9);
      await desk.mouse.moves([{ x: 630, y: 400, ms: 300 }, { x: 630, y: TOP - 6 * S, ms: 200 }]); await desk.play(300);
      desk.mouse.up(); desk.mouse.to({ x: 100, y: 100 });
      await lies();
      await desk.play(own.lies.back + 30 * SECOND);
      assert.equal(ball()?.state, 'lying', 'it is theirs');
      continue;
    }
    desk.mouse.to({ x: 100, y: 100 });
    await desk.until(() => !ball() || ball().going, 60 * SECOND);
    assert.ok(Math.abs(desk.world.now - from - own.lies.back) < 200, `after ${desk.world.now - from} ms`);
    await desk.until(() => !ball(), 6 * SECOND);
  }
});

for (const [falls, below, bottom] of [['the window below', [[200, 800, 700]], true], ['the bottom of the screen, with snow there', [], true], ['the bottom of the screen, without snow there', [], false]]) {
  test(`its time runs on when its window closes and it falls on ${falls}`, async () => {
    const stays = [[820, 1300, TOP], ...below];
    await withSome({ clawd: 1000 }, { on: 'w1:top', windows: [[100, 800, TOP, 640], ...stays] });
    desk.choose({ bottom });
    await throwsAt();
    await desk.until(returns, 8 * SECOND); await lies();
    const from = desk.world.now, one = ball(), { y } = one;
    assert.ok(one.x < 800 && one.from === me(), 'it lies on the left window');
    desk.mouse.to({ x: 100, y: 100 });
    await desk.play(4 * SECOND);
    desk.let([[], ...stays]);
    await desk.until(() => ball() !== one || (one.state === 'lying' && one.y > y + 100), 4 * SECOND);
    assert.equal(ball(), one, 'it lies there now');
    await desk.until(() => ball() !== one || one.going, 60 * SECOND);
    assert.ok(Math.abs(desk.world.now - from - own.lies.back) < 200, `after ${desk.world.now - from} ms`);
    await desk.until(() => ball() !== one, 6 * SECOND);
  });
}

test('it can be taken from there at once, without moving away first, and thrown again', async () => {
  await withSome({ clawd: 1000, bit: 500 });
  await throwsAt('clawd');
  await desk.until(returns, 8 * SECOND);
  assert.equal(ball().from, me('clawd'), 'it is that one\'s then');
  await lies();
  await desk.play(300);
  await throwsAt('bit', { from: 200, takes: () => desk.mouse.press() });
});

test('while two have a snowball fight it holds its ball out beside itself, and throws it only without that', async () => {
  for (const fight of [true, false]) {
    await withSome({ clawd: 1000, bit: 300, tux: 460 });
    assert.deepEqual(await desk.grab(), { thing: 'snowball' });
    if (fight) assert.ok(hooks.weather.fights(me('bit'), me('tux')));
    await throwsAt('clawd', { takes: () => ({ thing: 'snowball' }) });
    const { made, held, flew } = await goesOn();
    assert.deepEqual([made, held, flew, !!fighters()], [true, fight, !fight, fight], `${fight}`);
  }
});

test('it is aimed at where the pointer was a moment before it let go', async () => {
  await withSome();
  await throwsAt();
  const way = [];
  let { x } = desk.mouse.at;
  const { y } = desk.mouse.at;
  while (!(returns() && ball().state === 'flying')) { desk.mouse.to({ x: x -= 1, y }); await desk.play(1); way.push({ t: desk.world.now, x }); assert.ok(way.length < 600); }
  const then = way.findLast(({ t }) => t <= desk.world.now - back.ago).x;
  assert.ok(then - x > 15, 'it went on since');
  desk.mouse.to({ x: 100, y });                                           // (and where it goes from then on doesn't matter)
  await lies();
  assert.ok(Math.abs(ball().x - then - back.beside * S) <= 3 * S, `at ${ball().x}, the pointer was at ${then}`);
});

test('a pointer has a place of a moment ago only when it was here then and can hover', () => {
  resetPointer();
  assert.equal(pointerWas(300, 1000), null);
  pointerInput({ type: 'move', x: 10, y: 20 }, 1000);
  assert.equal(pointerWas(300, 1200), null, 'it came just now');
  assert.deepEqual(pointerWas(300, 1300), { x: 10, y: 20 });
  pointerInput({ type: 'move', x: 50, y: 60 }, 1400);
  assert.deepEqual([pointerWas(300, 1500), pointerWas(300, 1700)], [{ x: 10, y: 20 }, { x: 50, y: 60 }]);
  pointerInput({ type: 'out' }, 1800);
  assert.equal(pointerWas(300, 2500), null);
  pointerInput({ type: 'move', x: 1, y: 1, pointerType: 'touch' }, 2600);
  assert.equal(pointerWas(300, 3000), null);
  resetPointer();
});

test('on its way it hits nobody and has no boxes', async () => {
  await withSome({ clawd: 1100, cursor: 880 });
  desk.runtime.setCompanion('cursor', { size: 2 });
  await desk.play(300);
  await throwsAt('cursor', { from: -360 });                                  // (so Cursor has something to do, and isn't hit again for a while)
  desk.hears({ type: 'key' });                                            // (it throws none back: the first one that comes back is Clawd's, and that goes to the pointer)
  await desk.until(() => me('cursor').idle, 30 * SECOND);
  await desk.play(back.again);
  await throwsAt('clawd', { from: 300 });
  desk.mouse.to({ x: 760, y: 420 });                                      // (just past Cursor, who is tall: it comes down through it)
  await desk.until(() => returns() && ball().state === 'flying', 8 * SECOND);
  const { gen } = me('cursor');
  let through = false;
  while (ball().state === 'flying') {
    const { l, r, t } = me('cursor').bbox;
    through ||= ball().x > l && ball().x < r && ball().y > t;
    assert.equal(desk.boxes(), null);
    await desk.play(1);
  }
  assert.ok(through, 'it came past it');
  assert.equal(me('cursor').gen, gen);
});

// ---------- it doesn't come ----------
const WORKS = {
  'a key': () => desk.hears({ type: 'key' }),
  'the wheel': () => desk.hears({ type: 'activity' }),
  'a press elsewhere': () => { const at = { pointerId: 2, x: 300, y: 700 }; desk.hears({ type: 'down', ...at }); desk.hears({ type: 'up', ...at }); },
  'a drag': () => desk.hears({ type: 'move', pointerId: 2, x: desk.mouse.at.x + 1, y: desk.mouse.at.y, pressed: true }),
};
for (const [what, works] of Object.entries(WORKS)) {
  test(`not after ${what} within ${back.rests / SECOND} seconds, also when that comes while it makes the ball or winds up`, async () => {
    await withSome();
    await throwsAt();
    works();
    assert.deepEqual(await goesOn(), NOTHING);
    for (const when of [() => makes('clawd'), () => Math.abs(me().rot) > 0.1 && !!ball()]) {
      await withSome();
      await throwsAt();
      await desk.until(when, 8 * SECOND);
      works();
      const got = await goesOn();
      assert.deepEqual([got.flew, got.held], [false, false], 'neither thrown nor held out');
      await usedUp();
    }
  });
}

test('one that it has for something else because the person works counts as one that nobody took', async () => {
  await withSome({ clawd: 1000 }, { alive: true });
  await throwsAt();
  await desk.until(() => makes('clawd'), 8 * SECOND);
  WORKS['a key']();
  const from = desk.world.now;
  desk.every = 50;
  await desk.until(() => !ball() && !gift() && me().idle, 30 * SECOND);
  desk.world.place('clawd', 'w0:top', 500);                               // (where there is snow enough for another one)
  while (desk.world.now < from + 40 * SECOND) { const b = me().bbox; if (Math.abs(desk.mouse.at.x - b.r - 60) > 40) desk.mouse.to({ x: b.r + 60, y: b.t }); await desk.play(1); assert.equal(ball(), null); }
});

test('not once its "Plays in snow" is off, also when that comes while it makes the ball or winds up', async () => {
  for (const when of [() => makes('clawd'), () => Math.abs(me().rot) > 0.1 && !!ball()]) {
    await withSome();
    await throwsAt();
    await desk.until(when, 8 * SECOND);
    desk.runtime.setCompanion('clawd', { does: { weather: false } });
    const got = await goesOn();
    assert.deepEqual([got.flew, got.held], [false, false], 'neither thrown nor held out');
    await usedUp();
    assert.equal(gifts().crumbled, 1, 'in its hand');
  }
});

test('not when the pointer has left, before that or while it winds up', async () => {
  await withSome();
  await throwsAt();
  desk.mouse.out();
  assert.deepEqual(await goesOn(), NOTHING);
  await withSome();
  await throwsAt();
  await desk.until(() => Math.abs(me().rot) > 0.1 && ball(), 8 * SECOND);
  desk.mouse.out();
  assert.equal((await goesOn()).flew, false);
  await usedUp();
});

test('not for one that was only dropped on it', async () => {
  await withSome();
  assert.deepEqual(await desk.grab(), { thing: 'snowball' });
  await desk.mouse.moves([{ x: 1000, y: 200, ms: 500 }]);
  await desk.play(200);
  const { gen } = me();
  desk.mouse.up();
  await desk.until(() => !ball(), 3 * SECOND);
  assert.notEqual(me().gen, gen, 'it hit it');
  desk.mouse.to({ x: 640, y: 440 });
  assert.deepEqual(await goesOn(), NOTHING);
});

test('not where no snow can be seen beside it: it looks at who that was and that is all, also with snow only on the page elsewhere', async () => {
  await withSome();
  for (let x = 1000 - 40 * S; x < 1000 + 40 * S; x += S) desk.take(x, 9);
  await desk.play(1500);
  await throwsAt();
  const got = await goesOn();
  assert.deepEqual(got, { ...NOTHING, looked: true });
  assert.deepEqual([leftOn(me()), gifts().held], [[], 0]);
});

for (const how of ['closed', 'switched off']) test(`not for snow that falls on it off a window that was ${how}`, async () => {
  const windows = [[200, 1400, TOP], [900, 1100, 200, 300]];
  await withSome({ clawd: 1000 }, { windows });
  desk.mouse.to({ x: 640, y: 440 });
  await desk.play(5 * SECOND);
  const { gen } = me();
  if (how === 'closed') desk.let([windows[0], []]);
  else {
    desk.screen.surfaces = desk.screen.surfaces.filter(s => s.ownerId !== 'w1');
    desk.screen.occluders = desk.screen.occluders.map(w => w.id === 'w1' ? { ...w, walkable: false } : w);
  }
  await desk.until(() => me().gen !== gen, 5 * SECOND);
  const before = ball();
  assert.deepEqual({ ...await goesOn(), flew: false }, NOTHING);
  assert.ok(!ball() || ball() === before);
});

const MAY_NOT = {
  'at Still': () => desk.runtime.setCompanion('clawd', { activity: 'still' }),
  'with "In the weather" off': () => desk.runtime.setCompanion('clawd', { does: { weather: false } }),
  'while the host holds everybody still': () => holdIdle(true),
};
for (const [what, so] of Object.entries(MAY_NOT)) test(`not ${what}`, async () => {
  await withSome();
  so();
  await desk.play(300);
  await throwsAt();
  assert.deepEqual(await goesOn(), NOTHING);
});

test('not when it has turned evil', async () => {
  await withSome({ clawd: 1000 }, { alive: true });
  await throwsAt();
  me().evil = { until: Infinity, chased: new Set() };
  assert.deepEqual(await goesOn(), NOTHING);
});

test('not when snowballs are switched off meanwhile, however far it is', async () => {
  for (const when of [() => true, () => makes('clawd'), () => ball()?.state === 'offered', () => returns()]) {
    await withSome();
    await throwsAt();
    await desk.until(when, 8 * SECOND);
    const looked = looks('clawd') || makes('clawd') || ball();
    desk.choose({ balls: false });
    if (!looked) assert.deepEqual(await goesOn(), NOTHING);
    await desk.until(() => me().idle, 20 * SECOND);
    assert.deepEqual([ball(), desk.boxes(), desk.left(), leftOn(me())], [null, null, [], []]);
    desk.choose({ balls: true });
    await desk.play(SECOND);
    assert.equal(ball(), null);
  }
});

test(`not within ${back.again / SECOND} seconds of the last one, whoever threw that, and after them again`, async () => {
  await withSome({ clawd: 1000, bit: 600 });
  await throwsAt('clawd', { from: -200 });
  await desk.until(returns, 8 * SECOND); await lies();
  await throwsAt('bit', { from: -300 });
  assert.deepEqual(await goesOn('bit'), NOTHING);
  await withSome({ clawd: 1000, bit: 600 });
  await throwsAt('clawd', { from: -200 });
  await desk.until(returns, 8 * SECOND);
  await desk.play(back.again);
  await throwsAt('bit', { from: -300 });
  assert.equal((await goesOn('bit')).flew, true);
});

test('not when it ducks: the third hit in a minute was one too many', async () => {
  await withSome();
  for (let n = 1; n <= rules.many; n++) {
    await throwsAt();
    const from = desk.world.now;
    if (n === rules.many) break;
    assert.equal((await goesOn()).flew, true, `after the ${n}. hit`);
    await desk.play(from + back.again + 2 * SECOND - desk.world.now);
  }
  desk.every = 50;
  await desk.until(() => me().sink > 0.2, 8 * SECOND);
  assert.deepEqual(await goesOn(), NOTHING);
});

test('not when somebody makes another one or holds it out by then', async () => {
  // The pointer rests beside Bit, who makes one for it once it asks: while Clawd, bowled over, still gets up, or while it looks.
  const asks = () => { const script = hooks.weather.notice(me('bit')); if (script) desk.runtime.commands.run(me('bit'), script); };
  for (const when of [() => true, () => looks('clawd')]) {
    await withSome({ clawd: 1000, bit: 500 });
    asks();                                                               // (it looks up at the snow first)
    await desk.until(() => me('bit').idle);
    await throwsAt('clawd', { r: MIDDLE, from: -300 });
    const { r, t, b } = me('bit').bbox;
    desk.mouse.to({ x: r + 60, y: (t + b) / 2 });
    await desk.until(when, 8 * SECOND);
    let bits = false, clawds = false;
    while (!me().idle) {
      if (!bits) asks();
      await desk.play(1);
      bits ||= makes('bit'); clawds ||= makes('clawd');
    }
    assert.deepEqual([bits, clawds], [true, false]);
  }
});

// ---------- it can't be thrown there ----------
const NO_WAY = {
  'too close to it': { at: { clawd: 1000 }, to: () => ({ x: me().bbox.l - 30, y: 300 }) },
  'behind a window that rises in between': { at: { clawd: 1000 }, windows: [[200, 1400, TOP], [700, 860, 60, 860]], from: 300, to: () => ({ x: 400, y: 440 }) },
  'no room above it for an arc': { at: { clawd: 1000 }, windows: [[200, 1400, 68]], from: -200, falls: 20, to: () => ({ x: 500, y: 50 }) },
  'further than one can be thrown': { at: { clawd: 3000 }, width: 3400, windows: [[100, 3300, TOP]], to: () => ({ x: 200, y: 440 }) },
};
for (const [what, { at, to, from = -300, falls, ...more }] of Object.entries(NO_WAY)) test(`${what}: it holds it out instead, like any other`, async () => {
  await withSome(at, more);
  await throwsAt('clawd', { from, falls });
  desk.mouse.to(to());
  let leans = 0;
  await desk.until(() => looks('clawd'), 8 * SECOND);
  await desk.until(() => { leans = Math.max(leans, Math.abs(me().rot)); return ball()?.offer?.ready; }, 5 * SECOND);
  assert.ok(leans < back.leans / 2, 'it knows before it winds up');
  await desk.until(() => desk.boxes());
  const since = desk.world.now;
  await desk.until(() => !ball());
  assert.ok(desk.world.now - since > offers.holds - SECOND, 'for a while');
  await usedUp();
});

test('the pointer comes closer while it winds up: it holds it out after all', async () => {
  await withSome();
  await throwsAt();
  await desk.until(() => Math.abs(me().rot) > 0.1 && ball(), 8 * SECOND);
  desk.mouse.to({ x: me().bbox.l - 30, y: 300 });
  await desk.until(() => { assert.ok(!returns(), 'it throws it'); return ball().offer.ready; }, 3 * SECOND);
  assert.equal(me().rot, 0);
});

test('a window that comes into its way: it falls there and stays whole', async () => {
  await withSome();
  await throwsAt();
  await desk.until(() => returns() && ball().state === 'flying' && ball().vy > 0, 8 * SECOND);
  const { x } = ball(), wall = Math.round(x - 40);
  desk.let([[200, 1400, TOP], [300, wall, 200, 860]]);
  await lies();
  assert.ok(ball().x > wall && ball().x <= x, `it lies at ${ball().x}`);
});

// ---------- cut short ----------
const STAGES = {
  'as it looks': () => looks('clawd'),
  'as it makes the ball': () => makes('clawd'),
  'with the ball in its hands': () => ball()?.state === 'offered',
  'as it winds up': () => Math.abs(me().rot) > 0.15 && ball()?.state === 'offered',
  'with the ball in the air': () => returns() && ball().state === 'flying',
};
const middle = () => { const { l, r, t, b } = me().bbox; return { x: (l + r) / 2, y: (t + b) / 2 }; };
const CUTS = {
  'picked up': async () => { assert.equal(desk.mouse.press(middle()), 'clawd'); await desk.mouse.moves([{ x: 900, y: 300, ms: 300 }]); await desk.play(500); desk.mouse.up(); },
  clicked: async () => { assert.equal(desk.mouse.press(middle()), 'clawd'); desk.mouse.up(); },
  'its window gone': async () => { desk.let([[]]); },
  'sent off': async () => { desk.runtime.setOnScreen('clawd', false); await desk.play(3 * SECOND); desk.runtime.setOnScreen('clawd', true); await desk.play(SECOND); },
};
for (const [how, cut] of Object.entries(CUTS)) test(`${how}, at whatever moment: what it has in its hands bursts, what is in the air comes down, and nothing is left on it`, async () => {
  for (const [when, there] of Object.entries(STAGES)) {
    await withSome();
    await throwsAt();
    await desk.until(there, 8 * SECOND);
    const had = ball();
    await cut();
    await desk.until(() => !leftOn(me()).length && (!ball() || ball().state === 'lying'), 40 * SECOND);
    await desk.play(400);
    assert.deepEqual([leftOn(me()), desk.left(), [...props].filter(o => o.kind === 'glint').length], [[], [], 0], when);
    const flew = when === 'with the ball in the air';
    if (how !== 'its window gone') assert.equal(ball(), flew ? had : null, flew ? `${when}: the ball is gone` : `${when}: a ball lies there`);
  }
});

// ---------- everybody ----------
const PARTS = 6;
for (let part = 0; part < PARTS; part++) test(`everybody throws one back, whatever its body, and is itself again after that (${part + 1} of ${PARTS})`, async () => {
  const wrong = [];
  for (const id of ids.filter((_, i) => i % PARTS === part)) {
    await withSome({ [id]: 1000 });
    await throwsAt(id);
    const at = desk.mouse.at, got = await goesOn(id);
    if (!got.flew) { wrong.push(`${id}: ${JSON.stringify(got)}`); continue; }
    await lies();
    if (Math.abs(ball().x - at.x - back.beside * S) > 3 * S) wrong.push(`${id}: at ${ball().x}, not ${at.x + back.beside * S}`);
    await desk.play(SECOND);
    if (leftOn(me(id)).length || desk.left().length) wrong.push(`${id}: ${leftOn(me(id))} ${desk.left().map(o => o.kind)}`);
  }
  assert.deepEqual(wrong, []);
});
