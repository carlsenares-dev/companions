// A painted square through a companion's own moves, on a pretend stage: each frame is painted
// as if that square had a letter of its own with that color, which is how a drawing colors a single square without paint.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeStage, loadAbilities, ability, env, props } from './lib/pretend-stage.mjs';
import { log } from './lib/painted-log.mjs';
import { drawingOf } from '../engine/drawings.js';
import { lookFor } from '../engine/skins.js';
import { walkOn } from '../engine/travel.js';
import { sleep } from '../engine/acts.js';
import { drawDepth } from '../engine/abilities/voxelcube.js';
import { homePx, homeOf } from '../engine/abilities/homes.js';
import { armCells } from '../engine/abilities/loosearm.js';
import { leaveTrail } from '../engine/abilities/cursorshapes.js';
import { canTurn, lookIn } from '../engine/abilities/seasons.js';

const PAINT = '#ff5fa2', MINE = 'my-aaaaaaaaaaaa', LETTER = 'Ā';
const load = id => JSON.parse(fs.readFileSync(new URL(`../companions/${id}/design.json`, import.meta.url)));

// [col, row] of its plain drawing (or of the one with that key) painted, in every drawing from the front that has the
// same letter there and the same size. One from the side, of another size, of an arm, a leg, a tail, or of what lies behind it: in that drawing alone.
const alone = ({ art, variants }, key) => { const own = key === 'front' ? art : /^front\.\w+$/.test(key) && variants?.[key.slice(6)]?.art; return !own || own.length !== art.length || own[0].length !== art[0].length; };
function both(d, skin, [col, row, key = 'front']) {
  const own = d.skins?.[skin] || { label: 'Its own colors' }, worn = { ...d.body, ...own.body, side: { ...d.body.side, ...own.body?.side } };
  if (alone(worn, key)) return bothOfOne(d, skin, col, row, key);
  const letter = drawingOf(worn, key)[row][col];
  const keys = ['front', ...Object.keys(worn.variants || {}).map(name => `front.${name}`)].filter(key => { const art = drawingOf(worn, key); return art && art.length === worn.art.length && art[row][col] === letter && art[0].length === worn.art[0].length; });
  const put = (art, ch, fill) => art.map((line, r) => [...line].map((was, c) => (r === row && c === col ? ch : fill ?? was)).join(''));
  const ink = { colors: { a: PAINT }, plain: {}, drawings: Object.fromEntries(keys.map(key => [key, put(drawingOf(worn, key), 'a', '.')])) };
  const variants = Object.fromEntries(Object.entries(worn.variants || {}).map(([name, v]) => [name, keys.includes(`front.${name}`) ? { ...v, art: put(v.art, LETTER) } : v]));
  const body = { ...own.body, art: keys.includes('front') ? put(worn.art, LETTER) : worn.art, ...(worn.variants && { variants }) }, opacity = own.opacity || worn.opacity;
  return { letter, inked: { ...own, ink }, lettered: { ...own, body, colors: { ...own.colors, [LETTER]: PAINT }, ...(opacity?.[letter] && { opacity: { ...opacity, [LETTER]: opacity[letter] } }) } };
}

function bothOfOne(d, skin, col, row, key) {
  const own = d.skins?.[skin] || { label: 'Its own colors' }, design = { ...d, skins: { ...d.skins, [MINE]: own } }, { arms, legs, side, behind, variants } = structuredClone(lookFor(design, MINE).design?.body || d.body), body = { arms, legs, side, behind, ...(variants && { variants }) };
  const rows = drawingOf(body, key), letter = rows[row][col], put = (ch, fill) => rows.map((line, r) => [...line].map((was, c) => (r === row && c === col ? ch : fill ?? was)).join(''));
  const ink = { colors: { a: PAINT }, plain: {}, drawings: { [key]: put('a', '.') } };
  rows.splice(0, rows.length, ...put(LETTER));
  // (A hat's letters go along with it: so does the one in place of one of those.)
  const hat = own.body?.hat ?? d.body.hat, wears = hat?.letters?.includes(letter) && { hat: { ...hat, letters: [...hat.letters, LETTER] } };
  return { letter, inked: { ...own, ink }, lettered: { ...own, body: { ...own.body, ...body, ...wears }, colors: { ...own.colors, [LETTER]: PAINT } } };
}

// What it does: a move of its own by its key (a way to travel: up on a window, and down again), "walk" or "sleep".
let start = 1e9;
async function played(d, worn, move, seed, see = () => {}) {
  const design = { ...d, skins: { ...d.skins, [MINE]: worn } }, stage = makeStage({ seed, start, fps: 20, windows: [{ id: 'w', x1: 40, x2: 160, rise: 40 }] }), frames = [];
  try {
    const me = stage.add(design, 'floor', 100, { skin: MINE }), of = ability(move), to = name => ({ ledge: stage.ledge(name), dx: 60 * stage.s, rest: 'stand' });
    const does = { walk: async g => { await walkOn(me.anchor.ledge, me.x + 60, g); await walkOn(me.anchor.ledge, me.x - 60, g); }, sleep: g => { const until = stage.now() + 4000; return sleep(g, () => stage.now() > until, { minMs: 0 }); } }[move]
      || (of.idle ? g => of.idle(g) : async g => { await of.travel(to('w'), g); me.anchor = to('w'); await of.travel(to('floor'), g); });
    stage.run(me, does);
    log.list = [];
    await stage.play(20000, () => { frames.push(log.list); see(log.list); log.list = []; return !me.busy; });
    if (stage.errors.length) throw stage.errors[0];
  } finally { log.list = null; stage.done(); }
  return frames;
}

// Who, in which skin, with which square of its plain drawing painted (none given: the one of its main color nearest the
// middle), in which moves: the first three in all of theirs, the others where a move draws squares itself or lays
// another look over them. WHO=all, or their ids: all moves of those.
const ALL = d => ['walk', ...(d.moves?.idle || []).filter(key => ability(key)?.idle && !ability(key).partners), ...(d.moves?.travel || []).filter(key => ability(key)?.travel), 'sleep'];
const CASES = [['byte', 'ice', [2, 0]], ['medusa', 'mosaic', [5, 7]], ['nessie', 'windup', [11, 3]], ['byte', 'original', [3, 3], ['bincount', 'poppixel']], ['bit', 'original', null, ['poppixel', 'scatter']],
  ['voxel', 'original', null, ['walk', 'facespin', 'flatland', 'blockdrop']], ['rgb', 'original', null, ['colormix', 'squabble', 'splitpaths', 'sleep']], ['hermit-crab', 'original', [6, 7, 'front.empty'], ['househunt']],
  ['qubit', 'original', null, ['quantumtunnel']], ['skeleton', 'original', null, ['bonehop', 'dansemacabre']], ['snowman', 'original', [6, 7], ['carrotnose']], ['gopher', 'original', null, ['goroutines']],
  ['octopus', 'original', null, ['camouflage']], ['docker', 'original', [6, 0], ['calmwater']], ['almost', 'original', [1, 0], ['slosh']], ['mine', 'original', [7, 14], ['spikesin']], ['cactus', 'original', null, ['seasons']], ['persephone', 'original', null, ['seasons']], ['dino', 'original', null, ['nightfall']],
  // Arms, legs and tails: where a move draws them itself, and where the rig does. (The dog's legs have a drawing each, the jackal's all one.)
  ['zombie', 'original', [0, 1, 'armR']], ['zombie', 'original', [1, 3, 'arm'], ['walk', 'loosearm']], ['kratt', 'original', [1, 4, 'armR']], ['kratt', 'original', [0, 5, 'arm']], ['kratt', 'original', [0, 2, 'leg']], ['kratt', 'original', [6, 13], ['fallapart']],
  ['spider', 'original', [0, 1, 'leg.2'], ['walk', 'knit']], ['dog', 'original', [1, 3, 'tail'], ['walk']], ['dog', 'original', [0, 1, 'legSide.0'], ['walk', 'zoomies']], ['blue-jackal', 'original', [0, 1, 'legSide'], ['walk']], ['blue-jackal', 'original', [0, 1, 'leg'], ['brownspot']], ['dog', 'original', [3, 0, 'behind.0'], ['headtilt']], ['cupid', 'original', [2, 1, 'behind.flap.0'], ['walk']], ['ares', 'original', [0, 2, 'tailTip'], ['walk']],
  // Ways of relaxing that draw a part of it themselves.
  ['ahuizotl', 'original', [0, 0, 'tail'], ['tailpat']], ['ahuizotl', 'original', [2, 3, 'tailTip'], ['tailpat']], ['camelia', 'original', [2, 0, 'behind.2'], ['slowwings']], ['cupid', 'original', [1, 1, 'sideBehind.belly.0'], ['cloudbelly']],
  // Asleep in a way of their own: what they lay over themselves is drawn by the move.
  ['anansi', 'original', null, ['sleep']], ['kitsune', 'original', [5, 5, 'sideBehind.0'], ['sleep']], ['wolpertinger', 'original', [4, 1], ['sleep']], ['wolpertinger', 'original', [1, 2, 'behind.0'], ['sleep']],
  ['elf', 'original', [1, 1, 'legSide'], ['shoeout']], ['odd-sock', 'original', [1, 0, 'behind.drape.0'], ['warmradiator']], ['obsidian', 'original', [6, 2], ['slowfacets']], ['robin-hood', 'original', [2, 0, 'side.nobow'], ['hatnap']],
  ['robin-hood', 'original', [1, 3, 'arm'], ['hatnap']], ['nota-bot', 'original', [4, 8], ['untick']], ['paint', 'original', [11, 6], ['paintsunset']], ['hermit-crab', 'original', [2, 4, 'front.empty'], ['outofshell']],
  ['mona-lisa', 'original', [4, 12], ['windowsill']], ['mona-lisa', 'original', [8, 12], ['windowsill']], ['fox', 'original', [6, 0, 'side.curl'], ['eartwist']], ['wolpertinger', 'original', [0, 1, 'leg'], ['antlershine']],
  ['byte', 'original', [1, 1], ['backtoback']], ['nutcracker', 'original', [7, 10, 'side'], ['atease']], ['nutcracker', 'original', [6, 11, 'side'], ['atease']], ['ziggy', 'original', [16, 8, 'side.curl'], ['warmpatch']],
  ['duo', 'original', [2, 4, 'side'], ['owlturn']], ['duo', 'original', [9, 6, 'side'], ['owlturn']],
  ['clippy', 'original', [4, 13, 'front.wire'], ['straightwire']],
  ['lag', 'original', [6, 7, 'front.talk'], ['lateyawn']], ['chicken-hut', 'original', [6, 11], ['soupsteam']],
  ['jack-o-lantern', 'original', [1, 5], ['lowcandle']], ['jellyfish', 'original', [5, 2], ['heartpulse']],
  ['qubit', 'original', [5, 4], ['slowswirl']], ['sheep', 'original', [5, 6, 'side'], ['tinycloud']],
  ['octopus', 'original', [0, 11], ['spillnoodles']], ['teams', 'original', [5, 1], ['quietchat']],
  ['wolpertinger', 'original', [1, 0], ['antlershine']],
  ['don-quixote', 'original', [8, 1], ['helmettest', 'sleep']], ['don-quixote', 'original', [5, 1, 'side'], ['dulcinea']],
  // (His funnel in the air, and his chest while he listens.)
  ['tin-man', 'original', [5, 3], ['oilshimself']], ['tin-man', 'original', [4, 12], ['heartbeat', 'sleep']],
  // (His hat in his hand, his boots without him, and the one he sleeps in.)
  ['puss-in-boots', 'original', [6, 3, 'side'], ['carabas']], ['puss-in-boots', 'original', [2, 1, 'legSide.1'], ['bootsfirst', 'sleep']], ['puss-in-boots', 'original', [6, 14, 'front.nap'], ['sleep']],
  // (Turned over, all of it is the other way up, with its paint.)
  ['hourglass', 'original', [4, 1]], ['hourglass', 'original', [1, 11], ['walk', 'sandstream', 'runsout']]];
const ids = JSON.parse(fs.readFileSync(new URL('../companions/index.json', import.meta.url))), { WHO } = process.env;
if (WHO) CASES.splice(0, Infinity, ...(WHO === 'all' ? ids.filter(id => load(id).body.art) : WHO.split(',')).map(id => [id, 'original', null]));
// In these the paint is gone for a while: another letter is shown there (a bit that is off, a light in another color),
// the night lies over it, or a home like its own is drawn in somebody else's colors.
const CHANGES = new Set(['bincount', 'colormix', 'nightfall', 'househunt']);

// And this one takes off what has a certain letter, so the painted square goes along and the one with its own letter doesn't.
const TAKES = new Set(['carrotnose']);
// In this one the arm that comes off is always there, on the companion or beside it.
const ALWAYS = new Set(['loosearm']);

const middle = ({ art, main }) => {
  const far = ([c, r]) => Math.hypot(c - art[0].length / 2, r - art.length / 2);
  return art.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === (main || 'B') ? [[c, r]] : []))).sort((a, b) => far(a) - far(b))[0];
};
for (const [id, skin, cell, some] of CASES) test(`${id} in ${skin} keeps a painted square${cell?.[2] ? ` of ${cell[2]}` : ''} through its moves`, async () => {
  const d = load(id);
  // (Resized evenly here: with care, the lines left out go by the letters, and one square has a letter of its own below.)
  delete d.body.fit;
  await loadAbilities({ [id]: d });
  const { inked, lettered } = both(d, skin, cell || middle(d.body));
  for (const move of some || ALL(d)) {
    start += 1e7;
    const painted = await played(d, inked, move, id), other = await played(d, lettered, move, id);
    assert.equal(painted.length, other.length, `${move} takes another time`);
    const is = q => q.startsWith(PAINT), differs = (f, i) => (CHANGES.has(move) ? !f.filter(is).every(q => other[i].includes(q)) : f.join() !== other[i].join());
    if (TAKES.has(move)) { const all = painted.filter(f => f.some(is)).length; assert.ok(all > 0.9 * painted.length, `${move} shows it in ${all} of ${painted.length} frames`); continue; }
    assert.equal(painted.findIndex(differs), -1, `${move}: the first frame that shows it differently`);
    assert.ok(painted.some(f => f.some(is)), `${move} never shows it`);
    if (ALWAYS.has(move) && cell[2] === 'armR') assert.equal(painted.findIndex(f => !f.some(is)), -1, `${move}: the first frame without it`);
  }
});

// Byte as it is, resized with care: each square is where it is without paint, and only the painted one has another color.
test('byte, resized with care, shows its painted square in place and changes no other', async () => {
  const d = load('byte'), cell = [2, 0];
  assert.equal(d.body.fit, 'careful');
  await loadAbilities({ byte: d });
  const { inked } = both(d, 'original', cell), { ink, ...plain } = inked, place = q => q.slice(q.indexOf(' '));
  for (const move of ['walk', 'poppixel', 'sleep']) {
    start += 1e7;
    const painted = await played(d, inked, move, 'byte'), other = await played(d, plain, move, 'byte');
    assert.equal(painted.length, other.length, `${move} takes another time`);
    let shown = 0;
    painted.forEach((f, i) => {
      assert.equal(f.length, other[i].length, `${move}, frame ${i}`);
      f.forEach((q, k) => {
        if (q === other[i][k]) return;
        shown++;
        assert.ok(q.startsWith(PAINT) && place(q) === place(other[i][k]), `${move}, frame ${i}: ${q} for ${other[i][k]}`);
      });
    });
    assert.ok(shown, `${move} never shows it`);
  }
});

// ---------- one square colors only itself ----------
// Someone in a skin of their own, on a stage of their own.
function wearing(id, own, then) {
  const d = load(id), stage = makeStage({ seed: id, start: (start += 1e7) });
  try { return then(stage.add({ ...d, skins: { ...d.skins, [MINE]: { label: 'Mine', ...own } } }, 'floor', 100, { skin: MINE }), stage, d); } finally { log.list = null; stage.done(); }
}
const inkOn = (art, painted) => ({ colors: { a: PAINT }, plain: {}, drawings: { front: art.map((row, r) => [...row].map((ch, c) => (ch !== '.' && painted(ch, c, r) ? 'a' : '.')).join('')) } });

test('a painted square leaves the depth behind the cube alone; a face painted for the most part colors it', () => {
  const { art } = load('voxel').body, depth = own => wearing('voxel', own, me => { log.list = []; drawDepth(me, 0); return log.list.map(q => q.split(' ')[0].toLowerCase()); });
  const ours = depth({});
  assert.ok(ours.length);
  assert.deepEqual(depth({ ink: inkOn(art, (ch, c, r) => c === 5 && r === 1) }), ours);
  assert.deepEqual(depth({ ink: inkOn(art, (ch, c, r) => c === 8 && r === 6) }), ours);
  assert.ok(depth({ ink: inkOn(art, (ch, c, r) => ch === 'T' && !(c === 5 && r === 1)) }).includes(PAINT));
});
test('a home on its own is drawn also when an outfit takes the looks away', () => {
  const plain = wearing('hermit-crab', {}, me => homePx(me, homeOf(me)));
  assert.ok(plain.length);
  assert.deepEqual(wearing('hermit-crab', { body: { variants: null } }, me => homePx(me, homeOf(me))), plain);
});
test('her season still turns when somebody colored a square, and the square stays as it is', () => {
  const { art } = load('persephone').body, r = art.findIndex(row => row.includes('S')), c = art[r].indexOf('S');
  wearing('persephone', { ink: inkOn(art, (ch, x, y) => x === c && y === r) }, me => {
    assert.equal(canTurn(me), true);
    assert.deepEqual(['spring', 'winter'].map(season => lookIn(me, season).color('@S', c, r, 0, 'a')), [PAINT, PAINT]);
    assert.notEqual(lookIn(me, 'spring').color('@S', c, r, 0, '.'), lookIn(me, 'winter').color('@S', c, r, 0, '.'));
  });
  assert.equal(wearing('persephone', { season: 'spring', ink: inkOn(art, () => false) }, canTurn), false);
});
test('an arm that is drawn by itself is the one its skin has, with the paint on it', () => {
  const { arms } = load('zombie').body, drawings = { armR: ['a.', '..', '..', '.a'] }, ink = { colors: { a: PAINT }, plain: {}, drawings }, cellsIn = own => wearing('zombie', own, armCells);
  const plain = cellsIn({}), painted = cellsIn({ ink });
  assert.deepEqual(painted.map(q => q.slice(0, 3)), plain);
  assert.deepEqual(painted.map(([j, k, tag, ink]) => [j + 1, k + 2, tag, ink]), arms.artR.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, '@' + ch, drawings.armR[r][c]]]))));
  // Without a right one of its own it is the left one, and a skin's own over ours.
  assert.deepEqual([...new Set(cellsIn({ body: { arms: { artR: null } }, ink: { ...ink, drawings: { arm: arms.art.map(() => 'aa') } } }).map(q => q[3]))], ['a']);
  assert.deepEqual([...new Set(cellsIn({ body: { arms: { artR: arms.artR.map(() => 'QQ') } } }).map(q => q[2]))], ['@Q']);
});
test('the hand that comes up out of the ground has the paint of its fingers', async () => {
  const d = load('zombie'), ink = { colors: { a: PAINT }, plain: {}, drawings: { armR: ['..', '..', '..', 'aa'] } };
  await loadAbilities({ zombie: d });
  // (Folded over its chest its arms are gone: then only the hand of the grave can show it.)
  let hand = 0;
  await played(d, { label: 'Mine', ink }, 'sixfeetunder', 'grave', frame => { if ([...props].some(p => p.kind === 'gravehand' && p.out > 0.6)) { hand++; assert.ok(frame.some(q => q.startsWith(PAINT)), 'its fingers'); } });
  assert.ok(hand > 5, `${hand} frames`);
});
test('what a pointer leaves behind keeps the paint it had', () => {
  const { art } = load('cursor').body;
  wearing('cursor', { ink: inkOn(art, () => true) }, (me, stage) => {
    me.rig = { px: [[0, -1, '@' + me.design.body.main, 'a']] };
    leaveTrail(me);
    me.look = { ...me.look, color: () => '#00ffff' };
    log.list = [];
    for (const prop of props) if (prop.kind === 'pointerTrail') prop.draw(stage.now());
    assert.deepEqual(log.list.map(q => q.split(' ')[0]), [PAINT]);
  });
});
