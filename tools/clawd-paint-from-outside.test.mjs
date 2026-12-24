// Clawd painted square by square, asked from outside: only what maker/README.md promises about him ("Clawd's body is a block") and
// what somebody sees. He has no drawing, and his body is another size with nearly every move, so this is about where paint goes then:
// it stays on the part it was put on, none is where none was, and his eyes, arms and legs are what they are without it. In the running
// app: clawd-paint-live-from-outside.test.mjs.
//   node --test tools/clawd-paint-from-outside.test.mjs             (SEEDS=30 STEPS=200 FIRST=100 for more by chance, others)
import './live-runtime.mjs';                                          // (first: it brings what the engine needs of a page)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { cleanOwnSkin, writeSkin } from '../engine/own-file.js';
import { skinsFor } from '../engine/skins.js';
import { createSkinWork } from '../maker/editor/skin-work.js';
import { openColoring } from '../maker/coloring.js';
import { randomFrom, seedOf } from '../preview/gallery/random.js';
import { effective } from '../runtime/own.js';
import { ARM, BODY, EYE, PLAIN, SHUT, SIZES, clawd, darker, differ, frozen, lettered, seen, sizeOf, underEye } from './lib/clawd-seen.mjs';

globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(await readFile(fileURLToPath(url), 'utf8')) });
const { checkDesign } = await import('../maker/stage-check.js');

const SEEDS = Number(process.env.SEEDS ?? 8), STEPS = Number(process.env.STEPS ?? 60), FIRST = Number(process.env.FIRST ?? 1);
const ID = 'my-000000000001', OTHER = 'my-000000000002', WIDTH = { front: 12, side: 9 }, HIGH = 4, VIEWS = ['front', 'side'];
const none = (list, says) => assert.equal(list.length, 0, `${says} (${list.length}): ${list.slice(0, 12).join(' | ')}`);
const all = view => Array.from({ length: HIGH * WIDTH[view] }, (_, i) => [i % WIDTH[view], Math.floor(i / WIDTH[view])]);
// Colors of their own for his four parts, so that every square of a picture says which part it is.
const PARTS = { B: '#808080', arms: '#4060c0', legs: '#40a040', eye: '#101010' };
// A color for each square of his body, in which it can be found again.
const inkOf = (c, r) => `#f${r}${c.toString(16)}0f${r}`, squareIn = color => (/^#f[0-3][0-9a-b]0f[0-3]$/.test(color ?? '') && color[2] === color[6] ? [parseInt(color[3], 16), Number(color[2])] : null);

const fileOf = skin => { const got = cleanOwnSkin(JSON.parse(writeSkin({ for: 'clawd', skin })).skin); assert.ok(got && !got.left, 'a file takes it'); return got.skin; };
const worn = (skins, more) => { const { design, gone, again } = effective(clawd(), { skins, ...more }); assert.deepEqual([gone, Object.values(again).flat()], [[], []]); return frozen(design); };
function colored(does, { id = ID, name = 'Mine', ...more } = {}) {
  const coloring = openColoring(clawd(), { id, name, ...more });
  does(coloring);
  return coloring;
}
const choosing = colors => coloring => { for (const [part, color] of Object.entries(colors)) coloring.choose([part], color); };
const made = (does, more) => { const skin = colored(does, more).result(); assert.ok(!skin.problem, skin.problem); return fileOf(skin); };
// All of the front, or of the side, each square in its own color. bare: the same without paint.
const every = Object.fromEntries(VIEWS.map(view => [view, made(coloring => { choosing(PARTS)(coloring); for (const [c, r] of all(view)) assert.ok(coloring.paint(view, [[c, r]], inkOf(c, r))); })]));
const bare = made(choosing(PARTS), { id: OTHER });

const FACES = [1, -1];
const MOVES = [{}, { eyes: 'closed' }, { eyes: 'left', armL: 'up', armR: 'reach', legs: 'walkB' }, { eyes: 'right', legs: 'spread' }, { eyes: 'up', armL: 'hold', armR: 'head', sit: true }, { eyes: 'down', armL: 'none', armR: 'crossed', breath: true, legs: 'none' },
  { eyes: 'wide', armL: 'down', legs: 'kick' }, { glasses: true }, { blink: true, pack: 'jetNew', flame: 3 }, { evil: true }, { evil: true, eyes: 'closed', armL: 'up', legs: 'walkA' }];
const CLOTHES = [{ outfit: { head: 'tophat', body: 'suit' } }, { outfit: { head: 'crown', body: 'cape' } }];
const called = ({ name, face, ...pose }) => `${name}${face < 0 ? ', the other way' : ''} ${JSON.stringify(Object.fromEntries(Object.entries(pose).filter(([key]) => !['view', 'bw', 'bh', 'leg'].includes(key))))}`;
const poses = (moves = [...MOVES, ...CLOTHES]) => SIZES.flatMap(size => FACES.flatMap(face => moves.map(move => ({ ...size, face, ...move }))));

// ---------- without paint ----------

test('without a skin he is drawn as ever, and that stays so with painted ones in his design, before and after one was on', () => {
  const design = clawd(), painted = worn([every.front, { ...every.side, id: OTHER }]);
  const pictures = which => Object.fromEntries(Object.entries(PLAIN).map(([name, { view, pose, ...size }]) => [name, lettered(seen(which, 'original', { view, ...sizeOf(size), ...pose }))]));
  const expected = Object.fromEntries(Object.entries(PLAIN).map(([name, { rows }]) => [name, rows]));
  assert.deepEqual(pictures(design), expected);
  assert.deepEqual(pictures(painted), expected);
  for (const key of [ID, OTHER]) for (const pose of poses([{}])) seen(painted, key, pose);
  assert.deepEqual(pictures(painted), expected, 'after they were on');
  assert.deepEqual({ ...painted, skins: 0 }, { ...design, skins: 0 }, 'nothing in his design is different but the skins');
});

test('in all skins of ours, with clothes and as an evil one, he is square by square as without painted skins in his design', () => {
  const design = clawd(), painted = worn([every.front, { ...every.side, id: OTHER }]), bad = [];
  let count = 0;
  for (const key of skinsFor(design)) for (const evil of [false, true]) for (const pose of poses([{}, { eyes: 'closed', armL: 'up', armR: 'crossed', legs: 'walkB', ...CLOTHES[0] }])) {
    const off = differ(seen(painted, key, { evil, ...pose }, 777), seen(design, key, { evil, ...pose }, 777));
    if (off.length) bad.push(`${key} ${called(pose)}: ${off[0]}`);
    count++;
  }
  none(bad, 'another picture');
  assert.ok(count > 2000, `${count} pictures`);
});

// ---------- where paint is ----------

test('as he stands every square is the one that was painted, from both sides, and his eyes, arms and legs are none of it', () => {
  const drawn = { front: ['..############..', '..##o######o##..', '################', '..############..', '...#.#....#.#...'], side: ['.#########..', '.###o###o#..', '+###########', '.#########..', '.#.#...#.#..'] };
  for (const view of VIEWS) for (const face of FACES) {
    const design = worn([every[view], bare]), squares = seen(design, ID, { view, face }), without = seen(design, OTHER, { view, face }), columns = [...squares.keys()].map(place => Number(place.split(',')[0])), left = Math.min(...columns), broad = Math.max(...columns) - left + 1;
    assert.deepEqual([...squares.keys()].sort(), [...without.keys()].sort());
    // The grid's first column is the first of his body.
    const turned = view === 'side' && face < 0, first = drawn[view][0].indexOf('#');
    assert.equal(broad, drawn[view][0].length);
    for (const [c, r] of all(view)) {
      const x = turned ? left + broad - 1 - (first + c) : left + first + c, color = squares.get(`${x},${r - HIGH - 1}`), isEye = drawn[view][r][first + c] === 'o';
      assert.equal(color, isEye ? PARTS.eye : inkOf(c, r), `${view} ${face}: ${c}, ${r}`);
    }
    for (const [place, color] of squares) if (!squareIn(color)) assert.equal(color, without.get(place), `${view} ${face}: ${place}`);
    assert.equal([...squares.values()].filter(squareIn).length, all(view).length - 2);
  }
});

// Which square of the grid each square of his body shows, for one picture: Map place -> [column, row]. Everything else has to be as
// without paint, but for an eye that is shut: that is a darker shade of the paint it lies on. `bad` gets what isn't so.
const SHUT_ON = new Set(VIEWS.flatMap(view => all(view).map(([c, r]) => darker(inkOf(c, r), SHUT))));
function placesIn(designs, view, pose, bad) {
  const painted = seen(designs[view], ID, pose), without = seen(designs[view], OTHER, pose), out = new Map(), says = what => bad.push(`${called(pose)}: ${what}`);
  if (painted.size !== without.size || [...painted.keys()].some(place => !without.has(place))) says('other squares');
  for (const [place, color] of without) {
    const square = squareIn(painted.get(place));
    if (color === PARTS.B) { if (square) out.set(place, square); else says(`${place} is ${painted.get(place)}, no paint on his body`); } else if (color === darker(PARTS.B, SHUT) ? !SHUT_ON.has(painted.get(place)) : painted.get(place) !== color) says(`${place} is ${painted.get(place)}, not ${color}`);
  }
  return { squares: out, without };
}
const both = Object.fromEntries(VIEWS.map(view => [view, worn([every[view], bare])]));

test('in every size and pose his body shows paint, and only his body: open eyes, arms, legs and clothes are as without it, and a shut eye is a shade of it', () => {
  const bad = [];
  let count = 0;
  for (const pose of poses()) { count += placesIn(both, pose.view, pose, bad).squares.size; }
  none(bad, 'paint');
  assert.ok(count > 30000, `${count} squares`);
});

test('... and it stays on its part: in the same order, the left of an eye left of it, what was over his eyes over them, and nothing is torn apart', () => {
  const bad = [], sorted = list => list.every((n, i) => !i || n >= list[i - 1]), even = (list, from, to) => { const counts = Array.from({ length: to - from + 1 }, (_, i) => list.filter(n => n === from + i).length); return Math.max(...counts) - Math.min(...counts) <= 1; };
  const sizes = VIEWS.flatMap(view => Array.from({ length: 24 - 3 }, (_, i) => i + 4).flatMap(bw => Array.from({ length: 16 - 1 }, (_, i) => i + 2).map(bh => ({ name: `${view} ${bw} by ${bh}`, view, bw, bh, leg: 1 }))));
  for (const size of sizes) for (const face of FACES) {
    const pose = { ...size, face, armL: 'none', armR: 'none' }, { view, bw, bh } = size, { squares, without } = placesIn(both, view, pose, bad), wide = WIDTH[view], says = what => bad.push(`${called(pose)}: ${what}`);
    // (Turned the other way all of him is, so it's read from the right.)
    const turned = view === 'side' && face < 0, read = place => { const [c, r] = place.split(',').map(Number); return [turned ? -1 - c : c, r]; };
    const eyes = [...without].filter(([, color]) => color === PARTS.eye).map(([place]) => read(place)).sort(([a], [b]) => a - b), columns = new Map(), rows = new Map(), torn = [];
    for (const [place, [col, row]] of squares) {
      const [c, r] = read(place);
      if ((columns.get(c) ?? col) !== col || (rows.get(r) ?? row) !== row) torn.push(place);
      columns.set(c, col); rows.set(r, row);
    }
    if (torn.length) says(`${torn.length} squares not in their column or row`);
    const cs = [...columns.keys()].sort((a, b) => a - b), cols = cs.map(c => columns.get(c)), rs = [...rows.keys()].sort((a, b) => a - b), rws = rs.map(r => rows.get(r)), eyeRow = rs.indexOf(eyes[0][1]);
    if (cs.length !== bw || rs.length !== bh) { says(`${cs.length} by ${rs.length} of it`); continue; }
    if (!sorted(cols) || !sorted(rws)) says(`mixed up: ${cols} and ${rws}`);
    // Its rows: his eyes are in the second one. What is over it is over them, the rest under them.
    if (rws[eyeRow] !== 1 || rws[0] !== 0) says(`rows ${rws}, his eyes in ${eyeRow}`);
    if (rws.slice(eyeRow + 1).some(row => row < 2) || rws.slice(0, eyeRow).some(row => row > 1)) says(`rows ${rws} on the other side of his eyes`);
    if (bh > 2 && rws.at(-1) !== 3) says(`rows ${rws} without the last`);
    if (bh >= HIGH && new Set(rws).size < HIGH) says(`rows ${rws}: one is missing`);
    if (bw >= 7) {
      // Up to an eye, and from the other on, as far from the edge as it was painted; between them evenly.
      const [near, far] = eyes.map(([c]) => cs.indexOf(c)), last = wide - (bw - far), from = near;
      if (cols.slice(0, near + 1).some((col, i) => col !== i)) says(`columns ${cols}, the first eye in ${near}`);
      if (cols.slice(far).some((col, i) => col !== last + i)) says(`columns ${cols}, the other eye in ${far}`);
      if (cols.slice(near + 1, far).some(col => col <= from || col >= last)) says(`columns ${cols} between ${near} and ${far}`);
      if (!even(cols.slice(near + 1, far), from + 1, last - 1)) says(`columns ${cols} aren't spread evenly`);
      if (bw >= wide && new Set(cols).size < wide) says(`columns ${cols}: one is missing`);
    } else if (!even(cols, 0, wide - 1)) says(`columns ${cols} aren't spread evenly`);
  }
  none(bad, 'not on its part');
});

test('one square painted alone is one piece in every size, or not there, and the rest is his own color', () => {
  const bad = [], seenOnce = new Map();
  for (const view of VIEWS) for (const [c, r] of all(view)) {
    const design = worn([made(coloring => { choosing(PARTS)(coloring); coloring.paint(view, [[c, r]], '#ff00ff'); }), bare]);
    for (const pose of SIZES.filter(size => size.view === view).flatMap(size => FACES.map(face => ({ ...size, face, armL: 'none', armR: 'none' })))) {
      const { squares } = placesIn(both, view, pose, bad), painted = seen(design, ID, pose), without = seen(design, OTHER, pose), off = [];
      for (const [place, color] of painted) if (color !== (squares.get(place)?.join() === `${c},${r}` ? '#ff00ff' : without.get(place))) off.push(place);
      if (off.length) bad.push(`${c}, ${r}, ${called(pose)}: ${off[0]} is ${painted.get(off[0])}`);
      const piece = [...painted].filter(([, color]) => color === '#ff00ff').map(([place]) => place.split(',').map(Number)), [w, h] = [0, 1].map(i => new Set(piece.map(place => place[i])).size);
      const spread = [0, 1].some(i => piece.length && Math.max(...piece.map(place => place[i])) - Math.min(...piece.map(place => place[i])) + 1 !== [w, h][i]);
      if (piece.length !== w * h || spread) bad.push(`${c}, ${r}, ${called(pose)}: in pieces, ${piece.join(' ')}`);
      if (piece.length) seenOnce.set(`${view} ${c},${r}`, pose);
    }
  }
  none(bad, 'one square');
  // (Those under his eyes can be hidden all the time.)
  assert.ok(seenOnce.size >= all('front').length + all('side').length - 4, `${seenOnce.size} squares are seen`);
});

test('paint in his own color can\'t be told from him without it, in any size, pose or clothes, also with his eyes shut', () => {
  const design = worn([made(coloring => { for (const view of VIEWS) coloring.paint(view, all(view), BODY); }), made(coloring => coloring.choose(['eye'], '#211a17'), { id: OTHER })]), bad = [];
  for (const pose of poses()) { const off = differ(seen(design, ID, pose), seen(design, 'original', pose)); if (off.length) bad.push(`${called(pose)}: ${off[0]}`); }
  none(bad, 'another picture');
});

test('his arms have one color, both alike, and his legs have one, in every pose, whatever is painted beside them', () => {
  // As with all of him in that color, but for his body.
  const bad = [];
  for (const [part, others] of [['arms', ['legs']], ['legs', ['arms']]]) {
    const color = '#22aa66', whole = made(choosing({ B: color, arms: color, legs: color }), { id: OTHER }), limb = made(coloring => { choosing({ B: '#808080', [part]: color, [others[0]]: '#4060c0' })(coloring); coloring.paint('front', all('front'), '#ff00ff'); }), design = worn([limb, whole]);
    for (const pose of poses()) {
      const parts = seen(both[pose.view], OTHER, pose), one = seen(design, ID, pose), of = seen(design, OTHER, pose), its = [...parts].filter(([, was]) => was === PARTS[part] || was === darker(PARTS[part], ARM)).map(([place]) => place);
      for (const place of its) if (one.get(place) !== of.get(place)) { bad.push(`${part}, ${called(pose)}: ${place} is ${one.get(place)}, not ${of.get(place)}`); break; }
    }
  }
  none(bad, 'limbs');
});

test('what looks aside or shuts: where an eye was he has the paint that is round it, and an eye that is shut is a darker shade of that', () => {
  // All that can be painted in the editor, which has no square under an eye.
  const work = createSkinWork({ design: clawd(), id: ID, name: 'All' }, { kept() {}, changed() {}, release() {} });
  work.tool('pencil');
  for (const view of VIEWS) { work.look(view); const { colors } = work.picture(); colors.slice(0, HIGH).forEach((row, r) => row.forEach((color, c) => { if (color === BODY) { work.choose((c + r) % 2 ? '#00c0c0' : '#c000c0'); work.down([c + 0.5, r + 0.5]); work.up(); } })); }
  work.look('front');
  const { skin } = work.workedOut(), design = worn([fileOf(skin)]);
  for (const view of VIEWS) {
    const at = seen(design, ID, { view }), eyes = [...at].filter(([, color]) => color === EYE).map(([place]) => place), shut = seen(design, ID, { view, eyes: 'closed' });
    assert.equal(eyes.length, 2);
    const places = eyes.map(place => place.split(',').map(Number)).sort(([a], [b]) => a - b), round = places.map((place, i) => underEye((c, r) => at.get(`${c},${r}`), place, i ? 1 : -1, BODY));
    eyes.sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    assert.ok(round.every(color => ['#00c0c0', '#c000c0'].includes(color)), `${view}: ${round}`);
    assert.deepEqual(eyes.map(place => shut.get(place)), round.map(color => darker(color, SHUT)), `${view}: shut`);
    for (const way of ['left', 'right', 'up', 'down']) {
      const now = seen(design, ID, { view, eyes: way });
      assert.deepEqual(eyes.map(place => now.get(place)), round, `${view}, ${way}: where they were`);
      assert.equal([...now.values()].filter(color => color === EYE).length, 2, `${view}, ${way}`);
    }
  }
});

test('all of his body in one color: square by square or filled at once is the same, and where his eyes were it goes on, though nobody can paint there', () => {
  const ways = { 'square by square': work => { const { colors } = work.picture(); colors.slice(0, HIGH).forEach((row, r) => row.forEach((color, c) => { if (color === BODY) { work.down([c + 0.5, r + 0.5]); work.up(); } })); },
    'filled at once': work => { work.tool('fill'); work.down([5.5, 0.5]); work.up(); } };
  const looks = Object.values(ways).map(does => {
    const work = createSkinWork({ design: clawd(), id: ID, name: 'All' }, { kept() {}, changed() {}, release() {} });
    work.tool('pencil'); work.choose('#00c0c0'); does(work);
    const design = worn([fileOf(work.workedOut().skin)]), eyes = [...seen(design, ID)].filter(([, color]) => color === EYE).map(([place]) => place);
    return ['center', 'closed', 'left', 'right', 'up', 'down'].map(way => [way, eyes.map(place => seen(design, ID, { eyes: way }).get(place))]);
  });
  assert.deepEqual(looks[0], looks[1]);
  const { closed, ...open } = Object.fromEntries(looks[0]);
  assert.deepEqual(open, { center: [EYE, EYE], ...Object.fromEntries(['left', 'right', 'up', 'down'].map(way => [way, ['#00c0c0', '#00c0c0']])) });
  assert.deepEqual(closed, Array(2).fill(darker('#00c0c0', SHUT)), 'shut');
});

// ---------- the side of him from the front ----------

const FROM_FRONT = [0, 0, 1, 2, 4, 6, 8, 9, 11];                      // for each column of the side the front's (its known limit: the 4th, 6th, 8th and 11th are in none)
const inkRows = (coloring, view) => { const { ink } = coloring.drawings().find(({ key }) => key === view), { colors } = coloring.worn().ink; return ink?.map(row => [...row].map(letter => colors[letter] ?? null)) ?? null; };
const empty = view => Array.from({ length: HIGH }, () => Array(WIDTH[view]).fill(null));

test('until somebody paints the side it has what the front has, his eyes on his eyes, and later strokes on the front still come to it', () => {
  const coloring = colored(one => { for (const [c, r] of all('front')) one.paint('front', [[c, r]], inkOf(c, r)); }), expected = Array.from({ length: HIGH }, (_, r) => FROM_FRONT.map(c => inkOf(c, r)));
  assert.deepEqual(inkRows(coloring, 'side'), expected);
  const design = worn([fileOf(coloring.result())]), side = seen(design, ID, { view: 'side' });
  assert.deepEqual([...side.values()].filter(squareIn).length, all('side').length - 2);
  // Now somebody paints one square of the side, and goes on in front.
  assert.ok(coloring.paint('side', [[5, 3]], '#123456'));
  expected[3][5] = '#123456';
  assert.deepEqual(inkRows(coloring, 'side'), expected, 'what was there stays');
  for (const [c, r] of all('front')) {
    const color = `#0${r}${c.toString(16)}f0f`;
    assert.ok(coloring.paint('front', [[c, r]], color));
    FROM_FRONT.forEach((from, i) => { if (from === c && expected[r][i] !== '#123456') expected[r][i] = color; });
    assert.deepEqual(inkRows(coloring, 'side'), expected, `after a stroke on ${c}, ${r}`);
  }
  while (coloring.can().undo) coloring.undo();
  assert.deepEqual([inkRows(coloring, 'front'), inkRows(coloring, 'side') ?? empty('side')], [empty('front'), empty('side')]);
});

test('painted in front and erased again, nothing is left at the side that wasn\'t there; what was painted at the side stays', () => {
  for (const [c, r] of all('front')) for (const mine of [null, [6, 2], [0, 0], [8, 3]]) {
    const coloring = colored(() => {}), says = `${c}, ${r}, the side has ${mine}`;
    if (mine) coloring.paint('side', [mine], '#123456');
    const before = inkRows(coloring, 'side') ?? empty('side');
    coloring.paint('front', [[c, r]], '#ff0000');
    coloring.paint('front', [[c, r]], null);
    assert.deepEqual(inkRows(coloring, 'front'), empty('front'), says);
    assert.deepEqual(inkRows(coloring, 'side') ?? empty('side'), before, says);
  }
});

test('the side somebody painted says nothing about his front, and one that is to be plain stays plain', () => {
  const design = both.side;
  for (const pose of poses().filter(({ view }) => view === 'front')) assert.deepEqual(differ(seen(design, ID, pose), seen(design, OTHER, pose)), [], called(pose));
  const coloring = colored(one => { choosing(PARTS)(one); one.paint('front', all('front'), '#ff00ff'); one.setPlain('side', true); }), plain = worn([fileOf(coloring.result()), bare]);
  for (const pose of poses([{}]).filter(({ view }) => view === 'side')) {
    // (Plain is each letter in its color: the one chosen for it.)
    assert.deepEqual(differ(seen(plain, ID, pose), seen(plain, OTHER, pose)), [], called(pose));
  }
});

// ---------- files ----------

test('a file goes out and comes in the same, and what is opened from it is what was kept', () => {
  const ways = {
    'one square': one => one.paint('front', [[3, 0]], '#ff0000'), 'all of the front': one => { for (const [c, r] of all('front')) one.paint('front', [[c, r]], inkOf(c, r)); }, 'all of the side': one => { for (const [c, r] of all('side')) one.paint('side', [[c, r]], inkOf(c, r)); },
    'both, and his colors': one => { choosing(PARTS)(one); one.paint('front', [[0, 0], [5, 2]], '#ff0000'); one.paint('side', [[8, 3]], '#00ff00'); }, 'only his body': one => one.choose(['B'], '#ff0000'), 'only his arms': one => one.choose(['arms'], '#ff0000'), 'only his eyes': one => one.choose(['eye'], '#ffffff'), 'a plain side': one => { one.paint('front', [[0, 0]], '#ff0000'); one.setPlain('side', true); },
  };
  for (const [what, does] of Object.entries(ways)) for (const from of [undefined, 'gold', 'white', 'rainbow', 'diamond', 'black']) {
    const says = `${what}, from ${from}`, coloring = colored(does, { from }), skin = coloring.result(), text = writeSkin({ for: 'clawd', skin }), back = fileOf(skin);
    assert.deepEqual(back, skin, says);
    assert.equal(writeSkin({ for: 'clawd', skin: back }), text, says);
    for (const [part, color] of Object.entries({ body: BODY, eye: EYE })) assert.equal((skin.palette[part] ?? skin.palette.B).toLowerCase(), color, `${says}: ${part}, as it was`);
    assert.equal(Object.hasOwn(skin.colors, 'B'), false, `${says}: his color is called "body", or an app from before doesn't know it`);
    const again = openColoring(clawd(), { skin: back });
    assert.equal(again.result(), back, `${says}: nobody changed it`);
    assert.deepEqual([again.worn(), again.lost, again.another], [coloring.worn(), [], false], says);
    const design = worn([back]);
    for (const pose of poses([{}, MOVES[2], CLOTHES[0]])) { const looks = { ...clawd(), skins: { [ID]: coloring.worn() } }; none(differ(seen(design, ID, pose), seen(looks, ID, pose)), `${says}, ${called(pose)}`); }
    // One more change and back again: the same file.
    again.paint('front', [[7, 3]], '#010203'); again.undo();
    assert.equal(writeSkin({ for: 'clawd', skin: again.result() }), text, says);
  }
});

// Files as the app wrote them before he could be painted: only colors, his body's for all of him.
const BEFORE = { palette: { eye: '#211A16', body: '#D77757' }, inks: {}, drawings: {} };
const OLD = { 'his eyes': { eye: '#ffffff' }, 'his body': { body: '#ff0000' }, both: { body: '#2050d0', eye: '#ffe000' }, 'begun from Gold': { eye: '#2b1f07', body: '#d9a92e' }, 'from White': { eye: '#2a2622', body: '#f3f0ea' }, 'from Rainbow': { eye: '#1e1a17', body: '#e05a5a' }, 'from Gold, other eyes': { eye: '#ffffff', body: '#d9a92e' } };
const looksLike = (design, colors, says) => { for (const [name, { view, pose, rows, ...size }] of Object.entries(PLAIN)) assert.deepEqual(lettered(seen(design, ID, { view, ...sizeOf(size), ...pose }), { body: colors.body ?? BODY, eye: colors.eye ?? EYE }), rows, `${says}, ${name}`); };

test('a file from before shows as before, also after it was opened, his eyes got another color and it was kept', () => {
  for (const [what, colors] of Object.entries(OLD)) {
    const file = frozen({ id: ID, name: what, ...BEFORE, colors }), clean = fileOf(file);
    assert.deepEqual(clean, file, what);
    looksLike(worn([clean]), colors, what);
    const coloring = openColoring(clawd(), { skin: clean });
    assert.deepEqual([coloring.result(), coloring.lost, coloring.another], [clean, [], false], `${what}: only opened`);
    looksLike({ ...clawd(), skins: { [ID]: coloring.worn() } }, colors, `${what}, in the editor`);
    coloring.choose(['eye'], '#00c0c0');
    looksLike(worn([fileOf(coloring.result())]), { ...colors, eye: '#00c0c0' }, `${what}, with other eyes`);
    // Kept, opened once more and only renamed.
    const more = openColoring(clawd(), { skin: fileOf(coloring.result()) });
    more.rename('Again');
    looksLike(worn([fileOf(more.result())]), { ...colors, eye: '#00c0c0' }, `${what}, once more`);
    while (coloring.can().undo) coloring.undo();
    looksLike({ ...clawd(), skins: { [ID]: coloring.worn() } }, colors, `${what}, and back`);
    coloring.rename('Another name');
    looksLike(worn([fileOf(coloring.result())]), colors, `${what}, with another name`);
  }
});

test('one from before gets a painted square, or other arms: only that is different', () => {
  for (const [what, colors] of Object.entries(OLD)) {
    const clean = fileOf({ id: ID, name: what, ...BEFORE, colors }), was = seen(worn([clean]), ID), painted = openColoring(clawd(), { skin: clean }), arms = openColoring(clawd(), { skin: clean });
    painted.paint('front', [[0, 0]], '#ff00ff'); arms.choose(['arms'], '#ff00ff');
    const [square, limb] = [painted, arms].map(one => differ(seen(worn([fileOf(one.result())]), ID), was));
    assert.deepEqual(square, [`-6,-5: #ff00ff, not ${colors.body ?? BODY}`], what);
    assert.deepEqual(limb.sort(), [-8, -7, 6, 7].map(c => `${c},-3: #ff00ff, not ${colors.body ?? BODY}`).sort(), what);
  }
});

test('a file that an app from before changed: his body\'s color there is all of him', () => {
  // (It drops the paint and the arms' and legs' colors it doesn't know, or keeps them; its own palette says "body" either way.)
  for (const extra of [{}, { arms: '#0000ff', legs: '#0000ff' }]) looksLike(worn([fileOf({ id: ID, name: 'There', ...BEFORE, colors: { body: '#ff0000', ...extra } })]), { body: '#ff0000' }, JSON.stringify(extra));
});

// ---------- the editor, the companion and the check of the preview ----------

// All that he looks like in a skin, as the editor has it on its grid, as he has it from the file, and as the preview's check lets it
// through. The three are the same, or it's in the list. shapes: the sizes that are looked at as well.
async function agree(work, says, { checks = true, shapes = [] } = {}) {
  const about = work.workedOut(), bad = [], dressed = work.dressed(about), { skin } = about;
  assert.equal(dressed.body.kind, 'block', `${says}: he stays a block`);
  const from = skin ? worn([fileOf(skin)]) : { ...clawd(), skins: { [ID]: about.worn } };
  for (const view of VIEWS) {
    const { figure, colors } = work.seen(about, view), him = seen(from, ID, { view }), places = [...him.keys()].map(place => place.split(',').map(Number)), left = Math.min(...places.map(([c]) => c)), top = Math.min(...places.map(([, r]) => r));
    const cs = figure.squares.map(({ c }) => c), rs = figure.squares.map(({ r }) => r), shown = new Map(figure.squares.map(({ c, r }, i) => [`${c - Math.min(...cs) + left},${r - Math.min(...rs) + top}`, colors[i]]));
    const off = differ(shown, him).filter(one => !(view === 'side' && one.startsWith(`${left},-3:`)));   // (the arm behind him, which the grid can show in its own color)
    if (off.length) bad.push(`${says}, ${view}: the grid has ${off[0]}`);
  }
  for (const pose of shapes) { const off = differ(seen(dressed, ID, pose), seen(from, ID, pose)); if (off.length) bad.push(`${says}, ${called(pose)}: the preview has ${off[0]}`); }
  if (checks) {
    const { design, notes } = await checkDesign(JSON.parse(JSON.stringify(dressed)));
    if (notes.length) bad.push(`${says}: ${notes}`);
    for (const pose of [...shapes, ...VIEWS.map(view => ({ view }))]) { const off = differ(seen(design, ID, pose), seen(from, ID, pose)); if (off.length) bad.push(`${says}, ${called(pose)}: the check lets through ${off[0]}`); }
  }
  return { bad, from, about };
}
const SOME = SIZES.map(size => ({ ...size, armR: 'up', legs: 'walkB' }));
const editor = more => createSkinWork({ design: clawd(), id: ID, name: 'Mine', ...more }, { kept() {}, changed() {}, release() {} });

test('begun from any skin of ours, the grid, the companion and the preview\'s check show the same', async () => {
  const bad = [];
  for (const from of [undefined, ...skinsFor(clawd()).filter(key => key !== 'original')]) {
    const work = editor({ from });
    work.tool('pencil'); work.choose('#ff00ff'); work.down([5.5, 0.5]); work.up();
    bad.push(...(await agree(work, `from ${from}`, { shapes: SOME })).bad);
  }
  none(bad, 'not the same');
});

// Somebody at work, by chance: every tool, both sides, Undo, one from before or begun from one of ours. After each step what the
// editor, the companion and the check show is the same, a stroke has colored what it was on and nothing else, and in any size each
// square of him shows the paint of its own square.
const COLORS = ['#ff0000', '#00c0c0', '#ffffff', '#010203', '#ffb000', '#7a3fd0', BODY];
for (let seed = FIRST; seed < FIRST + SEEDS; seed++) test(`somebody paints him by chance, ${seed}`, async () => {
  const random = randomFrom(seedOf(`clawd ${seed}`)), one = list => list[Math.floor(random() * list.length)], yes = chance => random() < chance, log = [], did = {};
  const start = one([{}, {}, { from: one(['gold', 'white', 'rainbow', 'black', 'cherry', 'diamond'].filter(key => skinsFor(clawd()).includes(key))) }, { skin: fileOf({ id: ID, name: 'Before', ...BEFORE, colors: one(Object.values(OLD)) }) }]);
  let work = editor(start), colors = 0;
  const grid = () => work.picture().colors.map(row => [...row]), squaresOf = picture => picture.flatMap((row, r) => row.flatMap((color, c) => (color ? [[c, r]] : []))), figure = () => work.seen(work.now(), work.state().view).figure;
  const bodyAt = ([c, r]) => { const { squares, index, w } = figure(), its = squares[index.get(r * w + c)]; return its && !its.part && its.key ? its : null; };
  const press = (...places) => { work.down([places[0][0] + 0.5, places[0][1] + 0.5]); for (const [c, r] of places.slice(1)) work.move([[c + 0.5, r + 0.5]]); work.up(); };
  const ways = {
    pencil() {
      const color = one(COLORS), before = grid(), place = one(squaresOf(before)), mirror = work.state().mirror && work.picture().axis, twin = [work.picture().w - 1 - place[0], place[1]], its = bodyAt(place);
      work.tool('pencil'); work.choose(color); press(place);
      if (its) { const expected = before; for (const [c, r] of [place, ...(mirror ? [twin] : [])]) if (bodyAt([c, r])) expected[r][c] = color; assert.deepEqual(grid(), expected, `${log.slice(-6)}: only ${place}${mirror ? ' and its other half' : ''}`); }
      return [place, color, !!its];
    },
    stroke() { const color = one(COLORS), before = grid(), places = [one(squaresOf(before).filter(place => bodyAt(place)))]; for (let i = 0; i < 6; i++) { const [c, r] = places.at(-1), next = one([[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]); if (before[next[1]]?.[next[0]]) places.push(next); } work.tool('pencil'); work.choose(color); press(...places); const after = grid(); for (const place of places) if (bodyAt(place)) assert.equal(after[place[1]][place[0]], color, `${log.slice(-6)}: along ${places.join(' ')}`); return [places.length, color]; },
    part() { const color = one(COLORS), place = one(squaresOf(grid())); work.tool('part'); work.choose(color); press(place); assert.equal(grid()[place[1]][place[0]], color, `${log.slice(-6)}: a part`); return [place, color]; },
    fill() { const color = one(COLORS), place = one(squaresOf(grid())); work.tool('fill'); work.choose(color); press(place); return [place, color]; },
    eraser() { const place = one(squaresOf(grid())); work.tool('eraser'); press(place); return [place]; },
    mirror() { work.mirror(); return []; },
    look() { work.look(one(VIEWS)); return [work.state().view]; },
    undo() { const before = JSON.stringify(work.workedOut().worn); if (!work.can().undo) return ['nothing']; work.undo(); if (yes(0.4)) { work.redo(); assert.equal(JSON.stringify(work.workedOut().worn), before, 'back and forth'); } return []; },
    reopen() { const { skin } = work.workedOut(); if (!skin) return ['nothing']; const { view } = work.state(), was = VIEWS.map(side => (work.look(side), grid())); work = editor({ skin: fileOf(skin) }); assert.deepEqual(VIEWS.map(side => (work.look(side), grid())), was, `${log.slice(-6)}: opened again`); assert.deepEqual(work.workedOut().skin, skin); work.look(view); return []; },
  };
  const names = ['pencil', 'pencil', 'pencil', 'stroke', 'stroke', 'part', 'fill', 'eraser', 'eraser', 'mirror', 'look', 'look', 'undo', 'reopen'];
  for (let step = 0; step < STEPS; step++) {
    const way = one(names), got = ways[way]();
    log.push(`${way} ${got.join(' ')}`); did[way] = (did[way] || 0) + 1;
    if (step % 3) continue;
    const sizes = [one(SIZES), one(SIZES)].map(size => ({ ...size, face: one(FACES), ...one(MOVES) })), { bad, from, about } = await agree(work, `step ${step} after ${log.slice(-5).join('; ')}`, { checks: step % 6 === 0, shapes: sizes });
    none(bad, 'not the same');
    // The paint of its own square, in any size: found with the skin in which each has another color.
    const { ink = {} } = from.skins[ID], limbs = worn([bare]);
    for (const pose of sizes) {
      const { squares } = placesIn(both, pose.view, pose, bad), now = seen(from, ID, pose), rows = ink.drawings?.[pose.view], parts = seen(limbs, OTHER, pose);
      const unpainted = new Set(), eyes = pose.view === 'side' ? [3, 7] : [2, 9];
      for (const [place, [c, r]] of squares) { const eye = r === 1 ? eyes.indexOf(c) : -1, own = rows?.[r]?.[c] ?? '.', letter = own === '.' && rows && eye >= 0 ? underEye((x, y) => rows[y]?.[x], [c, r], eye ? 1 : -1, '.') : own; if (letter === '.') unpainted.add(now.get(place)); else if (now.get(place) !== ink.colors[letter].toLowerCase()) bad.push(`${place} of ${called(pose)} is ${now.get(place)}, painted ${ink.colors[letter]}`); }
      if (unpainted.size > 1) bad.push(`${called(pose)}: his own color is ${[...unpainted]}`);
      for (const [part, was] of [['arms', PARTS.arms], ['legs', PARTS.legs]]) { const its = new Set([...parts].filter(([, color]) => color === was).map(([place]) => now.get(place))); if (its.size > 1) bad.push(`${called(pose)}: his ${part} are ${[...its]}`); }
      colors += squares.size;
    }
    none(bad, `step ${step} after ${log.slice(-5).join('; ')}`);
    assert.ok(about.problem === null || !about.skin);
  }
  assert.deepEqual(lettered(seen(clawd(), 'original')), PLAIN['as he stands'].rows);
  assert.ok(colors > 200, `${colors} squares, ${JSON.stringify(did)}`);
});
