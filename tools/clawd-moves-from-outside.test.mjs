// Clawd with animations somebody made of him, asked from outside. His body is a block and no drawing (maker/README.md), and only while
// a picture of one shows is he drawn as that picture. So this asks for what is his alone: before, between and after them he is the
// block, square by square; a picture of him as he stands is what stands there, in every skin; his paint, his hat and his eyes are
// where the picture has them. All that holds for everybody is in own-plays-*-from-outside.test.mjs, where he goes through with the
// others. The zombie goes along here, who has a drawing with arms and legs, to see that what is asked is right.
//   node --test tools/clawd-moves-from-outside.test.mjs         (WHO=clawd for him alone)
import { WIDE, markedMoments, picksOf, read, stand } from './lib/marked-plays.mjs';   // (first: it brings what the engine needs of a page)
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { clockNow } from '../engine/clock.js';
import { wornNow } from '../engine/outfits.js';
import { cleanAnimation, cleanOwnSkin, writeAnimation, writeSkin } from '../engine/own-file.js';
import { fitPlay, layOwn } from '../engine/own-play.js';
import { shapeIn } from '../engine/play-pictures.js';
import { buildCompanion, shapesOf } from '../engine/rig.js';
import { evilLook, lookFor, skinsFor } from '../engine/skins.js';
import { travelTo } from '../engine/travel.js';
import { openColoring } from '../maker/coloring.js';
import { createPlayWork } from '../maker/editor/play-work.js';
import { effective } from '../runtime/own.js';
import { BODY, differ, frozen, seen, squaresOf } from './lib/clawd-seen.mjs';
import { madeId, madeOf } from './lib/our-plays.mjs';

globalThis.fetch = async url => ({ ok: true, json: async () => JSON.parse(await readFile(fileURLToPath(url), 'utf8')) });
const { checkDesign } = await import('../maker/stage-check.js');

const WHO = process.env.WHO?.split(',') ?? ['clawd', 'zombie'], VIEWS = ['front', 'side'], PAINTED = madeId(21), PINK = '#fe12dc';
const all = Object.values;
const none = (list, says) => assert.equal(list.length, 0, `${says} (${list.length}): ${list.slice(0, 10).join(' | ')}`);
const hats = [{ head: 'none', body: 'none' }, { head: 'tophat', body: 'none' }, { head: 'crown', body: 'cape' }];

// One of each beginning, for a moment it suits, and one of him as he stands from both sides.
const BEGINNINGS = [['hop', 'idle', 'front'], ['breathe', 'sleep', 'front'], ['wave', 'idle', 'front'], ['step', 'walk', 'side'], ['still', 'idle', 'front'], ['still', 'attack', 'side']];
function filesOf(id) {
  const files = BEGINNINGS.map(([way, as, view], i) => [way, view, madeOf(read(id), way, as, { view, n: i + 1 })]);
  for (const [way, view, file] of files) assert.ok(file, `${id} has "${way}" from the ${view}`);
  return files.map(([way, view, file]) => ({ way, view, file }));
}
function laidIn(id, { skins = [], design = frozen(read(id)) } = {}) {
  const files = filesOf(id), animations = files.map(({ file }) => file), { design: laid, rests, gone } = effective(design, { skins, animations, plays: picksOf(Object.fromEntries(animations.map((file, i) => [file.play.as === 'idle' ? `idle ${i}` : file.play.as, file]))) });
  assert.deepEqual([rests, gone], [[], []], `${id}: all of them can play`);
  return { design, laid, files };
}
const pictureOf = (design, play, i, more = {}) => ({ view: play.view, variant: play.steps[i][0], ...shapeIn(design, play, i), ...more });
// A skin with some of the body's squares in pink, on both sides, with its own arms and legs.
function painted(id, every = (c, r) => (c + 2 * r) % 3 === 0) {
  const coloring = openColoring(frozen(read(id)), { id: PAINTED, name: 'Pink' });
  for (const key of VIEWS) { const { on } = coloring.drawings().find(one => one.key === key); coloring.paint(key, on.flatMap((row, r) => [...row].flatMap((ch, c) => (ch !== '.' && every(c, r) ? [[c, r]] : []))), PINK); }
  coloring.choose(['arms'], '#22aa66'); coloring.choose(['legs'], '#2266aa');
  return cleanOwnSkin(JSON.parse(writeSkin({ for: id, skin: coloring.result() })).skin).skin;
}

// ---------- the editor and the file ----------

const editor = (id, more) => createPlayWork({ design: frozen(read(id)), id: madeId(1), name: 'Mine', ...more }, { kept() {}, changed() {}, release() {}, clipboard: { piece: null } });
test('an animation of him can be for now and then, dancing, walking, sleeping, bugs, hopping, a trip, the pointer and the end of a fight, never for flying', () => {
  assert.deepEqual(editor('clawd').moments().filter(({ why }) => why === null).map(({ as }) => as).sort(), ['attack', 'dance', 'hop', 'idle', 'lose', 'pointer', 'sleep', 'travel', 'walk', 'win']);
  const design = frozen(read('clawd')), still = madeOf(design, 'still', 'idle'), left = file => layOwn(design, [file]).left;
  const { times, ...play } = still.play, letter = Object.keys(still.colors)[0], picture = { ...play.pictures[0], art: Array(4).fill(letter.repeat(12)) };
  assert.deepEqual(left(still), []);
  assert.equal(left({ ...still, play: { ...play, as: 'fly', pictures: [picture, picture] } }).length, 1, 'one to fly, from a file, rests');
  const strange = madeOf(read('bit'), 'still', 'idle');
  assert.deepEqual([fitPlay(strange, design).why, left(strange).map(({ why }) => why)], ['redrawn', ['redrawn']]);
});

for (const id of WHO) test(`${id}: the editor offers a hop, breathing, waving and steps from the side, and what it gives is the same in the file, in the preview's check and laid in`, async () => {
  const offered = { idle: ['hop', 'breathe', 'wave', 'still'], dance: ['hop', 'breathe', 'wave', 'still'], sleep: ['breathe', 'still'], walk: ['step'], attack: ['still'] }, { kind, eyes } = read(id).body;
  for (const [as, ways] of Object.entries(offered)) for (const way of ways) {
    const work = editor(id, { as }), says = `${as}, ${way}`;
    if (way === 'step') { assert.deepEqual([...work.views()].sort(), ['front', 'side'], says); work.look('side'); }
    assert.ok(work.ways().some(one => one.id === way), `${says}: ${work.ways().map(one => one.id)}`);
    work.begin(way);
    const { out, design, problem } = work.result(work.now());
    assert.equal(problem, null, says);
    assert.deepEqual([design.body.kind, design.body.eyes], [kind, eyes], `${says}: its body is as it was`);
    const { colors, follows, on, play } = out, text = writeAnimation({ for: id, colors, follows, on, play }), back = cleanAnimation(JSON.parse(text));
    assert.equal(back.left, false, says);
    assert.equal(writeAnimation({ for: id, colors: back.colors, follows: back.follows, on: back.on, play: back.play }), text, says);
    if (id === 'clawd') assert.ok(back.on.art.length === 4 && back.on.art.every(row => /^B+$/.test(row)) && ['B', 'arms', 'legs'].every(part => back.on.palette[part]), `${says}: made on ${JSON.stringify(back.on)}`);
    const { design: checked, notes } = await checkDesign(JSON.parse(JSON.stringify(design))), { design: laid, left } = layOwn(frozen(read(id)), [{ colors: back.colors, follows: back.follows, on: back.on, play: back.play }]);
    assert.deepEqual([notes, left, laid.plays?.length, laid.body.kind], [[], [], 1, kind], says);
    // The preview, the check of it and the companion with the file: the same pictures.
    const pictures = its => its.plays[0].steps.map((_, i) => [...seen(its, 'original', pictureOf(its, its.plays[0], i))].sort());
    assert.deepEqual(pictures(checked), pictures(design), `${says}: checked`);
    assert.deepEqual(pictures(laid), pictures(design), `${says}: laid in`);
  }
});

// ---------- while none shows ----------

for (const id of WHO) test(`${id}: laid in and not showing, they change nothing: every size, pose, skin and outfit is as without any file`, () => {
  const skins = [painted(id)], { design, laid } = laidIn(id, { skins }), { design: without } = effective(design, { skins }), bad = [], sizes = shapesOf(design);
  assert.equal(laid.body.kind, design.body.kind);
  assert.deepEqual(shapesOf(laid), sizes);
  const moves = [{}, { eyes: 'closed', legs: 'walkB' }, { eyes: 'left', armL: 'up', armR: 'reach', outfit: hats[1] }, { eyes: 'up', sit: true, armR: 'head', outfit: hats[2] }, { breath: true, armL: 'none', armR: 'crossed', legs: 'spread' }, { glasses: true }, { evil: true }];
  let count = 0;
  for (const key of [...skinsFor(design), PAINTED]) for (const [name, size] of [...Object.entries(sizes), ['little', { bw: 6, bh: 3, leg: 1 }], ['a noodle', { bw: 22, bh: 2, leg: 1 }]]) for (const view of /^side|^lean/.test(name) ? ['side'] : name === 'little' ? VIEWS : ['front']) for (const face of [1, -1]) for (const move of moves) {
    const pose = { ...size, view, face, ...move }, off = differ(seen(laid, key, pose, 777), seen(without, key, pose, 777));
    if (off.length) bad.push(`${key}, ${name} ${view} ${face} ${JSON.stringify(move)}: ${off[0]}`);
    count++;
  }
  none(bad, 'another picture');
  assert.ok(count > 1500, `${count} pictures`);
});

// ---------- while one shows ----------

for (const id of WHO) test(`${id}: a picture of it as it stands is what stands there, in all skins of ours and the person's own, evil, with clothes, both ways`, () => {
  const { design, laid, files } = laidIn(id, { skins: [painted(id)] }), bad = [];
  let count = 0;
  for (const { way, view, file } of files) if (way === 'still') {
    const play = laid.plays.find(one => one.id === file.play.id);
    // (A skin of ours with a drawing of its own can be a little different from its picture: own-plays-from-outside.test.mjs.)
    for (const key of [...skinsFor(design), PAINTED]) if (!play.notIn?.includes(key) && (key === PAINTED || !lookFor(design, key).design)) for (const more of [{}, { evil: true }, { eyes: 'closed' }, { outfit: hats[1] }, { outfit: hats[2] }]) for (const face of [1, -1]) {
      const off = differ(seen(laid, key, pictureOf(laid, play, 0, { face, ...more })), seen(laid, key, { view, face, ...more }));
      // (From the side the arm behind it may be a shade off. The cape lies on its shoulders, so also on the zombie's arms where those are part of the picture.)
      if (off.length > (view === 'side' ? 1 : id === 'zombie' && more.outfit?.body === 'cape' ? 4 : 0)) bad.push(`${key}, ${view} ${face} ${JSON.stringify(more)}: ${off.length} squares, ${off[0]}`);
      count++;
    }
  }
  none(bad, 'as it stands');
  assert.ok(count > 200, `${count} pictures`);
});

// Where a picture has the body's squares: with a skin in which each has a color of its own. Row and column of each, by its place.
const inkOf = (c, r) => `#f${r.toString(16)}${c.toString(16)}00f`, squareIn = color => (/^#f[0-9a-f][0-9a-f]00f$/.test(color) ? [parseInt(color[3], 16), parseInt(color[2], 16)] : null);
test('clawd: his paint is on every picture, on the same squares of him, wherever they are in it', () => {
  for (const view of VIEWS) {
    const coloring = openColoring(frozen(read('clawd')), { id: PAINTED, name: 'All' }), wide = view === 'side' ? 9 : 12;
    for (let r = 0; r < 4; r++) for (let c = 0; c < wide; c++) coloring.paint(view, [[c, r]], inkOf(c, r));
    const { laid, files } = laidIn('clawd', { skins: [cleanOwnSkin(JSON.parse(writeSkin({ for: 'clawd', skin: coloring.result() })).skin).skin] }), bad = [];
    for (const { way, view: its, file } of files) if (its === view) {
      const play = laid.plays.find(one => one.id === file.play.id);
      play.steps.forEach((_, i) => {
        const at = seen(laid, PAINTED, pictureOf(laid, play, i)), rows = new Map(), columns = new Set(), says = `${way} from the ${view}, picture ${i}`, eyes = new Set();
        let count = 0;
        for (const [place, color] of at) {
          const square = squareIn(color), [c, r] = place.split(',').map(Number);
          if (!square) continue;
          count++; columns.add(square[0] - c); eyes.add(square[1]);
          if ((rows.get(r) ?? square[1]) !== square[1]) bad.push(`${says}: row ${r} is in pieces`);
          rows.set(r, square[1]);
        }
        const order = [...rows].sort(([a], [b]) => a - b).map(([, row]) => row);
        if (columns.size !== 1) bad.push(`${says}: to the side by ${[...columns]}`);
        if (order.some((row, k) => k && row <= order[k - 1])) bad.push(`${says}: rows ${order}`);
        // (Down in a hop one row of his can go: then what is above comes down.)
        if (order.length < 3 || count < order.length * wide - 6) bad.push(`${says}: ${count} painted squares in rows ${order}`);
      });
    }
    none(bad, 'paint');
  }
});

for (const id of WHO) test(`${id}: a hat goes along with its head in every picture, and its eyes shut where they are`, () => {
  const { laid, files } = laidIn(id, { skins: [painted(id)] }), bad = [];
  let moved = 0;
  for (const { way, view, file } of files) {
    const play = laid.plays.find(one => one.id === file.play.id), eyesOf = squares => [...squares].filter(([, color]) => color === '#010203').map(([place]) => place.split(',').map(Number));
    // Its eyes in a color nothing else has, to see how far its head went.
    const coloring = openColoring(frozen(read(id)), { id: madeId(22), name: 'Eyes' });
    for (const part of ['eye', 'iris', 'white']) coloring.choose([part], '#010203');
    const { design } = effective(frozen(read(id)), { skins: [cleanOwnSkin(JSON.parse(writeSkin({ for: id, skin: coloring.result() })).skin).skin], animations: [file], plays: { [file.play.as]: file.play.id } }), its = design.plays[0];
    const hatOf = pose => { const [on, off] = ['tophat', 'none'].map(head => seen(design, 'original', { ...pose, outfit: { head, body: 'none' } })); return [...on].filter(([place, color]) => off.get(place) !== color).map(([place]) => place.split(',').map(Number)); };
    const lowest = squares => Math.max(...squares.map(([, r]) => r)), top = squares => Math.min(...squares.map(([, r]) => r)), left = squares => Math.min(...squares.map(([c]) => c));
    const rest = { view }, [hat, eyes] = [hatOf(rest), eyesOf(seen(design, madeId(22), rest))];
    assert.ok(hat.length > 10 && eyes.length, `${way}: a hat and eyes`);
    its.steps.forEach((_, i) => {
      const pose = pictureOf(design, its, i), says = `${way} from the ${view}, picture ${i}`, [worn, open] = [hatOf(pose), eyesOf(seen(design, madeId(22), pose))];
      if (open.length !== eyes.length) return bad.push(`${says}: ${open.length} squares of its eyes, not ${eyes.length}`);
      const [down, aside] = [lowest(open) - lowest(eyes), left(open) - left(eyes)], hatDown = lowest(worn) - lowest(hat);
      if (down) moved++;
      // (With a row of its head gone, the hat can be a row nearer to its eyes.)
      if (!worn.length || Math.abs(hatDown - down) > 1 || left(worn) - left(hat) !== aside) bad.push(`${says}: its eyes went ${down}, its hat ${hatDown} (${top(worn)}, not ${top(hat)})`);
      const [awake, shut] = [undefined, 'closed'].map(eyes => seen(laid, PAINTED, pictureOf(laid, play, i, eyes && { eyes }))), off = differ(shut, awake);
      if (!off.length || off.length > eyes.length + 2) bad.push(`${says}: ${off.length} squares change when its eyes shut`);
    });
  }
  none(bad, 'hats and eyes');
  assert.ok(moved > 2, `its head goes up and down in ${moved} of them`);
});

test('clawd: when we give him another color, he has it in his pictures, too', () => {
  const today = { ...read('clawd'), colors: { body: '#3366AA', eye: '#ffffff' } }, { laid, files } = laidIn('clawd', { design: frozen(today) }), bad = [];
  for (const { way, view, file } of files) {
    const play = laid.plays.find(one => one.id === file.play.id);
    play.steps.forEach((_, i) => { const all = new Set(seen(laid, 'original', pictureOf(laid, play, i)).values()); if (all.has('#d77757') || !all.has('#3366aa')) bad.push(`${way} from the ${view}, picture ${i}: ${[...all]}`); });
    if (way === 'still') { const off = differ(seen(laid, 'original', pictureOf(laid, play, 0)), seen(laid, 'original', { view })); if (off.length > (view === 'side' ? 3 : 2)) bad.push(`${way} from the ${view}: ${off[0]}`); }   // (his eyes follow nothing: they stay as in the file)
  }
  none(bad, 'colors');
});

// ---------- in the running app ----------

// What it was just drawn as, against what the design without any animation gives for the very same pose. ([]: the same.) To be asked
// right after the drawing: what a companion does goes on before the next.
function besideTheBlock(me, base) {
  const { pose, shape } = me, look = lookFor(base, me.look.key), worn = me.evil ? evilLook(base, look) : look, now = clockNow();
  if (!me.rig || me.alpha <= 0 || me.look.laid) return [];     // (laid: another skin is just coming over the one it had)
  if (String(pose.variant ?? '').startsWith('my-')) return [`its pose is still ${pose.variant}`];
  const asked = { ...pose, eyes: pose.eyes === 'center' && me.gaze ? me.gaze : pose.eyes, glasses: pose.glasses || (!!look.wear?.glasses && pose.eyes !== 'sleep'), outfit: wornNow(me, look.wear, now), eyeColors: worn.eyes, extra: worn.extra, view: me.view, face: me.face, ...shape };
  return differ(squaresOf(me.rig, me.evil ? evilLook(me.design, me.look) : me.look, now), squaresOf(buildCompanion(worn.design || base, asked, now), worn, now));
}

// What ends an animation in the middle: does(live, me, id, file) in the frame it's cut in, and each(live, me, i) in those after it.
const hand = (me, by) => ({ x: me.x, y: me.y - 5 * me.s - by, pointerId: 3, pointerType: 'mouse' });
const CUTS = {
  'its file goes': { does: (live, me, id) => live.runtime.setOwn(id, { animations: [] }), gone: true },
  'its file is changed': { does: (live, me, id) => live.runtime.setOwn(id, { animations: all(markedMoments(read(id), 2)) }), gone: true },
  'it throws': { does: (live, me, id, file) => { live.broken(id, file.play.id, 'drawn'); }, gone: true, throws: true },
  'it is picked up': { does: (live, me) => { live.input({ ...hand(me, 0), type: 'move', pressed: false }); live.input({ ...hand(me, 0), type: 'down' }); },
    each: (live, me, i) => { if (i < 40) live.input({ x: 500 + 3 * i, y: 500 - 5 * i, pointerId: 3, pointerType: 'mouse', type: 'move', pressed: true }); if (i === 40) live.input({ x: 620, y: 300, pointerId: 3, pointerType: 'mouse', type: 'up' }); if (i === 39) assert.ok(me.held, 'it is in the hand'); } },
  'its window closes': { does: live => { live.screen.surfaces = []; live.screen.occluders = []; }, window: true },
  'a duel begins': { does: (live, me) => { live.runtime.commands.startDuel(me, live.all.duck); } },
  'it turns evil': { does: (live, me) => { live.runtime.commands.turnEvil(me); } },
};
const WINDOW = { surfaces: [{ id: 'w:top', ownerId: 'w', kind: 'edge', x1: 100, x2: 1100, y: 400 }], occluders: [{ id: 'w', l: 100, t: 400, r: 1100, b: 700, z: 5 }] };

// It does that and is cut off `at` frames after its first picture came on (null: never): the pictures of each frame from that on, and
// what was wrong in those that showed none.
async function cutOff(id, as, { what = null, at = null, skin = 'original', files, base, most }) {
  const cut = CUTS[what] ?? {}, seen = [], bad = [];
  let bare = 0, after = 0, threw = 0;
  await stand([id, 'duck'], async (live, me) => {
    const { runtime } = live, seesNone = () => !live.seen().length;
    let off = [];
    runtime.on('frame', () => { off = seesNone() ? besideTheBlock(me, base) : []; });
    runtime.setOwn(id, { skins: [painted(id)], animations: all(files) });
    runtime.setCompanion(id, { plays: picksOf(files), skin });
    await live.step();
    const it = cut.window && as === 'walk' ? {} : live.begin(id, as, { name: files[as].play.id, by: 200 });
    if (cut.window && as === 'walk') runtime.commands.run(me, g => travelTo({ ledge: me.anchor.ledge, dx: me.x > WIDE / 2 ? 300 : 700, rest: 'stand' }, g, 'walk'));
    const looked = i => { if (seesNone()) { bare++; if (off.length) bad.push(`frame ${i}: ${off.length} squares, ${off[0]}`); } };
    for (let i = 0; i < 900 && seesNone(); i++) { await live.step(); looked(`${i} on the way`); }
    assert.ok(!seesNone(), `${id}, ${as}: a picture of it comes on`);
    seen.push(live.seen());
    for (let i = 1; i < most && after < 10; i++) {
      if (what === null && it.over) after++;
      if (i - 1 === at) cut.does(live, me, id, files[as]);
      if (at !== null && i - 1 > at) cut.each?.(live, me, i - 1 - at);
      await live.step();
      looked(i);
      seen.push(live.seen());
    }
    threw = live.errors.length;
    assert.deepEqual(live.errors.map(String), cut.throws && threw ? ['Error: broken when drawn'] : [], `${id}, ${as}, ${what} at ${at}`);
    assert.ok(live.cast.includes(me) && !live.failed().length, `${id}, ${as}, ${what} at ${at}: it is still there`);
  }, { throws: true, ...(cut.window && { ...WINDOW, options: { initialSpots: { [id]: { surfaceId: 'w:top', at: 0.3, rest: 'stand' } } } }) });
  return { seen, bad, bare, threw };
}
for (const id of WHO) for (const skin of ['original', PAINTED]) test(`${id}, ${skin === 'original' ? 'as it is' : 'painted'}: cut off in any picture of its animations it is as without any at once, and in every frame that shows none`, async () => {
  const files = markedMoments(read(id)), base = frozen(effective(frozen(read(id)), { skins: [painted(id)] }).design), wrong = [];
  let bare = 0;
  assert.deepEqual(Object.keys(files).sort(), ['attack', 'dance', 'idle', 'sleep', 'walk']);
  for (const as of Object.keys(files)) {
    const whole = await cutOff(id, as, { skin, files, base, most: 900 }), shown = whole.seen.map(String), says = (what, at, { bad }) => { if (bad.length) wrong.push(`${as}, ${what ?? 'to its end'}${at === null ? '' : ` in ${shown[at]}`}: ${bad.length} frames, ${bad[0]}`); };
    says(null, null, whole);
    bare += whole.bare;
    // Once in each of its pictures, as it comes on, and in the last frame of all.
    const firsts = shown.flatMap((mark, i) => (mark && shown.indexOf(mark) === i ? [i] : [])), last = shown.findLastIndex(mark => mark), points = [...new Set([...firsts, last])];
    assert.ok(firsts.length >= Math.min(2, files[as].play.pictures.length), `${as}: ${firsts.length} of its pictures are seen`);
    for (const [what, { gone }] of Object.entries(CUTS)) for (const at of skin === 'original' ? points : points.slice(0, 1)) {
      const got = await cutOff(id, as, { what, at, skin, files, base, most: at + 130 });
      says(what, at, got);
      bare += got.bare;
      // (The frame in which it is cut is drawn after that.)
      const stale = gone ? got.seen.slice(at + 1).findIndex(marks => marks.some(mark => mark.startsWith(`${as} 1.`))) : -1;
      if (what === 'it throws' && at !== last && !got.threw) wrong.push(`${as}, in ${shown[at]}: it never threw`);
      if (stale >= 0) wrong.push(`${as}, ${what} in ${shown[at]}: ${got.seen[at + 1 + stale]} is on, ${stale} frames later`);
    }
  }
  none(wrong, 'not as without any');
  assert.ok(bare > 1500, `${bare} frames without a picture`);
});

for (const id of WHO) test(`${id}: walking, asleep and with a bug it is in the skin it wears, a painted one too, while its pictures are on`, async () => {
  const files = markedMoments(read(id)), bad = [];
  await stand([id], async (live, me) => {
    const { runtime } = live;
    let shows = null;                                          // the colors of the picture that is on
    runtime.on('frame', () => { shows = String(me.pose.variant ?? '').startsWith('my-') && me.rig ? new Set(squaresOf(me.rig, me.look, clockNow()).values()) : null; });
    runtime.setOwn(id, { skins: [painted(id)], animations: all(files) });
    // (In a skin of ours the marks have other colors, too, so what shows is asked of its pose.)
    const design = read(id), ours = skinsFor(design).filter(key => key !== 'original' && !lookFor(design, key).design);
    for (const skin of [PAINTED, ours[0], ours.at(-1), 'original']) for (const as of Object.keys(files)) {
      runtime.setCompanion(id, { plays: picksOf(files), skin, outfit: hats[1] });
      const it = live.begin(id, as, { name: files[as].play.id, by: 150 });
      let pictures = 0;
      for (let i = 0; i < 2000 && !it.over; i++) {
        await live.step();
        if (!shows) continue;
        pictures++;
        if (shows.has(PINK) !== (skin === PAINTED)) bad.push(`${as} in ${skin}, frame ${i}: ${skin === PAINTED ? 'without its paint' : 'with the paint of another skin'}`);
        if (id === 'clawd' && ours.includes(skin) && shows.has(BODY)) bad.push(`${as} in ${skin}, frame ${i}: his own color`);
        if (me.look.key !== skin) bad.push(`${as}, frame ${i}: in ${me.look.key}, not ${skin}`);
      }
      if (!pictures) bad.push(`${as} in ${skin}: no picture`);
      await live.until(() => me.idle, 600);
    }
  });
  none(bad.slice(0, 20), 'skins');
});
