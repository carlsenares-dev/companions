// A runtime that only remembers what it was asked to show, for tests of what is kept (runtime/made.js,
// maker/companions.js, maker/drafts.js). refuses: the names of designs it can't show.
import '../live-runtime.mjs';                                 // (what the engine needs of a page while it loads)

export function pretendRuntime() {
  const all = Object.create(null), companions = new Set(), refuses = new Set();
  const show = (id, design) => { if (refuses.has(design.name)) throw new Error(`${design.name} can't be shown`); all[id] = { design }; return true; };
  return {
    inspect: { all }, refuses, on: () => () => {}, getOptions: () => ({ companions: [...companions] }), getPreference: (key, otherwise) => otherwise,
    addDesign: async design => show(design.id, design), replaceDesign: async (id, design) => show(id, design),
    removeDesign(id) { if (!all[id]) throw new Error(`no ${id}`); delete all[id]; companions.delete(id); },
    setOnScreen(id, on) { if (on && !all[id]) throw new Error(`no ${id}`); if (on) companions.add(id); else companions.delete(id); },
  };
}
