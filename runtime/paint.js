// The colors a person chose for a companion (engine/paint.js), and its clothes (engine/clothes.js), as the runtime has them. Most
// hosts have the code for both from the start, and nothing here does anything then. The website brings it, all in one file, when the
// settings of a companion on the page hold such a choice, as few do (or with its menu, where they are made: whoever brings it calls
// hooks.paintCame).
//
// Nobody is seen in other colors or without clothes first: one with a choice isn't there before the code is, and one that gets a
// choice stays as it looks until then. When it can't be had, they are in their design's own colors for that skin and have no clothes
// on. Their choice stays saved, and it's asked for again with the next one that comes or gets a choice.
import { HERE as CLOTHES } from '../engine/clothes.js';
import { HERE } from '../engine/paint.js';
import { hooks } from '../engine/hooks.js';
import { applySettings, checkPaint, dress, wear, wornOf } from '../engine/settings.js';
import { lookFor } from '../engine/skins.js';
import { bringer, waitForFile } from './later.js';

const WAIT = 10000;                         // ms

const colored = paint => Object.keys(checkPaint(paint)).length > 0, clothed = outfit => (outfit?.body ?? 'none') !== 'none';
// Of settings, or of a companion: whether a choice in there needs what isn't here.
const lacks = ({ paint, outfit }) => (!HERE && colored(paint)) || (!CLOTHES && clothed(outfit));
const chosen = ({ paint, chosen: { outfit } }) => ({ paint, outfit });

// source: brings it (paint-source.js). everybody(): the companions there are. changed(me): hears of one that looks different now.
export function createPaint(source, everybody, changed) {
  const bring = bringer(async () => { await source(); return HERE; }, 'no colors a person chose and no clothes');
  const own = me => { wear(me, lookFor(me.design, wornOf(me).skin, me.paint)); dress(me); changed(me); };
  hooks.paintCame = () => everybody().filter(me => colored(me.paint) || clothed(me.chosen.outfit)).forEach(own);
  return {
    // Before companions with these settings (a list) are made: a promise while the code for them has to come.
    // (A file can hang without ever failing: after WAIT they come without it, and have it on once it's here.)
    before(settings) {
      if (!settings.some(lacks)) return null;
      const coming = bring();
      return waitForFile(coming, null, WAIT).then(here => { if (here === null) coming.then(came => { if (came) hooks.paintCame(); }); });
    },
    // These settings for one that is there.
    apply(me, settings) {
      const look = me.look;
      applySettings(me, settings);
      if (!lacks(chosen(me))) return;
      wear(me, look);
      bring().then(here => { if (!here) own(me); });
    },
  };
}
