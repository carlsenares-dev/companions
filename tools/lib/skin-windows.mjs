// One or more windows in which somebody colors skins for companions that are there already (maker/own-skins.js), over one store
// of files (preview/kept.js) and one app that has what was chosen. The app says each choice to every other window, in the order
// it took them. For tests: call skinWindows after mock.timers has setTimeout.
//
//   const world = skinWindows();
//   const window = await world.start();        // { runtime, host, made, drafts, skins, asked, hook }
//   world.files.made, world.files.drafts       // what is on the disk: Map id -> text
//   world.chosen('bit')                        // what the app has as chosen
//   window.crossed.has('bit')                  // another window's choice came while the app hadn't taken this one's yet: until the
//                                              // next choice the app takes from it this one can show something else than the app has
//
// window.animations: the same for animations (maker/own-animations.js), from the first time somebody asks for it, and window.hats for hats
// (maker/own-hats.js).
//
// hook(go, what, args, window): what becomes of a request, "made.save", "drafts.remove", "settings.save", …; go() does it.
// tells(give, window, what): when a window hears of a change; what: "made", "drafts" or "settings".
import { pretendRuntime } from './pretend-runtime.mjs';       // (first: it brings what the engine needs of a page while it loads)
import { isDeepStrictEqual } from 'node:util';
import { design } from '../live-runtime.mjs';
import { readDraft, readKept } from '../../engine/made-file.js';
import { openColoring } from '../../maker/coloring.js';
import { createMade } from '../../maker/companions.js';
import { createDrafts } from '../../maker/drafts.js';
import { createAnimations } from '../../maker/own-animations.js';
import { createBlocks } from '../../maker/own-blocks.js';
import { createObjects } from '../../maker/own-objects.js';
import { createScenes } from '../../maker/own-scenes.js';
import { createColors } from '../../maker/own-colors.js';
import { createHats } from '../../maker/own-hats.js';
import { createSkins } from '../../maker/own-skins.js';
import { createKept } from '../../preview/kept.js';
import { bindMade } from '../../runtime/made.js';

const turn = () => new Promise(resolve => setImmediate(resolve));
export const settle = async (turns = 14) => { while (turns--) await turn(); };

// Two things a person asks for in one window at the same moment: `first` stops at its first request called `at`, then comes `second`, and
// everything goes on. Resolves to what both have answered.
export async function crossing(window, first, at, second) {
  let go = null;
  window.hook = (ask, what) => (what === at && !go ? new Promise(resolve => { go = () => resolve(ask()); }) : ask());
  const one = first();
  await settle();
  if (!go) throw new Error(`the first one never asked for ${at}`);
  const other = second();
  await settle();
  go();
  const answers = await Promise.all([one, other]);
  await settle();
  window.hook = null;
  return answers;
}

// A skin for Bit with one color chosen, as an editor gives it: which color it is, is all that matters.
const coloring = openColoring(design('bit'), { id: 'my-000000000000', name: 'Any' });
coloring.choose(['B'], '#123456');
const plain = coloring.result();
export const colored = (n, id, name = 'Sunset') => ({ ...structuredClone(plain), id, name, colors: { B: `#${n.toString(16).padStart(6, '0')}` } });
export const which = skin => (skin?.colors?.B ? parseInt(skin.colors.B.slice(1), 16) : null);
export const inSkin = text => (text ? which(readKept(text).skin) : null);
export const inDraft = text => (text ? which(readDraft(text).source?.skin) : null);

export function skinWindows({ hook = go => go(), tells = give => give(), disk = createKept({ setOnScreen() {} }), designs = { bit: design('bit'), ghost: design('ghost') } } = {}) {
  const files = { made: new Map(), drafts: new Map() }, stores = { made: disk, drafts: disk.drafts }, windows = [], changes = [], settings = new Map();
  let taken = 0;                                               // how many choices the app has taken
  for (const kind of ['made', 'drafts']) stores[kind].subscribe(({ id, rev, text }) => {
    changes.push({ kind, id, rev, before: files[kind].get(id) ?? null, text });
    if (text === null) files[kind].delete(id); else files[kind].set(id, text);
  });
  const usual = { skin: 'original', outfit: { body: 'none', head: 'none' }, parachute: { color: 'match', pattern: 'plain' }, plays: {}, does: {} };
  const partOf = ({ skin, outfit, parachute, plays, does }) => ({ skin, outfit, parachute, plays, does });   // (what is chosen of what somebody made; plays and does are replaced as a whole)

  function open({ here = Object.keys(designs) } = {}) {
    const window = { hook: null, asked: [], closed: false, n: windows.length }, stops = [], listeners = { change: new Set(), destroy: new Set() };
    const ask = (go, what, args) => { window.asked.push([what, ...args]); return (window.hook ?? hook)(go, what, args, window); };
    const runtime = window.runtime = pretendRuntime(), { getCompanion, setCompanion: set } = runtime, unsaved = new Set(), sending = new Map(), heard = new Map(), onWay = [], crossed = window.crossed = new Set();
    for (const id of here) runtime.inspect.all[id] = { design: designs[id] };
    for (const [id, value] of settings) if (here.includes(id)) set(id, value);
    const put = (id, next) => {
      set(id, { ...next, ...(next.parachute && { parachute: { ...getCompanion(id).parachute, ...next.parachute } }) });
      for (const fn of [...listeners.change]) fn({ type: 'companion', id });
    };
    // What the app says of a choice in another window: it counts when it's newer than what was heard before, whatever is on its
    // way from here.
    window.hear = (id, value, number) => {
      if (window.closed || number <= (heard.get(id) ?? 0)) return;
      heard.set(id, number);
      if (onWay.includes(id)) crossed.add(id); else crossed.delete(id);
      if (!isDeepStrictEqual(partOf(getCompanion(id)), { ...usual, ...value })) put(id, { ...usual, ...value });
    };
    Object.assign(runtime, {
      on(type, fn) { listeners[type].add(fn); return () => listeners[type].delete(fn); },
      // It's seen at once, and goes to the app one after the other.
      setCompanion(id, next) {
        put(id, next);
        const value = partOf(getCompanion(id));
        let isOnWay = true;
        const wasCrossed = crossed.has(id);                    // (when the app doesn't take this one, it still shows something else)
        const isTaken = () => { if (isOnWay) onWay.splice(onWay.indexOf(id), 1); isOnWay = false; };
        if (!onWay.includes(id)) crossed.delete(id);
        onWay.push(id);
        const sent = (sending.get(id) ?? Promise.resolve()).then(() => ask(async () => {
          isTaken();
          settings.set(id, value);
          const number = ++taken;
          for (const other of windows) if (other !== window) tells(() => other.hear(id, value, number), other, 'settings');
        }, 'settings.save', [id, value])).then(() => { unsaved.delete(id); }, () => { isTaken(); unsaved.add(id); if (wasCrossed) crossed.add(id); });
        sending.set(id, sent);
        sent.then(() => { if (sending.get(id) === sent) sending.delete(id); });
      },
      async isSaved(id) { while (sending.has(id)) await sending.get(id); return !unsaved.has(id); },
    });
    const side = kind => ({
      ...Object.fromEntries(['list', 'save', 'remove', 'restore', 'deleted'].map(name => [name, async (...args) => ask(() => stores[kind][name](...args), `${kind}.${name}`, args)])),
      subscribe(fn) { const stop = stores[kind].subscribe(change => tells(() => { if (!window.closed) fn(change); }, window, kind)); stops.push(stop); return stop; },
    });
    window.host = { ...side('made'), drafts: side('drafts'), setOnScreen: async (id, on) => runtime.setOnScreen(id, on),
      ...(disk.saveFile && { saveFile: async id => ask(() => disk.saveFile(id), 'made.saveFile', [id]) }) };   // (the app's host: kept-app.mjs)
    window.made = createMade({ runtime, host: window.host });
    window.drafts = createDrafts({ host: window.host, made: window.made });
    window.skins = createSkins({ runtime, made: { ...window.made, deleted: window.drafts.deleted }, drafts: window.drafts, host: window.host });
    for (const [name, create] of [['animations', createAnimations], ['hats', createHats], ['colors', createColors], ['blocks', createBlocks], ['scenes', createScenes], ['objects', createObjects]]) Object.defineProperty(window, name, { get: () => create({ runtime, made: { ...window.made, deleted: window.drafts.deleted }, drafts: window.drafts, host: window.host }) });
    window.chosen = id => getCompanion(id).skin;
    window.close = () => { window.closed = true; window.drafts.stop(); bindMade(runtime, window.host).stop(); for (const fn of listeners.destroy) fn(); for (const stop of stops) stop(); };
    windows.push(window);
    return window;
  }
  return { disk, files, changes, windows, settings, open, chosen: id => (settings.get(id) ?? usual).skin,
    async start(more) { const window = open(more); await window.skins.ready; await settle(); return window; },
    draftOf: skin => { const found = [...files.drafts].find(([, text]) => readDraft(text).source?.id === skin); return found ? { id: found[0], ...readDraft(found[1]) } : null; } };
}
