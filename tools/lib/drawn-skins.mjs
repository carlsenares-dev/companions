// A companion somebody made and its skins, for tests of maker/skins-in-drawing.js. ID is its id, small() a drawing in the first four
// letters (A to D of LETTERS: its body, its legs, its belly, its eyes), so the next color gets the first letter that is free.
// tinted(source, n, id) is a skin for it with the color n for its body, and shade(skin) says that n. put(window, …) brings the
// companion there, used or (isNew) as a drawing that never was.
import { settle } from './skin-windows.mjs';                  // (first: it brings what the engine needs of a page while it loads)
import { isTaken, readDraft, readKept, readTaken } from '../../engine/made-file.js';
import { openColoring } from '../../maker/coloring.js';
import { build } from '../../maker/plans/free.js';
import { addSkin, PAINT_LETTERS } from '../../maker/source.js';
import { drawing, marked } from './drawn-sources.mjs';
import { skinId, withNames } from './made-skins.mjs';

export const ID = 'my-000000007777', NAME = 'Pebble', LETTERS = [...PAINT_LETTERS], [A, B, C, D] = LETTERS;
export const COLORS = { [A]: '#3db4f5', [B]: '#1f78c2', [C]: '#ffffff', [D]: '#1b2a40' };
export const inLetters = rows => rows.map(row => [...row].map(ch => ({ A, B, C, D })[ch] ?? ch).join(''));
export const ROWS = inLetters(['AAAAAAAA', 'AAAAAAAA', 'ADAAAADA', 'AAACCAAA', 'AAACCAAA', 'AAAAAAAA', '.BB..BB.', '.BB..BB.']);
export const small = (rows = ROWS, more = {}) => drawing(rows, { kind: 'legs', colors: COLORS, legs: marked([1, 6, 2, 7], [5, 6, 6, 7]), eyes: marked([1, 2, 1, 2], [6, 2, 6, 2]), ...more });
// The same with eyes in two colors, C and D: the build step gives their halves letters that no drawing can have.
export const twoColoredEyes = () => small(inLetters(['AAAAAAAA', 'AAAAAAAA', 'ACDAACDA', 'ACDAACDA', 'AAAAAAAA', 'AAAAAAAA', '.BB..BB.', '.BB..BB.']), { eyes: marked([1, 2, 2, 3], [5, 2, 6, 3]) });
export const designOf = (source, name = NAME) => build(source, { name }).design;

export const hex = n => `#${n.toString(16).padStart(6, '0')}`;
export const shade = skin => (skin?.colors[A] ? parseInt(skin.colors[A].slice(1), 16) : null);
export function tinted(source, n, id = skinId(1), { name = 'Sunset', does } = {}) {
  const { skins, plays, follows, ...bare } = source, it = openColoring(withNames(designOf(bare), source), { id, name });
  it.choose(A, hex(n));
  does?.(it);
  return it.result();
}
export const withTinted = (source, ...all) => all.reduce((now, [id, n]) => addSkin(now, tinted(source, n, id, { name: `Skin ${n}` })), source);

export async function put(window, source, { id = ID, name = NAME, isNew = false } = {}) {
  if (isNew) { window.drafts.keep(id, source, name); await window.drafts.flush(); } else {
    const { refused } = await window.made.addDrawn(id, { design: designOf(source, name), source, name });
    if (refused) throw new Error(refused.text);
  }
  await settle();
}
// What is on the disk of a world (skin-hosts.mjs): the source of the companion or of its draft, and the skins in it, "id n" each.
export const sourceIn = (w, id = ID) => (w.made().has(id) ? readKept(w.made().get(id), { source: true }).source : readDraft(w.drafts().get(id)).source ?? null);
export const skinsIn = (w, id = ID) => (sourceIn(w, id)?.skins ?? []).map(skin => `${Number(skin.id.slice(3))} ${shade(skin)}`);
// Files of skins that are being deleted, those that still lie where the kept ones are.
export const leftIn = w => [...w.made().values()].filter(isTaken).map(text => readTaken(text));
// The rows of the deleted ones that are such skins, "id n" each.
export const rowsOf = async window => (await window.drafts.deleted()).rows.filter(one => one.isInDrawing);
export const listed = async (window, id = ID) => (await rowsOf(window)).filter(one => one.for === id).map(({ id: skin, source }) => `${Number(skin.slice(3))} ${shade(source.skin)}`);
