// The small pictures of a companion's moves (maker/film.js), without a browser: every move there is films with nothing of a
// page there but the two things a worker brings along (maker/film-page.js), the same film is the same whatever was filmed
// before it, also after a move that threw, and which look becomes the picture. What the pictures look like is seen in the
// browser: node tools/check-editor.mjs moves.
//   node --test tools/film.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { setImmediate as settle } from 'node:timers/promises';
import { drawnSoFar, emptyLog, LoggedCanvas } from './lib/logged-canvas.mjs';

globalThis.OffscreenCanvas = LoggedCanvas;
await import('../maker/film-page.js');
const { choose, cutOff, loadMoves, moving, picture } = await import('../maker/film.js'), { GENERAL, hasMove, STAND, withMove } = await import('../maker/film-moves.js');
const { env } = await import('../engine/core.js'), { ability } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js'), { cast } = await import('../engine/companion.js');
const { clockNow, later } = await import('../engine/clock.js'), fx = await import('../engine/particles.js');
const { cleanDesign, NEEDS } = await import('../engine/design-check.js'), { MADE_MOVES } = await import('../engine/made-moves.js');
const { layPlays } = await import('../engine/lay-plays.js'), { standingFigure } = await import('../engine/standing.js');
const { build } = await import('../maker/plans/free.js'), { cleanSource } = await import('../maker/source.js');

const read = async name => build(cleanSource(JSON.parse(await readFile(new URL(`./maker/${name}.json`, import.meta.url), 'utf8'))), { name }).design;
const DRAWINGS = Object.fromEntries(await Promise.all(['bit', 'clawd', 'dachshund', 'jellyfish', 'lamp'].map(async name => [name, await read(name)])));
const PLACES = ['walk', 'hop', 'travel', 'sleep', 'attack', 'idle', 'pointer'];
const fits = ({ needs = {} }, body) => Object.entries(needs).every(([need, wanted]) => NEEDS[need](wanted, body));
const floats = body => NEEDS.floats(true, body), named = ({ as, id }) => `${as} ${id}`;
const movesFor = ({ body }) => [STAND, { as: 'pointer', id: null }, ...(floats(body) ? [] : [{ as: 'hop', id: null }, { as: 'travel', id: GENERAL }]),
  ...Object.entries(MADE_MOVES).filter(([, entry]) => fits(entry, body)).flatMap(([id, { as }]) => as.filter(one => PLACES.includes(one) && !(floats(body) && ['walk', 'hop'].includes(one))).map(one => ({ as: one, id })))];
const HOW = { width: 192, height: 128, makeCanvas: (w, h) => new LoggedCanvas(w, h, { counts: true }), settle };
async function filmed(design, move, how = {}) {
  const { design: checked } = cleanDesign(withMove(design, move), { made: true });
  assert.ok(hasMove(checked, move), `${named(move)} is still in the design after the check`);
  await loadMoves(checked);
  emptyLog();
  const got = await picture(checked, move, { ...HOW, ...how });
  return { got, drawn: drawnSoFar() };
}

test('every move films, and its film is the same whatever was filmed before it', async () => {
  const first = new Map(), all = Object.entries(DRAWINGS).flatMap(([name, design]) => movesFor(design).map(move => ({ key: `${name}: ${named(move)}`, design, move })));
  assert.ok(all.length > 120, `${all.length} films`);
  for (const { key, design, move } of all) {
    const { got, drawn } = await filmed(design, move);
    assert.ok(got.image && got.scale >= 1, `${key} gives a picture`);
    first.set(key, drawn);
  }
  // The other way round, so each of them comes after another one than before.
  for (const { key, design, move } of all.reverse()) assert.equal((await filmed(design, move)).drawn, first.get(key), `${key}, filmed again`);
  assert.ok(new Set(first.values()).size > all.length * 0.9, 'and they aren’t all the same');
});

test('a companion with animations of its own films like one without: what is on the tile is played, not one of those', async () => {
  const { bit } = DRAWINGS, { art, colors } = standingFigure(bit, 'front'), used = Object.fromEntries([...new Set(art.join(''))].filter(ch => ch !== '.').map(ch => [ch, colors[ch]]));
  const plays = ['attack', 'sleep', 'walk'].map((as, i) => ({ id: `my-00000000000${i + 1}`, label: 'Mine', as, view: 'front', ...(as === 'attack' && { hit: 0 }), ...(as === 'walk' && { stride: 6 }), pictures: [{ art, ms: 200 }, { art: art.map(row => [...row].reverse().join('')), ms: 200 }] }));
  const { design, left } = layPlays(bit, plays, { colors: used });
  assert.deepEqual([design.plays.length, left], [3, []]);
  for (const move of [{ as: 'attack', id: 'stomp' }, { as: 'sleep', id: 'dreamcloud' }, { as: 'walk', id: 'roll' }, { as: 'idle', id: 'peekaboo' }]) assert.equal((await filmed(design, move)).drawn, (await filmed(bit, move)).drawn, named(move));
});

test('a film puts back what it took over, also when the move throws or it is given up', async () => {
  const own = { random: Math.random, day: Date.now, env: { ...env } }, { bit } = DRAWINGS, move = { as: 'idle', id: 'peekaboo' }, before = (await filmed(bit, move)).drawn;
  const back = what => {
    assert.equal(Math.random, own.random, `${what}: chance`); assert.equal(Date.now, own.day, `${what}: the day's time`);
    assert.deepEqual({ ...env }, own.env, `${what}: the engine's place`);
    assert.deepEqual([props.size, fx.count(), cast.length], [0, 0, 0], `${what}: nothing is left in the world`);
  };
  back('a film');
  const topple = ability('topple') ?? (await loadMoves(withMove(bit, { as: 'idle', id: 'topple' })), ability('topple')), { idle } = topple;
  let late = 0;
  topple.idle = async g => { props.add({ owner: g.me, kind: 'left over' }); fx.star(1, 1); later(() => { late++; }, 5000); g.me.jump = 9; throw new Error('a mistake in a move'); };
  try { await assert.rejects(filmed(bit, { as: 'idle', id: 'topple' }), /a mistake in a move/); } finally { topple.idle = idle; }
  back('one that threw');
  assert.equal((await filmed(bit, move)).drawn, before, 'and the next film is as it was');
  assert.equal(late, 0, 'what the broken one had still to do never happens');
  let asked = 0;
  assert.equal((await filmed(bit, move, { stopped: () => ++asked > 20 })).got, null, 'one that is given up gives nothing');
  back('one that was given up');
  assert.equal((await filmed(bit, move)).drawn, before);
  const then = clockNow(); await new Promise(done => setTimeout(done, 20));
  assert.equal(clockNow(), then, 'between two films the engine’s time stands still');
});

// The colors that are painted while a move is filmed.
async function colorsOf(design, move) {
  const colors = new Set(), makeCanvas = (w, h) => { const canvas = new LoggedCanvas(w, h), pen = canvas.getContext(), watched = new Proxy(pen, { set(_, key, value) { if (key === 'fillStyle') colors.add(String(value).toLowerCase()); pen[key] = value; return true; } }); canvas.getContext = () => watched; return canvas; };
  assert.ok((await filmed(design, move, { makeCanvas })).got.image, named(move));
  return colors;
}
test('a pointer is in the pictures of playing with one, and in no others', async () => {
  for (const [name, design] of Object.entries(DRAWINGS)) for (const id of [null, 'nekochase', 'pointertag', 'fetchball']) assert.ok((await colorsOf(design, { as: 'pointer', id })).has('#1b1d22'), `${name}: ${id}`);
  for (const move of [STAND, { as: 'attack', id: 'stomp' }, { as: 'idle', id: 'peekaboo' }]) assert.ok(!(await colorsOf(DRAWINGS.bit, move)).has('#1b1d22'), named(move));
});
test('two arms that differ, a mouth and a ready shape are in the pictures of its moves', async () => {
  const shapes = JSON.parse(await readFile(new URL('../maker/shapes.json', import.meta.url), 'utf8')), LEFT = '#c01a55', RIGHT = '#1ac055', MOUTH = '#5511c0';
  for (const shape of ['block', 'round', 'tall']) {
    // Ready arms of two colors and lengths, and a mouth painted in the middle of it.
    const { colors, front, ...rest } = shapes[shape], paint = (r, from, to) => front.art.map((row, at) => (at === r ? row.slice(0, from) + 'X'.repeat(to - from) + row.slice(to) : row));
    const full = front.art.findLastIndex(row => /^\.*[^.]{6,}\.*$/.test(row)), middle = front.art[0].length >> 1;
    const source = cleanSource({ ...rest, side: { from: 'front' }, colors: { ...colors, X: MOUTH }, picks: {}, front: { ...front, art: paint(full - 1, middle - 1, middle + 1), mouth: [middle - 1, full - 1, middle, full - 1],
      arms: { how: 'added', style: 'block', row: full - 4, width: 2, length: 3, color: LEFT, hand: LEFT, right: { length: 5, color: RIGHT, hand: RIGHT } } } });
    const { design } = build(source, { name: shape });
    assert.ok(design.body.arms.right && design.body.mouths, `${shape}: it has both`);
    for (const move of [{ as: 'walk', id: design.moves.walk }, { as: 'attack', id: 'stomp' }, { as: 'idle', id: 'peekaboo' }, { as: 'sleep', id: 'bed' }, { as: 'pointer', id: null }]) {
      const drawn = await colorsOf(design, move);
      assert.deepEqual([LEFT, RIGHT, MOUTH].filter(color => !drawn.has(color)), [], `${shape}: ${named(move)}`);
    }
  }
});

test('a live one shows every step, as large as its picture', async () => {
  const move = { as: 'idle', id: 'peekaboo' }, { design } = cleanDesign(withMove(DRAWINGS.dachshund, move), { made: true });
  await loadMoves(design);
  const waits = [], shown = [];
  await moving(design, move, { ...HOW, scale: 2, wait: async n => { waits.push(n); }, stopped: () => shown.length >= 40, show: image => shown.push([image.width, image.height]) });
  assert.equal(shown.length, 40);
  assert.deepEqual(waits, Array.from({ length: 40 }, (_, i) => i + 1));
  assert.deepEqual(shown[0], [192, 128]);
});

test('the design a move is filmed on has that move and otherwise what its kind of body starts with', () => {
  const { bit, jellyfish } = DRAWINGS, picked = { ...bit, moves: { ...bit.moves, attack: 'timber', idle: ['popup'], no: ['lean'] } };
  assert.deepEqual(withMove(picked, { as: 'sleep', id: 'dig' }), withMove({ ...bit, moves: { no: ['lean'] } }, { as: 'sleep', id: 'dig' }), 'whatever else is picked');
  assert.equal(withMove(picked, { as: 'sleep', id: 'dig' }).moves.sleep, 'dig');
  assert.deepEqual(withMove(bit, { as: 'travel', id: GENERAL }).moves.travel, []);
  assert.deepEqual(withMove(jellyfish, { as: 'travel', id: 'swim' }).moves.travel, ['swim']);
  assert.ok(!('hop' in withMove(bit, { as: 'hop', id: null }).moves));
  // (Bit has no arms: the check takes the sword away, and then there is nothing to film.)
  const { design } = cleanDesign(withMove(bit, { as: 'attack', id: 'sword' }), { made: true });
  assert.equal(hasMove(design, { as: 'attack', id: 'sword' }), false);
});

// ---------- which look is the picture ----------
// A look of 6 x 4 squares: # its body, o another color, . nothing. Its rows from above.
const SOLID = 0xff2040e0, OTHER = 0xff20e040;
const look = (rows, more = {}) => ({ it: Uint32Array.from([...rows].reverse().flatMap(row => [...row].map(ch => ({ '#': SOLID, o: OTHER, '.': 0 })[ch]))), cols: rows[0].length, rows: rows.length, seen: 1, asleep: false, shut: false, pest: null, ...more });
const stands = look(['......', '.##...', '.##...', '.##...']), low = look(['......', '......', '......', '####..']), gone = look(['......', '......', '......', '......'], { seen: 0.1 });
const tall = look(['.##...', '.##...', '.##...', '.##...']);

test('the picture is the look most different from how it stands, of those that show it', () => {
  assert.equal(choose([stands, tall, low, gone], 'idle'), low);
  assert.equal(choose([stands, gone, tall], 'idle'), tall, 'hardly anything of it shows in the most different one');
  assert.equal(choose([stands, tall, low, look(low.rows ? ['......', '......', '......', '####..'] : [], { seen: 0.4 })], 'idle'), low, 'one that is mostly in the ground isn’t it');
  assert.equal(choose([{ ...stands, seen: 0 }, { ...gone, seen: 0 }], 'travel').seen, 0, 'when it never shows there is still a picture');
});
test('one it stays in counts more than one it only passes through, and open eyes more than shut ones', () => {
  const passing = look(['..##..', '..##..', '......', '..##..']), stays = () => look(['......', '...##.', '...##.', '...##.']);
  assert.notEqual(choose([stands, passing, stays(), stays(), stays(), stays()], 'idle'), passing);
  const shut = { ...low, shut: true }, open = look(['......', '......', '......', '####..']);
  assert.equal(choose([stands, shut, open], 'idle'), open);
  assert.equal(choose([stands, tall, { ...low, shut: true, asleep: true }], 'sleep').asleep, true, 'but not of one that sleeps');
});
test('asleep it is asleep, and with a bug the bug is all in the picture, as near as it gets', () => {
  assert.equal(choose([stands, low, { ...tall, asleep: true }], 'sleep').asleep, true);
  const far = { ...tall, pest: { far: 20, whole: true } }, near = { ...look(['.##...', '.##...', '.##...', '.##...']), pest: { far: 4, whole: true } }, half = { ...low, pest: { far: 1, whole: false } };
  assert.equal(choose([stands, far, near, half], 'attack'), near);
  assert.equal(choose([stands, low, half], 'attack'), low, 'without such a look one that shows it');
});
test('playing with the pointer that is all in the picture too, and it is awake', () => {
  const beside = { far: 3, whole: true };
  assert.equal(choose([stands, { ...low, asleep: true, pest: beside }, { ...tall, pest: beside }, { ...low, pest: { far: 1, whole: false } }], 'pointer').pest, beside);
  assert.equal(choose([stands, { ...low, asleep: true, pest: beside }, { ...tall, pest: beside }], 'pointer').asleep, false);
});
test('what is cut off at the top or at a side is counted, in its own colors only', () => {
  const wide = look(['...##...', '........', '........', '........']), beside = look(['........', '......#.', '.....#..', '........']);
  assert.equal(cutOff(wide, stands), 2);
  assert.equal(cutOff(beside, stands), 1, 'the column beside the edge counts too: it needs a little room');
  assert.equal(cutOff(look(['..oo..', '......', '......', '######']), stands), 0, 'the ground row and other colors don’t');
});
