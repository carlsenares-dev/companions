// Windows in which somebody makes skins and animations (animation-windows.mjs), on each of the two hosts: the preview's (preview/kept.js), and the
// desktop app's (kept-app.mjs), which has one settings window at a time, saves files for a person itself and keeps every deleted one. For tests that
// know only what is promised.
//
//   const w = await hostWorld('app');          // or 'preview'. Call it after mock.timers has setTimeout
//   const window = await w.open();             // one more window; in the app the one before has to be closed. open({ here }): with other companions loaded
//   await w.restart();                         // all of them are closed, and one opens: for the app that is the next start
//   w.made(), w.drafts(), w.chosen('bit')      // what is on the disk: Map id -> text; { skin, plays, does }
//   w.refuse.add('made.save')                  // what the host refuses from now on
//   w.revs                                     // the number of the last change of each file that was heard of: Map id -> number
//   w.savedAs                                  // the texts the app has put into files of their own. w.saving: what it answers ("saved"), or a code it refuses with
//   await w.gone()                             // the texts of what was deleted and could still come back: { made, drafts }
//   const { text, file } = await fileOut(w, window, 'skins', 'bit', id)      // what a person has in their file then, however this host does it
import { animationWindows, designOf, scenario, settle } from './animation-windows.mjs';                // (first: it brings what the engine needs of a page while it loads)
import assert from 'node:assert/strict';
import { keptApp } from './kept-app.mjs';
import { cleanName, isTaken, readKept, writeMade } from '../../engine/made-file.js';
import { writeSkin } from '../../engine/own-file.js';
import { openColoring } from '../../maker/coloring.js';
import { addSkin } from '../../maker/source.js';
import { designOf as builtOf, shade, small, tinted } from './drawn-skins.mjs';
import { animated, given } from './made-plays.mjs';

export const HOSTS = ['preview', 'app'];
export const CLAWD = 'clawd';
const USUAL = { skin: 'original', plays: {}, does: {} };

// here: which companions are loaded at the start.
export function hostWorld(kind, { here = ['bit', CLAWD, 'jellyfish'], later } = {}) {
  const app = kind === 'app' ? keptApp() : null, tabs = app ? null : animationWindows({ here, later }), refuse = new Set(), windows = [], settings = new Map(), revs = new Map();
  if (app) app.answers.save_as_file = ({ id }) => {
    const text = app.made.files.get(id), no = code => { throw { code, message: `the app says ${code}` }; };
    if (its.saving !== 'saved' && its.saving !== 'closed') no(its.saving);
    if (text === undefined) no('not-found');
    if (['damaged', 'newer', 'too-big'].includes(readKept(text).problem)) no('newer');
    if (its.saving === 'saved') its.savedAs.push(text);
    return its.saving;
  };
  const its = {
    kind, app, refuse, windows, revs, savedAs: [], saving: 'saved',
    made: () => (app ? app.made.files : tabs.files.made), drafts: () => (app ? app.drafts.files : tabs.files.drafts),
    chosen: companion => ({ ...USUAL, ...(app ? settings : tabs.settings).get(companion) }),
    async open(how = {}) {
      if (app && windows.length) throw new Error('the app has one settings window');
      const page = await app?.open(), world = page ? animationWindows({ here, later, disk: page.host }) : tabs;
      if (app) for (const [id, value] of settings) world.settings.set(id, value);
      const window = await world.start(how), { close } = window;
      window.host.subscribe(({ id, rev }) => { revs.set(id, rev); });
      window.hook = async (go, what) => {
        if (refuse.has(what)) throw Object.assign(new Error('write-failed'), { code: 'write-failed' });
        const answer = await go();
        if (app && what === 'settings.save') for (const [id, value] of world.settings) settings.set(id, value);
        return answer;
      };
      window.close = () => { if (!windows.includes(window)) return; close(); page?.drafts.stop(); windows.splice(windows.indexOf(window), 1); };
      windows.push(window);
      return window;
    },
    async restart(how) { for (const window of [...windows]) window.close(); app?.restart(); return its.open(how); },
    async gone() {
      const texts = app ? ({ deleted, older }) => [...deleted.values(), ...older] : async from => (await from.deleted()).all;
      const [made, drafts] = await Promise.all([app ? app.made : tabs.disk, app ? app.drafts : tabs.disk.drafts].map(texts));
      return { made: made.map(({ text }) => text), drafts: drafts.map(({ text }) => text) };
    },
  };
  return its;
}

// The same test on each host. run({ w, kind, finish, tick, … }): what `scenario` gives (animation-windows.mjs), and the world, with nothing in it yet.
export function onBoth(file, name, run, { timeout, ...how } = {}) {
  for (const kind of HOSTS) scenario(file, `${name} (${kind})`, async its => {
    const w = hostWorld(kind, how);
    try { await run({ ...its, w, kind }); } finally { for (const window of [...w.windows]) window.close(); w.app?.restart(); }
  }, { timeout });
}

// ---------- a file somebody gets ----------
export async function fileOut(w, window, what, companion, id) {
  const before = w.savedAs.length, answer = await window[what].saveFile(companion, id);
  assert.equal(answer?.refused, undefined, JSON.stringify(answer?.refused));
  assert.equal(answer.id, id);
  if (w.app) {
    assert.deepEqual([answer.saved, w.savedAs.length], [true, before + 1]);
    return { text: w.savedAs.at(-1), file: null };
  }
  return { text: answer.text, file: answer.file };
}
export const kindOf = what => (what === 'skins' ? 'companion-skin' : 'companion-animation');

// ---------- skins ----------
// (Clawd is a block: the letter of his drawing is B, and in his skin that color is his body's.)
const hex = n => `#${n.toString(16).padStart(6, '0')}`, letterOf = companion => Object.keys(designOf(companion).body.palette ?? {})[0] ?? null;
// What the editor gives for a skin whose number is n.
export function colored(n, id, { companion = 'bit', name = 'Sunset' } = {}) {
  const it = openColoring(designOf(companion), { id, name });
  it.choose([letterOf(companion) ?? 'B'], hex(n));
  return it.result();
}
export const skinFile = (n, id, name = 'Sunset', companion = 'bit') => writeSkin({ for: companion, skin: colored(n, id, { companion, name }) });
export const numberOfSkin = (skin, companion = 'bit') => { const color = skin?.colors?.[letterOf(companion) ?? 'body']; return color ? parseInt(color.slice(1), 16) : null; };

// A test whose errors name the files as they are called here, not where they are on this computer.
const HERE = new URL('../../', import.meta.url).href;
export const cleanly = run => async (...args) => {
  try { return await run(...args); } catch (error) {
    if (typeof error?.stack === 'string') error.stack = error.stack.replaceAll(HERE, '');
    throw error;
  }
};

// ---------- a companion somebody made ----------
// Its file: small() with these skins ([{ id, n, name }]) and an animation for each of these ([{ id, n, as, name }]) in its drawing.
export function madeSource({ skins = [], animations = [], more = {} } = {}) {
  const drawn = animations.reduce((now, { id, n, as = 'idle', name = 'Hop' }) => given(now, animated(now, as, n, { id, name })), small());
  return { ...skins.reduce((now, { id, n, name = 'Party' }) => addSkin(now, tinted(now, n, id, { name })), drawn), ...more };
}
export function madeFile(id, name, its = {}) { const source = madeSource(its); return writeMade({ design: { ...builtOf(source, name), id }, source }); }
export const insideOf = text => { const { source } = readKept(text, { source: true }); return { skins: (source?.skins ?? []).map(({ id, name }) => [id, name]), animations: (source?.plays ?? []).map(({ id, name }) => [id, name]) }; };
export { builtOf, cleanName, isTaken, settle, shade };
