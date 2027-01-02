import test from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { carefulFields, pickLines } from '../engine/careful.js';
import { buildCompanion, shapesOf, squareAt } from '../engine/rig.js';

// A small made-up companion: a body of four by two pixels on two legs.
const design = (body = {}) => ({ body: { kind: 'art', art: ['BBBB', 'BBBB'], eyes: { style: 'none', at: [] }, ...body } });
const legs = art => ({ style: 'block', cols: [0, 2], width: 2, length: 1, art });
const draw = (d, pose = {}, shape = 'normal') => buildCompanion(d, { armL: 'none', armR: 'none', legs: 'stand', outfit: { body: 'none', head: 'none' }, face: 1, ...shapesOf(d)[shape], ...pose }, 0);
// What is drawn last at each pixel of a row, from left to right.
const row = (drawn, r) => {
  const at = new Map(drawn.px.filter(q => q[1] === r).map(([c, , tag]) => [c, tag]));
  return [...at.keys()].sort((a, b) => a - b).map(c => at.get(c));
};

test('one drawing for the legs is mirrored on the right, a list is drawn leg by leg as it is', () => {
  assert.deepEqual(row(draw(design({ legs: legs(['ab']) })), -1), ['@a', '@b', '@b', '@a']);
  assert.deepEqual(row(draw(design({ legs: legs([['ab'], ['cd']]) })), -1), ['@a', '@b', '@c', '@d']);
});

test('a leg with an empty drawing is not there', () => {
  assert.deepEqual(row(draw(design({ legs: legs([['ab'], []]) })), -1), ['@a', '@b']);
  assert.deepEqual(row(draw(design({ legs: legs([[], ['cd']]) })), -1), ['@c', '@d']);
  assert.deepEqual(row(draw(design({ legs: legs([]) })), -1), []);
});

test('turned to the side it is the same', () => {
  const side = { art: ['BBBB', 'BBBB'], legs: [0, 2] }, turned = art => row(draw(design({ legs: legs(art), side }), { view: 'side' }, 'side'), -1);
  assert.deepEqual(turned(['ab']), ['@a', '@b', '@b', '@a']);
  assert.deepEqual(turned([['ab'], ['cd']]), ['@a', '@b', '@c', '@d']);
});

test('legs seen from the side can have drawings of their own: one for all, or a list, leg by leg as it is', () => {
  const side = { art: ['BBBB', 'BBBB'], legs: [0, 2] }, front = [['ab'], ['cd']], four = ['BBBBBBBB', 'BBBBBBBB'];
  for (const fit of [undefined, 'careful']) {
    const d = (sideArt, more = side) => design({ legs: { ...legs(front), sideArt }, side: more, ...(fit && { fit }) });
    const turned = (sideArt, pose = {}, more = side) => row(draw(d(sideArt, more), { view: 'side', ...pose }, 'side'), -1);
    assert.deepEqual(turned(['ef']), ['@e', '@f', '@e', '@f']);
    assert.deepEqual(turned([['ef'], ['gh']]), ['@e', '@f', '@g', '@h']);
    assert.deepEqual(turned([['ef'], ['gh']], { face: -1 }), ['@h', '@g', '@f', '@e']);
    assert.deepEqual(turned([['ef'], []]), ['@e', '@f']);
    // More legs there than in front, and more than there are drawings: these begin again.
    assert.deepEqual(turned([['ef'], ['gh']], {}, { art: four, legs: [0, 2, 4, 6] }), ['@e', '@f', '@g', '@h', '@e', '@f', '@g', '@h']);
    // In front nothing of it, and however it moves its legs each keeps its own.
    assert.deepEqual(row(draw(d([['ef'], ['gh']])), -1), ['@a', '@b', '@c', '@d']);
    for (const pose of [{ legs: 'walk', stride: 1 }, { legs: 'walkA' }, { legs: 'walkB' }, { legs: 'kick' }, { legs: 'spread' }, { sit: true }]) for (const shape of ['side', 'sideSquash', 'lean']) {
      const colors = all(draw(d([['ee'], ['gg']]), { view: 'side', ...pose }, shape));
      assert.deepEqual(['@a', '@b', '@c', '@d', '@e', '@g'].filter(t => colors.has(t)), ['@e', '@g'], `${JSON.stringify(pose)} ${shape}`);
    }
  }
});

test('legsTurn turns every block leg by just that much, however it stands or walks, and nothing else of anybody', async () => {
  const { readFileSync } = await import('node:fs'), read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8'));
  const ways = [{ legs: 'stand' }, { legs: 'walk', stride: 1 }, { legs: 'walkA' }, { legs: 'walkB' }, { legs: 'kick' }, { legs: 'spread' }, { legs: 'none' }, { legs: 'stand', sit: true }, { legs: 'walk', stride: 1, sit: true }];
  const isLeg = l => (l.limb || l.of)?.kind === 'leg', same = (a, b, what) => assert.equal(JSON.stringify(a), JSON.stringify(b), what);
  let turned = 0;
  for (const id of read('index.json')) {
    const d = read(`${id}/design.json`), { body } = d;
    for (const [shape, view, face] of [['normal', 'front', 1], ['side', 'side', 1], ['side', 'side', -1]]) for (const way of ways) {
      const at = more => draw(d, { armL: 'side', armR: 'side', view, face, ...way, ...more }, shape).layers, before = at({}), turn = at({ legsTurn: 0.3 }), what = `${id}, ${view} ${face}, ${JSON.stringify(way)}`;
      same(at({ legsTurn: 0 }), before, what);
      const splayed = (view === 'side' && body.side ? body.side : body.legs)?.splay;
      if (body.legs?.style !== 'block' || splayed) { same(turn, before, what); continue; }
      same(turn.filter(l => !isLeg(l)), before.filter(l => !isLeg(l)), what);
      // (Turned to the left a leg turns the other way on the screen; one on the pixel grid is told as it was before that: exactCells.)
      const angles = layers => layers.filter(isLeg).map(l => (l.of ? l.of.angle : face * l.limb.angle)), is = angles(turn);
      angles(before).forEach((angle, i) => { assert.ok(Math.abs(is[i] - angle - 0.3) < 1e-9, `${what}: ${angle}, ${is[i]}`); turned++; });
      assert.equal(is.length, way.legs === 'none' ? 0 : before.filter(isLeg).length, what);
    }
  }
  assert.ok(turned > 500, `only ${turned} legs`);
});

test('the fields the website\'s script can\'t draw are found wherever a design can have them', () => {
  const hanging = { parts: [] }, fit = '"fit": "careful"', hangs = '"hanging"';
  assert.deepEqual(carefulFields(design()), []);
  assert.deepEqual(carefulFields(design({ side: { art: ['B'], left: { art: ['B'] } } })), []);
  assert.deepEqual(carefulFields(design({ fit: 'careful', hanging })), [fit, hangs]);
  assert.deepEqual(carefulFields(design({ side: { hanging } })), [hangs]);
  assert.deepEqual(carefulFields(design({ side: { left: { hanging } } })), [hangs]);
  assert.deepEqual(carefulFields({ ...design(), skins: { plain: { colors: {} }, coat: { body: { fit: 'careful' } } } }), [fit]);
  assert.deepEqual(carefulFields(design({ hands: { at: [4, 4], letter: 'K', hour: 1, minute: 2 } })), ['"hands"']);
});

test('sunglasses cover the whole of a wide eye', () => {
  const eyes = { style: 'bead', at: [[1, 0]], w: 3, h: 2 }, art = ['BBBBB', 'BBBBB'];
  const drawn = draw(design({ art, eyes, legs: { style: 'none', length: 0 } }), { glasses: true });
  assert.deepEqual(row(drawn, -1), Array(5).fill('#121212'));
});

const arms = more => ({ style: 'block', row: 0, width: 1, length: 2, sleeve: 1, art: ['a', 'b'], ...more });
const turnedBody = { art: ['BBBB', 'BBBB'], legs: [0, 2], armCol: 1 };
const all = drawn => new Set(drawn.px.map(q => q[2]));

test('the arm that shows side-on can have a drawing of its own', () => {
  const body = more => design({ arms: arms(more), side: turnedBody, legs: legs(['ll']) });
  const side = more => all(draw(body(more), { view: 'side', armR: 'side' }, 'side')), front = more => all(draw(body(more), { armL: 'side', armR: 'side' }));
  assert.ok(side({}).has('@a') && side({ artR: ['c', 'd'] }).has('@c'));
  for (const artR of [undefined, ['c', 'd']]) {
    assert.deepEqual(['@a', '@b', '@c', '@d', '@s', '@t'].filter(t => side({ artR, sideArt: ['s', 't'] }).has(t)), ['@s', '@t']);
    assert.ok(!front({ artR, sideArt: ['s', 't'] }).has('@s'));
  }
});

test('painted eyes look to a side by swapping letters, and shut whatever way they look', () => {
  const d = design({ art: ['WIIW', 'BBBB'], eyes: { style: 'none', at: [], closed: { W: 'K', I: 'K' }, gaze: { left: { I: 'W', W: 'I' }, right: { W: 'B' } } } });
  const eyes = pose => row(draw(d, pose), -3);
  assert.deepEqual(eyes({ eyes: 'center' }), ['@W', '@I', '@I', '@W']);
  assert.deepEqual(eyes({ eyes: 'left' }), ['@I', '@W', '@W', '@I']);
  assert.deepEqual(eyes({ eyes: 'right' }), ['@B', '@I', '@I', '@B']);
  assert.deepEqual(eyes({ eyes: 'left', blink: true }), Array(4).fill('@K'));
});

test('facing left, a side view with a left side shows nothing drawn for the right one', () => {
  const sized = { '5x2': { art: ['SSSSS', 'SSSSS'] } }, variants = { look: { art: ['VVVV', 'VVVV'] } };
  const right = { ...turnedBody, behind: [[-1, 0, ['h']]], sized, variants };
  const body = left => design({ arms: arms({ sideArt: ['s', 's'] }), legs: { ...legs([['cc'], ['dd']]), sideArt: ['ee'] }, side: { ...right, ...(left && { left }) } });
  const drawn = (left, face, pose = {}, shape = 'side') => [...all(draw(body(left), { view: 'side', armR: 'side', face, ...pose }, shape))].sort().join(' ');
  const plain = '@B @e @h @s', bare = { art: ['LMMM', 'LMMM'] };
  assert.equal(drawn(null, 1), plain);
  assert.equal(drawn(null, -1), plain);
  // Its left side drawn in full, and the right one as before. It is mirrored: L is at its back, on the right.
  const full = { ...bare, behind: [[-1, 0, ['i']]], arm: ['t', 't'], leg: ['ff'] };
  assert.equal(drawn(full, 1), plain);
  assert.equal(drawn(full, -1), '@L @M @f @i @t');
  assert.deepEqual(row(draw(body(full), { view: 'side', face: -1 }, 'side'), -3), ['@M', '@M', '@M', '@L', '@i']);
  // What it leaves out: nothing behind it, and the arm and leg the front view has.
  assert.equal(drawn(bare, -1), '@L @M @a @b @c @d');
  // A look and a size: its own, or its plain drawing.
  for (const [pose, shape, mark] of [[{ variant: 'look' }, 'side', '@V'], [{}, 'sideSquash', '@S']]) {
    assert.ok(drawn(full, 1, pose, shape).includes(mark));
    assert.ok(!drawn(full, -1, pose, shape).includes(mark) && drawn(full, -1, pose, shape).includes('@M'));
  }
  const own = { ...full, sized: { '5x2': { art: ['TTTTT', 'TTTTT'] } }, variants: { look: { art: ['UUUU', 'UUUU'] } } };
  assert.ok(drawn(own, -1, { variant: 'look' }).includes('@U') && drawn(own, -1, {}, 'sideSquash').includes('@T'));
});

// A drawing of w by h pixels with only one painted, at (c, r).
const dot = (w, h, c, r) => design({ art: Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (x === c && y === r ? 'B' : '.')).join('')),
  legs: { style: 'none', length: 0 }, palette: { B: '#3E8E5A' } });

test('a drawing of a few pixels never vanishes, however narrow or flat it gets', () => {
  for (const [w, h] of [[5, 5], [4, 7], [8, 4], [11, 9], [32, 32]]) for (let c = 0; c < w; c++) for (let r = 0; r < h; r++) {
    const d = dot(w, h, c, r);
    for (const breath of [false, true]) for (const view of ['front', 'side']) for (const name of Object.keys(shapesOf(d))) {
      assert.ok(draw(d, { view, breath }, name).px.length, `the pixel at ${c}, ${r} of ${w} x ${h} is gone in the shape "${name}"${breath ? ', breathing' : ''}`);
    }
  }
});

test('nor on screen, upright or turned: its size and place stay numbers', async () => {
  globalThis.document = { createElement: () => new BoundsCanvas() };
  globalThis.window = { devicePixelRatio: 1 };
  const { makeCompanion, drawCompanion } = await import('../engine/companion.js');
  const { env } = await import('../engine/core.js');
  const { squish } = await import('../engine/abilities/bounce.js');
  const me = makeCompanion({ id: 'dot', ...dot(5, 5, 2, 2) }, 4);
  const at = [];                                                    // each place and size it's drawn turned at
  for (const rot of [0, 0.3]) for (let k = -3; k <= 3; k++) {
    squish(me, k);
    me.rot = rot;
    env.ctx = Object.create(new BoundsCanvas().getContext('2d'), { drawImage: { value: (canvas, ...a) => { at.push(a); } } });
    drawCompanion(me, 0);
    const numbers = [...Object.values(me.bbox), ...(rot ? at.pop() : [])];
    assert.ok(numbers.every(Number.isFinite), `${me.shape.bw} by ${me.shape.bh} pixels, turned by ${rot}: its box and where it's drawn are ${numbers.join(', ')}`);
  }
});

test('its eyes look where the pose says on the screen, also when the drawing is mirrored', () => {
  const eyes = { style: 'pupil', at: [[1, 0]] }, art = ['BBBB', 'BBBB'], legs = { style: 'none', length: 0 };
  // Its eye's two lower pixels as they show, from left to right.
  const eye = (d, pose) => row(draw(d, pose, pose.view === 'side' ? 'side' : 'normal'), -1).filter(tag => tag !== '@B');
  const turned = design({ art, eyes, legs, side: { art, eyes: [[1, 0]] } }), faces = design({ art, eyes, legs, faces: 'right' });
  for (const [d, view] of [[turned, 'side'], [faces, 'front']]) for (const face of [1, -1]) {
    assert.deepEqual(eye(d, { view, face, eyes: 'left' }), ['E', '#FFFFFF'], `${view}, facing ${face}`);
    assert.deepEqual(eye(d, { view, face, eyes: 'right' }), ['#FFFFFF', 'E'], `${view}, facing ${face}`);
  }
});

test('a number on it is never mirrored', () => {
  const art = ['Babc', 'Bdef'], reads = ['abc', 'def'], legs = { style: 'none', length: 0 };
  const shown = (d, face) => row(draw(d, { view: 'side', face }, 'side'), -1);
  assert.deepEqual(shown(design({ art, legs, side: { art } }), -1), ['@f', '@e', '@d', '@B']);
  assert.deepEqual(shown(design({ art, legs, side: { art }, reads }), -1), ['@d', '@e', '@f', '@B']);
  assert.deepEqual(shown(design({ art, legs, side: { art }, reads }), 1), ['@B', '@d', '@e', '@f']);
  // Letters its moves draw as others (a digit's pixels, lit or not) go by where they show.
  const lit = design({ art, legs, side: { art }, reads });
  assert.deepEqual(row(draw(lit, { view: 'side', face: -1, swap: { d: 'N' } }, 'side'), -1), ['@N', '@e', '@f', '@B']);
});

test('what is written on something it carries is never mirrored either', () => {
  // A flag held upright, two letters on it.
  const arms = { style: 'block', row: 0, width: 1, length: 2, sleeve: 1, color: 'B', hand: 'B', grip: 'flag', upright: true, wrist: -Math.PI / 2 };
  const shown = (reads, face) => {
    const d = { ...design({ arms, faces: 'right', legs: { style: 'none', length: 0 } }), items: { flag: { art: ['Pxyq'], grip: [0, 0], reads } } };
    return draw(d, { view: 'front', face, armR: 'side' }).px.filter(q => /^@[Pxyq]$/.test(q[2])).sort((a, b) => a[0] - b[0]).map(q => q[2][1]).join('');
  };
  assert.equal(shown(undefined, 1), 'Pxyq');
  assert.equal(shown(undefined, -1), 'qyxP');
  assert.equal(shown([1, 0, 2, 1], 1), 'Pxyq');
  assert.equal(shown([1, 0, 2, 1], -1), 'qxyP');
});

// A host leaves room for it by these two (a line of text above a heading, the last word of a line).
test('every companion is drawn within the room it asks for, steam, strings and spread wings too', async () => {
  globalThis.document ??= { createElement: () => new BoundsCanvas() };
  globalThis.window ??= { devicePixelRatio: 1 };
  const { readFileSync } = await import('node:fs'), { bounds } = await import('../engine/pixels.js');
  const { makeCompanion, heightOf, reachOf } = await import('../engine/companion.js');
  const { lookFor, skinsFor } = await import('../engine/skins.js');
  const read = path => JSON.parse(readFileSync(new URL(`../companions/${path}`, import.meta.url), 'utf8')), wrong = [];
  for (const id of read('index.json')) {
    const me = makeCompanion(read(`${id}/design.json`), 1);
    for (const skin of skinsFor(me.design)) {
      const { extra, design: own } = me.look = lookFor(me.design, skin), design = own || me.design;
      for (const sit of [false, true]) for (let now = 0; now < (design.body.cycle ? 3000 : 70); now += 70) {
        const b = bounds(buildCompanion(design, { ...me.pose, ...me.shapes.normal, sit, extra, view: 'front', face: 1, outfit: { body: 'none', head: 'none' } }, now).px);
        if (-b.r0 > heightOf(me, 1) || Math.max(-b.c0, b.c1 + 1) > reachOf(me)) { wrong.push(`${id}, ${skin}, ${now} ms`); break; }
      }
    }
  }
  assert.deepEqual(wrong, []);
});

// ---------- resizing with care ----------
const NONE = { style: 'none', length: 0 };
// A floor lamp: a pole one pixel wide, a trim and a rim one pixel high.
const LAMP = ['....G....', '..YYYYY..', '..YYYYY..', '.YYYYYYY.', '.YYYYYYY.', 'YYYYYYYYY', 'YYYYYYYYY', 'yyyyyyyyy', ...Array(12).fill('....G....'), '...GGG...', '..ggggg..'];
// A face: two eyes the engine draws at e and f, a mouth (m) two pixels wide, a head (h, H: its ends) below two ears.
const FACE = ['.bb......bb.', '.bb......bb.', 'hBBBBBBBBBBH', 'BBBBBBBBBBBB', 'BBBBBBBBBBBB', 'BBeBBBBBBfBB', 'BBBBBBBBBBBB', 'BBBBBmmBBBBB', 'BBBBBBBBBBBB', 'BBBBBBBBBBBB', 'BBBBBBBBBBBB', '.BBBBBBBBBB.'];
const EYES = { style: 'notch', at: [[2, 5], [9, 5]] };
const face = more => design({ art: FACE, eyes: EYES, head: { cols: [0, 11], top: 2 }, legs: NONE, fit: 'careful', ...more });
// Every size from 60 % to 150 % of a side.
const sizes = n => Array.from({ length: Math.round(n * 1.5) - Math.ceil(n * 0.6) + 1 }, (_, i) => Math.ceil(n * 0.6) + i);
// Where a letter shows: its pixels' columns and rows, each listed once.
const places = (drawn, tag) => { const px = drawn.px.filter(q => q[2] === tag); return [0, 1].map(k => [...new Set(px.map(q => q[k]))].sort((a, b) => a - b)); };

test('without "fit" the rows and columns shown are evenly spread', () => {
  for (const art of [LAMP, FACE]) for (const bw of sizes(art[0].length)) for (const bh of sizes(art.length)) {
    const drawn = draw(design({ art, legs: NONE }), { bw, bh }), at = new Map(drawn.px.map(([c, r, tag]) => [`${c + Math.floor(bw / 2)},${r + bh}`, tag]));
    for (let r = 0; r < bh; r++) for (let c = 0; c < bw; c++) {
      const ch = art[Math.floor((r + 0.5) * art.length / bh)][Math.floor((c + 0.5) * art[0].length / bw)];
      assert.equal(at.get(`${c},${r}`), ch === '.' ? undefined : '@' + ch);
    }
  }
});

test('resized with care, a line one pixel thin never vanishes, and is as thin at every size it moves in', () => {
  const lamp = design({ art: LAMP, legs: NONE, fit: 'careful' });
  for (const bw of sizes(9)) for (const bh of sizes(22)) {
    const drawn = draw(lamp, { bw, bh }), rows = new Map();
    for (const [c, r, tag] of drawn.px) rows.set(r, [...(rows.get(r) || []), [c, tag]]);
    const pole = [...rows.values()].filter(row => row.length === 1 && row[0][1] === '@G').length;
    assert.ok(pole >= 1 && ['@y', '@g'].every(tag => places(drawn, tag)[1].length), `${bw} by ${bh}`);
  }
  // The sizes it has by itself, and those of the soft hop (three rows lower or higher).
  const shapes = [...Object.values(shapesOf(lamp)), ...[-3, -2, 2, 3].map(k => ({ bw: 9 + k, bh: 22 - k, leg: 0 }))];
  for (const shape of shapes) for (const view of ['front', 'side']) {
    const drawn = draw(lamp, { ...shape, view });
    assert.ok(places(drawn, '@y')[1].length === 1 && places(drawn, '@g')[1].length === 1, `the trim at ${shape.bw} by ${shape.bh}`);
    const wide = new Map(); for (const [, r] of drawn.px) wide.set(r, (wide.get(r) || 0) + 1);
    assert.ok([...wide.values()].filter(n => n === 1).length >= 9, `the pole at ${shape.bw} by ${shape.bh}`);
  }
  for (const [bw, bh] of [[13, 11], [11, 13], [9, 12], [13, 10]]) assert.deepEqual(places(draw(face(), { bw, bh }), '@m').map(q => q.length), [2, 1], `the mouth at ${bw} by ${bh}`);
});

test('resized with care, eyes, a hat and a mark stay on the same pixel of the face', async () => {
  globalThis.document ??= { createElement: () => new BoundsCanvas() };
  globalThis.window ??= { devicePixelRatio: 1 };
  const { makeCompanion, pointOf } = await import('../engine/companion.js'), { cellPoint } = await import('../engine/abilities/heads.js');
  const turned = FACE.map(row => [...row].reverse().join('')), d = face({ side: { art: turned, eyes: [[9, 5], [2, 5]], head: { cols: [0, 11], top: 2 }, back: { col: 0, rows: [2, 10] }, legs: [] } });
  const me = Object.assign(makeCompanion({ id: 'face', name: 'Face', ...d, body: { ...d.body, palette: { B: '#AA8866' } } }, 1), { x: 0, y: 0 });
  for (const bw of sizes(12)) for (const bh of sizes(12)) for (const view of ['front', 'side']) for (const way of [1, -1]) for (const sit of [false, true]) {
    const pose = { bw, bh, leg: 0, view, face: way, sit }, at = `${bw} by ${bh}, ${view}, facing ${way}`;
    const drawn = draw(d, { ...pose, outfit: { body: 'none', head: 'tophat' } });
    const eyes = drawn.px.filter(q => q[2] === 'E').map(q => q[0]).sort((a, b) => a - b), painted = ['@e', '@f'].map(tag => places(drawn, tag));
    assert.deepEqual(eyes, painted.map(([[c]]) => c).sort((a, b) => a - b), at);
    assert.ok(painted.every(([, [r]]) => drawn.px.some(q => q[2] === 'E' && q[1] === r)), at);
    // The hat's brim is right on the head's first row, in the middle of the head.
    const brim = drawn.px.filter(q => q[2] === '#1B1B1F'), low = Math.max(...brim.map(q => q[1])), ends = brim.filter(q => q[1] === low).map(q => q[0]);
    const head = [...places(drawn, '@h')[0], ...places(drawn, '@H')[0]];
    assert.equal(low, places(drawn, '@h')[1][0] - 1, at);
    assert.ok(Math.abs(Math.min(...ends) + Math.max(...ends) - Math.min(...head) - Math.max(...head)) <= 1, at);
    // A mark named by its pixel is in the middle of where that pixel shows (its first copy).
    Object.assign(me, { view, face: way, shape: { bw, bh, leg: 0 } }); me.pose.sit = sit;
    const mark = view === 'side' ? turned[2].indexOf('h') : 0, [cols, rows] = places(drawn, '@h'), flip = view === 'side' && way < 0;
    for (const q of [pointOf(me, [mark, 2]), cellPoint(me, [mark, 2])]) assert.deepEqual([q.x, q.y], [(flip ? cols.at(-1) : cols[0]) + 0.5, rows[0] + 0.5], at);
  }
});

test('a mark has its place on every companion of the repo, also side-on without a side drawing', async () => {
  globalThis.document ??= { createElement: () => new BoundsCanvas() };
  globalThis.window ??= { devicePixelRatio: 1 };
  const { readFile } = await import('node:fs/promises'), read = async path => JSON.parse(await readFile(new URL(`../companions/${path}`, import.meta.url), 'utf8'));
  const { makeCompanion, pointOf } = await import('../engine/companion.js'), { cellPoint } = await import('../engine/abilities/heads.js');
  for (const id of await read('index.json')) {
    const d = await read(`${id}/design.json`);
    if (!d.body.art) continue;                                        // (Clawd is a block: it has no drawing whose pixels could be named)
    const me = Object.assign(makeCompanion(d, 1), { x: 0, y: 0 });
    for (const view of ['front', 'side']) for (const face of [1, -1]) {
      Object.assign(me, { view, face });
      for (const q of [pointOf(me, [2, 2]), cellPoint(me, [2, 2])]) assert.ok(Number.isFinite(q.x) && Number.isFinite(q.y), `${id}, ${view}, facing ${face}`);
    }
  }
});

// The companion module with a canvas to stand in, and a companion of a drawing at (0, 0), a pixel big.
const onScreen = async () => {
  globalThis.document ??= { createElement: () => new BoundsCanvas() };
  globalThis.window ??= { devicePixelRatio: 1 };
  const companion = await import('../engine/companion.js'), { cellPoint } = await import('../engine/abilities/heads.js');
  const made = (d, more) => Object.assign(companion.makeCompanion({ id: 'x', name: 'X', ...d, body: { palette: { B: '#AA8866', a: '#226688' }, arms: { style: 'none' }, legs: NONE, ...d.body } }, 1), { x: 0, y: 0 }, more);
  return { ...companion, cellPoint, made };
};

test('a mark asks for the same drawing, at the same size and the same way round, as what is drawn', async () => {
  const { pointOf, cellPoint, made } = await onScreen();
  const where = (d, shape, { view = 'front', face = 1, ...pose } = {}, now = 0) => {
    const px = buildCompanion(d, { armL: 'none', armR: 'none', legs: 'stand', outfit: null, view, face, leg: 0, ...shape, ...pose }, now).px.filter(q => q[2] === '@a');
    return [(face < 0 ? Math.max : Math.min)(...px.map(q => q[0])) + 0.5, Math.min(...px.map(q => q[1])) + 0.5];
  };
  const marks = (d, shape, cell, { view = 'front', face = 1, ...pose } = {}) => {
    const me = made(d, { view, face, shape: { leg: 0, ...shape } });
    Object.assign(me.pose, pose);
    return [pointOf(me, cell), cellPoint(me, cell)].map(q => [q.x, q.y]);
  };
  const careful = body => design({ legs: NONE, fit: 'careful', ...body });
  // Never drawn smaller than 4 by 2, nor smaller than whole while a few pixels would vanish.
  for (const shape of [{ bw: 1, bh: 1 }, { bw: 3, bh: 2 }, { bw: 4.4, bh: 1.6 }, { bw: 7, bh: 5 }]) assert.deepEqual(marks(careful({ art: ['a'] }), shape, [0, 0]), Array(2).fill(where(careful({ art: ['a'] }), shape)), `${shape.bw} by ${shape.bh}`);
  // Turned left without a side view of its own it's the front, mirrored.
  const plain = careful({ art: ['aBBBBB', 'BBBBBB'] });
  for (const view of ['front', 'side']) for (const face of [1, -1]) if (view === 'side' || face > 0) for (const bw of [4, 5, 6, 8]) assert.deepEqual(marks(plain, { bw, bh: 2 }, [0, 0], { view, face }), Array(2).fill(where(plain, { bw, bh: 2 }, { view, face })), `${bw} wide, ${view}, ${face}`);
  // A look of another size: cellPoint names a pixel of that look, kept on (a form) or worn for now.
  const forms = careful({ art: ['BBBB', 'BBBB'], eyes: { style: 'none', at: [], wide: 'bat' }, variants: { bat: { art: ['BBBBBBaB', 'BBBBBBBB', 'BBBBBBBB'] } } });
  for (const look of [{ form: 'bat' }, { variant: 'bat' }, { eyes: 'wide' }]) for (const [bw, bh] of [[8, 3], [6, 2], [10, 4]]) assert.deepEqual(marks(forms, { bw, bh }, [6, 0], look)[1], where(forms, { bw, bh }, look), JSON.stringify(look));
  // A drawing made for that size has its pixels where they are, mirrored too.
  const sized = careful({ art: ['BBBB', 'BBBB'], side: { art: ['aBBB', 'BBBB'], eyes: [], sized: { '4x2': { art: ['aBBB', 'BBBB'], eyes: [] } } } });
  for (const face of [1, -1]) assert.deepEqual(marks(sized, { bw: 4, bh: 2 }, [0, 0], { view: 'side', face }), Array(2).fill(where(sized, { bw: 4, bh: 2 }, { view: 'side', face })));
  // Without "fit" a mark goes by the shape and by the side view a design has, as ever.
  const even = design({ art: ['aBBBBB', 'BBBBBB'], legs: NONE });
  assert.deepEqual(marks(even, { bw: 6, bh: 2 }, [0, 0], { view: 'side', face: -1 }), Array(2).fill([-2.5, -1.5 - 1 + 1]));
});

test('resized with care, an eye at the edge covers its own pixels, and none beside the drawing', () => {
  for (const [style, w] of [['notch', 1], ['pupil', 2], ['block', 2], ['bead', 3]]) for (const c of [0, 8 - w]) {
    const art = ['ABCDEFGH', 'ABCDEFGH', 'ABCDEFGH', 'ABCDEFGH'];
    for (const bw of [5, 6, 7, 8, 9, 10, 12]) {
      const d = more => design({ art, legs: NONE, fit: 'careful', eyes: { style, w, h: 2, at: [[c, 1]] }, ...more }), drawn = draw(d(), { bw, bh: 4 });
      const eye = drawn.px.filter(q => q[2][0] !== '@').map(q => q[0]), size = `${style} at ${c}, ${bw} wide`;
      assert.equal(Math.min(...eye), places(drawn, '@' + art[0][c])[0][0], size);
      assert.ok(Math.max(...eye) <= drawn.R0, size);
      // Its face slides when it's squeezed turning, as far as there's room for the eye.
      const turned = draw(d(), { bw, bh: 4, view: 'side' }), slid = Math.min(...turned.px.filter(q => q[2][0] !== '@').map(q => q[0])) - Math.min(...eye);
      assert.equal(slid, Math.min(...eye) + w <= drawn.R0 ? 1 : 0, size);
    }
  }
});

test('resized with care, an eye at the edge is there wherever it looks', () => {
  const art = Array(4).fill('ABCDEFGH'), kinds = [['notch', 1, 1], ['bead', 1, 2], ['bead', 2, 2], ['bead', 3, 2], ['pupil', 2, 2], ['block', 2, 1]];
  for (const [style, w, h] of kinds) for (const c of [0, 8 - w]) for (const side of [undefined, { art, eyes: [[c, 1]] }]) for (const bw of [4, 6, 8, 9, 11]) for (const view of ['front', 'side']) for (const face of [1, -1]) {
    const looks = eyes => {
      const drawn = draw(design({ art, legs: NONE, fit: 'careful', eyes: { style, w, h, iris: '#101010', white: '#FEFEFE', at: [[c, 1]] }, side }), { bw, bh: 4, view, face, eyes });
      return drawn.px.filter(q => q[2] === '#101010' || q[2] === '#FEFEFE').map(q => [q[0], q[2]]);
    };
    const columns = px => [...new Set(px.map(q => q[0]))].sort((a, b) => a - b), still = columns(looks('center')), what = `${style} ${w} wide at ${c}, ${bw} wide, ${view}, facing ${face}`;
    for (const eyes of ['left', 'right', 'up', 'down', 'wide']) {
      const px = looks(eyes), now = columns(px);
      assert.equal(now.length, still.length, `${what}, looking ${eyes}`);
      assert.ok(px.some(q => q[1] === '#101010'), `${what}, looking ${eyes}: its iris`);
    }
    // It still looks aside where there's room: the one-pixel eye on the left goes right.
    if (w === 1 && c === 0 && view === 'front') assert.deepEqual([columns(looks('left')), columns(looks('right'))], [still, [still[0] + 1]], what);
  }
});

test('resized with care, arms set in at a column that is doubled are both beside the first of the two', () => {
  const d = design({ art: Array(3).fill('ABBBBC'), arms: { style: 'block', row: 1, width: 1, length: 1, at: 2, color: 'a' }, legs: NONE, fit: 'careful' });
  for (const bw of [6, 7, 8, 9, 12]) {
    const shown = pickLines([...'ABBBBC'].map(ch => [ch, ch, ch]), bw), drawn = draw(d, { bw, bh: 3, armL: 'side', armR: 'side' });
    assert.deepEqual([drawn.hand.L[0], drawn.hand.R[0]], [drawn.L0 + shown.indexOf(2) - 1, drawn.L0 + shown.indexOf(3) + 1], `${bw} wide`);
  }
});

test('a mark knows the hat it is drawn with, chosen, its skin\'s or under its clothes', async () => {
  const { drawCompanion, pointOf, cellPoint, made } = await onScreen(), { env } = await import('../engine/core.js'), { lookFor } = await import('../engine/skins.js'), { bringClothes } = await import('../engine/outfits.js');
  // All but one pixel is its own hat, which comes off for another one. Drawn 4 wide that pixel would be gone, so it's drawn whole.
  const d = design({ art: ['abcdefgh', 'abcdefgh'], palette: { b: '#AA8866' }, main: 'b', legs: NONE, fit: 'careful', hat: { letters: ['a', 'c', 'd', 'e', 'f', 'g', 'h'], head: { cols: [1, 1], top: 0 } } });
  const me = made({ ...d, skins: { warm: { label: 'Warm', wear: { head: 'nightcap' } } } }, { shape: { bw: 4, bh: 2, leg: 0 } }), keep = env.ctx;
  let asked = 0, bare = true;
  bringClothes('test-coat', { high: 0, state: () => { asked++; return { bare }; }, draw: b => b.top });
  env.ctx = new BoundsCanvas().getContext('2d');
  const same = what => {
    drawCompanion(me, 0); asked = 0;
    const [c, r] = me.rig.px.filter(q => q[2] === '@b').reduce((a, b) => (b[1] < a[1] || (b[1] === a[1] && b[0] < a[0]) ? b : a));
    for (const q of [pointOf(me, [1, 0]), cellPoint(me, [1, 0])]) assert.deepEqual([q.x, q.y], [c + 0.5, r + 0.5], what);
    assert.equal(asked, 0, `${what}: its clothes are only asked when it's drawn`);
    return me.rig.R0 - me.rig.L0 + 1;
  };
  try {
    Object.assign(me, { outfit: { head: 'tophat', body: 'none' } });
    assert.equal(same('a hat chosen for it'), 8);
    Object.assign(me, { outfit: { head: 'none', body: 'none' }, look: lookFor(me.design, 'warm') });
    assert.equal(same('its skin\'s hat'), 8);
    me.outfit = { head: 'none', body: 'test-coat' };
    assert.equal(same('its skin\'s hat, over a coat'), 8);
    bare = false;                                                    // (a hood: its skin's hat stays off, and its own on)
    drawCompanion(me, 0);
    const mark = pointOf(me, [0, 0]), first = me.rig.px.find(q => q[2] === '@a');
    assert.deepEqual([me.rig.R0 - me.rig.L0 + 1, mark.x], [4, first[0] + 0.5]);
  } finally { env.ctx = keep; }
});

test('asking for a mark draws nothing: no letters swapped, no clock read, once for each drawing', async () => {
  const { drawCompanion, pointOf, cellPoint, made } = await onScreen(), { env } = await import('../engine/core.js'), keep = env.ctx, real = Date.now;
  let swaps = 0, clock = 0;
  const art = FACE, me = made(face({ hands: { at: [6, 6], letter: 'z', hour: 2, minute: 3 }, variants: { bat: { art: art.slice(1) } } }), { shape: { bw: 11, bh: 13, leg: 0 } });
  me.pose.swap = () => { swaps++; return { B: 'b' }; };
  env.ctx = new BoundsCanvas().getContext('2d');
  try {
    Date.now = () => { clock++; return 0; };
    for (const view of ['front', 'side']) for (const form of [null, 'bat']) {
      me.view = view; me.pose.form = form;
      swaps = clock = 0; drawCompanion(me, 0);
      assert.deepEqual([swaps, clock], [1, 1], 'once for a drawing');
      for (let k = 0; k < 10; k++) { pointOf(me, [k, 2]); cellPoint(me, [k, 2]); }
      assert.deepEqual([swaps, clock], [1, 1], `${view}, ${form}`);
    }
  } finally { env.ctx = keep; Date.now = real; }
});

test('squares laid over a drawing change its outline, and are resized and mirrored with it', () => {
  const art = ['a.a.', 'BBBB'], side = { art, legs: [0, 2] }, d = more => design({ art, side, legs: NONE, ...more });
  const top = (pose, more, shape) => { const drawn = draw(d(more), pose, shape), rows = drawn.px.map(q => q[1]), r = Math.min(...rows); return [...drawn.px].filter(q => q[1] === r).map(([c, , tag]) => `${c}${tag}`); };
  const patch = { col: 1, row: 0, rows: ['bc.'] };
  assert.deepEqual(top({}), ['-2@a', '0@a']);
  assert.deepEqual(top({ patch }), ['-2@a', '-1@b', '0@c'], 'over what is there and over nothing');
  assert.deepEqual(top({ patch: () => patch }), ['-2@a', '-1@b', '0@c'], 'asked for as it is drawn');
  assert.deepEqual(top({ patch: () => null }), ['-2@a', '0@a']);
  assert.deepEqual(top({ patch: { col: 0, row: 0, rows: ['.'] } }), ['0@a'], 'a point takes a square away');
  assert.deepEqual(top({ patch, swap: { b: 'd' } }), ['-2@a', '-1@d', '0@c'], 'its letters can be drawn as others');
  assert.deepEqual(top({ patch, view: 'side', face: 1 }), ['-2@a', '-1@b', '0@c']);
  assert.deepEqual(top({ patch, view: 'side', face: -1 }).sort(), ['-1@c', '0@b', '1@a'].sort());
  for (const fit of [undefined, 'careful']) assert.deepEqual(top({ patch: { col: 0, row: 0, rows: ['bbbb'] }, bw: 8, bh: 4 }, { fit }).length, 8, 'as large as the drawing is');
});

test('a drawing made for one size does not flash up in an idle animation that is resized with care', () => {
  const sized = { '5x3': { art: ['aaaaa', 'aaaaa', 'aaaaa'], eyes: [] } }, cycle = { variants: ['', 'up'], every: 100 }, variants = { up: { art: ['BBBB', 'BBBB'] } };
  const shows = (more, now, pose) => [...all(buildCompanion(design({ sized, legs: NONE, ...more }), { armL: 'none', armR: 'none', face: 1, leg: 0, bw: 5, bh: 3, ...pose }, now))].join();
  for (const more of [{}, { side: { art: ['BBBB', 'BBBB'], eyes: [], sized } }]) for (const view of ['front', 'side']) {
    if (view === 'side' && !more.side) continue;
    assert.deepEqual([0, 100].map(now => shows({ ...more, fit: 'careful', variants, cycle }, now, { view })), ['@B', '@B']);
    assert.equal(shows({ ...more, fit: 'careful' }, 0, { view }), '@a');
    assert.deepEqual([0, 100].map(now => shows({ ...more, variants, cycle }, now, { view })), ['@a', '@B']);
  }
});

test('two idle animations under the same look never show each other\'s frames', () => {
  const look = ['....', '....'], plain = ['BBBB', 'BBBB'], other = ['BBBB', 'CCCC'];
  const shows = (up, base = plain) => buildCompanion(design({ art: base, legs: NONE, variants: { sit: { art: look }, up: { art: up } }, cycle: { variants: ['', 'up'], every: 100, under: ['sit'] } }),
    { variant: 'sit', armL: 'none', armR: 'none', face: 1, leg: 0, bw: 4, bh: 2 }, 100).px.map(q => q[2]).join('');
  assert.deepEqual([shows(['BBBB', 'aaaa']), shows(other), shows(['BBBB', 'aaaa'])], ['@a@a@a@a', '@C@C@C@C', '@a@a@a@a']);
  // The same frame beside another one: other cells move.
  assert.deepEqual([shows(other), shows(other, ['CCCC', 'BBBB'])], ['@C@C@C@C', '@B@B@B@B@C@C@C@C']);
});

test('with every pixel erased there is nothing to see, but it can still be drawn, dressed and turned', async () => {
  const { drawCompanion, reachOf, heightOf, made } = await onScreen(), { env } = await import('../engine/core.js');
  const { lookFor, evilLook, skinsFor } = await import('../engine/skins.js'), { OUTFITS } = await import('../engine/outfits.js');
  const keep = env.ctx, E = Array(6).fill('......'), part = { parts: [{ at: [1, 2], art: ['a', 'a'] }] };
  env.ctx = new BoundsCanvas().getContext('2d');
  const finite = (box, what) => assert.ok(['l', 'r', 't', 'b'].every(k => Number.isFinite(box[k])), `${what}: ${JSON.stringify(box)}`);
  try {
    for (const fit of [undefined, 'careful']) for (const [name, body] of [['no main color', {}], ['a main color', { main: 'B' }], ['no colors', { palette: {} }], ['only a hanging part', { hanging: part }], ['a side view', { side: { art: E, eyes: [] } }]]) {
      const d = design({ art: E, legs: NONE, fit, ...body });
      for (const turn of [{}, { rot: 0.4 }, { rot: Math.PI, rotAround: 'center' }, { rot: 3, rotAround: 'top' }]) for (const view of ['front', 'side']) {
        const me = made(d, { x: 30, y: 40, view, ...turn });
        drawCompanion(me, 700);
        finite(me.bbox, `${name}, ${view}`);
        if (!body.hanging) assert.ok(me.bbox.r - me.bbox.l < 1e-9 && me.bbox.b - me.bbox.t < 1e-9, `${name}: nothing to grab`);
        else assert.ok(me.bbox.r > me.bbox.l && me.bbox.b > me.bbox.t);
      }
      const me = made(d);
      assert.ok(Number.isFinite(reachOf(me)) && Number.isFinite(heightOf(me)));
      for (const skin of skinsFor(me.design)) {
        const look = lookFor(me.design, skin), colors = [look.main, look.closed, look.color('@a', 0, 0, 0), look.color('@main', 0, 0, 0)];
        assert.ok(colors.every(color => /^#[0-9A-F]{6}/i.test(color)), `${name}, ${skin}: ${colors}`);
        Object.assign(me, { look, evil: null }); drawCompanion(me, 700); finite(me.bbox, skin);
        evilLook(me.design, look);
      }
      for (const [slot, list] of Object.entries(OUTFITS)) for (const key of Object.keys(list)) for (const rot of [0, 0.4]) {
        Object.assign(me, made(d), { rot }); me.outfit = { body: 'none', head: 'none', [slot]: key };
        drawCompanion(me, 700); finite(me.bbox, `${name}, ${key}`);
      }
    }
  } finally { env.ctx = keep; }
});

test('upside down it can be grabbed where it is drawn, also one that has something in it that stays level', async () => {
  const { drawCompanion, makeCompanion } = await onScreen(), { env } = await import('../engine/core.js'), { readFileSync } = await import('node:fs'), keep = env.ctx;
  try {
    for (const id of ['goldfish', 'duck']) for (const head of ['none', 'tophat']) for (const rotAround of ['center', 'top', 'feet']) {
      const me = Object.assign(makeCompanion(JSON.parse(readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url))), 7), { x: 500, y: 500, rot: Math.PI, rotAround, outfit: { head, body: 'none' } });
      env.ctx = new BoundsCanvas().getContext('2d');
      drawCompanion(me, 700);
      const [l, t, r, b] = env.ctx.bounds, off = [l - me.bbox.l, t - me.bbox.t, r - me.bbox.r, b - me.bbox.b].map(Math.round);
      assert.deepEqual(off, [0, 0, 0, 0], `${id}, ${head}, turned about its ${rotAround}: drawn so far from its box`);
    }
  } finally { env.ctx = keep; }
});

test('a row that is shown once is where it is, twice at its first copy, not at all at the nearest that stayed', () => {
  // Two parts of the body that differ in every row, and what hangs at a row shows where that row went.
  const art = ['AAAA', 'BBBB', 'BBBB', 'BBBB', 'BBBB', 'CCCC', 'DDDD'], root = (bh, r) => {
    const drawn = draw(design({ art, legs: NONE, fit: 'careful', tail: null, side: { art, eyes: [], tail: { at: [2, r], art: ['t'] } } }), { view: 'side', bw: 4, bh });
    return drawn.layers.flatMap(l => l.limb || []).concat(drawn.layers.flatMap(l => l.px || []).filter(q => q[2] === '@t').map(q => ({ row: q[1] })))[0].row + bh;
  };
  const shown = bh => pickLines(art.map(row => [...row]), bh);
  assert.deepEqual(shown(7), [0, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(shown(9).filter(r => r === 0 || r > 4), [0, 5, 6]);                // (what's added goes into the long run)
  for (const bh of [4, 5, 6, 7, 8, 9, 10]) for (let r = 0; r < 7; r++) {
    const rows = shown(bh), near = Math.min(...rows.map(q => Math.abs(q - r)));
    assert.equal(root(bh, r), rows.findIndex(q => Math.abs(q - r) === near), `row ${r} at ${bh} high`);
  }
});

test('places between two pixels lie between theirs, places outside the drawing as far out as in it', () => {
  const art = ['AABBBBCC', 'AABBBBCC', 'AABBBBCC'], side = { art, eyes: [], neck: { head: [[4, 7, 1]], pivot: [6.5, 1], turn: 30, drop: 1 }, behind: [[-2, 0, ['w']]], tail: { at: [0.5, 1.5], art: ['t'], angle: 45 } };
  for (const bw of [6, 7, 8, 9, 10, 14, 16]) {
    const shown = pickLines([...art[0]].map(ch => [ch, ch, ch]), bw), went = c => shown.indexOf(c);
    const drawn = draw(design({ art, legs: NONE, fit: 'careful', side }), { view: 'side', nod: 1, bw, bh: 3 }), limb = kind => drawn.layers.map(l => l.limb).find(l => l?.kind === kind), L0 = -Math.floor(bw / 2);
    assert.equal(limb('head').pivot[0], L0 + (went(6) + went(7)) / 2);
    assert.equal(limb('tail').pivot[0], L0 + (went(0) + went(1)) / 2);
    assert.equal(places(drawn, '@w')[0][0], L0 - 2);
  }
});

test('everything a design names by a pixel of its drawing goes where that pixel went', () => {
  // Each named pixel has a letter of its own, so it stays; what's around it goes or doubles.
  const pixels = { a: [0, 5], l: [2, 13], k: [9, 13], u: [6, 8], n: [9, 8], v: [6, 4], s: [0, 11], x: [3, 2] }, art = Array.from({ length: 14 }, () => Array(12).fill('B'));
  for (const [ch, [c, r]] of Object.entries(pixels)) art[r][c] = ch;
  const body = { art: art.map(row => row.join('')), eyes: { style: 'none', at: [] }, fit: 'careful' }, spot = drawn => ch => places(drawn, '@' + ch).map(q => q[0]);
  const real = Date.now;
  for (const [bw, bh] of [[8, 9], [10, 12], [11, 15], [13, 13], [16, 18]]) {
    const show = (more, pose = {}) => { const drawn = draw(design({ ...body, ...more }), { bw, bh, leg: 1, ...pose }); return [drawn, spot(drawn)]; }, size = `${bw} by ${bh}`;
    let [drawn, at] = show({ arms: { row: 5, color: 'B' }, legs: { cols: [2, 9], color: 'B' } }, { armL: 'side', armR: 'side' });
    assert.deepEqual([places(drawn, '@arms')[1], places(drawn, '@legs')[0]], [[at('a')[1]], [at('l')[0], at('k')[0]]], size);
    // Block arms set in by two columns: right beside the columns 2 and 9.
    [drawn, at] = show({ arms: { style: 'block', row: 5, width: 1, length: 2, at: 2 }, legs: NONE }, { armL: 'side', armR: 'side' });
    assert.deepEqual(drawn.hand, { L: [at('l')[0] - 1, at('a')[1] + 1], R: [at('k')[0] + 1, at('a')[1] + 1] }, size);
    [drawn, at] = show({ legs: { ...legs(['cc']), splay: { hip: 11, reach: [-9, 9] } } });
    assert.ok(drawn.layers.map(l => l.limb).filter(Boolean).every(limb => limb.pivot[1] === at('s')[1] + 0.5), size);
    // A clock at three: the hour hand to the right, the minute hand up.
    try {
      Date.now = () => new Date(2026, 0, 1, 3).getTime();
      [drawn, at] = show({ legs: NONE, hands: { at: [6, 8], letter: 'z', hour: 3, minute: 4 } });
    } finally { Date.now = real; }
    const [cols, rows] = places(drawn, '@z');
    assert.deepEqual([cols[0], cols.at(-1), rows[0], rows.at(-1)], [at('u')[0], at('n')[0], at('v')[1], at('u')[1]], size);
    // A pack on its back, from row 2 to row 11, and what its skin adds at [3, 2].
    [drawn, at] = show({ legs: NONE, side: { art: body.art, eyes: [], back: { col: 3, rows: [2, 11] } } }, { view: 'side', pack: 'jetNew', flame: 0, extra: { side: [[3, 2, ['yy']]] } });
    const pack = drawn.px.filter(q => q[2] === '#B5BDC6' || q[2] === '#6B737C');
    assert.deepEqual([Math.max(...pack.map(q => q[0])) + 1, Math.min(...pack.map(q => q[1])), Math.max(...pack.map(q => q[1]))], [at('x')[0], at('x')[1], at('s')[1]], size);
    assert.deepEqual(spot(drawn)('y'), at('x'), size);
  }
});

test('rows and columns are left out or doubled in order, the ones it hangs from last', () => {
  const lines = rows => rows.map(row => [...row]);
  for (const art of [LAMP, FACE]) for (const list of [lines(art), [...art[0]].map((_, c) => art.map(row => row[c]))]) for (const m of [1, 2, ...sizes(list.length), 3 * list.length]) {
    const shown = pickLines(list, m);
    assert.equal(shown.length, m);
    assert.ok(shown.every((line, i) => !i || line >= shown[i - 1]));
    assert.equal(new Set(shown).size, Math.min(m, list.length));                          // none twice while another is left out
  }
  // Long runs first, then the empty rows nothing needs, then the ones between, then those needed, thin lines last.
  const art = lines(['AAA', 'AAA', 'AAA', 'AAA', '...', 'xyx', '...', '...', '...']), left = (m, deep) => pickLines(art, m, deep).join('');
  assert.deepEqual([9, 7, 6, 5, 4, 3, 2].map(m => left(m, 7).replace(/[0-3]+/, run => run.length)), ['445678', '245678', '24567', '2456', '256', '156', '15']);
  // Growing, the empty rows at the bottom stay as many as they are.
  for (const m of [10, 14, 30]) assert.equal(pickLines(art, m, 7).filter(r => r > 5).join(''), '678');
});

test('a size that is no whole number, or none at all, comes to an end too', { timeout: 5000 }, () => {
  const lines = ['a', 'b', 'c'].map(ch => [ch]);
  for (const m of [NaN, undefined]) assert.deepEqual(pickLines(lines, m), [0, 1, 2]);
  assert.equal(pickLines(lines, 4.5).length, 5);
  assert.equal(pickLines(lines, 1.5).length, 1);
});

test('a square named without the size of its drawing is one of the drawing it has', () => {
  const d = design({ art: ['ABC', 'DEF'], legs: NONE, fit: 'careful' }), pose = { bw: 3, bh: 2, leg: 0, face: 1 };
  for (const size of [undefined, null, [3, 2]]) assert.deepEqual(squareAt(d, pose, 0, [0, 0], size), squareAt(d, pose, 0, [0, 0]));
  assert.notDeepEqual(squareAt(d, pose, 0, [2, 1]), squareAt(d, pose, 0, [0, 0]));
});

test('a drawing of one row, of one column, or empty in the middle is resized with care too', () => {
  const E = '......', cases = [['ABBBBC'], ['A', 'B', 'B', 'B', 'C'], ['AAAAAA', E, E, E, E, 'CCCCCC'], ['A....C', 'A....C', 'A....C'], [E, E, E], ['A' + E, E + 'C']];
  for (const art of cases) for (const bw of [4, 5, 6, 7, 9, 12]) for (const bh of [2, 3, 4, 5, 6, 8, 9]) for (const breath of [false, true]) for (const view of ['front', 'side']) for (const style of ['none', 'pupil']) {
    const drawn = draw(design({ art, legs: NONE, fit: 'careful', eyes: { style, at: [[0, 0]] }, hanging: { parts: [{ at: [0, 0], art: ['tt', 'tt'] }] } }), { bw, bh, breath, view });
    assert.ok(drawn.px.every(q => Number.isFinite(q[0]) && Number.isFinite(q[1]) && q[1] < 0), `${art.join('/')} at ${bw} by ${bh}`);
    if (art[0].startsWith('A') && style === 'none' && !breath && bh > 2) assert.ok(['@A', '@C'].every(tag => art.some(row => row.includes(tag[1])) && places(drawn, tag)[0].length), `${art.join('/')} at ${bw} by ${bh}`);
  }
});

test('the frames of an idle animation are resized alike, so nothing jumps from one to the next', () => {
  // Wings that beat, one side at a time: alone, each frame would give up columns on its plain side.
  const beat = side => FACE.map((row, r) => (r > 7 && r < 11 ? [...row].map((ch, c) => ((side < 0 ? c < 5 : c > 6) ? 'uvwxyzuvwxyz'[(c + r) % 12] : ch)).join('') : row));
  const eyes = { style: 'notch', at: [[5, 5]] }, d = face({ art: beat(-1), eyes, variants: { flap: { art: beat(1), eyes: [[5, 5]] } }, cycle: { variants: ['', 'flap'], every: 100 } });
  for (const [bw, bh] of [[9, 12], [10, 13], [15, 9]]) {
    const at = [0, 100].map(now => places(buildCompanion(d, { bw, bh, leg: 0, legs: 'stand', armL: 'none', armR: 'none', face: 1, outfit: null }, now), 'E'));
    assert.deepEqual(at[0], at[1], `${bw} by ${bh}`);
  }
});

test('eyes drawn over the same picture elsewhere, or painted ones, keep their own pixels', () => {
  const art = Array(8).fill('BBBBBBBB'), eyes = (picture, at) => places(draw(design({ art: picture, legs: NONE, fit: 'careful', eyes: { style: 'bead', w: 2, h: 3, at } }), { bw: 11, bh: 10 }), 'E');
  for (const at of [[0, 0], [3, 3], [6, 5], [3, 0], [0, 0]]) assert.deepEqual(eyes(art, [at]), eyes([...art], [at]), `an eye at ${at}`);
  const noisy = ['abcdefgh', 'badcfehg', 'abcXefgh', 'badcfehg', 'abcdefgh'];
  const shown = more => places(draw(design({ art: noisy, legs: NONE, fit: 'careful', eyes: { style: 'none', at: [[3, 2]], ...more } }), { bw: 5, bh: 3 }), '@X')[0].length;
  assert.deepEqual([shown({}), shown({ closed: { X: 'c' } }), shown({ gaze: { left: { X: 'c' } } })], [0, 1, 1]);
});

test('what resizing with care remembers goes with the drawing', () => {
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc'), art = () => Array.from({ length: 48 }, () => 'B'.repeat(48)), refs = [];
  (() => { for (let i = 0; i < 1000; i++) { const own = LAMP.slice(); refs.push(new WeakRef(own)); draw(design({ art: own, legs: NONE, fit: 'careful' }), { bw: 10, bh: 20 }); } })();
  return new Promise(setImmediate).then(() => {
    gc();
    assert.ok(refs.filter(ref => ref.deref()).length <= 2, 'drawings that are gone are still kept');
    // The same drawing while its eyes are moved about, thousands of times.
    const one = art(), move = i => draw(design({ art: one, legs: NONE, fit: 'careful', eyes: { style: 'notch', at: [[i % 47, Math.floor(i / 47) % 47]] } }), { bw: 47, bh: 47 });
    for (let i = 0; i < 300; i++) move(i);
    gc(); const before = process.memoryUsage().heapUsed;
    for (let i = 300; i < 1300; i++) move(i);
    gc(); assert.ok(process.memoryUsage().heapUsed - before < 1e6, 'it grows with every place the eyes were');
  });
});

test('a drawing of 48 by 48 gets a new size in under 5 ms', () => {
  const times = Array.from({ length: 25 }, (_, i) => {
    const art = Array.from({ length: 48 }, (_, r) => Array.from({ length: 48 }, (_, c) => 'ABCDEF'[Math.floor((Math.sin(c / (2 + i % 5)) + Math.cos(r / 4) + 2) * 1.4)]).join(''));
    const d = design({ art, legs: NONE, fit: 'careful' }), from = performance.now();
    draw(d, { bw: 29 + i, bh: 72 - i });
    return performance.now() - from;
  }).sort((a, b) => a - b);
  assert.ok(times[12] < 5, `${times[12]} ms`);
});

// ---------- hanging parts ----------
// A lantern with three ribbons: a body of six rows and four empty ones for them.
const LANTERN = ['..RRRR..', 'RRRRRRRR', 'RRRRRRRR', 'RRRRRRRR', 'RRRRRRRR', 'gggggggg', ...Array(4).fill('........')];
const RIBBONS = [{ at: [0, 6], art: ['a', 'a', 'a'] }, { at: [3, 6], art: ['bb', 'bb', 'b.', 'b '] }, { at: [7, 6], art: ['c', 'c', 'c'] }];
const lantern = (more, hanging) => design({ art: LANTERN, legs: { style: 'none', length: 2 }, hanging: { parts: RIBBONS, ...hanging }, ...more });
const still = (d, pose, shape) => draw(d, { pace: 0, ...pose }, shape);
const hung = (d, pose = {}, now = 0, shape = 'normal') => buildCompanion(d, { armL: 'none', armR: 'none', legs: 'stand', outfit: null, face: 1, ...shapesOf(d)[shape], ...pose }, now).layers.map(l => l.limb).filter(l => l?.kind === 'hanging');
const spots = drawn => ['@a', '@b', '@c'].map(tag => places(drawn, tag));

test('parts hang straight down at pace 0, behind the body, and their empty pixels stay empty', () => {
  for (const fit of [undefined, 'careful']) {
    const drawn = still(lantern({ fit }));
    assert.deepEqual(spots(drawn), [[[-4], [-6, -5, -4]], [[-1, 0], [-6, -5, -4, -3]], [[3], [-6, -5, -4]]]);
    assert.equal(drawn.px.filter(q => q[2] === '@b').length, 6);
    assert.equal(drawn.px.some(q => /[. ]/.test(q[2])), false);
    // One that reaches up behind the body is covered by it.
    assert.deepEqual(row(still(lantern({ fit }, { parts: [{ at: [2, 4], art: ['t', 't', 't'] }] })), -8), Array(8).fill('@R'));
  }
});

test('they swing one after the other, as far and as often as the design says, slower with the pace', () => {
  const deg = limb => limb.angle * 180 / Math.PI, near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
  for (const [more, turn, every] of [[{}, 8, 2400], [{ turn: 20, every: 1000 }, 20, 1000]]) {
    const d = lantern({}, more);
    [0, 1, 2].forEach(i => {
      const widest = every * (1 / 4 + i / 3);
      near(deg(hung(d, {}, widest).find(l => l.px[0][2] === '@' + 'abc'[i])), turn);
      near(deg(hung(d, {}, widest + every / 2).find(l => l.px[0][2] === '@' + 'abc'[i])), -turn);
      near(deg(hung(d, { pace: 0.5 }, 2 * widest).find(l => l.px[0][2] === '@' + 'abc'[i])), turn);
    });
  }
  assert.equal(hung(lantern(), { pace: 0 }, 777).length, 0);                               // (straight down they're on the grid)
  const [first] = hung(lantern(), {}, 600);
  assert.deepEqual([first.pivot, first.ox, first.oy], [[-3.5, -6], -0.5, 0]);              // (it turns at the middle of its top edge)
});

test('squashed, lying or sitting a part keeps its length, goes along with its root and ends at the drawing\'s last row', () => {
  for (const fit of [undefined, 'careful']) for (const parts of [RIBBONS, [{ at: [3, 3], art: Array(7).fill('b') }]]) {
    const d = lantern({ fit }, { parts });
    for (const [shape, extra] of [['squash', {}], ['lie', {}], ['stretch', {}], ['tall', {}], ['normal', { sit: true }], ['normal', { bw: 11, bh: 7 }], ['normal', { bw: 5, bh: 13 }]]) {
      const drawn = still(d, extra, shape), low = Math.max(...places(drawn, '@g')[1]), [cols, rows] = places(drawn, '@b');
      assert.ok(rows.at(-1) <= drawn.bottom && cols[0] >= drawn.L0 && cols.at(-1) <= drawn.R0, `${shape} ${fit}`);
      if (parts === RIBBONS && fit) assert.deepEqual([rows[0], rows.length], [low + 1, 4], `${shape}: right below the body, whole`);
    }
  }
  // With too little room it's cut, whatever it is doing.
  assert.equal(places(still(lantern({ fit: 'careful' }, { parts: [{ at: [3, 2], art: Array(8).fill('b') }] }), { bw: 8, bh: 5, sit: true }), '@b')[1].at(-1), -1);
});

test('however wide a part is and however far it is to turn, it dips less than a pixel below the last row', () => {
  for (const w of [1, 2, 3, 5, 8, 16]) for (const turn of [8, 30, 80, -30, 400]) for (const long of [1, 4]) {
    const d = design({ art: [...Array(4).fill('B'.repeat(16)), ...Array(4).fill('.'.repeat(16))], legs: NONE, fit: 'careful', hanging: { turn, parts: [{ at: [0, 8 - long], art: Array(long).fill('a'.repeat(w)) }] } });
    let widest = 0;
    for (const shape of [{}, { bw: 4, bh: 2 }, { bw: 17, bh: 7 }, { bw: 9, bh: 5, sit: true }]) for (let now = 0; now < 2400; now += 50) for (const limb of hung(d, shape, now)) {
      const cos = Math.cos(limb.angle), sin = Math.abs(Math.sin(limb.angle)), bottom = draw(d, shape).bottom + 1;
      assert.ok(limb.pivot[1] + limb.n * cos + sin * limb.w / 2 - bottom < 1, `${w} wide, ${long} long, ${turn} degrees`);
      assert.ok(limb.w * sin <= 2 + 1e-9);
      widest = Math.max(widest, Math.abs(limb.angle));
    }
    // (One that may turn that far does.)
    if (Math.abs(turn) <= 90 && w * Math.sin(Math.abs(turn) * Math.PI / 180) <= 2) assert.ok(Math.abs(widest - Math.abs(turn) * Math.PI / 180) < 1e-6, `${w} wide, ${turn} degrees`);
  }
});

test('a part never leaves the drawing: what sticks out is left off', () => {
  const at = (c, r, art = ['bbb', 'bbb', 'bbb']) => places(still(lantern({}, { parts: [{ at: [c, r], art }] })), '@b');
  assert.deepEqual(at(-2, 7), [[-4], [-5, -4, -3]]);
  assert.deepEqual(at(7, 8), [[3], [-4, -3]]);
  assert.deepEqual(at(20, 7), [[], []]);
  assert.deepEqual(at(2, 30), [[], []]);
});

test('turned to the side it shows that side\'s own parts, an empty list too, or the front\'s, mirrored once', () => {
  const art = LANTERN.map(row => row.slice(0, 4) + row.slice(6)), side = { art, eyes: [] }, view = 'side', own = [{ at: [0, 6], art: ['s', 's'] }], other = [{ at: [1, 6], art: ['l'] }];
  const tags = (more, way) => [...all(still(lantern({ fit: 'careful', ...more }), { view, face: way }, 'side'))].filter(t => /[abcsl]/.test(t)).sort().join('');
  const cases = [[{ side }, '@a@b@c', '@a@b@c'], [{ side: { ...side, hanging: { parts: own } } }, '@s', '@s'], [{ side: { ...side, hanging: { parts: [] } } }, '', ''], [{}, '@a@b@c', '@a@b@c'],
    [{ side: { ...side, hanging: { parts: own }, left: { art } } }, '@s', '@a@b@c'], [{ side: { ...side, left: { art, hanging: { parts: other } } } }, '@a@b@c', '@l'],
    [{ side: { ...side, hanging: { parts: own }, left: { art, hanging: { parts: [] } } } }, '@s', '']];
  for (const [more, right, left] of cases) assert.deepEqual([tags(more, 1), tags(more, -1)], [right, left]);
  // The front's on a side drawing of another size: over in proportion, as wide as they are, inside it.
  const right = still(lantern({ side }), { view }, 'side'), left = still(lantern({ side }), { view, face: -1 }, 'side');
  assert.deepEqual(spots(right).map(([cols]) => cols), [[-3], [-1, 0], [2]]);
  assert.deepEqual(spots(left).map(([cols]) => cols), [[2], [-1, 0], [-3]]);
  const low = still(lantern({ side: { art: art.slice(0, 7), eyes: [] } }), { view }, 'side');
  assert.deepEqual(spots(low).map(([, rows]) => rows), [[-5, -4, -3], [-6, -5, -4, -3], [-5, -4, -3]]);
  // They turn the other way too.
  const turn = way => hung(lantern({ side }), { view, face: way }, 500, 'side').map(l => l.angle);
  assert.deepEqual(turn(-1), turn(1).map(a => -a));
});

test('they are colored by the palette and not dressed', () => {
  const plain = draw(lantern()), dressed = draw(lantern(), { outfit: { body: 'suit', head: 'none' } });
  const parts = drawn => drawn.layers.filter(l => l.limb).map(l => l.limb);
  assert.deepEqual(parts(dressed), parts(plain));
});

test('the room it asks for holds at their widest turn, and a picture of it shows them still', async () => {
  let turns = 0;
  const canvas = () => { const c = { width: 1, height: 1, addEventListener() {} }, ctx = new Proxy({ getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }), rotate: () => { turns++; } }, { get: (o, k) => (k in o ? o[k] : () => {}) }); return { ...c, getContext: () => ctx, setAttribute() {} }; };
  globalThis.document ??= { createElement: () => new BoundsCanvas() };
  globalThis.window ??= { devicePixelRatio: 1 };
  const { makeCompanion, heightOf, reachOf, drawCompanion, holdIdle } = await import('../engine/companion.js'), { env } = await import('../engine/core.js');
  const d = { id: 'lantern', name: 'Lantern', ...lantern({ palette: { R: '#CC3322', g: '#DDAA33', a: '#DDAA33', b: '#DDAA33', c: '#DDAA33' } }, { turn: 30, parts: [{ at: [0, 6], art: ['aa', 'aa', 'aa', 'aa'] }, { at: [7, 0], art: Array(10).fill('c') }, { at: [3, 6], art: ['b'] }] }) };
  const me = makeCompanion(d, 1);
  let side = 0, up = 0;
  for (let now = 0; now < 2400; now += 25) for (const limb of hung(d, {}, now)) for (const [x, y] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
    const cos = Math.cos(limb.angle), sin = Math.sin(limb.angle), X = x * limb.w / 2, Y = y * limb.n;
    side = Math.max(side, Math.abs(limb.pivot[0] + X * cos - Y * sin)); up = Math.max(up, -(limb.pivot[1] + X * sin + Y * cos));
  }
  assert.ok(side > 4 && side <= reachOf(me) && reachOf(me) < side + 1, `${side} of ${reachOf(me)}`);
  assert.ok(up <= heightOf(me, 1));
  // Drawn with a canvas that counts what is turned.
  const make = document.createElement, own = env.ctx, one = canvas();
  try {
    env.ctx = one.getContext('2d');
    drawCompanion(me, 700); assert.ok(turns > 0);
    turns = 0; holdIdle(true); drawCompanion(me, 700); holdIdle(false); assert.equal(turns, 0);
    document.createElement = canvas;
    const { sprite } = await import('../ui/portrait.js'), { drawPortrait } = await import('../ui/draw-portrait.js');
    sprite(d, me.look); drawPortrait(Object.assign(one, { width: 90, height: 90 }), me); assert.equal(turns, 0);
  } finally { document.createElement = make; env.ctx = own; }
});

// ---------- what stays level ----------
// A little bowl: a neck (n), and under it water (w) over gravel (g).
const BOWL = { art: ['.nn.', 'wwww', 'wwww', 'wwww', 'gggg'], legs: NONE, level: { at: [2, 3], turns: ['n'] } };

test('what stays level is a layer of its own; the letters that turn and a hat are not in it', () => {
  const d = { ...design({ ...BOWL, side: { art: ['.nn.', 'wwwg', 'wwww', 'wwww', 'gggg'], eyes: [] } }) };
  for (const [pose, first] of [[{}, '@w'], [{ view: 'side' }, '@w'], [{ view: 'side', face: -1 }, '@g']]) {
    const drawn = draw(d, { ...pose, outfit: { body: 'none', head: 'tophat' } }, pose.view ? 'side' : 'normal'), level = drawn.layers.filter(l => l.level);
    assert.equal(level.length, 1);
    assert.deepEqual([level[0].level, drawn.level].map(q => q.map(v => v + 0)), [[0, -2], [0, -2]]);
    assert.deepEqual([...new Set(level[0].px.map(q => q[2]))].sort(), ['@g', '@w']);
    assert.equal(level[0].px.length, 16);
    assert.equal(level[0].px.find(([c, r]) => c === -2 && r === -4)[2], first, 'mirrored with the rest');
  }
  assert.ok(draw(design({ art: BOWL.art, legs: NONE })).layers.every(l => !l.level), 'nobody else has one');
});

test('however it is turned the water stays level, round the point it turns about', async () => {
  const { drawCompanion, made } = await onScreen(), { env } = await import('../engine/core.js'), keep = env.ctx;
  const drawnAt = more => {                                 // what is painted straight onto the screen: only what stays level, once it's turned
    const list = [], ctx = new BoundsCanvas().getContext('2d'), fill = ctx.fillRect;
    env.ctx = new Proxy(ctx, { get: (o, k) => (k === 'fillRect' ? (...box) => { list.push([o.fillStyle, ...box].join()); fill.apply(o, box); } : typeof o[k] === 'function' ? o[k].bind(o) : o[k]), set: (o, k, v) => { o[k] = v; return true; } });
    drawCompanion(made({ body: { ...design(BOWL).body, palette: { n: '#FFFFFF', w: '#3399EE', g: '#CC8844' } } }, { x: 50, y: 60, ...more }), 0);
    return list.sort();
  };
  try {
    const still = drawnAt({}).filter(q => !q.startsWith('#FFFFFF'));
    assert.equal(still.length, 16);
    for (const rot of [0.3, Math.PI / 2, Math.PI, -2]) assert.deepEqual(drawnAt({ rot, rotAround: 'center' }), still, `turned by ${rot}`);
    // Round its feet its middle goes along (two pixels up from there, turned a quarter: two pixels to the right).
    assert.deepEqual(drawnAt({ rot: Math.PI / 2 }), still.map(q => { const [c, x, y, w, h] = q.split(','); return [c, +x + 2, +y + 2, w, h].join(); }).sort());
  } finally { env.ctx = keep; }
});
