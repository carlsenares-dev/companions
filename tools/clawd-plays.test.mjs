// Clawd with animations and skins somebody made for him. His body is a block, and a picture of an animation is a drawing: here he
// goes from one to the other and back in the running runtime, and each picture wears what he wears as he stands.
//   node --test tools/clawd-plays.test.mjs
import { startLive, design as read } from './live-runtime.mjs';           // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { sleep } from '../engine/acts.js';
import { asDrawing } from '../engine/block.js';
import { placesOn } from '../engine/block-shape.js';
import { duelOn } from '../engine/duel.js';
import { colorOf } from '../engine/pixels.js';
import { isSwitched } from '../engine/play-moments.js';
import { shapeIn } from '../engine/play-pictures.js';
import { buildCompanion } from '../engine/rig.js';
import { SKINS, evilLook, lookFor } from '../engine/skins.js';
import { travelTo } from '../engine/travel.js';
import { effective } from '../runtime/own.js';
import { madeId, madeOf, momentsOf, paintedOf } from './lib/our-plays.mjs';

const CLAWD = read('clawd'), MOMENTS = momentsOf(CLAWD), FILES = Object.values(MOMENTS), SHAPES = { front: CLAWD.shapes.normal, side: CLAWD.shapes.side }, EYE = CLAWD.colors.eye.toLowerCase();
const picksOf = files => Object.fromEntries(files.filter(({ play }) => !isSwitched(play.as)).map(({ play }) => [play.as, play.id]));
const recolored = ({ colors, ...file }) => ({ ...file, colors: { ...colors, [Object.keys(colors)[0]]: '#13579b' } });
const never = error => { throw error; };
// The pictures of each that are on for the first time in a round: some are there twice.
const FIRST = Object.fromEntries(effective(CLAWD, { animations: FILES, plays: picksOf(FILES) }, never).design.plays.map(({ as, steps }) => [as, steps.flatMap(([look], i) => (steps.findIndex(step => step[0] === look) === i ? [i] : []))]));

// ---------- one frame of him ----------
// The number of the picture that is on, or -1. (looking: that is asked from here, and one that is broken doesn't throw then.)
let looking = false;
function pictureOf({ design, pose }) {
  looking = true;
  try { return Math.max(-1, ...(design.plays ?? []).map(play => play.steps.findIndex(([look]) => look === pose.variant))); } finally { looking = false; }
}
// What the engine drew of him last: the squares of a block all have the block's tags, those of a drawing its letter.
const bodyOf = ({ rig }) => { const its = rig.px.filter(([, , tag]) => /^@[\^_]?(body|B)$/.test(tag)); return { block: its.filter(([, , tag]) => tag.endsWith('body')), drawing: its.filter(([, , tag]) => tag.endsWith('B')) }; };
// He is the block, whole, with his eyes, arms and legs where one of that size has them.
function isBlock(me, what) {
  const { block, drawing } = bodyOf(me), { bw, bh, leg } = me.shape, side = me.view === 'side', [w, h] = [Math.max(4, Math.round(bw)), Math.max(2, Math.round(bh))], left = -Math.floor(w / 2), top = me.rig.top, places = placesOn(w, h, side);
  const at = tag => new Set(me.rig.px.filter(([, , its]) => its === tag).map(([c, r]) => `${c},${r}`)), there = c => (side && me.face < 0 ? -1 - (left + c) : left + c);
  assert.deepEqual([me.pose.variant ?? null, drawing.length, block.length], [null, 0, w * h - (me.pose.breath ? 2 : 0)], `${what}: ${w} by ${h}`);
  if (me.pose.eyes === 'center' && !me.pose.blink && !me.gaze) assert.deepEqual([...at('E')].sort(), places.eyes.map(([c, r]) => `${there(c)},${top + r}`).sort(), `${what}: his eyes`);
  if (me.pose.legs === 'stand' && leg >= 1) assert.ok(places.legs.every(c => at('@legs').has(`${there(c)},${top + h}`)), `${what}: his legs`);
  if (me.pose.armL !== 'none') assert.ok(at('@arms').size, `${what}: his arms`);
}

// Him in the middle of the screen, with these files, all of them picked.
// (attack: another way of fighting than his own, as one that somebody made of him has it.)
async function page(run, { set = {}, plays = picksOf(FILES), options = {}, errors = 0, more = [], attack = CLAWD.moves.attack, ...rest } = {}) {
  const designs = Object.fromEntries(['clawd', ...more].map(id => [id, read(id)]));
  designs.clawd = { ...designs.clawd, moves: { ...designs.clawd.moves, attack } };
  const live = await startLive({ designs, options: { alive: false, gatherings: 'never', size: 3, companions: Object.keys(designs), ...options }, ...rest });
  try {
    live.runtime.setCompanion('clawd', { plays });
    live.runtime.setOwn('clawd', { animations: FILES, ...set });
    await live.step(40);
    const out = await run(live, live.all.clawd);
    assert.deepEqual([live.errors.length, live.failed()], [errors, []], live.errors.map(error => error?.stack ?? error).join('\n'));
    return out;
  } finally { await live.stop(); }
}
// Each moment, from its start. Answers with what tells whether it is over.
const START = {
  walk: ({ runtime }, me) => { const it = {}; runtime.commands.run(me, async g => { await travelTo({ ledge: me.anchor.ledge, dx: me.x - me.anchor.ledge.geom().x1 + (it.by = me.x < 600 ? 300 : -300), rest: 'stand' }, g, 'walk'); it.over = true; }); return it; },
  sleep: ({ runtime }, me) => { const it = { until: false }; runtime.commands.run(me, async g => { await sleep(g, () => it.until, { minMs: 0 }); it.over = true; }); return it; },
  attack: ({ runtime }) => { const it = {}; runtime.showMe.play('clawd', 'pests:bug').then(() => { it.over = true; }); return it; },
  ...Object.fromEntries(['idle', 'dance'].map(as => [as, ({ runtime }) => { const it = {}; runtime.showMe.play('clawd', `clawd.${MOMENTS[as].play.id}`).then(() => { it.over = true; }); return it; }])),
};

// ---------- there and back ----------
test('in each of his moments he is his pictures, square by square, and the block before, between and after', () => page(async (live, me) => {
  const faces = new Set();
  for (const as of Object.keys(MOMENTS)) for (const _ of [1, 2]) {                                   // (twice: he walks one way, then the other)
    const { play: { pictures, view }, colors } = MOMENTS[as], eye = Object.keys(colors).find(ch => colors[ch].toLowerCase() === EYE), seen = new Set(), stands = JSON.stringify([me.shape, me.view]);
    const off = live.runtime.on('drawn', () => {
      const i = pictureOf(me);
      if (i < 0) { isBlock(me, `${as}, beside its pictures`); return; }
      seen.add(i);
      if (as === 'walk') faces.add(me.face);
      const { art } = pictures[i], w = art[0].length, left = -Math.floor(w / 2), mirrored = view === 'side' && me.face < 0, now = new Map(me.rig.px.map(([c, r, tag, ink]) => [`${mirrored ? -1 - c : c},${r}`, colorOf(tag, c, r, 0, me.look, ink)?.toLowerCase()]));
      assert.deepEqual([me.shape, me.view, bodyOf(me).block.length], [{ bw: w, bh: art.length, leg: 0 }, view, 0], as);
      // (His eyes look about, and shut: they are the engine's.)
      art.forEach((row, r) => [...row].forEach((ch, c) => { const got = now.get(`${left + c},${r - art.length}`); if (ch !== eye && !(ch !== '.' && got === EYE)) assert.equal(got, ch === '.' ? undefined : colors[ch].toLowerCase(), `${as}, picture ${i}: ${c},${r}`); }));
    });
    const it = START[as](live, me);
    if (as === 'sleep') { assert.ok(await live.until(() => seen.size === FIRST[as].length, 600)); assert.ok(me.sleeping); it.until = true; }
    assert.ok(await live.until(() => it.over && me.idle, 2500), as);
    off();
    await live.step(40);
    assert.deepEqual([...seen].sort(), FIRST[as], `${as}: all of them were on`);
    isBlock(me, `after ${as}`);
    assert.equal(JSON.stringify([me.shape, me.view]), stands, `after ${as}`);
  }
  assert.equal(faces.size, 2, 'he walked both ways');
}));

// Everything that can end a picture, while that one is on.
const CUTS = {
  'its file goes': live => live.runtime.setOwn('clawd', { animations: [] }),
  'its file is changed': live => live.runtime.setOwn('clawd', { animations: FILES.map(recolored) }),
  'it throws': (live, me, as) => { const play = me.design.plays.find(one => one.as === as), { steps } = play; Object.defineProperty(play, 'steps', { get() { if (!looking) throw new Error('a broken animation'); return steps; } }); },
  'he is picked up': (live, me) => { const at = { pointerId: 1, x: me.x, y: me.y - 3 * me.s }; live.input({ ...at, type: 'down' }); live.input({ ...at, type: 'move', x: at.x + 40, y: at.y - 90, pressed: true }); },
  'what he stands on goes': live => { live.screen.surfaces = []; live.screen.occluders = []; },
  'something else comes': (live, me) => { live.runtime.commands.run(me, async () => {}); },
};
// (What he does ends in the frame after another run has taken its place, and a broken one is asked for its pictures in the next
// frame: that one still has the picture, all of it.)
const LATER = new Set(['he is picked up', 'something else comes', 'it throws']);
const TOP = { surfaces: [{ id: 'w:top', ownerId: 'w', kind: 'edge', x1: 100, x2: 1100, y: 400 }], occluders: [{ id: 'w', l: 100, t: 400, r: 1100, b: 700, z: 5 }], options: { initialSpots: { clawd: { surfaceId: 'w:top', at: 0.3, rest: 'stand' } } } };
for (const [how, cut] of Object.entries(CUTS)) test(`cut off at every picture, because ${how}: he is the block again at once, and stands as ever in the end`, async () => {
  for (const [as, all] of Object.entries(FIRST)) for (const i of all) await page(async (live, me) => {
    const { play: { pictures } } = MOMENTS[as], what = `${as}, picture ${i}`, before = JSON.stringify([me.shape, me.view]), it = START[as](live, me);
    assert.ok(await live.until(() => pictureOf(me) === i, 900), what);
    cut(live, me, as);
    // (That the window is gone is seen when the engine looks for it the next time.)
    if (how === 'what he stands on goes') assert.ok(await live.until(() => pictureOf(me) < 0, 30), `${what}: he falls`);
    let old = 0;
    const most = how === 'its file is changed' ? Infinity : LATER.has(how) ? 1 : 0;      // (a changed one goes on in its new pictures)
    const off = live.runtime.on('drawn', () => { const n = pictureOf(me); if (n < 0) { isBlock(me, what); return; } old++; assert.deepEqual([me.shape.bw, me.shape.bh, bodyOf(me).block.length], [pictures[n].art[0].length, pictures[n].art.length, 0], `${what}: all of the picture`); });
    await live.step(2);
    assert.ok(old <= most, `${what}: it was still on, ${old} frames`);
    if (how === 'he is picked up') { assert.ok(me.held, what); await live.step(20); live.input({ type: 'up', pointerId: 1, x: me.x, y: me.y }); }
    it.until = true;
    assert.ok(await live.until(() => me.idle && !me.held, 2500), what);
    assert.ok(old <= most, what);
    off();
    await live.step(60);
    isBlock(me, what);
    assert.equal(JSON.stringify([me.shape, me.view]), before, what);
  }, { ...TOP, errors: how === 'it throws' ? 1 : 0 });
});

// One with a single attack makes the drawn one in a duel, too. One with several keeps those there, and the drawn one is for bugs.
for (const [says, attack, drawn] of [['with a single attack, in a duel the drawn one is in his pictures', 'sword', true], ['with several of his own he keeps those in a duel', undefined, false]]) test(`${says}, and both stand as ever after it`, () => page(async (live, me) => {
  let over = null, on = 0, block = 0;
  // (While Bit has him in coarse squares, those are drawn in his place and he isn't: his drawing is the one from before that.)
  live.runtime.on('drawn', () => { if (pictureOf(me) >= 0) on++; else if (me.alpha > 0) { isBlock(me, 'in a duel'); block++; } });
  // (It comes once or twice a duel, but not in one he loses before he gets to it.)
  for (let i = 0; i < (drawn ? 4 : 2) && !on; i++) {
    over = null;
    live.runtime.showMe.play('clawd', 'fight.duel', { with: 'bit' }).then(answer => { over = answer; });
    assert.ok(await live.until(() => duelOn(me), 900));
    assert.ok(await live.until(() => over, 6000));
    await live.step(60);
  }
  assert.deepEqual([over.played, on > 0, block > 200, [me.shape.bw, me.shape.bh, me.shape.leg]], [true, drawn, true, SHAPES.front], `${on} frames in a picture, ${block} as the block`);
}, { more: ['bit'], attack }));

test('it is off, or rests in what he wears: he does it all as the block', () => page(async (live, me) => {
  live.runtime.on('drawn', () => isBlock(me, 'without a picture'));
  for (const as of ['walk', 'sleep', 'attack']) {
    const it = START[as](live, me);
    if (as === 'sleep') { assert.ok(await live.until(() => me.sleeping, 900)); await live.step(30); it.until = true; }
    assert.ok(await live.until(() => it.over && me.idle, 2500), as);
  }
}, { plays: {} }));

// ---------- what he wears on a picture ----------
const GLASS = [{}, { blink: true }, { eyes: 'sleep' }, { eyes: 'left' }, { eyes: 'right' }, { eyes: 'up' }, { eyes: 'wide' }, { glasses: true }, { outfit: { body: 'none', head: 'tophat' } }, { outfit: { body: 'none', head: 'crown' } }];
const POSE = { sit: false, tilt: 0, legs: 'stand', armL: 'side', armR: 'side', eyes: 'center', face: 1, breath: false, nod: 0, pace: 1, tail: 0, outfit: { body: 'none', head: 'none' } };
function squares(design, look, pose) {
  const { layers } = buildCompanion(look.design ?? design, { ...POSE, eyeColors: look.eyes, extra: look.extra, ...pose }, 0);
  return new Map(layers.flatMap(({ px }) => px ?? []).map(([c, r, tag, ink]) => [`${c},${r}`, colorOf(tag, c, r, 0, look, ink)]));
}
const [w, h, leg] = SHAPES.front, STANDS = { front: { bw: w, bh: h, leg }, side: { bw: SHAPES.side[0], bh: SHAPES.side[1], leg: SHAPES.side[2] } };
const inPicture = (design, play, i) => ({ view: play.view, variant: play.steps[i][0], ...shapeIn(design, play, i) });

test('a picture of him as he stands looks as he stands: in every skin, in one somebody painted, evil or not, both ways, with his eyes shut and with a hat', () => {
  // (Under an eye nobody can paint. There it goes on with what is beside it, on the block and in the picture alike.)
  const eyes = { 12: [2, 9], 9: [3, 7] }, isEye = (c, r, w) => r === 1 && eyes[w].includes(c), PAINT = { some: undefined, 'all of it': (c, r, w) => !isEye(c, r, w), 'one half': (c, r, w) => c < w / 2 && !isEye(c, r, w) };
  for (const view of ['front', 'side']) for (const from of [undefined, 'white', 'gold']) for (const [which, on] of Object.entries(PAINT)) {
    const wide = view === 'side' ? 9 : 12, skin = paintedOf(CLAWD, 5, { from, ...(on && { every: (c, r) => on(c, r, wide) }) }), { design, gone, rests } = effective(CLAWD, { animations: [madeOf(CLAWD, 'still', 'idle', { view, n: 9 })], skins: [skin] }, never), [play] = design.plays;
    assert.deepEqual([gone, rests], [[], []]);
    for (const name of from || on ? [skin.id] : [...Object.keys(SKINS), skin.id]) for (const isEvil of [false, true]) for (const face of [1, -1]) for (const more of GLASS) {
      const plain = lookFor(design, name), look = isEvil ? evilLook(design, plain) : plain, [stands, shows] = [STANDS[view], inPicture(design, play, 0)].map(pose => squares(design, look, { view, face, ...pose, ...more }));
      // (From the side the arm behind him is a shade darker as he stands, and one color with the other in a picture.)
      if (view === 'side') for (const all of [stands, shows]) for (const c of [-6, -5, 4, 5]) all.delete(`${c},-3`);
      assert.deepEqual([...shows].sort(), [...stands].sort(), `${view} ${face}, ${name} from ${from}, ${which} painted${isEvil ? ', evil' : ''}, ${JSON.stringify(more)}`);
    }
  }
});

test('his hat goes up and down with his head, in each picture', () => {
  for (const [way, as, view] of [['hop', 'idle', 'front'], ['breathe', 'sleep', 'front'], ['step', 'walk', 'side']]) {
    const file = madeOf(CLAWD, way, as, { view }), { design } = effective(CLAWD, { animations: [file], plays: picksOf([file]) }, never), [play] = design.plays, look = lookFor(design), heights = new Set();
    // How far the lowest row of the hat is from the top of his head, and where that is.
    const over = pose => { const bare = squares(design, look, { view, ...pose }), hat = squares(design, look, { view, ...pose, outfit: { body: 'none', head: 'tophat' } }), rows = [...hat].filter(([at, color]) => bare.get(at) !== color).map(([at]) => Number(at.split(',')[1])), head = Math.min(...[...bare.keys()].map(at => Number(at.split(',')[1]))); heights.add(head); return [Math.min(...rows) - head, Math.max(...rows) - head]; };
    const rest = over(STANDS[view]);
    play.steps.forEach((_, i) => assert.deepEqual(over(inPicture(design, play, i)), rest, `${way}, picture ${i}`));
    assert.ok(heights.size > 1 || way === 'step', way);
  }
});

test('with his animations in the design every square of the block is as without them, and what one of them needs is nowhere on it', () => {
  const { design } = effective(CLAWD, { animations: FILES, plays: picksOf(FILES), skins: [paintedOf(CLAWD, 5)] }, never), with0 = effective(CLAWD, { skins: [paintedOf(CLAWD, 5)] }, never).design;
  assert.deepEqual([Object.hasOwn(design.body, 'side'), design.body.kind, Object.keys(design.body.variants).length > 0, Object.keys(design.body.sideVariants).length > 0], [false, 'block', true, true]);
  assert.equal(asDrawing(design).body.side.variants, design.body.sideVariants);
  for (const name of [...Object.keys(SKINS), madeId(5)]) for (const [shape, [bw, bh, leg]] of Object.entries(CLAWD.shapes)) for (const view of ['front', 'side']) for (const face of [1, -1]) {
    const pose = { view, face, bw, bh, leg };
    assert.deepEqual(squares(design, lookFor(design, name), pose), squares(with0, lookFor(with0, name), pose), `${name}, ${shape}, ${view}`);
  }
});

test('whatever else is laid in with them, his body, his animations and his moves stay the same objects, and with nothing he is the very design', () => {
  const set = { animations: FILES, plays: picksOf(FILES) }, one = effective(CLAWD, set, never).design, other = effective(CLAWD, { ...set, animations: structuredClone(FILES), skins: [paintedOf(CLAWD, 7)] }, never).design;
  assert.deepEqual([other === one, other.body === one.body, other.plays === one.plays, other.moves === one.moves, Object.keys(other.skins)], [false, true, true, true, [madeId(7)]]);
  for (const nothing of [{}, { animations: [], skins: [] }]) assert.equal(effective(CLAWD, nothing, never).design, CLAWD);
});
