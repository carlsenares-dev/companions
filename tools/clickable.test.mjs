// Where a companion takes clicks (engine/clickable.js): where it can be seen, and nowhere else. The tests hold that
// against what was painted on the screen (tools/lib/painted.mjs), whatever the drawing says and however it's turned,
// so they don't repeat how the engine works it out.
//   node --test tools/clickable.test.mjs                a part of our companions and a few drawings made by chance
//   CLICKS=all node --test tools/clickable.test.mjs     every one of ours, in all its own skins (minutes)
//   CLICKS=600 CLICKS_START=7001 node --test ...        the same, and so many drawings made by chance, from that one on
//   CLICKS=bee,ghost node --test ...                    these of ours
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { nearest, middles, painted } from './lib/painted.mjs';
import { startLive, design as ours, PaintedCanvas } from './live-runtime.mjs';
import { CAREFUL, FAR_OUT, FULL, art, plain, tallest } from './lib/hostile-designs.mjs';
import { randomDesign } from './lib/random-designs.mjs';
import { randomFrom } from '../preview/gallery/random.js';
import { cleanDesign } from '../engine/design-check.js';
import { readMade } from '../engine/made-file.js';
import { CORNERS, RIBBONS } from '../desktop/tests/live/cast.mjs';

const { env } = await import('../engine/core.js');
const { useClock } = await import('../engine/clock.js');
const { makeCompanion, drawCompanion, resetPose, setShape, snapShape } = await import('../engine/companion.js');
const { clickBoxes, takesClick } = await import('../engine/clickable.js');
const { lookFor } = await import('../engine/skins.js');

const CLICKS = process.env.CLICKS || '', ALL = CLICKS === 'all' || CLICKS > 0, CHANCE = Number(CLICKS) || 40, START = Number(process.env.CLICKS_START) || 0;
const everyone = readdirSync(new URL('../companions', import.meta.url)).filter(id => existsSync(new URL(`../companions/${id}/design.json`, import.meta.url))).sort();
const some = [...everyone.filter((_, i) => i % 12 === 0), 'ghost', 'bee', 'cupid', 'camelia', 'medusa', 'spark'];
const asked = everyone.filter(id => CLICKS.split(',').includes(id)), cast = ALL ? everyone : asked.length ? asked : [...new Set(some)];

const SEEN = 0.25, ROOM = 4;                    // (what can be seen, and how many pixels beside it take clicks too)
const clean = design => cleanDesign(design, { made: true }).design;

// ---------- drawings that must not block clicks ----------
const rows = (w, h, dots) => Array.from({ length: h }, (_, r) => Array.from({ length: w }, (_, c) => dots[`${c},${r}`] ?? 'z').join(''));
const NOTHING = { K: '#3E8E5A', z: '#00000000', f: '#3E8E5A28' };
const drawn = (art, more = {}, palette = NOTHING) => ({ name: 'Made', body: { kind: 'art', art, palette, ...more } });
const hollow = letter => ({ art: Array(12).fill(letter.repeat(12)), behind: [[-16, 0, [letter]], [27, 0, [letter]], [0, -16, [letter]], [0, 27, [letter]]] });
const BAD = [
  ['a see-through body with a square in each corner', drawn(rows(48, 48, { '0,0': 'K', '47,0': 'K', '0,47': 'K', '47,47': 'K' }))],
  ['the same in a look of it, and the corners can hardly be seen', drawn(art(48, 48), { variants: { a: { art: rows(48, 48, { '0,0': 'f', '47,0': 'f', '0,47': 'f', '47,47': 'f' }) } }, cycle: { variants: ['a'], every: 5000 } })],
  ['a see-through look with squares far out', drawn(art(48, 48), { variants: { a: hollow('z') }, cycle: { variants: ['a'], every: 5000 } })],
  ['a look of one square, with things behind the body', plain({ more: { art: art(48, 48), variants: { a: { art: ['K'] } }, cycle: { variants: ['a'], every: 5000 }, behind: [[-16, -16, ['K']], [63, 63, ['K']]] } })],
];

// ---------- one companion on a canvas that remembers ----------
const canvas = new PaintedCanvas(), ctx = canvas.getContext('2d');
let now = 5000;
function alone() {
  Object.assign(env, { ctx, S: 5, W: 1200, H: 800, MIN_S: 1, MAX_S: 8, unit: 1 });
  useClock({ now: () => now, frame: () => {}, later: () => 0 });
}
function one(design, s = 5) {
  alone();
  return Object.assign(makeCompanion(design, s), { x: 600, y: 700 });
}
function draw(me) {
  ctx.clearRect(0, 0, 1200, 800);
  drawCompanion(me, now);
  return painted(ctx, SEEN);
}
const takes = (me, { x, y }) => takesClick(me.hit, x, y);
// The cells of 2 x 2 squares to a side of what its rectangles are made of: 1, or 2 or 4 of one that would need too many.
const blockOf = me => [4, 2, 1].find(n => me.hit.parts.every(part => part.every(v => v % (2 * n) === 0)));
// How far a click may be from what is seen: ROOM beside it, or in the middle of a gap of 8 squares between two parts
// (of 12 pixels, for small ones) and just as much beside that; further by the rest of a larger block.
const within = me => gap(me) + besides(me);
const gap = me => Math.max(4 * me.s, 6), besides = me => ROOM + 0.01 + (2 * blockOf(me) - 2) * Math.SQRT2 * me.s;
// Where many small parts lie side by side and one above the other, a gap can be closed along the columns between two that
// were closed along the rows: as far from what is seen down as across.
const amongMany = me => gap(me) * Math.SQRT2 + besides(me);
// Points in and around it: anywhere in a box well over all of it, and at the edges of what it says it takes.
function* points(me, seen, random, n) {
  const box = me.bbox, w = box.r - box.l + 80, h = box.b - box.t + 80;
  for (let i = 0; i < n; i++) yield { x: box.l - 40 + random() * w, y: box.t - 40 + random() * h };
  for (const q of clickBoxes(me.hit)) for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, 0], [0.5, 1], [0, 0.5], [1, 0.5], [0.5, 0.5]]) yield { x: q.x + x * q.width, y: q.y + y * q.height };
  for (let i = 0, on = middles(seen); i < n && on.length; i++) { const at = on[Math.floor(random() * on.length)]; yield { x: at.x + (random() - 0.5) * 60, y: at.y + (random() - 0.5) * 60 }; }
}
// The rule from before: anywhere in the box around all of its body and 4 pixels beside it.
const inBox = ({ bbox: b }, { x, y }) => x >= b.l - ROOM && x <= b.r + ROOM && y >= b.t - ROOM && y <= b.b + ROOM;
// The clicks taken where nothing is seen, of all those points: { taken, wrong: [how far off, ...] }.
function blocked(me, seen, random, { rule = takes, n = 40, limit = within(me) } = {}) {
  let taken = 0;
  const wrong = [];
  for (const at of points(me, seen, random, n)) {
    if (!rule(me, at)) continue;
    taken++;
    const far = nearest(seen, at, limit);
    if (far > limit) wrong.push(Math.round(far));
  }
  return { taken, wrong };
}

const POSES = [
  {}, { sit: true }, { legs: 'spread', armL: 'up', armR: 'up', shape: 'stretch' }, { legs: 'kick', armL: 1.1, armR: 0.7, nod: 1, tail: 0.6, shape: 'squash' }, { eyes: 'sleep', shape: 'lie' },
];
const WAYS = [['front', 1], ['side', 1], ['side', -1]];
// How else it can be put: turned a little, a lot, on its head, around its middle, in the ground, small and large.
const PLACES = [{}, { rot: 0.4 }, { rot: -1.9, rotAround: 'center' }, { rot: Math.PI, rotAround: 'top' }, { rot: Math.PI }, { sink: 0.5 }, { s: 1 }, { s: 2 }, { s: 3, rot: 0.8 }, { s: 8 }];
function pose(me, { shape = 'normal', ...change }, [view, face], place = {}) {
  resetPose(me);
  Object.assign(me, { rot: 0, rotAround: 'feet', sink: 0, s: 5, hit: null }, place);
  Object.assign(me.pose, change);
  setShape(me, shape, view, face); snapShape(me);
}
function* every(design, { skins = ['original'] } = {}) {
  const me = one(design);
  for (const skin of skins) {
    me.look = lookFor(design, skin);
    for (const [i, change] of POSES.entries()) for (const [j, way] of WAYS.entries()) { pose(me, change, way, PLACES[(i * WAYS.length + j) % PLACES.length]); now += 137; yield me; }
  }
}

afterEach(() => useClock(null));

test('drawings that show almost nothing block no clicks', () => {
  for (const [what, design] of BAD) {
    const { design: made, notes } = cleanDesign(design, { made: true }), random = randomFrom(7);
    assert.deepEqual(notes, [], what);
    let before = 0;
    for (const me of every(made)) {
      now += 5000;
      const seen = draw(me), { wrong } = blocked(me, seen, random);
      assert.deepEqual(wrong, [], `${what}: turned ${me.rot}, size ${me.s}`);
      before += blocked(me, seen, random, { rule: inBox }).wrong.length;
      if (!seen.length) assert.deepEqual(clickBoxes(me.hit), [], what);
    }
    assert.ok(before > 100, `${what}: the box from before blocks clicks (${before})`);
  }
});

test('nor do those with something far out, and those made by chance', () => {
  const random = randomFrom(11), far = [...FAR_OUT.map(([what, more, skins]) => [what, clean(plain({ more: { art: art(48, 48), ...more }, ...(skins && { skins }) }))]), ['resized with care', clean(CAREFUL)], ['the tallest', clean(tallest())], ['with every field', clean(FULL)]];
  let tried = 0, taken = 0;
  const check = (what, design, byChance = false) => {
    for (const me of every(design, { skins: Object.keys(design.skins || {}).slice(0, 2).concat('original') })) {
      const seen = draw(me), got = blocked(me, seen, random, { n: 25, ...(byChance && { limit: amongMany(me) }) });
      assert.deepEqual(got.wrong, [], `${what}: turned ${me.rot}, size ${me.s}, ${me.view} ${me.face}`);
      tried++; taken += got.taken;
    }
  };
  for (const [what, design] of far) check(what, design);
  for (let seed = START; seed < START + CHANCE; seed++) {
    let design;
    try { design = clean(randomDesign(seed)); } catch { continue; }                  // (nothing left of it: no design)
    check(`made by chance ${seed}`, design, true);
  }
  assert.ok(taken > tried, `${taken} clicks taken in ${tried} frames`);
});

test('each of our companions takes a click on all that can be seen of it, turned or not', t => {
  const random = randomFrom(3);
  let squares = 0, missed = 0, frames = 0;
  for (const id of cast) {
    const design = ours(id);
    for (const me of every(design, { skins: ['original', ...Object.keys(design.skins || {}).slice(0, ALL ? Infinity : 1)] })) {
      const seen = draw(me), { wrong } = blocked(me, seen, random, { n: 10 });
      assert.deepEqual(wrong, [], `${id}: turned ${me.rot}, size ${me.s}`);
      const lost = middles(seen).filter(at => !takes(me, at)).length;
      squares += seen.length; missed += lost; frames++;
      // (What stays level in one that is turned, a fish in its bowl, can come out of its edge by a square or two.)
      assert.ok(lost <= seen.length * 0.005 + (design.body.level && me.rot ? 2 : 0), `${id}, ${me.look.key}, turned ${me.rot}, size ${me.s}: ${lost} of ${seen.length} squares take no click`);
    }
  }
  t.diagnostic(`${squares - missed} of ${squares} squares take a click, in ${frames} frames`);
});

test('what a block arm holds takes clicks where it can be seen, what is only put in a hand takes none', () => {
  const ares = ours('ares'), { grip, gripL, ...arms } = ares.body.arms, holding = own => one({ ...ares, body: { ...ares.body, arms: { ...arms, ...own } } });
  assert.ok(grip && gripL);
  // (His spear, his shield, and both as he holds them. Most of them is so near his body that a click there is one on him anyway.)
  for (const own of [{ grip }, { gripL }, { grip, gripL }]) {
    const me = holding(own), bare = holding({});
    draw(bare);
    const held = middles(draw(me)).filter(at => !takes(bare, at));
    assert.ok(held.length >= 3 * Object.keys(own).length && held.every(at => takes(me, at)), `${held.length} squares of ${Object.values(own)} are away from his body`);
  }
  const bit = one(ours('bit')), alone = draw(bit).length, { parts } = bit.hit;
  bit.pose.hold = 'drink'; bit.hit = null;
  assert.ok(draw(bit).length > alone, 'the drink is drawn');
  assert.deepEqual(bit.hit.parts, parts);
});

test('a click aimed at one of ours, up to 8 pixels off, gets it as often as in the box around it', t => {
  const random = randomFrom(5);
  let all = 0, hits = 0, before = 0;
  for (const id of cast) {
    let n = 0, got = 0, was = 0;
    for (const me of every(ours(id))) {
      const on = middles(draw(me));
      for (let i = 0; i < 60 && on.length; i++) {                                   // (none: all of it is in the ground)
        const at = on[Math.floor(random() * on.length)], turn = random() * 2 * Math.PI, off = 8 * Math.sqrt(random()), aim = { x: at.x + off * Math.cos(turn), y: at.y + off * Math.sin(turn) };
        n++; got += takes(me, aim); was += inBox(me, aim);
      }
    }
    assert.ok(got >= was - n * 0.02, `${id}: ${got} of ${n}, in the box ${was}`);
    all += n; hits += got; before += was;
  }
  t.diagnostic(`${(hits / all * 100).toFixed(2)} % of ${all}, in the box ${(before / all * 100).toFixed(2)} %`);
  assert.ok(hits >= before - all * 0.005);
});

test('gaps: up to 7 squares between two parts always take clicks, 10 never do', () => {
  for (const [gap, taken] of [[1, true], [7, true], [10, false], [20, false]]) for (const across of [true, false]) for (const from of [4, 5]) {
    const end = from + gap + 1, dots = Object.fromEntries([0, 1, 2].flatMap(i => [from, end].map(k => [across ? `${k},${i + 3}` : `${i + 3},${k}`, 'K'])));
    const me = one(clean(drawn(rows(40, 40, dots)))), seen = middles(draw(me)), mid = list => list.reduce((sum, v) => sum + v, 0) / list.length;
    const at = { x: mid(seen.map(p => p.x)), y: mid(seen.map(p => p.y)) };
    assert.equal(takes(me, at), taken, `${gap} squares ${across ? 'across' : 'down'}`);
    assert.ok(seen.every(p => takes(me, p)));
  }
});

test('the parts a host gets cover the same as a click on the page, turned ones a little more', () => {
  const random = randomFrom(9), inside = (q, { x, y }) => x >= q.x && x <= q.x + q.width && y >= q.y && y <= q.y + q.height;
  for (const design of [...cast.slice(0, 6).map(ours), clean(FULL)]) for (const me of every(design)) {
    const seen = draw(me), parts = clickBoxes(me.hit);
    for (const at of points(me, seen, random, 40)) {
      const sent = parts.some(q => inside({ x: q.x - 1e-6, y: q.y - 1e-6, width: q.width + 2e-6, height: q.height + 2e-6 }, at)), taken = takes(me, at);
      assert.ok(sent || !taken, `taken, but not sent: turned ${me.rot}`);
      if (!me.rot && taken !== sent) assert.ok(parts.some(q => Math.min(Math.abs(at.x - q.x), Math.abs(at.x - q.x - q.width), Math.abs(at.y - q.y), Math.abs(at.y - q.y - q.height)) < 1e-3), 'sent, but not taken');
    }
  }
});

// ---------- while it stays put ----------
// What the desktop's page sends of it, in whole pixels, whenever that changes (sendRegions in desktop/app/overlay.js).
const sent = me => JSON.stringify(clickBoxes(me.hit).map(({ x, y, width, height }) => [Math.floor(x), Math.floor(y), Math.ceil(x + width), Math.ceil(y + height)]));
// So many seconds in its place, `each(ms)` milliseconds from one frame to the next: how often any one point around it
// changes between taking a click and not (worst), and how often what is sent changes, after 12 seconds too (late).
// forgets: each frame by itself, as if nothing had been there before.
function rest(me, seconds, each = () => 33, { forgets = false } = {}) {
  drawCompanion(me, now);
  const { l, r, t: top, b } = me.bbox, spots = [], last = [], count = [];
  for (let y = top - 60; y <= b + 60; y += 5) for (let x = l - 60; x <= r + 60; x += 5) spots.push({ x: x + 0.5, y: y + 0.5 });
  let before = null, changes = 0, late = 0;
  for (let ms = 0; ms < seconds * 1000;) {
    const step = each(ms);
    ms += step; now += step;
    ctx.clearRect(0, 0, 1200, 800);
    if (forgets) me.hit = null;
    drawCompanion(me, now);
    const what = sent(me);
    if (what === before) continue;
    if (before !== null) { changes++; if (ms > 12100) late++; }
    before = what;
    for (const [i, at] of spots.entries()) { const on = takes(me, at); if (last[i] !== undefined && last[i] !== on) count[i] = (count[i] ?? 0) + 1; last[i] = on; }
  }
  return { worst: Math.max(0, ...count.filter(Boolean)), changes, late };
}
// Squares of one letter in a drawing of w x h, otherwise see-through: [letter, column, row, columns, rows].
const picture = (w, h, ...blocks) => rows(w, h, Object.fromEntries(blocks.flatMap(([ch, c, r, n, m]) => Array.from({ length: n * m }, (_, i) => [`${c + i % n},${r + Math.floor(i / n)}`, ch]))));
const TWO = { ...NOTHING, w: '#C05030' }, BODY = ['K', 4, 0, 12, 8], ribbons = more => ({ hanging: { parts: [{ at: [5, 8], art: art(2, 8) }, { at: [12, 8], art: art(2, 8) }], ...more } });
const EDGE = picture(28, 16, ['K', 10, 7, 8, 8], ['w', 19, 3, 4, 4]);
const MOVES_AT_REST = {
  'ribbons that swing in 2.4 seconds': [picture(20, 20, BODY), ribbons()],
  'ribbons that swing in 10 seconds': [picture(20, 20, BODY), ribbons({ every: 10000 })],
  'a part at its edge that goes for 10 seconds at a time': [EDGE, { blink: { letter: 'w', off: 'z', period: 10000 } }],
  'a part at its edge that flickers': [EDGE, { flicker: { every: 500, frames: [{}, { w: 'z' }] } }],
  'a gap that is closed in one of its two looks only': [picture(30, 12, ['K', 0, 0, 6, 12], ['K', 12, 0, 6, 12]), { variants: { wide: { art: picture(30, 12, ['K', 0, 0, 6, 12], ['K', 16, 0, 6, 12]) } }, cycle: { variants: ['', 'wide'], every: 1000 } }],
};
function steady(t, design) {
  const { worst, late } = rest(one(design), 32), bare = rest(one(design), 32, () => 33, { forgets: true });
  assert.ok(worst <= 1, `a point switches ${worst} times`);
  assert.equal(late, 0, 'what is sent changes after 12 seconds');
  assert.ok(bare.late > 0, 'its edge does come and go');
  t.diagnostic(`frame by frame ${bare.changes} changes in 32 s, and a point switches ${bare.worst} times`);
}
for (const [what, [front, more]] of Object.entries(MOVES_AT_REST)) test(`a still pointer at its edge: ${what}`, t => {
  const { design, notes } = cleanDesign(drawn(front, more, TWO), { made: true });
  assert.deepEqual(notes, []);
  steady(t, design);
});
test('a still pointer at its edge: the companion with ribbons that the desktop\'s live test takes', t => {
  const { design, locked } = readMade(readFileSync(new URL('../desktop/tests/live/ribbons.json', import.meta.url), 'utf8'), { id: 'my-ribbons00001' });
  assert.ok(design && !locked, 'the app opens the file');
  steady(t, design);
});
test('the places where the desktop\'s live test clicks: each part that is seen, around and between them, and an edge that comes and goes', () => {
  const at = (me, [right, down]) => takes(me, { x: me.x + right * me.s, y: me.y + down * me.s });
  const live = ({ id, file }) => one(readMade(readFileSync(file, 'utf8'), { id }).design, 3);
  const after = (me, seconds, look) => { for (let ms = 0; ms < seconds * 1000; ms += 33) { now += 33; drawCompanion(me, now); look?.(); } };
  const corners = live(CORNERS);
  after(corners, 13);
  const squares = middles(draw(corners)), far = ([right, down]) => Math.min(...squares.map(p => Math.hypot(p.x - corners.x - right * corners.s, p.y - corners.y - down * corners.s))) / corners.s;
  const boxes = clickBoxes(corners.hit), boxAt = ([right, down]) => boxes.findIndex(b => { const x = corners.x + right * corners.s - b.x, y = corners.y + down * corners.s - b.y; return x >= 0 && y >= 0 && x < b.width && y < b.height; });
  assert.equal(boxes.length, 4);
  assert.deepEqual(CORNERS.seen.map(boxAt).sort(), [0, 1, 2, 3], 'one place on each');
  assert.ok(CORNERS.bare.length >= 6);
  for (const place of CORNERS.bare) assert.ok(!at(corners, place) && far(place) > 5, `${place}`);
  // The edge: frame by frame a still pointer would switch again and again there. Beside it nothing ever is.
  let last = null, bare = 0;
  const ribbons = live(RIBBONS);
  after(ribbons, 20, () => { const on = at(ribbons, RIBBONS.edge); if (last !== null && on !== last) bare++; last = on; ribbons.hit = null; });
  assert.ok(bare > 10, `${bare} times`);
  after(ribbons, 13);
  after(ribbons, 20, () => assert.deepEqual([at(ribbons, RIBBONS.edge), at(ribbons, RIBBONS.beside)], [true, false]));
});

test('one of ours that stays put: no point around it switches twice, and nothing new is sent after 12 seconds', t => {
  // (Drawn as the desktop does at rest, desktop/app/pacing.js: three times a second, thirty for a moment after
  // anything changed and while it bobs or has a quick animation.)
  let changes = 0;
  const wrong = [], seconds = ALL ? 60 : 32;
  for (const id of cast) for (const how of ['stand', 'sit', 'asleep']) {
    const me = one(ours(id));
    pose(me, { sit: how !== 'stand', ...(how === 'asleep' && { eyes: 'sleep' }) }, ['front', 1]);
    me.sleeping = how === 'asleep';
    const { bob, cycle, hanging } = me.design.body, quick = (bob && how === 'stand') || hanging || cycle?.every < 300;
    let shown = 0, changed = 0;
    const got = rest(me, seconds, ms => {
      const shows = me.rig.px.reduce((sum, [c, r, tag]) => (sum * 31 + c * 7 + r * 13 + tag.charCodeAt(tag.length - 1)) | 0, me.hit.lift);
      if (shows !== shown) changed = ms;
      shown = shows;
      me.pose.blink = ms % 3500 < 130;
      if (me.sleeping) me.pose.breath = Math.floor(ms / 1800) % 2 === 1;
      return quick || ms - changed < 120 ? 33 : 333;
    });
    changes += got.changes;
    if (got.worst > 1 || got.late) wrong.push(`${id}, ${how}: a point switches ${got.worst} times, ${got.late} changes after 12 seconds`);
  }
  assert.deepEqual(wrong, []);
  t.diagnostic(`${changes} changes of what is sent in ${seconds} s, of ${cast.length} companions standing, sitting and asleep`);
});

// The cells of 2 x 2 squares that may take clicks, worked out from what was painted: with something seen in them, in a
// gap between two of those (along a row, then down a column), or at most 4 cells from one. Gives those that do and
// aren't, of the blocks of n x n of them its rectangles are made of.
function mayTake(me, seen, n = blockOf(me)) {
  const { x, y, s } = me.hit, most = Math.max(3, Math.ceil(12 / s / 2) - 1), on = new Set(), at = (i, j) => i * 1000 + j, may = new Set();
  for (const p of middles(seen)) on.add(at(Math.floor((p.y - y) / s / 2), Math.floor((p.x - x) / s / 2)));
  const closed = new Set(on), close = step => { for (const from of [...closed]) for (let n = most; n > 0; n--) if (closed.has(from + (n + 1) * step)) for (let k = 1; k <= n; k++) closed.add(from + k * step); };
  close(1); close(1000);
  for (const cell of closed) may.add(cell);
  for (const cell of on) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) may.add(cell + at(i, j));
  const wrong = [];
  for (const [l, t, r, b] of me.hit.parts) for (let i = t / 2; i < b / 2; i += n) for (let j = l / 2; j < r / 2; j += n) {
    if (!Array.from({ length: n * n }, (_, k) => may.has(at(i + Math.floor(k / n), j + k % n))).some(Boolean)) wrong.push([i, j]);
  }
  return wrong;
}
test('a spot that took clicks before is never far from what is seen now, whatever comes and goes', () => {
  // Two squares that stay, and two between and below them that come and go: the gap between those two is far from the
  // ones that stay. Then drawings made by chance that change what they look like in their place.
  const stay = [['K', 0, 0, 2, 2], ['K', 24, 0, 2, 2]], bridge = clean(drawn(picture(26, 12, ...stay, ['K', 8, 8, 2, 2], ['K', 16, 8, 2, 2]), { variants: { less: { art: picture(26, 12, ...stay) } }, cycle: { variants: ['', 'less'], every: 1000 } }));
  const check = (what, design) => {
    const me = one(design), looks = [null, ...Object.keys(design.body.variants || {}).slice(0, 4)];
    pose(me, {}, WAYS[0]);
    for (let i = 0; i < 24; i++) {
      now += 700;
      if (i % 4 === 3 && design !== bridge) Object.assign(me.pose, POSES[(i >> 2) % POSES.length], { variant: looks[(i >> 2) % looks.length] });
      const wrong = mayTake(me, draw(me));
      assert.deepEqual(wrong, [], `${what}, frame ${i}: ${me.hit.parts.length} parts`);
    }
  };
  check('the bridge', bridge);
  for (let seed = START; seed < START + CHANCE; seed++) {
    let design;
    try { design = clean(randomDesign(seed)); } catch { continue; }
    check(`made by chance ${seed}`, design);
  }
});

test('what it showed takes clicks for 12 seconds more, near what it shows now, until it moves', () => {
  const four = ['K', 14, 15, 2, 2], look = c => drawn(picture(30, 30, four), { variants: { a: { art: picture(30, 30, four, ['K', c, 15, 1, 1]) } } });
  for (const [c, kept] of [[20, true], [29, false]]) {
    const me = one(clean(look(c)));
    const show = () => { me.pose.variant = 'a'; const at = middles(draw(me)).sort((p, q) => q.x - p.x)[0]; assert.ok(takes(me, at)); me.pose.variant = null; return at; };
    const at = show();
    now += 11900; draw(me);
    assert.equal(takes(me, at), kept, 'after 11.9 seconds');
    now += 200; draw(me);
    assert.equal(takes(me, at), false, 'after 12.1 seconds');
    show(); draw(me);
    assert.equal(takes(me, at), kept);
    me.x += 200; draw(me); me.x -= 200; draw(me);
    assert.equal(takes(me, at), false, 'it has moved');
  }
});

test('turned to its other side in its place, the old one lets clicks through after 12 seconds', () => {
  const me = one(clean(drawn(picture(20, 12, ['K', 5, 0, 10, 12]), { side: { art: picture(20, 12, ['K', 5, 0, 10, 12], ['K', 16, 5, 3, 3]) } })));
  pose(me, {}, ['side', 1]);
  const at = middles(draw(me)).reduce((p, q) => (q.x > p.x ? q : p));
  me.face = -1;
  for (const [ms, kept] of [[33, true], [11800, true], [300, false]]) { now += ms; const seen = draw(me); assert.ok(nearest(seen, at) > 2 * me.s, 'nothing of it is there now'); assert.equal(takes(me, at), kept); }
});

test('a flash of 5 seconds in 4 minutes takes clicks for 12 seconds more, not until the next one', () => {
  const dots = picture(30, 12, ['K', 0, 0, 2, 2], ['K', 14, 0, 2, 2], ['K', 28, 0, 2, 2]), names = Array.from({ length: 47 }, (_, i) => `a${i}`);
  const { design, notes } = cleanDesign(drawn(dots, { variants: Object.fromEntries(names.map((name, i) => [name, i ? { arms: false } : { art: art(30, 12) }])), cycle: { variants: ['', ...names], every: 5000 } }), { made: true });
  assert.deepEqual(notes, []);
  const me = one(design), at = { x: 600 - 5 * me.s, y: 700 - 6 * me.s };
  let last = -Infinity, flashes = 0;
  for (let i = 0; i < 600; i++) {
    now += 500;
    const shows = nearest(draw(me), at) === 0;
    if (shows && now - last > 1000) flashes++;
    if (shows) last = now;
    assert.equal(takes(me, at), now - last < 12000, `${(now - last) / 1000} seconds after it was seen`);
  }
  assert.ok(flashes, 'there was one');
});

// ---------- more rectangles than a host takes ----------
const lost = (me, seen) => middles(seen).filter(at => !takes(me, at)).length;
// Slanted from corner to corner, 7 squares thick: in cells of 2 x 2 its edges take a rectangle for every two rows.
const slanted = is => Array.from({ length: 48 }, (_, r) => Array.from({ length: 48 }, (_, c) => (is(c, r) ? 'K' : 'z')).join(''));
const cross = thick => slanted((c, r) => Math.abs(c - r) <= thick || Math.abs(47 - c - r) <= thick), X = cross(3), DIAMOND = slanted((c, r) => Math.abs(Math.abs(c - 23.5) + Math.abs(r - 23.5) - 20) <= 3);

test('a large X takes a click on all that can be seen of it, with a hat on and with what it showed before too', () => {
  const showing = look => clean(drawn(X, { head: { cols: [12, 35] }, variants: { look: { art: look } }, cycle: { variants: ['', 'look'], every: 1000 } }));
  const me = one(showing(DIAMOND)), random = randomFrom(4);
  for (const head of ['none', 'tophat', 'nightcap']) for (const [i, place] of PLACES.entries()) {
    pose(me, {}, ['front', 1], place);
    me.outfit = { head, body: 'none' };
    for (let k = 0; k < 4; k++) {                        // (first by itself, then with the look before it)
      const seen = draw(me), what = `${head}, place ${i}, look ${k}`, none = lost(me, seen);
      assert.equal(none, 0, `${what}: ${none} of ${seen.length} squares take no click`);
      assert.ok(me.hit.parts.length <= 24, `${what}: ${me.hit.parts.length} parts`);
      if (!k) assert.deepEqual(blocked(me, seen, random).wrong, [], what);
      now += 1000;
    }
  }
  const { worst, late } = rest(one(showing(cross(1))), 20);
  assert.deepEqual([worst <= 1, late], [true, 0], 'as it gets thinner and thicker in its place, nothing changes once it has shown both');
});

test('ours need no larger cells, with a hat on and right after another look or side of theirs', t => {
  let most = 0;
  for (const id of cast) {
    const design = ours(id), me = one(design), looks = [null, ...new Set([design.body, design.body.side].flatMap(view => Object.keys(view?.variants || {})))];
    for (const head of ['tophat', 'nightcap']) {
      pose(me, {}, ['front', 1]);
      for (const variant of looks.slice(0, ALL ? Infinity : 8)) for (const way of WAYS) {
        resetPose(me); me.pose.variant = variant; me.outfit = { head, body: 'none' };
        setShape(me, way[0] === 'side' ? 'side' : 'normal', ...way); snapShape(me);
        now += 200;
        const seen = draw(me), what = `${id}, ${head}, ${variant}, ${way}`;
        assert.ok(lost(me, seen) <= seen.length * 0.005, `${what}: ${lost(me, seen)} of ${seen.length} squares take no click`);
        assert.deepEqual(mayTake(me, seen, 1), [], what);
        most = Math.max(most, me.hit.parts.length);
      }
    }
  }
  t.diagnostic(`at most ${most} parts`);
});

test('a drawing in 25 pieces takes a click on each, in 24 parts at most', t => {
  const dots = {};
  for (let r = 0; r < 48; r += 10) for (let c = 0; c < 48; c += 10) dots[`${c},${r}`] = 'K';
  for (let r = 20; r < 26; r++) for (let c = 20; c < 26; c++) dots[`${c},${r}`] = 'K';
  const me = one(clean(drawn(rows(48, 48, dots)))), seen = draw(me);
  assert.ok(clickBoxes(me.hit).length <= 24);
  assert.equal(lost(me, seen), 0);
  assert.deepEqual(blocked(me, seen, randomFrom(2)).wrong, []);
  const start = performance.now();
  for (let i = 0; i < 50; i++) { now += 33; drawCompanion(me, now); }
  t.diagnostic(`${((performance.now() - start) / 50).toFixed(2)} ms to draw it once`);
});

test('in 25 pieces of which one comes and goes, the others keep where they take clicks', () => {
  // (With 24 of them small cells would do, with 25 they don't.)
  const dots = {};
  for (let r = 0; r < 48; r += 10) for (let c = 0; c < 48; c += 10) dots[`${c},${r}`] = 'K';
  const all = rows(48, 48, dots), less = rows(48, 48, { ...dots, '40,40': 'z' });
  const me = one(clean(drawn(all, { variants: { less: { art: less } }, cycle: { variants: ['', 'less'], every: 1000 } })));
  // Every square around it that is more than 9 from the piece that comes and goes: whether it takes a click.
  const around = Array.from({ length: 60 * 60 }, (_, i) => [i % 60 - 30, Math.floor(i / 60) - 54]).filter(([c, r]) => Math.max(Math.abs(c - 16), Math.abs(r + 8)) > 9);
  const others = () => around.map(([c, r]) => +takes(me, { x: me.hit.x + (c + 0.5) * me.hit.s, y: me.hit.y + (r + 0.5) * me.hit.s })).join('');
  const shown = new Set(), kept = new Set();
  for (let i = 0; i < 150; i++) { now += 200; const seen = draw(me); shown.add(seen.length); if (i > 10) kept.add(others()); }
  assert.deepEqual([...shown].sort((a, b) => a - b), [24, 25], 'one comes and goes');
  assert.equal(kept.size, 1, 'the others stay as they are');
  // Once the piece stays away, it takes 12 seconds until small cells do again.
  me.pose.variant = 'less';
  draw(me);
  const coarse = me.hit.block;
  for (let i = 0; i < 65; i++) { now += 200; draw(me); }
  assert.ok(coarse > 1 && me.hit.block === 1, `${coarse} cells to a side, then ${me.hit.block}`);
});

test('the larger cells of the look before are not kept where they would be too many', () => {
  // Nine times the same picture, 24 squares apart across and 32 down: small squares that need cells of 8 x 8 at first, then
  // blocks of 3 x 17 with one square beside them, 18 rectangles in small cells and 27 in large ones.
  const motif = (x, y, first) => {
    const col = Math.floor(x / 24), row = Math.floor(y / 32), c = x % 24, r = y % 32;
    if (col > 2 || row > 2 || (first && col === 2 && row === 2)) return '.';
    return (first ? (c === 0 && (r === 0 || r === 16)) || (r === 8 && (c === 2 || c === 12)) : (c <= 2 && r <= 16) || (c === 12 && r === 8)) ? 'K' : '.';
  };
  const picture = first => {
    const patch = (x, y) => Array.from({ length: 48 }, (_, r) => Array.from({ length: 48 }, (_, c) => motif(x + c, y + r, first)).join(''));
    return { art: patch(0, 0), behind: [[48, 0, patch(48, 0)], [0, 48, patch(0, 48)], [48, 48, patch(48, 48)]] };
  };
  const { art, behind } = picture(true), { design } = cleanDesign(drawn(art, { behind, variants: { other: picture(false) } }), { made: true });
  const me = one(design);
  assert.equal(lost(me, draw(me)), 0);
  const before = me.hit.block;
  me.pose.variant = 'other';
  now += 100;
  const seen = draw(me);
  assert.deepEqual([before, me.hit.block, seen.length, lost(me, seen)], [4, 1, 468, 0]);
});

test('in more than 24 pieces so far apart that no larger cells help, the largest take clicks', () => {
  // Like a chessboard of 8 x 8 squares, one square seen in the middle of each dark field: 18 in its drawing, 6 on either side of it.
  const board = w => Object.fromEntries(Array.from({ length: 6 }, (_, r) => Array.from({ length: w }, (_, c) => c).filter(c => c % 16 === (r % 2) * 8 + 4).map(c => [`${c},${r * 8 + 4}`, 'K'])).flat());
  const big = Object.fromEntries(Array.from({ length: 36 }, (_, i) => [`${18 + i % 6},${18 + Math.floor(i / 6)}`, 'K']));
  const { design, notes } = cleanDesign(drawn(rows(48, 48, { ...board(48), ...big }), { behind: [[-16, 0, rows(13, 48, board(13))], [48, 0, rows(13, 48, board(13))]] }), { made: true });
  assert.deepEqual(notes, []);
  const me = one(design), seen = draw(me);
  assert.equal(seen.length, 29 + 36);
  assert.equal(clickBoxes(me.hit).length, 24);
  assert.equal(lost(me, seen), 6, 'six of one square each');
});

// ---------- through the runtime ----------
test('real presses: nothing seen, nothing taken, and no region; ours is taken where it is seen', async () => {
  const live = await startLive({ designs: { bit: ours('bit') }, options: { companions: ['bit'], alive: false, gatherings: 'never' }, surfaces: [] });
  let regions = [];
  live.runtime.on('hitRegions', list => { regions = list; });
  const press = at => { const id = live.input({ type: 'down', pointerId: 9, ...at }); if (id) live.input({ type: 'cancel', pointerId: 9, ...at }); return id; };
  const screen = Array.from({ length: 96 }, (_, i) => ({ x: 50 + (i % 12) * 100, y: 50 + Math.floor(i / 12) * 100 }));
  try {
    await live.step(30);
    const seen = [];
    live.runtime.on('frame', () => { if (!seen.length) seen.push(...middles(painted(live.canvas.getContext('2d'), SEEN))); });
    await live.step(1);
    assert.equal(press(seen[Math.floor(seen.length / 2)]), 'bit');
    await live.runtime.setOnScreen('bit', false);
    await live.step(60);
    for (const [what, design] of BAD.slice(0, 3)) {
      await live.runtime.addDesign({ ...clean(design), id: 'made' });
      await live.runtime.setOnScreen('made', true);
      await live.step(180);
      assert.ok(live.all.made?.bbox && live.all.made.alpha === 1, `${what}: it is there`);
      const taken = screen.filter(press).length;
      assert.ok(taken <= 1, `${what}: takes ${taken} of 96 places`);
      if (what !== BAD[0][0]) { assert.equal(taken, 0, what); await live.step(1); assert.deepEqual(regions, [], `${what}: no region`); }
      else assert.ok(regions[0].parts.length >= 1 && regions[0].parts.length <= 4 && regions[0].parts.every(q => q.width < 40 && q.height < 40), JSON.stringify(regions));
      await live.runtime.removeDesign('made');
      await live.step(60);
    }
    assert.deepEqual([live.failed(), live.errors], [[], []]);
  } finally { await live.stop(); }
});

test('of two at the same place the one in front is taken, and one nobody can see isn\'t', async () => {
  for (const top of ['bit', 'robot']) {
    const live = await startLive({ designs: { bit: ours('bit'), robot: ours('robot') }, options: { companions: ['bit', 'robot'], topCompanion: top, alive: false, gatherings: 'never' }, surfaces: [] });
    const { bit, robot } = live.all, other = top === 'bit' ? 'robot' : 'bit', press = at => { const id = live.input({ type: 'down', pointerId: 9, ...at }); if (id) live.input({ type: 'cancel', pointerId: 9, ...at }); return id; };
    let got = [];
    // (Asked right after a frame is drawn, before anybody moves on.)
    live.runtime.on('frame', () => {
      if (!bit.hit || !robot.hit || got.length) return;
      Object.assign(robot, { hit: { ...robot.hit, x: bit.hit.x, y: bit.hit.y, pivot: bit.hit.pivot } });
      const at = { x: bit.hit.x, y: bit.hit.y - 4 * bit.s };
      assert.ok(takesClick(bit.hit, at.x, at.y) && takesClick(robot.hit, at.x, at.y));
      got.push(press(at));
      live.all[top].alpha = 0.4; got.push(press(at));
      live.all[other].alpha = 0.4; got.push(press(at));
    });
    try {
      await live.step(30);
      assert.deepEqual(got, [top, other, false]);
    } finally { await live.stop(); }
  }
});
