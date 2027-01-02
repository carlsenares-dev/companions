// The app's settings window as it is (desktop/app/settings.html), with a stand-in for the app: tools/check-menu.mjs
// puts this before the page's own scripts. It keeps nothing, and a script can have it refuse a request (`fail`) or
// answer late (`wait`). Then a script's way in, as in the preview (preview.js).
import * as steps from './steps.js';
import { APPS, hasIcon, iconOf } from './made-up-apps.js';
import { runHere } from './run.js';

const withModes = new URLSearchParams(location.search).has('modes');
const ASKED = 'refused because the script asked for it';
let events = null, rev = 0, cast = ['bit'];
const files = new Map(), deleted = new Map(), drafts = new Map(), discarded = new Map();
const app = window.app = {
  fail: {},                                  // command -> the code it is refused with
  wait: {},                                  // command -> a promise its answer waits for
  plays: false,                              // whether a Show me finds room, and if not why it says it can't (runtime/showme.js)
  reason: 'room',
  pictures: 'unasked',                       // whether a Mac lets it look at the files on the desktop (desktop/app/pictures.js)
  given: false,                              // whether a Mac lets it look at the screen (desktop/app/access.js)
  dialog: true,                              // whether macOS shows its dialog when it is asked for that
  apps: APPS.slice(0, 60),                   // the apps installed on this computer
  newer: 'newest',                           // what somebody hears who asks for a newer version: that, 'newer' or 'unknown'
  held: 'closing',                           // what a window that stays open to say something held: closing it, or 'quit'
  errors: [],                                // what went wrong in the page
  tell: event => events.onmessage(event),
  // Another window has kept a draft (or it's gone: null).
  drafts: (id, text) => app.tell({ type: text === null ? 'draftRemoved' : 'draftSaved', id, rev: ++rev, text }),
};
const screen = () => ({ rev: ++rev, companions: [...cast] });
const away = (to, from, id) => { to.set(id, { text: from.get(id), at: Date.now(), rev: ++rev }); from.delete(id); };
const gone = (from, there) => ({ all: [...from].filter(([id]) => !there.has(id)).map(([id, one]) => ({ id, ...one })).sort((a, b) => b.rev - a.rev), more: false });
const commands = {
  async settings_attach(args) {
    events = args.events;
    const everybody = await (await fetch('/companions/index.json')).json();
    return { version: '0.9.0', paused: false, debug: true, dock: true, places: true, noInside: [], accessibility: app.given, startWithWindows: false, overFullScreenDefault: false, clickOpensByDefault: ['bit'], pagesOn: ['chromium', 'webkit'],
      ...(withModes && { mode: { mode: 'lively', chosen: false, rev: 0, back: null, until: null } }),
      cast, made: { rev, files: [] }, madeProblems: [], desktopPictures: app.pictures,
      // (Three have come with a newer version: the menu says who they are.)
      store: { 'desktop.apps.seen': JSON.stringify([{ app: 'notes', name: 'Notes' }, { app: 'fox', name: 'Firefox', web: 'browser' }, { app: 'chat', name: 'Discord', web: 'page' }]), 'panel.known': JSON.stringify(everybody.slice(0, -3)) } };
  },
  set_on_screen: ({ id, on }) => { cast = [...cast.filter(one => one !== id), ...on ? [id] : []]; return screen(); },
  set_hidden: ({ on }) => { app.tell({ type: 'paused', on }); return null; },
  set_start_with_windows: ({ on }) => on,
  check_for_updates: () => app.newer,
  made_save: ({ id, text }) => { files.set(id, text); return { id, rev: ++rev }; },
  made_delete: ({ id }) => { away(deleted, files, id); return { id, rev, text: null }; },
  made_restore: ({ id }) => { files.set(id, deleted.get(id).text); return { id, rev: ++rev, text: files.get(id) }; },
  made_deleted: () => gone(deleted, files),
  save_as_file: () => 'saved',
  draft_save: ({ id, text }) => { drafts.set(id, text); return { id, rev: ++rev }; },
  draft_delete: ({ id }) => { away(discarded, drafts, id); return { id, rev, text: null }; },
  draft_restore: ({ id }) => { drafts.set(id, discarded.get(id).text); return { id, rev: ++rev, text: drafts.get(id) }; },
  draft_deleted: () => gone(discarded, drafts),
  accessibility_state: () => app.given,
  ask_accessibility: ({ open }) => (open || app.given ? null : app.dialog),
  desktop_pictures_state: () => app.pictures,
  ask_desktop_pictures: ({ open }) => (open ? app.pictures : app.pictures = 'asking'),
  settings_flush: () => ({ rev: 0, failed: false }),
  settings_sent: ({ stay }) => (stay ? app.held : null),
  app_icon: () => [],                        // (none: the menu shows the name's first letter)
  installed_apps: () => app.apps,
  installed_app_icon: ({ id, size }) => { if (!hasIcon(id)) throw { code: 'gone', message: ASKED }; return iconOf(id, size); },
  show_me: () => (app.plays ? { played: true } : { played: false, reason: app.reason }),
  debug_log: ({ entry }) => { if (entry.kind === 'error') app.errors.push(entry.message ?? entry.source); },
};
window.__TAURI__ = { core: { Channel: class {}, async invoke(command, args = {}) {
  await app.wait[command];
  const code = app.fail[command];
  if (code) throw { code, message: ASKED, now: command === 'set_on_screen' ? screen() : null };
  return commands[command]?.(args) ?? null;
} } };

while (!window.__companions) await new Promise(done => setTimeout(done, 50));
if (withModes) window.createTexts = (await import('./texts.js')).createTexts;
Object.assign(window, { steps, runtime: window.__companions.runtime, panel: window.__companions.panel, ready: true });
await runHere();
