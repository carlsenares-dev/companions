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
const { arrive, baseOf, fallDown, hopTo, travelTo, walkOn } = await import('../../engine/travel.js');
const { discoverLedges, surfaceBelow, surfacesNow, visibleOn, FLOOR } = await import('../../engine/world.js');
const { fits, highest, SIZES } = await import('../../engine/companion.js');
const { wait } = await import('../../engine/core.js');
const { ability } = await import('../../engine/abilities.js');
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
/// The same with widgets on the desktop behind the windows, by their cards ({ id: [left, top, right, bottom] }), as the host
/// tells them (system/widgets.rs): `room` for one with another one close above it.
const withWidgets = (w, cards, room = {}) => ({ ...w,
  surfaces: [...w.surfaces, ...Object.entries(cards).map(([id, [l, t, r]]) => ({ id: `widget:${id}:top`, ownerId: `widget:${id}`, kind: 'edge', x1: l + 12, x2: r - 12, y: t, weight: 2,
    ...(id in room && { room: room[id] }) }))],
  occluders: [...w.occluders, ...Object.entries(cards).map(([id, [l, t, r, b]]) => ({ id: `widget:${id}`, z: 0, l, t, r, b }))],
});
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

test('a window is covered and then goes away: whoever stood on it lands, and doesn\'t set off again because of where it was before', async t => {
  const covered = world([400, 280, 1100, 780], [300, 200, 1200, 900]), d = await desktop(t, ['bit'], world([400, 280, 1100, 780])), [me] = d.cast;
  covered.occluders[1].z = 9;                              // (the larger one is in front)
  await d.run(100);
  seat(me, 700);
  d.runtime.commands.run(me, g => wait(4000, g));          // (in the middle of something, so that it stays for now)
  await d.run(66);
  d.show(covered);
  assert.equal(await d.until(() => me.lost, 1500), true, 'it knows that nobody sees it there');
  assert.equal(standsOn(me), 'win:0:top');
  d.show(JSON.parse(JSON.stringify(world([1000, 500, 1400, 900])).replaceAll('win:0', 'win:2')));      // (another window, so there is somewhere to go)
  assert.equal(await d.until(() => me.y >= BOTTOM - 1, 5000), true, 'it fell to the floor');
  const { x } = me;
  await d.run(1500);
  assert.deepEqual([me.x, standsOn(me)], [x, 'floor'], 'it stays where it landed: that place is a good one');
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
  // A widget right above an icon hides nobody who stands on that and takes none of their presses; a window in front of both does.
  const { x, y } = pictures[12], widget = { a: [x - 100, y - 164, x + 64, y] }, lying = w => ({ ...withWidgets(desk(w), widget), layered: true });
  let regions = [];
  d.runtime.on('hitRegions', list => { regions = list; });
  d.show(lying(world()));
  assert.equal(await drop(d, me, x, y - 14), 'desktop:icon12:top');
  await d.run(100);
  assert.deepEqual(me.behind, []);
  assert.ok(regions[0].parts.length > 0 && regions[0].parts.every(part => !part.exact), JSON.stringify(regions));
  d.show(lying(world([x - 300, y - 200, x + 100, y + 100])));
  await d.run(100);
  assert.deepEqual([standsOn(me), me.behind, regions], ['desktop:icon12:top', ['win:0'], []]);
  // Nobody new comes down on it behind that window.
  assert.notEqual(await drop(d, me, x, y - 14), 'desktop:icon12:top');
});

/// A window with a bar near its bottom (`by hand`: text right above it) and a card in it with little room above, as the host
/// tells them (system/spots.rs): `byHand` while the person may put somebody where they cover something.
function withLines(byHand = true) {
  const w = world([200, 200, 1300, 900]);
  const line = (id, x1, x2, y, more) => ({ id: `win:0:${id}:top`, ownerId: 'win:0', kind: 'edge', x1, x2, y, sit: false, app: 'app', ...more });
  return { ...w, byHand, surfaces: [...w.surfaces, line('edge2', 700, 1200, 500, { weight: 1, room: 20 }),
    ...(byHand ? [line('edge1', 204, 1296, 800, { weight: 0, room: 0, byHand: true })] : [])] };
}

test('a line they cover something on: whoever is put there stays, and nobody goes there on their own', async t => {
  const d = await desktop(t, ['bit', 'clawd'], withLines());
  const [me, other] = d.cast, tall = rows(me) * SIZE;
  await d.run(500);
  // Dropped on it, a little above it, with it across the body, and from further up in the window: it falls there.
  for (const below of [0, -40, 5, tall - 1]) assert.equal(await drop(d, me, 600, 800 + below), 'win:0:edge1:top', `feet ${below} px below it`);
  assert.equal(await drop(d, me, 600, 600), 'win:0:edge1:top');
  // It stays there: nothing sends it away because there is no room for it.
  await d.run(3000);
  assert.deepEqual([standsOn(me), me.y, me.lost ?? false], ['win:0:edge1:top', 800, false]);
  // The card has too little room for it: by hand it stands there, too.
  assert.equal(await drop(d, me, 900, 495), 'win:0:edge2:top');
  await d.run(3000);
  assert.equal(standsOn(me), 'win:0:edge2:top');
  // Nobody chooses either of them, and nothing falls on them without a hand.
  assert.deepEqual([...chooses(other, 200)].sort(), ['floor', 'win:0:top']);
  assert.deepEqual(discoverLedges().map(l => l.id), ['win:0:top', 'win:0:edge2:top', 'floor']);
  assert.deepEqual(surfacesNow().surfaces.map(l => l.id), ['win:0:top', 'win:0:edge2:top'], 'nor does snow lie there');
  assert.equal(surfaceBelow(600, 700).ledge, FLOOR);
  // Away from there it is like any other: it doesn't fit there any more.
  seat(me, 600);
  assert.deepEqual([...chooses(me, 200)].sort(), ['floor', 'win:0:top']);
  assert.equal(fits(me, discoverLedges().find(l => l.id === 'win:0:edge2:top')), false);
});

test('a line that is only a guess takes only who is let go right at it', async t => {
  const guess = withLines();
  guess.surfaces.push({ ...guess.surfaces.at(-1), id: 'win:0:near1:top', y: 600, near: 8 });
  const d = await desktop(t, ['bit'], guess), [me] = d.cast;
  await d.run(500);
  for (const off of [0, -5, 5, -8, 8]) assert.equal(await drop(d, me, 500, 600 + off), 'win:0:near1:top', `feet ${off} px below it`);
  await d.run(3000);
  assert.deepEqual([standsOn(me), me.y], ['win:0:near1:top', 600], 'it stays there');
  // From further away it falls past, on the next line that is there for sure.
  for (const off of [-9, -60, 9]) assert.equal(await drop(d, me, 500, 600 + off), 'win:0:edge1:top', `feet ${off} px below it`);
});

/// The same window with a line in it that is by hand only from now on, or not any more: something may lie over it, nobody
/// knows yet (system/covered.rs).
const doubted = (byHand, more = {}) => ({ ...withLines(false), byHand: true, surfaces: [...withLines(false).surfaces,
  { id: 'win:0:edge3:top', ownerId: 'win:0', kind: 'edge', x1: 204, x2: 1296, y: 700, sit: false, app: 'app', weight: byHand ? 0 : 1, room: 150, ...(byHand && { byHand }), ...more }] });

test('whoever is on its way to a line that is by hand only from now on gets there, and nobody else sets out for it', async t => {
  const d = await desktop(t, ['bit', 'clawd'], doubted(false)), [me, other] = d.cast;
  await d.run(500);
  const line = () => discoverLedges({ byHand: true }).find(l => l.id === 'win:0:edge3:top');
  for (const way of ['hop', 'jetpack', 'parachute', 'wormhole', 'hook', 'skywindows']) for (const wait of [200, 700]) {
    d.show(doubted(false));
    seat(me, 400);
    await d.run(66);
    d.runtime.commands.run(me, async g => { await travelTo({ ledge: line(), dx: 500, rest: 'stand' }, g, way); });
    await d.run(wait);
    assert.ok(me.moving, `${way}: under way after ${wait} ms`);
    d.show(doubted(true));
    assert.ok(!chooses(other, 200).has('win:0:edge3:top'));
    assert.ok(await d.until(() => !me.moving, 20000));
    assert.equal(standsOn(me), 'win:0:edge3:top', `${way}, ${wait} ms on its way`);
    await d.run(1000);
    assert.equal(standsOn(me), 'win:0:edge3:top', `${way}: and stays`);
  }
});

test('who walks along a line that is by hand only from now on stops where it is, and is no guest there once it is free again', async t => {
  const d = await desktop(t, ['bit'], doubted(false)), [me] = d.cast;
  await d.run(500);
  const line = discoverLedges().find(l => l.id === 'win:0:edge3:top');
  arrive(me, { ledge: line, dx: 100, rest: 'stand' });
  d.runtime.commands.run(me, async g => { await travelTo({ ledge: line, dx: 900, rest: 'stand' }, g, 'walk'); });
  await d.run(1500);
  assert.ok(me.moving);
  d.show(doubted(true));
  await d.run(66);
  const at = me.x;
  d.runtime.commands.run(me, async g => { await wait(500, g); });
  await d.run(300);
  assert.equal(standsOn(me), 'win:0:edge3:top');
  assert.ok(Math.abs(me.x - at) < 20, `${at} -> ${me.x}`);
  // Free again: anybody may choose it, and it is no line it was put on.
  d.show(doubted(false));
  assert.ok(chooses(me, 200).has('win:0:edge3:top'));
  assert.equal(await drop(d, me, 900, 695), 'win:0:edge3:top');
  assert.deepEqual([line.byHand, me.put], [false, null]);
});

test('a line comes back that nobody knows yet is free: who is let go there is on it at once, and stays once it is', async t => {
  const d = await desktop(t, ['bit'], doubted(true)), [me] = d.cast;
  await d.run(500);
  for (const off of [0, -30]) {
    // The page scrolled, and its lines are told again.
    d.show({ ...withLines(false), byHand: true });
    await d.run(300);
    d.show(doubted(true));
    assert.equal(await drop(d, me, 700, 700 + off), 'win:0:edge3:top', `feet ${off} px below it`);
    d.show(doubted(false));
    await d.run(3000);
    assert.deepEqual([standsOn(me), me.y], ['win:0:edge3:top', 700]);
  }
});

test('it leaves a line it was put on by itself after a while, and falls when the line goes away', async t => {
  const d = await desktop(t, ['bit'], withLines()), [me] = d.cast;
  await d.run(500);
  assert.equal(await drop(d, me, 600, 795), 'win:0:edge1:top');
  // (Somebody works at the computer, far from it: when nobody does, it takes a nap where it is.)
  let next = null;
  for (let i = 0; i < 60 && !next; i++) {
    d.input({ type: 'move', x: 20 + i % 2, y: 60 });
    await d.run(10000, () => { if (standsOn(me) !== 'win:0:edge1:top') next ??= standsOn(me); });
  }
  assert.ok(['floor', 'win:0:top'].includes(next), `it goes somewhere else within ten minutes: ${next}`);
  assert.equal(await drop(d, me, 600, 795), 'win:0:edge1:top');
  const gone = withLines();
  gone.surfaces.pop();
  d.show(gone);
  await d.run(66);
  assert.ok(me.moving, 'falling');
  assert.ok(await d.until(() => standsOn(me) === 'floor', 15000));
});

test('one that is interrupted while it walks along the line it was put on stops where it is', async t => {
  const d = await desktop(t, ['bit'], withLines()), [me] = d.cast;
  await d.run(500);
  assert.equal(await drop(d, me, 500, 795), 'win:0:edge1:top');
  const { ledge } = me.anchor, walk = { goal: g => travelTo({ ledge, dx: 1100 - ledge.geom().x1, rest: 'stand' }, g, 'walk'), none: async g => { me.anchor = null; me.moving = true; await walkOn(ledge, 1100, g); } };
  for (const [what, way] of Object.entries(walk)) {
    const from = me.x;
    d.runtime.commands.run(me, way);
    assert.ok(await d.until(() => me.x > from + 60, 20000), 'it walks');
    let x = me.x;
    d.runtime.commands.run(me, async () => {});
    await d.run(330, () => { assert.ok(Math.abs(me.x - x) <= 12 && me.y === 800, `${what}: from ${x} to ${me.x}, ${me.y} in a frame`); x = me.x; });
    assert.equal(standsOn(me), 'win:0:edge1:top', what);
  }
});

// The same window somewhere else, with everything in it.
const movedBy = (w, dx, dy) => ({ ...w, surfaces: w.surfaces.map(l => ({ ...l, x1: l.x1 + dx, x2: l.x2 + dx, y: l.y + dy })), occluders: w.occluders.map(o => ({ ...o, l: o.l + dx, r: o.r + dx, t: o.t + dy, b: o.b + dy })) });
test('whoever was put on a line goes with its window when that is dragged: at rest, on its way along the line, and in the middle of the fall onto it', async t => {
  const d = await desktop(t, ['bit'], withLines()), [me] = d.cast, LINE = 'win:0:edge1:top';
  await d.run(500);
  // (Dragged to the right and down, or up: 9 px a frame.)
  const drag = async (frames, dy, each) => { for (let i = 1; i <= frames; i++) { const w = movedBy(withLines(), 9 * i, dy * i); d.show(w); await d.run(33); each?.(w.surfaces.at(-1)); } };
  assert.equal(await drop(d, me, 600, 795), LINE);
  d.runtime.commands.run(me, g => wait(60000, g));               // (it doesn't set off by itself meanwhile)
  await d.run(100);
  const dx = me.x - 204;
  await drag(20, -4, line => assert.deepEqual([standsOn(me), me.x - line.x1, me.y], [LINE, dx, line.y]));
  d.show(withLines());
  assert.equal(await drop(d, me, 500, 795), LINE);
  const { ledge } = me.anchor;
  d.runtime.commands.run(me, g => travelTo({ ledge, dx: 700, rest: 'stand' }, g, 'walk'));
  assert.ok(await d.until(() => me.x > 560, 20000), 'it walks');
  await drag(20, 3, line => assert.equal(me.y, line.y));
  assert.ok(await d.until(() => standsOn(me) === LINE, 40000) && Math.abs(me.x - ledge.geom().x1 - 700) < 2, `it arrives where it was going: ${me.x - ledge.geom().x1}`);
  // Let go of high above it: the line comes along under it, or is gone before it is there.
  for (const closes of [false, true]) {
    d.show(withLines());
    await d.run(100);
    me.put = null;
    me.held = true; me.anchor = null; Object.assign(me, { x: 600, y: 560 });
    d.runtime.commands.run(me, g => fallDown(g, { dropped: true, byHand: true }), { snap: false });
    assert.ok(await d.until(() => me.y > 600, 3000), 'it falls');
    if (closes) { const w = withLines(); w.surfaces.pop(); d.show(w); } else await drag(8, -3);
    assert.ok(await d.until(() => standsOn(me), 15000));
    assert.equal(standsOn(me), closes ? 'floor' : LINE);
  }
});

test('one that is small enough for the room above such a line stays on it all the same when it does something else', async t => {
  const w = withLines(), d = await desktop(t, ['bit'], { ...w, surfaces: w.surfaces.map(l => (l.byHand ? { ...l, room: 400 } : l)) }), [me] = d.cast;
  await d.run(500);
  assert.equal(await drop(d, me, 600, 795), 'win:0:edge1:top');
  const { ledge } = me.anchor;
  d.runtime.commands.run(me, g => travelTo({ ledge, dx: 900, rest: 'stand' }, g, 'walk'));
  assert.ok(await d.until(() => me.x > 660, 20000), 'it walks');
  d.runtime.commands.run(me, async () => {});
  await d.run(330, () => assert.equal(me.y, 800));
  assert.equal(standsOn(me), 'win:0:edge1:top');
});

// A text above a line covers another part of it: the host tells the line in other pieces, and some of them go by other names.
test('who is on a line that is told in other pieces stays there, standing or walking', async t => {
  const pieces = (...list) => { const w = withLines(); w.surfaces.pop(); w.surfaces.push(...list.map(([name, x1, x2, free]) => ({ ...withLines().surfaces.at(-1), id: `win:0:${name}:top`, x1, x2, ...(free && { byHand: undefined, weight: 1, room: 200 }) }))); return w; };
  const right = pieces(['edge1', 204, 700, true], ['edge1+496', 700, 1296]), middle = pieces(['edge1', 1000, 1296, true], ['edge1+0', 204, 1000]), whole = pieces(['edge1+0', 204, 1296]);
  const d = await desktop(t, ['bit'], right), [me] = d.cast;
  await d.run(500);
  const at = async (w, name, x) => {
    d.show(w);
    await d.run(1500, () => assert.ok(me.x === x && me.y === 800, `${name}: at ${me.x}, ${me.y}`));
    assert.deepEqual([standsOn(me), me.lost ?? false], [`win:0:${name}:top`, false]);
  };
  assert.equal(await drop(d, me, 900, 795), 'win:0:edge1+496:top');
  const { x } = me;
  d.runtime.commands.run(me, g => wait(60000, g));               // (it doesn't set off by itself meanwhile)
  for (const [w, name] of [[middle, 'edge1+0'], [right, 'edge1+496'], [whole, 'edge1+0'], [right, 'edge1+496']]) await at(w, name, x);
  // On its way along the line: it goes on.
  const { ledge } = me.anchor;
  d.runtime.commands.run(me, g => travelTo({ ledge, dx: 1200 - ledge.geom().x1, rest: 'stand' }, g, 'walk'));
  assert.ok(await d.until(() => me.x > x + 60, 20000), 'it walks');
  d.show(whole);
  assert.ok(await d.until(() => { assert.equal(me.y, 800); return standsOn(me); }, 20000));
  assert.deepEqual([standsOn(me), me.x], ['win:0:edge1+0:top', 1200]);
  // One that has less of it than where it stands, and one at another height: it falls.
  for (const next of [pieces(['edge1+0', 204, 600]), (() => { const w = pieces(['edge1+9', 204, 1296]); w.surfaces.at(-1).y = 810; return w; })()]) {
    d.show(whole);
    assert.equal(await drop(d, me, 900, 795), 'win:0:edge1+0:top');
    d.show(next);
    await d.run(66);
    assert.ok(me.moving, 'falling');
    assert.ok(await d.until(() => standsOn(me), 15000));
  }
});

// A player's bar: what is free of it begins where the song's title ends, and the host tells it by where it begins (stretch_id in
// system/spots.rs).
test('whoever stands, sits or sleeps on the free part of a line stays where they are when that part gets shorter or longer', async t => {
  const bar = x1 => { const w = withLines(false); w.surfaces.push({ id: `win:0:edge1+${x1 - 204}:top`, ownerId: 'win:0', kind: 'edge', x1, x2: 1296, y: 800, weight: 1, room: 200 }); return w; };
  const ways = { stand: async () => {}, sit: async () => {}, sleep: g => sleep(g, () => false, { bed: false }) };
  const d = await desktop(t, ['bit'], bar(500)), [me] = d.cast;
  for (const [rest, way] of Object.entries(ways)) {
    d.show(bar(500));
    await d.run(500);
    const ledge = discoverLedges().find(l => l.id === 'win:0:edge1+296:top');
    arrive(me, { ledge, dx: 400, rest: rest === 'sit' ? 'sit' : 'stand' });
    d.runtime.commands.run(me, async g => { await way(g); await wait(60000, g); });
    await d.run(3000);
    assert.equal(me.x, 900, rest);
    for (const x1 of [640, 420, 700]) {
      d.show(bar(x1));
      await d.run(1500, () => assert.ok(me.x === 900 && me.y === 800, `${rest}, free from ${x1}: at ${me.x}, ${me.y}`));
      assert.equal(standsOn(me), `win:0:edge1+${x1 - 204}:top`, rest);
    }
  }
  // On the way there: it arrives where it was going, or falls when that isn't free any more.
  for (const [x1, arrives] of [[640, true], [420, true], [1000, false]]) {
    d.show(bar(500));
    await d.run(500);
    seat(me, 700);
    await d.run(33);
    const ledge = discoverLedges().find(l => l.id === 'win:0:edge1+296:top');
    d.runtime.commands.run(me, async g => { await travelTo({ ledge, dx: 400, rest: 'stand' }, g, 'hop'); await wait(60000, g); });
    assert.ok(await d.until(() => me.moving && me.y > 400, 20000), 'it is on its way');
    d.show(bar(x1));
    assert.ok(await d.until(() => standsOn(me), 20000));
    assert.equal(standsOn(me) === `win:0:edge1+${x1 - 204}:top` && me.x === 900, arrives, `free from ${x1}: on ${standsOn(me)} at ${me.x}`);
  }
  // The same when its window was dragged first, while it was on its way.
  d.show(bar(500));
  await d.run(500);
  seat(me, 700);
  await d.run(33);
  const ledge = discoverLedges().find(l => l.id === 'win:0:edge1+296:top');
  d.runtime.commands.run(me, async g => { await travelTo({ ledge, dx: 400, rest: 'stand' }, g, 'hop'); await wait(60000, g); });
  assert.ok(await d.until(() => me.moving && me.y > 230, 20000), 'it is on its way');
  for (let i = 1; i <= 6; i++) { d.show(movedBy(bar(500), 12 * i, 5 * i)); await d.run(33); }
  assert.ok(me.moving, 'still on its way');
  d.show(movedBy(bar(640), 72, 30));
  assert.ok(await d.until(() => standsOn(me), 20000));
  assert.deepEqual([standsOn(me), me.x, me.y], ['win:0:edge1+436:top', 972, 830]);
});

// (A text in it that gets longer or shorter makes its free part begin elsewhere, and by that it is named.)
const freeFrom = x1 => { const w = withLines(false); w.surfaces.push({ id: `win:0:edge1+${x1 - 204}:top`, ownerId: 'win:0', kind: 'edge', x1, x2: 1296, y: 800, weight: 1, room: 200 }); return w; };
test('a line gets another name in the middle of a move that has the old one: it goes on, and nobody is lost', async t => {
  for (const after of [66, 200, 380, 600]) {
    const d = await desktop(t, ['leprechaun'], freeFrom(500)), [me] = d.cast;
    await d.run(500);
    seat(me, 604);
    await d.run(200);
    const ledge = discoverLedges().find(l => l.id === 'win:0:edge1+296:top');
    d.runtime.commands.run(me, async g => { await travelTo({ ledge, dx: 400, rest: 'stand' }, g, 'rainbowslide'); await wait(60000, g); });
    await d.run(after);
    d.show(freeFrom(640));
    assert.ok(await d.until(() => { assert.ok(Number.isFinite(me.x) && Number.isFinite(me.y), `renamed after ${after} ms: at ${me.x}, ${me.y}`); return standsOn(me); }, 20000));
    assert.deepEqual([standsOn(me), me.x, me.y], ['win:0:edge1+436:top', 900, 800], `on its way, renamed after ${after} ms`);
    await d.runtime.destroy();
  }
  // (It goes on a little when it lets go: as far as on a line that keeps its name.)
  for (const after of [600, 1500, 2600, 4200]) {
    const at = [];
    for (const ends of [[500, 500, 500], [640, 420, 700]]) {
      const d = await desktop(t, ['clock'], freeFrom(500)), [me] = d.cast;
      await d.run(500);
      arrive(me, { ledge: discoverLedges().find(l => l.id === 'win:0:edge1+296:top'), dx: 400, rest: 'stand' });
      await d.run(200);
      d.runtime.commands.run(me, async g => { Object.assign(me, { idle: true, atIt: g.n }); await ability('windup').idle(g); await wait(60000, g); });   // (as in its own life)
      await d.run(after);
      for (const x1 of ends) { d.show(freeFrom(x1)); await d.run(700); }
      await d.run(9000);
      assert.deepEqual([d.cast.includes(me), standsOn(me), me.y], [true, `win:0:edge1+${ends[2] - 204}:top`, 800], `winding itself up, renamed after ${after} ms`);
      at.push(me.x);
      await d.runtime.destroy();
    }
    assert.ok(Math.abs(at[0] - at[1]) < 1, `winding itself up, renamed after ${after} ms: at ${at}`);
  }
  // Put by hand on a line where it covers something, it goes on about there, too.
  const byHand = x1 => { const w = freeFrom(x1); Object.assign(w.surfaces.at(-1), { byHand: true, room: 0 }); return { ...w, byHand: true }; };
  const d = await desktop(t, ['clock'], byHand(500)), [me] = d.cast;
  await d.run(500);
  await drop(d, me, 900, 795);
  let ended = false;
  d.runtime.commands.run(me, async g => { await ability('windup').idle(g); ended = true; await wait(60000, g); });
  assert.ok(await d.until(() => me.moving, 20000), 'it runs about');
  d.show(byHand(640));
  assert.ok(await d.until(() => { assert.equal(me.y, 800); return ended; }, 20000));
  assert.equal(standsOn(me), 'win:0:edge1+436:top');
});

test('a line that a person drops one on gets another name while it falls there: it lands on it and stays', async t => {
  const named = x1 => { const w = withLines(); Object.assign(w.surfaces.at(-1), { id: `win:0:edge1+${x1 - 204}:top`, x1 }); return w; };
  const d = await desktop(t, ['bit'], named(500)), [me] = d.cast;
  await d.run(500);
  for (const x1 of [640, 420, 700]) {
    d.show(named(500));
    await letGo(d, me, 900, 700);
    assert.ok(await d.until(() => me.fall, 2000), 'it falls');
    await d.run(66);
    d.show(named(x1));
    assert.ok(await d.until(() => standsOn(me), 15000));
    await d.run(3000);
    assert.deepEqual([standsOn(me), me.y, me.lost ?? false], [`win:0:edge1+${x1 - 204}:top`, 800, false], `free from ${x1}`);
  }
  // Another such line that comes in between is not the one it was dropped on.
  d.show(named(500));
  await letGo(d, me, 900, 600);
  assert.ok(await d.until(() => me.fall, 2000), 'it falls');
  const two = named(500), its = two.surfaces.at(-1);
  two.surfaces.push({ ...its, id: 'win:0:edge7:top', y: 770, room: 200 });
  d.show(two);
  assert.ok(await d.until(() => standsOn(me), 15000));
  assert.equal(standsOn(me), its.id);
});

test('a line gets another name while somebody walks along it: the walk goes on, and ends there when its goal is gone', async t => {
  const id = x1 => `win:0:edge1+${x1 - 204}:top`, shorter = (w, x2) => { w.surfaces.at(-1).x2 = x2; return w; };
  const d = await desktop(t, ['bit'], freeFrom(500)), [me] = d.cast;
  // To another window, so far along this one first, whose window is dragged meanwhile.
  await d.run(500);
  const ledge = discoverLedges().find(l => l.id === id(500)), goal = discoverLedges().find(l => l.id === 'win:0:top');
  arrive(me, { ledge, dx: 300, rest: 'stand' });
  let there = false;
  d.runtime.commands.run(me, async g => { Object.assign(me, { moving: true, anchor: null, dest: { ledge: goal, dx: 400, rest: 'stand' } }); await walkOn(ledge, 1200, g); there = true; await wait(60000, g); });
  await d.run(330);
  let by = 0, last = me.x;
  const looks = async (n, make) => {
    for (let k = 0; k < n && !there; k++) {
      d.show(movedBy(make(), by, 0));
      await d.run(33);
      assert.ok(me.y === 800 && me.x - by >= last - 1 && me.x - by < last + 15, `from ${last} to ${me.x - by}, ${me.y}`);
      last = me.x - by;
      if (by < 72) by += 12;
    }
  };
  await looks(8, () => freeFrom(500));
  assert.ok(!there && me.along, 'it still walks');
  await looks(1, () => freeFrom(640));
  assert.equal(me.along.pieceAt(me.x).id, id(640));
  await looks(400, () => freeFrom(640));
  assert.ok(there && Math.abs(me.x - 1272) < 1, `it gets to ${me.x}`);
  // Its goal is gone: it stands there, also when its move puts it in its place as it ends. With another name, and with the same.
  for (const x1 of [640, 500]) {
    d.show(freeFrom(500));
    await d.run(500);
    const on = discoverLedges().find(l => l.id === id(500));
    arrive(me, { ledge: on, dx: 300, rest: 'stand' });
    d.runtime.commands.run(me, async g => {
      try { await travelTo({ ledge: on, dx: 700, rest: 'stand' }, g, 'walk'); } finally { const q = on.geom(); if (q && me.anchor) me.anchor = { ...me.anchor, dx: me.x - q.x1 }; }
    });
    assert.ok(await d.until(() => me.x > 860, 20000), 'it walks');
    const { x } = me;
    d.show(shorter(freeFrom(x1), 1150));
    await d.run(100, () => assert.ok(Math.abs(me.x - x) < 15 && me.y === 800 && !me.fall, `from ${x} to ${me.x}, ${me.y}`));
    assert.equal(standsOn(me), id(x1));
  }
});

test('once it does nothing with it any more, it is on the line by the name that has now, like everybody else', async t => {
  const d = await desktop(t, ['bit'], freeFrom(500), { alive: false }), [me] = d.cast, line = () => discoverLedges().find(l => l.kind === 'edge' && l.id.includes('edge1'));
  await d.run(500);
  arrive(me, { ledge: line(), dx: 400, rest: 'stand' });
  assert.ok(await d.until(() => me.idle, 20000), 'at rest');
  d.show(freeFrom(640));
  await d.run(66);
  assert.deepEqual([me.anchor.ledge === line(), me.x], [true, 900], 'at rest');
  d.runtime.commands.run(me, g => wait(2000, g));
  await d.run(66);
  d.show(freeFrom(420));
  await d.run(66);
  assert.deepEqual([me.anchor.ledge === line(), me.x], [false, 900], 'in the middle of something');
  d.runtime.commands.run(me, g => wait(2000, g));
  await d.run(66);
  assert.deepEqual([me.anchor.ledge === line(), me.x], [true, 900], 'as the next thing begins');
});

test('a line of another window at the same height, or one that a person only could put them on, doesn\'t take over from one that is gone', async t => {
  for (const instead of [{ ownerId: 'win:1', room: 20 }, { byHand: true, room: 0 }]) {
    const d = await desktop(t, ['bit'], freeFrom(500)), [me] = d.cast;
    await d.run(500);
    seat(me, 700);
    await d.run(33);
    const ledge = discoverLedges().find(l => l.id === 'win:0:edge1+296:top');
    d.runtime.commands.run(me, async g => { await travelTo({ ledge, dx: 400, rest: 'stand' }, g, 'hop'); await wait(60000, g); });
    assert.ok(await d.until(() => me.moving && me.y - me.jump > 400, 20000), 'it is on its way');
    const next = freeFrom(640);
    Object.assign(next.surfaces.at(-1), instead);
    d.show(next);
    assert.ok(await d.until(() => standsOn(me), 20000));
    assert.equal(standsOn(me), 'floor');
    await d.runtime.destroy();
  }
});

test('a line that keeps its name gets much shorter at once: whoever is on what is left of it, or on the way there, stays where it is', async t => {
  const line = (x1, x2) => { const w = withLines(false); w.surfaces.push({ id: 'win:0:bar:top', ownerId: 'win:0', kind: 'edge', x1, x2, y: 800, weight: 1, room: 200 }); return w; };
  const d = await desktop(t, ['bit'], line(300, 1296)), [me] = d.cast;
  for (const goes of [false, true]) {
    d.show(line(300, 1296));
    await d.run(500);
    const ledge = discoverLedges().find(l => l.id === 'win:0:bar:top');
    if (goes) seat(me, 700); else arrive(me, { ledge, dx: 700, rest: 'stand' });
    d.runtime.commands.run(me, async g => { if (goes) await travelTo({ ledge, dx: 700, rest: 'stand' }, g, 'hop'); await wait(60000, g); });
    if (goes) assert.ok(await d.until(() => me.moving && me.y - me.jump > 400, 20000), 'it is on its way'); else await d.run(100);
    d.show(line(900, 1200));
    await d.run(3000, () => assert.ok(goes || (me.x === 1000 && me.y === 800), `at ${me.x}, ${me.y}`));
    assert.deepEqual([standsOn(me), me.x], ['win:0:bar:top', 1000], goes ? 'on the way' : 'standing');
  }
});

// (A text further right gets longer: the part before it keeps its name, and what is left behind it is told as another.)
test('a line keeps its name and is told as two: whoever is on the other part, or on the way there, stays on that', async t => {
  const line = (...parts) => { const w = withLines(false); w.surfaces.push(...parts.map(([x1, x2, more]) => ({ id: `win:0:edge1+${x1 - 204}:top`, ownerId: 'win:0', kind: 'edge', x1, x2, y: 800, weight: 1, room: 200, ...more }))); return w; };
  const text = { byHand: true, weight: 0, room: 0 }, whole = line([204, 1296]);
  const ways = { rests: g => wait(60000, g), sleeps: async g => { await sleep(g, () => false, { bed: false }); await wait(60000, g); }, 'is put there': null, 'is on the way': null };
  for (const more of [{}, text]) for (const [how, way] of Object.entries(ways)) {
    if (how === 'is on the way' && more === text) continue;                                  // (nobody goes where it covers something)
    const d = await desktop(t, ['bit'], how === 'is put there' ? { ...line([204, 1296, text]), byHand: true } : whole), [me] = d.cast, parted = { ...line([204, 700], [700, 1296, more]), byHand: more === text };
    await d.run(500);
    const ledge = discoverLedges({ byHand: true }).find(l => l.id === 'win:0:edge1+0:top');
    if (how === 'is put there') { await drop(d, me, 1000, 795); d.runtime.commands.run(me, ways.rests); }
    else if (way) { arrive(me, { ledge, dx: 796, rest: 'stand' }); d.runtime.commands.run(me, way); }
    else { seat(me, 800); d.runtime.commands.run(me, async g => { await travelTo({ ledge, dx: 796, rest: 'stand' }, g, 'hop'); await wait(60000, g); }); assert.ok(await d.until(() => me.moving && me.y - me.jump > 400, 20000)); }
    if (way || how === 'is put there') await d.run(3000);
    const { gen, sleeping } = me;
    d.show(parted);
    await d.run(how === 'is on the way' ? 3000 : 1500, () => assert.ok(how === 'is on the way' || (me.x === 1000 && me.y === 800), `${how}: at ${me.x}, ${me.y}`));
    if (how === 'is put there') assert.equal(me.lost ?? false, false, 'it may stay there');
    assert.deepEqual([standsOn(me), me.x, me.gen, me.sleeping], ['win:0:edge1+496:top', 1000, gen, sleeping], `${how}, ${more === text ? 'text' : 'free'}`);
    await d.runtime.destroy();
  }
});

test('one is in the middle of something on a line that gets another name twice: a walk begun in between goes on, and one asleep where the line ends now falls', async t => {
  const d = await desktop(t, ['bit', 'clawd'], freeFrom(500), { alive: false }), [me, other] = d.cast;
  await d.run(500);
  const ledge = discoverLedges().find(l => l.id === 'win:0:edge1+296:top');
  arrive(me, { ledge, dx: 300, rest: 'stand' });
  arrive(other, { ledge, dx: 60, rest: 'stand' });
  let ended = null;
  d.runtime.commands.run(other, async g => { await sleep(g, () => false, { bed: false }); await wait(60000, g); });
  assert.ok(await d.until(() => other.sleeping, 20000));
  d.runtime.commands.run(me, async g => { await wait(1000, g); me.moving = true; await walkOn(ledge, 1150, g); me.moving = false; ended = me.x; await wait(60000, g); });
  await d.run(500);
  d.show(freeFrom(640));
  await d.run(100);
  assert.ok(other.fall || other.y > 800, 'there is nothing under it any more');
  assert.ok(await d.until(() => me.x > 850, 20000), 'it walks');
  let last = me.x;
  d.show(freeFrom(500));
  assert.ok(await d.until(() => { assert.ok(Math.abs(me.x - last) < 15 && me.y === 800, `from ${last} to ${me.x}, ${me.y}`); last = me.x; return ended !== null; }, 20000));
  assert.equal(ended, 1150);
});

// (Many moves count with the size they began with, and put it back as they go: a small jump, a long way over.)
test('the size is changed in the middle of a move: from the next picture on everybody has the new one, and keeps it', async t => {
  for (const [id, way] of Object.entries({
    clock: async (me, g) => { for (let k = 0; k < 8; k++) await hopTo(() => ({ x: 400 + 30 * k, y: BOTTOM }), g); await wait(3000, g); },
    bit: async (me, g) => { for (let k = 0; k < 8; k++) await hopTo(() => ({ x: 400 + 30 * k, y: BOTTOM }), g); await wait(3000, g); },
    unicorn: (me, g) => travelTo({ ledge: discoverLedges().find(l => l.id === 'win:0:top'), dx: 600, rest: 'stand' }, g, 'hop'),
    clawd: async (me, g) => { await sleep(g, () => false, { bed: false }); await wait(3000, g); },
  })) for (const size of [SIZE + 2, SIZE - 1]) {
    const d = await desktop(t, [id], world([200, 500, 1300, 900]), { alive: false }), [me] = d.cast;
    await d.run(500);
    seat(me, 400);
    d.runtime.commands.run(me, g => way(me, g));
    assert.ok(await d.until(() => me.jump > 5 || me.y < BOTTOM - 40 || me.sleeping, 20000), `${id} is in the middle of it`);
    d.runtime.setOptions({ size });
    const drawn = [];
    d.runtime.on('draw', () => drawn.push(me.s));
    await d.run(6000);
    assert.deepEqual([...new Set(drawn)], [size], `${id}, from ${SIZE} to ${size}`);
    await d.runtime.destroy();
  }
});

test('one that gets a new drawing stays on the line it was put on, also when it walks along it', async t => {
  const d = await desktop(t, ['bit'], withLines());
  await d.run(500);
  for (const walks of [false, true]) {
    const [me] = d.cast;
    assert.equal(await drop(d, me, 500, 795), 'win:0:edge1:top');
    const { ledge } = me.anchor;
    if (walks) d.runtime.commands.run(me, g => travelTo({ ledge, dx: 1100 - ledge.geom().x1, rest: 'stand' }, g, 'walk'));
    if (walks) assert.ok(await d.until(() => me.x > 560, 20000), 'it walks');
    await d.runtime.replaceDesign('bit', design('bit'));
    const [now] = d.cast;
    assert.notEqual(now, me);
    await d.run(3000);
    assert.deepEqual([standsOn(now), now.y, now.lost ?? false], ['win:0:edge1:top', 800, false], walks ? 'walking' : 'standing');
  }
});

test('without the switch they fall past what they have no room on, as ever', async t => {
  const d = await desktop(t, ['bit'], withLines(false)), [me] = d.cast;
  await d.run(500);
  assert.equal(await drop(d, me, 900, 495), 'floor');
  assert.equal(await drop(d, me, 600, 795), 'floor');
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
    // (There is room for one on it: the other one is out of the way.)
    for (const other of d.cast) if (other !== me) await drop(d, other, 300, BOTTOM - 2);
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
    assert.equal(me.wornForNow, null);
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

test('the app and its pages know the same sizes', async () => {
  const { env } = await import('../../engine/core.js'), { DEFAULT_SIZE } = await import('../app/store.js');
  const rust = readFileSync(new URL('../src-tauri/src/overlay/mod.rs', import.meta.url), 'utf8'), constant = name => rust.match(new RegExp(`^const ${name}: .+ = (.+);$`, 'm'))[1];
  assert.equal(Number(constant('APP_SIZE')), DEFAULT_SIZE);
  assert.deepEqual(constant('SIZES').split('..=').map(Number), [env.MIN_S, env.MAX_S]);
  assert.deepEqual(JSON.parse(constant('OWN_SIZES').replaceAll('.0', '')), Object.keys(SIZES).map(Number).sort((a, b) => a - b));
});
