// Hats that people made, on companions that run: chosen, changed, deleted and brought back, also while something else is on for a while, taken by
// the raccoon, and there from the start (runtime/index.js, runtime/first-files.js). Which can be worn by whom: hats-worn.test.mjs.
//   node --test tools/hats-live.test.mjs
import { live } from './lib/live.mjs';                        // (first: it brings what the engine needs of a page while it loads)
import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { rigOf } from '../engine/companion.js';
import { bringHats, hatHere } from '../engine/outfits.js';
import { firstFiles } from '../runtime/first-files.js';

const { hooks, sleep } = await import('../engine/acts.js'), { borrow } = await import('../engine/abilities/pickpocket.js');
const id = n => `my-${String(n).padStart(12, '0')}`, STRAW = id(1), OWN = id(2);
const hat = (which, more = {}) => ({ id: which, name: 'Straw hat', for: 'everyone', colors: { a: '#E9C46A', b: '#2A9D8F' }, rows: ['aaaaaaaaaa', '..bbbbbb..', '..aaaaaa..'], ...more });
const store = (saved = new Map()) => ({ saved, get: key => saved.get(key) ?? null, set: (key, value) => { saved.set(key, String(value)); } });
const wearing = me => me.outfit.head, numberOf = me => Number(wearing(me).split(':')[1]);
afterEach(() => bringHats([]));

test('chosen, it is worn under its name with the number and kept under its id alone, also after a restart', async () => {
  const storage = store();
  let world = await live(['bit', 'cat'], { storage });
  try {
    const { runtime } = world, me = world.me('bit'), heard = [];
    runtime.on('change', change => heard.push(change.type));
    runtime.setHats([hat(STRAW)]);
    assert.deepEqual(heard, ['hats']);
    runtime.setCompanion('bit', { outfit: { head: STRAW } });
    assert.match(wearing(me), new RegExp(`^${STRAW}:\\d+$`));
    const was = numberOf(me);
    runtime.setHats([hat(STRAW, { colors: { a: '#ffffff', b: '#000000' } })]);
    assert.notEqual(numberOf(me), was, 'it has the new one on at once');
    runtime.setCompanion('bit', { size: 1 });
    assert.deepEqual([runtime.getCompanion('bit').outfit.head, wearing(world.me('cat'))], [STRAW, 'none']);
    assert.equal(JSON.parse(storage.saved.get('companion.bit')).outfit.head, STRAW);
    assert.ok(![...storage.saved.values()].some(text => text.includes(`${STRAW}:`)), 'the name with the number is saved nowhere');
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
  bringHats([]);
  world = await live(['bit'], { storage });
  try {
    assert.deepEqual([wearing(world.me('bit')), world.runtime.getCompanion('bit').outfit.head], ['none', STRAW], 'as long as it is not here');
    world.runtime.setHats([hat(STRAW)]);
    assert.match(wearing(world.me('bit')), new RegExp(`^${STRAW}:`));
  } finally { await world.close(); }
});

// Whoever rests is drawn from what is kept of it (rigOf), which goes by the name of what it wears: without the number in that it would go on with the
// old hat until it moves.
test('a resting companion is drawn with the new one at once: same moment, same pose', async () => {
  const world = await live(['bit']);
  try {
    const { runtime } = world, me = world.me('bit'), OLD = '#E9C46A', NEW = '#123456';
    runtime.setHats([hat(STRAW)]);
    runtime.setCompanion('bit', { outfit: { head: STRAW } });
    await world.until(() => me.idle);
    const { now } = world, pose = JSON.stringify(me.pose), rig = rigOf(me, now), squares = (of, color) => of.px.filter(([, , tag]) => tag === color).length, count = squares(rig, OLD);
    assert.ok(count > 0, 'the hat is in it');
    assert.equal(rigOf(me, now), rig, 'it is kept');
    runtime.setHats([hat(STRAW)]);
    assert.equal(rigOf(me, now), rig, 'also when the very same hats come once more');
    runtime.setHats([hat(STRAW, { colors: { a: NEW, b: '#2A9D8F' } })]);
    const other = rigOf(me, now);
    assert.equal(JSON.stringify(me.pose), pose);
    assert.deepEqual([squares(other, OLD), squares(other, NEW)], [0, count]);
    runtime.setHats([]);
    assert.equal(squares(rigOf(me, now), NEW), 0);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('deleted, it is off all heads at once and stays chosen; brought back, or for them once more, it is on them again', async () => {
  const world = await live(['bit', 'cat']);
  try {
    const { runtime } = world, on = () => ['bit', 'cat'].map(who => wearing(world.me(who)) !== 'none'), chosen = () => ['bit', 'cat'].map(who => runtime.getCompanion(who).outfit.head);
    runtime.setHats([hat(STRAW)]);
    for (const who of ['bit', 'cat']) runtime.setCompanion(who, { outfit: { head: STRAW } });
    assert.deepEqual(on(), [true, true]);
    for (const [hats, want] of [[[], [false, false]], [[hat(STRAW)], [true, true]], [[hat(STRAW, { for: 'cat' })], [false, true]], [[hat(STRAW, { for: id(8) })], [false, false]], [[hat(STRAW)], [true, true]]]) {
      runtime.setHats(hats);
      assert.deepEqual([on(), chosen()], [want, [STRAW, STRAW]]);
    }
    await world.frame();
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('changed or deleted while it has another one on for a nap, it has the right one on afterwards', async () => {
  for (const [then, want] of [[[hat(STRAW, { rows: ['bbbb'] })], true], [[], false]]) {
    const world = await live(['clawd']);
    try {
      const { runtime } = world, me = world.me('clawd');
      let awake = false;
      runtime.setHats([hat(STRAW)]);
      runtime.setCompanion('clawd', { outfit: { head: STRAW } });
      await world.until(() => me.idle);
      world.place('clawd', 'window', 600);
      runtime.commands.run(me, g => sleep(g, () => awake, { bed: false, minMs: 0 }));
      await world.until(() => wearing(me) === 'nightcap');
      runtime.setHats(then);
      assert.equal(wearing(me), 'nightcap', 'what it has on for now stays on');
      awake = true;
      await world.until(() => me.idle);
      assert.equal(wearing(me), hatHere(me.design, STRAW));
      assert.equal(wearing(me) !== 'none', want);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
});

test('worn by another one for a while, it is what it is now, and is gone when it is deleted', async () => {
  const { wearForNow } = await import('../engine/settings.js'), world = await live(['bit', 'cat']);
  try {
    const { runtime } = world, me = world.me('cat');
    runtime.setHats([hat(STRAW)]);
    runtime.setCompanion('bit', { outfit: { head: STRAW } });
    wearForNow(me, { head: wearing(world.me('bit')) });
    const was = wearing(me);
    runtime.setHats([hat(STRAW, { rows: ['bb'] })]);
    assert.deepEqual([wearing(me) !== was, wearing(me)], [true, wearing(world.me('bit'))]);
    runtime.setHats([]);
    assert.equal(wearing(me), 'none');
  } finally { await world.close(); }
});

for (const [whose, takes] of [['everyone', true], ['clawd', false]]) test(`the raccoon takes ${takes ? 'a hat that is for everybody' : 'something shiny when the hat is for its friend alone'}`, async () => {
  const world = await live(['clawd', 'raccoon']);
  try {
    const { runtime } = world, me = world.me('clawd'), thief = world.me('raccoon');
    runtime.setHats([hat(STRAW, { for: whose })]);
    runtime.setCompanion('clawd', { outfit: { head: STRAW } });
    await world.until(() => me.idle && thief.idle);
    ['clawd', 'raccoon'].forEach((who, i) => world.place(who, 'window', 600 + 260 * i));
    await world.frame();
    let hasTaken = false;
    assert.ok(hooks.playWith(thief, [me], ([gR, gF]) => borrow(gR, gF)));
    await world.until(() => { hasTaken ||= wearing(me) === 'none' || wearing(thief) !== 'none'; return me.idle && thief.idle; });
    assert.equal(hasTaken, takes);
    assert.match(wearing(me), new RegExp(`^${STRAW}:`));
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('its file belongs to what is loaded first, for one that somebody made, too, and for nobody who has not chosen it', () => {
  const MINE = id(5), kept = new Map([['companion.bit', { outfit: { head: STRAW } }], [`companion.${MINE}`, { outfit: { head: OWN } }], ['companion.cat', { outfit: { head: 'crown' } }]].map(([key, value]) => [key, JSON.stringify(value)]));
  const files = [STRAW, OWN, MINE].map(one => ({ id: one, rev: 1, text: '{}' })), first = firstFiles(['bit', MINE, 'cat'], files, { get: (key, fallback = null) => kept.get(key) ?? fallback });
  assert.deepEqual([...first].map(([who, its]) => [who, [...its].sort()]), [['bit', [STRAW]], [MINE, [OWN, MINE].sort()]]);
});
