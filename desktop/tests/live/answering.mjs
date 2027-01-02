// How fast the settings window answers a click on an entry of its companion list, in two states of the app, one after
// the other on the same computer. A measurement, not a check: it compares, and has no limit of its own. The app and
// the clock are handed in (answers.mjs has the real ones, tests/live-answers.test.mjs made-up ones).
import { driving } from './driving.mjs';

export const STATES = ['before', 'after'];
// One with a big page, the player skin, and one with a small one, each opened twice: the second time after the other
// was open, so what the window keeps of a page shows.
const PAGES = ['big', 'small'], OPENINGS = [1, 2];
const SETTINGS = { 'desktop.hinted': '1', 'desktop.flashingTold': '1', 'desktop.axOffered': 'again', language: 'en' };
// How every start begins. Nothing else goes on meanwhile: those on the screen (ids) keep still, and no other app's windows are read.
const withThem = ids => ({ settings: { ...SETTINGS, ...Object.fromEntries(ids.map(id => [`companion.${id}`, JSON.stringify({ activity: 'still' })])) },
  env: { COMPANIONS_DEBUG_COMPANIONS: ids.join(), COMPANIONS_DEBUG_APPS: '0' } });

// startApp(state, { settings, env, start }) → app.mjs startApp(), for each state in a folder of its own; skin: cast.mjs
// writeSkin(); small: { id, name } of the other companion; clock { now(), sleep(ms) }.
// Returns [{ state, page, opening, round, ms, drawn }], ms as answers-page.js says it, and gives each to `tell` at once. note(text):
// what else the report should say.
export async function measure({ startApp, skin, small, rounds, clock, tell = () => {}, note = () => {} }) {
  let app = null;
  const { until, ask, openSettings, dropSkin, quit } = driving({ clock, running: () => app });
  const found = [], ids = {}, starts = { before: 0, after: 0 };
  async function run(state, onScreen, what) {
    app = startApp(state, { start: ++starts[state], ...withThem(onScreen) });
    try {
      await until(`${state}: the app starts`, () => (app.log.find(e => e.kind === 'started') ? null : 'no page reported that it started'), 60000);
      await openSettings();
      await until(`${state}: the settings window`, () => (app.log.last('ready') ? null : 'its page does not say when it is there (answers-page.js is not in it)'), 75000);
      const ready = app.log.last('ready');
      if (ready.ms === null) throw new Error(`${state}: the settings window: ${ready.why}`);
      await what(ready);
      const held = await quit();
      if (held) note(`${state}: ${held}`);
    } finally { await app.end(); }
  }
  // (Each state makes the companion itself: its file is what that state writes.)
  for (const state of STATES) await run(state, ['bit'], async () => { ids[state] = await dropSkin(skin); });
  for (let round = 1; round <= rounds; round++) {
    // (Taking turns at going first, so that a computer that gets faster or slower favors neither: an even number of rounds.)
    // (The window's list has only those on the screen, so both that are clicked are there.)
    for (const state of round % 2 ? STATES : [...STATES].reverse()) await run(state, ['bit', ids[state], small.id], async ({ title }) => {
      const pages = { big: { id: ids[state], name: skin.name }, small };
      if (PAGES.some(page => pages[page].name === title)) throw new Error(`${state}: the window opens with ${title}, so its first opening can't be measured`);
      for (const opening of OPENINGS) for (const page of PAGES) {
        const { id, name } = pages[page], what = `${state}: a click on ${name}`;
        const { entry } = await ask(what, { do: 'press', on: `roster:${id}` }, at => app.log.find(e => (e.kind === 'answered' && e.id === id) || (e.kind === 'settings_did' && !e.done), at), 75000);
        if (entry.kind !== 'answered' || entry.ms === null) throw new Error(`${what}: ${entry.why}`);
        found.push({ state, page, opening, round, ms: entry.ms, drawn: entry.drawn });
        tell(found.at(-1));
      }
    });
  }
  return found;
}

// The middle one, of an even number the mean of the two in the middle.
export function median(list) {
  const sorted = [...list].sort((a, b) => a - b), half = sorted.length >> 1;
  return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

// What was found as a table, in Markdown. names: { big, small } → the companions' names; notes: lines above it.
export function table(found, { title, names, notes = [] }) {
  const cells = (state, page, opening) => {
    const times = found.filter(f => f.state === state && f.page === page && f.opening === opening).map(f => f.ms);
    return times.length ? [`${Math.round(median(times))} ms`, `${Math.max(...times)} ms`] : ['–', '–'];
  };
  const row = list => `| ${list.join(' | ')} |`;
  return [`### ${title}`, '', ...notes.map(n => `- ${n}`), '',
    row(['Click on', 'Opening', 'Before: median', 'Before: worst', 'After: median', 'After: worst']), '|---|---|--:|--:|--:|--:|',
    ...PAGES.flatMap(page => OPENINGS.map(opening => row([`${names[page]} (a ${page} page)`, opening === 1 ? 'first' : 'second', ...STATES.flatMap(state => cells(state, page, opening))]))), ''].join('\n');
}
