import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tick } from '../engine/core.js';
import { eachSeed, handDesk, hooks, MINUTE, SECOND, SNOW_WEATHER } from './lib/hand-desk.mjs';
import { leftOn as allLeftOn } from './lib/left-on.mjs';
import { only } from './lib/snow-sizes.mjs';

// (A trail and pawprints fade by themselves.)
const leftOn = me => allLeftOn(me).filter(one => !/trail$|pawprints/.test(one));
const A = [80, 620, 1120, 780];
const X = 600;
const STEP = 200;
const HAND_PAUSE = 3500;
const FIRST_CHILD = 40 * SECOND;
const NORMAL_TURN = [45 * SECOND, 120 * SECOND];
const WORKING_CLEARANCE = 30;
const { company, building, snowman, stack, colors } = SNOW_WEATHER;
const kinds = ['greets', 'hugs', 'sits', 'dances'];
const kindOf = what => kinds.includes(what) ? what : `${what}s`;
const childSites = desk => desk.men().filter(man => !man.own && man.site && man.beside);
const companyNow = () => hooks.weather?.company();
const on = () => companyNow()?.on;
const count = () => kinds.reduce((sum, what) => sum + (companyNow()?.[what] ?? 0), 0);
const sizes = man => man.stack.map(ball => ball.r);
const away = desk => desk.mouse.to({ x: 5, y: 5 });
const errors = desk => assert.deepEqual([desk.errors, desk.odd], [[], []]);

async function atDesk(seed, run, { ids = ['clawd'], windows = { a: [...A] }, childOnly = false, ...options } = {}) {
  if (childOnly) only('none of them');
  try {
    const desk = await handDesk({
      who: ids, windows, high: 900, seed: String(seed), ago: 4.98 * MINUTE,
      options: { activity: 'normal', gatherings: 'normal', events: { parties: false, fights: false, evil: false, bugs: false }, ...options },
    });
    try {
      for (const id of ids) desk.runtime.setCompanion(id, { does: { weather: false } });
      await desk.dry();
      await run(desk);
      errors(desk);
    } finally { await desk.close(); }
  } finally {
    if (childOnly) only();
  }
}

async function freshSnow(desk) {
  desk.snows({ started: Date.now() - 4.98 * MINUTE });
  await desk.frame();
  await desk.dry();
}

function stand(desk, id, x = X - 40 * desk.S, edge = 'a') {
  desk.world.place(id, edge === 'floor' ? edge : `${edge}:top`, x);
}

function enable(desk, id) {
  desk.runtime.setCompanion(id, { does: { weather: true } });
}

// An idle companion whose only possible move is the offer being checked.
function waitForOffer(desk, id) {
  desk.runtime.commands.run(desk.me(id), async g => {
    for (g.me.idle = true; ; ) await tick(g);
  });
}

async function makeParent(desk, rs = [12, 8]) {
  // (Somebody or something else may be in the way of the first ball: then once more.)
  let man = null;
  for (let tries = 0; !man && tries < 4; tries++) {
    const one = await desk.sets(X, rs[0]);
    if (one) man = one; else await desk.play(5 * SECOND, 100);
  }
  assert.ok(man, 'the first ball must come to stand');
  for (const r of rs.slice(1)) { await desk.holds(man, r); desk.mouse.up(); await desk.play(400); }
  assert.deepEqual(sizes(man), rs, 'the stack must be possible before anything comes');
  away(desk);
  await desk.until(() => Number.isFinite(man.woke) && man.woke > 0, 4 * SECOND);
  return man;
}

async function builder(desk, id = 'clawd') {
  stand(desk, id);
  enable(desk, id);
  waitForOffer(desk, id);
  await desk.play(600);
  return desk.me(id);
}

function passer(desk, id, x, edge) {
  stand(desk, id, x, edge);
  enable(desk, id);
  desk.rests(id);
}

async function scan(desk, ms, inspect, step = STEP) {
  const end = desk.now + ms;
  for (;;) {
    const found = inspect();
    if (found) return found;
    if (desk.now >= end) return null;
    await desk.frame(Math.min(step, end - desk.now));
  }
}

async function buildSite(desk, me, { ms = 115 * SECOND, friend = null, offered = () => {}, beside = false } = {}) {
  return scan(desk, ms, () => {
    const site = desk.men().find(man => !man.own && man.site && (!beside || man.beside));
    if (site) return site;
    if (!me.idle) return null;
    const script = hooks.weather.builds(me, friend);
    if (script) {
      offered();
      desk.runtime.commands.run(me, g => script(g));
    }
    return null;
  });
}

async function finished(desk, child, adult = desk.me('clawd')) {
  await desk.until(() => !child.site && adult.idle, 45 * SECOND, 100);
  assert.ok(desk.men().includes(child) && child.shown && !child.site, 'the tiny one never stood up');
  assert.equal(child.look.size, 'tiny');
  assert.equal(child.balls.length, 2);
}

async function gone(desk, child) {
  await desk.play(6 * SECOND, 100);
  assert.ok(!desk.men().includes(child), 'the unfinished tiny one stayed');
}

async function third(desk, man) {
  await desk.holds(man, 5);
  desk.mouse.up();
  away(desk);
  await desk.play(600);
  assert.deepEqual(sizes(man), [12, 8, 5], 'the same third ball must still fit');
}

// Moving the pointer well away from the snow keeps the page attended.
function attend(desk) {
  let x = 5;
  let next = -Infinity;
  return () => {
    if (desk.now < next) return;
    desk.mouse.to({ x, y: 5 });
    x = x === 5 ? 7 : 5;
    next = desk.now + 25 * SECOND;
  };
}

function watchMoments(desk, check = () => {}, keepAttended = true) {
  const seen = [];
  const touch = attend(desk);
  let before = on();
  let total = count();
  desk.each = () => {
    if (keepAttended) touch();
    const active = on();
    const next = count();
    if (next >= total) assert.ok(next - total <= 1, 'several moments counted in one frame');
    total = next;
    if (active && (!before || active.what !== before.what || active.man !== before.man || active.me !== before.me)) {
      assert.ok(!before, 'a moment began while another was still on');
      seen.push({ at: desk.clock, ...active });
    }
    before = active && { ...active };
    if (active) check(active);
  };
  return seen;
}

test('the hand keeps its turn before, during and after company', async () => {
  let checked = false;
  await eachSeed('hand comes first', 8, async (_, seed) => {
    if (checked) return;
    await atDesk(seed, async desk => {
      const man = await makeParent(desk);
      await third(desk, man);
      await desk.lifts(man);
      assert.equal(desk.ball()?.state, 'inHand', 'the top was not grabbable before company');
      await desk.carries({ x: 340, y: 120 });
      const me = await builder(desk);

      // The first wait elapses with a ball held, and the next checks include presses on empty space.
      const blocked = () => {
        assert.ok(!hooks.weather.builds(me, null), 'a build was offered while the hand had priority');
        assert.equal(childSites(desk).length, 0);
      };
      await scan(desk, 95 * SECOND, () => {
        assert.equal(desk.ball()?.state, 'inHand');
        blocked();
      }, 500);
      desk.mouse.up();
      await desk.until(() => !desk.ball() || desk.ball().state === 'lying', 10 * SECOND);
      for (let i = 0; i < 3; i++) {
        desk.mouse.press({ x: 5, y: 5 });
        desk.mouse.up();
        await scan(desk, HAND_PAUSE - 50, blocked);
      }

      const child = await buildSite(desk, me, { ms: 12 * SECOND, beside: true });
      if (!child) return;
      await desk.lifts(man);
      assert.equal(desk.ball()?.state, 'inHand', 'the top could not be taken on the press that ended the build');
      assert.deepEqual(sizes(man), [12]);
      await desk.carries(desk.seat(man, 8));
      desk.mouse.up();
      away(desk);
      await gone(desk, child);
      assert.deepEqual(sizes(man), [12, 8]);

      await desk.play(building.again, 500);
      const touch = attend(desk);
      desk.each = touch;
      const retry = await buildSite(desk, me, { beside: true });
      assert.ok(retry, 'the first unfinished attempt prevented a retry');
      await finished(desk, retry);
      desk.each = null;
      await third(desk, man);
      assert.ok(desk.men().includes(retry) && retry.shown && !retry.site, 'placing the third ball removed a finished tiny one');
      await desk.lifts(man);
      assert.equal(desk.ball()?.state, 'inHand', 'the finished tiny one blocked the top');
      checked = true;
    }, { childOnly: true });
  });
  assert.ok(checked, 'no eligible stack was exercised through a build and a retry');

  await atDesk('hand during a moment', async desk => {
    const man = await makeParent(desk);
    passer(desk, 'clawd');
    watchMoments(desk);
    await desk.until(() => on()?.man === man, 4 * MINUTE, STEP);
    desk.each = null;
    await third(desk, man);
    assert.ok(!on(), 'pressing for the third ball left the moment active');
  }, { childOnly: true });
});

test('a tiny one has a waiting time, a chance, and one finished place beside its stack', async () => {
  const trials = 24;
  let came = 0;
  let triedAgain = false;
  const ages = [];
  await eachSeed('a tiny one', trials, async (random, seed) => {
    await atDesk(seed, async desk => {
      const man = await desk.stack(X + Math.round(100 * (random() - 0.5)), [12, 8]);
      assert.deepEqual(sizes(man), [12, 8]);
      away(desk);
      await desk.until(() => Number.isFinite(man.woke) && man.woke > 0, 4 * SECOND);
      const me = await builder(desk);
      const touch = attend(desk);
      desk.each = () => {
        touch();
        assert.ok(childSites(desk).length <= 1, 'two tiny ones were beside one stack');
      };
      let firstOffer;
      const child = await buildSite(desk, me, { beside: true, offered: () => {
        firstOffer ??= desk.clock;
        const age = firstOffer - man.woke;
        assert.ok(age >= FIRST_CHILD, `a build was offered only ${age} ms after waking`);
      } });
      if (!child) return;
      const age = desk.clock - man.woke;
      ages.push(age);
      assert.ok(age >= FIRST_CHILD, `a site began only ${age} ms after waking`);
      came++;

      let whole = child;
      if (!triedAgain) {
        desk.mouse.press({ x: 5, y: 5 });
        desk.mouse.up();
        await gone(desk, child);
        whole = await buildSite(desk, me, { ms: building.again + 100 * SECOND, beside: true, offered: () => {
          assert.ok(desk.clock - firstOffer >= building.again - STEP, 'a retry was offered before the build pause elapsed');
        } });
        assert.ok(whole, 'an unfinished attempt used up the tiny one');
        triedAgain = true;
      }
      await finished(desk, whole);
      assert.deepEqual(sizes(man), [12, 8]);
      // Once its head was set the place was used, even if the tiny one falls later.
      if (seed % 3 === 0 || whole !== child) {
        desk.each = null;
        await desk.throws(whole, 14, Math.sign(whole.x - man.x), 240);
        away(desk);
        await desk.until(() => !desk.men().includes(whole), 10 * SECOND, 100);
        desk.each = touch;
        assert.equal(await buildSite(desk, me, { ms: building.again + 100 * SECOND, beside: true }), null, 'a second tiny one began after the first fell');
      }
    }, { childOnly: true });
  });
  if (!process.env.HAND_SEED) {
    assert.ok(came >= 9 && came <= 22, `${came} of ${trials} stacks got a tiny one, expected about two thirds`);
    assert.ok(Math.max(...ages) - Math.min(...ages) > 5 * SECOND, 'all the stacks waited about the same time');
    assert.ok(triedAgain);
  }
});

test('an unfinished tiny one crumbles when its parent is changed or loses its place', async () => {
  const changes = ['top taken', 'third set', 'ball hit', 'window moved', 'window closed', 'window covered'];
  for (const change of changes) {
    let checked = false;
    for (let seed = 1; seed <= 8 && !checked; seed++) {
      await atDesk(`${change} ${seed}`, async desk => {
        const man = await makeParent(desk);
        const me = await builder(desk);
        const child = await buildSite(desk, me, { beside: true });
        if (!child) return;
        // Let the work become visible while there is still no head.
        await desk.until(() => child.balls.length || !child.site, 12 * SECOND, 50);
        assert.ok(child.site && child.balls.length, `${change}: no unfinished snow was visible`);
        if (change === 'top taken') {
          await desk.lifts(man);
          assert.equal(desk.ball()?.state, 'inHand');
        }
        if (change === 'third set') await third(desk, man);
        if (change === 'ball hit') await desk.throws(man, 8, 1, 240);
        if (change === 'window moved') desk.windows.a = [120, 650, 1160, 810];
        if (change === 'window closed') delete desk.windows.a;
        if (change === 'window covered') desk.windows.cover = [85, 370, 1115, 720];
        away(desk);
        await gone(desk, child);
        assert.equal(childSites(desk).length, 0, change);
        if (change === 'top taken' || change === 'ball hit') assert.deepEqual(sizes(man), [12], change);
        else if (change === 'third set') assert.deepEqual(sizes(man), [12, 8, 5], change);
        else if (change !== 'window closed') assert.deepEqual(sizes(man), [12, 8], change);
        else assert.ok(!desk.own().includes(man) || !man.shown || man.leaves, 'the closed window still holds the stack');
        checked = true;
      }, { childOnly: true });
    }
    assert.ok(checked, `${change}: no unfinished tiny one to interrupt`);
  }
});

async function shownSnowman(desk, id) {
  const existing = new Set(desk.men());
  let result;
  const play = desk.runtime.showMe.play(id, 'weather', { what: 'snowman' });
  play.then(value => { result = value; }, error => { result = { played: false, reason: error.message }; });
  await desk.until(() => result, 80 * SECOND, 100);
  assert.equal(result.played, true, `Show me did not build: ${result.reason}`);
  const made = desk.men().filter(man => !existing.has(man));
  assert.equal(made.length, 1, 'Show me must leave one new snowman');
  const [man] = made;
  assert.ok(!man.own && !man.beside && !man.site && man.shown, 'Show me did not leave a finished snowman of its own');
  assert.ok(man.balls.length >= 2);
  return man;
}

test('moments share a page clock, slow down with Activity and favor the person’s snowman', async () => {
  const times = { normal: [], calm: [] };
  const visits = { own: 0, theirs: 0 };
  await eachSeed('moments on a page', 6, async (_, seed) => {
    for (const activity of ['normal', 'calm']) {
      const gaps = [];
      const step = activity === 'normal' ? STEP : 500;
      const needed = 4;
      // Take more young snowmen when a slower page has too few turns before the snowman ages.
      for (let page = 0; page < 10 && gaps.length < needed; page++) {
        await atDesk(`${seed} ${activity} ${page}`, async desk => {
          const man = await makeParent(desk, [5, 4]);
          passer(desk, 'clawd', X - 35 * desk.S);
          passer(desk, 'bit', X + 35 * desk.S);
          const starts = watchMoments(desk);
          let read = 0;
          await scan(desk, company.long, () => {
            for (; read < starts.length; read++) {
              const start = starts[read];
              assert.equal(start.man, man);
              if (!read || start.at - man.woke >= company.long) continue;
              const gap = start.at - starts[read - 1].at;
              if (activity === 'normal') {
                assert.ok(gap >= NORMAL_TURN[0] - STEP, `another companion came after only ${gap} ms`);
                assert.ok(gap <= NORMAL_TURN[1] + company.waits + STEP, `the next free turn took ${gap} ms`);
              }
              gaps.push(gap);
            }
            return gaps.length >= needed || desk.clock - man.woke >= company.long;
          }, step);
        }, { ids: ['clawd', 'bit'], activity });
      }
      assert.equal(gaps.length, needed, `too few consecutive moments with young snowmen at ${activity}`);
      times[activity].push(...gaps);
    }
    await atDesk(`two snowmen ${seed}`, async desk => {
      stand(desk, 'clawd', 300);
      enable(desk, 'clawd');
      const theirs = await shownSnowman(desk, 'clawd');
      const man = await makeParent(desk, [5, 4]);
      assert.ok(Math.abs(theirs.x - man.x) < 2 * company.near * desk.S, 'the two snowmen need a common visitor');
      passer(desk, 'clawd', (theirs.x + man.x) / 2);
      const starts = watchMoments(desk);
      await desk.play(9 * MINUTE, 300);
      for (const start of starts) {
        assert.ok(start.man === man || start.man === theirs, 'a moment chose another snowman');
        visits[start.man === man ? 'own' : 'theirs']++;
      }
    });
  });
  if (!process.env.HAND_SEED) {
    const middle = all => [...all].sort((a, b) => a - b)[Math.floor(all.length / 2)];
    assert.ok(middle(times.calm) > middle(times.normal), 'the calmer page did not space out its moments');
    assert.ok(visits.theirs >= 2 && visits.own >= 1.5 * visits.theirs, `moments with a choice: ${visits.own} with the person’s and ${visits.theirs} with theirs`);
  }
});

test('a snowman with a clear path gets the turns that a blocked one cannot take', async () => {
  const latest = NORMAL_TURN[1] + company.waits + STEP;
  let gaps = 0;
  await eachSeed('a blocked path', 8, async (_, seed) => {
    await atDesk(seed, async desk => {
      const side = seed % 2 ? 1 : -1;
      const reachable = await makeParent(desk, [6, 5]);
      const blocked = await desk.stack(X + side * 180, [5, 4]);
      assert.deepEqual(sizes(blocked), [5, 4]);
      away(desk);
      await desk.until(() => Number.isFinite(blocked.woke) && blocked.woke > 0, 4 * SECOND);
      const from = X - side * 165;
      passer(desk, 'clawd', from);
      const me = desk.me('clawd');
      assert.ok(side * (reachable.x - me.x) > 0 && side * (blocked.x - reachable.x) > 0, 'the nearer snowman must stand in the path');
      assert.ok(Math.abs(blocked.x - me.x) < company.near * desk.S, 'both snowmen must be in range');

      const starts = watchMoments(desk, ({ man }) => {
        assert.equal(man, reachable, 'a moment chose the snowman behind the nearer one');
      });
      let returning = false;
      await scan(desk, company.long, () => {
        if (on()) returning = true;
        if (returning && !on() && me.idle) {
          // Each turn starts from the same side of both snowmen.
          passer(desk, 'clawd', from);
          returning = false;
        }
        if (desk.clock - reachable.woke >= company.long) return true;
        const last = starts.at(-1);
        if (last) assert.ok(desk.clock - last.at <= latest, 'a blocked path used up a turn');
        return false;
      });
      assert.ok(starts.length, 'the reachable snowman never got company');
      for (let i = 1; i < starts.length; i++) {
        const gap = starts[i].at - starts[i - 1].at;
        assert.ok(gap >= NORMAL_TURN[0] - STEP && gap <= latest, `the reachable snowman waited ${gap} ms between moments`);
        gaps++;
      }
    }, { childOnly: true });
  });
  if (!process.env.HAND_SEED) assert.ok(gaps >= 8, `only ${gaps} turns followed an earlier moment at the reachable snowman`);
});

async function faceFollows(desk, man) {
  const offsets = [];
  const head = desk.top(man);
  for (const side of [-1, 1]) {
    const p = { x: head.x + side * 115, y: head.y - 20 };
    await desk.mouse.drag(p, 100);
    await desk.play(650);
    const nose = desk.find(colors.man.carrot, { ...head, r: 1.3 * head.r });
    assert.ok(nose.length, 'the snowman lost its face');
    offsets.push(nose.reduce((sum, [x]) => sum + x - head.x, 0) / nose.length);
  }
  assert.ok(offsets[1] - offsets[0] > 0.1 * head.r, 'the snowman’s face did not return to following the pointer');
  away(desk);
}

test('taking someone away during a greeting, hug, sit or dance gives the pose and face back', async () => {
  const ways = ['picked up', 'sent off', 'another window', 'window closed', 'weather off', 'chosen play'];
  const bodies = ['clawd', 'snail', 'bee', 'bit'];
  const samples = new Map(kinds.map(what => [what, new Set()]));
  const used = new Set();
  const offsets = [50, 750, 1550, 2450];
  const tried = new Set();
  for (let seed = 0; seed < 32; seed++) {
    if (used.size === ways.length && [...samples.values()].every(frames => frames.size >= 3) && tried.size === bodies.length) break;
    const id = bodies[seed % bodies.length];
    await atDesk(`a moment cut short ${seed}`, async desk => {
      const man = await makeParent(desk, [8, 6]);
      await desk.runtime.commands.bringTogether();
      passer(desk, id);
      watchMoments(desk);
      let cut;
      let delay;
      const active = await scan(desk, 7 * MINUTE, () => {
        const active = on();
        if (!active || active.man !== man) return null;
        const frames = samples.get(kindOf(active.what));
        if (!frames) return null;
        delay = offsets.find(offset => !frames.has(offset));
        cut = ways.find(way => !used.has(way));
        if (delay === undefined && !cut && tried.has(id)) return null;
        delay ??= offsets[seed % offsets.length];
        cut ??= ways[seed % ways.length];
        return { ...active };
      }, 500);
      if (!active) return;
      await desk.play(delay, 50);
      if (on()?.man !== active.man || on()?.what !== active.what) return;
      desk.each = null;
      const me = active.me;
      assert.equal(me, desk.me(id));
      let restorePlace = false;
      if (cut === 'picked up') {
        const { l, r, t, b } = me.bbox;
        const from = { x: (l + r) / 2, y: (t + b) / 2 };
        desk.mouse.press(from);
        await desk.frame(33);
        await desk.mouse.drag({ x: from.x + 60, y: from.y - 20 }, 100);
        await desk.frame(33);
        assert.ok(me.held, 'the mouse did not pick the companion up');
        desk.mouse.up();
        restorePlace = true;
      }
      if (cut === 'sent off') await desk.runtime.setOnScreen(id, false);
      if (cut === 'another window') stand(desk, id, 1000, 'b');
      if (cut === 'window closed') delete desk.windows.a;
      if (cut === 'weather off') {
        const { started } = desk;
        desk.choose({ kind: 'off' });
        await desk.play(20);
        assert.ok(!on(), 'weather off left the moment active after the next frame');
        desk.choose({ kind: 'snow', started });
      }
      if (cut === 'chosen play') await shownSnowman(desk, id);
      away(desk);
      await desk.play(700);
      assert.ok(!on(), `${active.what} was still on after ${cut}`);

      if (cut === 'sent off') {
        assert.ok(!desk.runtime.getOptions().companions.includes(id), 'the companion stayed on the page');
        await desk.runtime.setOnScreen(id, true);
        restorePlace = true;
      }
      if (cut === 'window closed') {
        await desk.until(() => desk.me(id).idle, 8 * SECOND, 100);
        assert.deepEqual(leftOn(desk.me(id)), [], cut);
        desk.windows.a = [...A];
      }
      if (restorePlace) await desk.until(() => desk.me(id).idle, 8 * SECOND, 100);
      assert.deepEqual(leftOn(desk.me(id)), [], `${active.what}, ${cut}, ${id}, after ${delay} ms`);
      if (desk.own().includes(man) && man.shown && !man.leaves) await faceFollows(desk, man);
      used.add(cut);
      tried.add(id);
      samples.get(kindOf(active.what)).add(delay);
    }, { ids: [id], windows: { a: [...A], b: [850, 330, 1150, 500] } });
  }
  assert.deepEqual([...used].sort(), [...ways].sort(), 'some ways of leaving never interrupted a live moment');
  assert.deepEqual([...tried].sort(), [...bodies].sort(), 'some bodies never left a live moment');
  for (const [what, frames] of samples) assert.ok(frames.size >= 3, `${what} was cut at only ${[...frames]} ms`);
});

test('company stays away from the working pointer and skips a snowman under a resting pointer', async () => {
  await eachSeed('space for the pointer', 4, async (_, seed) => {
    await atDesk(seed, async desk => {
      const man = await makeParent(desk, [5, 4]);
      const head = desk.top(man);
      const working = { x: head.x, y: man.y - 10 * desk.S };
      const resting = { x: head.x, y: head.y };
      let workingNow = true;
      const starts = watchMoments(desk, active => {
        const { x, y } = desk.mouse.at;
        if (!workingNow || Math.abs(x - X) > 10) return;
        assert.ok(Math.hypot(active.me.x - x, active.me.y - y) >= (WORKING_CLEARANCE - 1) * desk.S, 'a companion approached the working pointer');
      }, false);
      passer(desk, 'clawd');
      for (let i = 0; i < 66; i++) {
        desk.mouse.to(working);
        desk.hears({ type: 'key' });
        await desk.play(2 * SECOND, 100);
      }
      workingNow = false;
      const before = starts.length;
      desk.mouse.to(resting);
      // A turn must be able to fall in this interval, with the pointer still on the head.
      await desk.play(NORMAL_TURN[1] + company.waits + 10 * SECOND, STEP);
      assert.equal(starts.length, before, 'a moment began at a snowman under the resting pointer');
      away(desk);
      await desk.until(() => starts.length > before, 5 * MINUTE, STEP);
      // Bring the pointer into the same path while a companion is already on its way.
      watchMoments(desk, active => {
        const { x, y } = desk.mouse.at;
        assert.ok(Math.hypot(active.me.x - x, active.me.y - y) >= (WORKING_CLEARANCE - 1) * desk.S, 'company kept coming after the person began work');
      }, false);
      desk.mouse.to(working);
      desk.hears({ type: 'key' });
      await desk.play(3 * SECOND, 50);
    });
  });
});

test('companions who cannot play are skipped on their own and beside a builder', async () => {
  const cases = ['snow play off', 'Still', 'visiting', 'evil', 'asleep', 'held', 'gatherings never'];
  for (const reason of cases) {
    let offered = false;
    for (let seed = 1; seed <= 8 && !offered; seed++) {
      await atDesk(`${reason} ${seed}`, async desk => {
        await makeParent(desk);
        const { runtime } = desk;
        const lead = await builder(desk);
        stand(desk, 'bit', X + 42 * desk.S);
        enable(desk, 'bit');
        waitForOffer(desk, 'bit');
        await desk.play(600);
        let other = desk.me('bit');
        await desk.until(() => hooks.weather.builds(other, null), 12 * SECOND, STEP);
        const aloneAt = other.x;
        let visiting = false;
        let done = false;
        // Let the usual behavior check eligibility before it asks the weather for anything.
        if (reason !== 'gatherings never') runtime.commands.run(other, async () => {});
        if (reason === 'snow play off') runtime.setCompanion('bit', { does: { weather: false } });
        if (reason === 'Still') runtime.setCompanion('bit', { activity: 'still' });
        if (reason === 'evil') other.evil = true;
        if (reason === 'asleep') other.sleeping = true;
        if (reason === 'held') {
          runtime.commands.hold('bit', { x: other.x, y: other.y - 20, pointerId: 1 });
          await desk.play(100);
          assert.ok(other.held, 'the second companion must be held');
        }
        let isVisitor = false;
        if (reason === 'visiting') {
          runtime.on('change', ({ type, id, on }) => {
            if (type === 'visit' && id === 'bit') isVisitor = on;
          });
          await runtime.setOnScreen('bit', false);
          runtime.showMe.play('bit', 'near', {
            step: async g => {
              other = g.me;
              stand(desk, 'bit', X + 42 * desk.S);
              visiting = true;
              for (g.me.idle = true; !done; ) await tick(g);
            },
          });
          await desk.until(() => visiting, 12 * SECOND);
          assert.ok(isVisitor && !runtime.getOptions().companions.includes('bit'), 'the companion must be a visitor');
        }
        if (reason === 'gatherings never') runtime.setOptions({ gatherings: 'never' });
        if (reason !== 'gatherings never') {
          await scan(desk, (reason === 'visiting' ? 4 : 95) * SECOND, () => {
            if (reason === 'visiting') assert.ok(isVisitor, 'the visit ended before the companion was checked');
            if (reason === 'held') assert.ok(other.held, 'the companion was released before it was checked');
            assert.ok(!desk.men().some(man => !man.own), `${reason}: a snowman began`);
            assert.ok(on()?.me !== other, `${reason}: a moment began`);
          }, 250);
        } else await desk.play(95 * SECOND, 500);
        if (reason === 'snow play off') {
          stand(desk, 'bit', aloneAt);
          waitForOffer(desk, 'bit');
          await desk.play(600);
        }

        const place = () => [other.x, other.y, other.anchor?.ledge?.id, other.idle, other.pose.hold, other.pose.grip];
        const before = place();
        desk.each = () => {
          if (reason === 'visiting') return assert.ok(!isVisitor || on()?.me !== other, 'a visitor kept a snowman company');       // (it walks off by itself)
          if (reason === 'evil') return;                 // (it has plans of its own, and whoever asks it may have its help)
          assert.ok(!desk.men().some(man => man.site && man.who?.some(one => (one.me ?? one) === other)), `${reason}: the second companion builds, too`);
          assert.deepEqual(place(), before, `${reason}: the second companion joined the work`);
          assert.ok(on()?.me !== other, `${reason}: the second companion kept a snowman company`);
        };
        // A solo fallback is allowed. A two-person offer must leave the excluded companion free of the work.
        // (Whom a companion asks is its own life's to choose: nobody who may not join in.)
        const asks = reason !== 'snow play off' && (hooks.joins?.(other, lead) ?? true);
        const site = await buildSite(desk, lead, { ms: 12 * SECOND, friend: asks ? other : null })
          ?? await buildSite(desk, lead, { ms: 12 * SECOND });
        if (site) {
          if (site.beside) await finished(desk, site, lead);
          else {
            await desk.until(() => !site.site && lead.idle, 60 * SECOND, 100);
            assert.ok(desk.men().includes(site) && site.shown && site.balls.length >= 2, 'the ordinary snowman did not stand');
          }
          offered = true;
        }
        desk.each = null;
        done = true;
        if (reason === 'held') desk.mouse.up();
        if (reason === 'evil') other.evil = false;
        if (reason === 'asleep') other.sleeping = false;
      }, { ids: ['clawd', 'bit'] });
    }
    assert.ok(offered, `${reason}: the eligible builder never got a turn`);
  }
});

test('an hour paused or asleep does not replay missed moments on return', async () => {
  for (const paused of [true, false]) {
    await atDesk(paused ? 'paused at a moment' : 'asleep at a moment', async desk => {
      const man = await makeParent(desk, [8, 6]);
      passer(desk, 'clawd');
      watchMoments(desk);
      await desk.until(() => on()?.man === man, 4 * MINUTE, STEP);
      const old = { ...on() };
      const before = count();
      if (paused) desk.runtime.pause();
      desk.world.pass(60 * MINUTE);
      if (paused) {
        assert.equal(count(), before, 'a moment began while paused');
        desk.runtime.resume();
      }
      const starts = watchMoments(desk);
      await desk.play(8 * SECOND, 50);
      assert.ok(count() <= before + 1 && starts.length <= 1, 'missed turns replayed together');
      if (on()) {
        assert.ok(on().man.shown && desk.men().includes(on().man), 'a moment continued at a missing snowman');
        if (on().man === old.man && on().me === old.me && on().what === old.what) {
          await desk.until(() => !on(), 25 * SECOND, 100);
        }
      }
      await desk.until(() => desk.me('clawd').idle, 25 * SECOND, 100);
      assert.deepEqual(leftOn(desk.me('clawd')), []);
      await desk.until(() => !desk.own().includes(man), snowman.melts + 5 * MINUTE, SECOND);
      await freshSnow(desk);
      const newMan = await makeParent(desk, [8, 6]);
      passer(desk, 'clawd');
      watchMoments(desk);
      await desk.until(() => on()?.man === newMan, 5 * MINUTE, STEP);
    }, { childOnly: true });
  }
});

test('Show me still builds a snowman of its own when a person’s snowman is there', async () => {
  await eachSeed('show me a snowman', 3, async (_, seed) => {
    for (const withStack of [false, true]) {
      await atDesk(`show me ${seed}`, async desk => {
        const parent = withStack ? await makeParent(desk) : null;
        await desk.play(building.beside.own.after[1] + SECOND, 500);
        stand(desk, 'clawd', 300);
        enable(desk, 'clawd');
        const made = await shownSnowman(desk, 'clawd');
        assert.ok(['small', 'tiny'].includes(made.look.size), 'Show me alone built outside its usual sizes');
        if (parent) {
          assert.deepEqual(sizes(parent), [12, 8]);
          assert.ok(desk.own().includes(parent) && parent.shown && !parent.leaves);
          assert.notEqual(made.x, parent.x);
        }
      });
    }
  });
});

test('hours of snow keep the scene bounded and clear finished work away', async () => {
  await eachSeed('hours of company', 3, async (_, seed) => {
    await atDesk(seed, async desk => {
      const touch = attend(desk);
      let visits = 0;
      let quietStrips;
      for (let shower = 0; shower < 4; shower++) {
        await freshSnow(desk);
        const man = await makeParent(desk);
        passer(desk, 'clawd');
        const starts = watchMoments(desk, () => {}, false);
        const watch = desk.each;
        desk.each = () => {
          watch();
          touch();
          const own = desk.own();
          const theirs = desk.men().filter(one => !one.own);
          assert.ok(own.filter(one => one.shown && !one.leaves).length <= stack.most, 'too many stacks stand on the page');
          assert.ok(theirs.filter(one => one.shown && !one.leaves).length <= snowman.most, 'too many snowmen of the companions stand on the page');
          assert.ok(desk.men().length <= stack.most + snowman.most + 2, 'old snowmen are piling up');
          assert.ok(theirs.filter(one => one.site).length <= 1, 'unfinished sites are piling up');
          assert.ok(desk.regions().filter(region => /^snowman/.test(region.id)).length <= stack.most, 'old grab regions are piling up');
        };
        await desk.play(30 * MINUTE, 1000);
        visits += starts.length;
        assert.ok(man.stack.length <= stack.high);
        desk.each = null;
        desk.choose({ kind: 'off' });
        await desk.play(20 * SECOND, 200);
        assert.equal(desk.men().length, 0, 'snowmen remained after the snow was switched off');
        assert.equal(desk.regions().length, 0, 'snow hit regions remained after the snow was switched off');
        assert.ok(!on(), 'a moment remained after the snow was switched off');
        const counts = desk.runtime.inspect.weatherCounts();
        assert.equal(counts?.flakes ?? 0, 0, 'flakes were left after thaw');
        quietStrips ??= counts?.strips ?? 0;
        assert.ok((counts?.strips ?? 0) <= quietStrips, 'snow pictures accumulated across showers');
        assert.deepEqual(leftOn(desk.me('clawd')), [], 'something was left on the companion');
        errors(desk);
      }
      assert.ok(visits >= 4, 'the long run must exercise recurring moments');
    });
  });
});
