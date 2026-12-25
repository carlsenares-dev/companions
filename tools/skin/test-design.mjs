// A made-up player skin (test-skins.mjs) as a companion, with all the moves of its plan, for tests and
// the gallery: nobody's own skin is in here.
import { applyPlan } from '../../engine/plans.js';
import { build } from '../../maker/plans/player.js';
import { normalize, readSkin } from '../../maker/skin/read.js';
import { TEST_SKINS } from './test-skins.mjs';

export const testDesign = key => ({ id: `skin-${key}`, name: TEST_SKINS[key].name, ...applyPlan(build(readSkin(normalize(TEST_SKINS[key].draw()))).design) });
