// How long the companions stand still while the settings window opens, in two states of the app, one after the other on the
// same computer: the longest time between two frames of an overlay. A measurement, not a check: it has no limit of its own. The
// app and the clock are handed in (answers.mjs has the real ones, tests/live-opening.test.mjs made-up ones).
import { median, STATES } from './answering.mjs';
import { SETTINGS } from './day.mjs';
import { driving } from './driving.mjs';
import { mb, memoryOf, row } from './growth.mjs';
import { fromPage } from './lag.mjs';

const SECOND = 1000;
export const TIMES = {
  settle: 20 * SECOND,   // from when everybody is there until it counts
  calm: 10 * SECOND,     // while nothing opens, to compare with
  after: 2 * SECOND,     // this long after the page has started still belongs to the opening
  apart: 5 * SECOND,     // between what is measured
};

// The longest time, in ms, without a frame on one overlay, of those that overlap `from` to `to` (ms since the app started, as its
// log has them). Null when no overlay noted two frames around it.
export function longestGap(entries, from, to) {
  const overlays = new Set(entries.filter(e => e.kind === 'timing').map(e => e.overlay)), gaps = [];
  for (const overlay of overlays) {
    const at = fromPage(entries, overlay).frames.map(f => f.at);
    for (let i = 1; i < at.length; i++) if (at[i] > from && at[i - 1] < to) gaps.push(at[i] - at[i - 1]);
  }
  return gaps.length ? Math.round(Math.max(...gaps)) : null;
}

// startApp(state, { settings, env, flags, start }) → app.mjs startApp(), for each state in a folder of its own; ids: who is on
// screen, all of them awake; rounds, clock, tell, note: as answering.mjs measure() has them. In each start of the app the window opens
// twice, the second time with a click on App settings at once, which waits for the page. Then its page works for a while without a
// break (answers-page.js). Returns, and gives to `tell`, for each start
//   { state, round, calm, first, second, busy: the longest gap in ms of each part,
//     starts: [ms from when the window was made until its page has started, for both openings],
//     memory: [bytes of all the app's processes before the window opened, and with it open], pages: [how many page processes then] }
export async function measureOpening({ startApp, ids, rounds, clock, times = TIMES, tell = () => {}, note = () => {} }) {
  const { sleep } = clock, found = [], starts = { before: 0, after: 0 };
  let app = null;
  const { until, ask, openSettings, closeSettings, byHand, quit } = driving({ clock, running: () => app });

  async function run(state, round) {
    app = startApp(state, { start: ++starts[state], flags: 'log,awake,measure', env: { COMPANIONS_DEBUG_COMPANIONS: ids.join(), COMPANIONS_DEBUG_APPS: '0' }, ...(starts[state] === 1 && { settings: SETTINGS }) });
    const { log } = app, one = { state, round, starts: [], memory: [], pages: [] };
    const here = () => { log.read(); return log.entries.at(-1).t; };
    const used = () => { const all = app.processes({ closely: true }); one.memory.push(memoryOf(all)); one.pages.push(all.filter(p => p.kind === 'page').length); };
    // (The pages note their frames every two seconds, those that are over: one line more, and everything until `to` is there.)
    async function gap(what, from, to) {
      const overlays = new Set(log.entries.filter(e => e.kind === 'timing').map(e => e.overlay));
      await until(`${state}: the frames ${what}`, () => ([...overlays].every(overlay => log.last('timing', e => e.overlay === overlay).t > to + SECOND) ? null : 'an overlay notes no more of them'), 60 * SECOND);
      const ms = longestGap(log.entries, from, to);
      if (ms === null) throw new Error(`${state}: there are no frames ${what}`);
      return ms;
    }
    async function opening(what, click) {
      const from = here(), at = log.read();
      await openSettings();
      const clicked = click ? byHand({ do: 'press', on: click }) : null;
      clicked?.catch(() => {});             // (awaited below)
      const started = () => log.find(e => e.kind === 'started' && e.overlay === 'settings', at)?.entry;
      await until(`${state}: the settings window's page`, () => (started() ? null : 'it has not started'), 90 * SECOND);
      await clicked;
      one.starts.push(Math.round(started().t - log.find(e => e.kind === 'panel' && e.window, at).entry.t));
      return gap(what, from, started().t + times.after);
    }

    try {
      await until(`${state}: the app starts`, () => (log.last('started') ? null : 'no page reported that it started'), 90 * SECOND);
      await until(`${state}: everybody is there`, () => (log.last('everyone') && log.last('timing') ? null : 'not everybody was drawn, or its log times no frames'), 120 * SECOND);
      await sleep(times.settle);
      const from = here();
      await sleep(times.calm);
      one.calm = await gap('while nothing opens', from, here());
      used();
      await sleep(times.apart);
      one.first = await opening('while the window opens');
      await sleep(times.apart);
      await closeSettings();
      await sleep(times.apart);
      one.second = await opening('while it opens again', 'appentry');
      await sleep(times.apart);
      const works = await ask(`${state}: its page works`, { do: 'press', on: 'everyone' }, at => log.find(e => e.kind === 'busy', at), 60 * SECOND);
      one.busy = await gap('while its page works', works.entry.t - works.entry.ms, works.entry.t);
      await sleep(times.apart);
      used();
      const held = await quit();
      if (held) note(`${state}: ${held}`);
    } finally { await app.end(); }
    found.push(one);
    tell(one);
  }
  // (Taking turns at going first, as in answering.mjs.)
  for (let round = 1; round <= rounds; round++) for (const state of round % 2 ? STATES : [...STATES].reverse()) await run(state, round);
  return found;
}

const ms = v => `${Math.round(v)} ms`;
const ROWS = [
  ['Longest gap between two frames: nothing opens', one => one.calm, ms],
  ['– the settings window opens', one => one.first, ms],
  ['– it opens again, with a click on App settings at once', one => one.second, ms],
  ['– its page works for two seconds without a break', one => one.busy, ms],
  ['From the window until its page has started, the first time', one => one.starts[0], ms],
  ['– the second time', one => one.starts[1], ms],
  ['Memory of all processes before', one => one.memory[0], mb],
  ['– with the window open', one => one.memory[1], mb],
  ['Page processes before', one => one.pages[0], String],
  ['– with the window open', one => one.pages[1], String],
];

// What was found as a table, in Markdown; notes: lines above it. (In the first start of all the system draws and loads things for
// the first time, so what the window's two openings took there is told apart.)
export function openingTable(found, { title, notes = [] }) {
  const cells = (state, of, say) => { const all = found.filter(one => one.state === state).map(of); return all.length ? [say(median(all)), say(Math.max(...all))] : ['–', '–']; };
  const [begun] = found, apart = begun ? [`The first start of all on this computer was of "${begun.state}": gaps of ${ms(begun.first)} and ${ms(begun.second)} while the window opened.`] : [];
  return [`### ${title}`, '', ...[...notes, ...apart].map(n => `- ${n}`), '',
    row(['', 'Before: median', 'Before: worst', 'After: median', 'After: worst']), '|---|--:|--:|--:|--:|',
    ...ROWS.map(([name, of, say]) => row([name, ...STATES.flatMap(state => cells(state, of, say))])), ''].join('\n');
}
