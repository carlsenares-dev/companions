// For tests of what is switched for everyone at once (parties, fights, bugs, turning evil) and of single attacks, that know only
// what is promised about them. The real runtime on a page that brings companions when they're asked for, and what is kept from
// one start to the next: by a browser, or by the desktop app with the store its pages have (desktop/app/store.js).
//
//   const host = browser();                        // or app(). host.kept: Map key -> text, what is there for the next start
//   const page = await open(host, { all, here, screen });     // all: everyone there is, here: whose designs and moves are here from
//                                                  // the start, screen: who is on it. Every ability is new to each page, as after a reload
//   page.runtime, page.me(id), page.step(n), page.until(done), page.errors
//   page.waiting                                   // what it asked for and hasn't got: [{ ids, moves, arrive() }]
//   page.hears(key, text)                          // only in the app: another window saved this
//   await page.close()                             // everything is saved by then
//
// The table, by hand: should(event, own, usual), with the event's switch (true, false, undefined: nobody pressed it), the companion's
// own (the same three) and what it does without anybody's choice (usually(design, habit)).
import { readFile } from 'node:fs/promises';
import { PaintedCanvas, design, pretendClock } from '../live-runtime.mjs';
import { abilityNames, registerAbilities } from '../../engine/abilities.js';
import { createStore } from '../../desktop/app/store.js';
import { randomFrom, seedOf } from '../../preview/gallery/random.js';

const { createRuntime } = await import('../../runtime/index.js');

// The repo's own files, which a page can fetch and Node can't (Tux has somebody else's design hatch out of his egg).
const fromWeb = globalThis.fetch;
globalThis.fetch = async (url, ...more) => (String(url).startsWith('file:') ? { ok: true, json: async () => JSON.parse(await readFile(new URL(url), 'utf8')) } : fromWeb(url, ...more));

// ---------- what is promised ----------
export const EVENT_OF = { 'party.host': 'parties', 'party.join': 'parties', 'fight.duel': 'fights', pests: 'bugs', 'fight.evil': 'evil' };
export const HABITS = Object.keys(EVENT_OF);
export const SHOWN = { parties: 'party.host', fights: 'fight.duel', bugs: 'pests', evil: 'fight.evil' };   // (what the switch for everyone shows)
export const EVENTS = Object.keys(SHOWN);
// Everybody fights, fights bugs and joins a party; throwing one and turning evil is off, but where a design has it.
const WITHOUT_A_DESIGN = { 'party.host': false, 'party.join': true, 'fight.duel': true, pests: true, 'fight.evil': false };
export const usually = (its, habit) => its.does?.[habit] ?? WITHOUT_A_DESIGN[habit];
export function should(event, own, usual) {
  if (event === false) return false;
  if (own !== undefined) return own;
  return event === true ? true : usual;
}

// ---------- chance ----------
export function byChance(seed) {
  const random = randomFrom(seedOf(seed)), one = list => list[Math.floor(random() * list.length)];
  return { random, one, yes: (p = 0.5) => random() < p, some: (list, p = 0.5) => list.filter(() => random() < p) };
}

// ---------- hosts ----------
// Only strings, as in localStorage.
export function browser(before = {}) {
  const kept = new Map(Object.entries(before));
  return { name: 'a browser', kept, page: () => ({ options: {}, storage: { getItem: key => kept.get(key) ?? null, setItem(key, value) { kept.set(key, String(value)); } }, bind() {}, async sent() {} }) };
}
export function app(before = {}) {
  const kept = new Map(Object.entries(before));
  return { name: 'the desktop app', kept, page() {
    const store = createStore({ values: Object.fromEntries(kept), report(error) { throw error; }, async send(key, value) {
      if (typeof value !== 'string') throw new TypeError(`${key} isn't text`);
      kept.set(key, value);
    } });
    return { storage: store.storage, options: store.saved(), bind: runtime => store.bind(runtime), sent: () => store.allSent(),
      hears(key, text) { kept.set(key, text); store.apply(key, text); } };
  } };
}

// ---------- a page ----------
let left = null;
// After each test: closes the one a failed test left open. There can be only one at a time, so the next test would fail with it.
export const closeLeft = async () => { await left?.close().catch(() => {}); };
const files = new Map();                                      // (an ability's name -> what its file has)
async function movesOf(ids, designOf) {
  const names = ids.flatMap(id => abilityNames(designOf(id)));
  await Promise.all(names.filter(name => !files.has(name)).map(async name => { files.set(name, (await import(`../../engine/abilities/${name}.js`)).default); }));
  return Object.fromEntries(names.map(name => [name, files.get(name)]));
}

export async function open(host, { all, here = all, screen = [], options = {}, seed = 'a page', designOf = design }) {
  const moves = await movesOf(all, designOf), { clock, step, until } = pretendClock(), page = host.page(), waiting = [], errors = [];
  const { random } = Math, { error } = console, putBack = () => { Math.random = random; console.error = error; };
  Math.random = randomFrom(seedOf(seed));
  console.error = e => { errors.push(e); };
  // A page begins with nobody's moves, then has those of the companions it was built with.
  const bring = ids => registerAbilities(Object.fromEntries(ids.flatMap(id => abilityNames(designOf(id))).map(name => [name, moves[name]])));
  const designs = ids => Object.fromEntries(ids.map(id => [id, designOf(id)]));
  registerAbilities(Object.fromEntries(Object.keys(moves).map(name => [name, null])));
  bring(here);
  let runtime;
  try {
    runtime = await createRuntime({
      canvas: new PaintedCanvas(), designs: designs(here), clock, storage: page.storage,
      catalog: all.map(id => ({ id, name: id, group: 'Others' })),
      load: (ids, { moves: wanted }) => new Promise(done => { waiting.push({ ids, moves: wanted, arrive() { if (wanted) bring(ids); done(designs(ids)); } }); }),
      input: { subscribe: () => () => {} },
      world: { snapshot: () => ({ home: null, viewport: { width: 1200, height: 800, dpr: 1 }, surfaces: [], undersides: [], occluders: [] }) },
      options: { gatherings: 'never', companions: screen, ...options, ...page.options },
    });
  } catch (e) { putBack(); throw e; }
  page.bind(runtime);
  runtime.start();
  return left = { runtime, step, until, errors, waiting, hears: page.hears, sent: page.sent, me: id => runtime.inspect.all[id],
    async close() {
      left = null;
      try {
        await page.sent();
        const gone = runtime.destroy();
        await step(20);
        await gone;
      } finally { putBack(); }
    } };
}
