// A menu whose modes can be changed, for tests of ui/menu/mode-ticks.js: the app's own store and modes (desktop/app/), the menu's history
// and changes, and the answers of the runtime (runtime/mode-questions.js), with the modes in force. Nothing is drawn.
//
//   const it = menuWith({ saved: { 'modes.wild': '{"on":{"fights":false}}' }, screen: 'ambient', own: { bit: 'wild' } });
//   await press(it.does, 'bit', 'wild', { name: 'idle:juggle' }, false);
//   it.saved()                 the texts by their keys, without `modes.taken`
//   it.app.plans.push('full')  how the app answers the next change: 'full', 'failed', 'readonly', 'throws', or a function that does something before it
//   it.app.elsewhere(key, text)   somebody else changes that; every page hears of it
//   it.app.asked               what it was asked for
//   it.said                    what the menu said
// Companions: everybody here (PEOPLE), or `designs`. seen: who of them is on the screen. ready(id): whether its abilities are loaded. track: what a
// window that closes goes by (desktop/app/closing.js).
import { setTimeout as wait } from 'node:timers/promises';      // (a test with a runtime has a pretend clock, and the app answers all the same)
import './pretend-page.mjs';                              // (first: what is loaded after it wants a page)
import { readFile } from 'node:fs/promises';
import { allAbilities } from './sizes.mjs';
import { plain } from './hostile-designs.mjs';

const abilities = await allAbilities();
const { registerAbilities } = await import('../../engine/abilities.js'), { makeCompanion } = await import('../../engine/companion.js');
await import('../../engine/plays.js');
registerAbilities(Object.fromEntries(abilities));
const { MADE_DEFAULTS } = await import('../../engine/made-moves.js'), { layOwn } = await import('../../engine/own-play.js'), { withPlays } = await import('../../engine/plays.js');
const { momentsOf } = await import('./our-plays.mjs'), { testDesign } = await import('../skin/test-design.mjs'), { TEST_SKINS } = await import('../skin/test-skins.mjs');
const { createModes } = await import('../../desktop/app/modes.js'), { createStore } = await import('../../desktop/app/store.js');
const { createChanges } = await import('../../ui/menu/changes.js'), { createHistory } = await import('../../ui/menu/history.js'), { menuModes } = await import('../../ui/menu/modes.js');
const { createModeQuestions, setModes } = await import('../../runtime/mode-questions.js');

const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
export const OURS = Object.fromEntries(await Promise.all((await read('../../companions/index.json')).map(async id => [id, await read(`../../companions/${id}/design.json`)])));
export const SKINS = Object.fromEntries(Object.keys(TEST_SKINS).map(testDesign).map(design => [design.id, design]));
export const withDrawn = (design, id = design.id) => withPlays({ ...layOwn(design, Object.values(momentsOf(design, { more: ['hop', 'travel', 'pointer', 'win', 'lose', 'fight'] })).map(file => ({ for: design.id, ...file }))).design, id });
export const madeId = n => `my-${String(n).padStart(12, '0')}`;
const made = (n, moves) => ({ ...plain(), id: madeId(n), name: `Made ${n}`, moves });
export const MADE = Object.fromEntries([...Object.keys(MADE_DEFAULTS).map((kind, i) => made(i + 1, MADE_DEFAULTS[kind])), withDrawn({ ...made(9, MADE_DEFAULTS.legs), id: 'bit' }, madeId(9))].map(design => [design.id, design]));
// A few with everything there is to tell apart: one attack and several, one of them only for bugs, or all but two only for duels (a player skin), last
// resorts, a snow game, drawn ones, a made one, one that starts without some of it, and the bin with its game.
export const PEOPLE = { ...Object.fromEntries(['clawd', 'ares', 'zeus', 'capybara', 'recycle-bin', 'ghost', 'cat', 'raccoon'].map(id => [id, OURS[id]])), 'skin-keeper': SKINS['skin-keeper'], bit: withDrawn(OURS.bit), [madeId(9)]: MADE[madeId(9)] };

// The app's side of it (change_modes in desktop/src-tauri/src/modes.rs).
function appWith(saved, slow) {
  const app = { is: { ...saved }, rev: 1, plans: [], asked: [], pages: [],
    told() { for (const hear of app.pages) hear({ type: 'modes', is: { ...app.is }, rev: app.rev }); },
    elsewhere(key, text) { if (text === null) delete app.is[key]; else app.is[key] = text; app.rev++; app.told(); },
    async change_modes({ of, was, now, rev }) {
      app.asked.push({ of, was, now, rev });
      await wait(slow());
      const plan = app.plans.shift(), answer = (ok, why) => ({ ok, why, is: { ...app.is }, rev: app.rev });
      if (plan === 'throws') throw new Error('the app is gone');
      if (['full', 'failed'].includes(plan)) return answer(false, plan);
      if (typeof plan === 'function') plan();
      if (rev !== null && rev !== app.rev || Object.entries(was).some(([key, text]) => (app.is[key] ?? null) !== text)) return answer(false, 'conflict');
      for (const [key, text] of Object.entries(now)) if (text === null) delete app.is[key]; else app.is[key] = text;
      app.rev++;
      const done = answer(true, plan === 'readonly' ? plan : null);
      app.told();
      return done;
    } };
  return app;
}

// The runtime with the engine's own answers. What a person changed about the modes is there once for a whole page, and a test has several menus:
// each tells it its own again before it asks. (taken: `modesIn` leaves that out, and the engine counts nothing without it.)
let asks = null;
function withQuestions(runtime) {
  const questions = createModeQuestions({ all: runtime.inspect.all, isReady: runtime.isReady, snowsIn: () => null, before: () => null }), its = {};
  let saved = null;
  for (const [name, ask] of Object.entries(questions)) its[name] = (...given) => { if (asks !== its) setModes(saved, { inForce: true }); asks = its; return ask(...given); };
  asks = null;
  return { ...runtime, setModes(next) { saved = { ...next, taken: true }; asks = null; }, inspect: { ...runtime.inspect, ...its } };
}

// page: a companion's page that is there already (moves-page.mjs), with the store of what somebody made behind it. Then it is that menu that gets all this.
export function menuWith({ page = null, designs = PEOPLE, saved = {}, screen = 'lively', own = {}, seen = Object.keys(designs), ready = () => true, slow = () => 0, inForce = true, track = undefined } = {}) {
  const all = page?.all ?? Object.fromEntries(Object.entries(designs).map(([id, design]) => [id, makeCompanion(design, 1)])), app = appWith({ 'modes.taken': '1', ...saved }, slow), said = page?.said ?? [], problems = [];
  let mode = screen;
  const few = { inspect: { all }, isReady: ready, on: () => () => {}, getOptions: () => ({ events: {} }), getCompanions: () => [] }, runtime = withQuestions(page?.does.runtime ?? few);
  const store = createStore({ savedModes: { is: { ...app.is }, rev: app.rev }, modesInForce: inForce, send: async () => {}, report: error => problems.push(error.message) });
  store.bind({ ...few, setModes: runtime.setModes });            // (a page that is there already keeps what companions are set to in its own)
  const host = createModes({ mode: { mode, until: null, back: null, chosen: true, rev: 1 }, store, runtime, report: error => problems.push(error.message), invoke: (command, args) => app[command](args), track });
  app.pages.push(host.hearSaved);
  const history = page?.history ?? createHistory(), does = page?.does ?? { redraws: 0, around: { onScreen: () => ({ on: true, waits: false }) }, say(text) { said.push(text); }, redraw() { does.redraws++; history.observe(); } };
  Object.assign(does, { runtime, onScreen: () => seen });
  if (!page) Object.assign(does, createChanges({ runtime, around: does.around, everyone: null, history, say: does.say, redraw: does.redraw }));
  const calls = { ...host.calls, of: id => own[id] ?? null, now: () => ({ ...host.calls.now(), mode }), ...(inForce && { inForce }) };
  does.modes = menuModes(calls, does);
  host.calls.on(() => history.observe());                 // (each redraw of the menu looks whether the steps still hold)
  return { does, all, app, runtime, history, said, problems, own, host, to(next) { mode = next; }, saved: () => { const { 'modes.taken': _, ...is } = app.is; return is; } };
}
