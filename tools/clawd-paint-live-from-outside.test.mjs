// Clawd in a skin somebody painted, in the running app: he lives by himself, does all that the menu can ask him for, is picked up,
// falls, turns evil and fights, with his little ones, and in every frame his paint is on his body and nowhere else. And it changes
// nothing he does: painted in his own color he can't be told from him without paint, by nothing that is drawn.
//   node --test tools/clawd-paint-live-from-outside.test.mjs         (KEYS=noodling,nap for some of what the menu asks for)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { setImmediate as breathe } from 'node:timers/promises';
import { LoggedCanvas, drawnSoFar, emptyLog } from './lib/logged-canvas.mjs';

class Canvas extends LoggedCanvas { style = {}; addEventListener() {} removeEventListener() {} }
globalThis.document = { createElement: () => new Canvas() };   // (before the engine, which makes some as it loads)
globalThis.window = globalThis;
globalThis.devicePixelRatio = 1;
const { createRuntime } = await import('../runtime/index.js'), { randomFrom, seedOf } = await import('../preview/gallery/random.js');
const { openColoring } = await import('../maker/coloring.js'), { cleanOwnSkin, writeSkin } = await import('../engine/own-file.js');
const { duelOn } = await import('../engine/duel.js'), { spawnBabies } = await import('../engine/acts.js'), { colorOf } = await import('../engine/pixels.js'), { SHUT, darker } = await import('./lib/clawd-seen.mjs');
const { ownLook } = await import('../engine/look-over.js');

const read = id => JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)));
const ID = 'my-000000000001', WIDTH = { front: 12, side: 9 }, all = view => Array.from({ length: 4 * WIDTH[view] }, (_, i) => [i % WIDTH[view], Math.floor(i / WIDTH[view])]);
const WINDOWS = [{ id: 'a', l: 120, t: 420, r: 620, b: 640, z: 3 }, { id: 'b', l: 640, t: 300, r: 1120, b: 560, z: 4 }];
// Each of his parts in a color of its own, and all of him in one.
const PARTS = { B: '#808080', arms: '#4060c0', legs: '#40a040', eye: '#101010' }, ONE = { B: '#3366aa', arms: '#3366aa', legs: '#3366aa' };
const inkOf = (view, c, r) => (view === 'front' ? `#f${r}${c.toString(16)}00f` : `#f${r}${c.toString(16)}0f0`), isPaint = color => /^#f[0-3][0-9a-b]0(0f|f0)$/.test(color);
// (An eye that is shut is a darker shade of the paint it lies on.)
const shutPaints = new Set(['front', 'side'].flatMap(view => all(view).map(([c, r]) => darker(inkOf(view, c, r), SHUT)))), isShut = color => shutPaints.has(color);
function skin(colors, does) {
  const coloring = openColoring(read('clawd'), { id: ID, name: 'Mine' });
  for (const [part, color] of Object.entries(colors)) coloring.choose([part], color);
  does?.(coloring);
  const got = cleanOwnSkin(JSON.parse(writeSkin({ for: 'clawd', skin: coloring.result() })).skin);
  assert.ok(got && !got.left);
  return got.skin;
}
// (There are 64 colors for paint at most: the front has 48, so the side has one for each row.)
const SKINS = { painted: skin(PARTS, one => { for (const [c, r] of all('front')) one.paint('front', [[c, r]], inkOf('front', c, r)); for (const [c, r] of all('side')) one.paint('side', [[c, r]], inkOf('side', 0, r)); }), bare: skin(PARTS),
  alike: skin(ONE, one => { for (const view of ['front', 'side']) one.paint(view, all(view), ONE.B); }), plain: skin(ONE) };

// What is seen of him and his little ones in this frame: where each is, and its squares with their colors, as they are seen and in his skin
// alone, without what lies over it. (Not drawn: nothing.)
const look = me => [me, ...(me.babies ?? []).map(({ c }) => c)].map(one => ({ at: [one.x, one.y, one.s, one.alpha, one.rot, one.view, one.face].map(v => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)).join(), covered: !!one.look.laid || one.look.key !== ID,
  size: one.shape && `${one.view} ${Math.round(one.shape.bw)} by ${Math.round(one.shape.bh)}`, squares: (one.rig?.layers ?? []).flatMap(({ px }) => px ?? []).map(([c, r, tag, ink]) => [`${c},${r}`, ...[one.look, ownLook(one)].map(look => colorOf(tag, c, r, 0, look, ink).toLowerCase())]) }));

// He does it in that skin. script gets { runtime, me, step, until, play }.
async function film(which, script, { watch = false } = {}) {
  let time = 1000, n = 0, hear = null;
  const { random } = Math, { error: said } = console, frames = new Map(), errors = [], drawn = [], seen = [], text = new Map();
  console.error = error => { errors.push(String(error?.stack ?? error)); };
  Math.random = randomFrom(seedOf('clawd, painted'));
  emptyLog();
  const runtime = await createRuntime({ canvas: new Canvas(300, 150, { counts: true }), designs: Object.fromEntries(['clawd', 'bit', 'duck'].map(id => [id, read(id)])), options: { companions: ['clawd', 'bit'], size: 4, activity: 'lively', alive: false, gatherings: 'never' },
    clock: { now: () => time, requestFrame: cb => { frames.set(++n, cb); return n; }, cancelFrame: id => frames.delete(id) }, storage: { get: key => text.get(key) ?? null, set: (key, value) => text.set(key, value) },
    input: { subscribe: listener => { hear = listener; return () => {}; } },
    world: { snapshot: () => ({ viewport: { width: 1200, height: 800, dpr: 1 }, home: { x: 850, doorX: 910, scale: 5 }, occluders: WINDOWS, surfaces: WINDOWS.map(({ id, l, r, t }) => ({ id: `${id}:top`, ownerId: id, kind: 'edge', x1: l, x2: r, y: t })) }) } });
  const failed = [], me = () => runtime.inspect.all.clawd;
  runtime.on('change', change => { if (change.type === 'failed') failed.push(change); });
  const frame = async () => { time += 33; const now = [...frames.values()]; frames.clear(); for (const cb of now) cb(time); await breathe(); };
  const step = async (count = 1) => { for (let i = 0; i < count; i++) { await frame(); drawn.push(drawnSoFar()); if (watch) seen.push(look(me())); } };
  const until = async (done, most) => { for (let i = 0; i < most && !done(); i++) await step(); return !!done(); };
  const play = async (key, options, most = 700) => { let over = null; runtime.showMe.play('clawd', key, options).then(answer => { over = answer; }, error => { over = { reason: String(error) }; }); await until(() => over, most); return over; };
  try {
    runtime.setOwn('clawd', { skins: [SKINS[which]] });
    runtime.setCompanion('clawd', { skin: ID });
    runtime.start();
    await step(30);
    assert.equal(me().look.key, ID);
    const answer = await script({ runtime, get me() { return me(); }, step, until, play, input: event => hear(event) });
    assert.deepEqual([errors, failed], [[], []], which);
    return { drawn, seen, answer };
  } finally {
    const gone = runtime.destroy();
    for (let i = 0; i < 20; i++) await frame();
    await gone;
    Math.random = random; console.error = said;
  }
}

// The same script four times. Painted or not, he does the same; all his squares are as without paint, but his body's, and those are
// painted, every one. And in his own color nothing drawn on the screen is another.
async function same(what, script, { sizes = 2 } = {}) {
  const [painted, bare] = [await film('painted', script, { watch: true }), await film('bare', script, { watch: true })], bad = [], shapes = new Set();
  let squares = 0;
  assert.deepEqual(painted.answer, bare.answer, `${what}: it comes to the same`);
  assert.equal(painted.seen.length, bare.seen.length, `${what}: as long`);
  painted.seen.forEach((ones, i) => {
    const others = bare.seen[i];
    if (ones.length !== others.length) bad.push(`frame ${i}: ${ones.length} of them, not ${others.length}`);
    ones.forEach((one, k) => {
      const other = others[k], says = `frame ${i}${k ? `, a little one` : ''}, ${one.size}`;
      if (!other || one.at !== other.at || one.squares.length !== other.squares.length) { bad.push(`${says}: ${one.at}, not ${other?.at}`); return; }
      const off = one.squares.findIndex(([place, color, skin], j) => {
        const [there, was, bare] = other.squares[j];
        if (place !== there) return true;
        if (isPaint(color)) { squares++; return !one.covered && was !== PARTS.B; }
        if (isShut(color)) return !one.covered && was !== darker(PARTS.B, SHUT);
        // (A light over him, as in his big attack Ultrathink, mixes with what he wears: with his paint where that is, and nowhere else.)
        if (one.covered && color !== was) return !(isPaint(skin) ? bare === PARTS.B : isShut(skin) && bare === darker(PARTS.B, SHUT));
        return color !== was || (!one.covered && [PARTS.B, darker(PARTS.B, SHUT)].includes(was));
      });
      if (off >= 0) bad.push(`${says}: ${one.squares[off]}, without paint ${other.squares[off]}`);
      if (one.size) shapes.add(one.size);
    });
  });
  assert.equal(bad.length, 0, `${what} (${bad.length}): ${bad.slice(0, 8).join(' | ')}`);
  assert.ok(squares > 1000 && shapes.size >= sizes, `${what}: ${squares} painted squares in ${[...shapes]}`);
  const [alike, plain] = [await film('alike', script), await film('plain', script)], first = plain.drawn.findIndex((frame, i) => frame !== alike.drawn[i]);
  assert.ok(first < 0 && plain.drawn.length === alike.drawn.length, `${what}: painted in his own color another picture from frame ${first} on`);
}

// What the menu can ask him for, some at a time. (Asked of the runtime, so what is new is there by itself. And before the first test, or that begins meanwhile: a page has one runtime.)
const KEYS = process.env.KEYS?.split(',') ?? await film('plain', async ({ runtime }) => runtime.showMe.list('clawd').map(({ key }) => key)).then(({ answer }) => answer), PER = 8;

test('he lives by himself for a while', () => same('by himself', async ({ runtime, step, input }) => {
  runtime.setOptions({ alive: true });
  for (let i = 0; i < 1500; i++) { if (i % 250 === 9) input({ type: 'move', x: 100 + i / 2, y: 90, pointerId: 1, pointerType: 'mouse', pressed: false }); await step(); }
}));

for (let i = 0; i < KEYS.length; i += PER) { const some = KEYS.slice(i, i + PER); test(`asked for ${some.join(', ')}`, () => same(some.join(), async ({ runtime, play, until, me }) => {
  const answers = {};
  for (const key of some) {
    const { partner } = runtime.showMe.list('clawd').find(one => one.key === key);
    answers[key] = await play(key, partner ? { with: runtime.showMe.partners('clawd', key)[0] } : undefined);
    await until(() => me.idle, 200);
  }
  return answers;
}, { sizes: 1 })); }

test('picked up, carried and let go, and in every size he can have', () => same('picked up', async ({ runtime, step, until, input, me }) => {
  for (const size of [0, 2, -2]) {
    runtime.setCompanion('clawd', { size });
    await step(20);
    const at = { x: me.x, y: me.y - 3 * me.s, pointerId: 3, pointerType: 'mouse' };
    input({ ...at, type: 'move', pressed: false }); input({ ...at, type: 'down' });
    for (let i = 1; i <= 40; i++) { input({ ...at, type: 'move', x: 200 + 14 * i, y: at.y - Math.min(300, 40 * i), pressed: true }); await step(); }
    input({ ...at, type: 'up', x: 760, y: at.y - 300 });
    await until(() => me.idle && !me.held, 400);
  }
}));

test('as an evil one, in a duel, and with his little ones', () => same('evil', async ({ runtime, step, until, me }) => {
  runtime.commands.run(me, spawnBabies);
  await until(() => me.babies.length > 1, 300);
  await step(200);
  runtime.commands.turnEvil(me);
  const evil = await until(() => me.evil, 300);
  await step(400);
  runtime.commands.startDuel(me, runtime.inspect.all.bit);
  const fights = await until(() => duelOn(), 600);
  await until(() => !duelOn(), 2500);
  assert.ok(evil && fights);
}, { sizes: 3 }));

test('with clothes, and in a coat of paint for a while', () => same('clothes', async ({ runtime, step, play }) => {
  for (const [head, body] of [['tophat', 'suit'], ['crown', 'cape'], ['none', 'none']]) {
    runtime.setCompanion('clawd', { outfit: { head, body } });
    await step(10);
    await play('near'); await play('nap', undefined, 300);
  }
}));
