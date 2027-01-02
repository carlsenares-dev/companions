import assert from 'node:assert/strict';
import { test } from 'node:test';
import { live } from './lib/live.mjs';

const width = 1000;
const height = 700;
const floorY = 680;
const rect = (l, t, r, b) => ({ l, t, r, b });
const window = { id: 'one', z: 10, ...rect(180, 240, 820, 540) };
const top = { id: 'top', ownerId: 'one', kind: 'edge', x1: 180, x2: 820, y: 240 };
const line = { id: 'line', ownerId: 'one', kind: 'text', x1: 300, x2: 700, y: 400, room: 100, sit: false, inside: true };
const blocked = { id: 'blocked', ownerId: 'one', kind: 'text', x1: 300, x2: 700, y: 400, sit: false, inside: true };
const overlap = (a, b) =>
  Math.min(a.r, b.r) - Math.max(a.l, b.l) > 1 &&
  Math.min(a.b, b.b) - Math.max(a.t, b.t) > 1;
const seen = me => !me.atHome && me.alpha > 0;
const on = me => me.anchor?.ledge?.id;
const state = me => JSON.stringify([me.x, me.y, me.alpha, me.atHome, !!me.moving, on(me), me.anchor?.rest, me.bbox]);

async function screen(t, { cast = ['bit'], alive = false, ...initial } = {}) {
  const picture = {
    viewport: { width, height, dpr: 1 }, surfaces: [], occluders: [], icons: [], over: [],
    floor: { y: floorY, z: 100 }, layered: true, keepFree: true, ...initial,
  };
  const world = await live(cast, { width, height, size: 2, alive, host: { world: { snapshot: () => ({ ...picture }) } } });
  t.after(() => world.close());
  t.after(() => assert.deepEqual(world.errors, []));
  await world.frame();
  return { world, picture, me: () => world.me(cast[0]) };
}

for (const [description, surface] of [
  ['a line without room', blocked],
  ['a line that becomes by-hand only', line],
]) {
  test(`a body set on ${description} leaves the window's ink`, async t => {
    const { world, picture, me } = await screen(t, { occluders: [window], surfaces: [top, surface] });
    world.place('bit', surface.id, 500);
    await world.frame();
    if (surface === line) picture.surfaces = [top, { ...line, byHand: true }];
    assert.ok(overlap(me().bbox, window), 'placement must start over ink');
    await world.play(7500, 32);
    assert.ok(seen(me()), `there is room on the window top and floor: ${state(me())}`);
    assert.ok(!overlap(me().bbox, window), 'the body left the occupied rectangle');
  });
}

test('a line gives room to its occupant above a rear window until a palette lies over it', async t => {
  const rear = { id: 'rear', z: 5, walkable: false, ...rect(220, 280, 780, 560) };
  const { world, picture, me } = await screen(t, { occluders: [rear, window], surfaces: [top, line] });
  world.place('bit', 'line', 500);
  await world.play(1800, 32);
  assert.equal(on(me()), 'line');
  assert.equal(me().x, 500);
  assert.ok(overlap(me().bbox, rear) && overlap(me().bbox, window));

  const palette = rect(460, 300, 540, 410);
  picture.over = [palette];
  await world.play(4000, 32);
  assert.ok(seen(me()) && !overlap(me().bbox, palette), 'the palette takes precedence over room');
});

test('one line does not give its room to another line in the same window', async t => {
  const second = { ...blocked, id: 'second', y: 380 };
  const { world, me } = await screen(t, { occluders: [window], surfaces: [top, line, second] });
  world.place('bit', 'second', 500);
  await world.frame();
  const room = rect(line.x1, line.y - line.room, line.x2, line.y);
  assert.ok(overlap(me().bbox, room) && overlap(me().bbox, window), 'the other line starts inside the room');
  await world.play(5400, 32);
  assert.ok(seen(me()) && (on(me()) === line.id || !overlap(me().bbox, window)),
    `only the room's own line can use it: ${state(me())}`);
});

test('a seated body leaves ink under the legs when the switch goes on', async t => {
  const ink = { ...window, t: 400 };
  const seat = { ...top, id: 'seat', x1: 400, x2: 640, y: 400, inside: true, at: 'x1' };
  const { world, picture, me } = await screen(t, { cast: ['clawd'], keepFree: false, surfaces: [seat], occluders: [ink] });
  world.place('clawd', 'floor', 420);
  await world.frame();
  const drop = world.pickUp('clawd');
  world.send({ type: 'move', pointerId: 1, x: 420, y: 340 });
  await world.frame();
  drop();
  await world.play(2300, 32);
  assert.ok(on(me()) === 'seat' && me().anchor?.rest === 'sit' && overlap(me().bbox, ink),
    `the landing uses the seat and puts the legs over the window: ${state(me())}`);
  picture.keepFree = true;
  await world.play(5400, 32);
  assert.ok(seen(me()) && !overlap(me().bbox, ink), `stands up or moves to room: ${state(me())}`);
});

for (const name of ['icon', 'widget']) {
  test(`an occupied desktop ${name} exempts only its own surface`, async t => {
    const box = { id: 'item', z: 0, ...rect(260, 440, 740, 670) };
    const own = { id: box.id, ownerId: box.id, kind: 'edge', x1: 300, x2: 700, y: 560 };
    // (Another thing on the desktop, whose owner a host tells of, too, behind every window and with nothing to it: runtime/README.md.)
    const other = { ...own, id: 'other', ownerId: 'desktop', y: 590 }, desktop = { id: 'desktop', z: 0, ...rect(0, 0, 0, 0) };
    const { world, me } = await screen(t, {
      surfaces: [own, other],
      ...(name === 'icon' ? { icons: [box], occluders: [desktop] } : { occluders: [desktop, box] }),
    });
    world.place('bit', 'item', 500);
    await world.play(1600, 32);
    assert.equal(on(me()), 'item');
    assert.ok(overlap(me().bbox, box), 'own surface is exempt');
    world.place('bit', 'other', 500);
    await world.frame();
    assert.ok(overlap(me().bbox, box), 'other surface starts over the item');
    await world.play(4000, 32);
    assert.ok(seen(me()) && (on(me()) === 'item' || !overlap(me().bbox, box)), `no other surface inherits the exemption: ${state(me())}`);
  });
}

test('exactly one pixel of overlap may stay, deeper new ink prompts one move nearby', async t => {
  const { world, picture, me } = await screen(t);
  world.place('bit', 'floor', 500);
  await world.frame();
  const { l, t: upper, r, b } = me().bbox;
  assert.equal(b, floorY);
  picture.icons = [rect(l - 20, floorY - 1, r + 20, floorY + 20)];
  await world.play(1800, 32);
  assert.equal(me().x, 500, `one pixel under the resting body: ${state(me())}`);
  const ink = rect(l - 20, upper - 20, r + 10, b + 20);
  picture.icons = [ink];
  const path = [me().x];
  for (let frame = 0; frame < 125; frame++) {
    await world.frame(32);
    path.push(me().x);
  }
  assert.ok(seen(me()) && !overlap(me().bbox, ink));
  const after = me().x;
  const direction = Math.sign(after - path[0]);
  assert.ok(path.every((x, i) => i === 0 || direction * (x - path[i - 1]) >= -1), 'no reversal on the way out');
  assert.ok(Math.abs(after - 500) <= 100, `moved ${Math.abs(after - 500)} pixels from local ink`);
  for (let frame = 0; frame < 60; frame++) {
    await world.frame(32);
    assert.equal(me().x, after, 'no repeat trip or return to the ink');
  }
});

test('a window dragged across the floor does not start a trip on each step', async t => {
  const { world, picture, me } = await screen(t);
  world.place('bit', 'floor', 500);
  const positions = [];
  for (let step = 0; step <= 20; step++) {
    const x = step * 6;
    const left = 330 + x;
    picture.occluders = [{
      id: 'moving', z: 10, walkable: false, ...rect(left, 570, left + 240, 700),
      look: { at: world.now, x: left, y: 570, w: 240, h: 130 },
    }];
    await world.play(96, 32);
    positions.push(me().x);
  }
  assert.deepEqual([...new Set(positions)], [500], 'continuous drag gives no reason for repeated trips');
  picture.occluders = [{ id: 'moving', z: 10, walkable: false, ...rect(450, 570, 690, 700) }];
  await world.play(5000, 32);
  assert.ok(seen(me()) && !overlap(me().bbox, picture.occluders[0]), `it leaves once the drag stops: ${state(me())}`);
});

test('a picked-up body can cover ink but a real release finds a free place near the drop', async t => {
  const { world, picture, me } = await screen(t);
  world.place('bit', 'floor', 500);
  await world.frame();
  const drop = world.pickUp('bit');
  const ink = rect(470, 460, 570, 700);
  picture.over = [ink];
  await world.play(2400, 32);
  const heldX = me().x;
  assert.ok(seen(me()) && overlap(me().bbox, ink), 'the held body stayed over ink');
  drop();
  let sawFall = false;
  for (let frame = 0; frame < 32; frame++) {
    await world.frame(16);
    sawFall ||= !!me().fall && !!me().bbox && overlap(me().bbox, ink);
  }
  assert.ok(sawFall, 'the falling body crosses the ink before it has to leave');
  await world.play(4500, 32);
  assert.ok(seen(me()) && !overlap(me().bbox, ink), `the body found room after release and fall: ${state(me())}`);
  assert.ok(Math.abs(me().x - heldX) < 160, 'the free place is near the release');
});

test('a Show me nap can cover new ink and leaves afterwards', async t => {
  const { world, picture, me } = await screen(t);
  world.place('bit', 'floor', 500);
  await world.frame();
  const action = world.runtime.showMe.run('bit', 'nap');
  let done = false;
  action.then(() => { done = true; }, () => { done = true; });
  const ink = rect(0, 0, width, height);
  for (let frame = 0; frame < 600 && !done && !me().sleeping; frame++) await world.frame();
  assert.ok(me().sleeping, 'Show me starts the nap before ink arrives');
  picture.over = [ink];
  let asleepOverInk = 0;
  for (let frame = 0; frame < 3750 && !done; frame++) {
    await world.frame(32);
    if (me().sleeping && me().bbox && overlap(me().bbox, ink)) asleepOverInk += 32;
  }
  assert.ok(asleepOverInk >= 750, `the nap continues over ink for ${asleepOverInk} ms`);
  assert.ok(done, 'Show me finishes');
  await action;
  await world.play(5400, 32);
  assert.ok(!seen(me()), 'it leaves when the action is over');
});

for (const [title, key, lead] of [
  ['shared headbunt', 'headbunt', 'cat'],
  ['duel', 'fight.duel', 'clawd'],
]) {
  test(`new ink gives a ${title} time to finish before its participants leave`, async t => {
    const cast = [lead, 'bit'];
    const { world, picture } = await screen(t, { cast });
    const pair = () => cast.map(id => world.me(id));
    const playing = () => pair().every(me => me.running);
    world.place(lead, 'floor', 420);
    world.place('bit', 'floor', 500);
    await world.frame();
    const action = world.runtime.showMe.run(lead, key);
    let done = false;
    action.then(() => { done = true; }, () => { done = true; });
    for (let frame = 0; frame < 800 && !done && !playing(); frame++) await world.frame();
    assert.ok(playing(), `both participants have begun the ${title}`);
    const ink = rect(0, 0, width, height);
    picture.over = [ink];
    let playingOverInk = 0;
    for (let frame = 0; frame < 2500 && !done; frame++) {
      await world.frame(32);
      if (playing() && pair().every(me => seen(me) && me.bbox && overlap(me.bbox, ink))) playingOverInk += 32;
    }
    assert.ok(playingOverInk >= 750, `the ${title} played over ink for ${playingOverInk} ms`);
    assert.ok(done && await action, `the ${title} finished`);
    await world.play(5400, 32);
    assert.ok(pair().every(me => !seen(me)), 'both leave after the action');
  });
}

test('three places show three of ten, with stable visibility as new places open', async t => {
  const cast = ['bit', 'clawd', 'cat', 'dog', 'fox', 'byte', 'terminal', 'chrome', 'robot', 'cursor'];
  const { world, picture } = await screen(t, { cast });
  for (const [i, id] of cast.entries()) {
    assert.ok(world.me(id), `present at start: ${id}, cast ${JSON.stringify(Object.keys(world.runtime.inspect.all))}`);
    world.place(id, 'floor', 50 + 100 * i);
  }
  await world.frame();
  const bodies = cast.map(id => {
    const { l, r } = world.me(id).bbox;
    return r - l;
  }).sort((a, b) => a - b);
  const gap = Math.ceil(bodies[3]) + 12;
  assert.ok(gap < 2 * bodies[0] - 2, `one body per gap: widths ${bodies}, gap ${gap}`);
  const occupyExcept = count => {
    const walls = [];
    for (let i = 0, left = 0; i <= count; i++) {
      const right = i === count ? width : 100 + i * 200;
      walls.push(rect(left, 0, right, height));
      left = right + gap;
    }
    return walls;
  };
  const visible = () => cast.filter(id => seen(world.me(id)));
  picture.over = occupyExcept(0);
  await world.play(5000, 32);
  assert.deepEqual(visible(), []);
  picture.over = occupyExcept(3);
  await world.play(4500, 32);
  const first = visible();
  assert.equal(first.length, 3, `visible: ${first.join(', ')}, body widths ${bodies}, gap ${gap}`);
  for (let i = 0; i < 80; i++) {
    assert.deepEqual(visible(), first, 'the same three remain visible');
    for (const id of first) {
      const me = world.me(id);
      assert.equal(me.alpha, 1, `${id} stays fully present`);
      assert.ok(picture.over.every(box => !overlap(me.bbox, box)), id);
    }
    await world.frame(32);
  }
  picture.over = occupyExcept(4);
  await world.play(4500, 32);
  assert.equal(visible().length, 4);
  assert.ok(first.every(id => visible().includes(id)), 'a new place gives somebody else room');
  picture.over = [];
  await world.play(6000, 32);
  assert.deepEqual(visible(), cast);
});

test('off or absent with icon rectangles has the same life and random draws on every frame', async () => {
  const cast = ['bit', 'clawd', 'cat'];
  const animate = async variant => {
    const picture = {
      viewport: { width, height, dpr: 1 }, floor: { y: floorY, z: 100 }, layered: true,
      surfaces: [top, line], occluders: [window], over: [rect(450, 365, 550, 420)],
    };
    if (variant === false) picture.keepFree = false;
    if (variant !== 'plain') picture.icons = [rect(0, 0, width, height)];
    const world = await live(cast, { size: 2, alive: true, seed: 'same life', host: { world: { snapshot: () => ({ ...picture }) } } });
    const random = Math.random;
    let draws = 0;
    Math.random = () => { draws++; return random(); };
    let release;
    const frames = [];
    try {
      for (let frame = 0; frame < 820; frame++) {
        if (frame === 30) {
          world.place('bit', 'floor', 500);
          await world.frame();
          release = world.pickUp('bit');
        }
        if (frame === 60) release();
        if (frame === 130) {
          picture.occluders = [{ ...window, t: 290, b: 590 }];
          picture.surfaces = [{ ...top, y: 290 }, { ...line, y: 450 }];
        }
        if (frame === 280) {
          picture.occluders = [];
          picture.surfaces = [];
        }
        await world.frame();
        frames.push([draws, ...cast.map(id => {
          const me = world.me(id);
          return [me.x, me.y, me.s, me.alpha, me.face, me.bbox, on(me), me.anchor?.rest,
            me.moving, !!me.fall, !!me.held, !!me.sleeping, !!me.atHome, typeof me.look === 'object' ? JSON.stringify(me.look) : me.look,   // (one made for a coat has functions of its own in each life)
            me.view, me.jump, me.bob, me.rot, me.sink];
        })]);
      }
      assert.deepEqual(world.errors, []);
      return frames;
    } finally {
      await world.close();
    }
  };
  const plain = await animate('plain');
  assert.ok(plain.at(-1)[0] > 0, 'life uses the seeded random stream');
  for (const variant of ['absent', false]) {
    const switched = await animate(variant);
    for (const [index, frame] of plain.entries()) assert.deepEqual(switched[index], frame, `${variant}, frame ${index}`);
  }
});

test('no room fades a companion once, retains it in the cast and allows recovery with room or the switch', async t => {
  const { world, picture, me } = await screen(t);
  for (const recovery of ['room', 'switch']) {
    world.place('bit', 'floor', 500);
    picture.over = [rect(0, 0, width, height)];
    const fades = [];
    for (let frame = 0; frame < 170; frame++) {
      await world.frame(32);
      fades.push(me().alpha);
      assert.ok(world.runtime.inspect.cast.includes(me()));
    }
    assert.ok(world.runtime.getOptions().companions.includes('bit'), 'out of sight still means on screen in settings');
    assert.ok(fades.some(alpha => alpha > 0 && alpha < 1), 'a fade is visible');
    const bottom = fades.findIndex(alpha => alpha === 0);
    assert.ok(bottom >= 0);
    assert.ok(fades.slice(bottom).every(alpha => alpha === 0), 'stays out of sight with no room');
    assert.ok(me().atHome && !seen(me()));
    if (recovery === 'room') picture.over = [];
    else picture.keepFree = false;
    await world.play(4500, 32);
    assert.ok(seen(me()), `returns when given ${recovery}`);
    assert.equal(on(me()), 'floor');
  }
});
