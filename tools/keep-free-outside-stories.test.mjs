import assert from 'node:assert/strict';
import { test } from 'node:test';
import { live } from './lib/live.mjs';

const width = 960;
const height = 680;
const frame = 80;
const floor = { y: 660, z: 100 };
const designs = ['bit', 'clawd', 'cat', 'dog', 'terminal', 'duck'];
const rect = (l, t, r, b) => ({ l, t, r, b });
const shown = me => !me.atHome && me.alpha > 0;
const ledgeOf = me => me.anchor?.ledge?.id;

function randomFrom(seed) {
  return limit => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 2 ** 32 * limit);
  };
}

function intersection(a, b) {
  const part = rect(Math.max(a.l, b.l), Math.max(a.t, b.t), Math.min(a.r, b.r), Math.min(a.b, b.b));
  return part.l < part.r && part.t < part.b ? part : null;
}

function subtract(box, cut) {
  const i = intersection(box, cut);
  if (!i) return [box];
  return [
    rect(box.l, box.t, box.r, i.t), rect(box.l, i.b, box.r, box.b),
    rect(box.l, i.t, i.l, i.b), rect(i.r, i.t, box.r, i.b),
  ].filter(piece => piece.l < piece.r && piece.t < piece.b);
}

const remove = (pieces, cut) => pieces.flatMap(piece => subtract(piece, cut));

// Each object contributes the rectangles still showing after higher windows cover it.
function visibleInk({ occluders, icons, over }) {
  const ordered = occluders.toSorted((a, b) => b.z - a.z);
  const desktop = icons.map(box => ({ box, kind: 'icon', parts: ordered.reduce(remove, [box]) }));
  const windows = ordered.map((box, i) => ({
    box, kind: 'window', parts: ordered.slice(0, i).reduce(remove, [box]),
  }));
  return [...desktop, ...windows, ...over.map(box => ({ box, kind: 'over', parts: [box] }))];
}

// What shows of its body: a window in front of the one it is on covers it there.
function bodySeen(me, picture) {
  const surface = picture.surfaces.find(s => s.id === ledgeOf(me));
  const z = ledgeOf(me) === 'floor' ? floor.z : picture.occluders.find(w => w.id === surface?.ownerId)?.z ?? 0;
  return picture.occluders.filter(w => w.z > z).reduce(remove, [me.bbox]);
}
const inSight = (me, picture) => bodySeen(me, picture).some(part => part.r - part.l > 1 && part.b - part.t > 1);

function againstInk(me, picture, ink) {
  const surface = picture.surfaces.find(s => s.id === ledgeOf(me)), body = bodySeen(me, picture);
  for (const { kind, box, parts } of ink) {
    if (kind === 'icon' && box.id === surface?.id) continue;
    if (kind === 'window' && box.z === 0 && box.id === surface?.ownerId) continue;
    const room = kind === 'window' && box.id === surface?.ownerId && surface.room && !surface.byHand
      ? rect(surface.x1, surface.y - surface.room, surface.x2, surface.y)
      : null;
    for (const piece of room ? remove(parts, room) : parts) {
      for (const visibleBody of body) {
        const shared = intersection(piece, visibleBody);
        if (shared && shared.r - shared.l > 1 && shared.b - shared.t > 1) return { kind, id: box.id, shared };
      }
    }
  }
  return null;
}

function makeWindow(draw, number) {
  const l = 40 + 20 * draw(27), t = 100 + 20 * draw(14);
  return {
    id: `window${number}`, z: number + 1, ...rect(l, t, l + 240 + 20 * draw(13), t + 200 + 20 * draw(8)),
    withRoom: !!draw(2), walkable: draw(4) !== 0,
  };
}

function makeSurfaces(window) {
  const { id, l, t, r, withRoom, walkable } = window;
  if (!walkable) return [];
  const top = { id: `${id}:top`, ownerId: id, kind: 'edge', x1: Math.max(l, 0), x2: Math.min(r, width),
    y: t, sit: false, ...(l < 0 ? { from: l } : {}), ...(r > width ? { to: r } : {}) };
  const line = { id: `${id}:line`, ownerId: id, kind: 'text', x1: Math.max(l + 40, 0), x2: Math.min(r - 40, width),
    y: t + 140, inside: true, sit: false, ...(withRoom ? { room: 90 } : {}) };
  return [top, line].filter(s => s.x1 < s.x2);
}

function makeStory(seed) {
  const draw = randomFrom(seed);
  const cast = designs.slice(0, 2 + draw(5));
  const size = 2 + draw(2);
  const first = Array.from({ length: 4 + draw(3) }, (_, i) => makeWindow(draw, i + 1));
  const steps = [
    ['open', makeWindow(draw, 7)], ['open', makeWindow(draw, 8)],
    ['drop', draw(cast.length), 360 + 40 * draw(7)],
    ['drag', 1 + draw(first.length), draw(2) ? 120 : -80],
    ['over', 280 + 40 * draw(9), 160 + 40 * draw(8)],
    ['close', 1 + draw(first.length)],
    ['icons', 120 + 40 * draw(15)],
    ['raise', 7],
    ['drop', draw(cast.length), 360 + 40 * draw(7)],
    ['reflow', 8],
    ['drag', 7, draw(2) ? 100 : -100],
    ['close', 8],
    ['blackout'],
    ['gaps'],
    ['clear'],
  ];
  return { cast, size, first, steps };
}

async function playStory(seed, omit = new Set(), stopAtBlackout = false) {
  const { cast, size, first, steps } = makeStory(seed);
  const windows = new Map(first.map(w => [w.id, w]));
  const picture = { viewport: { width, height, dpr: 1 }, floor, layered: true, keepFree: true, icons: [], over: [] };
  const sync = () => {
    picture.occluders = [...windows.values()];
    picture.surfaces = picture.occluders.flatMap(makeSurfaces);
  };
  sync();
  const world = await live(cast, { size, seed, host: { world: { snapshot: () => ({ ...picture }) } } });
  const trace = [];
  let blackout;
  const show = () => cast.filter(id => world.me(id) && shown(world.me(id)));
  // (One that arrives where a window has come meanwhile sees that as it gets there, and has set off again a second later.)
  const over = me => (!shown(me) || me.moving || me.fall || me.held || me.sleeping || !me.anchor ? null : againstInk(me, picture, visibleInk(picture)));
  const check = async () => {
    for (const id of cast) {
      const me = world.me(id);
      assert.ok(me && world.runtime.inspect.cast.includes(me), `${id} is missing from cast`);
      for (const end = world.now + 1500; over(me) && world.now < end;) await world.frame(frame);
      const shared = over(me);
      assert.equal(shared, null, JSON.stringify({ id, surface: ledgeOf(me), body: me.bbox, ...shared }));
    }
    assert.deepEqual(world.errors, []);
  };
  try {
    await world.play(4600, frame);
    await check();
    for (const [step, [action, arg, amount]] of steps.entries()) {
      if (omit.has(step)) continue;
      const id = `window${arg}`;
      const window = windows.get(id);
      trace.push(action === 'open' ? `+${arg.id}` : [action, arg, amount].filter(a => a !== undefined).join(' '));
      switch (action) {
        case 'open':
          windows.set(arg.id, arg);
          break;
        case 'close':
          windows.delete(id);
          break;
        case 'drag':
          if (window) {
            for (let i = 1; i <= 8; i++) {
              const x = window.l + amount * i / 8;
              windows.set(id, { ...window, l: x, r: window.r + amount * i / 8,
                look: { at: world.now, x, y: window.t, w: window.r - window.l, h: window.b - window.t } });
              sync();
              await world.frame(frame);
            }
            windows.set(id, { ...window, l: window.l + amount, r: window.r + amount });
          }
          break;
        case 'raise':
          if (window) windows.set(id, { ...window, z: 20 });
          break;
        case 'reflow':
          if (window) windows.set(id, { ...window, withRoom: !window.withRoom });
          break;
        case 'icons':
          picture.icons = Array.from({ length: 4 }, (_, i) => ({
            id: `icon${i}`, ...rect(arg + i * 70, 590 - i * 20, arg + i * 70 + 50, height),
          }));
          break;
        case 'over':
          picture.over = [rect(arg, amount, arg + 180, amount + 120)];
          break;
        case 'drop': {
          const candidates = show();
          const picked = candidates.includes(cast[arg]) ? cast[arg] : candidates[0];
          if (!picked) break;
          const release = world.pickUp(picked);
          world.send({ type: 'move', pointerId: 1, x: amount, y: 520 });
          await world.frame(frame);
          assert.ok(world.me(picked).held, `the pointer picked up ${picked}`);
          release();
          break;
        }
        case 'blackout':
          picture.over = [rect(0, 0, width, height)];
          break;
        case 'gaps':
          picture.over = [rect(170, 0, 740, height)];
          break;
        case 'clear':
          windows.clear();
          picture.icons = [];
          picture.over = [];
          break;
      }
      sync();
      const changedAt = world.now;
      await world.play(4800, frame);
      for (let i = 0; i < 12; i++) {
        await check();
        await world.frame(frame);
      }
      if (action === 'blackout') {
        // (One that is wholly behind a window in front of its own is out of sight as it is, and covers nothing.)
        const seen = () => show().filter(id => inSight(world.me(id), picture));
        while (world.now - changedAt < 8000 && seen().length) {
          await check();
          await world.frame(frame);
        }
        const remaining = seen();
        if (remaining.length) blackout = {
          trace: trace.join(' / '),
          remaining,
          state: remaining.map(id => {
            const me = world.me(id);
            return { id, surface: ledgeOf(me), x: me.x, y: me.y, alpha: me.alpha, moving: me.moving, sleeping: !!me.sleeping, seen: bodySeen(me, picture) };
          }),
        };
        if (stopAtBlackout) return blackout;
      }
      if (action === 'gaps') assert.ok(show().length > 0, 'someone returns when room opens');
      if (action === 'clear') {
        const allOnFloor = () => show().length === cast.length && cast.every(id => ledgeOf(world.me(id)) === 'floor');
        while (world.now - changedAt < 60000 && !allOnFloor()) await world.frame(frame);
        await check();
        assert.deepEqual(show(), cast, 'everyone returns within a minute');
        for (const id of cast) assert.equal(ledgeOf(world.me(id)), 'floor', `${id} is on the surviving surface`);
      }
    }
    return blackout;
  } catch (error) {
    throw new Error(`seed ${seed}, ${cast.join('/')}, size ${size}, first failing prefix: ${trace.join(' / ') || 'initial screen'}`, { cause: error });
  } finally {
    await world.close();
  }
}

for (let seed = 1; seed <= 20; seed++) {
  const number = seed * 101;
  test(`keep text free through a changing screen, seed ${number}`, async () => {
    const failure = await playStory(number);
    if (!failure) return;
    const omit = new Set();
    const steps = makeStory(number).steps;
    const blackoutStep = steps.findIndex(([action]) => action === 'blackout');
    let shortest = failure;
    for (let step = blackoutStep - 1; step >= 0; step--) {
      const fewer = new Set([...omit, step]);
      try {
        const replay = await playStory(number, fewer, true);
        if (replay && replay.remaining.join() === failure.remaining.join()) {
          omit.add(step);
          shortest = replay;
        }
      } catch {
        // A replay must reach the same blackout failure to shorten the story.
      }
    }
    const kept = steps.slice(0, blackoutStep + 1).flatMap((_, i) => omit.has(i) ? [] : [i + 1]);
    assert.fail(`seed ${number}, still present with no room after 8 s: ${JSON.stringify(shortest.state)}\n`
      + `keep steps ${kept.join(', ')}: ${shortest.trace}\n`
      + `full failing prefix: ${failure.trace}`);
  });
}
