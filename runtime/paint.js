// The colors a person chose for a companion (engine/paint.js) as the runtime has them. Most hosts have the code for that from
// the start, and nothing here does anything then. The website brings it when the settings of a companion on the page hold
// such a choice, as few do (or with its menu, where they are made: whoever brings it calls hooks.paintCame).
//
// Nobody is seen in other colors first: one with a choice isn't there before the code is, and one that gets a choice stays
// as it looks until then. When it can't be had, they are in their design's own colors for that skin. Their choice stays
// saved, and it's asked for again with the next one that comes or gets a choice.
import { HERE } from '../engine/paint.js';
import { hooks } from '../engine/hooks.js';
import { applySettings, checkPaint, wear, wornOf } from '../engine/settings.js';
import { lookFor } from '../engine/skins.js';
import { bringer } from './later.js';

const chose = ({ paint }) => Object.keys(checkPaint(paint)).length > 0;

// source: brings it (paint-source.js). everybody(): the companions there are. changed(me): hears of one that looks different now.
export function createPaint(source, everybody, changed) {
  const bring = bringer(async () => { await source(); return HERE; }, 'no colors a person chose');
  const own = me => { wear(me, lookFor(me.design, wornOf(me).skin, me.paint)); changed(me); };
  hooks.paintCame = () => everybody().filter(chose).forEach(own);
  return {
    // Before companions with these settings (a list) are made: a promise while the code for them has to come.
    before: settings => (!HERE && settings.some(chose) ? bring() : null),
    // These settings for one that is there.
    apply(me, settings) {
      const look = me.look;
      applySettings(me, settings);
      if (HERE || !chose(me)) return;
      wear(me, look);
      bring().then(here => { if (!here) own(me); });
    },
  };
}
