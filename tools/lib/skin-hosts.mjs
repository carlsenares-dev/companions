// Windows for tests of skins (skin-windows.mjs), on each of the two hosts, which keep what was deleted in ways of their own: the
// preview's (preview/kept.js) and the desktop app's (kept-app.mjs).
//
//   const w = world('app');                    // or world('preview')
//   const window = await w.open();             // one more window
//   w.refuse.add('drafts.save');               // what the host refuses from now on
//   w.drafts(), w.made()                       // what is there: Map id -> text
//   await w.restart();                         // all windows are closed, and one opens: for the app that is the next start
//   await w.gone();                            // the texts of what was deleted and could still come back: { made, drafts }
//   await w.goneIds();                         // the same as [id, text] each
//
// world(kind, { hook, tells }): both as in skin-windows.mjs, from the first request of each window on. `refuse` does nothing then.
import { skinWindows } from './skin-windows.mjs';             // (first: it brings what the engine needs of a page while it loads)
import { keptApp } from './kept-app.mjs';

export const refusal = (code, now) => Object.assign(new Error(code), { code, ...(now && { now }) });
export const quietly = async run => { const { error } = console; console.error = () => {}; try { return await run(); } finally { console.error = error; } };   // (what a host refuses is said there)

// From here on the write number `at` of this window is refused, or done without an answer (how: "lost"), or neither done nor answered
// ("never"). Resolves to the names of the writes that were asked for.
export function stopAt(window, at, how) {
  const asked = [];
  window.hook = (go, name) => {
    if (!/\.(save|remove|restore)$/.test(name) || name === 'settings.save') return go();
    asked.push(name);
    if (asked.length - 1 !== at) return go();
    if (how === 'refused') throw refusal('write-failed');
    return how === 'lost' ? go().then(() => new Promise(() => {})) : new Promise(() => {});
  };
  return asked;
}

export function world(kind, how = {}) {
  const app = kind === 'app' ? keptApp() : null, tabs = app ? null : skinWindows(how), refuse = new Set(), windows = [];
  const its = {
    kind, app, refuse, windows, drafts: () => (app ? app.drafts.files : tabs.files.drafts), made: () => (app ? app.made.files : tabs.files.made),
    async open() {
      const page = await app?.open(), window = await (page ? skinWindows({ ...how, disk: page.host }) : tabs).start(), { close } = window;
      if (!how.hook) window.hook = (go, what) => { if (refuse.has(what)) throw refusal('write-failed'); return go(); };
      window.close = () => { close(); page?.drafts.stop(); windows.splice(windows.indexOf(window), 1); };
      windows.push(window);
      return window;
    },
    async goneIds() {
      const texts = app ? ({ deleted, older }) => [...[...deleted].map(([id, { text }]) => [id, text]), ...older.map(({ id, text }) => [id, text])] : async from => (await from.deleted()).all.map(({ id, text }) => [id, text]);
      const [made, drafts] = await Promise.all([app ? app.made : tabs.disk, app ? app.drafts : tabs.disk.drafts].map(texts));
      return { made, drafts };
    },
    async gone() { const { made, drafts } = await its.goneIds(), texts = all => all.map(([, text]) => text); return { made: texts(made), drafts: texts(drafts) }; },
    async restart() { for (const window of [...windows]) window.close(); app?.restart(); return its.open(); },
  };
  return its;
}
