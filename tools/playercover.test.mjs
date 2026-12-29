// The rules of the cover of blocks round a bed (engine/abilities/playercover.js): how it is built, worked on, blown open, set on fire and filled again.
//
//   node --test tools/playercover.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { COVERS, MATERIALS, coverOf, makeCover } from '../engine/abilities/playercover.js';

const SIZES = [[2, 26], [1, 20]], each = go => { for (const kind of COVERS) for (const [room, many] of SIZES) for (const dir of [1, -1]) go(kind, room, dir, many); };
const place = b => b && `${b.at},${b.up},${b.near}`, places = list => list.map(place).sort(), said = b => b && `${b.of} ${place(b)}`;
// One that stands whole, and what it has told since.
function built(kind, more = {}) {
  const told = [], cover = makeCover(kind, { changed: (how, list, now) => told.push([how, list.length, now]), ...more });
  for (const b of cover.beats.flat()) assert.ok(cover.put(b, 0));
  told.length = 0;
  return Object.assign(cover, { told });
}
const now = { t: 0 };
// Works on a block to its end, a frame every 16 ms. Gives how long it took.
function digs(cover, b, by = 'one', pace = 1) {
  const from = now.t;
  for (;;) { const done = cover.works(by, b, now.t, pace); assert.notEqual(done, null, said(b)); cover.frame(now.t); if (done === 1) return now.t - from; now.t += 16; }
}

test('each cover has its places once, all round the bed and never in it, and its layers are of what they should be', () => each((kind, room, dir, many) => {
  const list = coverOf(kind, room, dir);
  assert.equal(new Set(list.map(place)).size, many);
  assert.deepEqual(places(list), places(coverOf('wool', 2 - (room < 2), 1)));
  assert.ok(!list.some(b => !b.up && !b.near && (b.at === 0 || b.at === 1)), 'the bed is there');
  for (const b of list) assert.ok(MATERIALS[b.of]);
  const kinds = layer => [...new Set(list.filter(b => b.layer === layer && !(kind === 'hotdog' && (b.at < 0 || b.at > 1))).map(b => b.of))];
  assert.deepEqual([kinds(1), kinds(2)], { wool: [['wool'], ['wool']], hotdog: [['planks'], ['wool']], stone: [['stone'], ['wool']], glass: [['stone'], ['glass']], obsidian: [['obsidian'], ['wool']] }[kind]);
}));

test('it is built from the inside out, the back first and the front last, and no block hangs in the air', () => each((kind, room, dir) => {
  const cover = makeCover(kind, { room, dir }), order = cover.beats.flat(), stage = b => (b.near < 0 ? 0 : b.near > 0 ? 3 : b.up ? 2 : 1);
  assert.deepEqual(order, cover.blocks);
  for (let i = 1; i < order.length; i++) { const [a, b] = [order[i - 1], order[i]]; assert.ok(a.layer < b.layer || a.layer === b.layer && stage(a) <= stage(b), `${place(a)} before ${place(b)}`); }
  // (Above the bed it lies on that, and on its neighbors.)
  for (const b of order) { assert.ok(!b.up || cover.block(b.at, b.up - 1, b.near)?.there || !b.near && (b.at === 0 || b.at === 1), `${place(b)} on nothing`); cover.put(b, 0); }
  assert.ok(cover.whole());
  assert.equal(order.at(-1).at, dir > 0 ? 1 : 0, 'the last one shuts it where the other one comes from');
  // Two in one beat only where nobody sees them.
  for (const beat of cover.beats.filter(beat => beat.length > 1)) for (const b of beat) assert.ok(b.near < 0 && b.layer === 2);
  assert.ok(cover.beats.length <= 23);
}));

test('nothing is put where a block is already, nor where somebody is; behind the bed nobody is in the way', () => {
  let who = null;
  const cover = makeCover('stone', { taken: b => place(b) === who }), front = cover.block(2, 0, 1), back = cover.block(0, 0, -1);
  who = place(front); assert.equal(cover.put(front, 5), false); assert.equal(front.there, false);
  who = place(back); assert.equal(cover.put(back, 5), true);
  who = null; assert.equal(cover.put(front, 6), true); assert.equal(cover.put(front, 7), false);
  assert.equal(front.since, 6);
});

test('the way in from each side and from above: every block of it can be got at when its turn comes, and at its end lies the bed', () => each((kind, room, dir) => {
  for (const [way, c] of [[1, null], [-1, null], [0, 0], [0, 1]]) {
    const cover = built(kind, { room, dir }), taken = [];
    for (let b; (b = cover.next(way, c));) {
      assert.ok(cover.open(b), said(b));
      const nearer = o => c === null ? !o.up && (o.at - b.at) * way > 0 : o.at === c && o.up > b.up;
      assert.deepEqual(places(cover.blocks.filter(o => o.there && o.near >= 0 && nearer(o))), [], said(b));
      assert.ok(cover.inFront(b), said(b));
      digs(cover, b); taken.push(b);
    }
    if (c === null) for (const b of taken) assert.ok(way > 0 ? b.at >= 1 : b.at <= 0, 'only its own side');
    const col = c ?? (way > 0 ? 1 : 0);
    assert.ok(!cover.blocks.some(b => b.there && b.at === col && (c === null ? !b.up && b.near > 0 : b.up && !b.near)), 'the bed lies open');
    assert.ok(!cover.blocks.some(b => b.there && b.at === col && !b.up && b.near > 0), 'a full half of the bed faces the viewer');
    assert.equal(taken.length, room + 3);
    // (What is inside is on the way, in every kind of it.)
    assert.ok(taken.some(b => b.layer === 1), said(taken.at(-1)));
  }
  const cover = built(kind, { room, dir });
  assert.deepEqual(cover.route(-1).map(b => b.at), cover.route(1).map(b => 1 - b.at));
}));

test('how long each kind takes, and how much quicker with more pace', () => {
  for (const [kind, ways] of [['wool', { wool: 300 }], ['hotdog', { planks: 440 }], ['glass', { glass: 440, stone: 440 }], ['obsidian', { wool: 300, obsidian: 1900 }]]) {
    const cover = built(kind), seen = {};
    for (let b; (b = cover.next(1));) { const { of } = b; seen[of] = digs(cover, b); }
    for (const [of, ms] of Object.entries(ways)) assert.ok(seen[of] >= ms && seen[of] < ms + 17, `${of}: ${seen[of]}`);
  }
  const cover = built('obsidian');
  for (let k = 0; k < 4; k++) digs(cover, cover.next(1));
  const ms = digs(cover, cover.next(1), 'one', 4 / 3);
  assert.ok(ms >= 1425 && ms < 1442, `${ms}`);
});

test('work that is not gone on with leaves nothing, in the same frame, and begins again from nothing', () => {
  const cover = built('stone'), [first, second] = cover.route(1);
  const step = b => { const done = cover.works('one', b, now.t); cover.frame(now.t); now.t += 16; return done; };
  for (let k = 0; k < 16; k++) step(first);
  assert.ok(cover.worn(first) > 0.7);
  // Not worked on in this frame.
  cover.frame(now.t);
  assert.deepEqual([cover.worn(first), first.there], [0, true]);
  assert.ok(step(first) < 0.05);
  for (let k = 0; k < 16; k++) step(first);
  // Another block, and somebody who stops.
  step(second);
  assert.equal(cover.worn(first), 0);
  cover.stops('other'); assert.equal(cover.worn(second), 0, 'it has only just begun');
  step(second); assert.ok(cover.worn(second) > 0);
  cover.stops('one'); assert.equal(cover.worn(second), 0);
  assert.deepEqual([cover.told.length, cover.whole()], [0, true]);
});

test('one at a time works on it, and only where one gets at it', () => {
  const cover = built('obsidian'), [first, , , wool, core] = cover.route(1);
  assert.equal(cover.works('one', core, now.t), null, 'behind the wool');
  assert.equal(cover.works('one', first, now.t), 0);
  assert.equal(cover.works('two', wool, now.t), null);
  cover.frame(now.t); cover.frame(now.t + 16);
  assert.equal(cover.works('two', wool, now.t + 16), 0);
  digs(cover, wool, 'two');
  assert.equal(cover.works('two', wool, now.t), null, 'it is out');
  assert.equal(cover.works('two', core, now.t), 0);
});

test('what is worked on while something else takes it out: that is the end of the work, and nothing of it is counted for the next one', () => {
  const cover = built('wool'), b = cover.route(1).at(-2);
  for (let k = 0; k < 10; k++) { cover.works('one', b, now.t += 16); cover.frame(now.t); }
  assert.ok(cover.blast({ at: 2, up: 0, near: 2 }, now.t).includes(b));
  assert.deepEqual([cover.worn(b), cover.works('one', b, now.t)], [0, null]);
  assert.ok(cover.fill(b, now.t));
  assert.equal(cover.works('one', b, now.t), 0);
});

test('a blast at the foot strips the end and the step above it, including wool over the hard core', () => each((kind, room, dir, many) => {
  const cover = built(kind, { room, dir }), foot = { at: dir > 0 ? 2 : -1, up: 0, near: 2 };
  const expected = cover.blocks.filter(b => b.near >= 0 && ['wool', 'planks'].includes(b.of)
    && Math.abs(foot.at - b.at) <= 1 && b.up <= 1);
  assert.deepEqual(places(cover.blast(foot, 9)), places(expected), `${kind}, ${room}`);
  assert.ok(many - expected.length >= many * 0.66);
  assert.deepEqual(cover.blast(foot, 10), []);
  if (kind === 'stone') {
    cover.blast({ at: dir > 0 ? 1 : 0, up: 0, near: 2 }, 11);
    assert.ok(cover.blocks.every(b => b.of !== 'stone' || b.there));
  }
}));

test('what stands is a shield for what is behind it, by what stood there before', () => {
  // Wool behind a pane: a hole in a glass cover filled again, and the dynamite outside.
  const cover = built('glass', { room: 1 }), [front, inner] = cover.route(1).slice(-2);
  digs(cover, front); digs(cover, inner);
  assert.ok(cover.fill(inner, now.t));
  assert.deepEqual(places(cover.blast({ at: 1, up: 0, near: 2 }, now.t)), ['1,0,1'], 'through the hole');
  assert.ok(cover.fill(inner, now.t));
  const pane = { at: 1, up: 0, near: 2 };
  assert.deepEqual(cover.blast({ at: 1, up: 0, near: 2.5 }, now.t, [pane]), [], 'a block that somebody has put there');
  // Wool shields nothing: it goes in the same moment.
  const wool = built('wool');
  assert.ok(places(wool.blast({ at: 1, up: 0, near: 2.4 }, now.t)).includes('1,0,1'));
});

test('even outside a hole the back and the bed stand, and the blast never spreads beyond its radius', () => each((kind, room, dir, many) => {
  for (let at = -room - 1; at <= 2 + room; at += 0.5) for (const up of [0, 0.5, 1, 2, 3]) for (const near of [0, 1, 2, 3]) {
    const cover = built(kind, { room, dir });
    if ([...cover.blocks, { at: 0, up: 0, near: 0 }, { at: 1, up: 0, near: 0 }].some(b => Math.hypot(b.at - at, b.up - up, b.near - near) < 0.9)) continue;   // (in it, or in the bed)
    cover.blast({ at, up, near }, 1);
    const left = cover.blocks.filter(b => b.there).length;
    assert.ok(cover.blocks.every(b => b.there || b.near >= 0 && Math.hypot(b.at - at, b.up - up) <= 1.51));
    assert.ok(left >= many / 2, `${kind} ${room} at ${at},${up},${near}: ${left}`);
    assert.ok(cover.bed);
  }
}));

test('a fire ball takes two or three of what burns, one board at the most from behind the wool, and never stone, glass or obsidian', () => {
  let boards = 0, gone = 0, burnt = 0, n = 0;
  for (let k = 0; k < 400; k++) {
    const random = randomFrom(seedOf(`fire:${k}`)), kind = COVERS[k % COVERS.length], cover = built(kind, { room: 1 + k % 2, random }), front = cover.blocks.filter(cover.inFront);
    const seen = new Set(front), from = front[Math.floor(random() * front.length)], hit = cover.fire(from, 1000), hidden = hit.gone.filter(b => !seen.has(b));
    assert.ok(hit.gone.every(b => ['wool', 'planks'].includes(b.of)), `${k}: ${hit.gone.map(said)}`);
    assert.ok(kind === 'glass' ? !hit.gone.length : hit.gone.length >= 1 && hit.gone.length <= 3, `${kind} ${k}: ${hit.gone.length}`);
    assert.ok(hidden.length <= 1 && hidden.every(b => b.of === 'planks'), `${k}: ${hidden.map(said)}`);
    assert.ok(hit.gone.every(b => Math.hypot(b.at - from.at, b.up - from.up, b.near - from.near) < 2.3));
    assert.ok(hit.burning.length >= 1 && hit.burning.length <= 3 && hit.burning.every(b => b.there && cover.inFront(b) && b.burns >= 3000 && b.burns <= 5000), `${k}`);
    boards += hidden.length; if (kind !== 'glass') { gone += hit.gone.length; n++; } burnt += hit.burning.length;
    // They burn out and are whole.
    const stood = cover.blocks.filter(b => b.there).length;
    cover.frame(2999); assert.ok(hit.burning.every(b => b.burns));
    cover.frame(5000); assert.ok(cover.blocks.every(b => !b.burns));
    assert.equal(cover.blocks.filter(b => b.there).length, stood);
  }
  assert.ok(boards > 8 && boards < 40 && gone / n > 2.1 && gone / n < 2.9 && burnt / 400 > 1.7 && burnt / 400 < 2.3, `${boards} ${gone / n} ${burnt / 400}`);
});

test('what burns can be worked on, and then it burns no more', () => {
  const cover = built('wool'), { burning: [b] } = cover.fire({ at: 1, up: 0, near: 2 }, now.t);
  digs(cover, b);
  assert.deepEqual([b.there, b.burns], [false, 0]);
  assert.ok(!cover.open(b) || cover.fill(b, now.t)); assert.equal(b.burns, 0);
});

test('an open place is filled with wool, the innermost first, whatever was there before', () => each((kind, room, dir) => {
  for (const way of [1, -1]) {
    const cover = built(kind, { room, dir }), route = cover.route(way);
    assert.deepEqual([cover.gap(way), cover.fill(cover.gap(way), 1)], [null, false], 'nothing is open');
    while (cover.next(way)) digs(cover, cover.next(way));
    for (const b of [...route].reverse()) {
      assert.equal(cover.gap(way), b);
      assert.ok(cover.fill(b, now.t));
      assert.deepEqual([b.there, b.of, cover.next(way)], [true, 'wool', b]);
    }
    assert.ok(cover.whole());
  }
  // A place that is shut in can't be filled from outside.
  const cover = built(kind, { room, dir }), [front, inner] = cover.route(1).slice(-2);
  digs(cover, front); digs(cover, inner); cover.fill(front, now.t);
  if (cover.blocks.some(b => b.there && b.at === 2 && !b.up && b.near === 1)) assert.equal(cover.fill(inner, now.t), false);
}));

test('every change is told at once, with when it was, and the bed breaks once', () => {
  const cover = built('wool'), b = cover.next(1);
  digs(cover, b); const at = now.t;
  cover.fill(b, at + 5); cover.blast({ at: 2, up: 0, near: 2 }, at + 6);
  assert.deepEqual([cover.breaks(at + 7), cover.breaks(at + 8), cover.bed], [true, false, false]);
  assert.deepEqual(cover.told, [['mined', 1, at], ['filled', 1, at + 5], ['blown', 8, at + 6], ['bed', 0, at + 7]]);
});

test('what is solid: all that is seen from here, and nothing behind the bed', () => {
  const cover = makeCover('wool');
  for (const b of cover.blocks.filter(b => b.near < 0)) cover.put(b, 0);
  assert.ok(!cover.columns.some(at => [0, 1, 2].some(up => cover.solid(at, up))));
  for (const b of cover.blocks) cover.put(b, 0);
  assert.deepEqual(cover.columns.map(at => [0, 1, 2].filter(up => cover.solid(at, up)).length), [1, 2, 3, 3, 2, 1]);
  digs(cover, cover.block(3, 0, 0)); assert.equal(cover.solid(3, 0), false);
  digs(cover, cover.block(2, 0, 1)); assert.equal(cover.solid(2, 0), true, 'the one behind it is still there');
});
