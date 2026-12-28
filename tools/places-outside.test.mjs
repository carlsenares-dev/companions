import { test } from 'node:test';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { PointCanvas } from './lib/point-canvas.mjs';

// The stage and any pictures copied onto it use the same coordinates and clips.
globalThis.document = { createElement: () => new PointCanvas() };
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;
const { live, designs } = await import('./lib/live.mjs');
const { block } = await import('./lib/plain-blocks.mjs');
const { FLOOR } = await import('../engine/world.js');
const walker = block('walker', 12, 10, { arms: false });
Object.assign(designs[walker].body.legs, { cols: [2, 8], color: '#5588CC' });  // two painted feet, each two squares wide

function check(ok, rule, details) {
  if (ok) return;
  const error = new Error(rule + ' ' + JSON.stringify(details));
  error.rule = rule;
  throw error;
}

// Shortest subsequence of window events that still breaks the same rule, with
// the same initial desktop, random choices and observation after the last event.
function* subsets(events, count, start = 0) {
  if (!count) {
    yield [];
    return;
  }
  for (let i = start; i <= events.length - count; i++) {
    for (const tail of subsets(events, count - 1, i + 1)) yield [events[i], ...tail];
  }
}

async function shortest(story, run, error) {
  const reason = e => e.rule ?? e.stack?.split('\n')[1] ?? e.message;
  for (let n = 0; n < story.events.length; n++) {
    for (const events of subsets(story.events, n)) {
      const trial = { ...story, events };
      try { await run(trial); } catch (e) {
        if (reason(e) === reason(error)) return [trial, e];
      }
    }
  }
  return [story, error];
}

function stories(name, first, make, run) {
  test(name, async () => {
    for (let seed = first; seed < first + 256; seed++) {
      const random = randomFrom(seedOf(String(seed)));
      const int = (a, b) => a + Math.floor(random() * (b - a + 1));
      const pick = values => values[int(0, values.length - 1)];
      const story = {
        seed, size: pick([2, 2.5, 3, 3.5, 4, 5, 6, 7, 8]),
        unit: pick([1, 1.25, 1.5, 2]), dpr: pick([1, 1.25, 1.5, 2]),
        at: int(35, 65) / 100, top: int(75, 100) * 4,
        ...make(int, pick),
      };
      try { await run(story); } catch (error) {
        const [small, cause] = await shortest(story, run, error);
        throw new Error(`seed ${seed}, shortest story ${JSON.stringify(small)}\n${cause.message}`, { cause });
      }
    }
  });
}

// Windows are in points. The host can report screen pixels (unit), and the
// backing canvas can have more than one pixel per reported pixel (dpr).
function windowAt(x, y, w, z, h = 240) {
  return { x, y, w, z, h };
}

async function desktop(story, windows, watch) {
  const { seed, size, unit, dpr, top, at, rest = 'stand' } = story;
  const canvas = new PointCanvas();
  const panes = { seat: windowAt(500, top, 1000, 3), ...windows };
  const floor = { x1: 0, x2: 2000 * unit, y: 1080 * unit, z: 10 };
  const snapshot = () => {
    const surfaces = [], occluders = [];
    for (const [id, { x, y, w, h, z, look, edge = true }] of Object.entries(panes)) {
      const l = x * unit, t = y * unit, r = (x + w) * unit, b = (y + h) * unit;
      const rect = { id, l, t, r, b, z };
      if (look != null) rect.look = { at: look, x: l, y: t, w: r - l, h: b - t };
      occluders.push(rect);
      if (edge) surfaces.push({ id: id + ':top', ownerId: id, x1: l, x2: r, y: t, kind: 'edge' });
    }
    return { viewport: { width: floor.x2, height: 1100 * unit, dpr }, floor, ceiling: 24 * unit, layered: true, surfaces, occluders };
  };
  let changed;
  const subscribe = fn => { changed = fn; return () => { changed = null; }; };
  const world = await live([walker], {
    canvas, seed, size, host: { world: { snapshot, subscribe } },
    options: { pixelScale: unit, checkInitialSpots: true, initialSpots: { [walker]: { surfaceId: 'seat:top', at, rest } } },
  });
  const me = world.me(walker);
  let pose, parts;
  world.runtime.on('draw', () => {
    pose = { x: me.x, y: me.y, s: me.s, on: me.anchor?.ledge?.id ?? null };
  });
  world.runtime.on('hitRegions', regions => {
    parts = regions.filter(r => r.id === walker).flatMap(r => r.parts);
  });
  async function frame(ms = 20) {
    pose = parts = null;
    await world.frame(ms);
    if (world.errors.length) throw world.errors[0];
    check(pose && parts, 'missing frame', world.now);
    return pose;
  }
  const desk = { panes, floor, frame, canvas, changed: () => changed(), get parts() { return parts; } };
  try {
    await frame();
    const start = await frame();
    check(start.on === 'seat:top' && start.y === top * unit, 'opening spot', start);
    await watch(desk, start);
  } finally {
    await world.close();
  }
}

// Look for solid paint in a row across the legs. Even on a fractional scale
// the last painted row must meet the edge to within half a device pixel.
function paintedRow({ canvas }, { x, s }, row, dpr, side) {
  const left = Math.floor((x - (side > 0 ? 0 : 7 * s)) * dpr);
  const right = Math.ceil((x + (side < 0 ? 0 : 7 * s)) * dpr);
  for (let col = left; col < right; col++) {
    if (canvas.ctx.colorAt(col + 0.5, row + 0.5)) return true;
  }
  return false;
}

function standing(desk, pose, { unit, dpr }) {
  const { x, y, w } = desk.panes.seat;
  check(pose.on === 'seat:top', 'left a sound edge', pose);
  check(pose.x >= x * unit && pose.x <= (x + w) * unit, 'past the end', { pose, x, w });
  check(pose.y === y * unit, 'feet off the edge', { pose, y });
  // The body is twelve squares wide, with no arms or other overhang.
  check(pose.x - 6 * pose.s >= -0.5 / dpr && pose.x + 6 * pose.s <= desk.floor.x2 + 0.5 / dpr,
    'resting past the screen', pose);
  const line = y * unit * dpr;
  for (const side of [-1, 1]) {
    check(paintedRow(desk, pose, Math.ceil(line - 0.5) - 1, dpr, side), 'daylight under feet', { pose, line, side });
    check(!paintedRow(desk, pose, Math.floor(line + 0.5), dpr, side), 'feet through edge', { pose, line, side });
  }
}

test('a short window still carries both feet at a fractional screen height', () => {
  const story = { seed: 1, size: 4, unit: 1.5, dpr: 2, at: 1, top: 320 };
  return desktop(story, {}, async desk => {
    desk.panes.seat.y = 321;
    standing(desk, await desk.frame(), story);
    Object.assign(desk.panes.seat, { x: 1500, w: 500 });
    standing(desk, await desk.frame(), story);
  });
});

stories('standing feet meet the painted edge through moves, growth and shrinkage', 1000, (int, pick) => ({
  at: pick([0, 0.01, 0.99, 1, int(1, 99) / 100]),
  events: [1000, int(1100, 1300), int(400, 900), int(950, 1200)].map(w =>
    ({ x: pick([0, int(200, 600), 2000 - w]), y: int(300, 760), w })),
}), story => desktop(story, {}, async (desk, start) => {
  standing(desk, start, story);
  for (const event of story.events) {
    Object.assign(desk.panes.seat, event);
    standing(desk, await desk.frame(), story);
    standing(desk, await desk.frame(), story);
  }
}));

stories('an ordinary drag carries the rider through turns and release', 2000, (int, pick) => ({
  events: Array.from({ length: 6 }, () => {
    const ms = pick([16, 25, 50, 80]);
    return { ms, dx: int(-ms, ms), dy: int(-Math.floor(ms / 3), Math.floor(ms / 3)) };
  }),
}), story => desktop(story, {}, async (desk, start) => {
  const { seat } = desk.panes, { unit } = story;
  const offset = start.x - seat.x * unit;
  seat.look = 1000;
  await desk.frame();
  const carried = pose => {
    standing(desk, pose, story);
    check(Math.abs(pose.x - seat.x * unit - offset) < 1e-6, 'slid along the window', { pose, offset, seat });
  };
  for (const { ms, dx, dy } of story.events) {
    seat.look += ms;
    seat.x += dx;
    seat.y += dy;
    carried(await desk.frame(ms));
  }
  delete seat.look;
  for (let i = 0; i < 10; i++) carried(await desk.frame());
}));

stories('a front window cuts paint and clicks and reveals the same seated rider', 3000, (int, pick) => ({
  rest: 'sit', side: pick([-1, 1]),
  events: ['behind', 'half', 'all', 'carry', 'half', pick(['lower', 'close', 'move'])],
  dx: pick([-1, 1]) * int(20, 90), dy: int(-30, 30),
  coveredFrames: int(2, 12),
}), story => desktop(story, {}, async (desk, start) => {
  const { side, unit, dpr } = story;
  let { x, y } = start;
  const { s } = start;
  // First show both halves, then cover from either side. A window of
  // identical size behind the seat must leave both halves alone.
  function visible(pose, how) {
    check(Math.abs(pose.x - x) < 1e-6 && pose.y === y && pose.on === start.on, 'moved under cover', { x, y, pose, how });
    const covered = how === 'all' || how === 'half';
    for (const sign of [-1, 1]) {
      const px = x + sign * 2 * s, py = y - 4 * s;
      const paint = desk.canvas.ctx.colorAt(px * dpr, py * dpr);
      const click = desk.parts.some(p => p.x <= px && px < p.x + p.width && p.y <= py && py < p.y + p.height);
      const shows = !covered || (how === 'half' && sign !== side);
      check(!!paint === shows, 'wrong half painted', { how, sign, px, py, paint });
      check(click === shows, 'wrong half clickable', { how, sign, px, py, click });
    }
    if (how === 'all') check(!desk.parts.length, 'clicks through cover', desk.parts);
    if (how === 'half') {
      for (const p of desk.parts) {
        check(side > 0 ? p.x + p.width <= x + 1e-6 : p.x >= x - 1e-6, 'click crosses cover', { p, x });
      }
    }
  }
  visible(start, 'open');
  for (const how of story.events) {
    if (how === 'carry') {
      if (!desk.panes.front || !story.events.includes('all')) continue;
      desk.panes.seat.x += story.dx;
      desk.panes.seat.y += story.dy;
      x += story.dx * unit;
      y += story.dy * unit;
      visible(await desk.frame(), 'all');
      continue;
    }
    const front = windowAt(x / unit - 300, story.top - 200, 600, 5, 400);
    if (how === 'behind' || how === 'lower') front.z = 1;
    if (how === 'half') front.x += side * 300;
    if (how === 'move') front.x = 0;
    if (how === 'close') delete desk.panes.front;
    else desk.panes.front = front;
    for (let i = 0; i < (how === 'all' ? story.coveredFrames : 2); i++) visible(await desk.frame(), how);
  }
}));

// Only a picture between the two places counts. Waiting on the old spot
// before appearing on the new one takes time too, but shows no journey.
function inView({ canvas }, pose, dpr) {
  return [3, 5, 7].some(up => [-2, 0, 2].some(across => {
    const x = (pose.x + across * pose.s) * dpr, y = (pose.y - up * pose.s) * dpr;
    return x >= 0 && x < canvas.width && y >= 0 && y < canvas.height && canvas.ctx.colorAt(x, y);
  }));
}

async function descent(desk, story, start, target, { y, during } = {}) {
  const { unit, dpr } = story;
  const to = target === 'floor' ? FLOOR.id : target + ':top';
  const end = target === 'floor' ? desk.floor.y : (y ?? desk.panes[target].y) * unit;
  const distance = end - start.y;
  let prev = start, seen = false, stable = 0, still = 0;
  for (let ms = 20; ms <= 6000; ms += 20) {
    during?.(prev);
    const p = await desk.frame();
    const moved = Math.hypot(p.y - prev.y, p.x - prev.x);
    check(moved < distance / 2, 'crossed half the gap in one frame', { prev, p, end, ms });
    if (p.y > start.y + distance / 6 && p.y < end - distance / 6 && inView(desk, p, dpr)) seen = true;
    if (p.on && p.on !== start.on) {
      check(p.on === to, 'took the wrong place', { p, to, ms });
      check(p.y === end, 'landed off the edge', { p, end, ms });
      const ledge = desk.panes[target];
      const left = ledge ? ledge.x * unit : desk.floor.x1;
      const right = ledge ? (ledge.x + ledge.w) * unit : desk.floor.x2;
      check(left <= p.x && p.x <= right, 'landed beyond the edge', { p, left, right, ms });
      check(seen, 'no visible descent', { start, p, ms });
      stable++;
      if (stable === 6) {
        check(inView(desk, p, dpr), 'invisible on arrival', p);
        return p;
      }
    } else {
      check(!stable, 'lost the new place', { prev, p });
      still = moved < 0.01 ? still + 20 : 0;
      check(still <= 400, 'stranded above a floor', { p, ms });
    }
    prev = p;
  }
  check(false, 'no landing within six seconds', { prev, to });
}

test('a small rider reaches the floor after a long visible fall', () => {
  const story = { seed: 2, size: 2, unit: 1, dpr: 1, at: 0.5, top: 300 };
  return desktop(story, {}, async (desk, start) => {
    delete desk.panes.seat;
    await descent(desk, story, start, 'floor');
  });
});

// A closed or minimized window is absent from both lists in the next snapshot.
stories('losing a window shows the descent to the window behind or below', 4000, (int, pick) => ({
  overlap: pick([true, false]), gap: int(180, 215), rest: pick(['stand', 'sit']),
  events: [{ dx: int(-80, 80) }, { grow: int(10, 100) }, { close: 'seat' }],
}), story => {
  const lower = windowAt(300, story.top + story.gap + (story.overlap ? 0 : 240), 1400, 1);
  return desktop(story, { lower }, async (desk, start) => {
    for (const event of story.events) {
      if (event.close) {
        delete desk.panes.seat;
        await descent(desk, story, start, 'lower');
      } else {
        lower.x += event.dx ?? 0;
        lower.w += event.grow ?? 0;
        const p = await desk.frame();
        check(p.on === start.on && p.y === start.y, 'left before the close', p);
      }
    }
  });
});

stories('losing a window in front of a taller one shows the fall past its face', 12000, (int, pick) => ({
  rest: pick(['stand', 'sit']), rearY: int(50, 140), bottom: int(750, 900),
  events: ['raise rear', 'close seat'],
}), story => {
  const rear = windowAt(100, story.rearY, 1800, 1, story.bottom - story.rearY);
  return desktop(story, { rear }, async (desk, start) => {
    for (const event of story.events) {
      if (event === 'raise rear') {
        rear.y -= 20;
        const p = await desk.frame();
        check(p.on === start.on && p.y === start.y, 'displaced by rear window', p);
      } else {
        delete desk.panes.seat;
        await descent(desk, story, start, 'floor');
      }
    }
  });
});

stories('a moving window intercepts a fall already heading elsewhere', 5000, (int, pick) => ({
  rise: pick([true, false]), drop: int(40, 120), catchY: int(680, 770),
  events: ['close seat', 'intercept'],
}), story => {
  const lower = windowAt(200, 930, 1600, 1);
  const catcher = windowAt(story.rise ? 675 : 0, story.rise ? 990 : story.catchY, 650, 2, 100);
  return desktop(story, { lower, catcher }, async (desk, start) => {
    if (!story.events.includes('close seat')) return;
    delete desk.panes.seat;
    if (!story.events.includes('intercept')) return descent(desk, story, start, 'lower');
    let moved = false;
    await descent(desk, story, start, 'catcher', {
      y: story.catchY,
      during(p) {
        if (!moved && p.y >= start.y + story.drop * story.unit) {
          check(!p.on && p.y < story.catchY * story.unit, 'interception needs a fall', p);
          Object.assign(catcher, { x: 675, y: story.catchY });
          moved = true;
        }
      },
    });
    check(moved, 'never crossed the interception height', story.drop);
  });
});

stories('a fall passes a landing hidden by half or more and takes a visible one', 6000, (int, pick) => ({
  at: 0.5, side: pick([-1, 1]), inset: pick([-2, -1, 0, 1, 2]), landing: int(720, 780),
  events: ['cover', 'close seat'],
}), story => {
  const lower = windowAt(200, story.landing, 1600, 1, 100);
  return desktop(story, { lower }, async (desk, start) => {
    for (const event of story.events) {
      if (event === 'cover') {
        // A straight cut through the middle hides half of this symmetric
        // body. A positive inset hides more. No top edge is offered here.
        const cut = (start.x - story.side * story.inset * start.s) / story.unit;
        desk.panes.mask = { ...windowAt(cut - (story.side < 0 ? 400 : 0), lower.y - 220, 400, 5, 300), edge: false };
      } else {
        delete desk.panes.seat;
        const skip = desk.panes.mask && story.inset >= 0;
        await descent(desk, story, start, skip ? 'floor' : 'lower');
      }
    }
  });
});

function shake(int, pick) {
  const sign = pick([-1, 1]);
  const span = sign * int(185, 240);
  return {
    rest: pick(['stand', 'sit']),
    events: [span, -span, span].map(dx => ({ dx, ms: int(60, 95) })),
  };
}

async function drag(desk, events) {
  const seat = desk.panes.seat;
  seat.look = 1000;
  await desk.frame();
  const frames = [];
  for (const { ms, dx } of events) {
    seat.x += dx;
    seat.look += ms;
    frames.push(await desk.frame(ms));
  }
  return frames;
}

stories('a quick straight drag or a single reversal throws nobody', 7000, (int, pick) => {
  const { events, rest } = shake(int, pick);
  if (pick([false, true])) events[1].dx *= -1;
  return { events: events.slice(0, 2), rest };
}, story => desktop(story, {}, async (desk, start) => {
  const offset = start.x - desk.panes.seat.x * story.unit;
  const frames = await drag(desk, story.events);
  for (let i = 0; i < 15; i++) frames.push(await desk.frame());
  let x = 500;
  for (const [i, pose] of frames.entries()) {
    x += story.events[i]?.dx ?? 0;
    check(pose.on === start.on && pose.y === start.y && Math.abs(pose.x - x * story.unit - offset) < 1e-6,
      'thrown without a second reversal', { i, pose });
  }
}));

stories('a three-leg jerk throws the rider visibly in the last direction', 8000, shake, story =>
  desktop(story, {}, async (desk, start) => {
    const frames = await drag(desk, story.events);
    if (frames.length < 3) return;
    const sign = Math.sign(story.events[2].dx);
    const origin = start.x + story.events[2].dx * story.unit;
    // Leave the window motionless but held through the delayed release.
    let away = false, stable = 0;
    const airborne = new Set();
    for (let ms = 20; ms <= 6000; ms += 20) {
      const p = await desk.frame();
      if (!p.on) {
        away = true;
        stable = 0;
        if ((p.x - origin) * sign > story.unit && inView(desk, p, story.dpr)) airborne.add(p.x);
      }
      check(away || ms < 220, 'rider never released', { p, ms });
      if (away && p.on) {
        const y = p.on === FLOOR.id ? desk.floor.y : start.y;
        check((p.on === FLOOR.id || p.on === start.on) && p.y === y, 'thrown onto nothing', p);
        if (++stable === 6) {
          check(airborne.size >= 2, 'no visible flight with the throw', { origin, sign, p });
          return;
        }
      }
    }
    check(false, 'still airborne six seconds after a throw', start);
  }));

stories('a window rising into full screen leaves a visible path down to the floor', 9000, (int, pick) => ({
  events: [{ y: int(220, 280) }, { y: int(155, 210) }, { full: true }],
  rest: pick(['stand', 'sit']),
}), story => desktop(story, {}, async (desk, start) => {
  const seat = desk.panes.seat;
  let before = start;
  for (const event of story.events) {
    if (!event.full) {
      seat.y = event.y;
      before = await desk.frame();
      check(before.on === start.on && before.y === seat.y * story.unit, 'left before the ceiling', before);
      continue;
    }
    Object.assign(seat, { x: 0, w: 2000, y: 0, h: 1100 });
    let rose = false, cameDown = false, stable = 0;
    for (let ms = 20; ms <= 6000; ms += 20) {
      const p = await desk.frame();
      check(p.y >= 24 * story.unit, 'feet above the ceiling', p);
      if (p.y < before.y && inView(desk, p, story.dpr)) rose = true;
      if (p.y > before.y && p.y < desk.floor.y - 100 * story.unit && inView(desk, p, story.dpr)) cameDown = true;
      if (p.on === FLOOR.id && p.y === desk.floor.y) {
        if (++stable === 6) {
          check(rose && cameDown, 'missing full-screen ride or fall', { before, rose, cameDown });
          check(inView(desk, p, story.dpr), 'out of sight on the floor', p);
          return;
        }
      } else stable = 0;
    }
    check(false, 'no floor after full screen', before);
  }
}));

stories('when successive landing places go away the floor still catches the rider', 10000, (int, pick) => ({
  rest: pick(['sit', 'stand']),
  events: [{ id: 'seat' }, { id: 'upper', after: int(1, 5) }, { id: 'lower', after: int(1, 5) }],
  upper: int(610, 700), lower: int(815, 905),
}), story => {
  const upper = windowAt(300, story.upper, 1400, 2, 100);
  const lower = windowAt(100, story.lower, 1800, 1, 100);
  return desktop(story, { upper, lower }, async (desk, start) => {
    if (story.events[0]?.id !== 'seat') return;
    delete desk.panes.seat;
    const pending = story.events.slice(1);
    const target = !pending.some(e => e.id === 'upper') ? 'upper' : !pending.some(e => e.id === 'lower') ? 'lower' : 'floor';
    let frames = 0;
    await descent(desk, story, start, target, {
      during() {
        if (pending.length && frames === pending[0].after) {
          delete desk.panes[pending.shift().id];
          frames = 0;
        }
        frames++;
      },
    });
  });
});

stories('same-frame changes in opposite orders give equally sound landings', 11000, (int, pick) => {
  const events = ['close seat', 'close old', 'slide in', 'open', 'resize'];
  for (let i = events.length - 1; i > 0; i--) {
    const j = int(0, i);
    [events[i], events[j]] = [events[j], events[i]];
  }
  const high = int(600, 660), low = int(700, 760);
  const [slideY, openY] = pick([[high, low], [low, high]]);
  return { events, slideY, openY, width: int(1000, 1350) };
}, async story => {
  for (const order of [story.events, [...story.events].reverse()]) {
    const old = windowAt(100, 520, 1800, 2, 70);
    const slide = windowAt(0, story.slideY, 650, 5, 120);
    const back = windowAt(300, 900, 1400, 1, 100);
    await desktop(story, { old, slide, back }, async (desk, start) => {
      const { panes } = desk;
      for (const event of order) {
        if (event === 'close seat') delete panes.seat;
        if (event === 'close old') delete panes.old;
        if (event === 'slide in') slide.x = 675;
        if (event === 'open') panes.new = windowAt(400, story.openY, 1200, 4, 120);
        if (event === 'resize') back.w = story.width;
        desk.changed();
      }
      if (panes.seat) return;
      // The first edge down the drop column wins in either order.
      const column = start.x / story.unit;
      const options = Object.keys(panes).filter(id => {
        const { x, w } = panes[id];
        return x <= column && column <= x + w;
      });
      const target = options.sort((a, b) => panes[a].y - panes[b].y)[0];
      await descent(desk, story, start, target);
    });
  }
});
