// A window can close under a companion at any moment. Standing or under way, its move ends there and it falls
// (follow in runtime/index.js): a move never goes on to read where a closed window is.
// The moves here are made up ones, put in the place of a companion's own thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, trial, soak, stage, run } from './soak/interrupt.mjs';

const E = await open();
await E.loadAbilities(E.designs);
const { wait, animate, tick } = await import('../engine/core.js');
const { travelTo, arrive, baseOf } = await import('../engine/travel.js');
const { discoverLedges } = await import('../engine/world.js');
const { topLedge } = await import('../engine/abilities/ontop.js');
const [mover, key] = E.ids.map(id => [id, E.catalog.ownIdle(E.designs[id]).find(k => E.ability(k)?.idle && !E.ability(k).partners)]).find(([, k]) => k);
const company = ['duck'];

// Plays `idle` for as long as `job` takes.
async function made(idle, job) {
  const move = E.ability(key), was = move.idle;
  move.idle = idle;
  try { return await job(); } finally { move.idle = was; }
}
const spotOn = (id, at) => { const ledge = discoverLedges().find(l => l.id === `${id}:top`), q = ledge.geom(); return { ledge, dx: (q.x2 - q.x1) * at, rest: 'stand' }; };
const WAYS = { walk: ['mid', 0.9], hop: ['left', 0.5], jetpack: ['right', 0.5], hook: ['right', 0.5], wormhole: ['left', 0.5], skywindows: ['right', 0.5], parachute: ['left', 0.5], undefined: ['left', 0.5] };

for (const [way, goal] of Object.entries(WAYS)) {
  test(`${way === 'undefined' ? 'the way it picks itself' : way}: where it is going closes`, async () => {
    let went = 0;
    const go = async g => {
      const spot = spotOn(...goal);
      went = 0;
      await travelTo(spot, g, way === 'undefined' ? undefined : way);
      went = spot.ledge.geom().x1;                              // (as moves do: it's there, or this isn't reached)
      await wait(400, g);
    };
    await made(go, async () => {
      const whole = await trial(E, mover, key, { company, seed: 1 });
      assert.deepEqual([whole.left, whole.errors, went > 0], [[], [], true], 'the whole trip');
      const [from, to] = [whole.walks[0][0], whole.walks.at(-1)[1]];
      for (const part of [0.02, 0.3, 0.6, 0.9, 0.98]) {
        const got = await trial(E, mover, key, { kind: 'window', when: 1, length: Math.min(from + (to - from) * part, to - 75), company, seed: 1 });
        assert.deepEqual([got.tested, got.left, got.errors, went], [true, [], [], 0], `at ${part} of the way: ${got.note}`);
      }
    });
  });
}

test('one that moves about by hand is cut short when its own window closes', async () => {
  let read = null;
  const about = async g => {
    const me = g.me, base = baseOf(me.anchor), x0 = me.x;
    read = null;
    me.moving = true;
    try { await animate(3000, g, t => { me.x = x0 + 60 * Math.sin(t * 6); }); read = base.geom().x1; } finally { me.moving = false; }
    await tick(g);
  };
  await made(about, async () => {
    const got = await trial(E, mover, key, { kind: 'window', when: 1, length: 1500, company, seed: 1 });
    assert.deepEqual([got.tested, got.left, got.errors, read], [true, [], [], null]);
  });
});

test('the long random run closes windows under whoever walks, and sees a move that can\'t take it', async () => {
  // (It remembers a window it isn't on any more, which the rule can't know.)
  const breaks = async g => {
    const start = baseOf(g.me.anchor);
    await travelTo(spotOn('left', 0.5), g, 'jetpack');
    await wait(500, g);
    return start.geom().x1;
  };
  const lines = [];
  await made(breaks, async () => {
    const fine = await soak(E, { names: [mover], moves: [key], kinds: ['walking'], times: 3, with: company }, line => lines.push(line));
    assert.deepEqual([fine.bad, fine.cuts], [0, 3], lines.join('\n'));
    const bad = await soak(E, { names: [mover], moves: [key], kinds: ['startwindow'], times: 3, with: company }, line => lines.push(line));
    assert.ok(bad.bad > 0, lines.join('\n'));
  });
});

test('the long random run gives lines other names in the middle of moves, and nobody falls or leaps for it', async () => {
  const lines = [], got = await soak(E, { names: ['clock', 'leprechaun'], moves: ['windup', 'near', 'far', 'rainbowslide'], kinds: ['renamed'], times: 3 }, line => lines.push(line));
  assert.deepEqual([got.bad, got.cuts >= 12], [0, true], lines.join('\n'));
});

test('a run nobody cuts short says who loses the ground although nothing closed', async () => {
  const nowhere = { ledge: { id: 'nowhere', kind: 'edge', geom: () => null }, dx: 0, rest: 'stand' };
  const lost = async g => { Object.assign(g.me, { moving: true, dest: nowhere, anchor: null }); try { await wait(300, g); } finally { g.me.moving = false; } };
  await made(lost, async () => {
    const got = await trial(E, mover, key, { company, seed: 1 });
    assert.ok(got.left.includes(`loses its ground under way, and nothing closed: ${mover} (nowhere)`), JSON.stringify(got.left));
  });
});

// A screen of its own, with what console.error said on it.
async function screen(list, seed, job, lost, options) {
  const errors = [], say = console.error;
  console.error = (...a) => errors.push(a.map(x => x?.stack?.split('\n')[0] || String(x)).join(' '));
  const S = await stage(E, list, seed, 0.5, lost, options);
  try { await run(20000, () => S.rt.inspect.cast.every(o => o.idle)); await job(S, S.rt.inspect); }
  finally { let done = false; S.rt.destroy().then(() => { done = true; }); await run(5000, () => done); console.error = say; }
  return errors;
}

test('it ends just the same what it does of its own accord', async () => {
  let read = 0;
  const errors = await screen([mover, 'duck'], 'own accord', async (S, { all, cast }) => {
    const me = all[mover];
    S.rt.commands.run(me, async g => {
      me.idle = true;                                          // (as while it lives its own life: engine/acts.js, aliveLoop)
      const spot = spotOn('mid', 0.9), base = spot.ledge;
      await travelTo(spot, g, 'walk');
      read = base.geom().x1;
    });
    await run(5000, () => me.moving);
    await run(200);
    S.removeWindow('mid');
    await run(8000, () => me.anchor && !me.moving);
    assert.ok(cast.includes(me), 'still on screen');
    assert.equal(baseOf(me.anchor).id, 'floor');
  });
  assert.deepEqual([errors, read], [[], 0]);
});

test('left to themselves, nobody loses the ground under way while every window stays', async () => {
  const lost = [];
  for (const seed of [1, 2]) {
    const list = ['duck', 'cupid', 'santa', 'hamster', 'glyph', 'bit'];
    const errors = await screen(list, `alone ${seed}`, () => run(3 * 60000),
      (me, spot) => { if (me.moving && spot?.ledge?.kind !== 'top') lost.push(`${me.design.id} (${spot?.ledge?.id})`); }, { alive: true });   // (a friend's head goes when they walk off)
    assert.deepEqual(errors, []);
  }
  assert.deepEqual(lost, []);
});

test('whoever sits on a head is in the hand at once when picked up, and comes down before anything else it does', async () => {
  for (const how of ['picked', 'clicked']) {
    const errors = await screen(['duck', mover], `on a head ${how}`, async (S, { all }) => {
      const me = all[mover], host = all.duck;
      S.rt.commands.run(me, async g => { arrive(me, { ledge: topLedge(host, 0), dx: 0, rest: 'stand' }); await wait(60000, g); });
      await run(500);
      assert.equal(me.anchor.ledge.kind, 'top');
      if (how === 'clicked') {
        let from = null;
        S.rt.commands.run(me, async () => { from = me.anchor?.ledge.kind; });
        await run(8000, () => from);
        assert.ok(from && from !== 'top', `it begins on ${from}`);
      } else {
        const x = (me.bbox.l + me.bbox.r) / 2, y = (me.bbox.t + me.bbox.b) / 2;
        S.input({ type: 'down', x, y, pointerId: 1 });
        S.input({ type: 'move', x: x + 20, y, pointerId: 1, pressed: true });
        await run(100);
        assert.equal(me.held, true);
        S.input({ type: 'up', x: x + 20, y, pointerId: 1 });
        await run(8000, () => me.idle);
      }
    });
    assert.deepEqual(errors, []);
  }
});

test('a bird flies off again when its perch is gone just as it lands', async () => {
  const { birdVisit } = await import('../engine/abilities/birds.js');
  const { clockNow } = await import('../engine/clock.js');
  const errors = await screen(['duck'], 'bird', async (S, { all, props }) => {
    let at = { x: 300, y: 300 };
    const t0 = clockNow(), bird = birdVisit(all.duck, () => at, { stay: 5000 });
    bird.drawFront(t0);
    bird.drawFront(t0 + 1075);
    const { x, y } = bird;
    at = null;
    bird.drawFront(t0 + 1080);
    assert.ok(Math.hypot(bird.x - x, bird.y - y) < 10, 'it stays on its way');
    for (const t of [1100, 1500, 2100]) bird.drawFront(t0 + t);     // (1100 ms: to the millisecond when it has landed)
    assert.deepEqual([bird.gone, props.has(bird)], [true, false]);
  });
  assert.deepEqual(errors, []);
});

test('one that is up in the air for something flies on when the window it comes back to closes, and falls to what is under it when interrupted', async () => {
  const { takeWing, flyAt } = await import('../engine/abilities/wingflight.js');
  for (const closes of [true, false]) {
    let there = false;
    const errors = await screen(['cupid', 'duck'], `up ${closes}`, async (S, { all }) => {
      const me = all.cupid;
      S.rt.commands.run(me, async g => { takeWing(me); await flyAt(g, () => ({ x: 800, y: 200 }), 2000); there = true; await wait(60000, g); });
      await run(1000);
      if (closes) S.removeWindow('mid');
      await run(1500);
      assert.deepEqual([there, me.moving], [true, true]);
      if (closes) return;
      const { x, y } = me;
      S.rt.commands.run(me, async () => {});
      await run(100);
      assert.ok(Math.abs(me.x - x) < 20 && me.y > y && me.y < y + 60, `it is on its way down from ${x},${y}: ${me.x},${me.y}`);
      let before = me.y, most = 0, frames = 0;
      while (!me.anchor && frames++ < 300) { await run(16); most = Math.max(most, Math.abs(me.y - before)); before = me.y; }
      assert.ok(me.anchor && !('back' in me.anchor), 'and comes down on something');
      assert.ok(most < 40, `without a jump: at most ${most} px from one frame to the next`);
    });
    assert.deepEqual(errors, []);
  }
});

test('nobody\'s own way of hopping minds that the place it hops to goes away', async () => {
  const { hopTo } = await import('../engine/travel.js');
  const hoppers = E.ids.filter(id => E.ability(E.designs[id].moves?.hop)?.hop);
  assert.ok(hoppers.includes('octopus') && hoppers.length > 5, `${hoppers}`);
  for (const id of hoppers) {
    const errors = await screen([id, 'duck'], `hop ${id}`, async (S, { all, cast }) => {
      const me = all[id];
      for (const [dx, dy] of [[90, -120], [-90, 110], [80, 0]]) {
        for (const ms of [0, 60, 150, 300, 600, 1000]) {
          let gone = false, over = false;
          const x = me.x + dx, y = me.y + dy;
          S.rt.commands.run(me, async g => {
            me.moving = true;
            try { await hopTo(() => (gone ? null : { x, y }), g); } finally { me.moving = false; }
            over = true;
          });
          await run(40 + ms);
          gone = true;
          await run(9000, () => over && me.idle);
          assert.ok(over && cast.includes(me), `${id} by ${dx}, ${dy}, gone after ${ms} ms`);
        }
      }
    });
    assert.deepEqual(errors, [], id);
  }
});


// (A page can take a line away in the very moment somebody plans how to get there: the place is there for the first few
// looks and gone at the next, within one step. The trip ends then, whether it was cut short or gave up itself.)
test('the place it is going to can go away at any look, whichever way it goes', async () => {
  const own = new Map(), wrong = [];
  for (const id of E.ids) for (const way of E.catalog.ownTravel(E.designs[id])) if (E.ability(way)?.travel && !own.has(way)) own.set(way, id);
  assert.ok(own.size > 20, `${own.size} own ways`);
  const trips = [...Object.keys(WAYS).map(way => [way === 'undefined' ? undefined : way, mover]), ...[...own].map(([way, id]) => [way, id])];
  for (const [way, id] of trips) {
    let set = 0;
    const errors = await screen([id, mover === id ? 'duck' : mover], `looks ${way}`, async (S, { all, cast }) => {
      const me = all[id], still = () => me.idle && me.anchor && !me.moving;
      for (let looks = 1; looks <= 8; looks++) {
        for (const goal of ['left', 'right']) {
          const spot = spotOn(goal, 0.5), { ledge } = spot;
          let left = looks;
          S.rt.commands.run(me, async g => {
            const at = me.anchor;
            set++;
            me.pose.sit = false;                               // (getting up first would use up the looks)
            if (!way) me.anchor = null;                        // (with no ground of its own there's no route by hops: it picks a longer way)
            await travelTo({ ...spot, ledge: { ...ledge, geom: () => (left-- > 0 ? ledge.geom() : null) } }, g, way);
            me.anchor ??= at;                                  // (it never set off)
          });
          await run(60);
          await run(20000, still);
          if (!still() || !cast.includes(me)) { wrong.push(`${id}, ${way}, to ${goal}, gone after ${looks} looks: ${cast.includes(me) ? 'never still again' : 'taken off'}`); return; }
        }
      }
    });
    if (!set) wrong.push(`${id}, ${way}: no trip at all`);
    wrong.push(...errors.map(e => `${id}, ${way}: ${e}`));
  }
  assert.deepEqual(wrong, []);
});

// A way of its own on which it can't be seen for a while: in pieces, in the dye, in a drive, under the ground.
for (const [id, way] of [['almost', 'transfer'], ['blue-jackal', 'dyevat'], ['floppy', 'driveslot'], ['heinzel', 'capdive']]) {
  test(`${way}: out of sight, it shows again and falls as soon as the window it goes to closes`, async () => {
    const { clockNow } = await import('../engine/clock.js');
    const go = async (S, me) => {
      const spot = spotOn('left', 0.5);
      S.rt.commands.run(me, g => travelTo(spot, g, way));
      await run(9000, () => me.alpha === 0);
      return spot.ledge;
    };
    let long = 0;
    const whole = await screen([id, 'duck'], way, async (S, { all }) => {
      await go(S, all[id]);
      const t0 = clockNow();
      await run(20000, () => all[id].alpha > 0);
      long = clockNow() - t0;
    });
    assert.deepEqual([whole, long > 200], [[], true], `${long} ms out of sight`);
    for (const part of [0.05, 0.35, 0.65, 0.85]) {
      const errors = await screen([id, 'duck'], way, async (S, { all, cast, props }) => {
        const me = all[id], before = new Set(props);
        const ledge = await go(S, me);
        await run(long * part);
        assert.equal(me.alpha, 0);
        S.removeWindow('left');
        await run(2000, () => !ledge.geom());                   // (the runtime looks at the windows now and then)
        const t0 = clockNow();
        await run(20000, () => me.dest?.ledge !== ledge);
        assert.ok(clockNow() - t0 <= 100, `${part} of the way there it goes on for ${clockNow() - t0} ms`);
        await run(9000, () => me.anchor && me.idle);
        assert.deepEqual([cast.includes(me), me.alpha, !!me.anchor, [...props].filter(p => !before.has(p)).map(p => p.kind)], [true, 1, true, []]);
      });
      assert.deepEqual(errors, []);
    }
  });
}
