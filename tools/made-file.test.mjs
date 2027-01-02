// The file of a made companion (engine/made-file.js): its text, its name and id, and the check that
// decides which designs may run.
//   node --test tools/made-file.test.mjs
// That takes a minute or two. For a quick look, or for other skins and changes than the usual ones:
//   node tools/made-file.test.mjs --skins 200 --changed 20 --seed 3
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { play, skinsFor } from './lib/play-companion.mjs';   // (before the engine)
import { checkPlayer, cleanName, isMadeId, isOtherKind, kindOf, newMadeId, readKept, readMade, saidIn, writeMade } from '../engine/made-file.js';
import { applyPlan, PLANS } from '../engine/plans.js';
import { build } from '../maker/plans/player.js';
import { encodePng, normalize, openSkin, readSkin, SKIN_BY } from '../maker/skin/index.js';
import { randomFrom } from '../preview/gallery/random.js';
import { ANIMATION } from './lib/own-files.mjs';
import { randomSkin } from './skin/random-skins.mjs';
import { TEST_SKINS } from './skin/test-skins.mjs';

const args = process.argv.slice(2), given = (name, usual) => (args.includes(name) ? Number(args[args.indexOf(name) + 1]) : usual);
const MANY = given('--skins', 2000), CHANGED = given('--changed', 200), SEED = given('--seed', 0);

const ID = 'my-0123456789ab', SKINS = Object.keys(TEST_SKINS);
const named = design => ({ id: ID, name: 'Mia', group: 'Yours', ...design });
const player = (skin, choices) => named(build(readSkin(normalize(TEST_SKINS[skin].draw()), choices)).design);
const opened = async (skin, choices) => { const { design, source } = await openSkin(await encodePng(TEST_SKINS[skin].draw()), choices); return { design: named(design), source }; };
const byChance = n => { const { picture, eyes, arms } = randomSkin(n); return named(build(readSkin(normalize(picture), { eyes, arms })).design); };
const firstByChance = test => { for (let n = 0; n < 2000; n++) { const design = byChance(n); if (test(design)) return design; } throw new Error('No such skin'); };
const copy = value => JSON.parse(JSON.stringify(value));
const textWith = changes => JSON.stringify({ ...JSON.parse(writeMade({ design: player('gardener') })), ...changes });

// ---------- files from before ----------
// skin/saved-1.json: a companion as the first version saves it. Once an app that keeps files has been released, that
// file never changes and has to open in every later version, to the same companion. When a later import
// writes something else, a file of its own goes beside it, and readMade fills in what the older one lacks.
test('a companion saved by the first version opens, and can still be changed', async () => {
  const text = await readFile(new URL('skin/saved-1.json', import.meta.url), 'utf8'), id = 'my-courier00001';
  const made = readMade(text, { id, source: true });
  assert.deepEqual([made.problem, made.locked, made.design?.name, made.design?.body.eyes.at], [undefined, undefined, 'Courier', [[1, 4], [6, 4]]]);
  assert.equal(writeMade(made), text);
  const again = await openSkin(Uint8Array.from(Buffer.from(made.source.skin, 'base64')), { eyes: made.source.eyes, arms: made.source.arms });
  assert.ok(again.design, 'its picture opens again, to be changed');
});

// ---------- what the import makes comes out as it went in ----------

test('a skin\'s companion comes back equal and draws the same picture, with every choice of eyes and arms', async () => {
  for (const skin of SKINS) for (const eyes of ['auto', 'none', { c: 1, r: 4, w: 2, h: 2 }]) for (const arms of ['auto', 'wide', 'slim']) {
    const made = await opened(skin, { eyes, arms }), text = writeMade(made), back = readMade(text, { id: ID, source: true });
    assert.deepEqual(back, made, `${skin} ${JSON.stringify(eyes)} ${arms}`);
    assert.equal(writeMade(back), text);
  }
  for (const skin of SKINS) {
    const { design } = await opened(skin), back = readMade(writeMade({ design })).design;
    assert.equal((await play(applyPlan(back))).picture, (await play(applyPlan(design))).picture, skin);
  }
  // (Another companion's picture is another one.)
  assert.notEqual((await play(applyPlan(player('knight')))).picture, (await play(applyPlan(player('keeper')))).picture);
});

test(`${MANY} skins made up by chance all come back equal`, () => {
  const seen = { letters: 0, colors: 0, eyes: 0 };
  for (let n = SEED * MANY; n < (SEED + 1) * MANY; n++) {
    const design = byChance(n), { body } = design;
    assert.deepEqual(readMade(writeMade({ design })), { design, source: null }, `skin ${n}`);
    seen.letters = Math.max(seen.letters, Object.keys(body.palette).length);
    seen.colors = Math.max(seen.colors, new Set(Object.values(body.palette)).size);
    seen.eyes = Math.max(seen.eyes, Object.keys(body.eyes.closed || {}).length);
    for (const [what, there] of Object.entries({ paint: body.paint, keep: body.keep, neither: !body.paint && !body.keep, behind: body.behind, left: body.side.left, gaze: body.eyes.gaze, stretched: body.sized['7x14'] })) seen[what] ||= !!there;
  }
  // So many reach the limits the check has: these are no higher than what the import does.
  if (MANY < 2000) return;
  assert.equal(seen.colors, 48);
  assert.equal(seen.eyes, 40);
  assert.ok(seen.letters > 100 && Object.values(seen).every(Boolean), JSON.stringify(seen));
});

test('sleeves of every length', () => {
  const lengths = new Set();
  for (let rows = 0; rows <= 12; rows++) {
    const picture = TEST_SKINS.gardener.draw();
    for (let y = 20; y < 32; y++) for (let x = 40; x < 54; x++) picture.data.set(y < 20 + rows ? [78, 155, 71, 255] : [240, 192, 154, 255], (y * 64 + x) * 4);
    const design = named(build(readSkin(picture)).design);
    assert.deepEqual(checkPlayer(design), design);
    lengths.add(design.body.arms.sleeve);
  }
  assert.deepEqual([...lengths].sort(), [1, 2, 3, 4]);
});

test('a design without a group is put into the made ones, and the given one stays as it is', () => {
  const design = player('courier'), before = JSON.stringify(design), { group, ...without } = design;
  const checked = checkPlayer(without);
  assert.deepEqual(checked, design);
  assert.equal(writeMade({ design: without }), writeMade({ design }));
  checked.body.art[0] = ''; checked.body.palette['\u00C0'] = ''; checked.body.arms.width = 9; checked.body.side.legs.push(1); checked.body.eyes.at[0][0] = 7;
  assert.equal(JSON.stringify(design), before);
  assert.deepEqual(PLANS.player.body.side.legs, [2, 2]);
  assert.deepEqual(checkPlayer(design), design);
});

// ---------- everything else is refused ----------

// Everything in a value, by its path.
const paths = (value, path = []) => [path, ...(value && typeof value === 'object' ? Object.keys(value).flatMap(key => paths(value[key], [...path, key])) : [])];
const at = (value, path) => path.reduce((v, key) => v[key], value);
// The value with one thing in it changed: change(what's there now) gives the new one, undefined takes it out.
const changed = (value, path, change) => {
  const next = copy(value), key = path.at(-1), parent = at(next, path.slice(0, -1)), to = change(parent[key]);
  if (to !== undefined) parent[key] = to; else if (Array.isArray(parent)) parent.splice(Number(key), 1); else delete parent[key];
  return next;
};
const beside = (value, key) => { const next = JSON.parse(JSON.stringify(value).replace(/^\{/, `{${JSON.stringify(key)}:1,`)); assert.ok(Object.hasOwn(next, key)); return next; };
// What is tried with a value: [what, change].
const TYPES = [null, true, 7, 'x', [], {}];
const tries = value => [
  ['missing', () => undefined],
  ...TYPES.filter(other => JSON.stringify(other) !== JSON.stringify(value) && !(typeof other === typeof value && typeof value !== 'object')).map(other => [`${JSON.stringify(other)} instead`, () => other]),
  ...(typeof value === 'string' ? [['longer', v => v + v.at(-1)], ['shorter', v => v.slice(0, -1)], ['not text any more', v => [v]]] : []),
  ...(typeof value === 'number' ? [['more', v => v + 1], ['less', v => v - 1], ['a part more', v => v + 0.5], ['huge', () => 1e9], ['below zero', () => -5], ['as text', v => String(v)]] : []),
  ...(Array.isArray(value) ? [['longer', v => [...v, v.at(-1)]], ['shorter', v => v.slice(0, -1)], ['as an object', v => ({ ...v })], ['as an object with a length', v => ({ ...v, length: v.length })]] : []),
  ...(value && typeof value === 'object' && !Array.isArray(value) ? [['a field more', v => beside(v, 'more')], ['"__proto__" beside', v => beside(v, '__proto__')], ['"constructor" beside', v => beside(v, 'constructor')], ['in a list', v => [v]]] : []),
];

// Changes that still give a design the import could have made from another skin or another name:
// nothing in them can throw, hang or draw anywhere else.
const HARMLESS = {
  'group missing': 'it is always the same one, and is put back',
  'name longer': 'another name', 'name shorter': 'another name',
  'body.arms.sleeve less': 'clothes cover less of its arms',
  'body.eyes.closed.* missing': 'a pixel that stays while its eyes are shut',
  'body.eyes.gaze missing': 'eyes that never look to a side, as those of one color are',
  'body.eyes.gaze.*.* missing': 'a pixel that stays while its eyes look to a side',
  'body.eyes.gaze.* {} instead': 'eyes that only look to the other side',
  'body.side.left missing': 'its left side is its right one mirrored',
  'body.behind missing': 'nothing stands out around its head', 'body.side.behind missing': 'the same, side-on', 'body.side.left.behind missing': 'the same, from its left side',
  'body.behind.* missing': 'less stands out there', 'body.behind shorter': 'the same', 'body.side.behind.* missing': 'the same, side-on', 'body.side.behind shorter': 'the same',
  'body.side.left.behind.* missing': 'the same, from its left side', 'body.side.left.behind shorter': 'the same',
  'body.sized.7x14 missing': 'the engine stretches the drawing itself, as for most skins',
  'body.paint missing': 'shared skins color all of it, as for a creature', 'body.paint.* missing': 'shared skins leave that color as it is',
  'body.keep missing': 'shared skins color its eyes too', 'body.keep.* missing': 'the same, for one pixel', 'body.keep shorter': 'the same', 'body.keep [] instead': 'the same',
};
const general = path => path.join('.').replace(/(closed|gaze\.\w+)\.[^.]+$/, '$1.*').replace(/gaze\.(left|right)/, 'gaze.*').replace(/(behind|paint|keep)\.\d+$/, '$1.*');

test('every field in turn: missing, of another type, too long, too short, out of range, or with one more beside it', () => {
  // One with everything a design can have: clothes, eyes that look to a side and have a stretched drawing, two
  // different sides (in the same colors, so that one can go), things around its head. And one that is one color
  // all over, with eyes.
  const sameColors = design => !!checkPlayer(changed(design, ['body', 'side', 'left'], () => undefined));
  const everything = design => { const b = design.body; return b.paint && b.eyes.gaze && b.sized['7x14'] && b.behind && b.side.behind && b.side.left?.behind && sameColors(design); };
  const designs = { everything: firstByChance(everything), soot: player('soot', { eyes: { c: 1, r: 4, w: 2, h: 1 } }) }, passed = new Set();
  assert.ok(designs.soot.body.keep);
  let tried = 0;
  for (const design of Object.values(designs)) for (const path of paths(design)) {
    for (const [what, change] of tries(at(design, path))) {
      const next = path.length ? changed(design, path, change) : change(design), before = JSON.stringify(next), result = checkPlayer(next);
      tried++;
      if (!result) continue;
      const name = `${general(path)} ${what}`;
      passed.add(name);
      // What passes is what was given: nothing is left out or changed on the way.
      assert.deepEqual(result, { ...JSON.parse(before), group: 'Yours' }, name);
    }
  }
  assert.ok(tried > 3000, `${tried} tried`);
  assert.deepEqual([...passed].filter(name => !(name in HARMLESS)), [], 'let through, and nobody has said why');
  assert.deepEqual(Object.keys(HARMLESS).filter(name => !passed.has(name)), [], 'no longer let through');
});

// (Stretched, only some skins have a drawing of their own.)
test('stretched, a row of the head is doubled, and none of the jacket is in the face', () => {
  const design = firstByChance(({ body: { art, sized } }) => sized['7x14'] && art[7] !== art[8] && art[0] !== art[1]), stretched = change => { const d = copy(design); change(d.body.sized['7x14'].art); return checkPlayer(d); };
  assert.ok(stretched(() => {}));
  assert.equal(stretched(rows => { rows[8] = rows[9]; }), null, 'the jacket over the chin');
  assert.equal(stretched(rows => { rows[1] = rows[2] = rows[0]; }), null, 'its first row three times');
});

test('without its plan a design is no player\'s any more: it runs as a drawn one, and its file stays as it is', async () => {
  const { plan, ...design } = player('courier'), { source } = await openSkin(await encodePng(TEST_SKINS.courier.draw()), { confirmed: true });
  assert.equal(checkPlayer(design), null);
  const got = readMade(writeMade({ design, source }), { id: design.id, source: true });
  assert.deepEqual([got.design.id, got.design.name, got.design.plan, got.source, got.locked], [design.id, design.name, undefined, null, true]);
});

test('what no import writes is refused, also when each field by itself is right', () => {
  const refused = (what, change, skin = 'courier') => {
    const design = player(skin), next = change(design.body, design) ?? design;
    assert.equal(checkPlayer(next), null, what);
    assert.deepEqual(readMade(JSON.stringify({ format: 'companion', version: 1, design: next })), { problem: 'refused' }, what);
  };
  const letter = b => Object.keys(b.palette)[0], swapIn = (rows, r, c, ch) => { rows[r] = rows[r].slice(0, c) + ch + rows[r].slice(c + 1); };
  const wrong = {
    'its plan already applied': (b, d) => applyPlan(d),
    moves: (b, d) => { d.moves = { walk: 'profile' }; }, 'a move by path': (b, d) => { d.moves = { travel: ['../../runtime/clock'] }; }, does: (b, d) => { d.does = {}; }, items: (b, d) => { d.items = {}; }, shapes: (b, d) => { d.shapes = { normal: [30000, 30000, 1], side: [1, 1, 1] }; },
    skins: (b, d) => { d.skins = {}; }, about: (b, d) => { d.about = 'Hello'; }, fight: (b, d) => { d.fight = { hits: 9 }; }, colors: (b, d) => { d.colors = {}; },
    'another plan': (b, d) => { d.plan = 'giant'; }, 'a plan every object has': (b, d) => { d.plan = 'toString'; },
    'another group': (b, d) => { d.group = 'Garden'; },
    'the id of one of ours': (b, d) => { d.id = 'bit'; }, 'an id in capitals': (b, d) => { d.id = 'my-ABCDEF012345'; }, 'an id with a line end': (b, d) => { d.id = `${ID}\n`; }, 'a path as id': (b, d) => { d.id = 'my-../../../ab'; },
    'no name': (b, d) => { d.name = ''; }, 'a space as name': (b, d) => { d.name = ' '; }, 'a name that turns text around': (b, d) => { d.name = 'a\u202Eb'; }, '25 letters': (b, d) => { d.name = 'x'.repeat(25); }, 'a space at its end': (b, d) => { d.name = 'Mia '; },
    'a letter the palette doesn\'t have': b => swapIn(b.art, 3, 3, '\u014B'), 'a hole in the front': b => swapIn(b.art, 3, 3, '.'), 'a hole in an arm': b => swapIn(b.arms.art, 1, 1, '.'), 'a hole in the side of the head': b => swapIn(b.side.art, 2, 2, '.'),
    'a wider body side-on': b => swapIn(b.side.art, 9, 1, letter(b)), 'a narrower body side-on': b => swapIn(b.side.art, 9, 2, '.'),
    'a letter no drawing uses': b => { b.palette[[...Array(138).keys()].map(i => String.fromCharCode(0xC0 + i)).find(ch => !(ch in b.palette) && ch !== '\u00D7' && ch !== '\u00F7')] = b.palette[letter(b)]; },
    'a color in small letters': b => { b.palette[letter(b)] = '#abcdef'; }, 'a color by its name': b => { b.palette[letter(b)] = 'red'; }, 'an address as a color': b => { b.palette[letter(b)] = 'url(http://a.example/)'; }, 'a see-through color': b => { b.palette[letter(b)] += '80'; }, 'a color with a line end': b => { b.palette[letter(b)] += '\n'; },
    'an arm in a color it doesn\'t have': b => { b.arms.color = '#010203'; }, 'a main color that isn\'t there': b => { b.main = '\u014B'; },
    'longer arms': b => { b.arms.length = 6; }, 'higher arms': b => { b.arms.row = 7; }, 'stick arms': b => { b.arms = { row: 8, color: '#000000' }; }, 'sleeves without a row': b => { b.arms.sleeve = 0; }, 'sleeves over the hand': b => { b.arms.sleeve = 5; }, 'arms further in': b => { b.arms.at = 1; }, 'something carried': b => { b.arms.grip = 'sword'; },
    'other legs': b => { b.legs.cols = [1, 5]; }, 'three legs': b => { b.legs.art.push(b.legs.art[0]); }, 'one drawing for both legs': b => { b.legs.art = b.legs.art[0]; }, 'splayed legs': b => { b.legs.splay = { hip: 1, reach: [1, 1] }; }, 'long legs': b => { b.legs.length = 1e9; },
    'other columns for the legs': b => { b.side.legs = [1, 3]; }, 'another arm column': b => { b.side.armCol = 4; }, 'another back': b => { b.side.back = { col: 2, rows: [8, 1e9] }; },
    'a look': b => { b.variants = { open: { art: b.art } }; }, 'a look from the side': b => { b.side.variants = {}; }, 'a neck': b => { b.side.neck = {}; }, 'a loop': b => { b.cycle = {}; }, 'sizes side-on': b => { b.side.sized = {}; },
    'eyes of the engine': b => { b.eyes = { style: 'pupil', at: [[1, 4], [5, 4]] }; }, 'an eye in the other half': b => { b.eyes.at = [[4, 4], [3, 4]]; }, 'eyes that aren\'t mirrored': b => { b.eyes.at = [[1, 4], [5, 4]]; }, 'eyes on the body': b => { b.eyes.at = [[1, 9], [6, 9]]; },
    'eyes that look but never shut': b => { delete b.eyes.closed; }, 'something else that moves with the eyes': b => { b.eyes.gaze = { left: { [b.art[0][0]]: b.art[1][1] }, right: {} }; },
    'a cape': b => { b.behind = [[-2, 6, ['xx', 'xx']]]; }, 'a tall hat': b => { b.behind = [[0, -2, [b.art[0], b.art[0]]]]; }, 'the same place twice': b => { b.behind = [b.behind[0], b.behind[0]]; }, 'places in another order': b => { b.behind.reverse(); }, 'a place with nothing in it': b => { b.behind[0][2] = ['........']; }, 'nothing around the head, as a list': b => { b.behind = []; },
    'a row of the body among those of the head, landing': b => { const { art } = b.sized['9x12']; art[2] = art[10]; }, 'the head\'s rows in another order, lying': b => { b.sized['9x11'].art.splice(0, 7, ...b.sized['9x11'].art.slice(0, 7).reverse()); }, 'a row of the jacket over the chin, landing': b => { const { art } = b.sized['9x12']; art[6] = art[7]; }, 'the same, lying': b => { const { art } = b.sized['9x11']; art[6] = art[7]; }, 'the jacket\'s rows a row higher, lying': b => { const { art } = b.sized['9x11']; art.splice(6, 5, ...b.sized['9x12'].art.slice(7)); },
    'a row of the face three times, landing': b => { const { art } = b.sized['9x12']; art[1] = art[2] = art[3]; }, 'a pixel of its own, landing': b => { const { art } = b.sized['9x12']; swapIn(art, 1, 1, [...b.art.slice(0, 8).join('')].find(ch => ch !== art[1][1])); },
    'another size': b => { b.sized['10x10'] = { art: Array(10).fill(letter(b).repeat(10)) }; }, 'only one size': b => { delete b.sized['9x11']; },
    'the plan\'s letters painted': b => { b.paint.unshift('\u0240'); }, 'one letter on the body and the legs': b => { for (const rows of [...b.legs.art, b.legs.sideArt]) swapIn(rows, 0, 0, b.main); }, 'a letter of the body on the head': b => swapIn(b.art, 0, 0, b.main), 'a letter of the head on an arm': b => swapIn(b.arms.art, 0, 0, b.art[0][0]),
    'a letter of the legs around the head': b => { const at = b.behind[0][2]; swapIn(at, 0, at[0].search(/[^.]/), b.legs.art[0][0][0]); }, 'eyes that shut in a color of the body': b => { b.eyes.closed[Object.keys(b.eyes.closed)[0]] = b.main; }, 'legs in the picture for lying': b => swapIn(b.sized['9x11'].art, 7, 5, b.legs.art[0][0][0]),
    'painted twice': b => { b.paint.unshift(b.paint[0]); }, 'painted and left': b => { b.keep = [letter(b)]; }, 'arms and legs not painted': b => { b.paint = b.paint.slice(0, -2); },
  };
  for (const [what, change] of Object.entries(wrong)) refused(what, change);
  // Letters: the plan's own, plain ones, the two signs between the accented ones, and one further than the import goes.
  for (const ch of ['\u0240', '\u024F', 'A', '0', '@', '\u00D7', '\u00F7', '\u01DC', '__proto__', 'constructor']) {
    refused(`the letter ${ch}`, (b, d) => { const old = b.main, next = JSON.parse(JSON.stringify(d).replaceAll(old, ch.length === 1 ? ch : old)); if (ch.length > 1) next.body.palette = beside(next.body.palette, ch); return next; });
  }
  // One color more than the import keeps.
  refused('49 colors', () => {
    const d = firstByChance(({ body }) => new Set(Object.values(body.palette)).size === 48), { palette, arms: a, legs } = d.body, colors = Object.values(palette);
    assert.ok(checkPlayer(d));
    const twice = Object.keys(palette).find(ch => colors.filter(hex => hex === palette[ch]).length > 1 && ![a.color, a.hand, legs.color, legs.foot].includes(palette[ch]));
    palette[twice] = '#010203';
    assert.equal(new Set(Object.values(palette)).size, 49);
    return d;
  });
  // Eyes that shut: at least a pixel for each, and no more than two eyes have from all sides. Only these can look to a side.
  const onHead = ({ body }) => [...new Set(body.art.slice(0, 8).join('') + body.side.art.slice(0, 8).join(''))];
  const plain = firstByChance(design => !design.body.eyes.closed && onHead(design).length > 40), some = onHead(plain);
  const shutting = n => { const d = copy(plain); d.body.eyes.closed = Object.fromEntries(some.slice(0, n).map(ch => [ch, some[0]])); return d; };
  for (const n of [2, 40]) assert.ok(checkPlayer(shutting(n)), `${n} that shut`);
  for (const n of [0, 1, 41]) refused(`${n} that shut`, () => shutting(n));
  refused('eyes that look to a side without shutting', () => { const d = copy(plain); d.body.eyes.gaze = { left: {}, right: {} }; return d; });
  for (const design of [null, undefined, 1, 'x', [], {}, { plan: 'player' }, named({}), named({ plan: 'player', body: null }), Object.create(player('knight'))]) assert.equal(checkPlayer(design), null);
});

// Each of these once got through a looser check, and then the engine or applyPlan threw or drew something else.
test('bodies that look right but would stop the engine', () => {
  const leftToo = b => { b.side.left = { art: copy(b.side.art), arm: copy(b.arms.sideArt), leg: copy(b.legs.sideArt) }; }, both = player('courier');
  const eyesAt = (b, c, r) => { b.eyes.at = [[c, r], [7 - c, r]]; b.side.eyes = [[6, r]]; };
  leftToo(both.body);
  eyesAt(both.body, 0, 7);
  assert.ok(checkPlayer(both));   // (a left side without eyes of its own is fine, and eyes in the lowest corner)
  const list = values => ({ ...values }), wrong = {
    'side.legs with numbered keys': b => { b.side.legs = list(b.side.legs); }, 'legs.cols with numbered keys': b => { b.legs.cols = list(b.legs.cols); }, 'back.rows with numbered keys': b => { b.side.back.rows = list(b.side.back.rows); },
    'back as a list': b => { b.side.back = [2, [8, 12]]; }, 'art with numbered keys': b => { b.art = list(b.art); }, 'legs.art with numbered keys': b => { b.legs.art = list(b.legs.art); }, 'behind with numbered keys': b => { b.behind = list(b.behind); },
    'eyes without at': b => { delete b.eyes.at; }, 'eyes with only a style': b => { b.eyes = { style: 'none' }; }, 'eyes at null': b => { b.eyes.at = null; }, 'eyes at nothing': b => { b.eyes.at = []; }, 'eyes with numbered keys': b => { b.eyes.at = list(b.eyes.at); }, 'one eye with numbered keys': b => { b.eyes.at[1] = list(b.eyes.at[1]); }, 'one eye only': b => { b.eyes.at.pop(); }, 'eyes null': b => { b.eyes = null; }, 'no eyes': b => { delete b.eyes; },
    'no eyes side-on': b => { delete b.side.eyes; }, 'eyes side-on null': b => { b.side.eyes = null; }, 'eyes side-on at nothing': b => { b.side.eyes = []; }, 'eyes side-on with numbered keys': b => { b.side.eyes = list(b.side.eyes); }, 'one eye side-on with numbered keys': b => { b.side.eyes[0] = list(b.side.eyes[0]); }, 'one place without its list': b => { b.side.eyes = b.side.eyes[0]; },
    'two eyes side-on': b => { b.side.eyes.push([...b.side.eyes[0]]); }, 'an eye side-on with three numbers': b => { b.side.eyes[0].push(1); }, 'an eye side-on in another column': b => { b.side.eyes[0][0] = 5; }, 'an eye side-on below the head': b => { b.side.eyes[0][1] = 8; }, 'an eye side-on above the head': b => { b.side.eyes[0][1] = -1; }, 'an eye side-on between two rows': b => { b.side.eyes[0][1] += 0.5; }, 'an eye side-on in a text': b => { b.side.eyes[0][1] = String(b.side.eyes[0][1]); }, 'eyes side-on higher than in front': b => { b.side.eyes[0][1]--; }, 'both views\' eyes below the head': b => eyesAt(b, 1, 8), 'both above it': b => eyesAt(b, 1, -1), 'both between two rows': b => eyesAt(b, 1, 4.5), 'both in a text': b => eyesAt(b, 1, '4'), 'eyes beside the head': b => eyesAt(b, -1, 4), 'eyes that changed places': b => eyesAt(b, 5, 4),
    'eyes on the left side': b => { leftToo(b); b.side.left.eyes = copy(b.side.eyes); },
    'an empty palette': b => { b.palette = {}; }, 'no palette': b => { delete b.palette; }, 'palette null': b => { b.palette = null; }, 'the palette as a list': b => { b.palette = Object.values(b.palette); },
    'main not in the palette': b => { b.main = '\u0100'; b.palette = Object.fromEntries(Object.entries(b.palette).filter(([ch]) => ch !== '\u0100')); }, 'no main': b => { delete b.main; }, 'main null': b => { b.main = null; }, 'main that every object has': b => { b.main = 'constructor'; }, 'main in a list': b => { b.main = [b.main]; },
    'paint as a text': b => { b.paint = b.paint.slice(0, -2).join(''); }, 'paint with numbered keys': b => { b.paint = list(b.paint); }, 'paint null': b => { b.paint = null; }, 'a list in paint': b => { b.paint[0] = [b.paint[0]]; },
    'keep as an object': b => { delete b.paint; b.keep = { 0: b.main }; }, 'keep as a text': b => { delete b.paint; b.keep = b.main; }, 'keep null': b => { delete b.paint; b.keep = null; },
    'eyes of the wrong kind in a size': b => { b.sized['9x12'].eyes = { 0: [1, 4] }; }, 'eyes in a size': b => { b.sized['9x11'].eyes = [[1, 4], [7, 4]]; }, 'sizes as a list': b => { b.sized = Object.values(b.sized); }, 'a size as a list of rows': b => { b.sized['9x12'] = b.sized['9x12'].art; },
    'a skin of its own with another sword': (b, d) => { d.skins = { mine: { label: 'Mine', items: { sword: { art: ['x'.repeat(5000)] } } } }; },
    'a skin of its own with other limbs': (b, d) => { d.skins = { mine: { label: 'Mine', body: { ...copy(b), arms: { ...copy(b.arms), length: 1e9 }, legs: { ...copy(b.legs), width: 1e9 } } } }; },
    'one of the shared skins with other limbs': (b, d) => { d.skins = { gold: { body: copy(b) } }; }, 'no skins of its own': (b, d) => { d.skins = {}; }, 'skins in the body': b => { b.skins = {}; },
  };
  for (const [what, change] of Object.entries(wrong)) {
    const design = player('courier');
    change(design.body, design);
    assert.equal(checkPlayer(design), null, what);
    assert.deepEqual(readMade(JSON.stringify({ format: 'companion', version: 1, design })), { problem: 'refused' }, what);
  }
});

// ---------- what passes runs ----------

test('a drawing with something wrong in it doesn\'t run through unnoticed', async () => {
  const full = applyPlan(player('gardener')), without = copy(full), short = copy(full);
  delete without.body.palette[full.body.legs.art[0][0][0]];
  short.body.side.art = [];
  await play(full);
  await assert.rejects(play(without), /No color/);
  await assert.rejects(play(short));
});

test(`${CHANGED} designs changed by chance that still pass run without an error`, async () => {
  const chance = randomFrom(20 + SEED), below = n => Math.floor(chance() * n), any = list => list[below(list.length)];
  const starts = [...SKINS.map(skin => player(skin)), ...Array.from({ length: 24 }, (_, n) => byChance((SEED * 24 + n) * 3 + 2))];
  const isDrawing = v => Array.isArray(v) && v.length > 0 && v.every(row => typeof row === 'string') && v[0].length > 1;
  const kinds = {
    // Two pixels of a drawing change places.
    pixels: d => { const rows = at(d, any(paths(d.body).filter(p => isDrawing(at(d.body, p))).map(p => ['body', ...p]))), r = below(rows.length), q = below(rows.length), c = below(rows[0].length); [rows[r], rows[q]] = [rows[r].slice(0, c) + rows[q][c] + rows[r].slice(c + 1), rows[q].slice(0, c) + rows[r][c] + rows[q].slice(c + 1)]; },
    color: d => { const hex = any(Object.values(d.body.palette)), next = '#' + [0, 0, 0].map(() => below(256).toString(16).padStart(2, '0')).join('').toUpperCase(); return JSON.parse(JSON.stringify(d).replaceAll(hex, next)); },
    limbs: d => { d.body.arms.sleeve = below(7) - 1; for (const [part, key] of [['arms', 'color'], ['arms', 'hand'], ['legs', 'color'], ['legs', 'foot']]) if (below(2)) d.body[part][key] = any(Object.values(d.body.palette)); },
    eyes: d => { const c = below(5), r = below(9); d.body.eyes.at = [[c, r], [7 - c, r]]; },
    lids: d => { const { closed, gaze } = d.body.eyes, all = Object.keys(d.body.palette); if (closed) closed[any(Object.keys(closed))] = any(all); if (closed && gaze) gaze[any(['left', 'right'])][any(Object.keys(closed))] = any(Object.keys(closed)); },
    main: d => { d.body.main = any(Object.keys(d.body.palette)); },
    // Something taken out, or doubled, anywhere.
    less: d => changed(d, any(paths(d).slice(1)), () => undefined),
    more: d => changed(d, any(paths(d).slice(1)), v => (Array.isArray(v) ? [...v, v[0]] : typeof v === 'number' ? v + below(3) - 1 : v)),
  };
  const passed = {}, begun = new Set();
  let n = 0, refused = 0;
  while (n < CHANGED) {
    const start = any(starts);
    let design = copy(start);
    const used = [...Array.from({ length: below(4) }, () => any(Object.keys(kinds).slice(0, -2))), any(['less', 'more'])];   // (these last: the others need the whole design)
    for (const kind of used) design = kinds[kind](design) ?? design;
    const checked = JSON.stringify(design) === JSON.stringify(start) ? null : checkPlayer(design);
    if (!checked) { refused++; assert.ok(refused < 20000); continue; }
    const full = applyPlan(readMade(writeMade({ design: checked })).design), skin = n % 3 ? 'original' : any(skinsFor(full));
    const { seen } = await play(full, { skin }).catch(err => { throw new Error(`${used.join(' ')}, ${skin}: ${JSON.stringify(checked)}`, { cause: err }); });
    for (const what of seen) begun.add(what);
    for (const kind of used) passed[kind] = (passed[kind] || 0) + 1;
    n++;
  }
  if (CHANGED < 200) return;
  assert.deepEqual(Object.keys(passed).sort(), Object.keys(kinds).sort(), 'every kind of change is among those that passed');
  for (const what of ['stands front 1', 'stands side 1', 'stands side -1', 'walks side 1', 'walks side -1', 'asleep']) assert.ok(begun.has(what), what);
});

test('the check answers at once, for a good file and for the worst of 256 KiB', async () => {
  const { design, source } = await opened('courier'), good = writeMade({ design, source }), LIMIT = 256 * 1024, bytes = Buffer.byteLength;
  const full = make => { let n = 1; while (bytes(make(n * 2)) <= LIMIT) n *= 2; for (let step = n / 2; step >= 1; step /= 2) if (bytes(make(n + step)) <= LIMIT) n += step; return make(n); };
  const fileWith = change => { const d = copy(design); change(d); return JSON.stringify({ format: 'companion', version: 1, design: d }); };
  const many = (n, of) => Array.from({ length: n }, (_, i) => of(i));
  const texts = {
    good,
    'a palette of many letters': full(n => fileWith(d => { d.body.palette = Object.fromEntries(many(n, i => [`k${i}`, '#000000'])); })),
    'a long list of paint': full(n => fileWith(d => { d.body.paint = many(n, () => '\u00C0'); })),
    'a list of paint without end': full(n => fileWith(d => { d.body.paint = [...many(n, String), 'arms', 'legs']; })),
    'a long name': full(n => fileWith(d => { d.name = 'x'.repeat(n); })), 'a name of marks': full(n => fileWith(d => { d.name = 'e' + '\u0301'.repeat(n); })), 'a name of joined people': full(n => fileWith(d => { d.name = '\u{1F468}\u200D'.repeat(n); })), 'a name of spaces': full(n => fileWith(d => { d.name = 'a' + ' '.repeat(n) + 'b'; })),
    'a long row': full(n => fileWith(d => { d.body.art[0] = '\u00C0'.repeat(n); })), 'many rows': full(n => fileWith(d => { d.body.art = many(n, () => ''); })), 'many things around the head': full(n => fileWith(d => { d.body.behind = many(n, () => [0, -1, ['........']]); })),
    'many shut letters': full(n => fileWith(d => { d.body.eyes.closed = Object.fromEntries(many(n, i => [`k${i}`, 'x'])); })),
    'many fields': full(n => fileWith(d => { Object.assign(d, Object.fromEntries(many(n, i => [`k${i}`, 0]))); })),
    'lists in lists': full(n => fileWith(d => { d.body.art = 0; }).replace('"art":0', `"art":${'['.repeat(n)}${']'.repeat(n)}`)),
    'a long source': full(n => writeMade({ design, source: { ...source, skin: source.skin + 'A'.repeat(4 * n) } })),
    // What a person added to it, and the paint in its body.
    'many colors to paint with': full(n => writeMade({ design, source: { ...source, colors: Object.fromEntries(many(n, i => [`k${i}`, '#000000'])) } })), 'many colors that go along': full(n => writeMade({ design, source: { ...source, colors: { a: '#000000' }, follows: Object.fromEntries(many(n, i => [`k${i}`, { part: 'arm', color: '#000000' }])) } })),
    'many painted parts': full(n => writeMade({ design, source: { ...source, painted: { front: Object.fromEntries(many(n, i => [`k${i}`, ['..']])) } } })), 'a long painted row': full(n => writeMade({ design, source: { ...source, painted: { front: { head: ['.'.repeat(n), ...Array(7).fill('........')] } } } })),
    'a list of no animations': full(n => writeMade({ design, source: { ...source, plays: many(n, () => null) } })), 'one animation again and again': full(n => writeMade({ design, source: { ...source, colors: ANIMATION.colors, plays: many(n, () => ANIMATION.play) } })),
    'many animations with a wrong end': full(n => writeMade({ design, source: { ...source, colors: ANIMATION.colors, plays: many(n, i => ({ ...ANIMATION.play, id: `my-${String(i).padStart(12, '0')}`, pictures: [...ANIMATION.play.pictures, null] })) } })), 'many picks': full(n => writeMade({ design, source: { ...source, picks: { idle: many(n, i => `my-${String(i).padStart(12, '0')}`) } } })),
    'many colors in the body': full(n => fileWith(d => { d.body.ink = { colors: Object.fromEntries(many(n, i => [`k${i}`, '#000000'])), drawings: {}, follows: {} }; })), 'many grids in it': full(n => fileWith(d => { d.body.ink = { colors: { a: '#000000' }, drawings: { front: d.body.art.map(row => 'a'.repeat(row.length)), ...Object.fromEntries(many(n, i => [`leg.${i}`, d.body.legs.art[0].map(() => '....')])) }, follows: {} }; })),
    'a source of many fields': full(n => writeMade({ design, source: Object.fromEntries(many(n, i => [`k${i}`, 0])) })),
  };
  for (const [what, text] of Object.entries(texts)) {
    assert.ok(what === 'good' || (bytes(text) > LIMIT * 0.9 && bytes(text) <= LIMIT), what);
    let best = Infinity;
    for (let i = 0; i < 5; i++) { const t = performance.now(); readMade(text, { source: true }); best = Math.min(best, performance.now() - t); }
    if (process.env.TIMES) console.log(what, bytes(text), best.toFixed(2));
    assert.ok(best < 100, `${what}: ${best} ms`);                   // (a few on a normal computer, up to 30 on one of GitHub's with much else to do)
  }
  assert.equal(readMade(good, { source: true }).locked, undefined);
});

// ---------- the text ----------

test('the same companion gives the same text, whatever order its fields came in, and the design\'s part depends on the design alone', async () => {
  const { design, source } = await opened('courier'), other = (await opened('knight')).source;
  const turned = value => (Array.isArray(value) ? value.map(turned) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).reverse().map(([k, v]) => [k, turned(v)])) : value);
  const text = writeMade({ design, source });
  assert.equal(writeMade({ design: turned(design), source: turned(source) }), text);
  assert.ok(text.startsWith('{"format":"companion","version":1,"design":{'));
  const part = t => t.slice(0, t.lastIndexOf(',"source":')), alone = writeMade({ design });
  assert.equal(part(text), alone.slice(0, -1));
  for (const next of [other, { ...source, arms: 'slim' }, { ...source, eyes: { h: 1, w: 1, r: 2, c: 1 } }]) assert.equal(part(writeMade({ design, source: next })), part(text));
  assert.equal(writeMade({ design, source: null }), alone);
  assert.notEqual(writeMade({ design: { ...design, name: 'Leo' } }), alone);
});

test('damaged, newer, refused', () => {
  const good = writeMade({ design: player('gardener') }), problem = text => readMade(text).problem;
  assert.equal(problem(good), undefined);
  assert.equal(problem(` \n${good}\n`), undefined);
  for (const text of ['', ' ', '{', 'null', 'true', '1', '"x"', '[]', '{}', `[${good}]`, `\uFEFF${good}`, good.slice(0, -1), good + 'x', null, undefined, 5, {}, [good], Symbol('x')]) assert.deepEqual(readMade(text), { problem: 'damaged' }, String(text));
  for (const format of [undefined, null, 'Companion', 'picture', 1, ['companion']]) assert.equal(problem(textWith({ format })), 'damaged');
  for (const version of [undefined, null, 0, -1, 0.5, 1.5, '1', '2', [1], true, {}]) assert.equal(problem(textWith({ version })), 'damaged', JSON.stringify(version));
  for (const version of [2, 3, 1e9, 1e300]) assert.deepEqual(readMade(textWith({ version, design: 'whatever comes then' })), { problem: 'newer' });
  // A version is what its number is worth, however it is written; one too high to count with is a higher one.
  const written = version => good.replace('"version":1', `"version":${version}`);
  for (const version of ['1.0', '1e0', '10e-1']) assert.equal(problem(written(version)), undefined, version);
  for (const version of ['2.0', '0.2e1', '1e400']) assert.equal(problem(written(version)), 'newer', version);
  for (const version of ['1.5', '-1e400', '1e-400']) assert.equal(problem(written(version)), 'damaged', version);
  assert.equal(problem(textWith({ version: 2, format: 'x' })), 'damaged');
  for (const design of [undefined, null, 1, 'x', [], [player('gardener')]]) assert.equal(problem(textWith({ design })), 'damaged');
  assert.equal(problem(textWith({ design: {} })), 'refused');
  // In bytes, not in characters.
  assert.equal(problem(good + ' '.repeat(256 * 1024 - Buffer.byteLength(good))), undefined);
  assert.equal(problem(good + ' '.repeat(256 * 1024 - Buffer.byteLength(good) + 1)), 'damaged');
  const name = wide => writeMade({ design: player('gardener'), source: { name: wide } });
  const room = 256 * 1024 - Buffer.byteLength(name(''));
  assert.equal(problem(name('é'.repeat(room >> 1))), undefined);
  assert.equal(problem(name('é'.repeat((room >> 1) + 1))), 'damaged');
});

test('whom a skin or an animation is for, and what it\'s called, as far as a file says so that can\'t be read', () => {
  const said = its => { const { for: whose, name } = saidIn(typeof its === 'string' ? its : JSON.stringify({ version: 99, ...its })); return [whose, name]; };
  assert.deepEqual([said({ format: 'companion-animation', for: 'bit', play: { name: ' Hop ' } }), said({ format: 'companion-skin', for: 'bit', skin: { name: 'Sunset' } })], [['bit', 'Hop'], ['bit', 'Sunset']]);
  assert.deepEqual([said({ format: 'companion-animation', for: 5, play: null }), said({ format: 'companion-animation', for: 'bit', play: { name: '\n' } }), said({ format: 'later', play: { name: 'Hop' } })], [[null, null], ['bit', null], [null, null]]);
  for (const text of ['', '{', 'null', '{}', undefined]) assert.deepEqual(saidIn(text), { for: null, name: null }, String(text));
});

test('what kind of file it is, and whether that is another kind than a companion', () => {
  const others = ['{"format":"companion-skin","version":1}', '{"format":"later","version":9}'], damaged = ['', '{', '{}', '{"format":"companion"}', '{"format":"Skin","version":1}'];
  assert.deepEqual([...others, ...damaged, '{"format":"companion","version":2}'].map(isOtherKind), [true, true, false, false, false, false, false, false]);
  const good = writeMade({ design: player('gardener') });
  assert.equal(kindOf(good), 'companion');
  for (const [format, version] of [['companion', 1], ['companion', 2], ['companion-skin', 1], ['companion-song', 7], ['a'.repeat(32), 1], ['-', 1]]) assert.equal(kindOf(JSON.stringify({ version, format })), format);
  assert.equal(kindOf('{"format":"later","version":1e400}'), 'later');
  for (const text of ['', '{', 'null', '[]', '{}', '"companion"', '{"format":"companion"}', '{"version":1}', undefined, null, 5]) assert.equal(kindOf(text), null, String(text));
  for (const format of ['', 'Companion', 'companion ', 'companion\n', 'companion2', 'a'.repeat(33), 1, null, ['companion']]) assert.equal(kindOf(JSON.stringify({ format, version: 1 })), null, JSON.stringify(format));
  for (const version of [0, -1, 1.5, '1', null, true, [1]]) assert.equal(kindOf(JSON.stringify({ format: 'later', version })), null, JSON.stringify(version));
});

test('the design has to have the id its file is kept under', () => {
  const text = writeMade({ design: player('gardener') });
  assert.equal(readMade(text, { id: ID }).design.id, ID);
  for (const id of ['my-0123456789ac', '', 'bit', null, 5]) assert.deepEqual(readMade(text, { id }), { problem: 'refused' });
});

// ---------- the source ----------

test('without a source, or with a bad one, the design is there all the same', async () => {
  const { design, source } = await opened('courier'), read = next => readMade(textWithSource(next), { source: true });
  const textWithSource = next => JSON.stringify({ ...JSON.parse(writeMade({ design })), source: next });
  assert.deepEqual(readMade(writeMade({ design }), { source: true }), { design, source: null });
  assert.deepEqual(read(null), { design, source: null });
  assert.deepEqual(read(source), { design, source });
  assert.deepEqual(readMade(textWithSource(source)), { design, source: null });           // (not asked for)
  // Something is there that can't be read: it would be lost by writing the file again.
  const bad = { 'a list': [], 'a text': 'x', false: false, empty: {}, ...Object.fromEntries(Object.keys(source).map(key => { const { [key]: _, ...rest } = source; return [`no ${key}`, rest]; })) };
  for (const [key, values] of Object.entries({
    plan: ['giant', null, 1], by: [0, -1, 1.5, '1', null, 1e300], arms: ['thin', null, 1, []],
    skin: ['', 'x', 1, null, 'data:image/png;base64,' + source.skin, source.skin.slice(0, -1), source.skin + '\n', source.skin.slice(4), source.skin.replace(/.{4}$/, '<b>x'), 'iVBORw0KGgo' + 'A'.repeat(32 * 1024 - 7), 'iVBORw0KGgoAA', 'iVBORw0KGgoA===='],
    eyes: ['found', null, 1, [], {}, { c: 1, r: 4, w: 2 }, { c: 1, r: 4, w: 2, h: 1, more: 1 }, { c: 1, r: 4, w: 2, h: 5 }, { c: 2, r: 4, w: 3, h: 1 }, { c: 1.5, r: 4, w: 1, h: 1 }, { c: '1', r: 4, w: 1, h: 1 }, { c: -1, r: 4, w: 1, h: 1 }],
  })) for (const value of values) bad[`${key} ${JSON.stringify(value)?.slice(0, 40)}`] = { ...source, [key]: value };
  for (const [what, next] of Object.entries(bad)) assert.deepEqual(read(next), { design, source: null, locked: true }, what);
});

test('what this version would lose by writing the file again locks it', async () => {
  const { design, source } = await opened('courier'), file = JSON.parse(writeMade({ design, source })), read = (changes, options = { source: true }) => readMade(JSON.stringify({ ...file, ...changes }), options);
  assert.equal(source.by, SKIN_BY);                                                          // today's import isn't newer than what the file's reader knows ...
  assert.equal(read({}).locked, undefined);
  assert.deepEqual(read({ source: { ...source, by: SKIN_BY + 1 } }), { design, source: { ...source, by: SKIN_BY + 1 }, locked: true });   // ... and the next one is
  assert.deepEqual(read({ source: { ...source, pixels: [] } }), { design, source, locked: true });
  assert.deepEqual(read({ draft: null }), { design, source, locked: true });
  assert.deepEqual(readMade(JSON.stringify(beside(file, '__proto__')), { source: true }), { design, source, locked: true });
  // Also for a page that doesn't ask for the source.
  assert.deepEqual(read({ source: { ...source, by: SKIN_BY + 1 } }, {}), { design, source: null, locked: true });
});

test('what the build gave: the file says it, and knows when somebody changed that', async () => {
  const { design, source } = await opened('courier'), text = writeMade({ design, source, built: true }), file = JSON.parse(text), read = its => readMade(JSON.stringify(its), { source: true });
  assert.deepEqual(Object.keys(file), ['format', 'version', 'design', 'built', 'source']);
  assert.match(file.built, /^[a-z0-9]{11}$/);
  assert.deepEqual(readMade(text, { source: true }), { design, source, built: true });
  assert.equal(writeMade(readMade(text, { source: true })), text);
  // Without the field it is as it always was, and nobody who doesn't ask for the source hears of it.
  assert.equal(writeMade({ design, source }), text.replace(`"built":"${file.built}",`, ''));
  assert.deepEqual([readMade(writeMade({ design, source }), { source: true }), readMade(text)], [{ design, source }, { design, source: null }]);
  // Another order of its fields, another id, another name and another source are the same build. Any other change isn't.
  const turned = value => (Array.isArray(value) ? value.map(turned) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).reverse().map(([key, its]) => [key, turned(its)])) : value);
  for (const its of [turned(file), { ...file, design: { ...design, id: 'my-000000000001', name: 'Ada' } }, { ...file, source: { ...source, arms: 'slim' } }]) assert.equal(read(its).built, true);
  const [letter] = Object.keys(design.body.palette), other = { ...design, body: { ...design.body, palette: { ...design.body.palette, [letter]: '#123456' } } }, changed = read({ ...file, design: other });
  assert.deepEqual(changed, { design: other, source, built: file.built });
  assert.equal(writeMade(changed), JSON.stringify({ ...file, design: JSON.parse(writeMade({ design: other })).design }));
  // What can't be such a mark says nothing, and is no reason to leave the file alone. A second one is.
  for (const built of [null, true, 5, '', 'A', 'a'.repeat(17), {}, [file.built]]) assert.deepEqual(read({ ...file, built }), { design, source }, JSON.stringify(built));
  assert.deepEqual(readKept(text.replace('"built":', '"built":"a","built":')), { problem: 'damaged' });
});

test('a source\'s eyes are taken exactly where the import takes them', async () => {
  const { design, source } = await opened('soot'), normal = normalize(TEST_SKINS.soot.draw());
  let fine = 0;
  for (let w = 0; w <= 4; w++) for (let h = 0; h <= 5; h++) for (let c = -1; c <= 4; c++) for (let r = -1; r <= 8; r++) {
    const eyes = { c, r, w, h };
    let opens = true;
    try { readSkin(normal, { eyes }); } catch (err) { assert.ok(err instanceof RangeError); opens = false; }
    assert.equal(!!readMade(writeMade({ design, source: { ...source, eyes } }), { source: true }).source, opens, JSON.stringify(eyes));
    fine += opens;
  }
  assert.equal(fine, 234);
});

// ---------- its id and its name ----------

test('ids: "my-" and 12 letters or digits, each time another one', () => {
  const ids = Array.from({ length: 2000 }, newMadeId);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.every(id => isMadeId(id) && /^my-[a-z0-9]{12}$/.test(id)));
  assert.equal(new Set(ids.flatMap(id => [...id.slice(3)])).size, 36);
  for (const id of ['', 'bit', 'my-', 'my-0123456789a', 'my-0123456789abc', 'my-0123456789aB', 'my-0123456789a\n', 'xmy-0123456789ab', 'my-0123456789a.', null, 5, [ID]]) assert.equal(isMadeId(id), false, String(id));
});

const FAMILY = '\u{1F468}\u200D\u{1F469}\u200D\u{1F467}\u200D\u{1F466}', PIRATE = '\u{1F3F4}\u200D\u2620\uFE0F', CODER = '\u{1F469}\u{1F3FD}\u200D\u{1F4BB}', HEART = '\u2764\uFE0F\u200D\u{1F525}';
const SCOTLAND = '\u{1F3F4}\u{E0067}\u{E0062}\u{E0073}\u{E0063}\u{E0074}\u{E007F}', GERMANY = '\u{1F1E9}\u{1F1EA}', PERSIAN = '\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645', HINDI = '\u0915\u094D\u200D\u0937';
const NAMES = [
  ['Mia', 'Mia'], ['  Mia   the\tgreat \n', 'Mia the great'], ['\u00A0Mia\u3000Lu\u2028', 'Mia Lu'], ['J\u00FCrgen \u0416\u0435\u043D\u044F \u5C0F\u660E', 'J\u00FCrgen \u0416\u0435\u043D\u044F \u5C0F\u660E'],
  ['a\u0000b\u0007c\u007Fd\u0085e', 'abcde'], ['\u202Eevil\u202C \u2066x\u2069\u200E\u200F\u061C', 'evil x'], ['\uFEFFM\uFEFFi\u200Ba\u00AD\u2060', 'Mia'], ['a\u200Db\u200Cc\u200D', 'abc'], ['x\uD800y\uDC00', 'xy'], ['Mia\u{E0041}\u{E0042}', 'Mia'],
  ...[FAMILY, PIRATE, CODER, HEART, SCOTLAND, GERMANY, PERSIAN, HINDI, '\u0645\u062D\u0645\u062F', '<b>&amp;"\'\\'].map(name => [name, name]),
  ['x'.repeat(24), 'x'.repeat(24)], ['x'.repeat(25), 'x'.repeat(24)], [`${'x'.repeat(23)} y`, 'x'.repeat(23)],
  [FAMILY.repeat(25), FAMILY.repeat(24)], ['e\u0301'.repeat(25), 'e\u0301'.repeat(24)], [GERMANY.repeat(30), GERMANY.repeat(24)],
  ['', ''], ['   ', ''], ['\u200D\u200D', ''], ['\u202E', ''], ['\u3164\u115F\u2800', ''], ['\u0301', ''], ['\uFE0F', ''], ['e' + '\u0301'.repeat(5000), ''], [null, ''], [undefined, ''], [5, ''], [['Mia'], '']];

test('names: at most 24 characters as a person counts them, nothing that doesn\'t show', () => {
  for (const [given, name] of NAMES) assert.equal(cleanName(given), name, JSON.stringify(given));
});

test('without the browser\'s own way to count characters the names come out the same', async () => {
  const { Segmenter } = Intl;
  delete Intl.Segmenter;
  try {
    const { cleanName: without } = await import('../engine/made-name.js?without');
    for (const [given, name] of NAMES) assert.equal(without(given), name, JSON.stringify(given));
  } finally { Object.defineProperty(Intl, 'Segmenter', { value: Segmenter, configurable: true, writable: true }); }
});

test('a cleaned name stays as it is, and a file takes exactly the cleaned ones', () => {
  const chance = randomFrom(5), below = n => Math.floor(chance() * n), design = player('gardener');
  const parts = ['a', 'B', ' ', '\u200D', '\u200C', '\u0301', '\uFE0F', '\u094D', '\u0915', '\u0645', '\u{1F468}', '\u{1F469}', '\u2620', '\u{1F3FD}', '\u{1F3F4}', '\u{E0067}', '\u{E0062}', '\u{E007F}', '\u{1F1E9}', '\u202E', '\u0000', '\t', '\uD83D', '\uDC68', '\u3164', '\u1100', '\u1161', '\u0E33', '\u0903'];
  let kept = 0;
  for (let i = 0; i < 20000; i++) {
    const name = Array.from({ length: 1 + below(i % 2 ? 8 : 60) }, () => parts[below(parts.length)]).join(''), clean = cleanName(name);
    assert.equal(cleanName(clean), clean, JSON.stringify(name));
    if (i % 20) continue;
    const taken = !!readMade(writeMade({ design: { ...design, name } })).design;
    assert.equal(taken, name !== '' && clean === name, JSON.stringify(name));
    if (clean) assert.equal(readMade(writeMade({ design: { ...design, name: clean } })).design.name, clean);
    kept += taken;
  }
  assert.ok(kept > 10);
});
