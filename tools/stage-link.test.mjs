// The editor's end of the live preview (maker/stage-link.js) on a page that is only pretended: what it sends to
// the frame and when, with the frame's answers given by the test. The real frame is checked in the browsers:
// check-stage.mjs.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { createStage } from '../maker/stage-link.js';

// A page with one preview. frames: every frame there was, each with what it `got`. say(type, data): the newest
// frame says something. pass(ms): time goes by.
function open(t, check = async design => { if (design.refuse) throw Object.assign(new Error('no'), { code: 'here' }); return { design, notes: [] }; }) {
  let now = 0, hear = null, look = null;
  const frames = [], said = [], checked = [], were = {};
  const put = (name, value) => { were[name] = Object.getOwnPropertyDescriptor(globalThis, name); Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); };
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  put('performance', { now: () => now });
  put('location', { origin: 'https://app.test' });
  put('document', { hidden: false, addEventListener() {}, removeEventListener() {}, createElement() {
    const got = [], frame = { got, style: {}, remove() { frame.gone = true; }, contentWindow: { postMessage(data) { got.push(data); } } };
    return frame;
  } });
  put('IntersectionObserver', class { constructor(listener) { look = listener; } observe() {} unobserve() {} disconnect() {} });
  put('addEventListener', (_, listener) => { hear = listener; });
  put('removeEventListener', () => {});
  const stage = createStage({ append: frame => frames.push(frame) }, {
    check(design) { checked.push(design.name); return check(design); },
    onState: ({ state, design }) => said.push(design ? `${state} ${design}` : state),
    onRefused: ({ design }) => said.push(`refused ${design}`), onFailed: ({ design, code }) => { said.push(`${code} ${design}`); box.failed?.(); } });
  t.after(() => {
    stage.destroy();
    for (const [name, was] of Object.entries(were)) if (was) Object.defineProperty(globalThis, name, was); else delete globalThis[name];
  });
  const frame = () => frames.at(-1);
  const box = { stage, frames, said, checked,
    designs: () => frame().got.filter(m => m.type === 'design').map(m => JSON.parse(m.text).name),
    async say(type, data = {}) {
      hear({ source: frame().contentWindow, origin: location.origin, data: { stage: Number(new URL(frame().src).hash.slice(1)), type, ...data } });
      await setImmediate();
    },
    async pass(ms) { for (let i = 0; i < ms; i += 50) { now += 50; t.mock.timers.tick(50); await setImmediate(); } },
    seen(on) { look([{ isIntersecting: on }]); },
    // A preview that has drawn a first design, and one whose frame then stopped answering.
    async first() { await box.say('ready'); const n = stage.show({ name: 'First' }); await box.pass(200); await box.say('shown', { design: n }); return n; },
    async lost() { const before = frame(); for (let i = 0; i < 100 && frame() === before; i++) await box.pass(100); assert.notEqual(frame(), before, 'loaded again'); } };
  return box;
}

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
