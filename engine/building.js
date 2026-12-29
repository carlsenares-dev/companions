// A choice outlives its file. A block in a wall outlives even an edit to that file.
// Only the current set is held here. Old pictures and their numbers go with the last block using them.
export const blockChoice = id => 'block:' + id;
export const blockId = choice => typeof choice === 'string' && /^block:my-[a-z0-9]{12}$/.test(choice) ? choice.slice(6) : null;

let current, numbers, serial = 0;
export function checkedBlock(block) {
  (numbers ??= new WeakMap()).set(block, ++serial);
  return block;
}
// own-blocks.js checks the complete set before replacing it here.
export function replaceBlocks(blocks) {
  current = blocks;
}
export const buildingBlock = kind => numbers?.has(kind) ? kind : current?.get(blockId(kind));
export const blockKey = kind => numbers?.get(buildingBlock(kind)) ?? (typeof kind === 'string' ? kind : 'own');
