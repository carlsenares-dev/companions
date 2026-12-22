// The companions of companions/ as drawings: their limbs and eyes painted into the body the way the engine shows them
// at rest, with where each of them is. So what maker/guess.js finds can be compared with what their designs say.
//   node tools/lib/painted-companions.mjs [-v]     how often each guess is right (-v: also where it's wrong)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { eachArm } from '../../engine/arms.js';
import { armsIn, eyeAt, headOf, legsIn, mouthIn } from '../../maker/guess.js';

const read = file => JSON.parse(readFileSync(new URL(`../../companions/${file}`, import.meta.url)));
const DARK = '\u0101', PALE = '\u0102', ARM = '\u0103', HAND = '\u0104', LEG = '\u0105', FOOT = '\u0106';
const SIDE = 6;                                                // empty columns on both sides, for the arms
// Where the mouth of each one with two eyes is, read from its picture, in its body's own squares. Those that aren't here have none, a
// beak or a snout.
const MOUTHS = {
  bit: [6, 8, 7, 8], spark: [6, 9, 8, 10], robot: [5, 9, 7, 10], byte: [13, 7, 14, 7], cursor: [4, 11, 5, 11], 'sticky-note': [5, 8, 8, 9],
  usb: [3, 10, 6, 11], qubit: [6, 8, 7, 8], packet: [7, 9, 8, 9], voxel: [5, 10, 6, 10], glyph: [6, 6, 7, 6], corner: [7, 7, 8, 7], dog: [6, 8, 8, 9],
  cat: [6, 10, 8, 10], fox: [7, 12, 7, 12], raccoon: [6, 9, 8, 9], sloth: [5, 9, 9, 10], panda: [6, 11, 10, 12], 'red-panda': [5, 10, 9, 11],
  pig: [6, 12, 8, 12], cow: [7, 12, 9, 12], sheep: [8, 12, 10, 12], frog: [3, 6, 13, 7], bee: [8, 7, 10, 8], tardigrade: [8, 8, 8, 8],
  octopus: [6, 9, 7, 9], 'hermit-crab': [7, 13, 9, 14], jellyfish: [6, 7, 6, 7], axolotl: [7, 8, 17, 9], bat: [6, 9, 7, 9], ghost: [6, 7, 6, 7],
  zombie: [4, 12, 7, 12], skeleton: [2, 7, 9, 8], slime: [5, 6, 8, 7], spider: [8, 11, 10, 12], coffee: [5, 9, 8, 10], cactus: [5, 10, 9, 11],
  yoyo: [5, 8, 8, 9], 'odd-sock': [3, 6, 6, 7], santa: [9, 11, 10, 11], elf: [8, 11, 9, 11], krampus: [8, 11, 13, 14], 'easter-bunny': [6, 12, 8, 12],
  snowman: [4, 11, 10, 12], gingerbread: [4, 6, 7, 7], leprechaun: [8, 11, 9, 11], ferris: [7, 8, 8, 8], gopher: [4, 8, 8, 9], ziggy: [3, 10, 9, 11],
  camelia: [3, 8, 7, 9], koro: [4, 13, 10, 13], neko: [5, 8, 7, 8], zeus: [6, 8, 6, 8], poseidon: [6, 9, 6, 9], hades: [5, 11, 7, 11],
  athena: [6, 12, 6, 12], artemis: [6, 11, 6, 11], hermes: [5, 10, 6, 10], apollo: [6, 10, 7, 10], aphrodite: [6, 11, 6, 11], cupid: [7, 9, 7, 9],
  persephone: [6, 11, 6, 11], anansi: [6, 7, 8, 8], medusa: [7, 11, 7, 11], midas: [6, 9, 11, 10], kitsune: [6, 11, 8, 11], jiangshi: [5, 10, 9, 11],
  wolpertinger: [6, 12, 10, 14], ratatoskr: [4, 9, 10, 10],
  almost: [18, 6, 21, 7], goldfish: [12, 15, 12, 15], lull: [6, 12, 8, 13], matryoshka: [7, 8, 7, 8], floppy: [6, 6, 8, 7],
  'blue-jackal': [5, 13, 7, 13], ahuizotl: [6, 10, 8, 10],
};
const byColumn = (a, b) => a[0] - b[0];

// { id, art, eyes, legs, arms: [box], mouth: box or null, head: { cols, top } or null, body: the rows of its body alone }. Arms that aren't
// both at its sides at rest are left out of the drawing.
export function paintedCompanions() {
  return read('index.json').map(id => [id, read(`${id}/design.json`).body]).filter(([, body]) => body.kind === 'art').map(([id, body]) => {
    const art = body.art.map(row => row.replaceAll(' ', '.')), H = art.length, W = art[0].length, { eyes = {}, legs, arms } = body;
    const walks = legs && legs.style !== 'none' && legs.cols?.length && !legs.splay, length = legs?.style === 'none' ? 0 : legs?.length ?? 1;
    const cells = [...art, ...Array(length + 1).fill('.'.repeat(W))].map(row => ['.'.repeat(SIDE), row, '.'.repeat(SIDE)].flatMap(text => [...text]));
    const found = { eyes: [], legs: [], arms: [] };

    const style = eyes.style || 'pupil', size = { pupil: [2, 2], block: [eyes.w || 2, 1], bead: [eyes.w || 2, eyes.h || 3], notch: [1, 1] }[style];
    if (size) (eyes.at || []).forEach(([c, r], i) => {
      const [w, h] = size, dark = { pupil: (x, y) => y === 1 && x === (i ? 0 : 1), block: x => x === (i ? 0 : w - 1), bead: (x, y) => x > 0 || y > 0, notch: () => true }[style];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (cells[r + y]?.[c + SIDE + x] !== undefined) cells[r + y][c + SIDE + x] = dark(x, y) ? DARK : PALE;
      found.eyes.push([c + SIDE, r, c + SIDE + w - 1, r + h - 1]);
    });
    if (walks) legs.cols.forEach((c, i) => {
      const width = legs.style === 'block' ? legs.width || 2 : 1, each = Array.isArray(legs.art?.[0]), own = each ? legs.art[i % legs.art.length] : legs.art, mirrored = !each && i >= legs.cols.length / 2, box = [];
      for (let k = 0; k < length; k++) for (let j = 0; j < width; j++) {
        const ch = own ? own[Math.min(k, own.length - 1)]?.[mirrored ? width - 1 - j : j] : k === length - 1 && legs.foot ? FOOT : LEG, x = c + SIDE + j;
        if (!ch || ch === '.') continue;
        cells[H + k][x] = ch;
        box[0] = Math.min(box[0] ?? x, x); box[1] = H; box[2] = Math.max(box[2] ?? x, x); box[3] = H + k;
      }
      if (box.length) found.legs.push(box);
    });
    if (arms && arms.style !== 'none' && !arms.rest && !arms.grip) for (const { which, row, at = 0, width, length: n, sleeve, rows } of eachArm(arms)) {
      const block = arms.style === 'block', w = block ? width : 2, long = block ? n : 1, left = which === 'L', c0 = left ? SIDE + at - w : SIDE + W - at, box = [];
      for (let k = 0; k < long; k++) for (let j = 0; j < w; j++) {
        const ch = !block ? ARM : rows ? rows[Math.min(k, rows.length - 1)]?.[left ? w - 1 - j : j] : k < sleeve ? ARM : HAND, c = c0 + j, r = row + k;
        if (!ch || ch === '.' || cells[r]?.[c] !== '.') continue;
        cells[r][c] = ch;
        box[0] = Math.min(box[0] ?? c, c); box[1] ??= r; box[2] = Math.max(box[2] ?? c, c); box[3] = r;
      }
      if (box.length) found.arms.push(box);
    }
    for (const boxes of Object.values(found)) boxes.sort(byColumn);
    const mouth = MOUTHS[id]?.map((v, i) => v + (i % 2 ? 0 : SIDE)) ?? null;
    return { id, art: cells.map(row => row.join('')), ...found, mouth, head: body.head ? { cols: body.head.cols, top: body.head.top || 0 } : null, body: art, eyesAt: (eyes.at || []).map(([c, r]) => [c, r, c, r]) };
  });
}

// What each guess says about them: { eyes, mouth, noMouth, legs, noLegs, arms, noArms, head }, each { of, exact, near (all within one
// square), wrong: [id and boxes], none (of the wrong ones: nothing found), sure, sureRight (exact or near) }.
export function measureGuesses() {
  const out = Object.fromEntries(['eyes', 'mouth', 'noMouth', 'legs', 'noLegs', 'arms', 'noArms', 'head'].map(what => [what, { of: 0, exact: 0, near: 0, wrong: [], none: 0, sure: 0, sureRight: 0 }]));
  const count = (what, id, got, wanted, sure) => {
    const tally = out[what], off = got.length === wanted.length ? Math.max(0, ...got.flatMap((box, i) => box.map((v, k) => Math.abs(v - wanted[i][k])))) : 99;
    tally.of++;
    if (off === 0) tally.exact++; else if (off === 1) tally.near++; else { tally.wrong.push(`${id}: ${JSON.stringify(got)}, not ${JSON.stringify(wanted)}`); if (!got.length) tally.none++; }
    if (sure) { tally.sure++; if (off <= 1) tally.sureRight++; }
  };
  for (const { id, art, eyes, mouth, legs, arms, head, body, eyesAt } of paintedCompanions()) {
    // (The tap is in the lower middle of the first eye.)
    if (eyes.length) { const [c0, , c1, r1] = eyes[0], got = eyeAt(art, [Math.floor((c0 + c1) / 2), r1]); count('eyes', id, got ? [got.box, ...(got.twin ? [got.twin] : [])].sort(byColumn) : [], eyes, got?.sure); }
    if (eyes.length === 2) { const got = mouthIn(art, eyes); count(mouth ? 'mouth' : 'noMouth', id, got ? [got] : [], mouth ? [mouth] : [], !!got); }
    const underneath = legsIn(art), beside = armsIn(art);
    count(legs.length > 1 ? 'legs' : 'noLegs', id, underneath.boxes, legs.length > 1 ? legs : [], underneath.sure);
    count(arms.length ? 'arms' : 'noArms', id, beside.boxes, arms, beside.sure);
    if (head) { const got = headOf(body, eyesAt), middle = ({ cols, top }) => [[Math.round((cols[0] + cols[1] + 1) / 2), top]]; count('head', id, middle(got), middle(head), got.sure); }
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) for (const [what, t] of Object.entries(measureGuesses())) {
  console.log(`${what}: ${t.exact} exact, ${t.near} within one square, ${t.wrong.length} wrong (${t.none} found nothing) of ${t.of}; sure ${t.sure} times, right or within one ${t.sureRight}`);
  if (process.argv.includes('-v')) console.log(t.wrong.map(line => `  ${line}`).join('\n'));
}
