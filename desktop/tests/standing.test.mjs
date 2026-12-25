// Where companions stand on a desktop: the real runtime on a pretend clock, with made-up worlds as
// the host sends them (system/mod.rs) and a canvas that draws nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const nothing = () => {}, gradient = () => ({ addColorStop: nothing });
const context = new Proxy({ canvas: {}, createLinearGradient: gradient, createRadialGradient: gradient,
  measureText: () => ({ width: 0 }), getImageData: () => ({ data: [] }) },
  { get: (known, name) => known[name] ?? nothing, set: () => true });
const canvas = () => ({ style: {}, width: 0, height: 0, getContext: () => context, addEventListener: nothing });
globalThis.document = { createElement: canvas, addEventListener: nothing };
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;
// The same throws of the dice every time.
let seed = 1;
Math.random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

const { createRuntime } = await import('../../runtime/index.js');
const { chooseSpot, sleep, spawnBabies } = await import('../../engine/acts.js');
const { arrive, baseOf, travelTo } = await import('../../engine/travel.js');
const { discoverLedges, surfaceBelow, visibleOn, FLOOR } = await import('../../engine/world.js');
const { highest } = await import('../../engine/companion.js');
const design = id => JSON.parse(readFileSync(new URL(`../../companions/${id}/design.json`, import.meta.url), 'utf8'));

const SIZE = 3;            // the app's default (app/store.js)
const MENU_BAR = 33;
const SCREEN = { width: 1512, height: 982 };
const BOTTOM = SCREEN.height;
/// A screen with a 33-pixel menu bar and these windows, front first: [left, top, right, bottom].
function world(...windows) {
  return {
    viewport: { ...SCREEN, dpr: 2 }, ceiling: MENU_BAR, floor: { x1: 0, x2: SCREEN.width, y: BOTTOM, z: 9, weight: 0.4 },
    surfaces: windows.map(([l, t, r], i) => ({ id: `win:${i}:top`, ownerId: `win:${i}`, kind: 'edge', x1: l + 4, x2: r - 4, y: t, weight: 2 })),
    occluders: windows.map(([l, t, r, b], i) => ({ id: `win:${i}`, z: 8 - i, l, t, r, b })),
  };
}
const FULL_SCREEN = world([0, MENU_BAR, SCREEN.width, SCREEN.height]);
/// The same with a Dock along the bottom, or down the left side, which full screen takes away.
const DOCK = 70;
const docked = (w, side = 'bottom') => ({ ...w, floor: { ...w.floor, ...(side === 'left' ? { x1: DOCK } : { y: BOTTOM - DOCK }) } });

/// The runtime with these companions in a world, taken down when the test ends.
async function desktop(t, companions, first, options = {}) {
  seed = 1;
  let now = 0, frame = null, send = null, current = first;
  const watchers = new Set();
  const rt = await createRuntime({
    canvas: canvas(), designs: Object.fromEntries(companions.map(id => [id, design(id)])),
    world: { snapshot: () => current, subscribe(f) { watchers.add(f); return () => watchers.delete(f); } },
    input: { subscribe(f) { send = f; return nothing; } }, storage: { getItem: () => null, setItem: nothing },
    clock: { now: () => now, requestFrame(f) { frame = f; return 1; }, cancelFrame() { frame = null; } },
    options: { companions, size: SIZE, ...options },
  });
  rt.start();
  t.after(() => rt.destroy());
  const step = async () => {
    now += 33;
    const draw = frame; frame = null; draw?.();
    await new Promise(done => setImmediate(done));
  };
  return {
    cast: rt.inspect.cast, runtime: rt, input: event => send({ pointerId: 1, ...event }),
    show(next) { current = next; for (const f of watchers) f(); },
    async run(ms, each) { for (const end = now + ms; now < end;) { await step(); each?.(); } },
    /// Runs until `done` says so, at most `ms`; whether it did.
    async until(done, ms) { for (const end = now + ms; now < end;) { await step(); if (done()) return true; } return false; },
  };
}
const standsOn = me => (me.anchor && !me.moving ? baseOf(me.anchor).id : null);
const rows = me => me.shapes.normal.bh + me.shapes.normal.leg;
// How far what is behind it goes over its head as it stands about, its pixels: the steam over the cup of coffee.
const over = ({ design: { body: { cycle, variants, behind = [] } } }) => Math.max(0, ...(cycle?.variants ?? ['']).flatMap(name => variants?.[name]?.behind ?? behind).map(([, row]) => -row));
/// Puts them on the front window's top at x, as if they had just come there.
const seat = (me, x, rest = 'stand') => {
  const ledge = discoverLedges().find(l => l.id === 'win:0:top');
  arrive(me, { ledge, dx: x - ledge.geom().x1, rest });
};
const chooses = (me, times = 60) => new Set(Array.from({ length: times }, () => chooseSpot(me)).filter(Boolean).map(s => baseOf(s).id));

test('nobody chooses a place where their body would reach above the ceiling', async t => {
  const d = await desktop(t, ['bit', 'qubit', 'snowman', 'terminal', 'coffee'], FULL_SCREEN);
  const chosen = () => new Set(d.cast.flatMap(me => [...chooses(me)]));
  await d.run(100);
  assert.deepEqual([...chosen()], ['floor'], 'right under the menu bar');
  // Without a menu bar, on the screen's first row.
  d.show({ ...world([0, 0, SCREEN.width, SCREEN.height]), ceiling: 0 });
  assert.deepEqual([...chosen()], ['floor'], 'at the top of the screen');
  // An ordinary window.
  d.show(world([400, 280, 1100, 780]));
  assert.deepEqual([...chosen()].sort(), ['floor', 'win:0:top']);
  // Just enough room for the shorter ones, a pixel at a time.
  assert.deepEqual(d.cast.filter(over).map(me => me.design.id), ['coffee']);
  for (const me of d.cast) {
    const tall = (rows(me) + over(me)) * SIZE, takes = y => { d.show(world([0, y, SCREEN.width, 900])); return chooses(me).has('win:0:top'); };
    assert.equal(takes(MENU_BAR + tall), true, `${me.design.id}: its head right below the menu bar`);
    assert.equal(takes(MENU_BAR + tall - 1), false, `${me.design.id}: a pixel of it under the menu bar`);
  }
});

test('when full screen starts, whoever stood on a window goes up with it as far as all of it shows, and falls to the bottom edge', async t => {
  const before = docked(world([200, 300, 1300, 800]));
  const d = await desktop(t, ['bit', 'snowman', 'clawd'], before);
  for (const asleep of [false, true]) {
    d.show(before);
    await d.run(100);
    d.cast.forEach((me, i) => {
      seat(me, 400 + 300 * i);
      d.runtime.commands.run(me, asleep ? g => sleep(g, () => false, { bed: false }) : async () => {});
    });
    await d.run(asleep ? 6000 : 66);
    assert.deepEqual(d.cast.map(standsOn), Array(3).fill('win:0:top'));
    assert.deepEqual(d.cast.map(me => me.sleeping), Array(3).fill(asleep));
    assert.equal(d.cast[2].outfit.head, asleep ? 'nightcap' : 'none');
    d.show(FULL_SCREEN);
    const last = new Map(d.cast.map(me => [me, me.y])), up = new Map(last), landed = new Map();
    await d.until(() => {
      for (const me of d.cast) {
        // Never up to the window's new top, and never a jump across the screen.
        // (But for the little leap from under a parachute.)
        assert.ok(me.y >= highest(me) - 3, `${me.design.id} at ${me.y}`);
        up.set(me, Math.min(up.get(me), me.y));
        assert.ok(Math.abs(me.y - last.get(me)) < 120, `${me.design.id} from ${last.get(me)} to ${me.y}`);
        last.set(me, me.y);
        if (!landed.has(me) && standsOn(me)) landed.set(me, [standsOn(me), me.y]);
      }
      return landed.size === d.cast.length;
    }, 30000);
    for (const me of d.cast) assert.ok(up.get(me) < highest(me) + 1, `${me.design.id} was as high as ${up.get(me)}, not ${highest(me)}`);
    assert.deepEqual(d.cast.map(me => landed.get(me)), Array(3).fill(['floor', BOTTOM]));
    assert.deepEqual(d.cast.map(me => [me.sleeping, me.outfit.head]), Array(3).fill([false, 'none']), 'awake, and the nightcap is off');
  }
});

test('when the window goes away (the settings window closed), whoever stood on it falls', async t => {
  const d = await desktop(t, ['bit'], world([236, 200, 1276, 955]));
  const [me] = d.cast;
  await d.run(100);
  seat(me, 700, 'sit');
  await d.run(33);
  d.show(world());
  await d.run(66);
  assert.ok(me.moving && me.y < 400, 'falling from where it sat, not already at the bottom');
  assert.ok(await d.until(() => standsOn(me) === 'floor', 15000));
});

test('without a bar down there the very edge of the screen is the floor: they choose it, stand on it to the last pixel, and stay', async t => {
  const d = await desktop(t, ['bit', 'clawd', 'dino'], world(), { gatherings: 'never' });      // (nobody is asked to make room for a game on the way)
  await d.run(100);
  for (const [i, me] of d.cast.entries()) {
    assert.deepEqual([...chooses(me)], ['floor'], me.design.id);
    let there = false;
    d.runtime.commands.run(me, async g => { await travelTo({ ledge: FLOOR, dx: 300 + 400 * i, rest: 'stand' }, g); there = standsOn(me) === 'floor'; });
    assert.ok(await d.until(() => there, 90000), `${me.design.id} gets there`);
  }
  d.cast.forEach((me, i) => { arrive(me, { ledge: FLOOR, dx: 300 + 400 * i, rest: 'stand' }); d.runtime.setCompanion(me.design.id, { activity: 'still' }); });
  await d.run(2500, () => { for (const me of d.cast) assert.deepEqual([me.y, !!me.lost, visibleOn(FLOOR, me.x, me.y, me.s)], [SCREEN.height, false, true], me.design.id); });
});

/// Drags it there and lets go with its feet at (x, feet).
async function letGo(d, me, x, feet) {
  const y = feet - rows(me) * SIZE;                       // held by its top
  d.runtime.commands.hold(me.design.id, { x: x - 200, y: y - 50, pointerId: 1 });
  for (let k = 1; k <= 10; k++) { d.input({ type: 'move', x: x - 200 + 20 * k, y: y - 50 + 5 * k }); await d.run(33); }
  await d.run(100);
  assert.equal(Math.round(me.y), feet, 'held where the test wants it');
  d.input({ type: 'up', x, y });
}
/// The same; the surface it comes to rest on.
async function drop(d, me, x, feet) {
  await letGo(d, me, x, feet);
  assert.ok(await d.until(() => standsOn(me), 15000), 'it comes to rest');
  return standsOn(me);
}

test('let go on or just above a window\'s top edge, they land on it', async t => {
  const TOP = 280, d = await desktop(t, ['bit', 'snowman'], world([400, TOP, 1100, 780]));
  await d.run(500);
  for (const me of d.cast) {
    const tall = rows(me) * SIZE;
    // Above the edge, on it, and with the edge anywhere across its body.
    for (const below of [-60, -20, -5, 0, 1, 2, 5, 15, tall - 1]) assert.equal(await drop(d, me, 700, TOP + below), 'win:0:top', `${me.design.id}, feet ${below} px below the edge`);
    // Wholly inside the window or beside it: down to the floor, as before.
    assert.equal(await drop(d, me, 700, TOP + tall + 5), 'floor', `${me.design.id}, all of it below the edge`);
    assert.equal(await drop(d, me, 1300, TOP + 5), 'floor', `${me.design.id}, beside the window`);
    // Across an edge it has no room on: not up there.
    d.show(FULL_SCREEN);
    d.runtime.commands.hold(me.design.id, { x: 700, y: MENU_BAR - tall + 10, pointerId: 1 });
    await d.run(100);
    d.input({ type: 'up', x: 700, y: MENU_BAR - tall + 10 });
    assert.ok(await d.until(() => standsOn(me), 15000));
    assert.equal(standsOn(me), 'floor', `${me.design.id}, on a full-screen window's top`);
    d.show(world([400, TOP, 1100, 780]));
  }
});

test('they go up to an ordinary window on their own', async t => {
  const d = await desktop(t, ['bit', 'qubit', 'snowman'], world([400, 280, 1100, 780]));
  const been = new Set();
  // (Somebody works at the computer, far from them: when nobody does, they all take a nap after 45 seconds.)
  for (let i = 0; i < 60 && been.size < 3; i++) {
    d.input({ type: 'move', x: 20 + i % 2, y: 60 });
    await d.run(10000, () => { for (const me of d.cast) if (standsOn(me) === 'win:0:top') been.add(me.design.id); });
  }
  assert.deepEqual([...been].sort(), ['bit', 'qubit', 'snowman'], 'within ten minutes');
});

test('falling past windows doesn\'t look at what covers them', async t => {
  // A pile of windows, all of them above the point it falls from: how often their order is read.
  const pile = world(...Array.from({ length: 40 }, (_, i) => [300 + i, 100 + 5 * i, 1200, 400]));
  let reads = 0;
  pile.occluders = pile.occluders.map(({ z, ...w }) => ({ ...w, get z() { reads++; return z; } }));
  await desktop(t, ['bit'], pile);
  reads = 0;
  assert.equal(surfaceBelow(700, 600).ledge.id, 'floor');
  assert.equal(reads, 0);
  assert.equal(surfaceBelow(700, 150).ledge.id, 'floor', 'the tops below that are behind the windows in front of them');
  assert.ok(reads > 0);
});

test('an edge too short to land on doesn\'t catch them', async t => {
  const TOP = 280, NEEDS = 2 * 9 * SIZE;                   // its margin from both ends
  /// A window with this much of its top edge showing, the way one looks that hangs over the screen's side.
  const sliver = width => world([700 - width / 2 - 4, TOP, 700 + width / 2 + 4, 780]);
  const d = await desktop(t, ['bit', 'snowman'], sliver(10));
  await d.run(500);
  for (const me of d.cast) {
    for (const [width, lands] of [[10, 'floor'], [NEEDS - 1, 'floor'], [NEEDS, 'win:0:top']]) for (const below of [-40, 0, 5]) {
      d.show(sliver(width));
      await letGo(d, me, 700, TOP + below);
      const runs = me.gen;
      assert.ok(await d.until(() => standsOn(me), 15000));
      assert.equal(standsOn(me), lands, `${me.design.id}, ${width} px of edge, feet ${below} px below it`);
      await d.run(200);
      assert.equal(me.gen, runs, 'in one go, without starting over');
      assert.equal(chooses(me).has('win:0:top'), lands === 'win:0:top', 'and it would choose to go there just as little or much');
    }
  }
  // Put down by whatever comes next while it is in the air, too.
  d.show(sliver(10));
  for (const me of d.cast) {
    Object.assign(me, { anchor: null, x: 700, y: TOP });
    d.runtime.commands.run(me, async () => {});
    await d.run(300);
    assert.ok(!standsOn(me) && me.y > TOP, `it falls, and is not there from one moment to the next: ${standsOn(me)}, ${me.y - TOP} px lower`);
    assert.ok(await d.until(() => standsOn(me), 30000));
    assert.equal(standsOn(me), 'floor');
  }
});

test('let go near the floor, they go to whatever is nearest to their feet', async t => {
  // A window low down, its top edge 20 pixels above the floor; also in a world without a ceiling (a web page).
  const TOP = BOTTOM - 20, low = world([400, TOP, 1100, SCREEN.height]), { ceiling, ...page } = low;
  const d = await desktop(t, ['bit', 'snowman'], low);
  await d.run(500);
  for (const shown of [low, page]) for (const me of d.cast) {
    d.show(shown);
    for (const [above, lands] of [[2, 'floor'], [9, 'floor'], [11, 'win:0:top'], [18, 'win:0:top'], [25, 'win:0:top']]) {
      assert.equal(await drop(d, me, 700, BOTTOM - above), lands, `${me.design.id}, feet ${above} px above the floor`);
    }
    assert.equal(await drop(d, me, 700, BOTTOM + 5), 'floor', `${me.design.id}, feet below the floor`);
  }
});

test('on their way when the window goes full screen, they fall from where they are', async t => {
  const TOP = 300, ordinary = world([200, TOP, 1300, 800]);
  const d = await desktop(t, ['bit', 'snowman', 'tux', 'clawd'], ordinary);
  /// From this frame on it comes down from where it is to the floor, or from as high up as all of it shows when it is on that
  /// edge already. (Some hop off first, in an arc that is drawn on top of that: me.jump.)
  const comesDown = async (me, what, shown = FULL_SCREEN) => {
    const from = me.along?.id === 'win:0:top' || me.along?.id === 'win:1:top' ? highest(me) : me.y - me.jump;
    d.show(shown);
    const landed = await d.until(() => {
      assert.ok(me.y >= from - 2 * SIZE, `${me.design.id}, ${what}: up from ${from} to ${me.y}`);
      return standsOn(me) === 'floor';
    }, 20000);
    assert.ok(landed, `${me.design.id}, ${what}: lands on the floor`);
  };
  const spotOn = (id, x) => { const ledge = discoverLedges().find(l => l.id === id); return { ledge, dx: x - ledge.geom().x1, rest: 'stand' }; };
  const start = async (me, from, x) => { d.show(ordinary); arrive(me, spotOn(from, x)); d.runtime.commands.run(me, async () => {}); await d.run(66); };
  for (const me of d.cast) {
    // Just let go, on the way up to the edge.
    d.show(ordinary);
    await letGo(d, me, 700, TOP + 15);
    await d.until(() => me.y < TOP + 15, 200);
    await comesDown(me, 'let go');
    // Up from the floor, each general way.
    for (const how of ['jetpack', 'hook', 'wormhole', 'hop']) {
      await start(me, 'floor', 500);
      d.runtime.commands.run(me, g => travelTo(spotOn('win:0:top', 800), g, how));
      if (how === 'wormhole') await d.run(1500); else assert.ok(await d.until(() => me.y - me.jump < BOTTOM - 150, 8000));
      await comesDown(me, how);
    }
    // Walking along its top.
    await start(me, 'win:0:top', 400);
    d.runtime.commands.run(me, g => travelTo(spotOn('win:0:top', 1100), g, 'walk'));
    assert.ok(await d.until(() => me.x > 480, 8000));
    await comesDown(me, 'walking');
    // Walking along its top to hop down onto a small window in front of it, which stays where it is.
    const small = [900, TOP + 40, 1250, 800];
    d.show(world(small, [200, TOP, 1300, 800]));
    arrive(me, spotOn('win:1:top', 400));
    d.runtime.commands.run(me, g => travelTo(spotOn('win:0:top', 1100), g));
    assert.ok(await d.until(() => me.moving && me.x > 480, 8000));
    assert.deepEqual([me.y, baseOf(me.dest).id], [TOP, 'win:0:top'], `${me.design.id} walks there`);
    await comesDown(me, 'walking to another window', world(small, [0, MENU_BAR, SCREEN.width, SCREEN.height]));
  }
});

test('where there is no room for the nightcap, they sleep without it', async t => {
  const d = await desktop(t, ['clawd'], world([400, 280, 1100, 780])), [me] = d.cast;
  // (None of its own things either: it would finish the one it is at before it sleeps.)
  d.runtime.setCompanion('clawd', { does: { bed: false, ...Object.fromEntries(me.design.moves.idle.map(id => [id, false])) } });
  await d.run(100);
  // Clawd is 5 rows tall, and the cap stands 5 rows up as it goes on: with room for 8, and for 10.
  for (const [room, head] of [[8 * SIZE, 'none'], [10 * SIZE, 'nightcap']]) {
    d.input({ type: 'idle', ms: 0 });
    d.show(world([400, MENU_BAR + room, 1100, 780]));
    seat(me, 700);
    d.runtime.commands.run(me, async () => {});
    await d.run(66);
    // The person has been away for a while: it takes its nap by itself.
    const runs = me.gen;
    d.input({ type: 'idle', ms: 600000 });
    assert.ok(await d.until(() => me.sleeping, 12000), `${room} px below the menu bar: it falls asleep`);
    await d.run(10000);
    assert.deepEqual([me.sleeping, me.outfit.head, standsOn(me), me.gen], [true, head, 'win:0:top', runs], `${room} px below the menu bar`);
    // Up again, with nothing on its head as before.
    me.wakeRequest = true;
    assert.ok(await d.until(() => !me.sleeping, 20000));
    d.input({ type: 'idle', ms: 0 });
    await d.run(3000);
    assert.equal(me.outfit.head, 'none');
    assert.ok(!('restoreHead' in me));
  }
});

test('when the floor jumps (the Dock goes or comes back), whoever is on it falls to it or is lifted onto it', async t => {
  const nothing = world(), d = await desktop(t, ['bit', 'snowman', 'clawd'], docked(nothing));
  const stay = async () => {}, nap = g => sleep(g, () => false, { bed: false });
  const walk = g => travelTo({ ledge: FLOOR, dx: g.me.x + 200 - FLOOR.geom().x1, rest: 'stand' }, g, 'walk');
  for (const [what, action, wait] of [['standing', stay, 66], ['asleep', nap, 6000], ['walking', walk, 700]]) {
    for (const [from, to] of [[docked(nothing), nothing], [nothing, docked(nothing)], [docked(nothing, 'left'), nothing]]) {
      d.show(from);
      await d.run(3000);
      d.cast.forEach((me, i) => {
        arrive(me, { ledge: FLOOR, dx: 300 + 400 * i - FLOOR.geom().x1, rest: 'stand' });
        d.runtime.commands.run(me, action);
      });
      await d.run(wait);
      const last = new Map(d.cast.map(me => [me, { x: me.x, y: me.y }])), landed = new Set();
      d.show(to);
      await d.until(() => {
        for (const me of d.cast) if (!landed.has(me)) {
          const was = last.get(me);
          assert.ok(Math.abs(me.y - was.y) <= 25 && Math.abs(me.x - was.x) <= 12, `${me.design.id}, ${what}: from ${was.x}, ${was.y} to ${me.x}, ${me.y} in a frame`);
          last.set(me, { x: me.x, y: me.y });
          if (standsOn(me) === 'floor' && me.y === to.floor.y) landed.add(me);
        }
        return landed.size === d.cast.length;
      }, 5000);
      assert.equal(landed.size, 3, what);
    }
  }
  // Steps of a few pixels take them along, asleep or not.
  const [me] = d.cast;
  d.show(nothing);
  await d.run(3000);
  d.runtime.commands.run(me, nap);
  await d.run(6000);
  const runs = me.gen;
  for (let up = 0; up <= 60; up += 6) { d.show({ ...nothing, floor: { ...nothing.floor, y: BOTTOM - up } }); await d.run(33); assert.equal(me.y, BOTTOM - up); }
  assert.deepEqual([me.sleeping, me.gen], [true, runs]);
});

test('baby crabs come down too when their window goes full screen', async t => {
  const TOP = 300, d = await desktop(t, ['clawd'], world([200, TOP, 1300, 800])), [me] = d.cast;
  await d.run(100);
  seat(me, 700);
  d.runtime.commands.run(me, spawnBabies);
  await d.run(3000);
  assert.ok(me.babies.length >= 2 && me.babies.every(b => b.c.y === TOP), 'on the window beside their parent');
  d.show(FULL_SCREEN);
  const landed = await d.until(() => {
    for (const { c } of me.babies) assert.ok(c.y > TOP - 15 * SIZE, `up at ${c.y}`);
    return me.babies.every(b => b.c.y === BOTTOM && !b.trip);
  }, 15000);
  assert.ok(landed);
});
