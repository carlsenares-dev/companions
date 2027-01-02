// Several companions in the snow, held against what was promised for it and never against the code: one throw at a time, and none at somebody who has something else to do.
// (What may begin while a snowman is being built or something chosen goes on: snow-from-outside-begins.test.mjs.)
// The page and who looks at it: tools/lib/snow-outside.mjs. One seed again: OUTSIDE_SEED=7 node --test tools/snow-from-outside-together.test.mjs
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chance, eachSeed, env, hooks, mixed, NEVER, OFTEN, open, props, SECOND, some, total } from './lib/snow-outside.mjs';

const THREE = [[200, 1400, 620], [300, 760, 330, 480], [900, 1300, 330, 480]];

test('the watch itself: two that throw at once are seen, a ball tossed up is none, and nor is one that is still held out', async () => {
  const page = await open(['bit', 'cat', 'fox'], { numbers: NEVER });
  try {
    page.stand('bit', 0, 400); page.stand('cat', 0, 700); page.stand('fox', 0, 1000);
    const made = (id, away) => { const me = page.me(id), ball = { kind: 'snowball', owner: me, held: () => ({ x: me.x, y: me.y - 40 }), x: me.x, y: me.y - 40, alpha: 1, drawFront() {} }; props.add(ball); return async ms => { ball.held = null; for (let t = 0; t < ms; t += 33) { ball.x += away * env.S * 33 / ms; await page.play(33); } props.delete(ball); await page.play(33); }; };
    const [a, b] = [made('bit', 40), made('cat', 1)];
    await page.play(200); await a(400); await b(400);
    assert.deepEqual([page.thrown().length, page.together()], [1, []], 'one is thrown and one is tossed up');
    const c = made('bit', 40), d = made('fox', -40);
    await page.play(200); await c(400);
    assert.equal(page.together().length, 0, 'the other one is still in the hand');
    await d(400);
    assert.equal(page.together().length, 1, 'both had theirs in the hands at the same time, and threw them');
  } finally { await page.close(); }
});

test('never two throws at once on a page: at each other, at the pointer, back at the person, of a ball that nobody took, in a fight that was asked for', async () => {
  const sum = {};
  await eachSeed(6, async seed => {
    const ids = [['bit', 'clawd', 'fox', 'snowman'], ['cat', 'duo', 'ghost', 'snowman', 'santa']][seed % 2], { random, between, oneOf } = chance(seed);
    const page = await open(ids, { seed, alive: seed % 3 > 0, windows: [[100, 900, 420], [800, 1500, 560]], numbers: mixed(OFTEN, { building: NEVER.building }) }), { desk, mouse } = page, shows = [];
    // (Every third time nobody does anything else, and the person takes no ball: then they hold more of them out.)
    const calm = seed % 3 === 0;
    try {
      if (calm) { for (const [i, id] of ids.entries()) page.stand(id, i % 2, [200, 900, 500, 1200, 800][i]); page.rests(...ids); }
      while (page.t < 110) {
        const what = random(), id = oneOf(ids), me = page.me(id), friend = oneOf(ids.filter(other => other !== id));
        if (what < 0.35) { if (me.bbox) mouse.to({ x: Math.max(20, Math.min(1580, me.x + between(-250, 250))), y: me.y - between(60, 120) }); }
        else if (calm) { if (me.bbox) mouse.to({ x: me.x + 130, y: me.y - 60 }); await page.play(14 * SECOND); } else if (what < 0.65 && me.bbox) {
          // (Whoever is hit by the person throws it back, when it's its turn.)
          try { await desk.aBall(); await desk.grab(); if (desk.ball()?.state === 'inHand') await desk.throwsAt(id, { r: 5 }); } catch { /* (it went away, or nobody can rub one together there just now) */ }
          if (desk.ball()?.state === 'inHand') mouse.up();
        } else if (what < 0.9) shows.push(ids.includes('snowman') && random() < 0.3 ? page.shows('snowman', 'snowballfight') : page.shows(id, 'weather', { what: 'fight', with: friend }));
        await page.play(between(1, 8) * SECOND);
      }
      assert.deepEqual(page.together(), [], `seed ${seed}`);
      assert.deepEqual(page.errors, [], `seed ${seed}`);
      const thrown = page.thrown();
      total(sum, { throws: hooks.weather.throws().throws, teases: hooks.weather.teases(), backs: thrown.filter(ball => ball.kind === 'back').length, gifts: thrown.filter(ball => ball.gift).length, fights: shows.filter(show => show.played).length });
    } finally { await page.close(); }
  });
  some(sum, 'throws', 'teases', 'backs', 'gifts', 'fights');
});

test('a fight that is asked for in the middle of a throw waits until that ball is down', async () => {
  let middle = 0;
  await eachSeed(8, async seed => {
    const ids = ['bit', 'clawd', 'fox', 'cat'], page = await open(ids, { seed, numbers: mixed(NEVER, { throws: OFTEN.throws }) });
    try {
      for (const [i, id] of ids.entries()) page.stand(id, 0, 450 + 230 * i);
      page.rests(...ids);
      assert.ok(await page.until(() => hooks.weather.thrower()), `seed ${seed}: somebody throws`);
      const thrower = page.name(hooks.weather.thrower());
      await page.play(150 * seed);
      const ball = page.balls.findLast(one => one.who === thrower);
      if (hooks.weather.thrower()) middle++;
      const [one, other] = ids.filter(id => id !== thrower), show = page.shows(one, 'weather', { what: 'fight', with: other });
      assert.ok(await page.until(() => show.over !== null), `seed ${seed}`);
      assert.ok(show.played, `seed ${seed}: ${show.reason}`);
      const first = page.balls.find(own => own.from > show.t && [one, other].includes(own.who));
      assert.ok(first && (!ball || first.from >= ball.end), `seed ${seed}: ${first && page.say(first)} after ${ball && page.say(ball)}`);
      assert.deepEqual(page.together(), [], `seed ${seed}`);
    } finally { await page.close(); }
  });
  assert.ok(middle >= 4, `asked for in the middle of a throw: ${middle}`);
});

test('nobody throws at somebody who builds a snowman, or who makes or holds a ball for the person', async () => {
  const sum = {};
  await eachSeed(5, async seed => {
    const ids = ['bit', 'clawd', 'fox', 'cat', 'duo'], page = await open(ids, { seed, windows: THREE, numbers: OFTEN });
    try {
      for (const [i, id] of ids.entries()) page.stand(id, [0, 1, 2, 0, 0][i], [500, 520, 1100, 760, 1200][i]);
      page.rests(...ids);
      const were = [];
      page.each = () => {
        const now = {};
        for (const { who } of page.sites()) for (const id of who) now[id] = 'builds';
        for (const { who, at } of page.gifts()) if (at !== 'air') now[who] = 'holds';
        were.push({ t: page.t, now });
        for (const what of Object.values(now)) total(sum, { [what]: 1 });
      };
      for (let k = 0; page.t < 150; k++) { const me = page.me(ids[k % 5]); if (me.bbox) page.mouse.to({ x: me.x + 140, y: me.y - 60 }); await page.play(12 * SECOND); }
      // (What counts is what it did as the ball left the hand: it may well begin something while that is in the air.)
      for (const hit of page.strikes) if (hit.by) {
        const ball = page.balls.findLast(one => one.who === hit.by && one.air !== null && one.air <= hit.t), then = were.findLast(({ t }) => t <= ball.air);
        assert.equal(then.now[hit.me], undefined, `seed ${seed}: ${hit.me} was hit at ${hit.t.toFixed(1)} s by ${page.say(ball)}`);
        total(sum, { hits: 1 });
      }
      assert.deepEqual(page.errors, [], `seed ${seed}`);
    } finally { await page.close(); }
  });
  some(sum, 'builds', 'holds', 'hits');
  assert.ok(sum.hits > 8, `${sum.hits} hits`);
});

test('nobody throws at whoever stands before a snowman that is being built, though at that one too where none is', async () => {
  const sum = {};
  await eachSeed(4, async seed => {
    let where = null;
    for (const built of [true, false]) {
      const page = await open(['bit', 'cat', 'fox', 'duo', 'clawd'], { seed, windows: [[100, 1500, 620]], numbers: mixed(NEVER, { throws: { ...OFTEN.throws, same: 1000 } }, built ? { building: OFTEN.building } : {}) });
      try {
        page.stand('bit', 0, 800); for (const id of ['cat', 'fox', 'duo', 'clawd']) page.stand(id, 0, 200);
        where ??= (await page.builds('bit')).x;
        for (const [id, off] of [['cat', 0], ['fox', -70], ['duo', 70], ['clawd', 110]]) page.stand(id, 0, where + off * env.S);
        page.rests('fox', 'duo', 'clawd');
        const goes = built ? () => page.sites().length > 0 : () => page.t < 120 && !page.strikes.some(hit => hit.me === 'cat');
        while (goes()) {
          // (The snowman moves on while its balls are rolled, and whoever stands before it with it.)
          const [site] = page.sites();
          if (site && Math.abs(page.me('cat').x - site.x) > 8) page.stand('cat', 0, site.x);
          await page.play(33);
          if (built) { assert.ok(!page.strikes.some(hit => hit.me === 'cat' || hit.me === 'bit'), `seed ${seed}: ${JSON.stringify(page.strikes.at(-1))}`); total(sum, { frames: 1 }); }
        }
        total(sum, built ? { others: page.strikes.length } : { 'where none is': page.strikes.filter(hit => hit.me === 'cat').length });
      } finally { await page.close(); }
    }
  });
  some(sum, 'frames', 'others', 'where none is');
  assert.ok(sum['where none is'] >= 2, JSON.stringify(sum));
});

test('a ball that is thrown back at the person hits nobody on its way and knocks nobody over, though the person\'s own does', async () => {
  const sum = { backs: 0, over: 0, through: 0, own: 0 };
  await eachSeed(12, async seed => {
    const { between } = chance(seed), ids = ['fox', 'bit', 'clawd', 'cat'], page = await open(ids, { seed, every: 16, numbers: NEVER }), { desk, mouse } = page;
    try {
      for (const [i, id] of ids.entries()) page.stand(id, 0, i ? 480 + i * between(60, 120) : 420);
      await page.play(500);
      let before = null;
      const over = new Set(), through = new Set(), fell = new Set();
      page.each = () => {
        const ball = desk.ball();
        if (!ball?.from) return;
        before ??= page.strikes.length;
        for (const id of ids.slice(1)) {
          const me = page.me(id), { l, r, t, b } = me.bbox;
          if (ball.x > l && ball.x < r) { over.add(id); if (ball.y > t && ball.y < b) through.add(id); }
          if (Math.abs(me.rot) > 0.2 || !me.idle || me.moving) fell.add(id);
        }
      };
      for (let n = 0; n < 3 && before === null; n++) {
        await desk.aBall(); await desk.grab();
        if (desk.ball()?.state !== 'inHand') continue;
        await desk.throwsAt('fox', { r: 5, from: 700 });
        // (The pointer comes to rest low, among them, or beyond them.)
        mouse.to({ x: between(600, 1250), y: 620 - between(8, 60) });
        await page.play(9 * SECOND);
      }
      if (before === null) return;
      assert.deepEqual([page.strikes.slice(before), [...fell]], [[], []], `seed ${seed}`);
      total(sum, { backs: 1, over: over.size, through: through.size });
      // (The same way, but thrown by the person: that one hits.)
      page.each = null;
      if (seed % 4 === 0) { await desk.aBall(); await desk.grab(); if (desk.ball()?.state === 'inHand') { await desk.throwsAt('clawd', { r: 5, from: 500 }); await page.play(2 * SECOND); total(sum, { own: page.strikes.length - before }); } }
    } finally { await page.close(); }
  });
  some(sum, 'backs', 'over', 'through', 'own');
  assert.ok(sum.backs >= 8, JSON.stringify(sum));
});
