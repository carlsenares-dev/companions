// What a host brings only once it's needed (the fights, the colors a person chose), as the website does: a function that
// loads it when it's called. It answers with a promise that never rejects: true once it's here, false when it can't be had.
// While it loads, everybody who asks gets the same promise; after a failure the next one who asks tries again.
//
//   source    loads it: a promise of something once it's here (of nothing, or a rejected one, when it can't be had)
//   without   what there is as long as it's missing, for the one warning in the console: "no fights"
export function bringer(source, without) {
  let coming = null, said = false;
  async function load() {
    try {
      if (await source()) return true;
      throw new Error('nothing came');
    } catch (e) {
      // Not an error of the page's: it goes on without. (Said once.)
      if (!said) console.warn(`Companions: ${without} for now, they could not be loaded:`, e?.message ?? e);
      said = true;
      return false;
    }
  }
  return () => (coming ??= load().finally(() => { coming = null; }));
}
