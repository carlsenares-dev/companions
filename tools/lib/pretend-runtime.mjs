// A runtime that only remembers what it was asked to show, for tests of what is kept (runtime/made.js,
// maker/companions.js, maker/drafts.js). refuses: the names of designs it can't show.
import '../live-runtime.mjs';                                 // (what the engine needs of a page while it loads)

export function pretendRuntime() {
  const all = Object.create(null), companions = new Set(), refuses = new Set(), settings = new Map();   // (settings: also of one that is gone, as in the real one)
  const show = (id, design) => { if (refuses.has(design.name)) throw new Error(`${design.name} can't be shown`); all[id] = { design }; return true; };
  const USUAL = { skin: 'original', paint: {}, outfit: { body: 'none', head: 'none' }, size: 0, activity: null, parachute: { color: 'match', pattern: 'plain' }, does: {} };
  const settingsOf = id => { if (!all[id]) throw new Error(`no ${id}`); return { ...USUAL, ...settings.get(id) }; };
  const own = new Map();                                       // a companion's id -> the skins somebody made that it was given last
  return {
    own, setOwn(id, { skins }) { if (skins.length) own.set(id, skins); else own.delete(id); },
    getCompanion: settingsOf, setCompanion: (id, next) => { settings.set(id, { ...settingsOf(id), ...next }); },
    inspect: { all }, refuses, on: () => () => {}, getOptions: () => ({ companions: [...companions] }), getPreference: (key, otherwise) => otherwise,
    addDesign: async design => show(design.id, design), replaceDesign: async (id, design) => show(id, design),
    removeDesign(id) { if (!all[id]) throw new Error(`no ${id}`); delete all[id]; companions.delete(id); },
    setOnScreen(id, on) { if (on && !all[id]) throw new Error(`no ${id}`); if (on) companions.add(id); else companions.delete(id); },
  };
}
