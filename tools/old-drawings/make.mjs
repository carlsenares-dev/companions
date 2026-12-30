// node tools/old-drawings/make.mjs [directory] writes a fresh set of files.
import '../live-runtime.mjs';
import assert from 'node:assert/strict';
import { access, mkdir, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cleanDesign } from '../../engine/design-check.js';
import { EVERYONE, markOf, readDraft, readKept, withId, writeDraft, writeMade } from '../../engine/made-file.js';
import { writeAnimation, writeBlock, writeColor, writeHat, writeSkin } from '../../engine/own-file.js';
import { openColoring } from '../../maker/coloring.js';
import { sourceOf } from '../../maker/editor/from-picture.js';
import { createHatWork, drawn as hatDrawn } from '../../maker/editor/hat-work.js';
import { createPlayWork } from '../../maker/editor/play-work.js';
import { createWork } from '../../maker/editor/work.js';
import { drawingOf, readPicture } from '../../maker/picture.js';
import { build, sideToPaint } from '../../maker/plans/free.js';
import { encodePng } from '../../maker/skin/index.js';
import { addSkin, keepPlay, paint, playToOpen } from '../../maker/source.js';
import { design as builtin } from '../live-runtime.mjs';
import { drawing, marked } from '../lib/drawn-sources.mjs';
import '../lib/files-from-others.mjs';
import { world } from '../lib/skin-hosts.mjs';
import { settle } from '../lib/skin-windows.mjs';
import { TEST_SKINS } from '../skin/test-skins.mjs';
import { animationPixels, blockPixels, colorPixels, companionPixels, hatPixels, skinPixels } from './pixels.mjs';

const id = n => `my-${String(n).padStart(12, '0')}`;
const palette = { B: '#5f8b91', D: '#3e5b68', K: '#243849', W: '#f4e3a8', P: '#d88978' };
const eyes = marked([3, 3, 3, 3], [7, 3, 8, 3]);
const hatLine = { cols: [3, 8], top: 2 };
const front = [
  '............',
  '............',
  '..BBBBBBBB..',
  '..BKBBBWKB..',
  '..BBBBBBBB.P',
  '..BBPPBBBB..',
  '..BBBBBBBB..',
  '...DD..DD...',
  '...DD..DD...',
  '............',
];
const legs = drawing(front, { colors: palette, kind: 'legs', legs: marked([3, 7, 4, 8], [7, 7, 8, 8]), eyes, head: hatLine,
  names: { B: '000090', D: '000091', K: '000092', W: '000093', P: '000094' } });
const flat = drawing(['.BBBB.', 'BWBKBB', 'BBBBBB', '.BBBP.'], { colors: palette, eyes: marked([1, 1, 1, 1], [3, 1, 3, 1]) });
const floats = drawing(['..PP..', '.PWWP.', 'PPPPPP', '.P..P.'], { kind: 'floats', height: 3, colors: { P: palette.P, W: palette.W } });
const side = ['............', '....BBBB....', '...BBBBBB...', '...BBBBKB...', '...BBBBBB...', '...BPBBBB...', '....BBBB....', '.....DD.....', '.....DD.....', '............'];
const roomy = drawing(front.with(4, 'P' + front[4].slice(1, -1) + '.'), {
  kind: legs.kind, colors: legs.colors, names: legs.names,
  legs: legs.front.legs, eyes, head: hatLine, mouth: [4, 5, 5, 5],
  side: { art: side, eyes: marked([7, 3, 7, 3]), legs: marked([5, 7, 6, 8]), head: { cols: [4, 7], top: 1 } },
});
const files = new Map(), prints = new Map();
const disk = world('preview'), window = await disk.open();
const keep = (file, text) => {
  const read = readKept(text, { source: true });
  assert.equal(read.problem, undefined, file);
  assert.equal(read.locked, false, file);
  files.set(file, text);
  return read;
};
const draft = (file, source, more) => {
  const text = writeDraft({ source, ...more });
  assert.equal(readDraft(text).locked, undefined, file);
  files.set(file, text);
};
const picture = (file, pixels) => prints.set(file, pixels);
const makeDesign = (source, name) => {
  const { design, problem } = build(source, { name });
  assert.ok(design, problem);
  return design;
};
async function companion(file, source, name, n, fromPicture = false) {
  const design = makeDesign(source, name);
  const saved = await window.made.addDrawn(id(n), { design, source, name, fromPicture });
  assert.equal(saved.id, id(n), saved.refused?.code);
  const kept = keep(file, disk.made().get(saved.id));
  picture(file, companionPixels(kept.design));
  return kept;
}

function animation(options, as, n, name, color) {
  const work = createPlayWork({ ...options, as, id: id(n), name });
  assert.ok(work.ways().some(way => way.id === 'still'), as);
  work.begin('still');
  work.add();
  const { art } = work.picture();
  const row = art.findIndex(line => /[^.]/.test(line)), col = art[row].search(/[^.]/);
  work.tool('pencil');
  if (work.state().mirror) work.mirror();
  work.choose(color);
  work.down([col + 0.5, row + 0.5]);
  work.up();
  if (as === 'fight') work.hit(1);
  work.time(260, 1);
  const { out, problem } = work.result();
  assert.ok(out, problem);
  assert.equal(out.play.pictures.length, 2, as);
  return out;
}

function skin(design, n, name, color) {
  const work = openColoring(design, { id: id(n), name });
  const ch = design.body.main || Object.keys(design.body.palette)[0];
  work.choose([ch], color);
  const { on } = work.drawings().find(({ key }) => key === 'front');
  const r = on.findIndex(row => /[^.]/.test(row));
  work.paint('front', [[on[r].search(/[^.]/), r]], '#b78c72');
  const result = work.result();
  assert.equal(result.problem, undefined);
  return result;
}

const walker = await companion('legs', legs, 'Reed', 1);
await companion('no-legs', flat, 'Lozenge', 2);
await companion('floats', floats, 'Drift', 3);

const png = await encodePng(TEST_SKINS.gardener.draw());
const player = await window.made.addSkin(png, 'Sprig.png', { confirmed: true });
assert.ok(player.id, player.refused?.code);
const keptPlayer = keep('player', withId(disk.made().get(player.id), id(4)));
assert.ok(keptPlayer.design.body.side.left?.art);
picture('player', companionPixels(keptPlayer.design));

const rgba = { B: [54, 100, 120, 255], P: [216, 137, 120, 255], W: [244, 227, 168, 255], '.': [0, 0, 0, 0] };
const image = {
  width: 8, height: 8,
  data: Uint8Array.from(['........', '..BPPB..', '.BBPPBB.', '.BWBWBB.', '.BBBBBB.', '..BBBB..', '..B..B..', '........']
    .flatMap(row => Array.from(row).flatMap(ch => rgba[ch]))),
};
const imported = sourceOf(drawingOf(image, readPicture(image)));
await companion('picture', imported, 'Pip', 5, true);

let full = roomy;
for (const [as, n, name, color] of [
  ['dance', 21, 'Step in place', '#ca755a'], ['attack', 22, 'Push', '#ad4658'],
  ['pointer', 23, 'Reach', '#327d58'], ['fight', 24, 'Counterstep', '#ab694a'],
]) {
  const out = animation(playToOpen(full, makeDesign(full, 'Patch')), as, n, name, color);
  const kept = keepPlay(full, out, { pick: true });
  assert.equal(kept.problem, null);
  full = kept.source;
}
const bare = makeDesign(roomy, 'Patch');
for (const [n, name, color] of [[25, 'Warm cloth', '#b97758'], [26, 'Cool cloth', '#5a68af']]) {
  full = addSkin(full, skin({ ...bare, names: full.names }, n, name, color));
}
const rich = await companion('roomy', full, 'Patch', 6);
assert.equal(rich.design.plays.length, 4);
assert.equal(Object.keys(rich.design.skins).length, 2);
for (const skin of Object.keys(rich.design.skins)) picture(`roomy-${skin}`, companionPixels(rich.design, { skin }));

// An imported design can carry a separate left drawing and extra poses beside its editable source.
const { id: unusedId, group, ...display } = structuredClone(rich.design);
const { body } = display;
const swap = rows => rows.map(row => row.replace('B', 'P'));
body.side.left = { art: swap(body.side.art) };
body.variants = { ...body.variants, sit: { art: body.art.slice(1) }, fold: { art: swap(body.art) } };
const posedDesign = cleanDesign({ ...display, name: 'Kite fold' }, { made: true }).design;
const posedAnswer = await window.made.takeIn(writeMade({ design: { ...posedDesign, id: id(7) }, source: full }));
assert.equal(posedAnswer.id, id(7), posedAnswer.refused?.code);
const posed = keep('poses', disk.made().get(posedAnswer.id));
picture('poses', companionPixels(posed.design));

const suggestion = sideToPaint(legs);
assert.ok(suggestion);
picture('side-paper', suggestion.art.join('\n') + '\n');

const bit = builtin('bit'), ghost = builtin('ghost');
const color = { id: id(31), name: 'Heather', colors: ['#9E567A'] };
const block = { id: id(32), name: 'Weave', colors: { B: '#416269', W: '#EEDAB1' },
  rows: ['..BBBBBB..', '.BWWBBWWB.', 'BBBBBBBBBB', 'BWWBBBBWWB', 'BBBBBBBBBB', '.BWWBBWWB.', '..BBBBBB..'] };
const hat = { id: id(33), name: 'Crown of paper', colors: { B: '#536298', W: '#ECC780' }, rows: ['BBBBBB', '.BWWB.', '.W..W.'] };
const ownSkin = skin(bit, 34, 'Apricot', '#e39a62');
const ownPlay = animation({ design: bit }, 'dance', 35, 'Two steps', '#b56149');
const standalone = [
  ['color', writeColor({ color }), got => colorPixels(bit, got.color)],
  ['block', writeBlock({ block }), got => blockPixels(got.block)],
  ['hat', writeHat({ for: EVERYONE, hat }), got => hatPixels(walker.design, got.hat)],
  ['skin', writeSkin({ for: 'bit', skin: ownSkin }), got => skinPixels(bit, got.skin)],
  ['animation', writeAnimation({ for: 'bit', ...ownPlay }), got => animationPixels(bit, got)],
];
for (const [file, text, pixels] of standalone) {
  const answer = await window.made.takeIn(text);
  assert.ok(answer.id, answer.refused?.code);
  picture(file, pixels(keep(file, disk.made().get(answer.id))));
}

async function keptDraft(file, save) {
  const before = new Set(disk.drafts().keys()), saving = save();
  await settle();
  assert.deepEqual(await window.drafts.flush(), []);
  const result = await saving;
  assert.equal(result.refused, undefined, file);
  const added = [...disk.drafts()].filter(([id]) => !before.has(id));
  assert.equal(added.length, 1, file);
  files.set(file, added[0][1]);
}

function stroke(work, c, r, color) {
  if (work.state().mirror) work.mirror();
  work.choose(color);
  work.down([c + 0.5, r + 0.5]);
  work.up();
}

const draftSkin = skin(ghost, 41, 'Plum wash', '#794d86');
const draftPlay = animation({ design: ghost }, 'dance', 42, 'Turn in place', '#2f6d54');
const unfinished = createWork({ source: flat, name: 'Spare piece' });
stroke(unfinished, 0, 0, '#9b5b54');
await keptDraft('unfinished-companion', () => window.drafts.keep(id(51), unfinished.now().source, unfinished.now().name));

const skinStart = await window.skins.open('ghost');
await keptDraft('unfinished-skin', () => window.skins.keep('ghost', skinStart.id, draftSkin, draftSkin.name));
const animationStart = await window.animations.open('ghost', { as: 'dance' });
await keptDraft('unfinished-animation', () => window.animations.keep('ghost', animationStart.id, draftPlay, draftPlay.play.name));

const hatStart = await window.hats.open('bit');
const hatWork = createHatWork({ id: id(43) }, { kept() {}, changed() {}, release() {} });
hatWork.begin('cap');
hatWork.typing('Folded brim');
hatWork.end();
const draftHat = { ...hatDrawn(hatWork.now(), hatWork.id), for: EVERYONE, over: 'bit', start: hatWork.now().start, mirror: hatWork.mirrored() };
assert.equal(draftHat.mirror, false);
await keptDraft('unfinished-hat', () => window.hats.keep(EVERYONE, hatStart.id, draftHat, draftHat.name));

const pointer = createWork({ source: full, name: 'Pointer reach', enablePointer: true });
stroke(pointer, 0, 0, '#9b5b54');
await keptDraft('unfinished-pointer', () => window.drafts.keep(id(52), pointer.now().source, pointer.now().name, { enablePointer: pointer.pointer(), fromPicture: true }));

// These files stand at a deletion boundary or come from a newer format.
draft('unfinished-with-companion', paint(legs, 'front', [[0, 0]], '#9b5b54'), { name: walker.design.name, was: markOf(walker.source), withCompanion: true });
draft('unfinished-companion-gone', paint(legs, 'front', [[1, 1]], '#9b5b54'), { name: 'Kept after deletion', was: markOf(walker.source), wentAlong: true });
const later = JSON.parse(files.get('unfinished-companion'));
files.set('unfinished-newer', JSON.stringify({ ...later, version: later.version + 1 }));
window.close();

for (const [file, text] of files) {
  if (!file.startsWith('unfinished-')) continue;
  const { source, kind, name } = readDraft(text);
  if (!source) continue;
  const pixels = {
    skin: () => skinPixels(ghost, source.skin),
    animation: () => animationPixels(ghost, source),
    hat: () => hatPixels(bit, source.hat),
  }[kind] ?? (() => companionPixels(makeDesign(source, name)));
  picture(file, pixels());
}

const output = new Map([...Array.from(files, ([name, text]) => [name + '.json', text]),
  ...Array.from(prints, ([name, text]) => [name + '.pixels', text])]);
const folder = process.argv[2] ? pathToFileURL(resolve(process.argv[2]) + sep) : new URL('.', import.meta.url);
await mkdir(folder, { recursive: true });
for (const name of output.keys()) {
  const path = new URL(name, folder);
  assert.ok(await access(path).then(() => false, error => error.code === 'ENOENT'), `${name} already exists`);
}
for (const [name, text] of output) await writeFile(new URL(name, folder), text, { flag: 'wx' });
