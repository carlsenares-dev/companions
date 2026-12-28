// Single squares somebody colored on the companion of a player skin: that the paint goes with the pixels through the import
// (maker/plans/player.js), the drawing (engine/rig.js), the shared skins (engine/skins.js) and its own moves, and what its
// file may say of it (engine/made-file.js). node --test tools/player-paint.test.mjs
// PAINT_CHANGES=20000 tries so many wrong files by chance (long).
import { ability, loadAbilities, makeStage } from './lib/pretend-stage.mjs';   // (first: it sets up a page without a browser)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { log } from './lib/painted-log.mjs';
import { ANIMATION } from './lib/own-files.mjs';
import { coat } from '../engine/abilities/paintover.js';
import { PAINT_LETTERS } from '../engine/design-check.js';
import { drawingOf, limbDrawings } from '../engine/drawings.js';
import { checkPlayer, readMade, writeMade } from '../engine/made-file.js';
import { mainColors } from '../engine/maincolors.js';
import { applyPlan } from '../engine/plans.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { evilLook, lookFor, skinsFor } from '../engine/skins.js';
import { sleep } from '../engine/acts.js';
import { walkOn } from '../engine/travel.js';
import { build } from '../maker/plans/player.js';
import { encodePng, normalize, openSkin, readSkin, reopenSkin } from '../maker/skin/index.js';
import { randomFrom } from '../preview/gallery/random.js';
import { testDesign } from './skin/test-design.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const ID = 'my-000000000001', PAINT = '#ff5fa2', OTHER = '#336699', LETTER = 'Q', SKINS = Object.keys(TEST_SKINS), CHANGES = Number(process.env.PAINT_CHANGES ?? 2000);
const copy = value => JSON.parse(JSON.stringify(value)), named = design => ({ id: ID, name: 'Mia', group: 'Yours', ...design });
const partsOf = (skin, choices) => readSkin(normalize(TEST_SKINS[skin].draw()), choices);
const CHOICES = [{}, { arms: 'wide' }, { arms: 'slim' }, { eyes: 'none' }, { eyes: { c: 1, r: 4, w: 2, h: 2 }, arms: 'slim' }, { eyes: { c: 0, r: 5, w: 1, h: 1 } }];
// Every part of every view but the face, which is the head's front once more.
const VIEWS = { front: ['head', 'body', 'armL', 'armR', 'legL', 'legR'], right: ['head', 'body', 'arm', 'leg'], left: ['head', 'body', 'arm', 'leg'] };
const PLACES = Object.entries(VIEWS).flatMap(([view, parts]) => parts.map(part => [view, part]));
// Paint for all of them: letter(view, part, row, column) gives a letter or ".".
const paintedBy = (parts, letter, views = Object.keys(VIEWS)) => Object.fromEntries(views.map(view => [view, Object.fromEntries(VIEWS[view].map(part => [part, parts[view][part].map((row, r) => row.map((_, c) => letter(view, part, r, c)).join(''))]))]));
const THIRTEENTH = parts => { let n = 0; const seen = new Map(); for (const [view, part] of PLACES) parts[view][part].forEach((row, r) => row.forEach((_, c) => seen.set(`${view}.${part}.${r}.${c}`, n++ % 13 === 0))); return (...at) => (seen.get(at.join('.')) ? 'a' : '.'); };
const painted = (skin, choices = {}, more = {}) => { const parts = partsOf(skin, choices); return named(build(parts, { painted: paintedBy(parts, THIRTEENTH(parts)), colors: { a: PAINT }, ...more }).design); };
// Every drawing of a body: [key, rows].
const drawings = body => [['front', body.art], ...Object.entries(body.sized).map(([size, { art }]) => [`front@${size}`, art]), ['side', body.side.art], ...(body.side.left ? [['left', body.side.left.art]] : []), ...limbDrawings(body)];
// (SOME: with the three letters the examples below paint with first.)
const INKS = PAINT_LETTERS, SOME = 'akb' + PAINT_LETTERS.slice(0, 26) + '0123456789', colorsOf = letters => Object.fromEntries([...letters].map(ch => [ch, PAINT]));
const withoutInk = ({ body: { ink, ...body }, ...design }) => ({ ...design, body });

// ---------- from the picture into the drawings ----------
// Which pixel of the skin each square of each drawing is from: { key: rows of "view.part.row.column" }. (The front's parts,
// then the sides' are painted in letters that say which part and row, then in letters that say which part and column: what
// comes out where says it.)
const found = new Map();
function origins(skin, choices) {
  const name = JSON.stringify([skin, choices]), parts = partsOf(skin, choices), out = {};
  if (found.has(name)) return found.get(name);
  for (const views of [['front'], ['right', 'left']]) {
    const [rows, cols] = [r => r, (r, c) => c].map(line => {
      const says = [], letter = (view, part, r, c) => { const what = [view, part, line(r, c)].join('.'); if (!says.includes(what)) says.push(what); return INKS[says.indexOf(what)]; };
      const { body } = build(parts, { painted: { left: {}, ...paintedBy(parts, letter, views) }, colors: colorsOf(INKS) }).design;
      assert.ok(says.length <= INKS.length);
      return { body, at: (key, r, c) => says[INKS.indexOf(body.ink.drawings[key]?.[r][c] ?? '.')] };
    });
    for (const [key, art] of drawings(rows.body)) {
      out[key] ??= art.map(row => [...row].map(ch => (ch === '.' ? null : [])));
      out[key].forEach((row, r) => row.forEach((list, c) => { const one = rows.at(key, r, c); if (one) list.push(`${one}.${cols.at(key, r, c).split('.')[2]}`); else assert.equal(cols.at(key, r, c), undefined); }));
    }
  }
  const all = Object.fromEntries(Object.entries(out).map(([key, rows]) => [key, rows.map((row, r) => row.map((list, c) => { if (!list) return null; assert.equal(list.length, 1, `${name}: ${key} ${r} ${c}: ${list}`); return list[0]; }))]));
  found.set(name, all);
  return all;
}

test('every square of every drawing is one pixel of the skin, in the place it belongs, and has that one\'s color', () => {
  for (const skin of SKINS) for (const choices of CHOICES) {
    const parts = partsOf(skin, choices), { design, notes } = build(parts, { colors: { a: PAINT }, painted: { left: {}, front: { head: ['aaaaaaaa', ...Array(7).fill('........')] } } }), { body } = design, from = origins(skin, choices), what = `${skin} ${JSON.stringify(choices)}`;
    const eyes = new Set(Object.keys(body.eyes.closed ?? {})), one = key => from[key], ownLeft = !!build(parts).design.body.side.left;
    const is = (key, expected) => assert.deepEqual(one(key), drawingOf(body, key).map((row, r) => [...row].map((ch, c) => (ch === '.' ? null : expected(r, c, ch)))), `${what}: ${key}`);
    is('front', (r, c) => (r < 8 ? `front.head.${r}.${c}` : `front.body.${r - 8}.${c}`));
    is('arm', (r, c) => `front.armR.${r}.${1 - c}`);          // (drawn mirrored on the left)
    is('armR', (r, c) => `front.armL.${r}.${c}`);
    is('leg.0', (r, c) => `front.legR.${r}.${c}`); is('leg.1', (r, c) => `front.legL.${r}.${c}`);
    for (const [view, side, arm, leg] of [['right', 'side', 'armSide', 'legSide'], ['left', 'left', 'leftArm', 'leftLeg']]) {
      is(arm, (r, c) => `${view}.arm.${r}.${c}`); is(leg, (r, c) => `${view}.leg.${r}.${c}`);
      const got = one(side), front = c => (view === 'left' ? 7 - c : c), at = notes.patch, row = r => at && r >= at.r && r < at.r + at.h;
      let ofFace = 0;
      is(side, (r, c, ch) => {
        if (r >= 8) return `${view}.body.${r - 8}.${c - 2}`;
        if (c < 6 || got[r][c].startsWith(view)) { assert.ok(!eyes.has(ch), `${what}: an eye that isn't one`); return `${view}.head.${r}.${c}`; }
        ofFace++;
        // Either the two columns of the front that take the side's place, or one pixel of the eye, its darkest.
        const x = Number(got[r][c].split('.')[3]), hood = got[0][6].startsWith('front');
        assert.ok(hood ? x === front(c - 5) : row(r) && c === 6 && front(x) >= at.c && front(x) < at.c + at.w, `${what}: ${side} ${r} ${c} from ${got[r][c]}`);
        return `front.head.${r}.${x}`;
      });
      assert.ok([0, 16, at?.h].includes(ofFace), `${what}: ${ofFace} of the face`);
      assert.equal(ofFace > 0, !!at, what);
    }
    // Around its head: the pixel beside it.
    const around = (word, list, head) => (list ?? []).forEach(([x, y], i) => is(`${word}.${i}`, (r, c) => { const col = Math.min(7, Math.max(0, x + c)), row = Math.max(0, y + r); return head(row, col); }));
    around('behind', body.behind, (r, c) => `front.head.${r}.${c}`);
    around('sideBehind', body.side.behind, (r, c) => `right.head.${r}.${c}`); around('leftBehind', body.side.left.behind, (r, c) => `left.head.${r}.${c}`);
    // For a size: whole rows and columns of the front, and the letters are of the very same ones.
    const front = one('front');
    for (const size of Object.keys(body.sized)) {
      const rows = one(`front@${size}`), art = body.sized[size].art, picks = rows.map(row => front.findIndex(one => one.includes(row[0]))), cols = rows[0].map(at => front[picks[0]].indexOf(at));
      assert.deepEqual(rows, picks.map(r => cols.map(c => front[r][c])), `${what}: ${size}`);
      assert.deepEqual(art, picks.map(r => cols.map(c => body.art[r][c]).join('')), `${what}: ${size}`);
    }
    // (Where none of its colors was put together with another one, a square's own says which pixel it's from.) Its left side is
    // the right one copied when it isn't drawn by itself: then only its paint is of the left.
    if (notes.kept !== notes.colors) continue;
    for (const [key, art] of drawings(body)) art.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.' || (/^left/.test(key) && !ownLeft)) return;
      const [view, part, y, x] = one(key)[r][c].split('.');
      assert.equal(body.palette[ch], parts[view][part][y][x].color, `${what}: ${key} ${r} ${c}`);
    }));
  }
});

test('with every 13th square of every part painted, exactly the squares from those are painted, and the body stays as it is', () => {
  for (const skin of SKINS) for (const choices of CHOICES) {
    const parts = partsOf(skin, choices), is = THIRTEENTH(parts), design = painted(skin, choices), { body } = design, from = origins(skin, choices), plain = build(parts).design.body;
    let some = 0;
    for (const [key, art] of drawings(body)) {
      const grid = body.ink.drawings[key] ?? art.map(row => '.'.repeat(row.length)), expected = from[key].map(row => row.map(one => (one ? is(...one.split('.')) : '.')).join(''));
      assert.deepEqual(grid, expected, `${skin} ${JSON.stringify(choices)} ${key}`);
      some += grid.join('').split('a').length - 1;
    }
    assert.ok(some > 30, `${skin}: ${some} painted`);
    const { left, ...side } = body.side, rest = { ...withoutInk(design).body, side: plain.side.left ? body.side : side };
    assert.equal(JSON.stringify(rest), JSON.stringify(plain), skin);
    if (!plain.side.left) assert.deepEqual(left, { art: body.side.art, ...(body.side.behind && { behind: body.side.behind }), arm: body.arms.sideArt, leg: body.legs.sideArt });
    assert.deepEqual(checkPlayer(design), design, skin);
  }
});

test('its left side: drawn by itself, copied where it is painted, or the right one mirrored with its paint', () => {
  const all = (skin, views) => { const parts = partsOf(skin); return build(parts, { painted: paintedBy(parts, () => 'a', views), colors: { a: PAINT } }).design.body; }, lefts = ({ ink }) => Object.keys(ink.drawings).filter(key => key.startsWith('left'));
  assert.ok(build(partsOf('gardener')).design.body.side.left && !build(partsOf('courier')).design.body.side.left);
  // Its own left side, not painted: no paint there, but on what it has of the face.
  assert.deepEqual(lefts(all('gardener', ['right'])), []);
  assert.deepEqual(lefts(all('gardener', ['left'])), ['left', 'leftArm', 'leftLeg']);
  // None of its own: nothing is copied for the right side's paint, and it shows mirrored.
  const right = all('courier', ['right']), design = applyPlan(named({ plan: 'player', body: right }));
  assert.equal(right.side.left, undefined);
  assert.deepEqual(lefts(right), []);
  const seen = face => posed(design, { view: 'side', face }).px.filter(q => q[3] === 'a').length;
  assert.ok(seen(1) > 30); assert.equal(seen(1), seen(-1));
  // The left alone painted: the right one stays bare.
  const left = all('courier', ['left']);
  assert.ok(left.side.left && lefts(left).length >= 3 && !Object.keys(left.ink.drawings).some(key => /side/i.test(key)));
});

test('nothing painted: no paint in it, and the same design to the byte as before there was any', () => {
  // (What the import made of the six test skins, with wide, slim and either arms, when it didn't know paint yet. When it is
  // meant to draw something else, these change.)
  const BEFORE = { gardener: '1bf446a21955b202', keeper: '2f825bc226391eef', courier: '6cff730c99cec172', soot: 'f7ed1e0c7fc171bd', reefling: '6880888686dec465', knight: '075776735c29d1af' };
  const nothing = [undefined, {}, { painted: {} }, { colors: { a: PAINT }, follows: { a: { part: 'arm', color: '#000000' } } }, { colors: { a: PAINT }, painted: { front: {}, left: { head: Array(8).fill('........') } } }, { painted: { front: { head: Array(8).fill('aaaaaaaa') } } }];
  for (const skin of SKINS) for (const more of nothing) {
    const hash = createHash('sha256');
    for (const arms of ['auto', 'wide', 'slim']) hash.update(JSON.stringify(build(partsOf(skin, { arms }), more).design));
    assert.equal(hash.digest('hex').slice(0, 16), BEFORE[skin], `${skin} ${JSON.stringify(more)}`);
  }
});

// ---------- drawn ----------
// It in a pose. (Its shape: standing, or one it's stretched to.)
function posed(design, { shape = 'normal', ...more } = {}, now = 0) {
  const view = more.view ?? 'front';
  return buildCompanion(design, { armL: 'side', armR: 'side', legs: 'stand', eyes: 'center', outfit: { body: 'none', head: 'none' }, view, face: 1, ...shapesOf(design)[view === 'side' ? 'side' : shape], ...more }, now);
}
const ARMS = ['side', 'hold', 'up', 'crossed'];             // each a right angle on from the one before
const POSES = [...['normal', 'squash', 'stretch', 'lie'].map(shape => ({ shape })), ...ARMS.map(armL => ({ armL, armR: armL })), { armL: 'up', armR: 'hold' }, { legs: 'walk', stride: 0.4 }, { face: -1 },
  ...[1, -1].flatMap(face => [{ view: 'side', face }, ...ARMS.map(armL => ({ view: 'side', face, armL, armR: armL })), { view: 'side', face, legs: 'walk', stride: 0.7 }])];
// The same with a letter of its own where it's painted: how a drawing colors a single square without paint.
function lettered(design) {
  const next = copy(design), { ink } = next.body;
  delete next.body.ink;
  next.body.palette[LETTER] = ink.colors.a;
  for (const [key, grid] of Object.entries(ink.drawings)) { const rows = drawingOf(next.body, key); rows.splice(0, rows.length, ...rows.map((row, r) => [...row].map((ch, c) => (grid[r][c] === '.' ? ch : LETTER)).join(''))); }
  return next;
}

test('in each view, with its arms at each right angle and in each size, exactly the painted squares show paint', () => {
  for (const skin of SKINS) for (const choices of CHOICES.slice(0, 5)) {
    const design = applyPlan(painted(skin, choices)), other = lettered(design);
    for (const more of POSES) {
      const what = `${skin} ${JSON.stringify([choices, more])}`, [a, b] = [design, other].map(d => posed(d, more)), of = rig => rig.layers.flatMap(l => l.px ?? l.limb.px);
      assert.equal(of(a).length, of(b).length, what);
      const wrong = of(a).findIndex(([c, r, tag, ink], i) => { const [c1, r1, tag1] = of(b)[i], is = tag1.endsWith(LETTER); return c !== c1 || r !== r1 || (ink === 'a') !== is || (!is && tag !== tag1); });
      assert.equal(wrong, -1, `${what}: ${of(a)[wrong]}, not ${of(b)[wrong]}`);
      assert.ok(of(a).some(q => q[3] === 'a'), what);
    }
  }
});

test('a shut eye and one that looks to a side show no paint, and open again they do', () => {
  const parts = partsOf('courier'), design = applyPlan(named(build(parts, { painted: paintedBy(parts, () => 'a'), colors: { a: PAINT } }).design)), look = lookFor(design), { closed, gaze } = design.body.eyes;
  const bare = more => posed(design, more).px.filter(q => q[3] !== 'a' && q[2] !== 'E').map(([, , tag]) => tag.slice(1)).sort();
  assert.ok(gaze && Object.keys(closed).length > 4);
  assert.deepEqual(bare({}), []);
  const inFront = [...design.body.art.join('')].filter(ch => ch in closed);
  assert.deepEqual(bare({ eyes: 'closed' }), inFront.map(ch => closed[ch]).sort());
  assert.deepEqual(bare({ blink: true }), bare({ eyes: 'closed' }));
  assert.deepEqual(bare({ eyes: 'left' }), inFront.filter(ch => ch in gaze.left).map(ch => gaze.left[ch]).sort());
  for (const face of [1, -1]) { assert.deepEqual(bare({ view: 'side', face }), []); assert.equal(bare({ view: 'side', face, eyes: 'closed' }).length, [...design.body.side.art.join('')].filter(ch => ch in closed).length); }
  for (const [c, r, tag, ink] of posed(design, { eyes: 'closed' }).px) if (ink !== 'a') assert.equal(look.color(tag, c, r, 0, ink), design.body.palette[tag.slice(1)]);
});

// ---------- the skins ----------
// Its sleeves, painted, with a color that goes along with that of the jacket.
const sleeves = (skin, follows) => { const parts = partsOf(skin); return applyPlan(named(build(parts, { painted: { front: { armR: ['aa', 'aa', 'bb', '..', '..'], armL: ['aa', 'aa', 'bb', '..', '..'] } }, colors: { a: PAINT, b: OTHER }, follows }).design)); };

test('in every skin a painted sleeve that goes along with one of its colors has the color that one has there', () => {
  for (const skin of SKINS) {
    // The color of its shoe on its arm would be none; the jacket's is there on every arm, above its hand.
    const jacket = partsOf(skin).front.armR[0][0].color, design = sleeves(skin, { a: { part: 'arm', color: jacket } }), { ink } = design.body, moved = new Set();
    assert.deepEqual(Object.keys(ink.follows), ['a'], skin);
    assert.equal(ink.follows.a, design.body.arms.art[0][1], skin);
    const px = posed(design, { armL: 'hold', armR: 'side' }).px.filter(q => 'ab'.includes(q[3] ?? '-'));
    assert.deepEqual([px.filter(q => q[3] === 'a').length, px.filter(q => q[3] === 'b').length], [8, 4]);
    for (const worn of skinsFor(design)) for (const now of [0, 700, 1900]) for (const [c, r, tag, paint] of px) {
      const look = lookFor(design, worn), is = look.color(tag, c, r, now, paint), under = look.color(tag, c, r, now, '.');
      if (worn === 'original') assert.equal(is, { a: PAINT, b: OTHER }[paint]);
      else assert.equal(is, paint === 'b' ? under : look.color('@' + ink.follows.a, c, r, now, '.'), `${skin} in ${worn} at ${now}`);
      if (worn !== 'original') moved.add(is);
    }
    assert.ok(moved.size > 10, `${skin}: ${moved.size} colors`);
  }
  // On a square that is something else underneath, it shows: a glove that goes along with the jacket.
  const parts = partsOf('gardener'), jacket = parts.front.armR[0][0].color, glove = applyPlan(named(build(parts, { painted: { front: { armR: ['..', '..', '..', '..', 'ab'] } }, colors: { a: PAINT, b: OTHER }, follows: { a: { part: 'arm', color: jacket.toLowerCase() } } }).design));
  const look = lookFor(glove, 'gold'), at = ink => posed(glove).px.find(q => q[3] === ink), [a, b] = [at('a'), at('b')], color = ([c, r, tag, ink]) => look.color(tag, c, r, 1300, ink);
  assert.equal(color(b), glove.body.palette[b[2].slice(1)], 'without: the hand under it');
  assert.equal(color(a), look.color('@' + glove.body.main, a[0], a[1], 1300, '.'));
  assert.notEqual(color(a), color(b));
});

test('a color goes along with that of the clothes before that of the skin, with none of an eye, and with none that isn\'t there', () => {
  const follows = (skin, part, color, choices) => { const parts = partsOf(skin, choices), { body } = build(parts, { painted: { front: { head: ['a.......', ...Array(7).fill('........')] } }, colors: { a: PAINT }, follows: { a: { part, color } } }).design; return body.ink.follows.a && [body.ink.follows.a, body]; };
  const parts = partsOf('courier'), { patch } = parts.eyes, iris = parts.front.head[patch.r].slice(patch.c, patch.c + patch.w).map(p => p.color);
  for (const color of iris) {
    const got = follows('courier', 'head', color);
    assert.ok(!got || !(got[0] in got[1].eyes.closed), 'an eye\'s');
  }
  assert.equal(follows('courier', 'leg', '#123456'), undefined);
  const [letter, body] = follows('courier', 'body', parts.front.body[2][0].color);
  assert.ok(body.art.slice(8).join('').includes(letter) && body.paint.includes(letter));
  const [onArm, again] = follows('courier', 'arm', parts.front.armR[0][0].color);
  assert.ok([...again.arms.art, ...again.arms.artR].join('').includes(onArm));
});

test('evil eyes glow over paint, and under a coat a painted square looks as it does in that skin', async () => {
  const parts = partsOf('courier'), jacket = parts.front.armR[0][0].color, design = applyPlan(named(build(parts, { painted: paintedBy(parts, () => 'a'), colors: { a: PAINT }, follows: { a: { part: 'arm', color: jacket } } }).design));
  const evil = evilLook(design, lookFor(design)), eyes = new Set(Object.keys(design.body.eyes.closed)), seen = { eyes: 0, others: 0 };
  for (const [c, r, tag, ink] of posed(design).px) {
    const isEye = eyes.has(tag.slice(1)), color = evil.color(tag, c, r, 0, ink);
    seen[isEye ? 'eyes' : 'others']++;
    if (isEye) assert.notEqual(color, PAINT); else assert.equal(color, PAINT);
  }
  assert.ok(seen.eyes && seen.others);
  const stage = makeStage({});
  try {
    const me = stage.add(design, 'floor', 100, { skin: 'original' });
    coat(me, 'gold', 60000).progress = 1.5;
    const gold = lookFor(design, 'gold');
    for (const [c, r, tag, ink] of posed(design).px) assert.equal(me.look.color(tag, c, r, 0, ink), gold.color('@' + design.body.ink.follows.a, c, r, 0, '.'));
  } finally { stage.done(); }
});

// ---------- its moves ----------
let start = 1e9;
async function played(design, move, block, friend = null) {
  const stage = makeStage({ seed: move, start, fps: 20, windows: [{ id: 'w', x1: 20, x2: 140, rise: 40 }] }), frames = [];
  try {
    const me = stage.add(design, ...(move === 'playerbalcony' ? ['w', 110] : ['floor', 210]), { skin: 'original', block }),   // (that one needs an edge that ends)
      other = friend && stage.add(friend, 'floor', 240), of = ability(move), to = name => ({ ledge: stage.ledge(name), dx: 60 * stage.s, rest: 'stand' });
    stage.run(me, { walk: async g => { await walkOn(me.anchor.ledge, me.x + 60, g); await walkOn(me.anchor.ledge, me.x - 60, g); }, sleep: g => { const until = stage.now() + 9000; return sleep(g, () => stage.now() > until, { minMs: 0 }); } }[move]
      || (of.idle ? g => of.idle(g) : async g => { await of.travel(to('w'), g); me.anchor = to('w'); await of.travel(to('floor'), g); }));
    log.list = [];
    await stage.play(20000, () => { frames.push(log.list); log.list = []; return !me.busy && !other?.busy; });
    if (stage.errors.length) throw stage.errors[0];
  } finally { log.list = null; stage.done(); }
  return frames;
}
test('its own moves show the paint, also where they take it apart or build with its colors', async () => {
  // (Not an eye: shut, one that has a letter of its own instead wouldn't shut. In a dull color: a bright letter would be the
  // one it builds with, and paint is no letter.)
  const DULL = '#77736f';
  const parts = partsOf('knight'), { patch } = parts.eyes, spot = THIRTEENTH(parts), eye = (part, r) => part === 'head' && r >= patch.r && r < patch.r + patch.h;
  const design = applyPlan(named(build(parts, { painted: paintedBy(parts, (view, part, r, c) => (eye(part, r) ? '.' : spot(view, part, r, c))), colors: { a: DULL } }).design)), other = lettered(design), { idle, travel } = design.moves;
  assert.deepEqual(mainColors(design), mainColors(other));
  const friend = testDesign('gardener'), together = ['playerbed', 'playerhide', 'playerpillows', 'playerrace'];
  await loadAbilities({ [ID]: design, [friend.id]: friend });
  for (const move of ['walk', 'sleep', ...idle, ...travel]) {
    start += 1e7;
    const [a, b] = [await played(design, move, 'own', together.includes(move) ? friend : null), await played(other, move, 'own', together.includes(move) ? friend : null)];
    assert.equal(a.length, b.length, `${move} takes another time`);
    assert.ok(a.length > 20, `${move} isn't played: ${a.length} frames`);
    assert.equal(a.findIndex((frame, i) => frame.join() !== b[i].join()), -1, `${move}: the first frame that shows it differently`);
    assert.ok(a.some(frame => frame.some(q => q.startsWith(DULL))), `${move} never shows it`);
  }
});

test('an eye keeps its paint from the left when both eyes are drawn the same way round', () => {
  const parts = partsOf('keeper'), { c, r } = parts.eyes.patch, row = parts.front.head[r];
  [row[7 - c], row[6 - c]] = [row[6 - c], row[7 - c]];                         // white and iris, twice, not mirrored
  const eyeOf = column => {
    const head = parts.front.head.map((line, y) => line.map((_, x) => (y === r && x === column ? 'a' : '.')).join(''));
    const { ink } = build(parts, { painted: { front: { head }, left: {} }, colors: { a: PAINT } }).design.body;   // (left: its left side is drawn by itself)
    return ['side', 'left'].map(view => ink.drawings[view]?.[r][6] ?? '.').join('');
  };
  assert.deepEqual([c + 1, 7 - c, 6 - c, c].map(eyeOf), ['a.', '.a', '..', '..']);
});

// ---------- what is kept ----------
const PLAY = (n, more = {}) => ({ ...copy(ANIMATION.play), id: `my-${String(n).padStart(12, '0')}`, ...more });
async function kept(skin = 'courier', more = {}) {
  const parts = partsOf(skin), choices = { painted: paintedBy(parts, THIRTEENTH(parts)), colors: { a: PAINT, k: OTHER, b: '#ffe08a' }, follows: { a: { part: 'arm', color: parts.front.armR[0][0].color } }, plays: [PLAY(2)], picks: { attack: PLAY(2).id, idle: [PLAY(2).id, PLAY(3).id] }, ...more };
  const { design, source } = await openSkin(await encodePng(TEST_SKINS[skin].draw()), choices);
  return { made: { design: named(design), source }, choices };
}

test('what no file can keep is left out when a skin is opened, and what is made and kept is read back whole', async () => {
  const parts = partsOf('courier'), bytes = await encodePng(normalize(TEST_SKINS.courier.draw())), many = colorsOf(INKS.slice(0, 40));
  const head = parts.front.head.map(row => row.map(() => INKS[0]).join('')), holes = Object.assign(Array(8), { 0: head[0] });
  const colors = { ...many, '.': PAINT, [INKS[1]]: '#ff5fa280' }, follows = { [INKS[0]]: { part: 'tail', color: OTHER }, [INKS[2]]: null };
  for (const more of [{ colors, follows, painted: { front: { head, body: holes } }, plays: [null, {}], picks: { walk: 'walk' } }, { colors: null, follows: null, painted: null, plays: null, picks: null }, { painted: { front: { head } } }]) {
    const { design, source } = await openSkin(bytes, more), got = readMade(writeMade({ design: named(design), source }), { source: true });
    assert.ok(!got.problem && !got.locked);
    assert.deepEqual([got.source, got.design], [source, named(design)]);
  }
});

test('all five are in the source, the file gives them back as they were, and set anew the paint stays', async () => {
  for (const skin of SKINS) {
    const { made, choices } = await kept(skin), text = writeMade(made), back = readMade(text, { id: ID, source: true });
    assert.deepEqual(Object.keys(made.source).slice(5).sort(), Object.keys(choices).sort());
    assert.deepEqual(back, made, skin);
    assert.equal(writeMade(back), text);
    assert.equal(back.source.by, 1);
    const again = await reopenSkin(back.source);
    assert.deepEqual([named(again.design), again.source], [made.design, made.source]);
    for (const set of CHOICES.slice(1)) {
      const next = await reopenSkin(back.source, set), direct = build(partsOf(skin, { eyes: back.source.eyes, ...set }), choices).design;
      for (const field of Object.keys(choices)) assert.deepEqual(next.source[field], choices[field]);
      assert.deepEqual(next.design, direct, `${skin} ${JSON.stringify(set)}`);
      assert.ok(Object.keys(next.design.body.ink.drawings).length > 8);
    }
    // Without its source it's the same companion.
    assert.deepEqual(readMade(writeMade({ design: made.design })), { design: made.design, source: null });
  }
  // A skin nobody added anything to has none of them, as before.
  const { source } = await openSkin(await encodePng(TEST_SKINS.courier.draw()));
  assert.deepEqual(Object.keys(source), ['plan', 'by', 'skin', 'eyes', 'arms']);
});

test('the file of the first version opens as it did', async () => {
  const text = await readFile(new URL('skin/saved-1.json', import.meta.url), 'utf8'), made = readMade(text, { id: 'my-courier00001', source: true });
  assert.deepEqual([made.problem, made.locked, made.design.body.ink], [undefined, undefined, undefined]);
  assert.deepEqual(Object.keys(made.source), ['plan', 'by', 'skin', 'eyes', 'arms']);
  assert.equal(writeMade(made), text);
});

// What comes out of a source with something changed, and whether its file is left as it is.
async function sourceWith(change) {
  const { made } = await kept(), file = JSON.parse(writeMade(made));
  const changed = change(file.source) ?? file.source, got = readMade(JSON.stringify({ ...file, source: changed }), { id: ID, source: true });
  assert.deepEqual(got.design, made.design, 'the companion runs whatever its source says');
  return { source: got.source, locked: !!got.locked, was: made.source };
}
const extra = (json, name) => JSON.parse(JSON.stringify(json).replace(/^\{/, `{"${name}":${JSON.stringify(Object.values(json)[0] ?? 1)},`));

test('each of the five can be missing, and what can\'t be right in one is left out alone', async () => {
  const FIVE = ['colors', 'follows', 'painted', 'plays', 'picks'];
  for (const field of FIVE) {
    const missing = await sourceWith(s => { delete s[field]; if (field === 'colors') { s.painted = {}; s.follows = {}; s.plays = []; } });
    assert.ok(!missing.locked && !(field in missing.source), field);
    for (const wrong of [null, 7, 'x', true, field === 'plays' ? {} : []]) {
      const { source, locked, was } = await sourceWith(s => { s[field] = wrong; });
      assert.ok(locked && !(field in source), `${field} ${JSON.stringify(wrong)}`);
      if (field !== 'colors') assert.deepEqual({ ...source, [field]: 0 }, { ...was, [field]: 0 });
    }
  }
  const lost = async (what, change, check) => { const { source, locked, was } = await sourceWith(change); assert.ok(locked, `${what}: not locked`); check(source, was); }, fine = async (what, change) => { const { source, locked } = await sourceWith(change); assert.ok(!locked, `${what}: locked`); return source; };
  // Colors: 32, solid, by a letter there is.
  assert.equal(Object.keys((await fine('32 colors', s => { s.colors = colorsOf(SOME.slice(0, 32)); })).colors).length, 32);
  await lost('33 colors', s => { s.colors = colorsOf(SOME.slice(0, 33)); }, s => assert.equal(Object.keys(s.colors).length, 32));
  for (const [ch, color] of [['ab', PAINT], ['', PAINT], ['é', PAINT], ['.', PAINT], ['__proto__', PAINT], ['constructor', PAINT], ['c', '#ff5fa280'], ['c', 'red'], ['c', 7], ['c', null], ['c', [PAINT]]]) {
    await lost(`the color ${ch} ${color}`, s => { s.colors = JSON.parse(`{${JSON.stringify(ch)}:${JSON.stringify(color)},${JSON.stringify(s.colors).slice(1)}`); }, (s, was) => { assert.deepEqual(s.colors, was.colors); assert.equal(Object.getPrototypeOf(s.colors), Object.prototype); });
  }
  // What a color goes along with: a part of the figure and a solid color, for one of its colors.
  for (const part of ['head', 'body', 'arm', 'leg']) await fine(part, s => { s.follows.k = { part, color: '#000000' }; });
  for (const [ch, to] of [['z', { part: 'arm', color: PAINT }], ['__proto__', { part: 'arm', color: PAINT }], ['constructor', { part: 'arm', color: PAINT }], ['k', { part: 'armL', color: PAINT }], ['k', { part: 'constructor', color: PAINT }], ['k', { part: '__proto__', color: PAINT }], ['k', { part: 'arm', color: '#fff' }], ['k', { part: 'arm' }], ['k', { color: PAINT }], ['k', null], ['k', 'arm'], ['k', []]]) {
    await lost(`goes along: ${ch} ${JSON.stringify(to)}`, s => { s.follows = JSON.parse(`{${JSON.stringify(ch)}:${JSON.stringify(to)},${JSON.stringify(s.follows).slice(1)}`); }, (s, was) => assert.deepEqual(s.follows, was.follows));
  }
  await lost('a field more', s => { s.follows.a.kind = 'wear'; }, (s, was) => assert.deepEqual(s.follows, was.follows));
  // Parts: each as large as it is, in letters there are, and only those there are.
  for (const [view, parts] of Object.entries(VIEWS)) for (const part of parts) {
    const without = (s, was) => { const { [part]: gone, ...rest } = was.painted[view]; assert.deepEqual(s.painted, { ...was.painted, [view]: rest }); };
    await fine(`no ${view} ${part}`, s => { delete s.painted[view][part]; });
    const wrong = { 'a row more': rows => [...rows, rows[0]], 'a row less': rows => rows.slice(1), 'a square more': rows => [rows[0] + '.', ...rows.slice(1)], 'a square less': rows => [rows[0].slice(1), ...rows.slice(1)], 'a letter that is no color of it': rows => ['z' + rows[0].slice(1), ...rows.slice(1)],
      'a space': rows => [' ' + rows[0].slice(1), ...rows.slice(1)], 'a text': rows => rows.join(''), 'a row that is a list': rows => [[...rows[0]], ...rows.slice(1)], 'numbered keys': rows => ({ ...rows, length: rows.length }), nothing: () => null };
    for (const [what, change] of Object.entries(wrong)) await lost(`${view} ${part}: ${what}`, s => { s.painted[view][part] = change(s.painted[view][part]); }, without);
  }
  await fine('no left', s => { delete s.painted.left; }); await fine('nothing painted', s => { s.painted = {}; }); await fine('a view with nothing', s => { s.painted.right = {}; });
  for (const name of ['back', '__proto__', 'constructor']) {
    await lost(`the view ${name}`, s => { s.painted = extra(s.painted, name); }, (s, was) => assert.deepEqual(s.painted, was.painted));
    await lost(`the part ${name}`, s => { s.painted.front = extra(s.painted.front, name); }, (s, was) => assert.deepEqual(s.painted, was.painted));
  }
  await lost('the face', s => { s.painted.right.face = s.painted.front.head; }, (s, was) => assert.deepEqual(s.painted, was.painted));
  await lost('a view that is a list', s => { s.painted.right = []; }, s => assert.deepEqual(Object.keys(s.painted), ['front', 'left']));
  // At most 16 colors painted with: of more the first ones stay, in the order of the letters, not that in the file.
  const row = (from, to) => INKS.slice(from, to).padEnd(8, '.'), rows = n => [row(16, Math.max(16, n)), row(8, 16), row(0, 8), ...Array(5).fill('........')], all = s => { s.colors = colorsOf(INKS.slice(0, 32)); s.painted = {}; s.follows = {}; s.plays = []; };
  await fine('16 painted with', s => { all(s); s.painted = { front: { head: rows(16) } }; });
  await lost('17 painted with', s => { all(s); s.painted = { front: { head: rows(17) } }; }, s => assert.deepEqual(s.painted, { front: { head: rows(16) } }));
});

test('its animations: 16, each once and each right; what is picked can be of one that isn\'t there', async () => {
  const lost = async (what, change, check) => { const { source, locked, was } = await sourceWith(change); assert.ok(locked, `${what}: not locked`); check(source, was); }, fine = async (what, change) => assert.ok(!(await sourceWith(change)).locked, `${what}: locked`);
  const many = n => Array.from({ length: n }, (_, i) => PLAY(i + 1));
  await fine('16', s => { s.plays = many(16); }); await fine('none', s => { s.plays = []; });
  await lost('17', s => { s.plays = many(17); }, s => assert.deepEqual(s.plays, many(16)));
  await lost('one twice', s => { s.plays = [PLAY(2), PLAY(2, { name: 'Another' }), PLAY(3)]; }, s => assert.deepEqual(s.plays, [PLAY(2), PLAY(3)]));
  for (const wrong of [null, 7, {}, [], PLAY(4, { id: 'bit' }), PLAY(4, { as: 'constructor' }), PLAY(4, { pictures: [{ art: ['zz'], ms: 100 }] })]) await lost(JSON.stringify(wrong), s => { s.plays.push(wrong); }, (s, was) => assert.deepEqual(s.plays, was.plays));
  await lost('something more in one', s => { s.plays[0].more = 1; }, (s, was) => assert.deepEqual(s.plays, was.plays));
  await fine('all picked', s => { s.picks = { walk: ID, fly: ID, sleep: ID, attack: ID, idle: [ID], dance: [ID] }; }); await fine('nothing picked', s => { s.picks = {}; });
  for (const as of ['walk', 'fly', 'sleep', 'attack']) for (const wrong of [null, 'bit', 7, [ID]]) await lost(`${as} ${wrong}`, s => { s.picks[as] = wrong; }, (s, was) => assert.deepEqual(s.picks, as === 'attack' ? { idle: was.picks.idle } : was.picks));
  for (const as of ['idle', 'dance']) for (const wrong of ['bit', null, ID]) await lost(`${as} ${wrong}`, s => { s.picks[as] = [ID, wrong]; }, s => assert.deepEqual(s.picks[as], [ID]));
  await lost('idle as a text', s => { s.picks.idle = ID; }, (s, was) => assert.deepEqual(s.picks, { attack: was.picks.attack }));
  await lost('a dance as a text', s => { s.picks.dance = ID; }, (s, was) => assert.deepEqual(s.picks, was.picks));
  for (const as of ['idle', 'dance']) { const of = n => Array.from({ length: n }, (_, i) => PLAY(i + 1).id); await fine(`twelve of ${as}`, s => { s.picks[as] = of(12); }); await lost(`thirteen of ${as}`, s => { s.picks[as] = of(13); }, s => assert.deepEqual(s.picks[as], of(12))); }
  for (const as of ['party', '__proto__', 'constructor']) await lost(as, s => { s.picks = extra(s.picks, as); }, (s, was) => assert.deepEqual(s.picks, was.picks));
});

test('a source is read into new objects, and nothing in the given file is changed', async () => {
  const { made } = await kept(), before = JSON.stringify(made), text = writeMade(made), [one, two] = [readMade(text, { source: true }), readMade(text, { source: true })];
  one.source.painted.front.head[0] = ''; one.source.colors.a = ''; one.source.follows.a.part = ''; one.source.picks.idle.push(1); one.source.plays[0].pictures.length = 0; one.design.body.ink.drawings.front[0] = ''; one.design.body.ink.colors.a = '';
  assert.deepEqual(two, made);
  const checked = checkPlayer(made.design);
  checked.body.ink.drawings.front[0] = ''; checked.body.ink.follows.a = ''; checked.body.ink.colors.a = '';
  assert.equal(JSON.stringify(made), before);
});

// ---------- the check ----------
test('paint in a body is checked to its bounds, and anything wrong in it refuses the design', () => {
  const good = painted('keeper', {}, { follows: { a: { part: 'arm', color: partsOf('keeper').front.armR[0][0].color } } }), other = Object.keys(good.body.palette)[3];
  const passes = (what, change) => { const d = copy(good); change?.(d.body.ink, d.body, d); assert.deepEqual(checkPlayer(d), d, what); }, refused = (what, change) => { const d = copy(good), ink = change(d.body.ink, d.body, d); if (ink !== undefined) d.body.ink = ink; assert.equal(checkPlayer(d), null, what); assert.deepEqual(readMade(JSON.stringify({ format: 'companion', version: 1, design: d })), { problem: 'refused' }, what); };
  const put = (rows, r, c, ch) => { rows[r] = rows[r].slice(0, c) + ch + rows[r].slice(c + 1); }, sixteen = colorsOf(SOME.slice(0, 16));
  passes('as it is'); passes('16 colors', ink => { ink.colors = sixteen; }); passes('a color each', ink => { ink.colors = sixteen; [...SOME.slice(0, 16)].forEach((ch, i) => put(ink.drawings.front, i >> 3, i % 8, ch)); });
  passes('nothing it goes along with', ink => { ink.follows = {}; }); passes('any letter of the body', ink => { ink.follows.a = other; }); passes('only one drawing', ink => { ink.drawings = { front: ink.drawings.front }; }); passes('all of a drawing', ink => { ink.drawings.front = ink.drawings.front.map(row => 'a'.repeat(row.length)); });
  refused('17 colors', ink => { ink.colors = colorsOf(SOME.slice(0, 17)); });
  for (const color of ['#ff5fa280', '#fff', 'red', 'url(http://a.example/)', `${PAINT}\n`, 7, null, [PAINT], {}]) refused(`the color ${color}`, ink => { ink.colors.a = color; });
  for (const ch of ['é', 'ab', '', '.', ' ', '@', 'ɀ', '__proto__', 'constructor']) refused(`the letter ${ch}`, ink => ({ ...ink, colors: JSON.parse(`{${JSON.stringify(ch)}:"${PAINT}","a":"${PAINT}"}`) }));
  // Its grids: over a drawing it has, exactly as large, painted only where something is.
  for (const [key] of drawings(good.body)) {
    const blank = d => (d.drawings[key] ??= drawingOf(good.body, key).map(row => '.'.repeat(row.length)));
    refused(`${key}: a row more`, ink => { blank(ink).push(blank(ink)[0]); }); refused(`${key}: a row less`, ink => { blank(ink).pop(); });
    refused(`${key}: a square more`, ink => { blank(ink)[0] += '.'; }); refused(`${key}: a square less`, ink => { blank(ink)[0] = blank(ink)[0].slice(1); });
    refused(`${key}: a letter that is no color`, ink => { const r = drawingOf(good.body, key).findIndex(row => /[^.]/.test(row)); put(blank(ink), r, drawingOf(good.body, key)[r].search(/[^.]/), 'z'); });
    refused(`${key}: a text`, ink => { ink.drawings[key] = blank(ink).join(''); }); refused(`${key}: null`, ink => { ink.drawings[key] = null; }); refused(`${key}: a row that is a list`, ink => { ink.drawings[key] = blank(ink).map(row => [...row]); }); refused(`${key}: numbered keys`, ink => { ink.drawings[key] = { ...blank(ink) }; });
    drawingOf(good.body, key).forEach((row, r) => [...row].forEach((ch, c) => { if (ch === '.') refused(`${key}: where nothing is`, ink => { put(blank(ink), r, c, 'a'); }); }));
  }
  assert.ok(good.body.behind && good.body.side.art[9].startsWith('..'), 'some places have nothing in them');
  for (const key of ['front@10x10', 'front.shy', 'side@8x13', 'leg', 'leg.2', 'legSide.0', 'behind.9', 'behind.flap.0', 'tail', 'hanging.0', 'body', '', '__proto__', 'constructor', 'front.constructor', 'front.__proto__']) refused(`the drawing ${key}`, ink => ({ ...ink, drawings: JSON.parse(`{${JSON.stringify(key)}:["a"]}`) }));
  { const d = copy(good); d.body.ink.drawings.front = Object.assign(Array(13), { 0: 'a.......' }); assert.equal(checkPlayer(d), null, 'rows that are missing'); }
  delete good.body.side.left; delete good.body.ink.drawings.left; for (const key of Object.keys(good.body.ink.drawings)) if (key.startsWith('left')) delete good.body.ink.drawings[key];
  passes('no left side'); refused('paint for a left side that isn\'t there', ink => { ink.drawings.leftArm = ['a.', '..', '..', '..', '..']; });
  // What its colors go along with: from one of them to a letter of the body, and none of the plan's.
  for (const [ch, to] of [['b', other], ['__proto__', other], ['constructor', other], ['a', 'ɀ'], ['a', 'ɏ'], ['a', 'A'], ['a', 'ǟ'], ['a', 'arms'], ['a', 'main'], ['a', '__proto__'], ['a', 'constructor'], ['a', ''], ['a', other + other], ['a', [other]], ['a', 7], ['a', null], ['a', { part: 'arm', color: PAINT }]]) refused(`${ch} goes along with ${JSON.stringify(to)}`, ink => ({ ...ink, follows: JSON.parse(`{${JSON.stringify(ch)}:${JSON.stringify(to)}}`) }));
  // Its fields: these three, each of them an object.
  for (const field of ['colors', 'drawings', 'follows']) { refused(`no ${field}`, ink => { delete ink[field]; }); for (const wrong of [null, 7, 'x', true, []]) refused(`${field} ${JSON.stringify(wrong)}`, ink => { ink[field] = wrong; }); }
  refused('a color where nothing is painted', ink => { ink.plain = {}; }); refused('the same with one in it', ink => { ink.plain = { [other]: PAINT }; });
  for (const name of ['more', '__proto__', 'constructor', 'by']) refused(`the field ${name}`, ink => extra(ink, name));
  for (const wrong of [null, 7, 'x', true, [], {}]) refused(`paint that is ${JSON.stringify(wrong)}`, () => wrong);
  // The only new thing in it: nothing else goes in beside, and a letter only its paint goes along with isn't drawn.
  refused('paint beside the body', (ink, body, d) => { d.ink = ink; }); refused('paint in a side', (ink, body) => { body.side.ink = ink; }); refused('its animations', (ink, body) => { body.plays = [PLAY(2)]; }); refused('looks', (ink, body) => { body.variants = { 'play.1': { art: body.art } }; }); refused('its source\'s paint', (ink, body) => { body.painted = {}; });
  const free = 'ÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÐÑÒÓÔÕÖØÙÚÛÜÝÞßàáâãäåæçèéêëìíîïðñòóôõöøùúûüýþÿĀāĂăĄąĆćĈĉĊċČčĎďĐđĒēĔĕĖėĘęĚě'.split('').find(ch => !(ch in good.body.palette));
  refused('a letter only the paint goes along with', (ink, body) => { body.palette[free] = body.palette[other]; ink.follows.a = free; });
  // It's looked at before its plan is put on, and without that a design that has it already is refused.
  refused('its plan already applied', (ink, body, d) => { Object.assign(d, applyPlan(d)); });
});

test(`${CHANGES} files changed by chance: refused, or it can be drawn in every pose`, async () => {
  const chance = randomFrom(77), below = n => Math.floor(chance() * n), any = values => values[below(values.length)];
  const starts = await Promise.all(SKINS.map(async skin => JSON.parse(writeMade((await kept(skin, { colors: { a: PAINT, b: OTHER, k: OTHER } })).made))));
  const paths = (value, path = []) => [path, ...(value && typeof value === 'object' ? Object.keys(value).flatMap(name => paths(value[name], [...path, name])) : [])], at = (value, path) => path.reduce((v, name) => v[name], value);
  const STRANGE = [null, true, false, 0, -1, 1.5, 1e9, '', 'x', 'a', '.', '__proto__', 'constructor', PAINT, ID, 'É', 'ɀ', [], {}, [[]], ['a'], { a: 'a' }, { a: PAINT }];
  // Where: mostly in the paint and in what somebody added, at times anywhere.
  const place = file => { const all = paths(file).slice(1), ink = all.filter(p => p.includes('ink') || p[0] === 'source'); return any(below(4) ? ink : all); };
  const kinds = {
    gone: (o, name) => { if (Array.isArray(o)) o.splice(Number(name), 1); else delete o[name]; }, strange: (o, name) => { o[name] = copy(any(STRANGE)); }, twice: (o, name) => { if (Array.isArray(o)) o.splice(Number(name), 0, copy(o[name])); else o[name + any(['', '0', '.0', 's'])] = copy(o[name]); },
    letter: (o, name) => { if (typeof o[name] === 'string' && o[name]) { const c = below(o[name].length); o[name] = o[name].slice(0, c) + any([...'ab.zÉ ɀ']) + o[name].slice(c + 1); } }, longer: (o, name) => { if (typeof o[name] === 'string') o[name] += any(['a', '.']); },
    renamed: (o, name) => { if (!Array.isArray(o)) { const was = o[name]; delete o[name]; Object.defineProperty(o, any(['a', 'b', 'front', 'side', 'left', 'arm', 'armR', 'leg.0', 'front@9x12', 'sideBehind.0', '__proto__', 'constructor', 'É', 'plain', 'follows']), { value: was, enumerable: true, configurable: true, writable: true }); } },
    swapped: (o, name) => { const others = Object.keys(o), other = any(others); [o[name], o[other]] = [o[other], o[name]]; },
  };
  const count = { refused: 0, drawn: 0, painted: 0, locked: 0 };
  for (let n = 0; n < CHANGES; n++) {
    const file = copy(any(starts)), done = [];
    for (let i = 1 + below(3); i > 0; i--) { const path = place(file); if (!path) break; const kind = any(Object.keys(kinds)); kinds[kind](at(file, path.slice(0, -1)), path.at(-1)); done.push(`${kind} ${path.join('.')}`); }
    const text = JSON.stringify(file), got = readMade(text, { source: true });
    if (got.problem) { count.refused++; continue; }
    if (got.locked) count.locked++;
    const design = applyPlan(got.design);
    if (design.plan !== 'player' || !design.body.arms) continue;   // (it lost its plan: a drawn one's check let it through)
    count.drawn++; if (design.body.ink) count.painted++;
    try {
      const worn = [lookFor(design), lookFor(design, any(['gold', 'rainbow', 'sparkle', 'black']))];
      for (const more of [...POSES, { eyes: 'closed' }, { eyes: 'left' }]) for (const [c, r, tag, ink] of posed(design, more).px) for (const look of worn) assert.match(String(look.color(tag, c, r, 900, ink)), /^#[0-9a-f]{6}([0-9a-f]{2})?$/i);
      if (got.source) { const again = await reopenSkin(got.source); assert.ok(again.refused || checkPlayer(named(again.design)), 'and its source makes one that passes, if its picture can still be read'); }
    } catch (err) { throw new Error(`${done.join(', ')}: ${text.slice(0, 3000)}`, { cause: err }); }
  }
  if (CHANGES >= 2000) for (const [what, least] of Object.entries({ refused: 300, drawn: 300, painted: 300, locked: 200 })) assert.ok(count[what] >= least, `${what}: ${count[what]}`);
});
