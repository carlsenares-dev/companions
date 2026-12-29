// Compare what the rig draws with the colors each picture had before the body changed.
import { frozen, make, playedOf } from './lib/carry-outside.mjs';
import assert from 'node:assert/strict';
import test from 'node:test';
import { limbColors } from '../engine/arms.js';
import { LIMITS, bytesIn, readDraft, readKept, readMade, writeMade } from '../engine/made-file.js';
import { heightUnder } from '../engine/play-pictures.js';
import { joinPlays } from '../maker/join-plays.js';
import { hasRoom } from '../maker/room.js';
import { addSkin, begun, changeColor, cleanSource, keepPlay, lettersUsed, mergeColors, paint, pickMove, removePlay, renamePlay, setPart, withSkins } from '../maker/source.js';
import { randomFrom } from '../preview/gallery/random.js';
import { A, B, C, LETTERS, NAME, ROWS, hex, small, tinted } from './lib/drawn-skins.mjs';
import { animated, flat, playId } from './lib/made-plays.mjs';
import { filler, skinId } from './lib/made-skins.mjs';
import { companions, draftIds, fixture } from './old-drawings/fixtures.mjs';

const E = LETTERS[4], F = LETTERS[5], red = '#ee2222', brown = '#775555', pink = '#ee55aa', mint = '#00ffbd';
const belly = ROWS.map(row => row.replaceAll(C, E));
function kept(source, play, colors = {}, follows = {}, pick = true) {
  const got = keepPlay(source, { play, colors: { ...source.colors, ...colors }, follows }, { pick });
  assert.equal(got.problem, null);
  return got.source;
}
const pageOf = s => kept(s, flat('idle', [belly]), { [E]: s.colors[C] }, { [E]: C });
function dressed(s = begun(small())) {
  const first = tinted(s, 0x556677, skinId(1), { does(it) {
    it.choose(C, mint);
    it.paint('front', [[0, 0], [4, 3]], pink);
  } });
  return addSkin(addSkin(s, first), tinted(s, 0x773399, skinId(2)));
}
function joined(body, page, got = joinPlays(frozen(body), frozen(page), NAME)) {
  assert.ok(got.source, got.problem);
  const next = got.source;
  assert.deepEqual(cleanSource(next), next);
  for (const field of Object.keys(body)) if (!['skins', 'plays', 'picks', 'pointerOn', 'follows', 'colors', 'names'].includes(field)) assert.strictEqual(next[field], body[field], field);
  assert.deepEqual(next.skins, page.skins);
  for (const ch of lettersUsed(body)) {
    assert.equal(next.colors[ch], body.colors[ch], ch);
    assert.equal(next.names?.[ch], body.names?.[ch], ch);
  }
  assert.deepEqual(next.picks, page.picks);
  assert.equal(next.pointerOn, page.pointerOn);
  const metadata = source => source.plays?.map(({ pictures, ...play }) => ({ ...play, pictures: pictures.map(({ art, ...rest }) => ({ ...rest, rows: art.map(row => row.length) })) }));
  assert.deepEqual(metadata(next), metadata(page));
  return next;
}
function reopened(source) {
  const text = writeMade({ source, design: { ...make(source), id: 'my-000000000001' }, built: true });
  const read = readMade(text, { source: true });
  assert.ok(!read.locked);
  assert.deepEqual(read.source, source);
  return read.source;
}

// Coordinates of a stored picture in the engine's grid. playedOf reads the layers,
// including the ink at each square, independently of the letters in the saved picture.
const at = (design, play, art, x, y) => [x - Math.floor(art[0].length / 2), y - art.length - heightUnder(design, play.view)].join(',');
function pixel(source, x, y, skin = 'original') {
  const design = make(source), [play] = source.plays, [frame] = playedOf(design, play.id, { key: skin });
  return frame.get(at(design, play, play.pictures[0].art, x, y));
}

// The model starts from the old visible squares. A surviving name changes the
// unpainted ones only. Where the connection went away only the original RGB remains.
function checkPictures(body, page, next, label = '') {
  const old = make(page), now = make(next), then = limbColors(old.body), limbs = limbColors(now.body);
  let squares = 0;
  assert.deepEqual(Object.keys(now.skins ?? {}), Object.keys(old.skins ?? {}));
  for (const [n, play] of page.plays.entries()) {
    const plain = playedOf(old, play.id);
    assert.ok(plain, label);
    for (const skin of ['original', ...Object.keys(old.skins ?? {})]) {
      const was = playedOf(old, play.id, { key: skin }), got = playedOf(now, play.id, { key: skin });
      assert.ok(got, label);
      for (const [i, { art }] of play.pictures.entries()) {
        const expected = new Map(), stored = next.plays[n].pictures[i].art;
        for (let y = 0; y < art.length; y++) for (let x = 0; x < art[y].length; x++) {
          const ch = art[y][x], one = stored[y][x];
          if (ch === '.') { assert.equal(one, '.'); continue; }
          const target = page.follows?.[ch] ?? ch, name = page.names?.[target];
          const part = ['legs', 'feet'].includes(target) ? 'legs' : 'arms';
          const ready = then[target] && limbs[target] && [body, page].every(one => one.front[part].how === 'added');
          const same = ready || (name && name === body.names?.[target]);
          const where = at(old, play, art, x, y), original = plain[i].get(where), paint = was[i].get(where);
          const base = same ? (limbs[target] ?? body.colors[target]).toLowerCase() : original;
          assert.ok(original && paint);
          assert.equal(next.colors[one].toLowerCase(), base, label);
          expected.set(at(now, play, art, x, y), same && paint !== original ? paint : base);
          squares++;
        }
        assert.deepEqual(got[i], expected, label + ' ' + skin + ' picture ' + i);
      }
    }
  }
  return squares;
}

test('Only the page supplies skins, even for an unchanged copy of the animations', () => {
  const start = begun(small()), page = pageOf(dressed(start)), plain = pageOf(start);
  const other = withSkins(page, [tinted(start, 0x123456, skinId(1), { does(it) { it.choose(C, red); } })]);
  for (const [body, live] of [[plain, page], [page, plain], [other, page], [page, other], [page, { ...plain, skins: [] }]]) {
    checkPictures(body, live, reopened(joined(body, live)));
  }
});

test('A recolor changes plain white, keeps a skin’s palette and its one painted square', () => {
  const start = dressed(), page = pageOf(start), body = changeColor(start, C, brown), next = reopened(joined(body, page));
  assert.equal(next.follows[E], C);
  assert.equal(pixel(next, 3, 3), brown);
  assert.equal(pixel(next, 3, 3, skinId(1)), mint);
  assert.equal(pixel(next, 4, 3, skinId(1)), pink);
  checkPictures(body, page, next);
});

const merged = s => mergeColors(s, C, B);
const reused = s => {
  const bare = merged(s);
  assert.equal(bare.colors[C], undefined);
  assert.equal(bare.front.art[3][3], B);
  return paint(bare, 'front', [[3, 3]], red);
};
const over = s => [[3, 3], [4, 3], [3, 4], [4, 4]].reduce((now, point) => paint(now, 'front', [point], s.colors[B]), s);
for (const [what, edit] of [['merged', merged], ['merged and given to red', reused], ['painted over one square at a time', over]]) {
  test('White stays white in both skins after it is ' + what, () => {
    // The skins arrive on the page after the stroke. With them already present
    // the editor saves C for the skins and gives the stroke a different letter.
    const start = begun(small()), page = pageOf(dressed(start)), body = edit(start);
    assert.deepEqual(over(start), merged(start));
    assert.equal(page.follows[E], C);
    assert.equal(page.colors[C], '#ffffff');
    assert.equal(page.names[C], start.names[C]);
    assert.equal(pixel(page, 3, 3, skinId(1)), mint);
    assert.equal(pixel(page, 4, 3, skinId(1)), pink);
    if (edit === reused) {
      assert.equal(body.front.art[3][3], C);
      assert.equal(body.colors[C], red);
      assert.ok(body.names[C]);
      assert.notEqual(body.names[C], start.names[C]);
      // Ordinary editor answers already speak the current body's letters.
      const ordinary = kept(body, page.plays[0], page.colors, page.follows);
      assert.equal(pixel(ordinary, 3, 3), red);
    }
    const next = reopened(joined(body, page));
    assert.equal(next.follows?.[E], undefined);
    for (const skin of ['original', skinId(1), skinId(2)]) {
      assert.equal(pixel(next, 3, 3, skin), '#ffffff');
      assert.equal(pixel(next, 4, 3, skin), '#ffffff');
    }
    checkPictures(body, page, next);
  });
}

test('Missing either name or both cannot prove a recolor, even for a direct letter', () => {
  const named = begun(small());
  for (const [a, b] of [[small(), named], [named, small()], [small(), small()]]) {
    const page = kept(a, flat('idle', [ROWS])), body = changeColor(b, C, red);
    const next = joined(body, page);
    checkPictures(body, page, next);
    assert.notEqual(next.plays[0].pictures[0].art[3][3], C);
  }
});

test('A color can have the same name under another letter', () => {
  const s = begun(small()), page = pageOf(s), body = paint(merged(s), 'front', [[0, 0]], red);
  const other = paint(body, 'front', [[0, 1]], brown);
  const moved = { ...other, names: { ...other.names, [E]: s.names[C] } };
  const next = joined(moved, page);
  assert.equal(pixel(next, 3, 3), brown);
  assert.equal(next.follows[E], E);
});

test('A nameless color can keep the same skin paint without acquiring a connection', () => {
  // (One more square on the body: the very same body would keep what is tied to it, see the next test.)
  const s = small(), body = small(ROWS.map((row, y) => (y === 1 ? row.slice(0, -1) + B : row)));
  const page = pageOf(dressed(s)), next = reopened(joined(body, page));
  assert.equal(next.follows?.[E], undefined);
  for (const skin of ['original', skinId(1), skinId(2)]) {
    assert.deepEqual(playedOf(make(next), playId(1), { key: skin }), playedOf(make(page), playId(1), { key: skin }));
  }
  assert.equal(pixel(next, 3, 3, skinId(1)), mint);
  assert.equal(pixel(next, 4, 3, skinId(1)), pink);
});

test('The very same body keeps every connection of the page, also of colors without names', () => {
  const s = small(), page = pageOf(dressed(s));
  assert.equal(page.follows[E], C);
  assert.deepEqual(joinPlays(frozen(s), frozen(page), NAME), { source: page });
});

test('A new body color with the old RGB must not give an unrelated picture its skin', () => {
  const s = begun(small()), page = pageOf(s);
  const again = paint(merged(s), 'front', [[3, 3]], s.colors[C]);
  const skin = tinted(again, 0x556677, skinId(1), { does(it) { it.choose(C, red); } });
  const body = addSkin(again, skin), live = addSkin(page, skin);
  assert.notEqual(body.names[C], s.names[C]);
  assert.deepEqual(joinPlays(body, live), { problem: 'unsure' });
});

test('One private color used in two animations gets one free letter, even when both letters are taken', () => {
  const s = begun(small()), first = kept(s, flat('idle', [belly]), { [E]: brown });
  const page = kept(first, flat('dance', [belly], { n: 2 }), {}, {}, true);
  const body = paint(paint(s, 'front', [[2, 1]], red), 'front', [[3, 1]], pink);
  const next = joined(body, page);
  assert.deepEqual(joinPlays(body, page, NAME), { source: next });
  assert.equal(body.colors[F], pink);
  const letters = next.plays.map(p => p.pictures[0].art[3][3]);
  assert.equal(letters[0], letters[1]);
  assert.ok(![E, F].includes(letters[0]));
  checkPictures(body, page, next);
});

test('All 64 letters are taken and the last animation needs one more', () => {
  const s = begun(small()), colors = { ...s.colors };
  LETTERS.slice(4).forEach((ch, n) => { colors[ch] = hex(n); });
  const art = ROWS.map((_, y) => LETTERS.slice(8 * y, 8 * y + 8).join(''));
  const body = cleanSource({ ...s, colors, front: { ...s.front, art } });
  const first = kept(s, flat('idle', [ROWS], { n: 2 }));
  assert.equal(joined(body, first).plays.length, 1);
  assert.deepEqual(joinPlays(body, pageOf(first)), { problem: 'colors' });
});

test('Sixteen replace sixteen, in page order, with no seventeenth and no repeated id', () => {
  const s = begun(small());
  const sixteen = n => Array.from({ length: 16 }, (_, i) => flat('idle', [ROWS], { n: n - i }));
  const body = { ...s, plays: sixteen(32) }, page = { ...s, plays: sixteen(16) };
  assert.deepEqual(joined(body, page).plays, page.plays);
  assert.deepEqual(joinPlays(body, { ...page, plays: sixteen(17).concat(page.plays.at(-1)) }), { problem: 'most' });
  assert.deepEqual(joinPlays(body, { ...page, plays: [page.plays[0], page.plays[0]] }), { problem: 'unsure' });
  assert.deepEqual(joined(body, s), s);
});

test('A larger body and the page’s skins each fit alone but would overflow the file together', () => {
  const s = begun(small()), body = cleanSource({ ...s, front: { ...s.front, art: Array(48).fill(A.repeat(48)) } });
  const page = pageOf(s), room = LIMITS.file - bytesIn(writeMade({ source: page, design: { ...make(page), id: 'my-000000000001' }, built: true }));
  const full = withSkins(page, [1, 2, 3].map(n => filler(Math.floor((room - 1000) / 3), skinId(n))));
  assert.ok(hasRoom(body, NAME) && hasRoom(full, NAME));
  assert.deepEqual(joinPlays(body, full, NAME), { problem: 'large' });
  const copy = { ...body, plays: page.plays, follows: page.follows, picks: page.picks, colors: page.colors, names: page.names };
  assert.deepEqual(joinPlays(copy, full, NAME), { problem: 'large' });
});

test('An oversized combination with the drawing’s old skins fits when the page removed them', () => {
  const s = begun(small()), body = addSkin(addSkin(s, filler(90000, skinId(1))), filler(90000, skinId(2)));
  const art = Array(48).fill(A.repeat(48));
  const page = { ...s, plays: [1, 2].map(n => flat('sleep', Array(24).fill(art), { n })) };
  assert.ok(hasRoom(body, NAME) && hasRoom(page, NAME));
  assert.ok(!hasRoom(withSkins(page, body.skins), NAME));
  assert.deepEqual(joined(body, page), page);
});

test('A ready move, no list, an empty list, pick order and both pointer requests survive exactly', () => {
  const s = begun(small());
  const two = kept(kept(s, flat('dance', [ROWS])), flat('dance', [ROWS], { n: 2 }));
  const page = pickMove(pickMove(two, 'sleep', 'bed'), 'dance', [playId(2), playId(1)]);
  assert.deepEqual(page.picks, { sleep: 'bed', dance: [playId(2), playId(1)] });
  const body = { ...page, pointerOn: true, picks: { idle: [], sleep: 'sit' } };
  assert.deepEqual(joined(body, page), page);
  assert.deepEqual(joined(page, body), body);
  const empty = { ...page, picks: { dance: [] } };
  assert.deepEqual(joined(body, empty), empty);
  const gone = removePlay(page, playId(1));
  assert.deepEqual(joined(body, gone), gone);
});

test('The copy stays byte for byte after a stroke elsewhere and a recolor', () => {
  const page = pageOf(dressed());
  for (const body of [page, paint(page, 'front', [[1, 0]], red), changeColor(page, C, brown)]) {
    assert.strictEqual(joined(body, structuredClone(page)), body);
  }
});

const arm = (s, color, row = 3) => setPart(s, 'front', 'arms', color ? { how: 'added', row, color } : { how: 'none' });
for (const [what, edit, follows] of [
  ['moved', s => arm(s, brown, 4), 'arms'], ['removed', s => arm(s, null)], ['recolored', s => arm(s, red), 'arms'],
  ['painted instead', s => setPart(s, 'front', 'arms', { how: 'painted', boxes: [[0, 3, 0, 4], [7, 3, 7, 4]] })],
]) test('An added arm is ' + what + (follows ? ' and the picture follows it' : ' and its former color stays in the picture'), () => {
  const s = arm(begun(small()), brown);
  const page = kept(s, flat('idle', [belly]), { [E]: brown }, { [E]: 'arms' });
  assert.equal(joined(s, page).follows[E], 'arms');
  const body = edit(s), next = joined(body, page);
  assert.equal(next.follows?.[E], follows);
  checkPictures(body, page, next);
});

test('A ready hand or foot can move and change color while a skin still colors it', () => {
  for (const goal of ['hands', 'armsR', 'handsR', 'feet']) {
    const change = (s, color, by) => goal === 'feet'
      ? setPart(s, 'front', 'legs', { how: 'added', cols: [1 + by, 5 + by], length: 3, color: pink, foot: color, footRows: 1 })
      : setPart(s, 'front', 'arms', { how: 'added', style: 'block', row: 3 + by, color: pink, hand: goal === 'hands' ? color : mint,
        right: { color: goal === 'armsR' ? color : pink, hand: goal === 'handsR' ? color : mint } });
    const s = change(begun(small()), brown, 0), body = change(s, red, 1);
    const skin = tinted(s, 0x556677, skinId(1), { does(it) { it.choose(goal, '#ff8800'); } });
    const page = kept(addSkin(s, skin), flat('idle', [belly]), { [E]: brown }, { [E]: goal });
    const next = reopened(joined(body, page));
    assert.equal(next.follows[E], goal);
    assert.equal(pixel(next, 3, 3), red);
    assert.equal(pixel(next, 3, 3, skinId(1)), '#ff8800');
    checkPictures(body, page, next, goal);
  }
});

test('Making legs cannot wake a dormant connection, nor can the stored color replace a live limb', () => {
  const s = setPart(begun(small()), 'front', 'legs', { how: 'none' });
  const page = kept(s, flat('idle', [belly]), { [E]: brown }, { [E]: 'legs' });
  const legs = color => ({ how: 'added', cols: [1, 5], length: 2, color });
  const body = setPart(s, 'front', 'legs', legs(red));
  checkPictures(body, page, joined(body, page));
  const changed = setPart(page, 'front', 'legs', legs(pink));
  assert.equal(changed.colors[E], brown);
  assert.equal(pixel(changed, 3, 3), pink);
  checkPictures(s, changed, joined(s, changed));
});

test('A walk against all 25 recolors and merges, with a stroke in a new color', () => {
  const s = begun(cleanSource(JSON.parse(fixture('../maker/dachshund'))));
  const walk = keepPlay(s, animated(s, 'walk', 1)).source, page = pickMove(walk, 'sleep', 'bed');
  for (const ch of Object.keys(s.colors)) for (const into of [...Object.keys(s.colors), null]) if (ch !== into) {
    const body = paint(into ? mergeColors(walk, ch, into) : changeColor(walk, ch, brown), 'front', [[2, 2], [3, 2]], red);
    checkPictures(body, page, joined(body, page), ch + ' into ' + into);
  }
});

test('Old free companions and unfinished work, also those from before colors had names', t => {
  const all = [...companions.map(name => readKept(fixture(name), { source: true })), ...Object.keys(draftIds).map(name => readDraft(fixture(name)))];
  let count = 0, squares = 0;
  for (const { source: body } of all) {
    if (body?.plan !== 'free') continue;
    count++;
    assert.strictEqual(joined(body, structuredClone(body)), body);
    const page = body.plays?.length ? renamePlay(body, body.plays[0].id, 'Again') :
      kept(body, flat('idle', [Array(4).fill(Object.keys(body.colors)[0].repeat(make(body).body.art[0].length))]));
    const changed = changeColor(body, body.plays ? B : Object.keys(body.colors)[0], brown);
    const next = reopened(joined(changed, page));
    squares += checkPictures(changed, page, next);
  }
  assert.equal(count, 10);
  t.diagnostic(count + ' old sources, ' + squares + ' colored squares');
});

// These pictures start on exactly the body's grid. Count colors still visible
// over changed squares, ignoring paint and erasures made in the picture.
function oldColorsKept(body, page, next) {
  const design = make(next), kept = new Set();
  for (const play of page.plays) {
    const frames = playedOf(design, play.id);
    for (const [i, { art }] of play.pictures.entries()) {
      for (const [y, row] of art.entries()) for (let x = 0; x < row.length; x++) {
        const from = page.front.art[y][x], old = page.colors[from];
        if (!old || (page.follows?.[row[x]] ?? row[x]) !== from) continue;
        if (body.colors[body.front.art[y][x]] !== old && frames[i].get(at(design, play, art, x, y)) === old) kept.add(from);
      }
    }
  }
  return kept;
}

test('Two independent sequences of edits, every picture plain and in two skins', t => {
  const seed = 39619, random = randomFrom(seed), pick = list => list[Math.floor(random() * list.length)];
  const start = begun(small()), live = dressed(start), stale = tinted(start, 0xff2244, skinId(1)), runs = 80;
  const attempts = { merged: 0, recolored: 0, limbs: 0 }, edits = { ...attempts }, refused = {};
  let squares = 0, pictures = 0, accepted = 0, givenAgain = 0, keptColor = 0, keptWhite = 0;
  for (let n = 0; n < runs; n++) {
    let body = start, page = live;
    const label = 'seed ' + seed + ', case ' + n;
    const changed = new Set();
    for (let step = 0; step < 3; step++) {
      const color = hex(Math.floor(random() * 0x1000000));
      const ch = pick([A, B, C]), before = body;
      const edit = pick(['merge', 'over', 'stroke', 'arm', 'recolor', 'reuse']);
      switch (edit) {
        case 'merge':
        case 'reuse':
          body = merged(body);
          if (body !== before) changed.add('merged');
          // Sometimes repaint the very same white under a new name.
          if (edit === 'reuse') body = paint(body, 'front', [[4, 3]], random() < 0.25 ? start.colors[C] : color);
          break;
        case 'over': body = over(body); break;
        case 'stroke': body = paint(body, 'front', [[pick([1, 2, 4, 5]), pick([0, 1, 5])]], color); break;
        case 'arm':
          body = arm(body, color, pick([2, 3, 4]));
          if (body !== before) changed.add('limbs');
          break;
        case 'recolor':
          body = changeColor(body, ch, color);
          if (body !== before) changed.add('recolored');
          break;
      }
    }
    for (const what of changed) attempts[what]++;
    const count = pick([1, 2, 3]);
    for (let i = 1; i <= count; i++) {
      const arts = Array.from({ length: pick([1, 2, 3]) }, () => {
        const art = [...belly], y = pick([0, 1, 3, 4, 5]), x = pick([0, 2, 3, 4, 6]);
        art[y] = art[y].slice(0, x) + pick([F, '.']) + art[y].slice(x + 1);
        return art;
      });
      page = kept(page, flat(pick(['idle', 'dance']), arts, { n: i }), { [E]: start.colors[C], [F]: '#b16521' }, { [E]: C });
    }
    if (count > 1 && random() < 0.5) page = removePlay(page, page.plays[0].id);
    if (random() < 0.5) page = renamePlay(page, page.plays[0].id, 'Another name');
    page = pickMove(page, 'sleep', pick(['bed', 'sit', null]));
    assert.equal(page.follows[E], C, label);
    const again = body.names[C] && body.names[C] !== page.names[C] && body.front.art.some(row => row.includes(C));
    // The second skin was colored on the new white. Matching by RGB alone
    // would turn the old white red in that skin even after dropping E -> C.
    const conflict = again && body.colors[C] === page.colors[C];
    if (conflict) {
      const skin = tinted(body, 0x773399, skinId(2), { does(it) { it.choose(C, red); } });
      page = withSkins(page, [page.skins[0], skin]);
    }
    // The drawing has no skins, an older color, or an extra skin the page removed.
    if (n % 3 === 1) body = withSkins(body, [stale, live.skins[1]]);
    if (n % 3 === 2) body = withSkins(body, [...live.skins, { ...stale, id: skinId(3) }]);
    assert.notDeepEqual(body.skins, page.skins);
    const got = joinPlays(frozen(body), frozen(page), NAME);
    if (got.problem) {
      assert.ok(conflict, label + ' unexpected refusal ' + got.problem);
      assert.deepEqual(got, { problem: 'unsure' }, label);
      const [play] = page.plays, x = play.pictures[0].art[3].indexOf(E);
      assert.equal(pixel(page, x, 3, skinId(2)), '#ffffff', label);
      assert.equal(pixel(kept(withSkins(body, page.skins), play, page.colors), x, 3, skinId(2)), red, label);
      refused[got.problem] = (refused[got.problem] ?? 0) + 1;
      continue;
    }
    assert.ok(!conflict, label);
    const next = joined(body, page, got);
    accepted++;
    for (const what of changed) edits[what]++;
    if (again) givenAgain++;
    pictures += page.plays.reduce((sum, play) => sum + play.pictures.length, 0);
    squares += checkPictures(body, page, n % 10 ? next : reopened(next), label);
    const old = oldColorsKept(body, page, next);
    if (old.size) keptColor++;
    if (old.has(C) && body.names[C] !== page.names[C]) keptWhite++;
  }
  t.diagnostic(`seed ${seed}, ${runs} attempts, ${accepted} joined, ${runs - accepted} refused ${JSON.stringify(refused)}`);
  for (const what of Object.keys(edits)) {
    t.diagnostic(`${what} in ${attempts[what]} attempts, ${edits[what]} joined`);
    assert.ok(edits[what] >= 20, what);
  }
  t.diagnostic(`${givenAgain} joined with C given to a new color`);
  t.diagnostic(`${keptColor} kept an old color over a changed body square, including ${keptWhite} that kept white after the old C was gone`);
  t.diagnostic(`${pictures} pictures, ${squares} colored squares`);
  assert.ok(givenAgain >= 20);
  assert.ok(keptColor >= keptWhite && keptWhite >= givenAgain);
  assert.ok(refused.unsure > 0);
});
