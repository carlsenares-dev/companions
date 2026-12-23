// Two (or more) pages that share what a person made, for tests: browser tabs with one storage (preview/kept.js), or
// windows of the desktop app (desktop/app/made-host.js), whose side of it is played here by the rules of
// desktop/src-tauri/src/made.rs. Both have the same functions:
//
//   const world = tabs();                     // or app({ files: Map id -> text on the disk at its start })
//   const page = await world.open();          // { runtime, host, files (runtime/made.js), made (maker/companions.js), asked }
//   world.text(id)                            // what is there now, null for nothing; world.ids(): of all that is there
//   world.write(id, text)                     // somebody writes it there in another way
//   await world.heard()                       // every page has been told of everything
//
// Options: later(tell, page) says when a page is told of a change (at once without it); wait(page, name, when) is waited
// for before the host does what it's asked for ("asked") and before it answers ("done"); wrote(id, before, after, page)
// hears of each change of what is there, with the page that made it (undefined: somebody else).
import { pretendRuntime } from './pretend-runtime.mjs';        // (first: it brings what the engine needs of a page while it loads)
import { createMadeHost, followScreen } from '../../desktop/app/made-host.js';
import { bytesIn, LIMITS, readKept } from '../../engine/made-file.js';
import { createMade } from '../../maker/companions.js';
import { createKept } from '../../preview/kept.js';
import { bindMade } from '../../runtime/made.js';

const NOTHING = async () => {};

// The pretend runtime, which also takes a list of who is on screen and tells of designs that come (followScreen).
export function newRuntime() {
  const runtime = pretendRuntime(), { addDesign, inspect: { all } } = runtime, listeners = new Set();
  return Object.assign(runtime, {
    on(type, fn) { if (type === 'change') listeners.add(fn); return () => listeners.delete(fn); },
    async addDesign(design) { await addDesign(design); for (const fn of [...listeners]) fn({ type: 'designs', how: 'added', id: design.id }); },
    setOptions({ companions }) {
      for (const id of runtime.getOptions().companions) if (!companions.includes(id)) runtime.setOnScreen(id, false);
      for (const id of companions) if (all[id]) runtime.setOnScreen(id, true);
    },
  });
}

function pagesOf(open, { wait = NOTHING }) {
  const pages = [];
  return {
    pages,
    async open() {
      const page = { asked: [], n: pages.length, runtime: newRuntime() };
      pages.push(page);
      const host = open(page);
      page.host = { ...host, ...Object.fromEntries(['save', 'remove', 'restore', 'setOnScreen'].map(name => [name, async (...args) => {
        page.asked.push([name, ...args]);
        await wait(page, name, 'asked');
        try { return await host[name](...args); } finally { await wait(page, name, 'done'); }
      }])) };
      page.files = bindMade(page.runtime, page.host);
      page.made = createMade({ runtime: page.runtime, host: page.host });
      page.isOn = id => page.runtime.getOptions().companions.includes(id);
      page.nameOf = id => page.runtime.inspect.all[id]?.design.name;
      await page.made.ready;
      return page;
    },
  };
}
// Tells in its order or in another one, as `later` has it; all() resolves once everything was told.
function telling(later = tell => tell()) {
  const under = new Set();
  return {
    tell(page, fn) {
      const done = Promise.resolve(later(fn, page)).then(() => under.delete(done));
      under.add(done);
    },
    async all() { while (under.size) await Promise.all(under); },
  };
}

// ---------- browser tabs ----------
export function tabs(options = {}) {
  const values = new Map(), { tell, all } = telling(options.later), listeners = [];
  const textOf = (entry = null) => { if (/^-\d+ \d+ /.test(entry)) return null; const written = entry?.match(/^\d+(?: ([\s\S]*))?$/); return written ? written[1] ?? null : entry; };
  let turn = Promise.resolve(), full = false;
  const locks = { request(_, job) { const answer = turn.then(job); turn = answer.catch(() => {}); return answer; } };
  function put(key, value, from) {
    const before = values.get(key) ?? null;
    if (before === value) return;
    if (value === null) values.delete(key); else values.set(key, value);
    if (key.startsWith('made.') && textOf(before) !== textOf(value)) options.wrote?.(key.slice('made.'.length), textOf(before), textOf(value), from);
    // (The browser tells a tab in order.)
    for (const { page, target, storage, queue } of listeners) if (page !== from) {
      queue.push(key);
      tell(page, () => { target.dispatchEvent(Object.assign(new Event('storage'), { key: queue.shift(), storageArea: storage })); });
    }
  }
  const { pages, open } = pagesOf(page => {
    const target = new EventTarget(), storage = {
      get length() { return values.size; }, key: i => [...values.keys()][i] ?? null, getItem: key => values.get(key) ?? null,
      setItem(key, value) { if (full) throw new DOMException('It is full.', 'QuotaExceededError'); put(key, value, page); }, removeItem: key => put(key, null, page),
    };
    listeners.push({ page, target, storage, queue: [] });
    return createKept({ storage, page: target, locks, setOnScreen: (id, on) => page.runtime.setOnScreen(id, on) });
  }, options);
  return {
    name: 'two tabs', pages, open, values,
    text: id => textOf(values.get(`made.${id}`)),
    ids: () => [...values.keys()].map(key => key.slice('made.'.length)).filter(id => textOf(values.get(`made.${id}`)) !== null),
    write: (id, text) => put(`made.${id}`, text),
    fill: on => { full = on; },
    async heard() { await all(); for (const { host } of pages) await host.list(); await all(); },   // (list: what was told is read then)
  };
}

// ---------- the desktop app ----------
export function app({ files = new Map(), ...options } = {}) {
  const disk = files, loaded = new Map(), revs = new Map(), deleted = new Map(), aside = [], cast = new Set(), hosts = [], { tell, all } = telling(options.later);
  let rev = 0, full = false;
  const what = text => { if (text === undefined) return 'nothing'; const { problem } = readKept(text); return ['damaged', 'newer', 'too-big'].includes(problem) ? problem : 'good'; };
  const now = id => ({ id, rev: revs.get(id) ?? 0, text: loaded.get(id) ?? null });
  const refused = (code, id) => ({ code, message: `the app says ${code}`, ...(id && code !== 'newer' && { now: now(id) }) });
  const events = event => { for (const { page, host } of hosts) tell(page, () => host.hear(event)); };
  const put = (id, text, page) => { const before = disk.get(id) ?? null; if (text === null) disk.delete(id); else disk.set(id, text); if (before !== text) options.wrote?.(id, before, text, page); };
  function changed(id, text) {
    revs.set(id, ++rev);
    if (text === null) { loaded.delete(id); events({ type: 'madeRemoved', id, rev }); } else { loaded.set(id, text); events({ type: 'madeSaved', id, rev, text }); }
    return rev;
  }
  function putOnScreen(id, on) {
    if (on) cast.add(id); else cast.delete(id);
    const event = { rev: ++rev, companions: [...cast] };
    events({ type: 'cast', ...event });
    return event;
  }
  // What is there now decides, not what was there before.
  function lookAgain(id) {
    const there = what(disk.get(id));
    if (there === 'good' && disk.get(id) !== loaded.get(id)) { changed(id, disk.get(id)); throw refused('changed', id); }
    return there;
  }
  const buildsOn = (id, on) => { if (now(id).rev !== on) throw refused('changed', id); };
  function roomFor(id, text, had) {
    const others = [...disk].filter(([other]) => other !== id);
    if (had === undefined && others.length >= LIMITS.count) throw refused('too-many', id);
    if (had !== undefined && bytesIn(text) <= bytesIn(had)) return;
    if (others.reduce((sum, [, other]) => sum + bytesIn(other), bytesIn(text)) > LIMITS.together) throw refused('too-much', id);
  }
  const setAside = (id, page) => { aside.push(disk.get(id)); put(id, null, page); };
  const commands = {
    made_save({ id, text, on }, page) {
      const is = what(text);
      if (is !== 'good') throw refused({ damaged: 'not-a-companion' }[is] ?? is);
      const there = lookAgain(id);
      buildsOn(id, on);
      if (there === 'newer' || there === 'too-big') throw refused('newer', id);
      roomFor(id, text, there === 'good' ? disk.get(id) : undefined);
      if (full) throw refused('write-failed', id);
      if (there === 'damaged') setAside(id, page);
      put(id, text, page);
      const saved = changed(id, text);
      if (cast.has(id) && readKept(text).kind !== 'companion') putOnScreen(id, false);
      return { id, rev: saved };
    },
    made_delete({ id, on }, page) {
      const there = lookAgain(id), known = loaded.get(id);
      buildsOn(id, on);
      if (there === 'newer' || there === 'too-big') throw refused('newer', id);
      if (there === 'nothing' && known === undefined) throw refused('not-found', id);
      if (full) throw refused('write-failed', id);
      deleted.set(id, there === 'good' || known === undefined ? disk.get(id) : known);
      if (there === 'damaged' && known !== undefined) setAside(id, page); else put(id, null, page);
      const gone = changed(id, null);
      if (cast.has(id)) putOnScreen(id, false);
      return { id, rev: gone, text: null };
    },
    made_restore({ id, on }, page) {
      buildsOn(id, on);
      if (loaded.has(id) || disk.has(id) || !deleted.has(id)) throw refused('not-found', id);
      const text = deleted.get(id);
      roomFor(id, text, undefined);
      if (full) throw refused('write-failed', id);
      deleted.delete(id);
      put(id, text, page);
      return { id, rev: changed(id, text), text };
    },
    made_deleted: () => ({ all: [...deleted].reverse().filter(([id, text]) => now(id).text === null && !disk.has(id) && what(text) === 'good')
      .map(([id, text]) => ({ id, rev: now(id).rev, text, at: Date.now() })), more: false }),
    set_on_screen: ({ id, on }) => { if (readKept(loaded.get(id)).kind !== 'companion') throw refused('not-found', id); return putOnScreen(id, on); },
  };
  for (const [id, text] of disk) if (what(text) === 'good') { loaded.set(id, text); revs.set(id, ++rev); }
  const { pages, open } = pagesOf(page => {
    const made = { rev, files: [...loaded.keys()].map(now) }, follow = followScreen(page.runtime, [...cast]);
    const host = createMadeHost({ made, screen: follow, invoke: async (command, args) => commands[command](args, page) });
    hosts.push({ page, host });
    return host;
  }, options);
  return {
    name: 'the desktop app', pages, open, disk, aside,
    text: id => disk.get(id) ?? null, ids: () => [...disk.keys()], write: (id, text) => put(id, text),
    fill: on => { full = on; }, heard: all,
  };
}
