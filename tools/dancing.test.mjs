// Companions that dance what somebody made for them ("dance" in engine/play-moments.js), beside the ready moves: on the beat, when which
// one comes, and that nothing of it is left wherever it ends (danceIn in engine/plays.js, dance in engine/together.js, Show me).
//   node --test tools/dancing.test.mjs        BEFORE_DANCES=<a commit that has no own dances>: also that all others dance as they did
import { design as read, startLive } from './live-runtime.mjs';           // (first: it brings what the engine needs of a page while it loads)
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clockNow } from '../engine/clock.js';
import { makeCompanion } from '../engine/companion.js';
import * as fx from '../engine/particles.js';
import { pictureAt } from '../engine/play-pictures.js';
import { playsFor } from '../engine/plays-here.js';
import { props } from '../engine/stage.js';
import * as today from '../engine/together.js';
import { effective } from '../runtime/own.js';
import { leaningOf, madeId } from './lib/our-plays.mjs';

const BEAT = 500, FRAME = 33;                                  // ms of a beat of a party, and of a frame here
const never = error => { throw error; };

// A dance somebody made: it leans to the right in every second picture, in pictures much wider than it is. each: how long each shows, ms.
function danceOf(design, n, { view = 'front', each = [250, 250] } = {}) {
  const { play, ...file } = leaningOf(design, 'dance', { view, n }), wide = '.'.repeat(6);
  return { ...file, play: { ...play, name: `Dance ${n}`, pictures: each.map((ms, i) => { const { art, ...rest } = play.pictures[i % 2]; return { ...rest, ms, art: art.map(row => wide + row + wide) }; }) } };
}
// Music that began at t0, for as long as it's on.
const musicFrom = (t0, more) => { const P = { host: null, t0, beatMs: BEAT, on: true, live: () => P.on, beat: now => { const at = Math.max(0, now - t0) / BEAT; return { n: Math.floor(at), f: at % 1 }; }, ...more }; return P; };
const lights = me => [...props].filter(({ kind, of }) => kind === 'partyLight' && of === me).length;
const pictureOf = ({ design, pose }) => { const play = design.plays?.find(({ id }) => pose.variant?.startsWith(`${id}-`)); return play ? [Number(play.id.slice(3)), play.steps.findIndex(([look]) => look === pose.variant)] : null; };
// No larger than it ever is without a picture, and in none.
const isItself = me => { const all = Object.values(me.shapes), { bw, bh } = me.shape; return !me.pose.variant?.startsWith('my-') && bw <= Math.max(...all.map(shape => shape.bw)) && bh <= Math.max(...all.map(shape => shape.bh)); };

// One of ours on a window, with these dances. run(live, me, names): names are those of the dances, in their order.
async function onStage(id, dances, run, { does, skin, errors = 0, ...more } = {}) {
  const live = await startLive({ designs: { [id]: read(id) }, options: { alive: false, gatherings: 'never', size: 3, companions: [id], initialSpots: { [id]: { surfaceId: 'w:top', at: 0.5, rest: 'stand' } } },
    surfaces: [{ id: 'w:top', ownerId: 'w', kind: 'edge', x1: 100, x2: 1100, y: 400 }], occluders: [{ id: 'w', l: 100, t: 400, r: 1100, b: 700, z: 5 }], ...more });
  try {
    const me = live.all[id], names = dances.map(({ play }) => `${id}.${play.id}`);
    live.runtime.setCompanion(id, { ...(skin && { skin }), ...(does && { does: Object.fromEntries(names.map((name, i) => [name, does[i]])) }) });
    if (dances.length) live.runtime.setOwn(id, { animations: dances });
    await live.step(40);
    assert.equal(me.design.plays?.length ?? 0, dances.length);
    const out = await run(live, me, names);
    assert.deepEqual([live.errors.length, live.failed()], [errors, []], live.errors.map(error => error?.stack ?? error).join('\n'));
    return out;
  } finally { await live.stop(); }
}
// It dances: { P, over } with the music, which begins now or `late` ms ago. A frame later it's on.
function dances({ runtime }, me, { late = 0, only, end, dance = today.dance, ...more } = {}) {
  const it = { over: false, P: musicFrom(clockNow() - late, more) };
  runtime.commands.run(me, async g => { await dance(g, it.P, end, only); it.over = true; });
  return it;
}
// Every frame of so many beats: { at: the beat, picture, ... }.
async function framesOf({ step }, me, { P }, beats, look = () => ({})) {
  const all = [];
  for (let at; (at = (clockNow() - P.t0) / BEAT) < beats;) { await step(); at = (clockNow() - P.t0) / BEAT; all.push({ at, picture: pictureOf(me), view: me.view, ...look(me) }); }
  return all;
}

// ---------- on the beat ----------
const RATIOS = [1 / 4, 1 / 2, 1, 2, 4, 8, 16], ROUNDS = [180, 250, 350, 360, 500, 700, 720, 1000, 1400, 1420, 2000, 2800, 2840, 4000, 5600, 5700, 8000];
test('a round of 180 ms to 8 s takes the number of beats that is closest by ratio, and begins on one', () => {
  const { design } = effective(read('bit'), { animations: [danceOf(read('bit'), 1)] }, never), [play] = design.plays;
  for (const round of ROUNDS) {
    const its = { ...play, steps: play.steps.map(([look]) => [look, round / 2]) }, me = makeCompanion({ ...design, plays: [its] }, 1), move = playsFor(me.design).danceIn(its);
    const beats = RATIOS.reduce((a, b) => (Math.abs(Math.log(b * BEAT / round)) < Math.abs(Math.log(a * BEAT / round)) ? b : a)), ratio = beats * BEAT / round;
    assert.ok(ratio < 1.42 && ratio > 1 / 1.42, `${round}: ${ratio}`);
    // From the ninth beat on, forty times a beat.
    const begins = [];
    let last = null, k = 0;
    for (; move.frame(me, { n: 8 + Math.floor(k / 40), f: (k % 40) / 40, ms: BEAT }); k++) { const [, i] = pictureOf(me); if (i === 0 && last !== 0) begins.push(k / 40); last = i; }
    assert.equal(k / 40, Math.max(4, beats), `${round}: how long the move lasts`);
    assert.deepEqual(begins, Array.from({ length: Math.max(4, beats) / beats }, (_, i) => i * beats).map(at => Math.ceil(at * 40 - 1e-9) / 40 + 0), `${round}: where its rounds begin`);
    assert.ok(isItself(me) && me.nextPicture === Infinity, `${round}: and then nothing of it is on`);
  }
});

test('from the side it turns at the beginning of the bar, shows the pictures of where the beat is by then, and stays turned for the next bar', () => onStage('zeus', [danceOf(read('zeus'), 1, { view: 'side', each: [80, 80, 80, 80, 80, 80] })], async (live, me, [name]) => {
  const [play] = me.design.plays, stands = JSON.stringify([me.shape, me.view]), it = dances(live, me, { only: name, end: 8 }), frames = await framesOf(live, me, it, 8), first = frames.findIndex(({ picture }) => picture);
  assert.ok(first > 0 && frames[first].at * BEAT < 200, `it took ${frames[first]?.at * BEAT} ms to turn`);
  // (A round of 480 ms takes a beat, and every second of its pictures is the same one. The dance runs in the frame that has just been drawn.)
  for (const { at, picture, view } of frames.slice(first, -1)) assert.deepEqual([picture, view], [[1, pictureAt(play, at * 480) % 2], 'side'], `at ${at}`);
  await live.step(20);
  assert.deepEqual([it.over, JSON.stringify([me.shape, me.view])], [true, stands]);
}));

test('a slow dancer has a beat of its own: the pictures fit that one, and so does the bar', () => onStage('sloth', [danceOf(read('sloth'), 1, { each: [700, 700] })], async (live, me, [name]) => {
  const beat = 1 / me.design.moves.danceTempo, it = dances(live, me, { only: name, end: 8 }), frames = await framesOf(live, me, it, 8 * beat + 1);   // (one of its beats takes 1430 ms)
  const begins = frames.filter(({ picture }, i) => picture?.[1] === 0 && frames[i - 1]?.picture?.[1] !== 0).map(({ at }) => at / beat);
  assert.equal(begins.length, 8);
  begins.forEach((at, i) => assert.ok(at >= i && at < i + 0.06, `round ${i} begins at ${at}`));
  assert.ok(it.over && !pictureOf(me));
}));

test('with one picture it hops to the beat and its size stays; with more nothing but the pictures moves. Its eyes are open', () => onStage('bit', [danceOf(read('bit'), 1, { each: [400] }), danceOf(read('bit'), 2)], async (live, me, names) => {
  for (const [i, name] of names.entries()) {
    const it = dances(live, me, { only: name, end: 8 }), frames = (await framesOf(live, me, it, 7.9, ({ jump, shape, rot, bob, s, pose }) => ({ jump: jump / s, shape: `${shape.bw} ${shape.bh} ${shape.leg}`, still: !rot && !bob && pose.eyes === 'center' }))).filter(({ picture }) => picture);
    assert.ok(frames.length > 100 && frames.every(({ still }) => still));
    assert.equal(new Set(frames.map(({ shape }) => shape)).size, 1);
    if (i) assert.ok(frames.every(({ jump }) => jump === 0)); else { assert.ok(frames.every(({ jump }) => jump >= 0) && Math.max(...frames.map(({ jump }) => jump)) > 1.5); assert.ok(frames.filter(({ at }) => at % 1 < 0.06).every(({ jump }) => jump < 0.4)); }
    await live.step(20);
    assert.equal(me.jump, 0);
  }
}));

// ---------- which one comes when ----------
// The moves of a dance, one for each bar: the number of a dance somebody made, or 0 for a ready move. A picture in some of a bar is one in
// all of it (but for the turn), and none in two of them.
function barsOf(frames, from = 0) {
  const bars = [];
  for (const { at, picture } of frames) (bars[Math.floor(at / 4) - from] ??= new Set()).add(picture?.[0] ?? 0);
  return bars.map(seen => { const made = [...seen].filter(Boolean); assert.ok(made.length < 2, `two in one bar: ${made}`); return made[0] ?? 0; });
}
test('after every ready move comes one somebody made, and never the same twice running', async () => {
  const bit = read('bit');
  const of = (n, more) => onStage('bit', Array.from({ length: n }, (_, i) => danceOf(bit, i + 1, { view: i % 2 ? 'side' : 'front' })), async (live, me) => barsOf(await framesOf(live, me, dances(live, me), 4 * 40 - 0.1)), more);
  for (const n of [1, 2, 3]) {
    const bars = await of(n), made = bars.filter((_, i) => i % 2);
    assert.ok(bars.every((one, i) => !!one === !!(i % 2)), `${n}: ${bars}`);
    assert.equal(new Set(made).size, n);
    if (n > 1) assert.ok(made.every((one, i) => one !== made[i - 1]), `${n}: ${made}`);
  }
  // One that is switched off is never done.
  assert.deepEqual([...new Set(await of(3, { does: [true, false, false] }))].sort(), [0, 1]);
  assert.deepEqual([...new Set(await of(2, { does: [false, false] }))], [0]);
});

test('a round longer than a bar goes on to its end, and a ready move follows', () => onStage('bit', [danceOf(read('bit'), 1, { each: [2000, 2000, 2000, 2000] })], async (live, me) => {
  assert.deepEqual(barsOf(await framesOf(live, me, dances(live, me), 4 * 11 - 0.1)), [0, 1, 1, 1, 1, 0, 1, 1, 1, 1, 0]);
}));

test('one that joins in the middle of a bar does a ready move until the next one', () => onStage('bit', [danceOf(read('bit'), 1)], async (live, me) => {
  const frames = await framesOf(live, me, dances(live, me, { late: 5.5 * BEAT }), 11.9);
  assert.ok(frames.every(({ at, picture }) => Math.abs(at - 8) < 0.1 || !!picture === at > 8), 'its own from the eighth beat on');
}));

test('the notes and sparkles of the one that throws the party come on every beat, whatever it does', () => onStage('zeus', [danceOf(read('zeus'), 1, { view: 'side' })], async (live, me) => {
  const at = { x: 300, y: 400, s: 3 }, it = dances(live, me, { host: me, speaker: at, stand: at }), beats = [];
  let was = fx.count();
  await framesOf(live, me, it, 15.9, () => { const now = fx.count(); if (now > was) beats.push([Math.floor((clockNow() - it.P.t0) / BEAT), !!pictureOf(me) || me.view === 'side']); was = now; });
  assert.deepEqual(beats.map(([n]) => n), Array.from({ length: 16 }, (_, n) => n));
  assert.ok(beats.filter(([, own]) => own).length >= 6);
}));

test('at a real party the one that throws it and its guest do theirs, and one without any goes on as ever', async () => {
  const ids = ['bit', 'zeus', 'clawd'], live = await startLive({ designs: Object.fromEntries(ids.map(id => [id, read(id)])), options: { alive: false, gatherings: 'never', size: 3, companions: ids } }), seen = { bit: new Set(), zeus: new Set(), clawd: new Set() };
  try {
    for (const [i, id] of ['bit', 'zeus'].entries()) live.runtime.setOwn(id, { animations: [danceOf(read(id), i + 1, { view: i ? 'side' : 'front' })] });
    await live.step(40);
    const stands = ids.map(id => JSON.stringify([live.all[id].shape, live.all[id].view]));
    let over = null, danced = false;
    live.runtime.showMe.play('bit', 'party.host').then(answer => { over = answer; });
    const off = live.runtime.on('drawn', () => { for (const id of ids) { const picture = pictureOf(live.all[id]); if (picture) seen[id].add(picture.join()); if (id !== 'bit' && live.all[id].dancing) danced = true; } });
    assert.ok(await live.until(() => over, 3000));
    off();
    await live.step(200);
    assert.deepEqual([over.played, danced, ids.map(id => [...seen[id]].sort())], [true, true, [['1,0', '1,1'], ['2,0', '2,1'], []]]);
    assert.deepEqual([ids.map(id => JSON.stringify([live.all[id].shape, live.all[id].view])), ids.map(id => lights(live.all[id])), live.errors, live.failed()], [stands, [0, 0, 0], [], []]);
  } finally { await live.stop(); }
});

// ---------- Show me ----------
test('Show me does one for two bars at least and to the end of its round, with its light, also one that is switched off', () => onStage('bit', [danceOf(read('bit'), 1), danceOf(read('bit'), 2, { each: [2000, 2000, 2000, 2000] }), danceOf(read('bit'), 3)], async (live, me, names) => {
  const keys = live.runtime.showMe.list('bit').filter(({ key }) => names.includes(key));
  assert.deepEqual(keys, names.map(key => ({ key, action: key })));
  for (const [i, beats] of [8, 16, 8].entries()) {
    let answer = null, on = 0, lit = 0, began = null;
    const seen = new Set(), notes = fx.count();
    live.runtime.showMe.play('bit', names[i]).then(got => { answer = got; });
    for (let k = 0; k < 600 && !answer; k++) { await live.step(); const picture = pictureOf(me); if (picture) { began ??= clockNow(); on = clockNow() - began; seen.add(picture[0]); assert.equal(fx.count(), notes); } lit += lights(me); }
    assert.deepEqual([answer, [...seen], lights(me)], [{ played: true, reason: null }, [i + 1], 0]);
    assert.ok(on <= beats * BEAT && on > beats * BEAT - 3 * FRAME && lit * FRAME >= on, `${on} ms with a picture, ${lit} frames with a light`);
  }
}, { does: [true, true, false] }));

test('in a skin it rests in Show me says so, and at a party the companion does only ready moves', () => onStage('zeus', [danceOf(read('zeus'), 1)], async (live, me, [name]) => {
  assert.deepEqual(await Promise.race([live.runtime.showMe.play('zeus', name), live.step(200)]), { played: false, reason: 'skin' });
  assert.deepEqual(new Set(barsOf(await framesOf(live, me, dances(live, me), 4 * 10 - 0.1))), new Set([0]));
}, { skin: 'jupiter' }));

// ---------- wherever it ends ----------
// Each of these, at every frame of a bar with a ready move and one with its own. ends: the dance is over then (else a ready move does the rest
// of the bar). anew: the companion isn't where it was after it, so each time is one of its own.
const NAME = `zeus.${madeId(1)}`, WIDE = danceOf(read('zeus'), 1, { view: 'side', each: [200, 300] });
const CUTS = {
  'it is picked up': { ends: true, anew: true, cut(live, me) { const at = { pointerId: 1, x: me.x, y: me.y - me.jump - 8 * me.s }; live.input({ ...at, type: 'down' }); live.input({ ...at, type: 'move', x: at.x + 40, y: at.y - 90, pressed: true }); }, then: me => assert.ok(me.held) },
  'its window is closed': { ends: true, anew: true, frames: 6, cut(live) { live.screen.surfaces = []; live.screen.occluders = []; } },
  'the party is over': { ends: true, cut(live, me, { P }) { P.on = false; } },
  'it wears another skin': { cut(live) { live.runtime.setCompanion('zeus', { skin: 'jupiter' }); }, undo(live) { live.runtime.setCompanion('zeus', { skin: 'original' }); } },
  'the dance is switched off': { cut(live) { live.runtime.setCompanion('zeus', { does: { [NAME]: false } }); }, undo(live) { live.runtime.setCompanion('zeus', { does: {} }); } },
  'its file is deleted': { cut(live) { live.runtime.setOwn('zeus', { animations: [] }); }, undo(live) { live.runtime.setOwn('zeus', { animations: [WIDE] }); } },
};
const TWO_BARS = Math.ceil(8 * BEAT / FRAME);
for (const [how, { cut, then, undo, ends = false, anew = false, frames = 1 }] of Object.entries(CUTS)) test(`cut at every frame of two bars, because ${how}: no picture is on, and it has its own size at once`, async () => {
  let on = 0;
  const one = async (live, me, k) => {
    const what = `frame ${k}`, stands = JSON.stringify([me.shape, me.view, me.jump, me.rot, me.bob]), it = dances(live, me);
    await live.step(k);
    if (pictureOf(me)) on++;
    cut(live, me, it);
    // (What ends a run is seen in the next frame. That a window is gone is seen when the engine looks for it the next time.)
    for (let i = 0; i < frames && (!i || !isItself(me)); i++) await live.step();
    then?.(me);
    assert.ok(isItself(me), `${what}: ${me.pose.variant}, ${JSON.stringify(me.shape)}`);
    assert.equal(me.nextPicture ?? Infinity, Infinity, what);
    await live.step();
    assert.deepEqual([lights(me), isItself(me)], [ends ? 0 : 1, true], what);
    if (anew) return;
    it.P.on = false;
    undo?.(live);
    assert.ok(await live.until(() => it.over && me.idle, 60), what);
    await live.step(15);
    assert.equal(JSON.stringify([me.shape, me.view, me.jump, me.rot, me.bob]), stands, what);
  };
  if (anew) for (let k = 1; k <= TWO_BARS; k += 1) await onStage('zeus', [WIDE], (live, me) => one(live, me, k));
  else await onStage('zeus', [WIDE], async (live, me) => { for (let k = 1; k <= TWO_BARS; k++) await one(live, me, k); });
  assert.ok(on > 50, `a picture was on in ${on} of them`);
});

test('one that is broken rests, the companion dances on by itself, and the error is told once', () => onStage('zeus', [WIDE], async (live, me) => {
  const it = dances(live, me), before = await framesOf(live, me, it, 5), [play] = me.design.plays, { steps } = play;
  assert.ok(before.at(-1).picture);
  let broken = true;
  Object.defineProperty(play, 'steps', { get() { if (broken) throw new Error('a broken dance'); return steps; } });
  await live.step();
  broken = false;
  assert.deepEqual([isItself(me), me.design.plays ?? [], lights(me)], [true, [], 1]);
  assert.ok((await framesOf(live, me, it, 20)).every(({ picture }) => !picture));
}, { errors: 1 }));

// ---------- the others ----------
// What can be seen of one that dances for so many bars, frame by frame, and how often chance was asked.
async function trace(live, me, bars, dance) {
  const random = Math.random, all = [];
  let asked = 0;
  Math.random = () => { asked++; return random(); };
  try {
    dances(live, me, { dance });
    for (let i = 0; i < bars * 4 * BEAT / FRAME; i++) { await live.step(); const { x, y, jump, bob, rot, rotAround, view, face, shape, pose } = me; all.push(JSON.stringify([x, y, jump, bob, rot, rotAround, view, face, shape, pose, lights(me), asked])); }
  } finally { Math.random = random; }
  return all;
}
test('one whose dances are all switched off dances as if there were none, frame by frame', async () => {
  const made = [1, 2].map(n => danceOf(read('bit'), n)), of = (list, more) => onStage('bit', list, (live, me) => trace(live, me, 12), more);
  assert.deepEqual(await of(made, { does: [false, false] }), await of([]));
});

test('without a dance somebody made ten companions dance as they did before there were any, frame by frame', async t => {
  const commit = 'the one before', git = (...args) => execFileSync('git', args, { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' });
  if (!commit) return t.skip('name an earlier version with BEFORE_DANCES');
  const folder = await mkdtemp(join(tmpdir(), 'dance-before-')), file = join(folder, 'together.mjs');
  try {
    await writeFile(file, execFileSync('cat', ['tools/together-before.txt'], { cwd: fileURLToPath(new URL('..', import.meta.url)), encoding: 'utf8' }).replace(/from '\.\/([\w-]+\.js)'/g, (_, name) => `from '${new URL(`../engine/${name}`, import.meta.url).href}'`));
    const before = await import(pathToFileURL(file).href);
    for (const id of ['clawd', 'bit', 'zeus', 'chrome', 'sloth', 'docker', 'cat', 'bee', 'duck', 'medusa']) {
      const [was, now] = [await onStage(id, [], (live, me) => trace(live, me, 12, before.dance)), await onStage(id, [], (live, me) => trace(live, me, 12))];
      assert.ok(was.length > 700 && new Set(was).size > 200, id);
      assert.deepEqual(now, was, id);
    }
  } finally { await rm(folder, { recursive: true, force: true }); }
});
