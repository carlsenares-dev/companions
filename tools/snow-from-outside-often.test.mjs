// How often companions do something with the snow, held against what was promised for it and never against the code: when the next snowball is held out for the person, what one alone does in a snowfall, and what several do while the person works.
// Nearly all of it with the numbers of the app. The page and who looks at it: tools/lib/snow-outside.mjs. One seed again: OUTSIDE_SEED=7 node --test tools/snow-from-outside-often.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chance, eachSeed, hooks, MINUTE, NEVER, open, SECOND, some, total } from './lib/snow-outside.mjs';
import { fighters } from '../engine/abilities/snowballfight.js';

// Nothing but the balls that are held out, and as long as the test needs them.
const OFFERS = { throws: NEVER.throws, teases: NEVER.teases, building: NEVER.building, offers: { until: 1e12 } };
const near = (page, id, dx = 90) => { const me = page.me(id); page.mouse.to({ x: me.x + dx, y: me.y - 50 }); };
// The person takes the ball that is held out, and throws it away over the edge of the screen.
async function takes(page, at) {
  const { desk, mouse } = page, [{ x, y }] = page.gifts();
  mouse.to({ x, y: y - 40 }); await page.play(300); mouse.press({ x, y });
  assert.equal(desk.ball()?.state, 'inHand', `it can be taken, ${at}`);
  await mouse.moves([{ x, y: 200, ms: 200 }]); await mouse.moves([{ x: 60, y: 150, ms: 120 }]); mouse.up();
  assert.ok(await page.until(() => !desk.ball(), 30 * SECOND), `it is gone, ${at}`);
}
const ready = page => page.gifts()[0]?.at === 'page' && page.gifts()[0].ready;

test('whoever took the ball that was held out gets the next one as soon as the pointer rests beside somebody in the snow', async () => {
  const sum = {};
  await eachSeed(3, async seed => {
    const page = await open(['bit', 'cat'], { seed, numbers: OFFERS }), { oneOf } = chance(seed);
    try {
      page.stand('bit', 0, 600); page.stand('cat', 0, 1100); page.rests('bit', 'cat');
      for (let n = 0; n < 5; n++) {
        const id = oneOf(['bit', 'cat']), from = page.t, at = `seed ${seed}, the ${n + 1}. one, by ${id}`;
        near(page, id);
        assert.ok(await page.until(() => ready(page), 10 * SECOND), `none within ten seconds, ${at}`);
        // (The first one of a snowfall is held out by whoever can.)
        if (n) assert.equal(page.gifts()[0].who, id, at);
        total(sum, { taken: 1, seconds: page.t - from });
        await takes(page, at);
      }
    } finally { await page.close(); }
  });
  some(sum, 'taken', 'seconds');
});

// (A narrow one that never moves may stop: each ball is made of the snow right beside its feet, and that is used up after three. So it's asked of wide ones, and of narrow ones that may walk on.)
test('so does whoever takes five in a row, from one that stands still in deep snow or from one that may walk on', async () => {
  const stopped = [];
  for (const [id, walks] of [['cat', false], ['fox', false], ['clawd', true], ['santa', true]]) {
    const page = await open([id], { numbers: OFFERS, alive: walks });
    try {
      page.stand(id, 0, 700); if (!walks) page.rests(id);
      for (let n = 1; n <= 5; n++) {
        near(page, id);
        // (The pointer goes after one that walks, and rests beside it again. Such a one may sit down in its chair first, for more than a minute.)
        page.each = () => { const me = page.me(id); if (walks && !page.gifts().length && Math.hypot(page.mouse.at.x - me.x, page.mouse.at.y - me.y) > 160) near(page, id); };
        if (!await page.until(() => ready(page), (walks ? 180 : 30) * SECOND)) { const { anchor, x } = page.me(id); stopped.push(`${id}: no ${n}. one, though ${hooks.weather.drawnAt(anchor.ledge, x + 40)} units lie ten units beside it`); break; }
        page.each = null;
        await takes(page, `the ${n}. one, by ${id}`);
      }
    } finally { await page.close(); }
  }
  assert.deepEqual(stopped, []);
});

test('after one, two and three that nobody took it takes 45 seconds, two minutes and five minutes until the next one, however the pointer comes and goes, and none of that once one was taken', async () => {
  await eachSeed(2, async seed => {
    const page = await open(['bit'], { seed, every: 50, numbers: OFFERS }), { between } = chance(seed), gaps = [];
    try {
      page.stand('bit', 0, 700); page.rests('bit');
      let left = null, was = null;
      page.each = () => {
        const at = page.gifts()[0]?.at ?? null;
        if (at === 'page' && was === null && left !== null) gaps.push(page.t - left);
        if (at !== 'page' && was === 'page') left = page.t;
        was = at;
        // (The pointer comes to it again and again, and rests there each time.)
        if (at === null && page.frames % 200 === 0) near(page, 'bit', between(70, 110));
      };
      near(page, 'bit');
      for (const [i, wait] of [45, 120, 300, 300].entries()) {
        const at = `seed ${seed}, after ${i + 1} that nobody took`;
        assert.ok(await page.until(() => gaps.length > i, (wait + 40) * SECOND), `none for ${wait + 40} s, ${at}`);
        assert.ok(gaps[i] >= wait - 0.2 && gaps[i] < wait + 20, `${gaps[i].toFixed(1)} s, ${at}`);
      }
      assert.ok(await page.until(() => ready(page), 5 * SECOND));
      page.each = null;
      await takes(page, `seed ${seed}`);
      near(page, 'bit');
      assert.ok(await page.until(() => ready(page), 10 * SECOND), `seed ${seed}: none within ten seconds after one was taken`);
    } finally { await page.close(); }
  });
});

test('one alone builds snowmen: over three snowfalls everybody does, and there is no snowfall in which it does nothing with the snow', async () => {
  const sum = {};
  await eachSeed(2, async seed => {
    const who = ['bit', 'clawd', 'cat'][seed % 3], page = await open([who], { seed, lies: null, alive: true, every: 50 });
    let men = 0;
    try {
      for (let fall = 1; fall <= 3; fall++) {
        const built = new Set(), balls = page.balls.length;
        if (fall > 1) page.desk.snows({ started: Date.now() });
        // (Somebody is at the computer: the pointer moves now and then, far away from whoever is there.)
        page.each = () => { for (const { man } of page.sites()) built.add(man); if (page.frames % 400 === 0) page.mouse.to({ x: 100 + page.frames / 400 % 5 * 9, y: 100 }); };
        await page.play(5 * MINUTE);
        assert.ok(built.size || page.balls.length > balls, `seed ${seed}: ${who} did nothing in the ${fall}. snowfall`);
        men += built.size;
        total(sum, { falls: 1, men: built.size });
      }
      assert.ok(men >= 1, `seed ${seed}: ${who} built none in three snowfalls`);
    } finally { await page.close(); }
  });
  assert.ok(sum.men > sum.falls / 2, JSON.stringify(sum));
});

// Several live their life in the snow while the person types: a key now and then, with pauses of `pauses` seconds.
async function typing(seed, pauses, { minutes = 5, numbers = {} } = {}) {
  const page = await open(['bit', 'fox', 'cat', 'clawd'], { seed, alive: true, every: 50, numbers }), { between } = chance(seed);
  try {
    let key = -100, next = 2, was = null;
    const begun = [];
    page.each = () => {
      const id = page.name(hooks.weather?.thrower?.()), hit = page.strikes.findLast(one => one.me === id && page.t - one.t < 8);
      if (id && id !== was) begun.push({ id, t: page.t, key: page.t - key, answers: !!hit, fights: !!fighters()?.includes(page.me(id)) });
      // Rolling a larger ball replaces its first handful of snow. Both objects belong to one throw.
      const last = begun.at(-1);
      if (id && hooks.weather.throws().air.some(ball => page.name(ball.owner) === id && !ball.gift)) last.flew = true;
      was = id;
      if (page.t >= next) { page.desk.hears({ type: 'key' }); key = page.t; next = page.t + between(...pauses); }
    };
    await page.play(minutes * MINUTE);
    const all = begun.map(one => ({ ...one, balls: page.balls.filter(ball => ball.who === one.id && ball.from > one.t - 0.1 && ball.from < one.t + 3), says: `seed ${seed}: ${one.id} at ${one.t.toFixed(1)} s, ${one.key.toFixed(1)} s after a key` }));
    return { all, throws: hooks.weather.throws().throws };
  } finally { await page.close(); }
}
let typed = null;
const pausing = () => typed ??= (async () => { const all = []; await eachSeed(3, async seed => { all.push({ seed, ...await typing(seed, [5, 11], { minutes: 4 }) }); }); return all; })();
test('several throw at each other, also while the person works with short pauses, but not while they work without any', async () => {
  // (Also in a fight: there they throw at each other by turns.)
  for (const { seed, throws, all } of await pausing()) assert.ok(throws > 0 || all.some(({ fights }) => fights), `seed ${seed}: nobody threw in four minutes`);
  const none = await typing(4, [0.5, 3.5], { minutes: 3 });
  assert.equal(none.throws, 0, `seed 4: ${none.all.map(({ says }) => says)}`);
});
// (Whoever begins one by itself, that is: not hit by anybody in the last eight seconds, not in a fight, and not with the ball that nobody took.)
test('nobody begins a throw while a key was pressed in the last four seconds', async () => {
  const all = (await pausing()).flatMap(({ all }) => all).filter(one => !one.answers && ordinary(one));
  assert.ok(all.length > 3, `${all.length} throws`);
  assert.deepEqual(all.filter(({ key }) => key < 3.9).map(({ says }) => says), []);
});
function ordinary({ fights, balls, flew }) {
  return !fights && (flew || (balls.length === 1 && balls[0].kind === 'snowball' && !balls[0].gift));
}
// (Only the first throw waits for the person to pause. An answer doesn't, nor do the turns of a fight that is on: they are few and soon over.)
test('at most two balls are thrown back in a row, also while a key was just pressed', async () => {
  for (const { seed, all } of await pausing()) {
    const thrown = all.filter(ordinary);
    for (let i = 0, row = 0; i < thrown.length; i++) { row = thrown[i].answers ? row + 1 : 0; assert.ok(row <= 2, `seed ${seed}: ${row} in a row, ${thrown[i].says}`); }
  }
  // Two that stay in reach, on separate ledges so they don't start a fight. Give them fresh snow
  // and more turns, with the usual odds of throwing back. The person types as soon as one is hit.
  const numbers = { ...NEVER, throws: { again: [1000, 1000], turns: 0, same: 0, middle: 0 } };
  const page = await open(['clawd', 'chrome'], { numbers, every: 32, windows: [[80, 560, 460, 760], [640, 1040, 320, 640]] });
  try {
    page.stand('clawd', 0, 460); page.stand('chrome', 1, 760); page.mouse.out();
    await page.play(200); page.rests('clawd', 'chrome');
    const seen = () => hooks.weather.throws();
    let hits = 0, key = -Infinity, answered = false;
    page.each = () => {
      const { busy, air } = seen();
      if (!busy) { key = -Infinity; return; }
      if (page.strikes.length > hits || (Number.isFinite(key) && page.t - key >= 0.5)) {
        hits = page.strikes.length; page.desk.hears({ type: 'key' }); key = page.t;
      }
      if (Number.isFinite(key) && air.some(ball => page.name(ball.owner) === page.strikes.at(-1).me)) answered = true;
    };
    for (let turn = 0; turn < 20 && !answered; turn++) {
      const before = seen().throws;
      assert.ok(await page.until(() => seen().throws > before && !seen().busy, 40 * SECOND), `turn ${turn + 1}, ${hits} hits, ${seen().throws} throws`);
      assert.ok(seen().throws - before <= 3, 'more than two answers');
      if (!answered) await page.desk.lie();
    }
    assert.ok(answered && seen().exchanges > 0, `nobody threw back after a key in ${hits} hits`);
  } finally { await page.close(); }
});
