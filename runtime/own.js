// What a person made for one of our companions, laid into its design. own-skins.js asks for it and keeps the design as it
// was loaded: the skins go into that one every time, never into what came out before.
//
//   effective(base, { skins }, failed) → { design, again, gone }
//
//   base     the design as it was loaded
//   skins    skins as cleanOwnSkin (engine/own-file.js) gives them, in the order they are listed in
//   failed   called with the error of a skin that made the fitting throw: that one is gone, the others are there
//   → design base with each skin, fitted to it as it is drawn today, under design.skins[id] after ours. Without skins
//            it is base itself
//   → again  id -> what the person should look at in that skin (fitSkin), for each of the skins
//   → gone   the ids of those that couldn't be fitted: they aren't in the design
//
// Pure: nothing given to it is changed, and the same base and skins always give the same design. What came out for a skin
// is kept with its base: when one of twelve changes, the others aren't fitted again.

import { fitSkin } from '../engine/own-skin.js';

const fits = new WeakMap();                                   // base -> Map(a skin as text -> what fitSkin gave)

export function effective(base, { skins = [] } = {}, failed = () => {}) {
  const fitted = {}, again = {}, gone = [], before = fits.get(base), now = new Map();
  for (const kept of skins) {
    const { id, from } = kept, text = JSON.stringify(kept);
    let fit = before?.get(text);
    if (!fit) try { fit = fitSkin(kept, base); } catch (e) { failed(e); fit = { skin: null, again: [] }; }
    now.set(text, fit);
    again[id] = fit.again;
    // (from: which skin of ours it was started from. An animation that isn't for that skin isn't for this one either: "notIn"
    // in play-pictures.js.)
    if (fit.skin) fitted[id] = from === undefined ? fit.skin : { ...fit.skin, from }; else gone.push(id);
  }
  fits.set(base, now);
  return { design: skins.length ? { ...base, skins: { ...base.skins, ...fitted } } : base, again, gone };
}
