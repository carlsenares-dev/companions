// What becomes of a snowball that a companion held out and nobody took, held against what was promised for it and never against the code: it is used up, as the same ball all the way, and while it is held out it never comes nearer to the pointer.
// The page and who looks at it: tools/lib/snow-outside.mjs. One seed again: OUTSIDE_SEED=7 node --test tools/snow-from-outside-used-up.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chance, eachSeed, ENDS, env, hooks, mixed, NEVER, OFTEN, open, SECOND, some, total } from './lib/snow-outside.mjs';

// (On every other page the second window is so close under the top of the screen that there is room for nothing over a head.)
const windowsFor = (seed, size) => [[200, 1400, 620], seed % 2 ? [300, 900, 22 * size, 22 * size + 100] : [300, 900, 330, 480]];

// Balls held out that nobody takes, one after the other on many pages, and what was seen of each until it was used up. The pointer comes to rest somewhere beside whoever stands there and stays until that one's ball is gone.
let seenBalls = null;
const usedUp = () => seenBalls ??= (async () => {
  const all = [];
  await eachSeed(9, async seed => {
    const { between, oneOf } = chance(seed), cast = ['bit', 'clawd', 'fox', 'cat', 'duo', 'snail', 'ghost', 'cthulhu', 'santa', 'goldfish', 'glyph', 'docker'];
    const ids = Array.from({ length: 1 + seed % 3 }, (_, i) => cast[(seed * 5 + i * 7) % 12]), size = [4, 3, 5, 2][seed % 4];
    const page = await open(ids, { seed, size, every: 16, windows: windowsFor(seed, size), numbers: mixed(NEVER, { offers: OFTEN.offers }, { throws: { ...OFTEN.throws, again: [500, 2000] } }) });
    try {
      for (const [i, id] of ids.entries()) page.stand(id, i === 1 ? 1 : 0, [900, 500, 1150][i]);
      await page.play(2 * SECOND, 33);
      page.rests(...ids);
      let ball = null, was = hooks.weather.gifts(), moves = 0;
      page.each = () => {
        const here = page.gifts(), [one] = here, now = hooks.weather.gifts(), pointer = page.mouse.at;
        if (now.held > was.held) ball = { seed, size, who: one?.who, end: null, more: 0, none: 0, gap: 0, step: 0, stepped: '', first: null, held: Infinity, least: Infinity, where: '', at: {}, from: page.t };
        if (ball) {
          if (here.length > 1) ball.more++;
          if (!one) ball.gap++; else {
            ball.none += ball.gap; ball.gap = 0; ball.at[one.at] = true;
            const far = Math.hypot(one.x - pointer.x, one.y - pointer.y);
            if (one.at === 'page') { if (one.ready) { ball.first ??= far; ball.held = Math.min(ball.held, far); } } else if (far < ball.least) Object.assign(ball, { least: far, where: `${one.at}, ${Math.round(one.x - pointer.x)}, ${Math.round(one.y - pointer.y)} from the pointer` });
            // (While it is held out it follows whoever holds it, who may be moved with the window; that is no jump.)
            if (ball.last) { const step = Math.hypot(one.x - ball.last.x, one.y - ball.last.y) / env.S; if (step > ball.step) Object.assign(ball, { step, stepped: `${ball.last.at} to ${one.at}` }); }
            ball.last = one;
          }
          ball.end = ENDS.find(end => now[end] > was[end]) ?? null;
          if (ball.end) { all.push(ball); ball = null; }
        }
        was = { ...now };
      };
      while (page.t < 80) {
        if (!ball) { const me = page.me(ids[moves++ % ids.length]); page.mouse.to({ x: me.x + oneOf([-1, 1]) * between(30, 130), y: me.y - between(10, 120) }); }
        await page.play(9 * SECOND); await page.until(() => !ball, 25 * SECOND);
      }
      assert.deepEqual(page.errors, []);
    } finally { await page.close(); }
  });
  return all;
})();
const says = ({ seed, size, who, end, held, least, where, step, stepped, more, none, from }) => `seed ${seed}, size ${size}, ${who}'s of ${from.toFixed(1)} s, ${end}: held out ${held.toFixed(1)} px from the pointer, then at least ${least.toFixed(1)} (${where}); largest step ${step.toFixed(1)} units (${stepped}); two in ${more} frames, none in ${none}`;

test('one held out that nobody takes is used up as the same ball: in every frame exactly one, and it never jumps', async () => {
  const sum = {};
  for (const ball of await usedUp()) {
    assert.ok(ball.at.page && !ball.more && !ball.none, says(ball));
    // (Pressed into the snow it is gone a moment before it counts as a snowman, and thrown at somebody it counts when both are done with it.)
    assert.ok(ball.gap <= (ball.end === 'somebody' ? 190 : 20) && (ball.end !== 'somebody' || ball.at.air), `gone for ${ball.gap} frames before it was used up, ${says(ball)}`);
    // (A throw goes at most about 3 units in 16 ms. Smaller companions have the same speed, but smaller units.)
    assert.ok(ball.step * ball.size < 20, `it jumps, ${says(ball)}`);
    total(sum, { [ball.end]: 1, hand: ball.at.hand ? 1 : 0, air: ball.at.air ? 1 : 0 });
  }
  some(sum, ...ENDS.slice(0, 4), 'hand', 'air');
});

// How near it comes to the pointer: never nearer than it was held out, but for a pixel of the drawing, by which whoever sighs gets wider.
test('one that is held out never comes nearer to the pointer, whatever becomes of it', async () => {
  // (Whoever hovers goes up and down with it by a pixel or two of the drawing.)
  for (const ball of await usedUp()) assert.ok(ball.first && ball.held >= ball.first - 2 * ball.size, `at first ${ball.first?.toFixed(1)} px, ${says(ball)}`);
});
// (One that is thrown at somebody, comes down on its maker's own head or is carried to where a snowman begins may pass the pointer: it goes where it has to go, and takes no press there.)
test('nor does one that crumbles, until it is gone', async () => {
  const all = (await usedUp()).filter(({ end }) => end === 'crumbled');
  assert.ok(all.length > 1, `${all.length} balls`);
  assert.deepEqual(all.filter(ball => ball.least < ball.held - ball.size - 1).map(says), []);
});
