// Skins somebody made, on companions that are here or come later (setOwn in runtime/index.js, runtime/own.js), and what
// was chosen while they aren't there (engine/settings.js): in the real runtime, on a pretend clock.
//   node --test tools/own-runtime.test.mjs            (ORDERS=2000 SEED=7: more of the random orders, others)
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { startLive, design as read } from './live-runtime.mjs';
import { BITE, DANCE, PLAYED, WALK, frozen } from './lib/hostile-designs.mjs';
import { createStore } from '../desktop/app/store.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { ability, designFor, forgetDesign, importMoves, loadWanted, registerDesigns } from '../engine/abilities.js';
import { clockNow } from '../engine/clock.js';
import { coat } from '../engine/abilities/paintover.js';
import { camouflage } from '../engine/abilities/camouflage.js';
import { redyed } from '../engine/abilities/bluedye.js';
import { dyed } from '../engine/abilities/dyed.js';
import { disguise } from '../engine/abilities/nobodyatall.js';
import { puppet } from '../engine/abilities/cerberuscall.js';
import { lookIn, seasonOf, turnTo, winterOf } from '../engine/abilities/seasons.js';
import { asDrawing } from '../engine/block.js';
import { drawingOf } from '../engine/drawings.js';
import { liesOn } from '../engine/look-over.js';
import { cleanOwnSkin } from '../engine/own-file.js';
import { choicesOf, evilLook, lookFor, skinsFor } from '../engine/skins.js';
import { withPlays } from '../engine/plays.js';
import { effective } from '../runtime/own.js';

const [ONE, TWO, THREE] = ['my-000000000001', 'my-000000000002', 'my-000000000003'], PINK = '#ff5fa2', BLUE = '#2a6fff', MISSING = '#FF00FF';
const OPTIONS = { alive: false, gatherings: 'never', size: 4 };

// ---------- skins on a design's drawings of today ----------
const keysOf = ({ body }) => [['front', body], ['side', body.side], ['left', body.side?.left]].flatMap(([view, part]) => (part ? [...(part.art ? [view] : []),
  ...Object.entries(part.variants ?? {}).filter(([, look]) => look.art).map(([look]) => `${view}.${look}`), ...Object.keys(part.sized ?? {}).map(size => `${view}@${size}`)] : []));
const rowsOf = (design, drawing) => drawingOf(design.body, drawing).map(row => row.replaceAll(' ', '.'));
// Painted all over in one color, unless `every` says which squares; `more`: from, colors, name.
function skin(design, id, color, { every = () => true, name = 'Sunset', from, colors = {} } = {}) {
  const worn = from && design.skins[from]?.body ? lookFor(design, from).design : design;
  const drawings = Object.fromEntries(keysOf(worn).map(drawing => { const on = rowsOf(worn, drawing); return [drawing, { on, ink: on.map((row, r) => [...row].map((ch, c) => (ch !== '.' && every(c, r) ? 'a' : '.')).join('')) }]; }));
  const got = cleanOwnSkin({ id, name, ...(from && { from }), palette: { ...worn.body.palette }, colors, inks: { a: color }, drawings });
  assert.ok(got && !got.left, `${design.id}: a skin that is good as it is`);
  return got.skin;
}
// One of another companion altogether: it can't be fitted.
const strange = (design, id) => { const it = skin(design, id, PINK); for (const d of Object.values(it.drawings)) { d.on = ['QQQQQQQ', 'Q.Q.Q.Q']; d.ink = ['aaaaaaa', 'a.a.a.a']; } return { ...it, drawings: { front: it.drawings.front } }; };

// The runtime with these companions, on screen unless said otherwise.
async function page(ids, run, { saved = {}, options = {}, here = ids, ...more } = {}) {
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, structuredClone(read(id))])), options: { ...OPTIONS, companions: here, ...options }, saved, ...more });
  try { await live.step(20); const out = await run(live, ...ids.map(id => live.all[id])); assert.deepEqual([live.errors, live.failed()], [[], []]); return out; } finally { await live.stop(); }
}
const own = ({ changes }) => changes.filter(change => change.type === 'own');
const textOf = ({ saved }, id) => JSON.parse(saved.get(`companion.${id}`) ?? 'null');
const seen = ({ canvas }) => canvas.ctx.colors;

// ---------- looks, square by square ----------
const bottom = look => { while (look.laid) look = look.laid.under; return look; };
// What color each square of its drawing from the front has now.
function squares(look, design, now = clockNow()) {
  const { body } = look.design || design, out = new Map();
  rowsOf({ body }, 'front').forEach((row, r, all) => [...row].forEach((ch, c) => { if (ch !== '.') out.set(`${c},${r}`, look.color('@' + ch, c - Math.floor(row.length / 2), r - all.length, now, body.ink?.drawings.front?.[r][c])); }));
  return out;
}
const count = (look, design, color) => [...squares(look, design).values()].filter(c => c.toLowerCase() === color).length;

test('no move sets the look of a companion itself: a skin that comes or goes meanwhile would be lost under it', () => {
  const folder = new URL('../engine/abilities/', import.meta.url), direct = readdirSync(folder).filter(file => file.endsWith('.js') && /\bme\.look\s*=(?!=)/.test(readFileSync(new URL(file, folder), 'utf8')));
  assert.deepEqual(direct, [], 'lay it over the skin: layOver and takeOff in engine/look-over.js');
});

test('effective: one skin changed, the others aren\'t fitted again; another base starts anew', () => {
  const base = read('medusa'), skins = ['my-000000000001', 'my-000000000002'].map(id => ({ id, name: 'Mine', palette: {}, colors: {}, inks: {}, drawings: {} })), first = effective(base, { skins });
  const [one, two] = skins.map(({ id }) => first.design.skins[id]), changed = effective(base, { skins: [skins[0], { ...skins[1], name: 'Hers' }] }).design.skins;
  assert.equal(changed[skins[0].id], one);
  assert.deepEqual([changed[skins[1].id].label, two.label], ['Hers', 'Mine']);
  assert.notEqual(effective(structuredClone(base), { skins }).design.skins[skins[0].id], one);
  assert.deepEqual(effective(base, { skins }), first);
});

test('effective: the skins after ours in the order given, fitted to the design as it was loaded', () => {
  const base = frozen(read('bit')), before = JSON.stringify(base), a = frozen(skin(base, ONE, PINK)), b = frozen(skin(base, TWO, BLUE, { name: 'Sea' }));
  assert.equal(effective(base, { skins: [] }).design, base);
  assert.equal(effective(base).design, base);
  assert.deepEqual(effective(base, { skins: [] }), { design: base, again: {}, gone: [], rests: [] });
  const { design, again, gone } = effective(base, { skins: [b, a] });
  assert.deepEqual(skinsFor(design), [...skinsFor(base), TWO, ONE]);
  assert.deepEqual([again, gone], [{ [TWO]: [], [ONE]: [] }, []]);
  assert.deepEqual([design.skins[ONE].label, design.skins[TWO].label], ['Sunset', 'Sea']);
  assert.notEqual(design, base);
  assert.deepEqual(effective(base, { skins: [b, a] }).design, design, 'the same again');
  assert.deepEqual(Object.keys(effective(base, { skins: [a] }).design.skins).filter(id => id.startsWith('my-')), [ONE], 'none of the call before');
  for (const field of Object.keys(base)) if (field !== 'skins') assert.equal(design[field], base[field], field);
  assert.equal(JSON.stringify(base), before);
});

test('effective: what somebody should look at, and a skin that is for another character now', () => {
  const base = read('bit'), a = skin(base, ONE, PINK), moved = structuredClone(base);
  moved.body.art[4] = moved.body.art[4].replace(/[^.]/, '.');
  const { again, gone, design } = effective(moved, { skins: [a, strange(base, TWO)] });
  assert.ok(again[ONE].includes('front'));
  assert.ok(Array.isArray(again[TWO]));
  assert.deepEqual(gone, [TWO]);
  assert.ok(design.skins[ONE] && !(TWO in design.skins));
});

test('effective: an animation that rests in a skin of ours rests in one made of it', () => {
  const base = withPlays({ id: 'robin', ...structuredClone(PLAYED) }), made = skin(base, ONE, PINK, { from: 'robin' });
  assert.equal(effective(base, { skins: [made] }).design.skins[ONE].from, 'robin');
  assert.ok(!('from' in effective(base, { skins: [skin(base, ONE, PINK)] }).design.skins[ONE]));
});

test('laid in on screen: the same companion goes on with what it does, in the new look from the next frame', () => page(['bit', 'duck'], async (live, bit, duck) => {
  const { runtime, step, cast } = live, base = read('bit'), order = [...cast], started = bit.design;
  runtime.setCompanion('bit', { skin: ONE, size: 1, outfit: { head: 'crown' } });
  const text = live.saved.get('companion.bit'), walk = { x: 0 };
  runtime.commands.run(bit, async g => { bit.moving = true; for (; ; walk.x++) { bit.x += 1; bit.pose.legs = 'walk'; bit.pose.stride = walk.x / 5; await new Promise(done => { setTimeout(done, 0); }); if (g.n !== bit.gen) return; } });
  await step(3);
  const at = walk.x, { gen, anchor, target, pose, s, outfit, x } = bit, told = live.changes.length;
  runtime.setOwn('bit', { skins: [skin(base, ONE, PINK)] });
  assert.equal(live.all.bit, bit);
  assert.deepEqual(cast.map(me => me.design.id), order.map(me => me.design.id));
  assert.ok(cast.every((me, i) => me === order[i]));
  assert.notEqual(bit.design, started);
  assert.deepEqual([bit.gen, bit.anchor === anchor, bit.target === target, bit.pose === pose, bit.s, bit.outfit === outfit, bit.x], [gen, true, true, true, s, true, x]);
  assert.deepEqual(live.changes.slice(told), [{ type: 'own', id: 'bit', again: { [ONE]: [] }, gone: [], rests: [] }]);
  assert.ok(!seen(live).has(PINK));
  await step();
  assert.ok(seen(live).has(PINK), 'from the next frame');
  await step(3);
  assert.ok(walk.x > at && bit.moving, 'it walks on');
  assert.equal(live.saved.get('companion.bit'), text, 'nothing is saved');
  assert.equal(designFor('bit')(), bit.design, 'and whoever asks for its design has the one with it');
  assert.equal(duck.look.key, 'original');
}));

test('Clawd, whose body is a block, wears one in every shape he takes, and stays the block', () => page(['clawd'], async ({ runtime, step, canvas }, clawd) => {
  const base = read('clawd'), its = skin(asDrawing(base), ONE, PINK, { every: c => c < 3, colors: { body: BLUE } });
  runtime.setOwn('clawd', { skins: [its] }); runtime.setCompanion('clawd', { skin: ONE });
  assert.deepEqual([clawd.design.body, clawd.look.key], [base.body, ONE]);
  for (const [name, view] of [['normal', 'front'], ['side', 'side'], ['squash', 'front'], ['stretch', 'front'], ['lean', 'side'], ['lie', 'front'], ['normal', 'front']]) {
    Object.assign(clawd, { view, face: 1, shape: { ...clawd.shapes[name] } });
    canvas.ctx.colors.clear();
    await step();
    const { px, L0 } = clawd.rig, body = px.filter(([, , tag]) => /^@[\^_]?body$/.test(tag));
    assert.ok(body.length >= clawd.shape.bw * clawd.shape.bh - 2, name);    // (but for its eyes)
    for (const [c, r, , ink] of body) assert.equal(ink, c - L0 < 3 ? 'a' : '.', `${name}: ${c}, ${r}`);
    assert.ok([PINK, BLUE].every(color => [...canvas.ctx.colors].some(one => String(one).toLowerCase() === color)), `${name}: both are seen`);
  }
}));

test('what it holds, its sleep and its babies stay, and the babies wear it too', () => page(['duck'], async ({ runtime, step }, duck) => {
  duck.design.babies ??= true;
  runtime.setCompanion('duck', { skin: ONE });
  Object.assign(duck, { sleeping: true, held: false }); duck.pose.hold = 'drink'; duck.pose.eyes = 'sleep';
  const { makeCompanion } = await import('../engine/companion.js'), child = makeCompanion(duck.design, 2);
  child.look = duck.look; Object.assign(child, { x: duck.x, y: duck.y });
  duck.babies.push({ c: child, ledge: duck.anchor.ledge, dx: 5, leaveAt: Infinity });
  runtime.setOwn('duck', { skins: [skin(read('duck'), ONE, PINK)] });
  assert.deepEqual([duck.sleeping, duck.pose.hold, duck.pose.eyes, duck.babies.length], [true, 'drink', 'sleep', 1]);
  assert.equal(child.design, duck.design);
  assert.equal(child.look, duck.look);
  assert.equal(child.look.key, ONE);
  runtime.setOwn('duck', { skins: [] });
  assert.deepEqual([child.look.key, child.look === duck.look], ['original', true]);
  Object.assign(duck, { sleeping: false }); duck.babies.length = 0;
  await step(2);
}));

test('the same set again tells nothing; another order, another content or none does', () => page(['bit'], async (live, bit) => {
  const { runtime } = live, base = read('bit'), a = skin(base, ONE, PINK), b = skin(base, TWO, BLUE), told = () => own(live).length;
  runtime.setOwn('bit', { skins: [] });
  assert.equal(told(), 0);
  runtime.setOwn('bit', { skins: [a, b] });
  const { design } = bit;
  runtime.setOwn('bit', { skins: structuredClone([a, b]) });
  assert.deepEqual([told(), bit.design === design], [1, true]);
  runtime.setOwn('bit', { skins: [b, a] });
  assert.deepEqual([told(), skinsFor(bit.design).slice(-2)], [2, [TWO, ONE]]);
  // What was handed in can be changed afterwards: that shows when it's handed in again.
  b.name = 'Night'; b.inks.a = PINK;
  assert.equal(bit.design.skins[TWO].label, 'Sunset');
  assert.equal(bit.design.skins[TWO].ink.colors.a, BLUE);
  runtime.setOwn('bit', { skins: [b, a] });
  assert.deepEqual([told(), bit.design.skins[TWO].label], [3, 'Night']);
  runtime.setOwn('bit', { skins: [strange(base, THREE), a] });
  assert.deepEqual([own(live).at(-1).gone, skinsFor(bit.design).slice(-1)], [[THREE], [ONE]]);
  // (A kind that is left out stays as it is.)
  const { design: last } = bit;
  for (const left of [undefined, {}, { animations: [] }]) runtime.setOwn('bit', left);
  assert.deepEqual([told(), bit.design === last], [4, true]);
  runtime.setOwn('bit', { skins: [] });
  assert.deepEqual([told(), bit.design], [5, base]);
  for (const wrong of [[null, {}], ['', {}], ['bit', null], ['bit', { skins: 'x' }], ['bit', { skins: [a], animations: {} }], ['bit', { animations: [a] }]]) assert.throws(() => runtime.setOwn(...wrong));
  assert.equal(told(), 5);
}));

test('one that comes later has them from the start: loaded, added, replaced; an unknown id is told nothing', async () => {
  const warn = console.warn, warned = [];
  console.warn = (...what) => { warned.push(what.join(' ')); };
  try {
    const catalog = ['bit', 'duck'].map(id => ({ id, name: id })), asked = [];
    const live = await startLive({ designs: {}, catalog, load: async ids => { asked.push(ids); return Object.fromEntries(ids.map(id => [id, read(id)])); }, options: { ...OPTIONS, companions: [] } });
    try {
      const { runtime, all, until } = live, bit = read('bit'), cactus = read('cactus');
      runtime.setOwn('bit', { skins: [skin(bit, ONE, PINK)] });
      runtime.setOwn('cactus', { skins: [skin(cactus, TWO, PINK)] });
      runtime.setOwn('nobody', { skins: [skin(bit, THREE, PINK)] });
      runtime.setOwn('constructor', { skins: [skin(bit, THREE, PINK)] });
      assert.deepEqual([asked, live.changes], [[], []]);
      runtime.ready(['bit']);
      // The newest counts, also when it comes while the design is on its way.
      runtime.setOwn('bit', { skins: [skin(bit, TWO, BLUE)] });
      assert.ok(await until(() => all.bit));
      assert.deepEqual(skinsFor(all.bit.design).filter(id => id.startsWith('my-')), [TWO]);
      assert.equal(designFor('bit')(), all.bit.design);
      assert.deepEqual(live.changes.map(c => c.type), ['loaded', 'own']);
      assert.deepEqual(own(live), [{ type: 'own', id: 'bit', again: { [TWO]: [] }, gone: [], rests: [] }]);
      const added = runtime.addDesign(cactus);
      runtime.setOwn('cactus', { skins: [skin(cactus, ONE, BLUE), skin(cactus, TWO, PINK)] });
      await added;
      assert.deepEqual(skinsFor(all.cactus.design).slice(-2), [ONE, TWO]);
      const replaced = runtime.replaceDesign('cactus', { ...cactus, about: 'Another one' });
      runtime.setOwn('cactus', { skins: [skin(cactus, THREE, PINK)] });
      await replaced;
      assert.deepEqual([all.cactus.design.about, skinsFor(all.cactus.design).filter(id => id.startsWith('my-'))], ['Another one', [THREE]]);
      // Taken away, the set is still there for when it comes back.
      runtime.removeDesign('cactus');
      await runtime.addDesign(cactus);
      assert.deepEqual(skinsFor(all.cactus.design).slice(-1), [THREE]);
      runtime.removeDesign('cactus');
      runtime.setOwn('cactus', { skins: [] });
      await runtime.addDesign(cactus);
      assert.deepEqual(all.cactus.design, cactus);
      assert.deepEqual([warned, live.errors], [[], []]);
    } finally { await live.stop(); }
  } finally { console.warn = warn; }
});

test('an older load brings nothing any more once its companion was taken away, also when one of that id is here again', async () => {
  for (const how of ['design', 'error', 'no such move']) for (const moves of [true, false]) {
    let answer;
    const live = await startLive({ designs: { bit: read('bit') }, catalog: ['bit', 'duck'].map(id => ({ id, name: id })), load: () => new Promise((done, fail) => { answer = { done, fail }; }), options: { ...OPTIONS, companions: ['bit'] } });
    try {
      const { runtime, all, step } = live, older = { ...read('duck'), about: 'older', ...(how === 'no such move' && { moves: { attack: 'there-is-no-such-move' } }) }, duck = { ...read('duck'), about: 'newer' };
      const asked = runtime.ready(['duck'], { moves }).then(() => 'here', () => 'not here');
      await step(2);
      runtime.removeDesign('duck');
      runtime.setOwn('duck', { skins: [skin(duck, ONE, PINK)] });
      await runtime.addDesign(duck);
      const me = all.duck, told = live.changes.length;
      if (how === 'error') answer.fail(new Error('No network')); else answer.done({ duck: older });
      await step(5);
      assert.equal(await asked, 'here');
      assert.deepEqual([all.duck === me, all.duck.design.about, designFor('duck')() === me.design], [true, 'newer', true], how);
      assert.deepEqual([live.changes.slice(told), live.errors], [[], []], how);
      await runtime.ready(['duck']);
      // Gone, and still gone when it comes.
      runtime.removeDesign('duck');
      assert.equal(designFor('duck')(), null);
    } finally { await live.stop(); }
  }
});

test('a helper that is out keeps the look it came with; what was worked out for the old design is not used again', () => page(['bit'], async ({ runtime, step }, bit) => {
  const base = read('bit');
  runtime.setOwn('bit', { skins: [skin(base, ONE, PINK)] });
  runtime.setCompanion('bit', { skin: ONE });
  const helper = puppet({ me: bit, n: bit.gen }, bit.design, 2, bit.look), { design, look } = helper.c, evil = evilLook(bit.design, bit.look);
  Object.assign(helper.c, { x: bit.x, y: bit.y });
  runtime.setOwn('bit', { skins: [skin(base, ONE, BLUE)] });
  await step(2);
  assert.deepEqual([helper.c.design === design, helper.c.look === look], [true, true]);
  helper.remove();
  assert.deepEqual([bit.look === look, evilLook(bit.design, bit.look) === evil], [false, false]);
}));

test('a set that is no set of skins changes nothing; one broken skin costs neither the others nor a companion its place', async () => {
  const live = await startLive({ designs: { bit: read('bit') }, options: { ...OPTIONS, companions: ['bit'] } });
  try {
    const { runtime, all } = live, bit = read('bit'), cactus = read('cactus'), { design } = all.bit, broken = { id: TWO };
    for (const skins of [[null], [skin(bit, ONE, PINK), null], [{}], ['x']]) assert.throws(() => runtime.setOwn('bit', { skins }));
    assert.deepEqual([all.bit.design === design, own(live), live.errors], [true, [], []]);
    runtime.setOwn('bit', { skins: [skin(bit, ONE, PINK), broken] });
    assert.deepEqual([own(live).at(-1), live.errors.length], [{ type: 'own', id: 'bit', again: { [ONE]: [], [TWO]: [] }, gone: [TWO], rests: [] }, 1]);
    assert.deepEqual(skinsFor(all.bit.design).slice(-1), [ONE]);
    runtime.setOwn('cactus', { skins: [broken, skin(cactus, ONE, PINK)] });
    assert.equal(await runtime.addDesign(cactus), true);
    assert.deepEqual([own(live).at(-1).gone, skinsFor(all.cactus.design).slice(-1), live.errors.length], [[TWO], [ONE], 2]);
    runtime.setOwn('cactus', { skins: [skin(cactus, ONE, PINK)] });
    assert.deepEqual([own(live).at(-1).gone, live.errors.length], [[], 2]);
  } finally { await live.stop(); }
});

test("a companion that came while a move's helper was still being fetched keeps its own design there", async t => {
  const its = designFor('hades'), brought = { id: 'hades' }, { fetch } = globalThis;
  const answers = [];
  t.after(() => { globalThis.fetch = fetch; forgetDesign('hades'); });
  forgetDesign('hades');
  globalThis.fetch = () => new Promise(resolve => { answers.push(resolve); });
  const waits = loadWanted();
  registerDesigns({ hades: brought });
  for (const answer of answers) answer({ ok: false });
  await waits;
  assert.equal(its(), brought);
});

// ---------- what lies over the skin ----------
// Whatever lies over it: [who, how it's laid on (me, live), what tells that it's on]. Each is looked at apart from the
// skin below: squares it covers look the same whatever that is, and the others show the skin.
const HALF = 0.55;
test('a coat half painted on goes on over the new skin, and comes off it', () => page(['bit'], async (live, bit) => {
  const { runtime, step, until } = live, base = read('bit');
  runtime.setOwn('bit', { skins: [skin(base, ONE, PINK), skin(base, TWO, BLUE)] });
  runtime.setCompanion('bit', { skin: ONE });
  const state = coat(bit, 'gold', 3000);
  state.progress = HALF;
  const now = clockNow(), before = squares(bit.look, bit.design, now);
  assert.ok(count(bit.look, bit.design, PINK) > 5 && count(bit.look, bit.design, PINK) < before.size - 5);
  // Its own skin gets another color: what the coat covers stays gold, the rest is blue.
  runtime.setOwn('bit', { skins: [skin(base, ONE, BLUE)] });
  const after = squares(bit.look, bit.design, now);
  for (const [at, color] of before) assert.equal(after.get(at).toLowerCase(), color.toLowerCase() === PINK ? BLUE : color.toLowerCase(), at);
  assert.deepEqual([bit.look.coat, state.progress, bit.look.key], [state, HALF, ONE]);
  assert.equal(bottom(bit.look), lookFor(bit.design, ONE));
  assert.equal(state.own, bit.look.laid.under);
  // Evil, it has the red eyes over all of that.
  assert.equal(evilLook(bit.design, bit.look).design, bit.look.design);
  // Its skin goes, and the coat after that: it ends in what it wears now.
  runtime.setOwn('bit', { skins: [] });
  assert.equal(count(bit.look, bit.design, BLUE), 0);
  assert.ok(await until(() => !bit.look.coat));
  assert.equal(bit.look, lookFor(bit.design, 'original'));
  // And one that comes back while it is on is there when it's off.
  coat(bit, 'gold', 500).progress = 1;
  runtime.setOwn('bit', { skins: [skin(base, ONE, PINK)] });
  assert.ok(await until(() => !bit.look.coat));
  assert.equal(bit.look, lookFor(bit.design, ONE));
  // Another skin chosen washes it off, and it doesn't come back.
  coat(bit, 'gold', 500);
  runtime.setCompanion('bit', { skin: 'rainbow' });
  await step(60);
  assert.equal(bit.look, lookFor(bit.design, 'rainbow'));
}));

test('her winter, and a season half way over her, are over the new skin at once', () => page(['persephone'], async (live, me) => {
  const { runtime, until, step } = live, base = read('persephone'), some = { every: (c, r) => r % 4 === 0 };
  runtime.setOwn('persephone', { skins: [skin(base, ONE, PINK, some)] });
  runtime.setCompanion('persephone', { skin: ONE });
  const run = to => { const over = { is: false }; runtime.commands.run(me, async g => { try { await turnTo(g, to, 1500); } finally { over.is = true; } }); return over; };
  for (const [to, from] of [['winter', 'spring'], ['spring', 'winter']]) {
    assert.equal(me.look, lookIn(me, from));
    const over = run(to), resting = me.look;
    // Half way (what lies over her now isn't what was there when she rested).
    assert.ok(await until(() => me.look !== resting));
    const change = me.look.laid.layer;
    assert.ok(await until(() => change.k > 0.45), 'half way');
    const { k } = change;
    for (const color of [BLUE, PINK]) {
      runtime.setOwn('persephone', { skins: [skin(base, ONE, color, some)] });
      assert.deepEqual([me.look.laid.layer === change, change.k, me.look.key], [true, k, ONE]);
      assert.equal(bottom(me.look), lookFor(me.design, ONE));
      // Every square is that of the new skin in one season or the other (or glitters, at the edge), and there are some of both.
      const now = squares(me.look, me.design), spring = squares(lookIn(me, 'spring'), me.design), winter = squares(lookIn(me, 'winter'), me.design), tally = { spring: 0, winter: 0, both: 0, edge: 0 };
      for (const [at, c] of now) { const a = c === spring.get(at), b = c === winter.get(at); tally[a && b ? 'both' : a ? 'spring' : b ? 'winter' : 'edge']++; }
      assert.ok(tally.spring > 5 && tally.winter > 5 && tally.edge < now.size / 3, JSON.stringify(tally));
      assert.ok(count(me.look, me.design, color) > 5, 'what was painted stays in both');
    }
    assert.ok(await until(() => over.is));
    await step(3);
    assert.deepEqual([me.look === lookIn(me, to), seasonOf(me)], [true, to]);
    runtime.setOwn('persephone', { skins: [skin(base, ONE, to === 'winter' ? BLUE : PINK, some)] });
    assert.deepEqual([me.look === lookIn(me, to), seasonOf(me), bottom(me.look) === lookFor(me.design, ONE)], [true, to, true], 'at rest too');
  }
  // Cut off half way, she is in the one she's nearer to, in the skin she wears now.
  for (const [until_, season] of [[0.2, 'spring'], [0.8, 'winter']]) {
    run('winter');
    const resting = me.look;
    assert.ok(await until(() => me.look !== resting));
    const change = me.look.laid.layer;
    assert.ok(await until(() => change.k > until_));
    runtime.setOwn('persephone', { skins: [skin(base, ONE, season === 'winter' ? '#00aa88' : '#aa8800', some)] });
    runtime.commands.run(me, async () => {});
    await step(3);
    assert.deepEqual([seasonOf(me), me.look === lookIn(me, season), me.look.key], [season, true, ONE]);
  }
}));

test('a skin with one season takes her into that, at rest and half way', () => page(['persephone'], async (live, me) => {
  const { runtime, until, step } = live, base = read('persephone'), made = from => skin(base, ONE, PINK, { every: (c, r) => r % 4 === 0, from });
  const one = Object.keys(base.skins).find(name => base.skins[name].season === 'winter'), other = Object.keys(base.skins).find(name => base.skins[name].season === 'spring');
  runtime.setOwn('persephone', { skins: [made()] });
  runtime.setCompanion('persephone', { skin: ONE });
  runtime.commands.run(me, g => turnTo(g, 'winter', 1500));
  assert.ok(await until(() => me.look.laid?.layer.k > 0.4));
  runtime.setOwn('persephone', { skins: [made(other)] });
  assert.deepEqual([seasonOf(me), me.look], ['spring', lookFor(me.design, ONE)]);
  await step(200);
  assert.deepEqual([seasonOf(me), me.look], ['spring', lookFor(me.design, ONE)]);
  runtime.setOwn('persephone', { skins: [made(one)] });
  assert.equal(seasonOf(me), 'winter');
  runtime.setOwn('persephone', { skins: [made()] });
  assert.equal(seasonOf(me), 'spring');
}));

test('Bastet stays the lioness, and is a cat again in the skin chosen now', () => page(['bastet'], async (live, me) => {
  const { runtime, until } = live, base = read('bastet');
  // She fights as a cat or as the lioness, as chance has it: until she is the lioness.
  const fights = async () => {
    for (let i = 0; i < 20; i++) {
      const fight = { over: null };
      runtime.showMe.play('bastet', 'pests:bug').then(answer => { fight.over = answer; });
      assert.ok(await until(() => fight.over || me.look.key === 'sekhmet', 3000));
      if (!fight.over) return fight;
    }
    return assert.fail('never the lioness');
  };
  runtime.setOwn('bastet', { skins: [skin(base, ONE, PINK)] });
  runtime.setCompanion('bastet', { skin: ONE });
  for (const [then, ends] of [[() => runtime.setOwn('bastet', { skins: [skin(base, ONE, BLUE)] }), ONE], [() => runtime.setOwn('bastet', { skins: [] }), 'original'], [() => runtime.setCompanion('bastet', { skin: 'gold' }), 'gold']]) {
    const fight = await fights(), lioness = squares(me.look, me.design), chose = ends === 'gold';
    then();
    assert.equal(me.look.key, chose ? 'gold' : 'sekhmet');
    if (!chose) assert.deepEqual(squares(me.look, me.design), lioness);
    assert.equal(bottom(me.look).key, ends);
    assert.ok(await until(() => fight.over, 3000));
    assert.equal(fight.over.played, true, fight.over.reason);
    assert.equal(me.look, lookFor(me.design, ends));
  }
  // Cut off in the middle: the same.
  runtime.setCompanion('bastet', { skin: ONE });
  await fights();
  runtime.setOwn('bastet', { skins: [skin(base, ONE, BLUE)] });
  runtime.commands.run(me, async () => {});
  await live.step(5);
  assert.equal(me.look, lookFor(me.design, ONE));
}));

test('everything else that lies over a skin for a while goes on over the new one', async () => {
  // Who, how it begins, and how it ends.
  const idle = name => (live, me) => { live.runtime.commands.run(me, g => ability(name).idle(g)); };
  const cases = [['bit', idle('colorcycle')], ['dino', idle('nightfall')], ['octopus', (live, me) => { const state = camouflage(me, '#3377aa'); return state.end; }],
    ['blue-jackal', (live, me) => redyed(me, letter => (letter === 'K' ? null : letter))],
    ['spark', (live, me) => { const dye = dyed(me, () => '#3377aa'); dye.to = 0.5; return dye.off; }],
    ['chrome', (live, me) => { const wear = disguise(me); wear(false); wear(true); return () => wear(null); }]];
  for (const [id, begin] of cases) await page([id], async (live, me) => {
    const { runtime, until, step } = live, base = read(id);
    await importMoves([base]);
    runtime.setOwn(id, { skins: [skin(base, ONE, PINK, { every: (c, r) => r % 3 > 0 })] });
    runtime.setCompanion(id, { skin: ONE });
    const end = begin(live, me);
    assert.ok(await until(() => me.look.laid), id);
    if (!end) await step(12);
    const { layer } = me.look.laid;
    runtime.setOwn(id, { skins: [skin(base, ONE, BLUE, { every: (c, r) => r % 3 > 0 })] });
    assert.ok(liesOn(me, layer), id);
    assert.equal(bottom(me.look), lookFor(me.design, ONE), id);
    assert.equal(count(me.look, me.design, PINK), 0, `${id}: nothing of the old one`);
    await step();
    if (end) end(); else runtime.commands.run(me, async () => {});
    await step(5);
    assert.equal(me.look, lookFor(me.design, ONE), id);
    // To its end: in the look worn then.
    const again = begin(live, me);
    assert.ok(await until(() => me.look.laid), id);
    runtime.setOwn(id, { skins: [] });
    if (again) again();
    assert.ok(await until(() => !me.look.laid, 1500), id);
    assert.equal(me.look, lookFor(me.design, 'original'), id);
  });
});

test('several over each other: each is as far as it was, and each comes off alone', () => page(['persephone'], async (live, me) => {
  const { runtime, step } = live, base = read('persephone');
  runtime.commands.run(me, g => turnTo(g, 'winter', 300));
  await step(200);
  assert.equal(seasonOf(me), 'winter');
  const state = coat(me, 'gold', 60000);
  state.progress = HALF;
  runtime.setOwn('persephone', { skins: [skin(base, ONE, PINK, { every: (c, r) => r % 4 === 0 })] });
  assert.deepEqual([me.look.coat, state.progress, me.look.season, bottom(me.look).key], [state, HALF, 'winter', 'original']);
  const blue = coat(me, 'ice', 200);
  assert.deepEqual([me.look.coat, liesOn(me, state), me.look.season], [blue, false, 'winter'], 'a fresh coat in the place of the old one');
  await step(90);
  assert.deepEqual([me.look === lookIn(me, 'winter'), seasonOf(me)], [true, 'winter']);
}));

// ---------- animations somebody drew ----------
test('an animation goes on in a new skin, and ends cleanly in one it rests in', async () => {
  const live = await startLive({ designs: { bit: read('bit') }, options: { ...OPTIONS, companions: ['bit'] } });
  try {
    const { runtime, until, step, all } = live, robin = (rests = []) => { const it = withPlays({ ...structuredClone(PLAYED), id: 'robin' }); it.plays = it.plays.map(play => (rests.length ? { ...play, notIn: rests } : play)); return it; };
    await runtime.addDesign(robin());
    await runtime.setOnScreen('robin', true);
    runtime.setCompanion('robin', { skin: ONE });
    for (const [doing, picture] of [[`robin.${DANCE}`, DANCE], ['pests:bug', BITE], ['near', WALK]]) {
      const base = robin();
      let answer = null;
      runtime.showMe.play('robin', doing).then(a => { answer = a; });
      assert.ok(await until(() => all.robin.pose.variant?.startsWith(picture), 2000), `${doing}: ${JSON.stringify(answer)}`);
      const { gen, pose: { variant } } = all.robin;
      runtime.setOwn('robin', { skins: [skin(base, ONE, PINK)] });
      assert.deepEqual([all.robin.gen, all.robin.pose.variant], [gen, variant]);
      await step(2);
      assert.ok(all.robin.pose.variant?.startsWith(picture), `${doing} goes on`);
      // (Looking aside, this one shows its main letter as another one: no paint there, as in any drawing.)
      assert.deepEqual([all.robin.look.key, seen(live).has(PINK) || picture !== DANCE, seen(live).has(MISSING)], [ONE, true, false], doing);
      assert.ok(await until(() => answer, 4000), doing);
      assert.deepEqual([answer.played, all.robin.pose.variant], [true, null], doing);
      runtime.setOwn('robin', { skins: [] });
    }
    // One that rests in "robin", and so in a skin made of that one.
    await runtime.replaceDesign('robin', robin(['robin']));
    for (const [doing, picture] of [[`robin.${DANCE}`, DANCE], ['pests:bug', BITE], ['near', WALK]]) {
      let answer = null;
      runtime.showMe.play('robin', doing).then(a => { answer = a; });
      assert.ok(await until(() => all.robin.pose.variant?.startsWith(picture), 2000), doing);
      runtime.setOwn('robin', { skins: [skin(robin(), ONE, PINK, { from: 'robin' })] });
      await step(3);
      assert.equal(all.robin.pose.variant, null, `${doing} rests`);
      assert.ok(await until(() => answer, 4000), doing);
      await step(30);
      assert.deepEqual([all.robin.shape.bw, all.robin.shape.bh], [all.robin.shapes.normal.bw, all.robin.shapes.normal.bh], doing);
      runtime.setOwn('robin', { skins: [] });
    }
    assert.deepEqual([live.errors, live.failed()], [[], []]);
  } finally { await live.stop(); }
});

// ---------- what was chosen, and what is worn ----------
test('a skin that is not there stays chosen: worn when it comes, taken off when it goes', () => page(['bit'], async (live, bit) => {
  const { runtime } = live, base = read('bit');
  runtime.setCompanion('bit', { skin: ONE, parachute: { color: TWO, pattern: 'stripes' } });
  const now = () => { const { skin: chosen, parachute, worn } = runtime.getCompanion('bit'); return [chosen, parachute.color, bit.look.key, bit.parachute.color, worn]; };
  assert.deepEqual(now(), [ONE, TWO, 'original', 'match', { skin: 'original', chute: 'match' }]);
  assert.deepEqual([textOf(live, 'bit').skin, textOf(live, 'bit').parachute], [ONE, { color: TWO, pattern: 'stripes' }]);
  assert.ok(!live.saved.get('companion.bit').includes('worn'));
  runtime.setOwn('bit', { skins: [skin(base, ONE, PINK)] });
  assert.deepEqual(now(), [ONE, TWO, ONE, 'match', { skin: ONE, chute: 'match' }]);
  runtime.setOwn('bit', { skins: [skin(base, ONE, PINK), skin(base, TWO, PINK)] });
  assert.deepEqual(now(), [ONE, TWO, ONE, TWO, undefined]);
  assert.ok(!('worn' in runtime.getCompanion('bit')));
  // Something else chosen meanwhile leaves it alone, and so does handing back all that getCompanion gave.
  runtime.setOwn('bit', { skins: [] });
  runtime.setCompanion('bit', { size: 1 });
  runtime.setCompanion('bit', runtime.getCompanion('bit'));
  assert.deepEqual(now(), [ONE, TWO, 'original', 'match', { skin: 'original', chute: 'match' }]);
  // Any other key nobody knows is the default, as ever.
  for (const wrong of ['sunset', 'my-00000000000', 'my-0000000000001', 'my-00000000000A', 'my-000000000001\n', 'match', '', null, 7, [ONE], { [ONE]: 1 }]) {
    runtime.setCompanion('bit', { skin: ONE, parachute: { color: TWO } });
    runtime.setCompanion('bit', { skin: wrong, parachute: { color: wrong } });
    assert.deepEqual(now(), ['original', 'match', 'original', 'match', undefined], JSON.stringify(wrong));
  }
}));

test('one that could not be fitted is not worn, and stays chosen', () => page(['bit'], async (live, bit) => {
  live.runtime.setCompanion('bit', { skin: TWO });
  live.runtime.setOwn('bit', { skins: [strange(read('bit'), TWO)] });
  assert.deepEqual([bit.look.key, live.runtime.getCompanion('bit').skin, own(live).at(-1).gone], ['original', TWO, [TWO]]);
}));

test('the page can name one that comes later, without a warning; an unknown one still has one', async () => {
  const warn = console.warn, warned = [];
  console.warn = (...what) => { warned.push(what.join(' ')); };
  try {
    await page(['bit', 'duck'], async ({ runtime, all, saved }) => {
      assert.deepEqual([all.bit.look.key, runtime.getCompanion('bit').skin, runtime.getCompanion('bit').parachute.color], ['original', ONE, TWO]);
      runtime.setOwn('bit', { skins: [skin(read('bit'), ONE, PINK)] });
      assert.equal(all.bit.look.key, ONE);
      assert.ok(!saved.has('companion.bit'));
    }, { options: { looks: { bit: { skin: ONE, parachute: { color: TWO } }, duck: { skin: 'sunset' } } } });
  } finally { console.warn = warn; }
  assert.deepEqual(warned.map(text => text.includes('duck')), [true]);
});

test('settings saved by today\'s app read as before, and without anything of somebody\'s own the text is the same but for an empty list', () => page(['bit', 'duck'], async (live) => {
  const { runtime, saved } = live;
  assert.equal(runtime.getCompanion('bit').skin, 'gold');
  assert.equal(runtime.getCompanion('duck').skin, 'rainbow');
  runtime.setCompanion('bit', { size: 2 });
  assert.equal(saved.get('companion.bit'), '{"skin":"gold","paint":{},"outfit":{"body":"none","head":"crown"},"size":2,"activity":"calm","parachute":{"color":"ice","pattern":"stripes"},"plays":{},"does":{"lounge":false}}');
  runtime.setCompanion('duck', { parachute: { color: 'gold' } });
  assert.equal(saved.get('companion.duck'), '{"skin":"rainbow","paint":{},"outfit":{"body":"none","head":"none"},"size":0,"activity":null,"parachute":{"color":"gold","pattern":"plain"},"plays":{},"does":{}}');
}, { saved: { 'companion.bit': '{"skin":"gold","outfit":{"body":"none","head":"crown"},"size":1,"activity":"calm","parachute":{"color":"ice","pattern":"stripes"},"does":{"lounge":false}}', 'duck.color': 'rainbow' } }));

// (paint: which of its colors take a shared skin's and which stay, engine/paint.js.)
test('what a person wants to stay as it is stays when skins come and go, and in winter', () => page(['persephone'], async ({ runtime, saved }, me) => {
  const base = read('persephone'), names = choicesOf(base).names, hers = [...names.values()], paint = Object.fromEntries(hers.map((name, i) => [name, i % 2 === 0]));
  runtime.setCompanion('persephone', { skin: 'red', paint });
  const chosen = me.look;
  assert.notDeepEqual([...squares(chosen, base)], [...squares(lookFor(base, 'red'), base)], 'a choice that shows');
  runtime.setOwn('persephone', { skins: [skin(base, ONE, PINK)] });
  assert.deepEqual([...squares(me.look, me.design)], [...squares(chosen, base)]);
  me.look = lookIn(me, 'winter');
  const winter = lookFor(winterOf(me.design), 'red', paint);
  assert.deepEqual([...squares(me.look, winterOf(me.design))], [...squares(winter, winterOf(me.design))]);
  runtime.setOwn('persephone', { skins: [] });
  assert.deepEqual([seasonOf(me), [...squares(me.look, winterOf(me.design))]], ['winter', [...squares(winter, winterOf(me.design))]]);
  // A skin of their own is as it is, whatever was chosen for the shared ones. That choice is there again afterwards.
  runtime.setOwn('persephone', { skins: [skin(base, ONE, PINK)] });
  runtime.setCompanion('persephone', { skin: ONE });
  assert.equal(me.look, lookFor(me.design, ONE));
  runtime.setCompanion('persephone', { skin: 'red' });
  assert.deepEqual([[...squares(me.look, me.design)], JSON.parse(saved.get('companion.persephone')).paint], [[...squares(chosen, base)], paint]);
}));

test('two windows: one that has heard of the choice and has no such skin keeps it', async () => {
  const texts = await page(['bit'], async ({ runtime, saved }) => {
    runtime.setOwn('bit', { skins: [skin(read('bit'), ONE, PINK)] });
    runtime.setCompanion('bit', { skin: ONE, parachute: { color: ONE } });
    return [saved.get('companion.bit')];
  });
  await page(['bit'], async ({ runtime, saved }, bit) => {
    const store = createStore({ send: async () => {} });
    store.bind(runtime);
    for (const text of texts) store.apply('companion.bit', text);
    assert.deepEqual([bit.look.key, runtime.getCompanion('bit').skin], ['original', ONE]);
    runtime.setCompanion('bit', { size: 1 });
    const { skin: chosen, parachute, size } = JSON.parse(saved.get('companion.bit'));
    assert.deepEqual([chosen, parachute.color, size], [ONE, ONE, 1]);
  });
});

// ---------- in any order ----------
// After every step: what is worn is what was chosen where that is there, else "original"; nothing went wrong, no frame has
// a letter without a color, and no design that was handed in was changed.
const ORDERS = Number(process.env.ORDERS || 200), SEED = process.env.SEED || 'orders', STEPS = 9;
const WHO = ['bit', 'persephone', 'bastet', 'duck'];
const pool = Object.fromEntries(WHO.map(id => {
  const base = read(id), other = { ...structuredClone(base), about: 'Another one' };
  // (The other design hasn't its first own skin any more.)
  if (base.skins) delete other.skins[Object.keys(base.skins)[0]];
  const from = Object.keys(base.skins || {}).filter(name => base.skins[name].season || base.skins[name].body)[0];
  const skins = [skin(base, ONE, PINK), skin(base, TWO, BLUE, { every: (c, r) => r % 3 === 0 }), skin(base, THREE, '#10c070', { every: (c, r) => (c + r) % 5 === 0, from }), skin(base, ONE, '#c07010', { every: (c, r) => r < 6 }), strange(base, TWO)];
  return [id, { designs: [base, other].map(design => frozen(design)), skins: skins.map(it => frozen(it)) }];
}));
const LAID = new Map();                                         // (what came out of a design and a set: worked out once)
const laid = (design, set) => { const at = JSON.stringify([design.id, design.about, set.map(it => pool[design.id].skins.indexOf(it))]); if (!LAID.has(at)) LAID.set(at, effective(design, { skins: set })); return LAID.get(at); };

test(`${ORDERS} orders of everything that can happen to a skin (SEED=${SEED})`, async () => {
  const before = JSON.stringify(Object.values(pool).map(p => p.designs)), did = new Map();
  for (let n = 0; n < ORDERS; n++) await inOrder(n, did);
  assert.equal(JSON.stringify(Object.values(pool).map(p => p.designs)), before);
  assert.equal(did.size, 10, [...did].join('; '));
});
async function inOrder(n, did) {
  const random = randomFrom(seedOf(`${SEED} ${n}`)), one = list => list[Math.floor(random() * list.length)], log = [];
  const ids = [...WHO].sort(() => random() - 0.5).slice(0, 2), model = {}, KEPT = { skin: 'original', chute: 'match' };
  const live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, pool[id].designs[0]])), options: { ...OPTIONS, alive: random() < 0.4, companions: ids } }), { runtime, all, step, saved } = live;
  for (const id of ids) model[id] = { design: pool[id].designs[0], set: [], here: true, saved: KEPT, chosen: KEPT };
  const known = (id, name, none) => { const it = model[id]; return name === none || /^my-[a-z0-9]{12}$/.test(name) || skinsFor(it.design).includes(name) ? name : none; };
  const settle = id => { const it = model[id]; it.chosen = { skin: known(id, it.saved.skin, 'original'), chute: known(id, it.saved.chute, 'match') }; };
  const DO = {
    async setOwn(id) { const it = model[id]; it.set = [...new Map([...Array(Math.floor(random() * 4))].map(() => one(pool[id].skins)).map(s => [s.id, s])).values()]; runtime.setOwn(id, { skins: it.set }); },
    async setCompanion(id) {
      const it = model[id], names = [ONE, TWO, THREE, 'gold', 'rainbow', 'nothing', ...Object.keys(pool[id].designs[0].skins || {})], next = { ...it.chosen };
      if (!it.here) return;
      const what = one(['skin', 'chute', 'size']);
      if (what === 'skin') next.skin = one(names); if (what === 'chute') next.chute = one([...names, 'match']);
      runtime.setCompanion(id, what === 'skin' ? { skin: next.skin } : what === 'chute' ? { parachute: { color: next.chute } } : { size: one([-1, 0, 1]) });
      it.saved = it.chosen = { skin: known(id, next.skin, 'original'), chute: known(id, next.chute, 'match') };
    },
    async replaceDesign(id) {
      const it = model[id];
      if (!it.here) return;
      const design = one(pool[id].designs), done = runtime.replaceDesign(id, design);
      if (random() < 0.5) await DO.setOwn(id);                 // (while it's on its way)
      await done; it.design = design; settle(id);
    },
    async removeDesign(id) { if (!model[id].here || !ids.some(other => other !== id && model[other].here)) return; runtime.removeDesign(id); model[id].here = false; },
    async addDesign(id) {
      const it = model[id];
      if (it.here) return;
      const design = one(pool[id].designs), done = runtime.addDesign(design);
      if (random() < 0.5) await DO.setOwn(id);
      await done; Object.assign(it, { design, here: true }); settle(id);
      runtime.setOnScreen(id, true);
    },
    async move(id) { if (model[id].here) { const keys = runtime.showMe.list(id).filter(e => !e.with?.length); runtime.showMe.play(id, one(keys).key).catch(() => {}); } },
    async cut(id) { if (model[id].here) runtime.commands.run(all[id], async () => {}); },
    async coat(id) { if (model[id].here) coat(all[id], one(['gold', 'ice', 'white']), one([100, 900, 5000])).progress = random(); },
    async season(id) { if (id === 'persephone' && model[id].here) runtime.commands.run(all[id], g => turnTo(g, seasonOf(all[id]) === 'winter' ? 'spring' : 'winter', 700)); },
    async evil(id) { if (model[id].here) all[id].evil = all[id].evil ? null : { until: clockNow() + 60000, chased: new Set() }; },
  };
  try {
    await step(5);
    for (let i = 0; i < STEPS; i++) {
      const id = one(ids), what = one([...Object.keys(DO), 'setOwn', 'setCompanion']);
      log.push(`${what} ${id}`); did.set(what, (did.get(what) ?? 0) + 1);
      await DO[what](id);
      const check = at => {
        const where = `order ${n}, ${at}: ${log.join(', ')}`;
        for (const [name, it] of Object.entries(model)) {
          const me = all[name];
          assert.equal(!!me, it.here, where);
          if (!me) continue;
          const { design } = laid(it.design, it.set), there = (chosen, none) => (skinsFor(design).includes(chosen) ? chosen : none), worn = { skin: there(it.chosen.skin, 'original'), chute: there(it.chosen.chute, 'match') };
          const { skin: chosen, parachute, worn: told } = runtime.getCompanion(name);
          assert.deepEqual({ skin: chosen, chute: parachute.color }, it.chosen, where);
          assert.deepEqual(told ? { skin: told.skin, chute: told.chute } : it.chosen, worn, where);
          assert.equal(bottom(me.look), lookFor(me.design, worn.skin), `${where}: wears ${bottom(me.look).key}`);
          assert.equal(me.parachute.color, worn.chute, where);
          assert.deepEqual(Object.keys(me.design.skins || {}), Object.keys(design.skins || {}), where);
          assert.equal(designFor(name)(), me.design, where);
          if (saved.has(`companion.${name}`)) assert.deepEqual([textOf(live, name).skin, textOf(live, name).parachute.color], [it.saved.skin, it.saved.chute], where);
        }
        assert.deepEqual([live.errors, live.failed()], [[], []], where);
        assert.ok(!seen(live).has(MISSING), `${where}: a letter without a color`);
      };
      check('at once');
      for (let f = 1 + Math.floor(random() * 12); f > 0; f--) { await step(); check(`${f} frames before the next`); }
    }
  } finally { await live.stop(); }
}
