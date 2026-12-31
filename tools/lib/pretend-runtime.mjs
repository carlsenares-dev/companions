// A runtime that only remembers what it was asked to show, for tests of what is kept (runtime/made.js,
// maker/companions.js, maker/drafts.js). refuses: the names of designs it can't show.
import '../live-runtime.mjs';                                 // (what the engine needs of a page while it loads)
import { effective } from '../../runtime/own.js';

export function pretendRuntime() {
  const all = Object.create(null), companions = new Set(), refuses = new Set(), settings = new Map();   // (settings: also of one that is gone, as in the real one)
  const show = (id, design) => { if (refuses.has(design.name)) throw new Error(`${design.name} can't be shown`); all[id] = { design }; return true; };
  const USUAL = { skin: 'original', paint: {}, outfit: { body: 'none', head: 'none' }, size: 0, activity: null, parachute: { color: 'match', pattern: 'plain' }, plays: {}, does: {} };
  const settingsOf = id => { if (!all[id]) throw new Error(`no ${id}`); return { ...USUAL, ...settings.get(id) }; };
  const later = new Map();                                    // a companion's id -> its design, for one that is listed and not loaded yet
  const own = new Map(), moves = new Map(), scenes = new Map(); // a companion's id -> the skins and animations it was given last
  const wishes = new Map();                                    // preferences: key -> what was set
  let blocks = [], colors = [], hats = [], place = null;                                 // those it was given last, and what says where they sit
  const keep = (kept, id, list) => { if (list?.length) kept.set(id, list); else if (list) kept.delete(id); };
  return {
    get blocks() { return blocks; }, setBlocks(list) { blocks = list; },
    get colors() { return colors; }, setColors(list) { colors = list; },
    own, moves, setOwn(id, { skins, animations, scenes: around }) { keep(own, id, skins); keep(moves, id, animations); keep(scenes, id, around); }, get hats() { return hats; }, get placeOf() { return place; }, setHats(all, placeOf) { hats = all; place = placeOf; },
    getCompanion: settingsOf, setCompanion: (id, next) => { settings.set(id, { ...settingsOf(id), ...next }); },
    isSaved: async () => true,
    later, getCompanions: () => [...Object.keys(all), ...later.keys()],
    async ready(ids) { for (const id of ids) if (later.has(id)) { all[id] = { design: later.get(id) }; later.delete(id); } },
    // (What rests is what the real one would let rest: they are laid into the design.)
    getOwn(id) { const { plays, does } = settingsOf(id), { again, gone, rests } = effective(all[id].design, { skins: own.get(id), animations: moves.get(id), scenes: scenes.get(id), plays, does }); return structuredClone({ again, gone, rests }); },
    inspect: { all }, baseOf: id => all[id]?.design ?? null, refuses, on: () => () => {}, getOptions: () => ({ companions: [...companions] }), getPreference: (key, otherwise) => wishes.get(key) ?? otherwise, setPreference(key, value) { wishes.set(key, value); },
    addDesign: async design => show(design.id, design), replaceDesign: async (id, design) => show(id, design),
    removeDesign(id) { if (!all[id]) throw new Error(`no ${id}`); delete all[id]; companions.delete(id); },
    setOnScreen(id, on) { if (on && !all[id]) throw new Error(`no ${id}`); if (on) companions.add(id); else companions.delete(id); },
  };
}
