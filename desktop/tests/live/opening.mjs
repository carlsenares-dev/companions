// How long the companions stand still while the settings window opens, in two states of the app, one after the other on the
// same computer: the longest time between two frames of an overlay. A measurement, not a check: it has no limit of its own. The
// app and the clock are handed in (answers.mjs has the real ones, tests/live-opening.test.mjs made-up ones).
import { median, STATES } from './answering.mjs';
import { SETTINGS } from './day.mjs';
import { driving } from './driving.mjs';
import { mb, memoryOf, row } from './growth.mjs';
import { fromPage } from './lag.mjs';

const SECOND = 1000, ALL = 0.9;   // (so much of the time its page works is as good as all of it: the two clocks are compared)
export const TIMES = {
  settle: 20 * SECOND,   // from when everybody is there until it counts
  calm: 10 * SECOND,     // while nothing opens, to compare with
  apart: 5 * SECOND,     // between what is measured
};

// The longest time without a frame on an overlay that has companions, of those that overlap `from` to `to` (ms since the app
// started, as its log has them): { overlay, ms }. Where no frame came before or after, it counts from `from` or up to `to`, so it is never
// too short for want of frames. Null when it isn't proven: what such an overlay's page noted doesn't reach to `to`, or there is none.
export function longestGap(entries, from, to) {
  const companions = new Map(entries.filter(e => e.kind === 'attach').map(e => [e.overlay, e.companions])), gaps = [];
  for (const overlay of companions.keys()) {
    if (!companions.get(overlay)) continue;       // (with nobody on it, it draws nothing)
    const { frames, timers } = fromPage(entries, overlay), at = frames.map(f => f.at);
    if (!(timers.at(-1) >= to)) return null;
    if (!(at[0] <= from)) at.unshift(from);
    if (!(at.at(-1) >= to)) at.push(to);
    for (let i = 1; i < at.length; i++) if (at[i] > from && at[i - 1] < to) gaps.push({ overlay, ms: Math.round(at[i] - at[i - 1]) });
  }
  return gaps.sort((a, b) => b.ms - a.ms)[0] ?? null;
}

// startApp(state, { settings, env, flags, start }) → app.mjs startApp(), for each state in a folder of its own; ids: who is on
// screen, all of them awake; rounds, clock, tell, note: as answering.mjs measure() has them. In each start of the app the window opens
// twice, the second time with a click on App settings at once, which waits for the page. An opening is over when what there is to see
// then is drawn and nothing holds the window up any more. After that its page works for a while without a break (answers-page.js has
// both). Returns, and gives to `tell`, for each start
//   { state, round, calm, first, second, busy: the longest gap in ms of each part,
//     stood: the overlay that drew nothing for as long as the page worked, or null,
//     starts: [ms from when the window was made until its page has started, for both openings],
//     memory: [bytes of all the app's processes before the window opened, and with it open], pages: [how many page processes then] }
export async function measureOpening({ startApp, ids, rounds, clock, times = TIMES, tell = () => {}, note = () => {} }) {
  const { sleep } = clock, found = [], starts = { before: 0, after: 0 };
  let app = null;
  const { until, ask, openSettings, closeSettings, byHand, quit } = driving({ clock, running: () => app });

  async function run(state, round) {
    app = startApp(state, { start: ++starts[state], flags: 'log,awake,measure', env: { COMPANIONS_DEBUG_COMPANIONS: ids.join(), COMPANIONS_DEBUG_APPS: '0' }, ...(starts[state] === 1 && { settings: SETTINGS }) });
    const { log } = app, one = { state, round, starts: [], memory: [], pages: [] };
    let opened = 0;                       // (where the log was when the window that is open now was asked for)
    const here = () => { log.read(); return log.entries.at(-1).t; };
    // A time on the clock of the settings window's page, in the app's: of the lines that page sent, the one that was under way for the
    // shortest time says how far the two are apart (as in lag.mjs fromPage()).
    const inApp = t => t + log.entries.slice(opened).filter(e => e.overlay === 'settings' && e.now !== undefined).reduce((least, e) => Math.min(least, e.t - e.now), Infinity);
    const used = () => { const all = app.processes({ closely: true }); one.memory.push(memoryOf(all)); one.pages.push(all.filter(p => p.kind === 'page').length); };
    // (The pages note their frames every two seconds. A second more than is asked for, and the first frame after it is there, too.)
    async function gap(what, from, to) {
      await until(`${state}: ${what}`, () => (longestGap(log.entries, from, to + SECOND) ? null : 'not proven: what an overlay noted of its frames does not reach to the end of it'), 60 * SECOND);
      return longestGap(log.entries, from, to);
    }
    async function opening(what, click) {
      const from = here();
      opened = log.read();
      const ofPage = ok => log.find(e => e.overlay === 'settings' && ok(e), opened)?.entry;
      await openSettings();
      const clicked = click ? byHand({ do: 'press', on: click }) : null;
      clicked?.catch(() => {});             // (awaited below)
      const there = () => ofPage(e => (click ? e.kind === 'answered' && e.id === click : e.kind === 'ready'));
      await until(`${state}: the settings window's page`, () => (there() ? null : 'it does not say when it is there (answers-page.js is not in it)'), 90 * SECOND);
      if (there().ms === null) throw new Error(`${state}: the settings window's page: ${there().why}`);
      await clicked;
      one.starts.push(Math.round(ofPage(e => e.kind === 'started').t - log.find(e => e.kind === 'panel' && e.window, opened).entry.t));
      return (await gap(what, from, inApp(there().until))).ms;
    }

    try {
      await until(`${state}: the app starts`, () => (log.last('started') ? null : 'no page reported that it started'), 90 * SECOND);
      await until(`${state}: everybody is there`, () => (log.last('everyone') && log.last('timing') ? null : 'not everybody was drawn, or its log times no frames'), 120 * SECOND);
      await sleep(times.settle);
      const from = here();
      await sleep(times.calm);
      one.calm = (await gap('while nothing opens', from, here())).ms;
      used();
      await sleep(times.apart);
      one.first = await opening('while the window opens');
      await sleep(times.apart);
      await closeSettings();
      await sleep(times.apart);
      one.second = await opening('while it opens again', 'appentry');
      await sleep(times.apart);
      const { entry: works } = await ask(`${state}: its page works`, { do: 'press', on: 'everyone' }, at => log.find(e => e.kind === 'busy', at), 60 * SECOND);
      const { overlay, ms } = await gap('while its page works', inApp(works.from), inApp(works.to));
      Object.assign(one, { busy: ms, stood: ms >= ALL * (works.to - works.from) ? overlay : null });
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

// What is wrong whatever the other numbers are, a line for each state: an overlay drew nothing for as long as the settings window's
// page worked.
export const findingsOf = found => STATES.flatMap(state => {
  const all = found.filter(one => one.state === state), stood = all.filter(one => one.stood);
  return stood.length ? [`${state}: ${[...new Set(stood.map(one => one.stood))].join(', ')} drew nothing for as long as the settings window's page worked, in ${stood.length} of ${all.length} starts (up to ${ms(Math.max(...stood.map(one => one.busy)))})`] : [];
});

// What was found as a table, in Markdown; notes: lines above it, as are findingsOf(). (In the first start of all the system draws and loads things for
// the first time, so what the window's two openings took there is told apart.)
export function openingTable(found, { title, notes = [] }) {
  const cells = (state, of, say) => { const all = found.filter(one => one.state === state).map(of); return all.length ? [say(median(all)), say(Math.max(...all))] : ['–', '–']; };
  const [begun] = found, apart = begun ? [`The first start of all on this computer was of "${begun.state}": gaps of ${ms(begun.first)} and ${ms(begun.second)} while the window opened.`] : [];
  return [`### ${title}`, '', ...[...notes, ...apart, ...findingsOf(found).map(what => `**Stands still:** ${what}`)].map(n => `- ${n}`), '',
    row(['', 'Before: median', 'Before: worst', 'After: median', 'After: worst']), '|---|--:|--:|--:|--:|',
    ...ROWS.map(([name, of, say]) => row([name, ...STATES.flatMap(state => cells(state, of, say))])), ''].join('\n');
}
