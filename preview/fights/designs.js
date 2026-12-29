// Everybody there is, with their moves: the companions, and a few made-up player skins. (tools/fights/page.mjs puts all of this into its one file
// instead, where nothing can be fetched.)
import { loadEveryone } from '../../engine/designs.js';
import { loadAbilities } from '../../engine/abilities.js';
import { TEST_SKINS } from '../../tools/skin/test-skins.mjs';
import { testDesign } from '../../tools/skin/test-design.mjs';

export const madeUpSkins = () => Object.fromEntries(Object.keys(TEST_SKINS).map(testDesign).map(design => [design.id, design]));
export async function everyone() {
  const designs = { ...await loadEveryone(), ...madeUpSkins() };
  await loadAbilities(designs);
  return designs;
}
