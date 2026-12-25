// One or more windows in which somebody makes animations (maker/own-animations.js) and skins (maker/own-skins.js) for companions that
// are there already, over one store of files (preview/kept.js) and one app that has what was chosen: the skin, the parachute, the
// animation of each moment (`plays`) and the switches (`does`). Like skin-windows.mjs, with what an animation needs besides. For tests from
// outside: only what the calls answer, what is on the disk and what the app has is looked at.
//
//   const world = animationWindows();          // call it after mock.timers has setTimeout
//   const window = await world.start();        // { runtime, host, made, drafts, skins, animations, asked, hook, closed, close }
//   world.files.made, world.files.drafts       // what is on the disk: Map id -> text
//   world.chosen('bit', 'walk')                // what the app has as chosen there: 'walk', 'fly', 'sleep' and 'attack': an id or null;
//                                              // 'skin'; an id: whether that one for now and then, or that dance, is switched on
//   window.chosen('bit', 'walk')               // the same as this window has it
//   world.draftsOf('bit', id)                  // the drafts about that animation: [{ draft, name, was, source, text }]
//
// OWN_ANIMATIONS=<a file> takes the module from there instead of maker/own-animations.js. Where there is none, isThere is false.
//
// The settings go the way they go in the app (desktop/app/store.js, runtime/index.js): a companion's are one text, setCompanion is seen at
// once and sent one after the other, `plays` and `does` are taken as a whole, and what can't be in them is dropped. The app says each to
// every other window, in the order it took them. The design a companion has in `inspect.all` has everything laid in that a person made
// (runtime/own.js), as in the real runtime, and `baseOf` gives the one that was loaded. getOwn(id): what that says now.
//
// hook(go, what, args, window): what becomes of a request, "made.save", "drafts.remove", "settings.save", …; go() does it.
// tells(give, window, what): when a window hears of a change; what: "made", "drafts" or "settings".
// here: the companions that are loaded at the start. later: those the runtime knows and loads only when asked (ready).
// window.broken.add(id): that animation has thrown, and rests ("wrong").
import { pretendRuntime } from './pretend-runtime.mjs';       // (first: it brings what the engine needs of a page while it loads)
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import nodeTest from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { design } from '../live-runtime.mjs';
import { isMadeId } from '../../engine/made-file.js';
import { mainOf } from '../../engine/at-rest.js';
import { cleanAnimation, writeAnimation } from '../../engine/own-file.js';
import { playName } from '../../engine/play-pictures.js';
import { createMade } from '../../maker/companions.js';
import { createDrafts } from '../../maker/drafts.js';
import { createPlayWork } from '../../maker/editor/play-work.js';
import { createSkins } from '../../maker/own-skins.js';
import { createKept } from '../../preview/kept.js';
import { bindMade } from '../../runtime/made.js';
import { effective } from '../../runtime/own.js';

// ---------- the module ----------
const given = process.env.OWN_ANIMATIONS, place = given ? pathToFileURL(resolve(given)) : new URL('../../maker/own-animations.js', import.meta.url);
export const isThere = existsSync(place);
const loaded = isThere ? await import(place.href) : {};
export const createAnimations = loaded.createAnimations;
const NOT_THERE = 'the module isn’t there: maker/own-animations.js';

// A test of the module. Without it only the first of a file says so, and the others are left out.
const inFiles = new Set();
export function moduleTest(file, name, options, run) {
  if (!inFiles.has(file)) {
    inFiles.add(file);
    nodeTest('The module for a person’s animations is there.', () => {
      assert.ok(isThere, NOT_THERE);
      assert.equal(typeof createAnimations, 'function', 'the module gives createAnimations');
    });
  }
  return nodeTest(name, { ...options, ...(typeof createAnimations !== 'function' && { skip: NOT_THERE }) }, async t => {
    try { await run(t); } catch (error) {
      // (No path of the computer it ran on.)
      if (typeof error?.stack === 'string') error.stack = error.stack.replaceAll(new URL('../../', import.meta.url).href, '');
      throw error;
    }
  });
}

// ---------- moments ----------
// One that walks, and one that flies. (ANIMATION_OF=clawd, or the third argument of a script: another one that walks. He is a block the engine draws by itself.)
export const BIT = process.env.ANIMATION_OF || process.argv[4] || 'bit', JELLY = 'jellyfish';
export const PICKED = ['walk', 'fly', 'sleep', 'attack'];      // the moments with one animation each
const SWITCHED = ['idle', 'dance'];                            // those with any number of them, each with a switch
export const MOMENTS = [...PICKED, ...SWITCHED], isSwitched = as => SWITCHED.includes(as);
// A companion that has that moment.
export const whoHas = as => (as === 'fly' ? JELLY : BIT);
export const idFor = n => `my-${String(n).padStart(12, '0')}`;

// ---------- an animation, as the editor gives it ----------
// The one letter that says which it is: its color is a number, on one square of its first picture.
const MARK = 'z', colorOf = n => `#${n.toString(16).padStart(6, '0')}`;
export const numberOf = it => (it?.colors?.[MARK] ? parseInt(it.colors[MARK].slice(1), 16) : null);
function numbered(out, n) {
  if (out.colors[MARK]) return { ...out, colors: { ...out.colors, [MARK]: colorOf(n) } };
  const [first, ...rest] = out.play.pictures, r = first.art.findIndex(row => /[^.]/.test(row)), c = first.art[r].search(/[^.]/), row = first.art[r];
  const art = first.art.with(r, row.slice(0, c) + MARK + row.slice(c + 1));
  return { ...out, colors: { ...out.colors, [MARK]: colorOf(n) }, play: { ...out.play, pictures: [{ ...first, art }, ...rest] } };
}

const begun = new Map(), designs = new Map();
export const designOf = id => { if (!designs.has(id)) designs.set(id, design(id)); return designs.get(id); };
// What an editor gives (`out`) for an animation that somebody has just begun, with that number on it: { play, colors, follows, on }. The name in
// it says nothing, as with the editor: that is told beside it. base: the companion as it is drawn, when that isn't as it's loaded today.
export function drawn(n, { companion = BIT, as = 'idle', id = idFor(1), way = 'still', base = designOf(companion) } = {}) {
  const text = `${companion} ${as} ${way}`, isUsual = base === designOf(companion);
  let out = isUsual ? begun.get(text) : null;
  if (!out) {
    // (A dance is begun as one for now and then, and then has no times: so this asks for no editor that has dances.)
    const its = as === 'dance' ? 'idle' : as, work = createPlayWork({ design: base, as: its, name: '', id });
    if (work.state().as !== its) throw new Error(`${companion} has no ${as}`);
    work.begin(work.ways().some(one => one.id === way) ? way : 'still');
    ({ out } = work.result());
    if (!out) throw new Error(`${companion}, ${as}: ${work.result().problem}`);
    if (as === 'dance') { const { times, ...play } = out.play; out = { ...out, play: { ...play, as } }; }
    if (isUsual) begun.set(text, out);
  }
  const its = numbered(structuredClone({ ...out, play: { ...out.play, id } }), n), clean = cleanAnimation({ for: companion, ...its });
  if (!clean || clean.left) throw new Error('That isn’t a clean animation');
  return its;
}
// The same work, one step later: other colors on it.
export const later = (out, n) => numbered(structuredClone(out), n);
// What `open` gave, as an editor has it before anything is changed.
export const inEditor = opened => { const { play, colors, follows, on } = opened.editor; return { play, colors, follows, on }; };
// The text of a file with it.
export const fileOf = (n, { name = 'Hop', companion = BIT, ...how } = {}) => {
  const out = drawn(n, { companion, ...how });
  return writeAnimation({ for: companion, ...out, play: { ...out.play, name } });
};

// One for flying, for a companion that never flies: its pictures are as large as its drawing, so it's a whole file, but it can't play.
export function flightless(n, id = idFor(n)) {
  const bit = designOf(BIT), art = mainOf(bit, 'front').map(row => row.replaceAll(' ', '.')), { on } = drawn(n, { id }), ms = 200;
  return numbered({ colors: Object.fromEntries(Object.entries(bit.body.palette).map(([ch, color]) => [ch, color.toLowerCase()])), follows: {}, on, play: { id, name: 'Unnamed', as: 'fly', view: 'front', pictures: [{ art, ms }, { art, ms }] } }, n);
}

// The companion as we could draw it one day: stripes in two of its colors all over, and these letters are gone. The same size.
export function redrawn(companion = BIT, gone = ['H', 'p']) {
  const its = structuredClone(designOf(companion)), { body } = its, [one, two] = Object.keys(body.palette).filter(ch => ch.length === 1 && !gone.includes(ch));
  const striped = rows => rows.map((row, r) => [...row].map((ch, c) => (ch === '.' || ch === ' ' ? ch : (r + c) % 3 ? one : two)).join(''));
  const rows = view => { for (const it of [view, ...Object.values(view.variants ?? {})]) if (Array.isArray(it.art)) it.art = it.art.map(row => [...row].map(ch => (gone.includes(ch) ? two : ch)).join('')); };
  body.art = striped(body.art); rows(body);
  if (body.side) { if (body.side.art) body.side.art = striped(body.side.art); rows(body.side); }
  for (const ch of gone) delete body.palette[ch];
  if (Array.isArray(body.keep)) body.keep = body.keep.filter(ch => !gone.includes(ch));
  return its;
}

// What is in a file's text, or in a draft's: { for, id, name, as, on, play, colors, follows, number }, or null.
export function inFile(text) {
  const file = text ? JSON.parse(text) : null;
  return file?.play ? { ...file, id: file.play.id, name: file.play.name, as: file.play.as, number: numberOf(file) } : null;
}
export function inDraft(text) {
  const { name = null, was = null, source } = text ? JSON.parse(text) : {};
  return source?.plan === 'animation' ? { name, was, source, for: source.for, id: source.id, as: source.play?.as, number: numberOf(source) } : null;
}

// ---------- what a list says ----------
// { animations, drafts, missing } of a companion, however `list` names the first one and puts the last one: the rows of those that are kept,
// those that were never used, and [{ as, id, name }] for each picked one that isn't here (`as` where it says which moment).
export function listOf({ animations }, companion) {
  const list = animations.list(companion), rows = Array.isArray(list) ? list : list?.animations ?? list?.plays ?? list?.kept ?? list?.all;
  assert.ok(Array.isArray(rows), 'list gives the animations of a companion as a list');
  const missing = list.missing ?? null, isOne = missing && typeof missing === 'object' && Object.hasOwn(missing, 'id');
  return { animations: rows, drafts: list.drafts ?? [],
    missing: !missing ? [] : Array.isArray(missing) ? missing : isOne ? [missing] : Object.entries(missing).filter(([, it]) => it).map(([as, it]) => ({ as, ...it })) };
}
export const rowOf = (window, companion, id) => listOf(window, companion).animations.find(row => row.id === id);
export const draftRowOf = (window, companion, id) => listOf(window, companion).drafts.find(row => row.id === id);
// Why one rests, or null: as a word, or in an object with more about it.
export const restsOf = row => (typeof row.rests === 'string' ? row.rests : row.rests?.why ?? null);

// ---------- the windows ----------
const turn = () => new Promise(done => setImmediate(done));
export const settle = async (turns = 14) => { while (turns--) await turn(); };
const isOwn = id => typeof id === 'string' && isMadeId(id);
const USUAL = { skin: 'original', paint: {}, outfit: { body: 'none', head: 'none' }, size: 0, activity: null, parachute: { color: 'match', pattern: 'plain' }, plays: {}, does: {} };
const clone = value => structuredClone(value);
// As applySettings (engine/settings.js) leaves them.
function cleaned({ plays, does, ...rest }) {
  const isOfOwn = name => isOwn(name.slice(name.indexOf('.') + 1));
  return { ...clone(rest), plays: Object.fromEntries(PICKED.filter(as => isOwn(plays?.[as])).map(as => [as, plays[as]])),
    does: Object.fromEntries(Object.entries(does ?? {}).filter(([name, on]) => (isOfOwn(name) ? on === false : typeof on === 'boolean'))) };
}
export const slotIn = (value, companion, slot) => (slot === 'skin' ? value.skin : PICKED.includes(slot) ? value.plays[slot] ?? null : value.does[playName({ id: companion }, { id: slot })] !== false);

export function animationWindows({ hook = go => go(), tells = give => give(), disk = createKept({ setOnScreen() {} }), bases = {}, here = [BIT, JELLY], later: known = [] } = {}) {
  const files = { made: new Map(), drafts: new Map() }, stores = { made: disk, drafts: disk.drafts }, windows = [], changes = [], settings = new Map(), saves = [];
  let taken = 0;                                               // how many choices the app has taken
  for (const kind of ['made', 'drafts']) stores[kind].subscribe(({ id, rev, text }) => {
    changes.push({ kind, id, rev, before: files[kind].get(id) ?? null, text });
    if (text === null) files[kind].delete(id); else files[kind].set(id, text);
  });
  const usual = id => clone(settings.get(id) ?? USUAL);

  function open({ here: mine = here, later: others = known, bases: its = bases } = {}) {
    const window = { hook: null, asked: [], closed: false, n: windows.length, broken: new Set() }, stops = [], listeners = { change: new Set(), destroy: new Set() };
    const ask = (go, what, args) => { window.asked.push([what, ...args]); return (window.hook ?? hook)(go, what, args, window); };
    const emit = (type, change) => { for (const fn of [...listeners[type] ?? []]) try { fn(change); } catch (error) { console.error(error); } };
    const runtime = window.runtime = pretendRuntime(), { all } = runtime.inspect;
    const base = new Map(), values = new Map(), own = new Map(), laid = new Map(), touched = new Map();       // by the companion's id. touched: how often anything about it changed
    const unsaved = new Set(), sending = new Map(), heard = new Map(), onWay = new Map(), crossed = window.crossed = new Set();
    const touch = id => { touched.set(id, (touched.get(id) ?? 0) + 1); };
    const isKnown = id => all[id] || others.includes(id), valueOf = id => { if (!values.has(id)) values.set(id, usual(id)); return values.get(id); };
    const need = id => { if (!all[id]) throw new Error(others.includes(id) ? `${id} isn't loaded yet: ready(['${id}']) first.` : `Unknown companion: ${id}`); };

    // Everything a person made for it, laid into its design as it was loaded.
    function laidIn(id) {
      if (laid.get(id)?.at !== touched.get(id)) {
        const { skins = [], animations = [] } = own.get(id) ?? {}, { plays, does } = valueOf(id), isWrong = ({ play }) => window.broken.has(play.id);
        const { design: now, again, gone, rests } = effective(base.get(id), { skins, animations: animations.filter(one => !isWrong(one)), plays, does }, error => console.error(error));
        const whys = new Map(rests.map(({ id: one, why }) => [one, why]));
        laid.set(id, { at: touched.get(id), design: now, again, gone, rests: animations.flatMap(one => { const why = isWrong(one) ? 'wrong' : whys.get(one.play.id); return why ? [{ id: one.play.id, why }] : []; }) });
      }
      return laid.get(id);
    }
    // (Worked out only for whoever asks: a test has many changes nobody looks at.)
    const tellOwn = id => emit('change', { type: 'own', id, get again() { return laidIn(id).again; }, get gone() { return laidIn(id).gone; }, get rests() { return laidIn(id).rests; } });
    const add = (id, its) => { base.set(id, its); touch(id); all[id] = { get design() { return laidIn(id).design; } }; };
    const wants = id => { const { animations = [] } = own.get(id) ?? {}, value = valueOf(id); return animations.map(({ play }) => slotIn(value, id, isSwitched(play.as) ? play.id : play.as)).join(); };
    // Seen at once.
    function put(id, next) {
      const old = valueOf(id), before = wants(id);
      values.set(id, cleaned({ ...old, ...next, outfit: { ...old.outfit, ...next.outfit }, parachute: { ...old.parachute, ...next.parachute }, does: next.does ?? old.does }));
      touch(id);
      if (wants(id) !== before) tellOwn(id);
      emit('change', { type: 'companion', id });
    }
    // What the app says of a choice in another window: it counts when it's newer than what was heard before, whatever is on its way from here.
    window.hear = (id, value, number) => {
      if (window.closed || number <= (heard.get(id) ?? 0)) return;
      heard.set(id, number);
      if (onWay.get(id)) crossed.add(id); else crossed.delete(id);
      if (JSON.stringify(valueOf(id)) === JSON.stringify(value)) return;
      if (all[id]) put(id, clone(value)); else values.set(id, clone(value));
    };
    Object.assign(runtime, {
      on(type, fn) { (listeners[type] ??= new Set()).add(fn); return () => listeners[type].delete(fn); },
      isReady: id => !!all[id], getCompanions: () => [...new Set([...Object.keys(all), ...others])],
      async ready(ids = [...others]) {
        const fresh = ids.filter(id => !all[id]);
        if (fresh.some(id => !others.includes(id))) throw new Error(`Unknown companion: ${fresh.join(', ')}`);
        await settle(2);
        for (const id of fresh) if (!all[id]) { add(id, clone(its[id] ?? designOf(id))); emit('change', { type: 'loaded', ids: [id], moves: false }); if (own.has(id)) tellOwn(id); }
      },
      getCompanion(id) { need(id); return clone(valueOf(id)); },
      setCompanion(id, next) {
        need(id);
        const before = JSON.stringify(valueOf(id));
        put(id, clone(next));
        const value = clone(valueOf(id));
        if (JSON.stringify(value) === before) return;
        let isOnWay = true;
        const isTaken = () => { if (isOnWay) onWay.set(id, onWay.get(id) - 1); isOnWay = false; };
        if (!onWay.get(id)) crossed.delete(id);
        onWay.set(id, (onWay.get(id) ?? 0) + 1);
        const sent = (sending.get(id) ?? Promise.resolve()).then(() => ask(async () => {
          isTaken();
          settings.set(id, value);
          saves.push({ window: window.n, id, value });
          const number = ++taken;
          for (const other of windows) if (other !== window) tells(() => other.hear(id, value, number), other, 'settings');
        }, 'settings.save', [id, value])).then(() => { unsaved.delete(id); }, () => { isTaken(); unsaved.add(id); });
        sending.set(id, sent);
        sent.then(() => { if (sending.get(id) === sent) sending.delete(id); });
      },
      async isSaved(id) { while (sending.has(id)) await sending.get(id); return !unsaved.has(id); },
      baseOf: id => base.get(id) ?? null,
      getOwn: id => { const { again, gone, rests } = all[id] ? laidIn(id) : { again: {}, gone: [], rests: [] }; return { again, gone, rests }; },
      setOwn(id, { skins, animations }) {
        own.set(id, { ...own.get(id), ...(skins && { skins: clone(skins) }), ...(animations && { animations: clone(animations) }) });
        touch(id);
        if (all[id]) tellOwn(id);
      },
      // (Companions somebody made have their designs from here.)
      async addDesign(its) { add(its.id, its); emit('change', { type: 'designs', how: 'added', id: its.id }); return true; },
      async replaceDesign(id, its) { add(id, its); emit('change', { type: 'designs', how: 'replaced', id }); return true; },
      removeDesign(id) { if (!all[id]) throw new Error(`no ${id}`); delete all[id]; base.delete(id); emit('change', { type: 'designs', how: 'removed', id }); },
    });
    for (const id of mine) add(id, clone(its[id] ?? designOf(id)));

    const side = kind => ({
      ...Object.fromEntries(['list', 'save', 'remove', 'restore', 'deleted'].map(name => [name, async (...args) => ask(() => stores[kind][name](...args), `${kind}.${name}`, args)])),
      subscribe(fn) { const stop = stores[kind].subscribe(change => tells(() => { if (!window.closed) fn(change); }, window, kind)); stops.push(stop); return stop; },
    });
    window.host = { ...side('made'), drafts: side('drafts'), setOnScreen: async (id, on) => runtime.setOnScreen(id, on),
      ...(disk.saveFile && { saveFile: async id => ask(() => disk.saveFile(id), 'made.saveFile', [id]) }) };   // (the app's host: kept-app.mjs)
    window.made = createMade({ runtime, host: window.host });
    window.drafts = createDrafts({ host: window.host, made: window.made });
    // (As the menu gives them: what is deleted comes from the drafts, which know of all kinds.)
    window.parts = { runtime, made: { ...window.made, deleted: window.drafts.deleted }, drafts: window.drafts, host: window.host };
    window.skins = createSkins(window.parts);
    window.animations = createAnimations(window.parts);
    window.chosen = (id, slot) => slotIn(valueOf(id), id, slot);
    window.valueOf = id => clone(valueOf(id));
    // What the companion plays now: the ids, by the moment (for now and then: all that are switched on).
    window.playing = (id, as) => (laidIn(id).design.plays ?? []).filter(play => play.as === as && slotIn(valueOf(id), id, isSwitched(as) ? play.id : as) !== false).map(play => play.id);
    window.close = () => {
      if (window.closed) return;
      window.closed = true;
      window.drafts.stop(); bindMade(runtime, window.host).stop();
      for (const fn of listeners.destroy) fn();
      for (const stop of stops) stop();
    };
    windows.push(window);
    return window;
  }
  return { disk, files, changes, windows, settings, saves, open, chosen: (id, slot) => slotIn(settings.get(id) ?? USUAL, id, slot),
    async start(more) { const window = open(more); await window.skins.ready; await window.animations.ready; await settle(); return window; },
    draftsOf: (companion, id) => [...files.drafts].flatMap(([draft, text]) => { const its = inDraft(text); return its?.for === companion && its.id === id ? [{ draft, text, ...its }] : []; }),
    fileOf: id => inFile(files.made.get(id)),
    // What was deleted and can come back: { made, drafts }, each the texts.
    gone: async () => ({ made: (await disk.deleted()).all.map(({ text }) => text), drafts: (await disk.drafts.deleted()).all.map(({ text }) => text) }) };
}

// ---------- answers ----------
export function words(text) {
  assert.equal(typeof text, 'string', 'the answer should explain what happened');
  assert.match(text.trim(), /\p{L}.*\s+.*\p{L}/u, 'the notice should use words a person can read');
  return text;
}
export function refused(answer, code) {
  assert.equal(typeof answer?.refused?.code, 'string', `the answer should be a refusal, and is ${JSON.stringify(answer)}`);
  if (code) assert.equal(answer.refused.code, code);
  return words(answer.refused.text);
}
export function accepted(answer, id = answer?.id) {
  assert.equal(answer?.refused, undefined, `it should be done, and is refused: ${JSON.stringify(answer?.refused)}`);
  assert.ok(isMadeId(answer?.id ?? ''), 'the answer should have the id');
  assert.equal(answer.id, id);
  return answer;
}

// Every promise a test waits for goes through finish: the clock goes on until it has answered.
export function scenario(file, name, run, { timeout = 30000 } = {}) {
  moduleTest(file, name, { timeout }, async t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const { error } = console, said = [];
    console.error = (...args) => { said.push(args); };         // (what a host refuses is said there)
    const observed = promise => {
      const state = { done: false };
      Promise.resolve(promise).then(value => Object.assign(state, { done: true, value }), threw => Object.assign(state, { done: true, threw }));
      return state;
    };
    const tick = async (ms = 850) => { await settle(); t.mock.timers.tick(ms); await settle(); };
    const finish = async promise => {
      const state = observed(promise);
      for (let i = 0; i < 12 && !state.done; i++) await tick();
      assert.ok(state.done, 'the call hasn’t answered');
      assert.equal(state.threw, undefined, `the call should answer, and never throw: ${state.threw?.stack ?? state.threw}`);
      return state.value;
    };
    const worlds = [], world = options => { const it = animationWindows(options); worlds.push(it); return it; };
    try { await run({ finish, observed, tick, world, said, t, skip: why => t.skip(why) }); } finally {
      for (const { windows } of worlds) for (const window of windows) window.close();
      console.error = error;
    }
  });
}
// From now on this request of a window is held ("late", until release()), refused, or never answered. only(args): which ones.
export function gate(window, command, mode = 'late', only = () => true) {
  const waiting = [], before = window.hook;
  let calls = 0, isOpen = false;
  window.hook = async (go, what, args) => {
    if (what !== command || isOpen || !only(args)) return go();
    calls++;
    if (mode === 'refused') throw { code: 'write-failed', message: 'The app could not write the change.' };
    if (mode === 'never') return new Promise(() => {});
    await new Promise(done => waiting.push(done));
    return go();
  };
  return { get calls() { return calls; }, release() { isOpen = true; window.hook = before; for (const done of waiting.splice(0)) done(); } };
}
