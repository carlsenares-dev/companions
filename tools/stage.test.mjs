// The live preview's world, tour and failures (maker/stage-world.js, stage-show.js) with the real runtime
// on a pretend clock. The frame, its messages and the drawing are checked in the browsers: check-stage.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PaintedCanvas, design, pretendClock } from './live-runtime.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { createShow } from '../maker/stage-show.js';
import { fitStage, sizesFor } from '../maker/stage-world.js';

const SIZES = [[340, 220], [340, 200], [320, 130]];
const badDrawing = () => { const d = design('bit'); return { ...d, name: 'Bad drawing', body: { ...d.body, eyes: [null] } }; };
const badMove = () => { const d = design('bit'); return { ...d, name: 'Bad move', moves: { ...d.moves, idle: ['bamboo'] } }; };
const badMoves = () => ({ ...design('bit'), name: 'Bad moves', moves: { idle: ['nosuchmove'] } });   // can't be had
const named = name => ({ ...design('bit'), name });

// A preview without its frame. `told` is what it says to the editor.
async function open(t, [width, height] = SIZES[0], { unit = 1, check = async d => ({ design: d, notes: [] }), away = [], slow = null } = {}) {
  const { clock, step, until } = pretendClock(), told = [], random = Math.random, consoleError = console.error;
  Math.random = randomFrom(seedOf(`${t.name}${width}`));
  console.error = () => {};
  const space = { width, height, dpr: 1, unit }, last = type => told.findLast(m => m.type === type);
  let fit = null, calls = 0, count = 0;
  const show = createShow({ canvas: new PaintedCanvas(), clock, check, view: () => space, scenery: now => { fit = now; },
    tell: (type, data) => told.push({ type, ...data }), bring: async ids => { await slow; if (ids.some(id => away.includes(id))) throw new Error('away'); return Object.fromEntries(ids.map(id => [id, design(id)])); } });
  t.after(async () => {
    const gone = show.destroy();
    await step(20); await gone;
    Object.assign(console, { error: consoleError }); Math.random = random;
  });
  const me = () => show.runtime()?.inspect.cast.find(c => c.design.id === 'stage');
  return { show, step, until, told, last, me, space, fit: () => fit,
    put: d => { show.show(++count, JSON.stringify(d)); return count; },
    shown: n => until(() => last('shown')?.design === n),
    async play(key) { const call = ++calls; show.play(key, call); await until(() => told.some(m => m.call === call), 3000); return told.find(m => m.call === call); } };
}

test('the size: whole pixels, as large as leaves room for the shelves, a jump and what it wears', () => {
  const sizes = sizesFor(1), body = { up: 14, side: 7, rows: 17, rise: 5 };
  assert.deepEqual([sizes.min, sizes.max], [2, 7]);
  for (const [width, height] of SIZES) {
    const { size, still, floor, shelves, above } = fitStage({ width, height }, body, sizes);
    assert.ok(!still && Number.isInteger(size) && size > 2, `${width}x${height}: ${size}`);
    assert.equal(shelves.length, 2);
    for (const { x1, x2, y } of shelves) {
      assert.ok(x1 >= 0 && x2 <= width && y < floor.y && y - body.rows * size >= 0, `a shelf at ${x1} to ${x2}, ${y}`);
      assert.ok((floor.y - y) / size <= 13, 'a hop reaches it from the floor');
    }
    assert.ok(shelves[1].x1 - shelves[0].x2 >= 8 * size, 'a gap between them');
    assert.ok(above >= body.rise);
    const taller = fitStage({ width, height }, { ...body, up: 40, rows: 43 }, sizes);
    assert.ok(taller.size < size, 'a tall hat makes it smaller');
  }
  const high = fitStage({ width: 340, height: 130 }, { ...body, up: 52, rows: 55 }, sizes);
  assert.deepEqual([high.still, high.size, high.shelves.length], [false, 2, 0], 'too tall for shelves: only the floor');
  assert.equal(fitStage({ width: 340, height: 130 }, { ...body, up: 80, rows: 83 }, sizes).still, true, 'too tall for the frame: a still picture');
});

test('every size there is, is a whole number of the screen\'s pixels', () => {
  for (const unit of [1, 1.25, 1.5, 1.75, 2.25, 2.5]) {
    const { min, max, pixelScale, option } = sizesFor(unit);
    assert.ok(max >= min + 5, `${unit}: ${min} to ${max}`);
    for (let size = min; size <= max; size++) assert.equal(Math.round(option(size) * pixelScale), size, `${size} at ${unit}`);
  }
});

for (const [id, who] of [['bit', 'Bit'], ['jellyfish', 'one that floats'], ['cactus', 'one without legs'], ['krampus', 'a tall one']]) {
  test(`the tour of ${who}: along the floor, up to a shelf and down, always in the picture`, async t => {
    for (const size of SIZES) await t.test(size.join('x'), async t => {
      const { put, shown, step, me, told, fit } = await open(t, size), [width, height] = size;
      assert.ok(await shown(put(design(id))));
      const xs = [], rests = new Set();
      for (let i = 0; i < 1800; i++) {                         // a minute
        await step();
        const { bbox: b, x, anchor, moving } = me();
        assert.ok(b.l >= 0 && b.t >= 0 && b.r <= width && b.b <= height, `out of the picture at ${JSON.stringify(b)}`);
        xs.push(x);
        if (anchor && !moving) rests.add(anchor.ledge.id.split(':')[0]);
      }
      assert.ok(Math.max(...xs) - Math.min(...xs) > width / 3, 'it gets about');
      assert.ok(rests.has('floor') && (rests.has('shelf') || !fit().shelves.length), [...rests].join());
      assert.deepEqual(told.filter(m => m.type === 'failed'), []);
    });
  });
}

test('a pest is met on the floor, also when it is asked for on a shelf', async t => {
  const { show, put, shown, step, me, until, play } = await open(t);
  show.tour(false);
  await shown(put(design('bit')));
  await step(60);
  assert.equal((await play('far')).played, true);
  assert.match(me().anchor.ledge.id, /^shelf/);
  assert.equal((await play('pests:bug')).played, true);
  assert.ok(await until(() => me().idle));
});

test('a move that needs more height than there is: not in the tour, and "room" when asked for', async t => {
  const { show, put, shown, last, play } = await open(t, SIZES[2]);
  show.tour(false);
  await shown(put(design('bit')));
  const { keys, noRoom } = last('shown');
  assert.ok(noRoom.includes('fight.duel') && !noRoom.includes('far') && keys.includes('fight.duel'), noRoom.join());
  assert.deepEqual(await play('fight.duel'), { type: 'played', call: 1, played: false, reason: 'room' });
});

test('a design that throws while drawn: named, and the one before is back', async t => {
  const { show, put, shown, last, me, until, told, step } = await open(t);
  const first = put(badDrawing());
  assert.ok(await until(() => last('failed')));
  show.refit(); show.wear({ hat: 'crown' });                   // (nothing there that could fail again)
  await step(10);
  assert.deepEqual([last('failed').design, last('failed').empty, me()], [first, true, undefined], 'there is none before the first');
  assert.ok(await shown(put(named('Good'))));
  const bad = put(badDrawing());
  assert.ok(await until(() => last('failed').design === bad));
  assert.equal(last('failed').empty, false);
  assert.ok(await until(() => me()?.design.name === 'Good'));
  await step(100);
  assert.ok(!told.some(m => m.type === 'shown' && m.design === bad), 'it never counted as good');
  assert.equal(told.filter(m => m.type === 'failed').length, 2);
});

test('... also when a newer one is waiting that is refused, or whose moves are not there', async t => {
  const check = async d => { if (d.refuse) throw Object.assign(new Error('no'), { code: 'test' }); return { design: d, notes: [] }; };
  const { show, put, shown, last, me, until, step } = await open(t, SIZES[0], { check });
  assert.ok(await shown(put(named('Good'))));
  for (const [newer, answer] of [[{ ...named('Refused'), refuse: true }, 'refused'], [badMoves(), 'failed']]) {
    let n = 0;
    // The newer one comes while the bad one takes the good one's place.
    const stop = show.runtime().on('change', ({ type, how }) => { if (type === 'designs' && how === 'replaced' && !n) n = put(newer); });
    const bad = put(badDrawing());
    assert.ok(await until(() => n && last(answer)?.design === n), answer);
    stop();
    assert.equal(n, bad + 1);
    assert.equal(last('failed').empty, false);
    assert.ok(await until(() => me()?.design.name === 'Good'), `${answer}: the good one is back`);
    await step(30);
    assert.equal(me()?.design.name, 'Good');
  }
});

test('a first design whose moves are not there is named once, and the next one is shown', async t => {
  const { put, shown, last, until, told, step } = await open(t), n = put(badMoves());
  assert.ok(await until(() => last('failed')));
  await step(30);
  assert.deepEqual(told.filter(m => m.type === 'failed').map(m => [m.design, m.empty]), [[n, true]]);
  assert.ok(await shown(put(named('Next'))));
});

test('too big for the frame, after one that failed: the still picture is there and said', async t => {
  const { put, last, until, shown } = await open(t, [60, 20]);
  put(badDrawing());
  assert.ok(await until(() => last('failed')));
  assert.ok(await shown(put(named('Next'))));
  assert.equal(last('shown').still, true);
});

test('while it rests no design is looked at, and afterwards only the newest', async t => {
  const checked = [], check = async d => { checked.push(d.name); if (d.refuse) throw Object.assign(new Error('no'), { code: 'test' }); return { design: d, notes: [] }; };
  const { show, put, shown, me, last, until, step, told } = await open(t, SIZES[0], { check });
  show.rest(true);
  put(named('First'));
  await step(30);
  assert.deepEqual([checked, !show.runtime()], [[], true], 'not even the first');
  show.rest(false);
  assert.ok(await shown(1));
  show.rest(true);
  const before = told.length;
  for (const name of ['Second', 'Third']) { put(named(name)); await step(30); }
  assert.deepEqual([checked, told.length, me().design.name], [['First'], before, 'First']);
  show.play('far', 99);
  await step(5);
  assert.deepEqual(last('played'), { type: 'played', call: 99, played: false, reason: 'paused' });
  show.rest(false);
  assert.ok(await shown(3));
  assert.deepEqual([checked, me().design.name], [['First', 'Third'], 'Third']);
  // One that came before the rest and is still being checked when it begins.
  const n = put(named('Fourth'));
  show.rest(true);
  await step(30);
  assert.equal(me().design.name, 'Third');
  show.rest(false);
  assert.ok(await shown(n));
  show.rest(true);
  const refused = put({ ...named('Refused'), refuse: true });
  await step(30);
  assert.equal(last('refused'), undefined);
  show.rest(false);
  assert.ok(await until(() => last('refused')?.design === refused));
});

test('its own thing with a friend brings that one along, who leaves again; without, it does it alone', async t => {
  for (const away of [[], ['santa']]) await t.test(away.length ? 'nobody comes' : 'Santa comes', async t => {
    const { show, put, shown, until, last } = await open(t, SIZES[0], { away }), all = [];
    show.tour(false);
    assert.ok(await shown(put(design('elf'))));
    show.play('helpsanta', 99);
    let together = false;
    assert.ok(await until(() => {
      const { cast } = show.runtime().inspect, santa = cast.find(c => c.design.id === 'santa');
      together ||= !!santa?.pose.grip || !!santa && cast.some(c => c.carry);
      all.push(cast.length);
      return last('played')?.call === 99;
    }, 3000));
    assert.equal(last('played').played, true);
    assert.deepEqual([Math.max(...all), together], away.length ? [1, false] : [2, true]);
    assert.ok(await until(() => show.runtime().getCompanions().length === 1, 3000), 'and leaves');
  });
});

test('a friend who comes late does not interrupt what was asked for since', async t => {
  let come;
  const slow = new Promise(done => { come = done; }), { show, put, shown, step, until, told } = await open(t, SIZES[0], { slow });
  const answer = call => told.find(m => m.type === 'played' && m.call === call);
  show.tour(false);
  assert.ok(await shown(put(design('elf'))));
  show.play('helpsanta', 98);
  await step(5);
  show.play('far', 99);
  await step(5);
  come();
  assert.ok(await until(() => answer(98) && answer(99), 3000));
  assert.deepEqual([answer(98).played, answer(98).reason, answer(99).played], [false, 'replaced', true]);
});

test('a move that throws: named, the design is back without it, and the second time it is not', async t => {
  const { show, put, shown, last, me, until, play, step } = await open(t);
  show.tour(false);
  const n = put(badMove());
  assert.ok(await shown(n));
  assert.equal((await play('bamboo')).played, false);
  const { design, key, empty } = last('failed');
  assert.deepEqual({ design, key, empty }, { design: n, key: 'bamboo', empty: false });
  assert.ok(await until(() => me()?.design.name === 'Bad move'));
  await step(30);
  assert.equal((await play('bamboo')).reason, 'failed');
  assert.equal((await play('dance.sway')).played, true);
  // What it does by itself throws, outside any move: back once, then the stage stays empty.
  for (const empty of [false, true]) {
    me().pose.swap = () => { throw new Error('broken'); };
    assert.ok(await until(() => last('failed').key === null && last('failed').empty === empty));
    await step(30);
  }
  assert.equal(me(), undefined);
  assert.deepEqual((await play('dance.sway')).reason, 'empty');
  assert.ok(await shown(put(named('Next'))), 'the next design is shown');
});

test('many designs at once: the last one counts', async t => {
  const checked = [];
  const { put, shown, me, told } = await open(t, SIZES[0], { check: async d => { checked.push(d.name); return { design: d, notes: [] }; } });
  await shown(put(named('First')));
  let n;
  for (let i = 0; i < 20; i++) n = put(named(`Number ${i}`));
  assert.ok(await shown(n));
  assert.equal(me().design.name, 'Number 19');
  assert.ok(checked.length <= 3, checked.join());
  assert.deepEqual(told.filter(m => m.type === 'shown').map(m => m.design), [1, n]);
});

test('asked to blink, its eyes are shut for a moment, long enough to be seen, and then open', async t => {
  const { show, put, shown, me, step } = await open(t);
  show.blink();                                                // (nobody is there yet)
  show.tour(false);
  await shown(put(named('First')));
  await step(40);
  me().nextBlink = Infinity;                                   // (not by itself meanwhile)
  me().pose.blink = false;
  show.blink();
  let shut = 0;
  for (let i = 0; i < 60; i++) { await step(1); if (me().pose.blink) shut++; if (!me().pose.blink && shut) break; }
  assert.ok(shut >= 8 && shut <= 16, `${shut} frames`);
  assert.equal(me().pose.blink, false);
});

test('a hat, a skin and another size of the frame: worked out again, and kept for the next design', async t => {
  const { show, put, shown, me, fit, space, step } = await open(t, [340, 120]);
  await shown(put(named('First')));
  const bare = fit().size;
  show.wear({ hat: 'tophat', skin: 'galaxy' });
  assert.ok(fit().size < bare, `${bare}, then ${fit().size}`);
  await shown(put(named('Second')));
  assert.equal(me().outfit.head, 'tophat');
  show.wear({ hat: 'constructor', skin: 'constructor' });
  assert.equal(me().outfit.head, 'none');
  await step(5);
  Object.assign(space, { width: 200, height: 70 });
  show.refit();
  assert.ok(fit().size < bare);
  await step(200);
  assert.ok(me().bbox.b <= 70 && me().bbox.t >= 0 && me().bbox.r <= 200);
});

test('with less motion set in the system it stands until it is asked for something', async t => {
  const { show, put, shown, step, me, told, play, until, last } = await open(t);
  show.reducedMotion(true);
  await shown(put(design('bit')));
  await step(30);
  const { x } = me();
  await step(600);
  assert.equal(me().x, x);
  assert.ok(!told.some(m => m.type === 'playing'));
  assert.equal((await play('dance.sway')).played, true);
  await step(300);
  assert.equal(me().x, x);
  // A new design in the middle of a move: that is over, and it's held still again.
  show.play('dance.sway', 99);
  assert.ok(await until(() => last('playing').key));
  const bobbing = { ...design('bit'), body: { ...design('bit').body, bob: [2, 400] } };
  await shown(put(bobbing));
  await step(100);
  const tops = new Set();
  for (let i = 0; i < 30; i++) { await step(); tops.add(me().bbox.b); }
  assert.equal(tops.size, 1);
  show.tour(true);
  assert.ok(await until(() => me().x !== x));
});
