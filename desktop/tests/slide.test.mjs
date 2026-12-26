// Where a Dock that hides itself is taken to be on its way in and out (../app/slide.js), and how far from it whoever stands on it is seen.
//   node --test desktop/tests/slide.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMES, GOES, PICTURE, WAY, createSlide, outAfter, wayOf } from '../app/slide.js';

const W = 1500, EDGE = 1000, OUT = EDGE - WAY, ICON = 7;
// What the app tells while the Dock's top is at y: its strip, its top and an icon's; `look` null: it stands still. Hidden (y null), nothing.
function world(y, look = null, ago = 0) {
  const w = { viewport: { width: W, height: EDGE }, floor: { x1: 0, x2: W, y: EDGE }, surfaces: [{ id: 'win:1:top', ownerId: 'win:1', kind: 'edge', x1: 104, x2: 496, y: 300 }], occluders: [{ id: 'win:1', z: 1, l: 100, t: 300, r: 500, b: 700 }] };
  if (y === null) return w;
  const slide = look === null ? {} : { slide: { ago, look, out: OUT } };
  w.surfaces.push({ id: 'dock:top', ownerId: 'dock', kind: 'bar', x1: 300, x2: 1200, y, ...slide });
  if (y + ICON < EDGE) w.surfaces.push({ id: 'dock:a:top', ownerId: 'dock', kind: 'edge', x1: 400, x2: 460, y: y + ICON });
  w.occluders.push({ id: 'dock', z: 2, l: 300, t: y, r: 1200, b: Math.min(EDGE, y + 50) });
  return w;
}
const top = w => w.surfaces.find(s => s.id === 'dock:top'), icon = w => w.surfaces.find(s => s.id === 'dock:a:top'), strip = w => w.occluders.find(o => o.id === 'dock');
const near = (is, should, by, what) => assert.ok(Math.abs(is - should) <= by, `${what}: ${is}, not ${should}`);

test('the course is the measured one, wherever on it a look found the Dock, and ends where it is all out or gone', () => {
  for (const [course, way, out] of [[COMES, 1, far => far / WAY], [GOES, -1, far => 1 - far / WAY]]) {
    assert.ok(course.every(([ms, far], k) => !k || (ms > course[k - 1][0] && far > course[k - 1][1])), 'only on, never back');
    for (const [from, was] of course) for (const [ms, is] of course.filter(([ms]) => ms >= from)) near(outAfter(out(was), way, ms - from) * WAY, out(is) * WAY, 1e-6, `from ${from} to ${ms} ms`);
    assert.equal(outAfter(out(course.at(-1)[1]), way, 1000), out(WAY));
  }
  assert.equal(outAfter(0.4, 0, 1000), 0.4);
});

test('which way it goes: on as before, back when it was seen to go back, and neither when it may have turned', () => {
  const was = { out: 24 / WAY, way: 1, at: 1060 };
  assert.equal(wayOf(undefined, 0.2, 1000), 1);
  assert.deepEqual([46, 30, 24, 20].map(far => wayOf(was, far / WAY, 1110)), [1, 0, 0, -1]);
  assert.deepEqual([0.9, 1].map(out => wayOf({ out: 1, way: 0, at: 0 }, out, 5000)), [-1, 0]);
  assert.deepEqual([0.6, 0.5, 0.4].map(out => wayOf({ out: 0.5, way: 0, at: 1000 }, out, 1050)), [1, 0, -1]);
});

test('its strip, its top and its icons go on together, and everything else stays', () => {
  const slide = createSlide(() => 2), hidden = world(null), seen = world(EDGE - 24, 1, 5);
  slide.told(hidden, 1000);
  assert.equal(slide.at(hidden, 1010), hidden); assert.ok(!slide.moves());
  slide.told(seen, 1065);                                             // 60 ms after it began, told 5 ms later
  assert.ok(slide.moves());
  const is = slide.at(seen, 1110 - PICTURE), by = top(is).y - top(seen).y;
  near(top(is).y, EDGE - 46, 0.5, 'as at 110 ms');
  assert.deepEqual([icon(is).y - icon(seen).y, strip(is).t - strip(seen).t, top(is).inStep, icon(is).inStep, strip(is).b], [by, by, true, true, EDGE]);
  assert.deepEqual([is.surfaces[0], is.occluders[0], is.floor], [seen.surfaces[0], seen.occluders[0], seen.floor]);
  assert.equal(top(seen).y, EDGE - 24, 'what was told is left as it was');
  assert.equal(top(slide.at(seen, 5000)).y, OUT);
  // It stands: as it is told, and nothing is said of it any more.
  const there = world(OUT); slide.told(there, 5010);
  assert.equal(slide.at(there, 5020), there); assert.ok(!slide.moves());
  // It goes: down to the floor and no further, its icons too.
  const goes = world(OUT + 8, 9, 0); slide.told(goes, 6000);
  const gone = slide.at(goes, 7000);
  assert.deepEqual([top(gone).y, icon(gone).y], [EDGE, EDGE]); assert.ok(strip(gone).t <= strip(gone).b);
});

test('a look wins over what was expected; the same one told again changes nothing', () => {
  const slide = createSlide(() => 2), at = (y, look, now) => { const w = world(y, look, 0); slide.told(w, now); return ms => top(slide.at(w, now + ms - PICTURE)).y; };
  at(EDGE - 24, 1, 1000);
  assert.equal(at(EDGE - 30, 2, 1050)(0), EDGE - 30, 'much less far than it should be');
  assert.equal(at(EDGE - 30, 2, 1090)(20), EDGE - 30, 'it may have turned: it stays there until the next look');
  const down = at(EDGE - 20, 3, 1100);
  assert.equal(down(0), EDGE - 20); assert.ok(down(20) > EDGE - 20, 'it goes back');
  near(at(EDGE - 20, 3, 1130)(0), down(30), 0.5, 'told again for something else, it goes on from that look');
});

test('higher for the pointer on it, or on a way that nobody knows, a bar is where it is told to be', () => {
  const slide = createSlide(() => 2);
  slide.told(world(OUT), 1000);
  const grown = world(OUT - 16); grown.surfaces[1].slide = { ago: 0, look: 4, out: OUT - 16 }; slide.told(grown, 1050);
  assert.deepEqual([0, 500].map(ms => top(slide.at(grown, 1050 + ms)).y), [OUT - 16, OUT - 16]);
  const unknown = world(OUT + 20); slide.told(unknown, 1100);
  assert.equal(slide.at(unknown, 1200), unknown);
});

// ---------- how it looks ----------
// The Dock's top is at y(ms). The app looks every 50 ms, the first time `first` ms after the beginning, and the page hears of it 3 to 17 ms later. What is drawn 60
// times a second is on the screen PICTURE later. For each picture: how much deeper in the Dock (over 0) or higher above it (under 0) whoever
// stands there is, and whether the page knew of the Dock's way by then. `goes`: they are on it at first, else on the floor.
function filmed(y, { first, frame, until, goes = false }) {
  const slide = createSlide(() => 2), pictures = [];
  let looks = 0, told = goes ? world(OUT) : world(null), seen = goes ? OUT : EDGE, due = null, next = first, seed = 7 + first;
  slide.told(told, -100);
  for (let now = 0; now < until; now++) {
    if (now === next) {
      next += 50;
      const is = Math.round(y(now)), stands = is === seen && (is === EDGE || is === OUT);
      seed = seed * 48271 % 2147483647;
      looks++;
      due = { at: now + 3 + seed % 15, seen: now, y: is >= EDGE ? null : is, look: stands ? null : looks };
      seen = is;
    }
    if (due?.at === now) { told = world(due.y, due.look, now - due.seen); slide.told(told, now); due = null; }
    if ((now - frame) % 16 === 0) {
      const feet = top(slide.at(told, now))?.y ?? EDGE;
      pictures.push({ ms: now + PICTURE, off: feet - Math.min(EDGE, y(now + PICTURE)), knows: slide.moves() });
    }
  }
  return pictures;
}
const along = (course, ms) => { const k = course.findIndex(([at]) => at >= ms); if (k <= 0) return k ? WAY : 0; const [[a, p], [b, q]] = course.slice(k - 1); return p + (q - p) * (ms - a) / (b - a); };
const comes = ms => EDGE - along(COMES, ms), goes = ms => OUT + along(GOES, ms);

test('from the first look that sees the Dock move on, they are on it all the way, up and down', () => {
  for (let first = 0; first < 50; first += 3) for (const frame of [0, 5, 11]) {
    for (const [y, down] of [[comes, false], [goes, true]]) {
      const all = filmed(y, { first, frame, until: 400, goes: down }), from = all.findIndex(p => p.knows), what = `${down ? 'going' : 'coming'}, first look at ${first}`;
      assert.ok(from >= 0 && all[from].ms <= 50 + 17 + 16 + PICTURE + 10, `${what}: known at ${all[from]?.ms} ms`);
      for (const { ms, off } of all.slice(from)) near(off, 0, 4, `${what}, the picture at ${ms} ms`);
    }
  }
});

test('when it turns round halfway they are on it until then, and again once two looks have seen it go back', () => {
  for (const turns of [60, 90, 120]) for (let first = 0; first < 50; first += 7) {
    // Up for so long, then back from there.
    const far = along(COMES, turns); let back = 0;
    while (along(GOES, back) < WAY - far) back++;
    const y = ms => (ms < turns ? comes(ms) : goes(back + ms - turns));
    const all = filmed(y, { first, frame: 3, until: 600 }), from = all.findIndex(p => p.knows);
    // (Neither is known before a look has seen it, was told of and drawn.)
    for (const { ms, off } of all.slice(from)) if (ms < turns || ms > turns + 100 + 17 + 16 + PICTURE) near(off, 0, 4, `turned at ${turns}, first look at ${first}, the picture at ${ms} ms`);
    assert.equal(all.at(-1).off, 0);
  }
});
