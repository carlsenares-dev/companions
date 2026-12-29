// The editor's end of the live preview (maker/stage-link.js) on a page that is only pretended: what it sends to
// the frame and when, with the frame's answers given by the test. The real frame is checked in the browsers:
// check-stage.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import { createStage } from '../maker/stage-link.js';

// A page with one preview. frames: every frame there was, each with what it `got`. say(type, data): the newest
// frame says something. pass(ms): time goes by.
function open(t, check = async design => { if (design.refuse) throw Object.assign(new Error('no'), { code: 'here' }); return { design, notes: [] }; }) {
  let now = 0, hear = null, look = null;
  const frames = [], said = [], checked = [], looks = [], states = [], were = {};
  const put = (name, value) => { were[name] = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); };
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  put('performance', { now: () => now });
  put('location', { origin: 'https://app.test' });
  put('document', { hidden: false, addEventListener() {}, removeEventListener() {}, createElement() {
    const got = [], frame = { got, style: {}, getBoundingClientRect: () => ({ left: 100, top: 50, width: 340, height: 220 }), remove() { frame.gone = true; }, contentWindow: { postMessage(data) { got.push(data); } } };
    return frame;
  } });
  put('IntersectionObserver', class { constructor(listener) { look = listener; } observe() {} unobserve() {} disconnect() {} });
  put('addEventListener', (_, listener) => { hear = listener; });
  put('removeEventListener', () => {});
  const over = new EventTarget(), stage = createStage(Object.assign(over, { append: frame => frames.push(frame) }), {
    check(design) { checked.push(design.name); return check(design); },
    onState: ({ state, design, look, key, reason }) => { states.push({ state, key, reason }); if (state === 'picture') looks.push(look); else said.push(design ? `${state} ${design}` : state); },
    onRefused: ({ design }) => said.push(`refused ${design}`), onFailed: ({ design, code }) => { said.push(`${code} ${design}`); box.failed?.(); } });
  t.after(() => {
    stage.destroy();
    for (const [name, was] of Object.entries(were)) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name];
  });
  const frame = () => frames.at(-1);
  const box = { stage, frames, said, checked, looks, states,
    // A pointer over what is around the frame, and where the newest frame was told it is.
    points(clientX, clientY, pointerType = 'mouse') { over.dispatchEvent(Object.assign(new Event('pointermove'), { clientX, clientY, pointerType })); }, leaves: () => over.dispatchEvent(new Event('pointerleave')),
    pointed: () => frame().got.filter(m => m.type === 'pointer').map(m => m.at?.join() ?? null),
    designs: () => frame().got.filter(m => m.type === 'design').map(m => JSON.parse(m.text).name),
    async say(type, data = {}) {
      hear({ source: frame().contentWindow, origin: location.origin, data: { stage: Number(new URL(frame().src).hash.slice(1)), type, ...data } });
      await setImmediate();
    },
    async pass(ms) { for (let i = 0; i < ms; i += 50) { now += 50; t.mock.timers.tick(50); await setImmediate(); } },
    seen(on) { look([{ isIntersecting: on }]); },
    // A preview that has drawn a first design, and one whose frame then stopped answering.
    async first() { await box.say('ready'); const n = stage.show({ name: 'First' }); await box.pass(200); await box.say('shown', { design: n }); return n; },
    async lost() { const before = frame(); for (let i = 0; i < 300 && frame() === before; i++) await box.pass(100); assert.notEqual(frame(), before, 'loaded again'); } };
  return box;
}

test('the stage keeps the block and its pixels across a reload and accepts an empty list', async t => {
  const { stage, frames, first, lost, say } = open(t);
  const { block } = JSON.parse(await readFile(new URL('./blocks/stripe.json', import.meta.url)));
  const choice = 'block:' + block.id;
  const last = () => frames.at(-1).got.findLast(one => one.type === 'wear');
  stage.wear({ block: choice, blocks: [block] });
  await first();
  assert.deepEqual([last().block, last().blocks], [choice, [block]]);
  await lost();
  await say('ready');
  assert.deepEqual([last().block, last().blocks], [choice, [block]]);
  stage.wear({ block: choice, blocks: [] });
  assert.deepEqual([last().block, last().blocks], [choice, []]);
});

test('loaded again while a newer design waits: the last good one is there first', async t => {
  const { stage, said, checked, designs, first, lost, say, pass } = open(t);
  assert.equal(await first(), 1);
  await lost();
  said.length = checked.length = 0;
  stage.show({ name: 'Second', refuse: true });
  await say('ready'); await pass(1000);
  assert.deepEqual([designs(), checked], [['First'], []], 'the newer one waits until that is drawn');
  await say('shown', { design: 1 }); await pass(200);
  assert.deepEqual([designs(), said], [['First'], ['shown 1', 'refused 2']], 'refused, it changes nothing in the frame');
  await lost();
  stage.show({ name: 'Third' });
  await say('ready'); await say('shown', { design: 1 }); await pass(200);
  assert.deepEqual(designs(), ['First', 'Third']);
});

// A computer that is busy, or was asleep: no drawing can be what keeps a frame silent, since both share a thread with this page.
test('a frame that says nothing right after a new design: both are there again, and nobody calls it wrong', async t => {
  const { stage, said, designs, first, lost, say, pass } = open(t);
  await first();
  stage.show({ name: 'Second' }); await pass(200);
  said.length = 0;
  for (let time = 1; time <= 5; time++) {
    await lost();
    await say('ready'); await say('shown', { design: 1 }); await pass(200);
    assert.deepEqual(designs(), ['First', 'Second'], `time ${time}`);
  }
  await say('shown', { design: 2 });
  assert.deepEqual(said.filter(one => !/^(loading|shown)/.test(one)), []);
  assert.equal(said.at(-1), 'shown 2');
});

test('... also when a newer one is being checked at that moment: that one comes', async t => {
  let done = null;
  const { stage, designs, first, lost, say, pass } = open(t, design => (design.name === 'Third' && !done ? new Promise(answer => { done = () => answer({ design, notes: [] }); }) : Promise.resolve({ design, notes: [] })));
  await first();
  stage.show({ name: 'Second' }); await pass(200);             // (sent, and nothing is heard of it)
  stage.show({ name: 'Third' }); await pass(200);
  await lost();
  done(); await say('ready'); await say('shown', { design: 1 }); await pass(400);
  assert.equal(designs().at(-1), 'Third');
});

test('... one that takes minutes to load gets them, and the drawing waits for it', async t => {
  const { stage, frames, said, designs, say, pass } = open(t);
  stage.show({ name: 'First' });
  await pass(200_000);
  assert.ok(frames.length > 2 && frames.length < 8, `${frames.length} frames`);
  assert.deepEqual(said.filter(one => one !== 'loading'), []);
  await say('ready'); await pass(200);
  assert.deepEqual(designs(), ['First']);
});

test('... each has more time than the one before, up to a bound, and one that lived for a while begins anew', async t => {
  const { frames, first, say, pass } = open(t);
  await first();
  const silent = async () => { const before = frames.length; let ms = 0; while (frames.length === before && ms < 100_000) { await pass(500); ms += 500; } await say('ready'); await say('shown', { design: 1 }); return ms; };
  const times = [];
  for (let i = 0; i < 6; i++) times.push(await silent());
  assert.ok(times[0] <= 4500 && times.every((ms, i) => !i || ms >= times[i - 1] - 1000) && times.at(-1) > 20_000 && times.at(-1) < 30_000, times.join());
  for (let i = 0; i < 70; i++) { await pass(1000); await say('beat'); }
  assert.ok(await silent() <= 4500);
});

test('... also when the frame asks to be loaded again before a new design has its answer', async t => {
  const { stage, said, designs, first, say, pass } = open(t);
  await first();
  stage.show({ name: 'Second' });
  await pass(200);
  assert.deepEqual(designs(), ['First', 'Second']);
  await say('again');
  said.length = 0;
  await say('ready'); await say('shown', { design: 1 }); await pass(200);
  assert.deepEqual(designs(), ['First', 'Second']);
  await say('shown', { design: 2 });
  assert.deepEqual(said, ['shown 1', 'shown 2']);
});

test('... and when a newer one was refused here before the frame had answered about the one before it', async t => {
  const { stage, said, designs, first, say, pass } = open(t);
  await first();
  stage.show({ name: 'Second' });
  await pass(200);
  stage.show({ name: 'Third', refuse: true });
  await pass(200);
  assert.deepEqual([designs(), said.at(-1)], [['First', 'Second'], 'refused 3']);
  await say('again'); await say('ready'); await say('shown', { design: 1 }); await pass(200);
  assert.deepEqual(designs(), ['First', 'Second'], 'the second one is not lost');
});

test('while it rests, only the newest design is kept, and looked at when the rest is over', async t => {
  const { stage, said, checked, designs, first, pass, seen, say } = open(t);
  await first();
  const rests = { covered: on => stage.rest(on), 'out of sight': on => seen(!on),
    'in the background': on => { document.hidden = on; stage.rest(false); } };   // (the page's own event does the same)
  for (const [how, rest] of Object.entries(rests)) {
    said.length = checked.length = 0;
    const before = designs().length;
    rest(true);
    stage.show({ name: 'Left out' }); await pass(400);
    const n = stage.show({ name: how, refuse: true }); await pass(400);
    assert.deepEqual([checked, said, designs().length], [[], [], before], `${how}: nothing yet`);
    assert.deepEqual(await stage.play('far'), { played: false, reason: 'paused' });
    rest(false); await pass(200);
    assert.deepEqual([checked, said, designs().length], [[how], [`refused ${n}`], before], `${how}: afterwards`);
  }
  stage.rest(true);
  const last = stage.show({ name: 'Last' });
  stage.rest(false); await pass(200);
  await say('shown', { design: last });
  assert.deepEqual([designs().at(-1), said.at(-1)], ['Last', `shown ${last}`]);
});

test('a preview that rests from the start loads its frame, and shows its design after the rest', async t => {
  const { stage, frames, designs, pass, say } = open(t);
  stage.rest(true);
  stage.show({ name: 'First' });
  assert.equal(frames.length, 1);
  await say('ready'); await pass(400);
  assert.deepEqual(designs(), []);
  stage.rest(false); await pass(200);
  assert.deepEqual(designs(), ['First']);
});

// check(design): when each is let through is the test's to say.
function slowly(t) {
  const waiting = [], box = open(t, design => new Promise((done, fail) => waiting.push(() => (design.refuse ? fail(Object.assign(new Error('no'), { code: 'here' })) : done({ design, notes: [] })))));
  return { ...box, checks: () => waiting.length, async answer() { waiting.shift()(); await setImmediate(); } };
}
test('a check that answers when its design isn\'t the newest any more: that one isn\'t sent', async t => {
  const { stage, said, designs, checks, answer, say, pass } = slowly(t);
  await say('ready');
  stage.show({ name: 'First' }); await pass(200);
  await answer(); await say('shown', { design: 1 });
  stage.show({ name: 'Second' }); await pass(200);
  stage.show({ name: 'Third' });
  assert.equal(checks(), 1);
  await answer(); await pass(200);
  assert.deepEqual(designs(), ['First'], 'the second was overtaken');
  await answer(); await pass(200);
  assert.deepEqual(designs(), ['First', 'Third']);
  await say('shown', { design: 3 });
  assert.deepEqual(said, ['loading', 'shown 1', 'shown 3']);
});

test('drop: what is on its way doesn\'t come any more, and the one that is there goes on', async t => {
  const { stage, said, designs, checks, answer, say, pass } = slowly(t);
  await say('ready');
  assert.equal(stage.drop(), 0, 'none is there yet');
  stage.show({ name: 'First' }); await pass(200); await answer(); await say('shown', { design: 1 });
  for (const refuse of [false, true]) {
    stage.show({ name: 'Being checked', refuse }); await pass(200);
    assert.equal(checks(), 1);
    assert.equal(stage.drop(), 1);
    await answer(); await pass(400);
  }
  stage.rest(true); stage.show({ name: 'Waiting' }); assert.equal(stage.drop(), 1); stage.rest(false); await pass(400);
  assert.deepEqual([designs(), checks(), said], [['First'], 0, ['loading', 'shown 1']]);
  const n = stage.show({ name: 'Next' }); await pass(200); await answer(); await say('shown', { design: n });
  assert.deepEqual([designs(), said.at(-1)], [['First', 'Next'], `shown ${n}`]);
});

// A move that is asked for with a design. played(): what went out, with the design it went out for. how: what each was answered.
function asking(t) {
  const box = open(t), how = [];
  return { ...box, how, played: () => box.frames.at(-1).got.filter(m => m.type === 'play').map(m => `${m.key} ${m.design}`),
    ask(key, name, more) { const design = name ? box.stage.show({ name, ...more }) : box.frames.length && 1; box.stage.play(key, { design }).then(({ played, reason }) => how.push(played || reason)); return design; } };
}
test('a move for a design goes out once, when that is there, and at once when it is there already', async t => {
  const { ask, how, played, first, say, pass } = asking(t);
  await first();
  ask('hop');
  assert.deepEqual(played(), ['hop 1'], 'it is there');
  await say('played', { call: 1, played: true, reason: null });
  assert.deepEqual(how, [true]);
  const n = ask('hop', 'Second');
  await pass(200);
  assert.deepEqual(played(), ['hop 1'], 'on its way');
  await say('shown', { design: n }); await say('shown', { design: n });   // (the second time because it wears something)
  assert.deepEqual(played(), ['hop 1', `hop ${n}`]);
});

test('... after a rest and in a frame that had to be loaded again too', async t => {
  const { stage, ask, how, played, first, lost, say, pass } = asking(t);
  await first();
  stage.rest(true);
  ask('hop', 'Second'); await pass(400);
  assert.deepEqual([played(), how], [[], []]);
  stage.rest(false); await pass(200); await say('shown', { design: 2 });
  assert.deepEqual(played(), ['hop 2']);
  await lost();
  ask('far', 'Third');
  await say('ready'); await say('shown', { design: 2 }); await pass(200);
  assert.deepEqual(played(), [], 'the one before is back, not the one it is for');
  await say('shown', { design: 3 });
  assert.deepEqual([played(), how], [['far 3'], ['paused']]);   // (the first was asked for in the frame that is gone)
});

test('... an older one is dropped: by a newer design, by drop(), and when its design is refused or fails', async t => {
  const { stage, ask, how, played, designs, first, say, pass } = asking(t);
  await first();
  // Three quick ones: only the last is sent, and hops.
  for (const name of ['Second', 'Third', 'Fourth']) ask('hop', name);
  await pass(400);
  assert.equal(designs().at(-1), 'Fourth');
  await say('shown', { design: 2 }); await say('shown', { design: 4 });
  assert.deepEqual([played(), how.splice(0)], [['hop 4'], ['dropped', 'dropped']]);
  // One that is in the frame when a newer one comes that nothing was asked for with.
  ask('hop', 'Fifth'); await pass(200);
  stage.show({ name: 'Undone' });
  await say('shown', { design: 5 }); await pass(200); await say('shown', { design: 6 });
  ask('hop', 'Seventh'); await pass(200); stage.drop(); await say('shown', { design: 7 });
  ask('hop', 'Eighth', { refuse: true }); await pass(200);
  ask('hop', 'Ninth'); await pass(200); await say('failed', { design: 9, key: null, text: '', empty: false }); await say('shown', { design: 7 });
  ask('hop', 'Tenth'); await pass(200); await say('refused', { design: 10 });
  assert.deepEqual([played(), how.splice(0)], [['hop 4'], Array(5).fill('dropped')]);
  ask('hop'); await pass(50);
  assert.deepEqual(how.splice(0), ['dropped'], 'for a design that was there before');
  // Two for the same one: the last.
  const n = ask('hop', 'Eleventh'); stage.play('far', { design: n }); await pass(200); await say('shown', { design: n });
  assert.deepEqual([played(), how.splice(0)], [['hop 4', `far ${n}`], ['replaced']]);
  ask('hop', 'Twelfth'); await pass(200);
  stage.destroy();
  await say('shown', { design: n + 1 }); await pass(50);
  assert.deepEqual([played().length, how], [2, ['paused', 'paused']], 'closed, none comes any more');
});

// An animation over and over. with(name, ...ids): a design that has these. loops(): what this frame was told of loops, each
// with the design it's for. how: what each was answered.
const MY = 'my-000000000001', OTHER = 'my-000000000002';
function looping(t) {
  const box = open(t), how = [];
  return { ...box, how, having: (name, ...ids) => ({ name, plays: ids.map(id => ({ id })) }),
    loops: () => box.frames.at(-1).got.filter(m => m.type === 'loop').map(m => `${m.id === null ? 'none' : m.id.at(-1)} ${m.design}`), last: () => box.frames.at(-1).got.findLast(m => m.type === 'loop'),
    ask(id, design) { box.stage.loop(id, { design }).then(({ played, reason }) => how.push(played || reason)); },
    // The frame says that it goes on over and over now.
    async goes(id) { await box.say('played', { call: box.frames.at(-1).got.findLast(m => m.type === 'loop').call, played: true, reason: null }); await box.say('looping', { design: 0, key: id, reason: null }); } };
}
test('an animation over and over: it goes out with its design once that is there, and to nobody else', async t => {
  const { stage, first, say, pass, ask, loops, how, goes, having } = looping(t);
  await first();
  const n = stage.show(having('Second', MY));
  ask(MY, n); await pass(200);
  assert.deepEqual(loops(), [], 'its design is on its way');
  await say('shown', { design: n });
  assert.deepEqual(loops(), [`1 ${n}`]);
  await goes(MY);
  assert.deepEqual(how, [true]);
  ask(MY, n); await pass(50);
  assert.deepEqual(loops(), [`1 ${n}`, `1 ${n}`], 'asked for again');
  ask(MY, n - 1); ask(OTHER, n); await pass(50);
  assert.deepEqual([how.slice(1), loops().length], [['dropped', 'unknown'], 2], 'an older design, and one that isn\'t in it');
});

test('... with a newer design on its way it goes over to that, and isn\'t dropped', async t => {
  const { stage, first, say, pass, ask, loops, how, having } = looping(t);
  await first();
  ask(MY, stage.show(having('Second', MY)));
  stage.show(having('Third', MY)); await pass(200);
  const n = stage.show(having('Fourth', MY));
  await say('shown', { design: 3 }); await pass(200); await say('shown', { design: n });
  assert.deepEqual([loops(), how], [[`1 ${n}`], []]);
  // To one without it: it isn't there.
  ask(OTHER, stage.show(having('Fifth', OTHER))); stage.show(having('Sixth', MY)); await pass(200); await say('shown', { design: 6 });
  assert.deepEqual([loops().length, how.at(-1)], [1, 'unknown']);
  // One that is refused, or fails, takes it along.
  ask(MY, stage.show({ ...having('Seventh', MY), refuse: true })); await pass(200);
  ask(MY, stage.show(having('Eighth', MY))); await pass(200); await say('failed', { design: 8, key: null, text: '', empty: false });
  ask(MY, stage.show(having('Ninth', MY))); stage.drop(); await pass(200);
  assert.deepEqual([loops().length, how.slice(-3)], [1, ['dropped', 'dropped', 'dropped']]);
});

test('... without a design: whichever is there, once nothing newer is on its way', async t => {
  const { stage, first, say, pass, ask, loops, how, having } = looping(t);
  ask(MY); await pass(50);
  await first();
  assert.deepEqual([loops(), how.splice(0)], [[], ['unknown']], 'the first has none');
  stage.show(having('Second', MY)); ask(MY); await pass(200);
  assert.deepEqual(loops(), []);
  await say('shown', { design: 2 });
  assert.deepEqual(loops(), ['1 2']);
  stage.show({ ...having('Third', MY), refuse: true }); ask(MY); await pass(200);
  assert.deepEqual(loops(), ['1 2', '1 2'], 'the one that was refused isn\'t there');
});

test('... of a thousand at once only the last goes out, and each has its answer; what isn\'t an id is refused here', async t => {
  const { stage, first, say, pass, ask, loops, how, having } = looping(t);
  await first();
  await pass(200);
  const n = stage.show(having('Second', MY, OTHER)); await pass(200); await say('shown', { design: n });
  for (let i = 0; i < 1000; i++) ask(i % 2 ? MY : OTHER, i % 3 ? n : undefined);
  await pass(50);
  assert.deepEqual([loops(), how.length, new Set(how)], [[`1 ${n}`], 999, new Set(['replaced'])]);
  how.length = 0;
  for (const id of ['', 'hop', 'my-1', MY.toUpperCase(), 5, undefined, {}, [MY], '__proto__']) ask(id, n);
  await pass(50);
  assert.deepEqual([loops().length, how], [1, Array(9).fill('unknown')]);
});

test('... null ends it, also one that hasn\'t begun, and a move takes the place of one that waits', async t => {
  const { stage, first, say, pass, ask, loops, how, goes, having } = looping(t);
  await first();
  const n = stage.show(having('Second', MY));
  ask(MY, n); ask(null); await pass(200); await say('shown', { design: n });
  assert.deepEqual([loops().filter(one => !one.startsWith('none')), how.splice(0)], [[], ['stopped', 'stopped']]);
  ask(MY, n); await pass(50); await goes(MY); ask(null); await pass(50);
  assert.ok(loops().at(-1).startsWith('none'));
  assert.deepEqual(how.splice(0), [true, 'stopped']);
  const next = stage.show(having('Third', MY));
  ask(MY, next); stage.play('hop', { design: next }); await pass(200); await say('shown', { design: next });
  assert.deepEqual([loops().at(-1).startsWith('none'), how], [true, ['replaced']]);
});

// pictures: a design with that many of them in MY. begins(): what the last design that went out brought along.
const pictures = (name, n) => ({ name, plays: [{ id: MY, steps: Array.from({ length: n }, (_, i) => [`${MY}-${i}`, 100]) }] });
test('... the picture it is to begin with goes along with its design, and with the answer to it', async t => {
  const { stage, frames, first, say, pass, last, goes } = looping(t), begins = () => frames.at(-1).got.findLast(m => m.type === 'design').begins;
  const ask = (n, picture, id = MY) => { stage.loop(id, { design: n, picture }); };
  await first();
  assert.equal(begins(), undefined);
  for (const picture of [4, 0]) {
    const n = stage.show(pictures('Five', 5)); ask(n, picture); await pass(200);
    assert.deepEqual(begins(), { id: MY, picture });
    await say('shown', { design: n });
    assert.deepEqual([last().design, last().picture], [n, picture]);
    await goes(MY);
  }
  // Without a design it's for the newest.
  let n = stage.show(pictures('Five', 5)); ask(undefined, 2); await pass(200);
  assert.deepEqual(begins(), { id: MY, picture: 2 });
  await say('shown', { design: n });
  assert.equal(last().picture, 2);
  // It goes over to a newer one with the animation, and the last that was asked for counts.
  ask(stage.show(pictures('Five', 5)), 1); n = stage.show(pictures('Four', 4)); await pass(200);
  assert.deepEqual(begins(), { id: MY, picture: 1 });
  await say('shown', { design: n });
  n = stage.show(pictures('Five', 5)); ask(n, 1); ask(n, 3); await pass(200);
  assert.deepEqual(begins(), { id: MY, picture: 3 });
  await say('shown', { design: n });
  // The next design has no part in it.
  n = stage.show(pictures('Five', 5)); await pass(200); await say('shown', { design: n });
  assert.equal(begins(), undefined);
  // Asked for once its design is there.
  ask(n, 2); await pass(50);
  assert.deepEqual([last().design, last().picture], [n, 2]);
});

test('... what isn\'t the number of one of its pictures doesn\'t go out', async t => {
  const { stage, frames, first, say, pass, last } = looping(t), designs = () => frames.at(-1).got.filter(m => m.type === 'design');
  await first();
  for (const [picture, design] of [...[-1, 5, 1.5, NaN, Infinity, '1', '', null, true, {}, [1]].map(picture => [picture, pictures('Five', 5)]), [0, { name: 'None', plays: [{ id: MY }] }], [2, { name: 'Another', plays: [{ id: OTHER, steps: [1, 2, 3] }] }]]) {
    const n = stage.show(design); stage.loop(MY, { design: n, picture }); await pass(200);
    assert.equal(designs().at(-1).design, n);
    assert.equal('begins' in designs().at(-1), false, String(picture));
    await say('shown', { design: n });
    if (design.plays[0].id === MY) assert.deepEqual([last().design, 'picture' in last()], [n, false], String(picture));
  }
});

test('... a frame that is loaded again gets its last good design without it, and then the picture', async t => {
  const { stage, frames, first, say, pass, goes, last } = looping(t);
  await first();
  const n = stage.show(pictures('Five', 5)); stage.loop(MY, { design: n }); await pass(200); await say('shown', { design: n }); await goes(MY);
  await say('again');
  stage.loop(MY, { design: n, picture: 3 });
  await say('ready'); await pass(200);
  assert.equal(frames.at(-1).got.find(m => m.type === 'design').begins, undefined);
  await say('shown', { design: n }); await pass(50);
  assert.deepEqual([last().id, last().picture], [MY, 3]);
});

test('... which picture of it is on is passed on when it is another one, and none is once its frame is gone', async t => {
  const { stage, first, say, pass, goes, lost, looks } = looping(t);
  await first();
  const n = stage.show(pictures('Five', 5)); stage.loop(MY, { design: n }); await pass(200); await say('shown', { design: n }); await goes(MY);
  for (const look of [`${MY}-0`, `${MY}-0`, `${MY}-1`, null, null, `${MY}-12`]) await say('picture', { look });
  assert.deepEqual(looks.splice(0), [`${MY}-0`, `${MY}-1`, null, `${MY}-12`]);
  for (const look of ['my-1', MY, `${MY}-`, `${MY}-x`, `${MY}-1 `, 'crown', 5, {}, [`${MY}-1`], undefined, '__proto__']) await say('picture', { look });
  assert.deepEqual(looks.splice(0), [null], 'what is no picture is none');
  await say('picture', { look: `${MY}-2` });
  await lost();
  assert.deepEqual(looks.splice(0), [`${MY}-2`, null]);
  await say('ready'); await say('shown', { design: n }); await say('picture', { look: `${MY}-2` });
  stage.destroy();
  assert.deepEqual(looks, [`${MY}-2`], 'closed, it says nothing');
});

test('... stopped, or in the way of a move, while its frame is loaded again: it is said that it is over', async t => {
  for (const [reason, does] of [['stopped', ({ stage }) => stage.loop(null)], ['replaced', ({ stage }) => stage.play('hop')]]) await t.test(reason, async t => {
    const box = looping(t), { stage, first, say, pass, ask, goes, having, loops, states } = box;
    await first();
    const n = stage.show(having('Second', MY));
    ask(MY, n); await pass(200); await say('shown', { design: n }); await goes(MY);
    await say('again'); await say('ready');
    does(box);
    await say('shown', { design: n }); await pass(200);
    assert.deepEqual(states.filter(({ state }) => state === 'looping').map(({ key, reason }) => [key, reason]), [[MY, null], [null, reason]], 'once');
    assert.ok(!loops().some(loop => loop.startsWith('1')), 'and it doesn\'t go on');
  });
});

test('... during a rest it waits, and begins after it', async t => {
  const { stage, first, say, pass, ask, loops, how, having } = looping(t);
  await first();
  stage.show(having('Second', MY)); await pass(200); await say('shown', { design: 2 });
  stage.rest(true); ask(MY, 2); await pass(400);
  assert.deepEqual([loops(), how], [[], []]);
  stage.rest(false); await pass(50);
  assert.deepEqual(loops(), ['1 2']);
});

test('... a frame that is loaded again on another screen goes on with it, before anything newer', async t => {
  const { stage, frames, first, say, pass, ask, loops, designs, goes, last, having } = looping(t);
  await first();
  stage.show(having('Second', MY)); await pass(200); await say('shown', { design: 2 });
  ask(MY, 2); await pass(50); await goes(MY);
  await say('again');
  assert.equal(frames.length, 2);
  stage.show(having('Third', MY));
  await say('ready'); await pass(200);
  assert.deepEqual([designs(), loops()], [['Second'], []]);
  await say('shown', { design: 2 });
  assert.deepEqual([loops(), last().call], [['1 2'], 0]);
  await pass(200);
  assert.deepEqual(designs(), ['Second', 'Third']);
  // One that was over by then isn't begun again.
  await say('looping', { design: 3, key: null, reason: 'gone' }); await say('shown', { design: 3 });
  await say('again'); await say('ready'); await say('shown', { design: 3 }); await pass(200);
  assert.deepEqual(loops(), []);
});

test('... in a frame that says nothing any more it isn\'t to blame: the next one goes on with it', async t => {
  const { stage, said, first, say, pass, ask, loops, goes, lost, having } = looping(t);
  await first();
  stage.show(having('Second', MY)); await pass(200); await say('shown', { design: 2 });
  ask(MY, 2); await pass(50); await goes(MY);
  said.length = 0;
  await lost();
  await say('ready'); await say('shown', { design: 2 }); await pass(400);
  assert.deepEqual([loops(), said.filter(one => !one.startsWith('loading'))], [['1 2'], ['shown 2']]);
  // The same while its first picture is still awaited.
  ask(MY, 2); await pass(50); await lost();
  await say('ready'); await say('shown', { design: 2 }); await pass(200);
  assert.deepEqual(loops(), ['1 2']);
});

test('... stopped while its frame says nothing any more, it stays stopped in the next one', async t => {
  const { stage, states, first, say, pass, ask, loops, goes, lost, having } = looping(t);
  await first();
  stage.show(having('Second', MY)); await pass(200); await say('shown', { design: 2 });
  ask(MY, 2); await pass(50); await goes(MY);
  await pass(1500);
  stage.loop(null);
  await lost();
  assert.deepEqual(states.findLast(({ state }) => state === 'looping'), { state: 'looping', key: null, reason: 'stopped' }, 'and that is said');
  await say('ready'); await say('shown', { design: 2 }); await pass(400);
  assert.deepEqual(loops(), []);
});

test('... what a frame says of it that can\'t be is taken for nothing, and closed there is no more of it', async t => {
  const { stage, frames, first, say, pass, ask, loops, how, having } = looping(t);
  await first();
  stage.show(having('Second', MY)); await pass(200); await say('shown', { design: 2 });
  for (const key of ['hop', 5, {}, undefined]) await say('looping', { design: 2, key, reason: null });
  await say('played', { call: 77, played: true, reason: null });
  await say('again'); await say('ready'); await say('shown', { design: 2 }); await pass(200);
  assert.deepEqual(loops(), [], 'none of these was one');
  ask(MY, 2); await pass(50);
  stage.destroy(); await pass(50);
  ask(MY, 2); ask(null); await pass(50);
  assert.deepEqual([how, frames.length], [['paused', 'paused', 'paused'], 2]);
});

test('closed while it tells of a failure, it says nothing after that', async t => {
  const box = open(t), { stage, said, first, say } = box;
  await first();
  said.length = 0;
  box.failed = () => stage.destroy();
  await say('failed', { design: 1, key: null, text: '', empty: true });
  assert.deepEqual(said, ['error 1']);
});

test('closed, it does nothing any more', async t => {
  const { stage, frames, said, first, pass } = open(t);
  await first();
  stage.destroy();
  const [{ got }] = frames, before = got.length;
  said.length = 0;
  const late = stage.show({ name: 'Late' });
  assert.deepEqual([frames.length, late], [1, 0], 'no new frame');
  stage.wear({ hat: 'crown' }); stage.blink(); stage.ground('dark'); stage.tour(true); stage.rest(true); stage.rest(false);
  assert.deepEqual(await Promise.race([stage.play('far'), pass(500)]), { played: false, reason: 'paused' });
  await pass(500);
  assert.deepEqual([got.length, said], [before, []]);
});

test('the frame is told where a pointer is over it, a finger is none, and one that is loaded again hears of it too', async t => {
  const { stage, points, leaves, pointed, first, lost, say } = open(t);
  points(110, 60);
  assert.deepEqual(pointed(), [], 'not before it listens');
  await first();
  assert.deepEqual(pointed(), ['10,10']);
  points(439, 269); points(440, 100); points(450, 100); points(99, 60); leaves();
  assert.deepEqual(pointed(), ['10,10', '339,219', null], 'beside it is not in it, and that is said once');
  points(200, 100, 'touch');
  assert.equal(pointed().length, 3);
  points(200, 100);
  await lost(); await say('ready');
  assert.deepEqual(pointed(), ['100,50']);
  const before = pointed().length;
  stage.destroy(); points(300, 100);
  assert.equal(pointed().length, before);
});
