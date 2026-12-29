// How large everything is that a companion does of its own accord, as the abilities' files say it: `size` beside the label for its own
// thing (idle) or its way to travel, `size` in the `pointer` object, `snowSize` for what it does in the snow (engine/abilities.js).
// For tools/sizes.mjs and its test.
import { readdir } from 'node:fs/promises';

export const SIZES = ['small', 'medium', 'big'];
// Which part of an ability is what, and where its size stands.
export const PARTS = {
  idle: { of: a => a.idle, size: a => a.size },
  travel: { of: a => a.travel, size: a => a.size },
  pointer: { of: a => a.pointer, size: a => a.pointer.size },
  weather: { of: a => a.snow, size: a => a.snowSize },
};

// [alone, with one friend]: one size stands for both, null for a way that doesn't exist.
export const both = size => Array.isArray(size) ? size : [size, size];

// What is wrong with a size, or null. A trip has only one, and never a small one: it is judged by its far way.
export function wrongSize(kind, size) {
  if (size == null) return 'no size';
  if (!Array.isArray(size)) return !SIZES.includes(size) ? `${JSON.stringify(size)} is no size` : kind === 'travel' && size === 'small' ? 'a way to get far is never small' : null;
  if (kind === 'travel') return 'a way to travel has one size';
  if (size.length !== 2 || size.some(s => s !== null && !SIZES.includes(s))) return `${JSON.stringify(size)} is no pair of sizes: [alone, with one friend], null for a way there isn't`;
  return size[0] === size[1] ? `${JSON.stringify(size)}: twice the same is written once` : null;
}

// Every ability by its name. (Some make a canvas while they load.)
export async function allAbilities(folder = new URL('../../engine/abilities/', import.meta.url)) {
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: () => () => {} }) }) };
  globalThis.window ??= { devicePixelRatio: 1 };
  const out = new Map();
  for (const file of (await readdir(folder)).filter(f => f.endsWith('.js')).sort()) {
    const ability = (await import(new URL(file, folder))).default;
    if (ability) out.set(file.slice(0, -3), ability);
  }
  return out;
}

// What one ability offers, with its sizes: [{ kind, size }]. (The skins' moves have none yet: they count as big.)
export const sized = name => !name.startsWith('player');
export const partsOf = ability => Object.entries(PARTS).filter(([, part]) => part.of(ability)).map(([kind, part]) => ({ kind, size: part.size(ability) }));

// What a design has of its own: [{ kind, name, size }].
export function ownThings(design, abilities) {
  const m = design.moves ?? {};
  return Object.entries(PARTS).flatMap(([kind, part]) => [m[kind] ?? []].flat().filter(name => abilities.has(name) && part.of(abilities.get(name)))
    .map(name => ({ kind, name, size: part.size(abilities.get(name)) })));
}
// The small ones among its own things that it does by itself.
export const quiet = things => things.filter(t => t.kind === 'idle' && both(t.size)[0] === 'small').map(t => t.name);
