// The snowballs of the companions, held against what was promised for them and never against the code: each has a purpose, and none lies about.
// (What becomes of one that nobody took: snow-from-outside-used-up.test.mjs. What stays when one is ended in the middle: snow-from-outside-ends.test.mjs. How often there is one: snow-from-outside-often.test.mjs. Several companions at once: snow-from-outside-together.test.mjs.)
// The page and who looks at it: tools/lib/snow-outside.mjs. One seed again: OUTSIDE_SEED=7 node --test tools/snow-from-outside.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chance, eachSeed, env, hooks, mixed, NEVER, OFTEN, open, SECOND, some, total } from './lib/snow-outside.mjs';

const TWO = [[200, 1400, 620], [300, 900, 330, 480]];

test('no ball lies about that the person never had, but one that was thrown back at them, for twelve seconds and one of sinking in', async () => {
  const sum = {};
  await eachSeed(4, async seed => {
    const ids = ['bit', 'fox', 'cat', 'duo'], page = await open(ids, { seed, windows: TWO, alive: seed % 2 === 0, numbers: OFTEN }), { desk, mouse } = page, { random, between, oneOf } = chance(seed);
    try {
      if (seed % 2) { for (const [i, id] of ids.entries()) page.stand(id, i === 3 ? 1 : 0, [800, 480, 1120, 600][i]); page.rests(...ids); }
      const theirs = new WeakSet(), lay = new Map();
      let rubs = false;
      page.each = () => {
        const ball = desk.ball();
        if (!ball) return;
        if (rubs || ball.state === 'inHand') theirs.add(ball);
        if (!['lying', 'stuck'].includes(ball.state)) return;
        if (!lay.has(ball)) lay.set(ball, { from: page.t, to: page.t, its: page.name(ball.from), person: false });
        Object.assign(lay.get(ball), { to: page.t, person: theirs.has(ball) });
        if (!theirs.has(ball)) assert.ok(ball.from, `seed ${seed}: one that nobody threw back lies there at ${page.t.toFixed(1)} s, and the person never had it`);
      };
      let taken = 0;
      while (page.t < 100) {
        const id = oneOf(ids), me = page.me(id);
        if (random() < 0.5 && me.bbox) mouse.to({ x: me.x + between(80, 160), y: me.y - between(20, 90) });
        else if (me.bbox && !desk.ball()) {
          rubs = true;
          try { await desk.aBall(); await desk.grab(); } catch { /* (nobody can rub one together there just now) */ }
          rubs = false;
          if (desk.ball()?.state === 'inHand') await desk.throwsAt(id, { r: 5 });
          if (desk.ball()?.state === 'inHand') mouse.up();
          // (The second one that comes back is taken, and put down again beside its place: it is the person's from then on.)
          if (await page.until(() => desk.ball()?.from && desk.ball().state === 'lying', 8 * SECOND) && ++taken === 2) { const ball = desk.ball(); await desk.grab(); if (desk.ball() === ball && ball.state === 'inHand') { mouse.up(); await page.play(20 * SECOND); total(sum, { 'taken up': 1 }); } }
        }
        await page.play(between(4, 14) * SECOND);
      }
      page.each = null;
      for (const one of [...lay.values()].filter(({ person, to }) => !person && to < page.t - 0.1)) {
        assert.ok(one.to - one.from <= 13.2, `seed ${seed}: ${one.its}'s lay there for ${(one.to - one.from).toFixed(1)} s from ${one.from.toFixed(1)} s on`);
        total(sum, { 'thrown back': 1, whole: one.to - one.from > 11.8 ? 1 : 0 });
      }
      assert.deepEqual(page.errors, [], `seed ${seed}`);
    } finally { await page.close(); }
  });
  // A page may see just one return. Also exercise taking one with a clear place to put it down.
  await withReturn(async ({ desk, mouse, play }, back) => {
    await desk.grab();
    assert.equal(desk.ball(), back);
    assert.equal(back.state, 'inHand');
    assert.equal(back.from, null);
    mouse.up();
    await play(SECOND);
    const mine = desk.one();
    assert.equal(mine?.state, 'lying');
    await play(19 * SECOND);
    assert.equal(desk.one(), mine, 'the person can still take it after the return would have crumbled');
    total(sum, { 'taken up': 1 });
  });
  some(sum, 'thrown back', 'whole', 'taken up');
});

async function withReturn(check) {
  const page = await open(['fox'], { numbers: NEVER, windows: [[200, 1400, 620], [600, 1300, 400, 480]] }), { desk, mouse } = page;
  try {
    page.stand('fox', 0, 420); await page.play(500);
    let back = null, from = null;
    page.each = () => { const ball = desk.ball(); if (ball?.from) back ??= ball; if (back && ball === back && ball.state === 'lying') from ??= page.t; };
    // (The pointer rests above the second window, so the ball comes to lie on that.)
    for (let n = 0; n < 4 && !back; n++) { await desk.aBall(); await desk.grab(); await desk.throwsAt('fox', { r: 5, from: 700 }); mouse.to({ x: 950, y: 380 }); await page.until(() => back, 9 * SECOND); }
    assert.ok(back && await page.until(() => from !== null, 9 * SECOND), 'one is thrown back and comes to lie there');
    await check(page, back, from);
    assert.deepEqual(page.errors, []);
  } finally { await page.close(); }
}

test('nor does one that was thrown back at the person lie about any longer when the window under it is closed', () =>
  withReturn(async (page, back, from) => {
    const { desk } = page;
    await page.play(4 * SECOND);
    desk.let([[200, 1400, 620], []]);
    assert.ok(await page.until(() => desk.ball() !== back, 30 * SECOND), `it still lies there ${(page.t - from).toFixed(1)} s after it came`);
    assert.ok(page.t - from <= 13.2, `it lay there for ${(page.t - from).toFixed(1)} s`);
  }));

// (Three quarters of a unit: so much was drawn as a whole one for as long as the snow was drawn in halves, and it can be seen just as well.)
test('a ball is made only where at least three quarters of a unit of snow are drawn, and at the bottom of the screen only while snow is switched on there', async () => {
  const sum = { least: Infinity };
  await eachSeed(4, async seed => {
    // (It begins to snow as the page opens, so for a while there is too little everywhere. Whoever stands on the second window or at the bottom has another amount there.)
    const ids = ['bit', 'fox', 'cat', 'duo'], bottom = seed % 2 === 0, page = await open(ids, { seed, lies: null, windows: TWO, numbers: mixed(OFTEN, { playing: { first: 1000, again: [3000, 6000], rematch: [3000, 6000], fights: 100 } }) });
    try {
      await page.until(() => hooks.weather?.drawnAt);
      page.desk.choose({ bottom });
      for (const [i, id] of ids.entries()) page.stand(id, [0, 'floor', 'floor', 1][i], [800, 100, 1500, 600][i]);
      page.rests(...ids);
      const offers = new WeakSet();
      let had = 0, was = new Map();
      // (What is drawn within its reach, 14 units, on either side.)
      const drawn = (ledge, x) => { let most = 0; for (let d = -14; d <= 14; d += 0.5) most = Math.max(most, hooks.weather.drawnAt(ledge, x + d * env.S) || 0); return most; };
      page.each = () => {
        if (page.frames % 240 === 0) { const me = page.me(ids[page.frames / 240 % 4]); page.mouse.to({ x: me.x + 130, y: me.y - 60 }); }
        const made = page.balls.slice(had).filter(ball => ball.kind === 'snowball' && !ball.gift).map(({ who }) => who), offer = page.desk.ball();
        had = page.balls.length;
        if (offer?.offer && !offers.has(offer)) { offers.add(offer); made.push(page.name(offer.offer.g.me)); }
        for (const id of made) {
          const before = was.get(id);
          assert.ok(before && before.most >= 0.74, `seed ${seed}: ${id} makes one at ${page.t.toFixed(1)} s where at most ${before?.most} units were drawn in the second before on ${before?.ledge.id}`);
          const down = before.ledge.id === 'floor';
          assert.ok(bottom || !down, `seed ${seed}: ${id} makes one at the bottom at ${page.t.toFixed(1)} s`);
          total(sum, { made: 1, 'at the bottom': down ? 1 : 0 });
          sum.least = Math.min(sum.least, before.most);
        }
        // (Whoever bends down for it treads the snow there in, so what was drawn in the second before counts.)
        was = new Map(ids.map(id => [id, page.me(id)]).filter(([, me]) => me.anchor?.ledge && hooks.weather).map(([id, me]) => {
          const { ledge } = me.anchor, before = was.get(id), units = drawn(ledge, me.x), last = [...(before?.ledge.id === ledge.id ? before.last : []), { t: page.t, units }].filter(({ t }) => t > page.t - 1);
          return [id, { ledge, drawn: units, last, most: Math.max(...last.map(one => one.units)) }];
        }));
        for (const [, { drawn: units, ledge }] of was) if (units < 0.99) total(sum, { [ledge.id === 'floor' && !bottom ? 'at the bottom while it is off' : 'in too little']: 1 });
      };
      await page.play(80 * SECOND);
    } finally { await page.close(); }
  });
  some(sum, 'made', 'at the bottom', 'at the bottom while it is off', 'in too little');
  assert.ok(sum.least < 1.3, `and as soon as there is about one unit they do: the least was ${sum.least}`);
});
