// A move recorded from its beginning to its end (maker/record.js) by the real engine, on canvases that have pixels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate } from 'node:timers/promises';
import { design } from './live-runtime.mjs';
import { pixelCanvases } from './lib/pixel-canvas.mjs';
import { FINE, SMALL, cutInto, prepare } from '../maker/record-cut.js';
import { inOneRow, rounds } from '../maker/editor/recorded-row.js';

pixelCanvases();
const { keyOf, readMove } = await import('../maker/record.js'), { drawCompanion, makeCompanion } = await import('../engine/companion.js'), { env } = await import('../engine/core.js');
const { poseOf } = await import('../engine/fit-scene.js'), { lookFor } = await import('../engine/skins.js'), { layPlays } = await import('../engine/lay-plays.js'), { standingFigure } = await import('../engine/standing.js');
const { build } = await import('../maker/plans/free.js'), { cleanSource } = await import('../maker/source.js'), { GENERAL } = await import('../maker/film-moves.js');
const bring = async ids => Object.fromEntries(ids.map(id => [id, design(id)])), settle = async () => { await setImmediate(); await setImmediate(); };
const read = (id, move, more = {}) => readMove(design(id), move, { bring, settle, check: async one => one, ...more }), FLOWS = { as: 'idle', id: 'pourdown' };

test('what Show me calls a move', () => {
  const ares = design('ares');
  assert.deepEqual([['walk', 'march'], ['fly', null], ['sleep', 'shieldnap'], ['sleep', 'bed'], ['hop', null], ['pointer', 'nekochase'], ['travel', 'chariot'], ['travel', GENERAL], ['attack', 'hoplite'], ['attack', 'thrust'], ['attack', 'attack.hoplite.thrust'], ['idle', 'polish']].map(([as, id]) => keyOf(ares, { as, id })),
    ['near', 'far', 'nap', 'bed', 'hop', 'pointer', 'chariot', 'jetpack', 'attack', 'attack.hoplite.thrust', 'attack.hoplite.thrust', 'polish']);
});

// One that somebody drew, with these moves picked.
const drawing = build(cleanSource(JSON.parse(await readFile(new URL('./maker/clawd.json', import.meta.url), 'utf8'))), { name: 'clawd' }).design;
const mine = (moves = {}) => ({ ...drawing, id: 'my-000000000001', moves: { ...drawing.moves, ...moves } });
const asked = async (given, as, id) => readMove(given, { as, id }, { bring, settle }), markOf = film => cutInto(prepare(film), FINE).mark;

test('the move that is asked for is the one that comes, whatever else is picked in its place', async () => {
  const PICKED = { walk: 'walk', hop: 'leap', sleep: 'liedown', attack: 'sword', pointer: 'nekochase' }, ASKED = { walk: ['walk', 'dash', 'roll'], hop: [null, 'leap', 'bounce'], sleep: ['sit', 'bed', 'dreamcloud'], attack: ['sword', 'stomp'], pointer: [null, 'nekochase'] };
  for (const [as, ids] of Object.entries(ASKED)) {
    const films = [];
    for (const id of ids) films.push(await asked(mine(PICKED), as, id));
    assert.equal(markOf(films[1]), markOf(await asked(mine({ [as]: ids[1] }), as, ids[1])), `${as} ${ids[1]}, picked or not`);
    assert.equal(new Set(films.map(markOf)).size, ids.length, `${as}: each another film`);
    assert.deepEqual(films.map(({ reason, move }) => [reason, move]), ids.map(id => [null, { as, id }]));
  }
  // (Where nobody says which one, it is its own, and the answer says what that is.)
  assert.deepEqual([(await asked(mine({ walk: 'dash' }), 'walk', null)).move, (await asked(mine({ travel: ['burrow'] }), 'travel', GENERAL)).move], [{ as: 'walk', id: 'dash' }, { as: 'travel', id: GENERAL }]);
});

test('an animation somebody drew for walking isn\'t played instead of the walk that is asked for', async () => {
  const { art, colors } = standingFigure(drawing, 'front'), used = Object.fromEntries([...new Set(art.join(''))].filter(ch => ch !== '.').map(ch => [ch, colors[ch]]));
  const { design: own } = layPlays(mine(), [{ id: 'my-000000000002', label: 'Mine', as: 'walk', view: 'front', stride: 6, pictures: [{ art, ms: 200 }, { art: art.map(row => [...row].reverse().join('')), ms: 200 }] }], { colors: used });
  assert.equal(own.plays.length, 1);
  assert.equal(markOf(await asked(own, 'walk', 'walk')), markOf(await asked(mine(), 'walk', 'walk')));
});

test('what it hasn\'t and can\'t have is never another one of its own instead', async () => {
  const no = async (id, move) => (await read(id, move)).reason;
  assert.deepEqual([await no('ares', { as: 'walk', id: 'dash' }), await no('ares', { as: 'attack', id: 'stomp' }), await no('bit', { as: 'hop', id: 'leap' }), await no('cat', { as: 'sleep', id: 'sit' }), await no('cat', { as: 'idle', id: null })], Array(5).fill('unknown'));
  assert.equal((await asked(mine(), 'sleep', 'hover')).reason, 'unknown', 'one for somebody who floats');
  const film = await read('ares', { as: 'attack', id: 'hoplite' });
  assert.deepEqual([film.reason, film.move], [null, { as: 'attack', id: 'hoplite' }]);
  assert.deepEqual((await read('ares', { as: 'travel', id: 'polish' })).move, { as: 'idle', id: 'polish' }, 'its name is enough, and the answer has its place');
});

test('Flows down: itself, then the flow in its place, then itself again further on; and the same film each time', async () => {
  const clock = performance.now(), timer = globalThis.setTimeout, film = await read('cat', FLOWS), { steps } = film;
  assert.equal(film.reason, null);
  const gone = steps.map(one => !!one.gone), from = gone.indexOf(true), to = gone.lastIndexOf(true);
  assert.ok(from > 5 && to > from + 20 && to < steps.length - 10 && gone.slice(from, to).every(Boolean), `${from} to ${to} of ${steps.length}`);
  assert.deepEqual(steps[0].at, [0, steps[0].at[1]]);
  assert.ok(steps[0].at[1] > 10 && steps.at(-1).at[1] === 0 && steps.at(-1).at[0] > 20, 'from up there to the floor, to the right');
  assert.ok(film.ground.some(({ kind }) => kind === 'window' || kind === 'bar'));
  const { pictures, around, shows } = cutInto(prepare(film), FINE), flow = pictures.filter(({ self }) => !self);
  assert.ok(flow.length >= 8 && flow.every(({ instead }) => shows[instead].squares.length > 20), `${flow.length}`);
  assert.ok(around.length <= 3, 'nothing else is there but what is left of it for a moment');
  // The clock and chance are the page's own again, and another time it's the very same film.
  assert.ok(performance.now() > clock && globalThis.setTimeout === timer && !('requestAnimationFrame' in globalThis && String(requestAnimationFrame).includes('frames')));
  const again = await read('cat', FLOWS);
  assert.equal(cutInto(prepare(again), FINE).mark, cutInto(prepare(film), FINE).mark);
  assert.deepEqual(again.steps, steps);
});

test('how it stands while it walks: its joints turn, its body is its usual one, and it comes back', async () => {
  const { steps, reason, drawings } = await read('ares', { as: 'walk', id: null });
  assert.equal(reason, null);
  assert.ok(steps.every(({ usual }) => usual), 'no other drawing');
  assert.ok(drawings.length <= 8, `${drawings.length}`);
  const turns = part => steps.map(({ joints }) => joints[part] ?? 0), [far, left] = [Math.max(...steps.map(({ at }) => at[0])), steps.filter(one => one.left)];
  for (const part of ['armR', 'leg0', 'leg1']) assert.ok(Math.max(...turns(part)) > 0.3 && Math.min(...turns(part)) < -0.3, part);
  assert.ok(far > 20 && left.length > 30 && left.every(({ view }) => view === 'side') && steps.at(-1).at[0] < far - 20);
  assert.ok(steps.every(({ joints, off }) => !off.length && Math.abs((joints.leg0 ?? 0) + (joints.leg1 ?? 0)) < 1e-9), 'one leg forward, the other one back');
});

test('two walks that are the same few pictures over and over: a round there and a round back, and how often', async () => {
  const roundsOf = async id => { const cut = cutInto(prepare(await read(id, { as: 'walk', id: null })), FINE), all = rounds(cut); return { cut, all, left: cut.pictures.length - all.reduce((n, { from, to, pictures }) => n + to - from - pictures, 0) }; };
  const bit = await roundsOf('bit'), octopus = await roundsOf('octopus');
  // Bit hops five squares in half a second, seven times there and ten times back. Noodle has two pictures, one after the other.
  assert.deepEqual(bit.all.map(({ times, pictures, ms, goes }) => [times, pictures, ms, Math.round(goes[0])]), [[7, 3, 500, 5], [10, 3, 500, -5]]);
  assert.deepEqual(octopus.all.map(({ times, pictures, goes }) => [times, pictures, Math.round(goes[0])]), [[11, 2, 3], [15, 2, -3]]);
  assert.ok(octopus.all.every(({ ms }) => Math.abs(ms - 267) <= 2), `${octopus.all.map(({ ms }) => ms)}`);
  assert.ok(bit.cut.pictures.length > 50 && bit.left <= 15 && octopus.cut.pictures.length > 50 && octopus.left <= 12, `${bit.left} ${octopus.left}`);
  for (const { cut, all } of [bit, octopus]) for (const { from, to, times, ms } of all) assert.ok(Math.abs(cut.pictures.slice(from, to).reduce((n, one) => n + one.ms, 0) - times * ms) <= 140);
  assert.deepEqual(rounds(cutInto(prepare(await read('cat', FLOWS)), FINE)), [], 'and the flow has none');
  const row = inOneRow(bit.cut);
  assert.equal(row.filter(({ begins }) => begins).length, bit.cut.pictures.length);
});

// Drawn anew from nothing but what was recorded: every pixel of it is the one the move had drawn there.
test('what is recorded of how it stands gives the same picture again: a walk there and back, and a thrust with what it holds', async () => {
  const create = document.createElement, made = [], frames = [], S = 3, FLOOR = 6 * S;
  document.createElement = tag => {
    const canvas = create(tag), pen = canvas.getContext('2d'), { getImageData } = pen;
    made.push(canvas);
    pen.getImageData = (...box) => { const got = getImageData.apply(pen, box); if (canvas === made.find(({ width }) => width > 400)) frames.push(got); return got; };
    return canvas;
  };
  try {
    for (const move of [{ as: 'walk', id: null }, { as: 'attack', id: 'thrust' }]) {
      made.length = frames.length = 0;
      const ares = design('ares'), { steps } = await read('ares', move), films = frames.slice(-steps.length), me = Object.assign(makeCompanion(ares, S), { look: lookFor(ares, 'original') }), rest = structuredClone(me.pose);
      const canvas = create('canvas'), { width, height } = films[0];
      Object.assign(canvas, { width, height });
      // How many of its pixels aren't there, when it stood at x0 at first.
      const wrong = (i, x0) => {
        const { at, view, left, sits, eyes, joints } = steps[i], was = env.ctx, film = films[i].data;
        Object.assign(me.pose, structuredClone(rest), { eyes, sit: sits }, poseOf(ares, view, joints));
        Object.assign(me, { view, face: left ? -1 : 1, x: x0 + at[0] * S, y: height - FLOOR - at[1] * S, shape: { ...me.shapes[view === 'side' ? 'side' : 'normal'] } });
        env.ctx = canvas.getContext('2d'); env.ctx.clearRect(0, 0, width, height);
        try { drawCompanion(me, 0); } finally { env.ctx = was; }
        const { data } = canvas.getContext('2d').getImageData(0, 0, width, height);
        let n = 0;
        for (let k = 0; k < data.length; k += 4) if (data[k + 3] > 200 && Math.abs(data[k] - film[k]) + Math.abs(data[k + 1] - film[k + 1]) + Math.abs(data[k + 2] - film[k + 2]) > 24) n++;
        return n;
      };
      const x0 = Array.from({ length: width }, (_, x) => x).find(x => wrong(0, x) === 0), drawn = steps.map((step, i) => [step, i]).filter(([{ usual, turn, parts }, i]) => usual && !turn && !Object.keys(parts).length && i % 4 === 0);
      assert.ok(x0 > 0 && drawn.length > 8, `${x0} ${drawn.length}`);
      assert.ok(drawn.some(([{ joints }]) => move.as === 'walk' ? Math.abs(joints.leg0) > 0.3 : Math.abs(joints.held) > 0.3));
      // (Of some 1300. Where a limb's edge goes through the middle of a pixel, the last digit decides.)
      for (const [, i] of drawn) assert.ok(wrong(i, x0) <= 24, `${move.as} ${i}: ${wrong(i, x0)} ${JSON.stringify(steps[i].joints)}`);
    }
  } finally { document.createElement = create; }
});

test('stopped in the middle there is nothing, and everything is as before', async () => {
  let asked = 0;
  const clock = performance.now(), { now } = performance;
  assert.equal(await read('cat', FLOWS, { stopped: () => ++asked > 60 }), null);
  assert.ok(asked <= 62 && performance.now === now && performance.now() > clock);
  assert.equal((await read('cat', FLOWS)).reason, null);
});

test('a move that isn\'t there, one that never ends, and those that squares can\'t show', async () => {
  assert.equal((await read('cat', { as: 'idle', id: 'chariot' })).reason, 'unknown');
  assert.equal((await read('cat', FLOWS, { longest: 1000 })).reason, 'long');
  assert.equal((await read('ghost', { as: 'idle', id: 'shy' })).reason, 'faint');
  assert.equal((await read('octopus', { as: 'idle', id: 'camouflage' })).reason, 'faint', 'see-through in its colors');
  assert.equal((await read('ares', { as: 'fight', id: 'fight.ultra' })).reason, 'wide', 'a storm all over the picture');
});

test('a move of somebody else\'s, with a partner, and one in which something is around it', async () => {
  const film = await read('bit', { as: 'idle', id: 'minibits' }), { pictures, around, shows, over } = cutInto(prepare(film), FINE), gone = pictures.filter(({ self }) => !self);
  assert.equal(film.reason, null);
  assert.ok(gone.length && gone.every(({ instead }) => instead === null), 'four little ones, and none of them is in its place');
  assert.ok(around.length > 10 && around.some(({ show }) => show !== null && shows[show].wide > 20));
  const small = cutInto(prepare(film), SMALL);
  assert.ok(small.around.length <= 48 && new Set(small.around.map(({ show }) => show)).size <= 25 && small.ms === cutInto(prepare(film), FINE).ms, String(over));
});

test('sooty out of the chimney: it stands there as always, in other colors, until it is clean again', async () => {
  const film = await read('santa', { as: 'travel', id: 'chimney' }), cut = cutInto(prepare(film), FINE), sooty = cut.pictures.filter(({ self }) => self?.colored !== undefined);
  assert.ok(sooty.length > 3 && sooty.every(({ self }) => self.usual && self.joints), `${sooty.length}`);
  const lightOf = ({ squares }) => [...squares].filter(Boolean).reduce((sum, n, _, all) => sum + [1, 3, 5].reduce((light, i) => light + parseInt(cut.colors[n - 1].slice(i, i + 2), 16), 0) / all.length, 0);
  const light = sooty.map(({ self }) => lightOf(cut.shows[self.colored]));
  assert.ok(light.at(-1) > light[0] + 40, `${light.map(Math.round)}`);
  assert.ok(cut.pictures[0].self.colored === undefined && cut.pictures.at(-1).self.colored === undefined);
});

test('three bars that glow beside each other, and only their light where it was: it isn\'t drawn itself meanwhile', async () => {
  const film = await read('rgb', { as: 'idle', id: 'leanglow' }), gone = film.steps.filter(one => one.gone), { pictures } = cutInto(prepare(film), FINE);
  assert.ok(gone.length > 30 && film.steps.every(one => one.gone || film.drawings[one.drawing].squares.length), `${gone.length}`);
  assert.ok(pictures.every(({ self, instead }) => (self ? self.drawing !== null : true) && (self === null || instead === null)));
});
