// The live preview's world, tour and failures (maker/stage-world.js, stage-show.js) with the real runtime
// on a pretend clock. The frame, its messages and the drawing are checked in the browsers: check-stage.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PaintedCanvas, design, pretendClock } from './live-runtime.mjs';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { drawing, marked } from './lib/drawn-sources.mjs';
import { pointerAt } from '../engine/pointer.js';
import { build } from '../maker/plans/free.js';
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
  let fit = null, arrow = null, calls = 0, count = 0;
  const show = createShow({ canvas: new PaintedCanvas(), clock, check, view: () => space, scenery: now => { fit = now; }, pretend: at => { arrow = at; },
    tell: (type, data) => told.push({ type, ...data }), bring: async ids => { await slow; if (ids.some(id => away.includes(id))) throw new Error('away'); return Object.fromEntries(ids.map(id => [id, design(id)])); } });
  t.after(async () => {
    const gone = show.destroy();
    await step(20); await gone;
    Object.assign(console, { error: consoleError }); Math.random = random;
  });
  const me = () => show.runtime()?.inspect.cast.find(c => c.design.id === 'stage');
  return { show, step, until, told, last, me, space, fit: () => fit, arrow: () => arrow,
    put: d => { show.show(++count, JSON.stringify(d)); return count; },
    shown: n => until(() => last('shown')?.design === n),
    async play(key) { const call = ++calls; show.play(key, call); await until(() => told.some(m => m.call === call), 3000); return told.find(m => m.call === call); } };
}

test('whatever the browser\'s language is, the preview starts without a word on the console', async t => {
  const { warn } = console, had = Object.getOwnPropertyDescriptor(globalThis, 'navigator'), said = [];
  Object.defineProperty(globalThis, 'navigator', { value: { languages: ['de-DE'] }, configurable: true });
  console.warn = (...words) => said.push(words.join(' '));
  t.after(() => { console.warn = warn; if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator; });
  const { put, shown } = await open(t);
  assert.ok(await shown(put(design('bit'))));
  assert.deepEqual(said, []);
});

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

// (Nothing in this file may load engine/plays.js itself: in the frame nobody else does.)
test('a companion that gets its first animation while it is shown goes on, and plays it', async t => {
  const HOP = 'my-000000000001', STROLL = 'my-000000000002', { step, told, me, put, shown, play } = await open(t), before = design('bit');
  const pictures = id => Object.fromEntries([0, 1].map(i => [`${id}-${i}`, { art: ['aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa', 'aaaaaaaa'], arms: false, legs: [], hanging: false }]));
  const body = { kind: 'art', art: pictures(HOP)[`${HOP}-0`].art, palette: { a: '#3F8F6B' }, eyes: { style: 'none', at: [] }, legs: { cols: [2, 5], color: '#E08020' }, variants: pictures(HOP) };
  const steps = id => [[`${id}-0`, 200], [`${id}-1`, 200]], plain = { name: 'Wren', body, moves: before.moves };
  const plays = [{ id: HOP, label: 'Hop', as: 'idle', view: 'front', times: 1, steps: steps(HOP) }, { id: STROLL, label: 'Stroll', as: 'walk', view: 'front', stride: 4, steps: steps(STROLL) }];
  assert.ok(await shown(put({ ...plain, body: { ...body, variants: {} } })));
  assert.ok(await shown(put({ ...plain, body: { ...body, variants: { ...pictures(HOP), ...pictures(STROLL) } }, plays })));
  const seen = new Set();
  for (const key of [`stage.${HOP}`, 'far']) {
    let answer = null;
    play(key).then(got => { answer = got; });
    for (let i = 0; i < 4000 && !answer; i++) { await step(); if (me()?.pose.variant) seen.add(me().pose.variant); }
    assert.equal(answer?.played, true, `${key}: ${answer?.reason}`);
  }
  assert.deepEqual([...seen].sort(), [HOP, STROLL].flatMap(id => [`${id}-0`, `${id}-1`]));
  assert.deepEqual(told.filter(({ type }) => type === 'failed' || type === 'refused'), []);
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

// Where the companion hears that the pointer is, without what kind it is.
const heard = () => { const at = pointerAt(); return at && [at.x, at.y]; };
test('it plays with a pointer of ours while the person has none in here: it goes there, and then that is gone', async t => {
  for (const pointer of [undefined, 'nekochase', 'pointertag', 'fetchball']) await t.test(pointer ?? 'as everyone does', async t => {
    const { show, put, shown, me, until, told, arrow, space } = await open(t);
    assert.ok(await shown(put({ ...named('Plays'), moves: { ...design('bit').moves, pointer } })));
    show.tour(false);
    show.play('pointer', 'asked');
    assert.ok(await until(arrow), 'one is there');
    const at = { ...arrow() }, s = me().s;
    assert.ok(at.x > 0 && at.x < space.width - 16 && at.y >= 0 && at.y < space.height - 22, `all of it is in the frame: ${at.x}, ${at.y}`);
    assert.deepEqual(heard(), [at.x, at.y]);
    assert.ok(Math.abs(me().x - at.x) > 8 * s, 'it has a way to go');
    let near = Infinity;
    assert.ok(await until(() => { near = Math.min(near, Math.abs(me().x - at.x)); return told.some(m => m.call === 'asked'); }, 1500));
    assert.deepEqual([told.find(m => m.call === 'asked').played, near < 12 * s, arrow(), heard()], [true, true, null, null], `${near / s} of its pixels away at the nearest`);
  });
});

test('the person\'s own pointer takes its place while it is in here, and something else that is asked for ends it', async t => {
  const { show, put, shown, until, step, told, arrow, last } = await open(t);
  assert.ok(await shown(put({ ...named('Plays'), moves: { ...design('bit').moves, pointer: 'pointertag' } })));
  show.tour(false);
  show.pointer({ x: 40, y: 60 });
  await step(5);
  assert.deepEqual([arrow(), heard()], [null, null], 'it hears nothing of it by itself');
  show.pointer(null);
  show.play('pointer', 'first');
  assert.ok(await until(arrow));
  const ours = arrow();
  show.pointer({ x: 40, y: 60 }); await step(2);
  assert.deepEqual([arrow(), heard()], [null, [40, 60]]);
  show.pointer(null); await step(2);
  assert.deepEqual([arrow(), heard()], [ours, [ours.x, ours.y]]);
  show.play('near', 'second'); await step(2);
  assert.deepEqual([arrow(), heard()], [null, null]);
  assert.ok(await until(() => ['first', 'second'].every(call => told.some(m => m.call === call))));
  assert.deepEqual(['first', 'second'].map(call => { const { played, reason } = told.find(m => m.call === call); return [played, reason]; }), [[false, 'replaced'], [true, null]]);
  // A new drawing in the middle of it.
  show.play('pointer', 'third');
  assert.ok(await until(arrow));
  assert.ok(await shown(put(named('Next'))));
  assert.ok(await until(() => told.some(m => m.call === 'third')));
  assert.deepEqual([arrow(), heard(), last('failed')], [null, null, undefined]);
});

test('after a rest in the middle it still knows where the pointer is, ours or the person\'s own', async t => {
  for (const own of [false, true]) await t.test(own ? 'their own' : 'ours', async t => {
    const { show, put, shown, until, arrow, step } = await open(t);
    assert.ok(await shown(put({ ...named('Plays'), moves: { ...design('bit').moves, pointer: 'nekochase' } })));
    show.tour(false); await step(30);
    if (own) show.pointer({ x: 40, y: 60 });
    show.play('pointer', 'asked');
    assert.ok(await until(() => (own ? heard() : arrow()), 200));
    await step(25);
    const at = heard();
    assert.ok(at);
    show.rest(true); await step(20); show.rest(false); await step(5);
    assert.deepEqual(heard(), at);
  });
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

// One of each kind of body, as somebody draws it.
const DRAWN = {
  legs: more => drawing([...Array(7).fill('BBBBBBBB'), 'BB....BB', 'BB....BB'], { kind: 'legs', legs: marked([0, 7, 1, 8], [6, 7, 7, 8]), ...more }),
  noLegs: more => drawing(Array(8).fill('BBBBBBBB'), { kind: 'noLegs', ...more }),
  floats: more => drawing(Array(8).fill('BBBBBBBB'), { kind: 'floats', height: 3, ...more }),
};
const drawn = (kind, more) => build(DRAWN[kind](more)).design;
// Steps until it stands about again after a hop. what was seen: its heights, how high it went, and where.
async function hopped({ show, me, step }, most = 120) {
  const now = me(), at = [now.x, now.y], seen = { heights: new Set(), up: 0, moved: false, hops: 0, over: false };
  show.play('hop', 90);
  for (let i = 0, high = false; i < most && !seen.over; i++) {
    await step();
    const { jump, shape, x, y, s, idle } = me();
    if (jump > 0) { seen.heights.add(shape.bh); seen.up = Math.max(seen.up, jump / s); seen.moved ||= x !== at[0] || y !== at[1]; if (!high) seen.hops++; } else if (seen.hops) seen.heights.add(shape.bh);
    high = jump > 0;
    seen.over = idle && seen.hops > 0;
  }
  return seen;
}

for (const kind of Object.keys(DRAWN)) for (const firm of [false, true]) test(`asked to hop, ${kind}${firm ? ', firm' : ''}: once, where it stands, ${firm ? 'always as high' : 'flatter and taller'}, and the tour waits and goes on after it`, async t => {
  const box = await open(t), { put, shown, told, until, me } = box, begins = () => told.filter(m => m.type === 'playing' && m.key).length;
  box.show.play('hop', 91);                                    // (nobody is there yet)
  await shown(put(drawn(kind, firm && { firm: true })));
  const height = me().shapes.normal.bh, before = begins(), seen = await hopped(box);
  assert.deepEqual([seen.over, seen.hops, seen.moved, begins()], [true, 1, false, before]);
  assert.ok(seen.up >= 2.5, `${seen.up} rows up`);
  const heights = [...seen.heights];
  if (firm) assert.deepEqual(heights, [height]); else assert.ok(Math.min(...heights) < height && Math.max(...heights) > height, `${heights} beside ${height}`);
  assert.ok(await until(() => begins() > before), 'the tour goes on');
});

test('asked to hop in the middle of the tour, also right after a new design came: it comes down first, and hops there', async t => {
  const box = await open(t), { put, shown, until, me, fit } = box, grounds = () => [fit().floor, ...fit().shelves].map(({ y }) => y);
  await shown(put(drawn('legs')));
  for (const another of [true, false, true]) {
    assert.ok(await until(() => me().moving && !me().anchor && grounds().every(y => Math.abs(y - me().y) > 4 * me().s)), 'on its way in the air');
    if (another) await shown(put(drawn('legs', { firm: another })));
    box.show.play('hop', 92);
    assert.ok(await until(() => me().jump > 0 && me().anchor), 'it hops');
    assert.ok(grounds().includes(me().y), `on a surface: ${me().y} of ${grounds()}`);
    const at = [me().x, me().y];
    assert.ok(await until(() => me().idle));
    assert.deepEqual([me().x, me().y], at);
  }
});

test('one that sits gets up, hops and sits down again', async t => {
  const box = await open(t), { put, shown, until, me } = box;
  await shown(put(drawn('legs')));
  assert.ok(await until(() => me().pose.sit && me().idle, 4000));
  let sits = false;
  box.show.play('hop', 92);
  assert.ok(await until(() => { sits ||= me().pose.sit && me().jump > 0; return me().jump > 0; }));
  assert.ok(await until(() => { sits ||= me().pose.sit && me().jump > 0; return me().idle; }));
  assert.deepEqual([sits, me().pose.sit], [false, true]);
});

test('its own hop is the one that is played, and a leap goes a little to the side', async t => {
  const box = await open(t), { put, shown, me, fit, until } = box, one = hop => ({ ...drawn('legs'), moves: { ...drawn('legs').moves, ...(hop && { hop }) } }), seen = {};
  for (const hop of [null, 'bounce', 'leap']) {
    await shown(put(one(hop)));
    assert.ok(await until(() => me().idle && me().anchor));
    seen[hop] = await hopped(box);
    assert.deepEqual([seen[hop].over, seen[hop].hops], [true, 1], hop);
    const { x, y, shape, s } = me();
    assert.ok(x - shape.bw * s / 2 >= 0 && x + shape.bw * s / 2 <= 340 && [fit().floor, ...fit().shelves].some(on => on.y === y), `${hop}: it stands in the picture`);
  }
  assert.deepEqual([seen.null.moved, seen.bounce.moved, seen.leap.moved], [false, false, true]);
  assert.notDeepEqual([...seen.bounce.heights], [...seen.null.heights]);
});

for (const kind of ['legs', 'noLegs']) test(`asked how it walks, ${kind}: along the floor from beginning to end, from a shelf it comes down first`, async t => {
  const { show, put, shown, step, until, told, me, fit } = await open(t);
  show.tour(false);
  await shown(put(drawn(kind)));
  await step(60);
  let call = 200;
  const asked = async (key, each = () => {}) => { show.play(key, ++call); for (let i = 0; i < 1500 && !told.some(m => m.call === call); i++) { await step(); each(); } return told.find(m => m.call === call); };
  for (let round = 0; round < 3; round++) {
    if (round) for (let i = 0; i < 6 && me().anchor.ledge.id === 'floor'; i++) await asked('far');
    if (round) assert.match(me().anchor.ledge.id, /^shelf/);
    const xs = [];
    let down = false, left = false;
    const { played } = await asked('near', () => { const on = me().y === fit().floor.y; if (on) { down = true; xs.push(me().x); } else if (down) left = true; });
    assert.deepEqual([played, down, left, me().anchor.ledge.id], [true, true, false, 'floor'], `round ${round}`);
    assert.ok(Math.max(...xs) - Math.min(...xs) > 20 * me().s, `it walked ${(Math.max(...xs) - Math.min(...xs)) / me().s} of its pixels`);
  }
  assert.ok(await until(() => me().idle));
});

test('an older hop is over with the next one, a newer design, a move that is asked for or the end', async t => {
  const box = await open(t), { show, put, shown, me, step, until, told } = box;
  show.tour(false);
  await shown(put(drawn('legs')));
  await step(60);
  const answers = call => told.filter(m => m.type === 'played' && m.call === call).map(m => m.played || m.reason);
  let call = 0;
  const inTheAir = async () => { show.play('hop', ++call); assert.ok(await until(() => me().jump > 0)); };
  await inTheAir();
  assert.deepEqual((({ over, hops, moved }) => [over, hops, moved])(await hopped(box)), [true, 1, false], 'the next one');
  assert.deepEqual([answers(1), answers(90)], [['replaced'], [true]]);
  await step(60);
  assert.equal(me().jump, 0);
  await inTheAir();
  await shown(put(drawn('legs', { firm: true })));
  for (let i = 0; i < 60; i++) { await step(); assert.equal(me().jump, 0, 'a new design stands, and hops only when asked'); }
  await inTheAir();
  show.play('dance.sway', 93);
  assert.ok(await until(() => answers(93).length));
  assert.deepEqual([answers(2), answers(3), answers(93)], [['replaced'], ['replaced'], [true]]);
  show.play('dance.sway', 94); await step(10); await inTheAir(); assert.ok(await until(() => answers(4).length && answers(94).length));
  assert.deepEqual([answers(94), answers(4)], [['replaced'], [true]], 'and it ends another move');
  await step(60);
  show.rest(true); show.play('hop', 95); await step(5); show.rest(false); await step(60);
  assert.deepEqual(answers(95), ['paused']);
  assert.equal(me().jump, 0, 'covered, nobody would see it');
  await inTheAir();
  const before = told.length, gone = show.destroy();
  await step(40); await gone;
  assert.equal(told.length, before, 'nothing is said after the end');
  show.play('hop', 96); await step(10);
  assert.deepEqual(answers(96), ['empty']);
});

test('a hop that throws: named, the design is back, and it is not asked to again', async t => {
  const { show, put, shown, me, step, until, last, play } = await open(t);
  show.tour(false);
  const n = put(drawn('legs'));
  await shown(n); await step(30);
  Object.defineProperty(me(), 'jump', { get: () => 0, set(v) { if (v > 0) throw new Error('broken'); } });
  assert.equal((await play('hop')).reason, 'failed');
  assert.ok(await until(() => last('failed') && me()));
  assert.deepEqual([last('failed').design, last('failed').key, last('failed').empty], [n, 'hop', false]);
  await step(30);
  assert.equal((await play('hop')).reason, 'failed');
  assert.ok(me(), 'it stays');
});

test('with less motion set in the system it hops too, and then stands still', async t => {
  const box = await open(t), { show, put, shown, step, me, told } = box;
  show.reducedMotion(true);
  await shown(put(drawn('legs')));
  await step(30);
  const seen = await hopped(box);
  assert.deepEqual([seen.over, seen.hops, seen.heights.size > 1], [true, 1, true]);
  const { x, y } = me();
  for (let i = 0; i < 300; i++) { await step(); assert.deepEqual([me().x, me().y, me().jump], [x, y, 0]); }
  assert.ok(!told.some(m => m.type === 'playing'));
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
