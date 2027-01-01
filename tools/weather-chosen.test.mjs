// What somebody chose to see in the snow (a Show me with `what`: engine/weather/goingup.js, plays) beside all that companions do there by themselves: which snowman it is, and that neither gets in the other's way.
// In the real runtime with the real snow. (What holds for a chosen fight or snowman by itself is in weather-fight.test.mjs and weather-man.test.mjs.)
//   node --test tools/weather-chosen.test.mjs
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { snowballDesk } from './lib/snowball-desk.mjs';
import { leftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';
import { hooks } from '../engine/hooks.js';
import { baseOf } from '../engine/travel.js';
import { fighters, fightsBegun } from '../engine/abilities/snowballfight.js';
import { SNOW_WEATHER } from '../engine/weather/snow.js';

const SECOND = 1000, MINUTE = 60 * SECOND, S = 4, TOP = 520, { building } = SNOW_WEATHER, [, MOST] = building.beside.stood;
const WINDOW = [200, 1400, TOP], OTHER = [20, 180, 200, 400], PLAYED = { played: true, reason: null }, no = reason => ({ played: false, reason });
building.late = 0;
let desk = null, start = 9e10;
const closes = async () => { const wrong = desk?.errors ?? []; await desk?.close(); desk = null; only(); assert.deepEqual(wrong.map(String), []); };
afterEach(closes);

// A page where it has snowed for so long (null: it doesn't yet), and these stand at the bottom of it, there or at either end.
async function page(who, { at = null, snowed = 3 * MINUTE, windows = [WINDOW, OTHER], wide = 1600, ...more } = {}) {
  await closes();
  desk = await snowballDesk(who, { windows, snow: false, lies: null, start: start += 1e8, width: wide, ...more });
  await desk.until(() => idle(who));
  who.forEach((id, i) => desk.world.place(id, 'floor', at?.[i] ?? (i % 2 ? wide - 40 - 60 * i : 40 + 60 * i)));
  if (snowed !== null) { desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - snowed, balls: false }); await desk.until(() => hooks.weather); }
  await desk.play(100);
}
const idle = who => who.every(id => desk.me(id).idle);
function asks(id, options) { const it = { answer: null }; desk.runtime.showMe.play(id, 'weather', options).then(answer => { it.answer = answer; }, error => { it.answer = error; }); return it; }
const answers = async (id, options, most = MINUTE) => { const it = asks(id, options); await desk.until(() => it.answer, most); return it.answer; };
const men = () => hooks.weather.snowmen(), man = () => men().men.at(-1), builtBy = it => it.who.map(me => me.design.id).sort().join();
const plan = (who, asked = false) => hooks.weather.builds(desk.me(who[0]), who[1] ? desk.me(who[1]) : null, asked);
async function builds(who, asked = 'any') {
  const script = plan(who, asked), was = men().finished;
  assert.ok(script, `${who.join(' and ')} can build one`);
  desk.runtime.commands.run(desk.me(who[0]), async g => { await script(g); });
  await desk.until(() => men().finished > was && idle(who), MINUTE);
  return man();
}
async function stand(who, at, on = 'w0:top') { who.forEach((id, i) => desk.world.place(id, on, at[i])); await desk.play(50); }
// Two have built a big one there, that has a tiny one coming beside it now; and as much snow lies everywhere as at first. (On a page with `lies`.)
async function bigOne(who, at, on = 'w0:top') {
  await desk.lie(); await stand(who, at, on);
  only('big'); const it = await builds(who); only();
  desk.world.pass(MOST); await desk.play(100); await desk.lie();
  return it;
}

// ---------- which snowman ----------
test('on a phone\'s page, with a list right under its bar, two who are asked for a snowman build it there', async () => {
  const windows = [[12, 382, 116, 620], [0, 393, 0, 40]], small = { windows, wide: 393, height: 659, size: 3 };
  for (const [a, b] of [['frog', 'bit'], ['bit', 'frog']]) {
    await page([a, b], small);
    assert.deepEqual(await answers(a, { with: b, what: 'snowman' }), PLAYED);
    assert.deepEqual([man().look.size, builtBy(man()), man().site, baseOf(desk.me(a).anchor).id], ['tiny', 'bit,frog', null, 'w0:top']);
  }
  // As the page itself asks for it: together with a snowfall that began a while ago. And one of them alone.
  for (const options of [{ with: 'bit', what: 'snowman' }, { what: 'snowman' }]) {
    await page(['frog', 'bit'], { ...small, snowed: null });
    desk.choose({ kind: 'snow' }); desk.runtime.commands.startShower({ ago: 150 * SECOND });
    await desk.until(() => idle(['frog', 'bit']));         // (whoever is on its way somewhere is nobody's partner)
    assert.deepEqual([await answers('frog', options), man()?.look.size], [PLAYED, 'tiny']);
  }
});

test('who is asked for a snowman builds the largest there is room for, one alone none that takes long; and only where not even a tiny one fits there is no room', async () => {
  // (All over the page: at its sides there would be room at the bottom.)
  const { big, small, tiny } = building.sizes, room = high => [[0, 1600, (high + 1) * S]];
  for (const [windows, two, alone] of [[room(big.high), 'big', 'small'], [room(small.high), 'small', 'small'], [room(tiny.high), 'tiny', 'tiny'], [room(tiny.high - 4), null, null]]) for (const [id, options, size] of [['clawd', { with: 'bit' }, two], ['clawd', {}, alone], ['bit', {}, alone]]) {
    await page(['clawd', 'bit'], { windows });
    // (Bit's head is high enough for the last ball of a big one.)
    assert.deepEqual([await answers(id, { what: 'snowman', ...options }), man()?.look.size ?? null], [size ? PLAYED : no('room'), size], JSON.stringify([windows, id, options]));
  }
});

test('for the largest one they go farther: up to an edge with room for it, past one that has only room for a tiny one', async () => {
  for (const [options, size] of [[{ with: 'bit' }, 'big'], [{}, 'small']]) {
    await page(['clawd', 'bit'], { windows: [[200, 1400, 700], [60, 1500, 360, 700 - (building.sizes.tiny.high + 2) * S]], lies: 3 });
    await desk.lie(); await stand(['clawd', 'bit'], [690, 910]);
    assert.ok(plan(options.with ? ['clawd', 'bit'] : ['clawd'], true), 'a tiny one can be built there, too');
    await stand(['clawd', 'bit'], [690, 910], 'floor');
    assert.deepEqual([await answers('clawd', { what: 'snowman', ...options }), man().look.size, baseOf(desk.me('clawd').anchor).id], [PLAYED, size, 'w1:top']);
  }
});

test('asked for a fight just after the snow was switched off, while the old one still melts: it snows for that, and they have it', async () => {
  for (const since of [2, 3, 4]) {
    await page(['clawd', 'bit']);
    desk.choose({ kind: 'off' }); await desk.play(since * SECOND);
    assert.ok(hooks.weather && ['clawd', 'bit'].every(id => desk.me(id).idle), 'it still melts, and both are at rest');
    assert.deepEqual(await answers('clawd', { with: 'bit', what: 'fight' }), PLAYED, `${since} s after`);
  }
});

test('they wait until there is enough for the largest: while the snow still settles, and where as much as they need comes down for them', async () => {
  await page(['clawd', 'bit'], { snowed: null });
  desk.choose({ kind: 'snow' }); desk.runtime.commands.startShower({ ago: 150 * SECOND }); await desk.play(100);
  await stand(['clawd', 'bit'], [690, 910]);
  assert.deepEqual([await answers('clawd', { with: 'bit', what: 'snowman' }), man().look.size], [PLAYED, 'big']);
  // (Enough for a tiny one lies there.)
  await page(['clawd', 'bit'], { windows: [WINDOW] });
  const { deep } = building.sizes.big;
  for (let x = WINDOW[0] + S / 2; x < WINDOW[1]; x += S) desk.take(x, Math.max(0, desk.depth(x) - (deep + building.sizes.tiny.deep) / 2));
  assert.deepEqual([await answers('clawd', { with: 'bit', what: 'snowman' }), man().look.size], [PLAYED, 'big']);
});

test('one that was asked for takes no turn from those that come by themselves: neither the snowfall\'s own nor its size', async () => {
  const windows = [[100, 760, 300, 420], [840, 1500, 300, 420]], { sizes } = building, high = [sizes.small.high, sizes.tiny.high];
  await page(['clawd', 'bit'], { windows, lies: 3 });
  // The last one was a tiny one, and the next is a big one that somebody chose.
  await desk.lie(); await stand(['clawd', 'bit'], [340, 540]); only('tiny'); await builds(['clawd', 'bit']); only();
  desk.choose({ kind: 'off' }); await desk.play(12 * SECOND); desk.world.pass(building.again);
  desk.choose({ kind: 'snow', often: 'rarely', started: Date.now() - 3 * MINUTE, balls: false }); await desk.play(100); await desk.lie();
  assert.deepEqual([await answers('clawd', { with: 'bit', what: 'snowman' }), man().look.size], [PLAYED, 'big']);
  // By themselves they may still build one in this snowfall, and a big one: that is no second one after another.
  desk.world.pass(building.again); await desk.play(100); await desk.lie();
  await stand(['clawd', 'bit'], man().x < 800 ? [1080, 1280] : [340, 540], man().x < 800 ? 'w1:top' : 'w0:top');
  try {
    sizes.small.high = sizes.tiny.high = 1000;
    assert.ok(plan(['clawd', 'bit']), 'a big one, after a tiny one');
    [sizes.small.high, sizes.tiny.high] = high; await builds(['clawd', 'bit'], false);
    assert.notEqual(man().look.size, 'tiny');
  } finally { [sizes.small.high, sizes.tiny.high] = high; }
});

test('where a big one takes up the only edge, there is no room for another one that somebody chose until it is time for the tiny one beside it: then it is that', async () => {
  await page(['clawd', 'bit'], { windows: [[0, 1600, TOP]], lies: 3 });
  await desk.lie();
  const choice = { with: 'bit', what: 'snowman' };
  assert.deepEqual([await answers('clawd', choice), man().look.size], [PLAYED, 'big']);
  assert.deepEqual([await answers('clawd', choice, SECOND), men().men.length], [no('room'), 1]);
  desk.world.pass(MOST); await desk.play(100); await desk.lie();
  assert.deepEqual([await answers('clawd', choice), men().men.map(one => one.look.size)], [PLAYED, ['big', 'tiny']]);
  desk.world.pass(MOST); await desk.play(100); await desk.lie();
  assert.deepEqual([await answers('clawd', choice, SECOND), men().men.length], [no('room'), 2]);
});

// ---------- beside what they do by themselves ----------
test('a tiny one beside a big one isn\'t begun while somebody\'s choice is on, or waits for its snow; and is afterwards', async () => {
  const who = ['clawd', 'bit', 'duck', 'cat'], options = { with: 'cat', what: 'fight' };
  await page(who, { windows: [[100, 760, 300, 420], [840, 1500, 300, 420]], lies: 3 });
  const it = await bigOne(['clawd', 'bit'], [340, 540]);
  await stand(['bit'], [it.x + 110]); await stand(['clawd'], [120]);
  assert.ok(plan(['bit']), 'it is time for that one');
  const show = asks('duck', options), begun = fightsBegun();
  let on = 0;
  // (From when they set out for it.)
  await desk.until(() => !desk.me('duck').idle && !desk.me('cat').idle); await desk.play(50);
  // (Those two are sent aside for it, and back onto that edge.)
  const alone = () => ['clawd', 'bit'].filter(id => desk.me(id).idle && desk.me(id).anchor && plan([id]));
  while (!show.answer) {
    if (on % 60 === 0) for (const [id, x] of [['clawd', 120], ['bit', it.x + 110]]) if (desk.me(id).idle && !desk.me(id).moving) desk.world.place(id, 'w0:top', x);
    if (fightsBegun() === begun || fighters()) { assert.deepEqual(alone(), [], `after ${on} frames`); on++; } await desk.world.frame(); assert.ok(on < 4000);
  }
  assert.deepEqual([show.answer, fightsBegun() - begun, on > 300], [PLAYED, 1, true]);
  await desk.until(() => idle(who)); await stand(['duck', 'cat', 'clawd'], [900, 1000, 1100], 'w1:top'); await stand(['bit'], [it.x + 110]); await desk.lie();
  assert.ok(plan(['bit']), 'and now it can be');
});

test('a fight somebody chose while a snowman is being built close by begins meanwhile, so far beside it that no ball comes down in it', async () => {
  for (const [duck, cat] of [[690, 910], [640, 740], [860, 960], [560, 900]]) {
    await page(['clawd', 'duck', 'cat'], { windows: [[100, 1500, 520, 700]], lies: 3, at: [800, 1500, 1560] });
    await stand(['clawd'], [800]);
    only('small'); const script = plan(['clawd'], 'any'); only();
    desk.runtime.commands.run(desk.me('clawd'), async g => { await script(g); });
    await desk.until(() => men().men.some(one => one.site));
    await stand(['duck', 'cat'], [duck, cat]);
    const begun = fightsBegun(), show = asks('duck', { with: 'cat', what: 'fight' }), says = `from ${duck} and ${cat}`;
    await desk.until(() => fightsBegun() > begun || !men().men.some(one => one.site) || show.answer?.reason, MINUTE);
    assert.ok(fightsBegun() > begun && men().men.some(one => one.site), `${says}: it doesn't begin (${JSON.stringify(show.answer)})`);
    assert.equal(hooks.weather.across(desk.me('duck'), desk.me('cat')), false, says);
  }
});

test('somebody\'s choice doesn\'t wait for a tiny one that is being built beside a big one: where there is room for both it begins, else there is no room', async () => {
  for (const [windows, answer] of [[[[100, 760, 300, 420], [840, 1500, 300, 420]], PLAYED], [[[0, 1600, 300, 420]], no('room')]]) {
    await page(['clawd', 'bit', 'duck', 'cat'], { windows, lies: 3 });
    const it = await bigOne(['clawd', 'bit'], [340, 540]);
    await stand(['bit'], [it.x + 110]);
    const script = plan(['bit']); let over = false;
    desk.runtime.commands.run(desk.me('bit'), async g => { await script(g); over = true; });
    await desk.until(() => man().look.size === 'tiny');
    const child = man(), from = desk.world.now;
    assert.deepEqual(await answers('duck', { with: 'cat', what: 'snowman' }), answer);
    if (answer === PLAYED) assert.deepEqual([man().look.size, builtBy(man()), man().heap !== it.heap], ['big', 'cat,duck', true]); else assert.ok(desk.world.now - from < SECOND && !over);
    await desk.until(() => over);
    assert.ok(child.site === null && child.balls.length === 2 && builtBy(child) === 'bit', 'the tiny one is whole');
    for (const id of ['bit', 'duck', 'cat']) assert.deepEqual(leftOn(desk.me(id)), [], id);
  }
});
