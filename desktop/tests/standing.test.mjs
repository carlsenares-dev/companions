// Where companions stand on a desktop: the real runtime on a pretend clock, with made-up worlds as
// the host sends them (system/mod.rs) and a canvas that draws nothing.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';

const nothing = () => {}, gradient = () => ({ addColorStop: nothing });
const context = new Proxy({ canvas: {}, createLinearGradient: gradient, createRadialGradient: gradient,
  measureText: () => ({ width: 0 }), getImageData: () => ({ data: [] }) },
  { get: (known, name) => known[name] ?? nothing, set: () => true });
const canvas = () => ({ style: {}, width: 0, height: 0, getContext: () => context });
globalThis.document = { createElement: canvas, addEventListener: nothing };
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;
// The same throws of the dice every time.
let seed = 1;
Math.random = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };

const { createRuntime } = await import('../../runtime/index.js');
const { chooseSpot, sleep, spawnBabies } = await import('../../engine/acts.js');
const { arrive, baseOf, travelTo } = await import('../../engine/travel.js');
const { discoverLedges, surfaceBelow, FLOOR } = await import('../../engine/world.js');
const design = id => JSON.parse(readFileSync(new URL(`../../companions/${id}/design.json`, import.meta.url), 'utf8'));

const SIZE = 3;            // the app's default (app/store.js)
const MENU_BAR = 33;
const SCREEN = { width: 1512, height: 982 };
const BOTTOM = SCREEN.height - 2;
/// A screen with a 33-pixel menu bar and these windows, front first: [left, top, right, bottom].
function world(...windows) {
  return {
    viewport: { ...SCREEN, dpr: 2 }, ceiling: MENU_BAR, floor: { x1: 0, x2: SCREEN.width, y: BOTTOM, z: 9, weight: 0.4 },
    surfaces: windows.map(([l, t, r], i) => ({ id: `win:${i}:top`, ownerId: `win:${i}`, kind: 'edge', x1: l + 4, x2: r - 4, y: t, weight: 2 })),
    occluders: windows.map(([l, t, r, b], i) => ({ id: `win:${i}`, z: 8 - i, l, t, r, b })),
  };
}
const FULL_SCREEN = world([0, MENU_BAR, SCREEN.width, SCREEN.height]);
/// The same with widgets on the desktop behind the windows, by their cards ({ id: [left, top, right, bottom] }), as the host
/// tells them (system/widgets.rs): `room` for one with another one close above it.
const withWidgets = (w, cards, room = {}) => ({ ...w,
  surfaces: [...w.surfaces, ...Object.entries(cards).map(([id, [l, t, r]]) => ({ id: `widget:${id}:top`, ownerId: `widget:${id}`, kind: 'edge', x1: l + 12, x2: r - 12, y: t, weight: 2,
    ...(id in room && { room: room[id] }) }))],
  occluders: [...w.occluders, ...Object.entries(cards).map(([id, [l, t, r, b]]) => ({ id: `widget:${id}`, z: 1, l, t, r, b }))],
});
/// The same with a Dock along the bottom, or down the left side, which full screen takes away.
const DOCK = 70;
const docked = (w, side = 'bottom') => ({ ...w, floor: { ...w.floor, ...(side === 'left' ? { x1: DOCK } : { y: BOTTOM - DOCK }) } });

/// The runtime with these companions in a world, taken down when the test ends.
async function desktop(t, companions, first) {
  seed = 1;
  let now = 0, frame = null, send = null, current = first;
  const watchers = new Set();
  const rt = await createRuntime({
    canvas: canvas(), designs: Object.fromEntries(companions.map(id => [id, design(id)])),
    world: { snapshot: () => current, subscribe(f) { watchers.add(f); return () => watchers.delete(f); } },
    input: { subscribe(f) { send = f; return nothing; } }, storage: { getItem: () => null, setItem: nothing },
    clock: { now: () => now, requestFrame(f) { frame = f; return 1; }, cancelFrame() { frame = null; } },
    options: { companions, size: SIZE },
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
const STEAMING = 20;             // how high the steam over the cup of coffee goes, its pixels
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
  for (const me of d.cast) {
    const tall = (me.design.id === 'coffee' ? STEAMING : rows(me)) * SIZE, takes = y => { d.show(world([0, y, SCREEN.width, 900])); return chooses(me).has('win:0:top'); };
    assert.equal(takes(MENU_BAR + tall), true, `${me.design.id}: its head right below the menu bar`);
    assert.equal(takes(MENU_BAR + tall - 1), false, `${me.design.id}: a pixel of it under the menu bar`);
  }
});

test('when full screen starts, whoever stood on a window falls to the bottom edge and stays in sight', async t => {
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
    const last = new Map(d.cast.map(me => [me, me.y])), landed = new Map();
    await d.until(() => {
      for (const me of d.cast) {
        // On its way down, never up to the window's new top, and never a jump across the screen.
        assert.ok(me.y >= 300 - 20 * SIZE, `${me.design.id} at ${me.y}`);
        assert.ok(Math.abs(me.y - last.get(me)) < 120, `${me.design.id} from ${last.get(me)} to ${me.y}`);
        last.set(me, me.y);
        if (!landed.has(me) && standsOn(me)) landed.set(me, [standsOn(me), me.y]);
      }
      return landed.size === d.cast.length;
    }, 15000);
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

test('let go above an icon, wherever on a full desktop it is, they land on it, and fall when the icons are hidden', async t => {
  // Icons as macOS lays them out, from the upper right corner down, column by column; the first two columns full of screenshots.
  const ICON = 64, WIDE = 90, pictures = Array.from({ length: 70 }, (_, i) => ({ id: i, x: 1430 - 110 * Math.floor(i / 8), y: 60 + 110 * (i % 8) }));
  const icons = { surfaces: pictures.map(({ id, x, y }) => ({ id: `desktop:icon${id}:top`, ownerId: 'desktop', kind: 'edge', x1: x - WIDE / 2, x2: x + WIDE / 2, y: y + 6, weight: 8 / 70, app: 'com.apple.finder' })),
    occluders: [{ id: 'desktop', z: 0, l: 0, t: 0, r: 0, b: 0 }] };
  const desk = (w, shown = true) => (shown ? { ...w, surfaces: [...w.surfaces, ...icons.surfaces], occluders: [...w.occluders, ...icons.occluders] } : w);
  const d = await desktop(t, ['bit'], desk(world()));
  const [me] = d.cast, tall = rows(me) * SIZE;
  await d.run(500);
  // At the right side, in the middle and among the last of them: above it, on its top, and with its top across the body.
  for (const { id, x, y } of [1, 7, 12, 33, 68].map(i => pictures[i])) for (const below of [-30, 0, tall - 5]) {
    d.show(desk(world()));
    assert.equal(await drop(d, me, x, y + 6 + below), `desktop:icon${id}:top`, `icon ${id}, feet ${below} px below its top`);
    // They are hidden again: it falls from there.
    d.show(desk(world(), false));
    await d.run(66);
    assert.ok(me.moving && me.y < BOTTOM, 'falling');
    assert.ok(await d.until(() => standsOn(me) === 'floor', 15000));
  }
  // With all of it in front of the picture: past that one, onto the next below.
  d.show(desk(world()));
  assert.equal(await drop(d, me, pictures[2].x, pictures[2].y + ICON), 'desktop:icon3:top');
  // A widget lies over an icon: nobody lands on what it hides.
  const { x, y } = pictures[12];
  d.show(withWidgets(desk(world()), { a: [x - 100, y - 10, x + 64, y + 154] }));
  assert.equal(await drop(d, me, x, y - 14), 'widget:a:top');
  assert.equal(chooses(me).has('desktop:icon12:top'), false);
});

// One at a time: a card is so narrow that nobody else goes there while one is on it.
for (const id of ['bit', 'snowman']) {
  test(`a widget on the desktop is a place like a window's top, behind the windows (${id})`, async t => {
    const TOP = 400, card = (x, y) => [x, y, x + 164, y + 164], shown = withWidgets(world(), { a: card(618, TOP) });
    const d = await desktop(t, [id], shown);
    const [me] = d.cast, tall = rows(me) * SIZE;
    await d.run(500);
    for (const below of [-150, -20, 0, 5, tall - 1]) assert.equal(await drop(d, me, 700, TOP + below), 'widget:a:top', `feet ${below} px below its top`);
    assert.equal(me.y, TOP);
    // Somebody drags the widget away: whoever is on it goes along.
    const x = me.x;
    for (let k = 1; k <= 10; k++) {
      d.show(withWidgets(world(), { a: card(618 + 20 * k, TOP + 10 * k) }));
      await d.run(33);
      assert.deepEqual([Math.round(me.x - x), me.y], [20 * k, TOP + 10 * k]);
    }
    assert.equal(standsOn(me), 'widget:a:top');
    // It is taken off the desktop.
    d.show(world());
    await d.run(66);
    assert.ok(me.moving && me.y < TOP + 200, 'falling from where it was');
    assert.ok(await d.until(() => standsOn(me) === 'floor', 15000));

    // Below its top or beside it: down to the floor.
    d.show(shown);
    assert.equal(await drop(d, me, 700, TOP + tall + 5), 'floor', 'all of it below the top');
    assert.equal(await drop(d, me, 850, TOP - 5), 'floor', 'beside the widget');
    assert.ok(chooses(me).has('widget:a:top'), 'from there it goes up by itself');
    // A window in front of it: past it, and on the window's top as ever.
    d.show(withWidgets(world([400, TOP - 100, 1100, 780]), { a: card(618, TOP) }));
    assert.equal(await drop(d, me, 700, TOP - 5), 'floor', 'in front of the window that hides it');
    assert.equal(chooses(me).has('widget:a:top'), false);
    assert.equal(await drop(d, me, 700, TOP - 120), 'win:0:top');
  });

  test(`two widgets, one below the other: only who fits between them goes there (${id})`, async t => {
    const d = await desktop(t, [id], world());
    const [me] = d.cast, needs = (rows(me) + 2) * SIZE;
    await d.run(500);
    for (const [room, fits] of [[needs, true], [needs - 1, false]]) {
      d.show(withWidgets(world(), { a: [618, 300, 782, 464], b: [618, 464 + room, 782, 628 + room] }, { b: room }));
      assert.equal(chooses(me).has('widget:b:top'), fits, `${room} px of room`);
      assert.equal(await drop(d, me, 700, 464 + room), fits ? 'widget:b:top' : 'floor', 'let go there');
    }
  });
}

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
    // Put down by whatever comes next while it is in the air, too.
    d.show(sliver(10));
    Object.assign(me, { anchor: null, x: 700, y: TOP });
    d.runtime.commands.run(me, async () => {});
    await d.run(100);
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
  /// From this frame on it comes down from where it is to the floor. (Some hop off first, in an arc that
  /// is drawn on top of that: me.jump.)
  const comesDown = async (me, what, shown = FULL_SCREEN) => {
    const from = me.y - me.jump;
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
