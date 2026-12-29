// The complete list from a host. A frame gets copies, so check those as strictly as files.
// A block already checked here is the very same object in the menu and in a move.
import { buildingBlock, replaceBlocks } from './building.js';
import { blockOf } from './own-file.js';

export function bringBlocks(list) {
  const blocks = new Map();
  if (Array.isArray(list)) for (const one of list) {
    const block = (typeof one === 'object' && buildingBlock(one)) || blockOf(one);
    if (block) blocks.set(block.id, block);
  }
  replaceBlocks(blocks);
}
