// Whether the companions stand still while the settings window opens, when exactly, and what the app's processes do meanwhile. The window
// is opened again and again, as it is and in other ways that each leave out or move one part of it, so that what the standing still goes
// along with can be told. The app, the clock and macOS' tools are handed in (standstill.mjs has the real ones,
// tests/live-standstill.test.mjs made-up ones).
import { median } from './answering.mjs';
import { driving } from './driving.mjs';
import { mb, memoryOf, row } from './growth.mjs';
import { fromSystem } from './lag.mjs';
import { between, sharesOf, tree } from './stacks.mjs';

// What a window is opened with: the page, and whether it is made without being shown (src-tauri/src/opening.rs), or null for what is no
// window of the app. What the pages hold back is said in standstill-page.js.
const MENU = 'app/settings.html', OWN = 'as it is';
export const WAYS = {
  [OWN]: { page: MENU, says: 'the settings window as people have it' },
  'almost empty': { page: 'app/standstill-empty.html', says: 'a page with its ground and one word, without the menu and its scripts' },
  'made ahead': { page: MENU, hidden: true, says: 'made without being shown, and shown some seconds later: both are measured' },
  'menu later': { page: `${MENU}?later`, says: 'the window has only its ground at first, and the menu is painted a second after it is there' },
  'in two parts': { page: `${MENU}?parts`, says: 'the list at first, and the page beside it a second later' },
  'pictures later': { page: `${MENU}?pictures`, says: 'the menu at first, and its pictures are drawn and loaded a second later' },
  'another program': { page: null, says: 'a plain window of another program opens instead' },
  nothing: { page: null, says: 'nothing opens' },
};
// One of the app's pages with the script that tells of it, which runs before the page's own.
export function withScript(html) {
  const at = html.indexOf('</body>');
  if (at < 0) throw new Error('the page has no </body>');
  return `${html.slice(0, at)}  <script src="standstill-page.js"></script>\n${html.slice(at)}`;
}
// How the app is started.
export const STARTS = {
  [OWN]: {},
  'without the graphics card': { env: { COMPANIONS_DEBUG_NO_CARD: '1' } },
  'in the background': { flags: 'behind' },
};
// What the processes are called in all that is written.
export const WHO = { app: 'the app', page: "the overlay's page", graphics: 'the graphics process', another: 'another page', server: 'the window server' };

export const TIMES = {
  settle: 15000,   // from when everybody is there until it counts
  apart: 2000,     // from the end of one to the next
  before: 700,     // looked at before the window is asked for
  over: 6000,      // and after that
};
const LEAST = 100;   // ms without a frame that count as standing still

// Each start of the app, and what is opened in it: [way, how]. `how`: 'bare' has nothing that could slow it down, the others have macOS
// look at the processes. Who goes first takes turns. The very first opening on a computer loads things for the first time and is told apart.
export function planOf(rounds = 4) {
  const own = OWN, ways = [own, 'almost empty', 'made ahead', 'menu later', 'in two parts', 'pictures later', 'another program'];
  const turns = (list, times) => Array.from({ length: times }, (_, i) => (i % 2 ? [...list].reverse() : list)).flat(), by = (how, list) => list.map(way => [way, how]);
  return [
    { start: own, openings: [...by('bare', [own, ...turns(ways, rounds)]),
      ...by('sample', ['nothing', own, own, own, 'almost empty', 'menu later', own, own, 'made ahead', own, own, 'made ahead', 'menu later', 'almost empty', own, own, own, 'nothing']),
      ...by('spindump', [own, own, 'almost empty', own, 'menu later', 'made ahead', own, 'almost empty', 'menu later', 'nothing'])] },
    { start: 'without the graphics card', openings: [...by('bare', ['nothing', own, own, 'almost empty', own, own, 'almost empty', own]), ...by('spindump', [own, own])] },
    { start: 'in the background', openings: by('bare', ['nothing', own, own, own, own]) },
  ];
}

// ---------- what is told of one ----------
// The times without a frame that are longer than that, from `from` on and begun before `to`. `reach`: up to when the frames are known.
export function gapsOf(frames, { from, to, reach, least = LEAST }) {
  const all = [...frames, ...(frames.at(-1) < reach ? [reach] : [])], gaps = [];
  for (let i = 1; i < all.length; i++) if (all[i] > from && all[i - 1] < to && all[i] - all[i - 1] > least) gaps.push({ from: Math.round(all[i - 1] - from), to: Math.round(all[i] - from), ms: Math.round(all[i] - all[i - 1]) });
  return gaps;
}
const longest = gaps => gaps.reduce((most, one) => (one.ms > (most?.ms ?? 0) ? one : most), null);
const overlaps = (a, b) => a.from < b.to && b.from < a.to;

// The gap while the window is made (up to when the app says which one it is), the longest of the others, the longest that is left then, and how
// far the page was when the second began: the last of its marks, or null before it ran.
export function reckon({ window, gaps, marks }) {
  const making = window === null ? null : longest(gaps.filter(one => overlaps(one, { from: 0, to: window }))), others = gaps.filter(one => one !== making);
  const after = longest(others), next = longest(others.filter(one => one !== after));
  const passed = after && Object.entries(marks).filter(([, at]) => at <= after.from + 20).sort((a, b) => a[1] - b[1]).at(-1);
  return { making, after, next, since: passed?.[0] ?? null };
}

// What macOS saw in those processes, or in some time of it, as numbers and as text: each one's main thread, and what else worked.
function seenIn(threads) {
  const all = threads.map(thread => ({ who: thread.who, name: thread.name, ...sharesOf(thread), lines: tree(thread) }));
  return all.filter(one => one.name === 'main' || one.works + one['held back'] > 0.08).sort((a, b) => Object.values(WHO).indexOf(a.who) - Object.values(WHO).indexOf(b.who) || (b.name === 'main') - (a.name === 'main') || b.works - a.works);
}

// ---------- the run ----------
// start(how): the app (app.mjs), with STARTS[how]; asks(text): what the next window is made with (COMPANIONS_DEBUG_PANEL); windows: a helper
// with windows of its own (windows.mjs), `more` another one, `places` where one of each fits; tools: { sample, spindump }, each given { app, page, graphics } (their numbers)
// begins to look at once and answers { ends() }, which gives for sample { ms, threads }, for spindump what readSpindump() gives, or
// { why } when there is nothing to read. timeUp(): whether no other opening may begin. Everything is put into `told`:
//   { openings: [{ start, way, what, how, first, window, marks, gaps, stuck, its, beside, did }], memory: [{ start, what, bytes, pages }], left: how many were not done }
// all times in ms since the window was asked for: `window` when it was made, `stuck` when nothing could run in the overlay's page, `its` in
// the settings window's.
export async function standing({ start, asks, windows, more, places, tools, plan = planOf(), clock, times = TIMES, told: all, tell = () => {}, timeUp = () => false }) {
  const { sleep } = clock;
  let app = null, log = null, overlay = null, ids = null, beside = null, how = null, born = 0;   // (born: where the log was when the window that is open was asked for)
  const { until, closeSettings, quit } = driving({ clock, running: () => app });
  const inApp = async () => { const now = await windows.clock(); log.read(); return fromSystem(log.entries)(now); };
  // How far a page's clock is from the app's: of the lines it sent, the one that was under way for the shortest time says it.
  const apart = (page, from = 0) => log.entries.slice(from).filter(e => e.overlay === page && e.now !== undefined).reduce((least, e) => Math.min(least, e.t - e.now), Infinity);
  const memory = what => { const now = app.processes({ closely: true }); all.memory.push({ start: how, what, bytes: memoryOf(now), pages: now.filter(p => p.kind === 'page').length }); };

  // The app is asked for the settings. Answers when it heard that.
  async function asked() {
    const from = log.read(), heard = () => log.find(e => e.kind === 'command', from);
    app.command({ do: 'openSettings' });
    await until('the app is asked for its settings', () => (heard() ? null : 'it did not hear it'), 20000);
    if (heard().entry.error) throw new Error(`the app is asked for its settings: ${heard().entry.error}`);
    return heard().entry.t;
  }
  // `act` is done and answers when it began, and what comes of it is looked at. `makes`: a window of the app's has to come of it.
  async function look([way, by], what, act, makes = false) {
    await sleep(times.apart);
    const looking = by === 'bare' ? null : await tools[by](ids);
    if (!looking) await windows.watch(beside);
    await sleep(times.before);
    const at = log.read(), from = await act(), to = from + times.over;
    if (makes) born = at;
    const last = () => log.last('timing', e => e.overlay === overlay, at);
    await until(`${way}: what the overlay noted of its frames`, () => (last()?.t > to ? null : 'does not reach to the end of it'), times.over + 30000);
    const offset = clock.now() - await inApp(), late = looking ? null : (await windows.watched()).late, seen = looking ? await looking.ends() : null, since = log.entries.slice(at);
    const lines = page => since.filter(e => e.overlay === page), here = (page, shift) => lines(page).filter(e => e.kind === 'stuck').map(e => ({ from: Math.round(e.from + shift - from), to: Math.round(e.to + shift - from), ms: Math.round(e.to - e.from) }));
    const ours = apart(overlay), its = apart('settings', born), marks = {};
    for (const e of lines('settings')) if (e.kind === 'mark') marks[e.what] ??= Math.round(e.at + its - from);
    const made = log.find(e => e.kind === 'panel' && e.window, at)?.entry;
    if (makes && !made) throw new Error(`${way}: no window was made`);
    if (makes && marks.begins === undefined) throw new Error(`${way}: its page says nothing (standstill-page.js is not in it)`);
    const isTiming = e => e.kind === 'timing' && e.overlay === overlay, before = log.entries.slice(0, at).findLastIndex(isTiming);
    const frames = log.entries.slice(Math.max(0, before)).filter(isTiming).flatMap(e => e.at.map(t => t + ours));
    const one = { start: how, way, what, how: by, first: !all.openings.length, window: made ? Math.round(made.t - from) : null, marks, gaps: gapsOf(frames, { from, to, reach: last().now + ours }),
      stuck: here(overlay, ours), its: here('settings', its), beside: late && { turn: Math.round(Math.max(0, ...late.map(([turn]) => turn))), drawn: Math.round(Math.max(0, ...late.map(([, drawn]) => drawn))) }, did: null };
    if (seen?.why) one.did = { why: seen.why };
    else if (seen && by === 'sample') one.did = { all: { ms: seen.ms, threads: seenIn(seen.threads) } };
    else if (seen) {
      const { making, after } = reckon(one), piece = gap => gap && { ...gap, threads: seenIn(between(seen, from + offset + gap.from, from + offset + gap.to)) };
      one.did = { looked: { from: Math.round(seen.from - offset - from), to: Math.round(seen.to - offset - from) }, making: piece(making), after: piece(after), rest: { from: -times.before, to: 0, ms: times.before, threads: seenIn(between(seen, from + offset - times.before, from + offset)) } };
    }
    all.openings.push(one);
    tell(one);
  }
  async function opening([way, by], nth) {
    const { page, hidden } = WAYS[way], counts = by === 'bare' && nth < 2;
    if (way === 'nothing') return look([way, by], 'nothing opens', inApp);
    if (!page) {
      let other = null;
      try { return await look([way, by], 'it opens', async () => { const from = await inApp(); other = await more.open(places.other); return from; }); } finally { if (other) await more.close(other); }
    }
    asks(hidden ? `${page} hidden` : page);
    await look([way, by], hidden ? 'it is made' : 'it opens', asked, true);
    if (hidden) {
      if (counts) memory('with the window made and not shown');
      await look([way, by], 'it is shown', asked);
    }
    if (counts && (way === OWN || hidden)) memory(hidden ? 'with the window made ahead, once it is shown' : 'with the window open');
    await sleep(times.apart);
    await closeSettings();
  }

  for (const { start: as, openings } of plan) {
    if (timeUp()) { all.left += openings.length; continue; }
    how = as;
    app = start(as); ({ log } = app);
    try {
      await until('the app starts', () => (log.last('started') ? null : 'no page reported that it started'), 90000);
      await until('everybody is there', () => (log.last('everyone') && log.last('timing') ? null : 'not everybody was drawn, or its log times no frames'), 120000);
      overlay = log.find(e => e.kind === 'attach' && e.companions)?.entry.overlay;
      if (!overlay) throw new Error('no overlay has companions');
      beside ??= await windows.open(places.beside);
      await sleep(times.settle);
      // (Of several pages the overlay's is the one that has worked: WebKit can keep one ready.)
      const now = app.processes(), most = kind => now.filter(p => p.kind === kind).sort((a, b) => b.seconds - a.seconds)[0]?.pid;
      ids = Object.fromEntries(Object.entries({ app: app.pid, page: most('page'), graphics: most('gpu') }).filter(([, pid]) => pid));
      memory('before');
      const done = {};
      for (const one of openings) {
        if (timeUp()) { all.left++; continue; }
        await opening(one, done[one[0]] = (done[one[0]] ?? -1) + 1);
      }
      await quit();
    } finally { await app.end(); }
  }
}

// ---------- the report ----------
const NONE = '\u2013', ms = v => (v === null || v === undefined ? NONE : `${Math.round(v)} ms`), percent = v => `${Math.round(100 * v)} %`;
const middle = list => (list.length ? median(list) : null), range = list => (list.length ? `${ms(median(list))} (${Math.round(Math.min(...list))} to ${Math.round(Math.max(...list))})` : NONE);
const groups = (list, of) => [...new Map(list.map(one => [of(one), one])).keys()].map(key => [key, list.filter(one => of(one) === key)]);
const sayPlace = ({ name, share, waitsFor }) => `${percent(share)} in ${name}${waitsFor ? `, for ${waitsFor}` : ''}`;
const sayThread = one => [`works ${percent(one.works)}`, ...(one['held back'] >= 0.02 ? [`has to wait for a processor ${percent(one['held back'])}`] : []), `has nothing to do ${percent(one['at rest'])}`,
  `waits ${percent(one.waits)}${one.places.length ? ` (${one.places.slice(0, 3).map(sayPlace).join('; ')})` : ''}`].join(', ');

// Every kind of opening in one line.
function table(openings) {
  const lines = groups(openings.filter(one => !one.first), one => [one.start, one.way, one.what, one.how].join(' / ')).map(([key, list]) => {
    const all = list.map(one => ({ ...one, ...reckon(one) })), gapped = all.filter(one => one.after), [start, way, what, how] = key.split(' / '), made = all[0].window !== null, most = of => Math.max(...all.map(of));
    const since = groups(gapped, one => one.since ?? 'nothing yet').map(([name, some]) => `${name} ${some.length}`).join(', '), stuck = one => Math.max(0, ...one.stuck.filter(stuck => overlaps(stuck, one.after)).map(stuck => stuck.ms));
    return row([start, `${way}: ${what}`, how, all.length, made ? ms(middle(all.map(one => one.window))) : NONE, made ? range(all.map(one => one.making?.ms ?? 0)) : NONE, range(all.map(one => one.after?.ms ?? 0)),
      gapped.length ? `${ms(middle(gapped.map(one => one.after.from)))} to ${ms(middle(gapped.map(one => one.after.to)))}` : NONE, since || NONE, range(all.map(one => one.next?.ms ?? 0)),
      range(gapped.map(stuck)), all[0].beside ? `${ms(most(one => one.beside.turn))}, ${ms(most(one => one.beside.drawn))}` : NONE]);
  });
  return ['| The app runs | What | Looked at with | Times | Window made after | No frame while it is made | The longest after that | From, to | The last its page had told | The next longest | The overlay\u2019s page was stuck in it | Another program\u2019s window came late, was drawn late |',
    '|---|---|---|--:|--:|--:|--:|--:|---|--:|--:|--:|', ...lines];
}
// What the main threads did while macOS counted, in ms, the middle of all openings of a kind.
function counted(openings) {
  const lines = [], seen = openings.filter(one => one.did?.all);
  for (const [key, list] of groups(seen, one => `${one.way}: ${one.what}`)) for (const who of Object.values(WHO)) {
    const mains = list.map(one => ({ ms: one.did.all.ms, main: one.did.all.threads.find(thread => thread.who === who && thread.name === 'main') })).filter(one => one.main);
    if (!mains.length) continue;
    const of = what => middle(mains.map(one => one.main[what] * one.ms)), places = new Map();
    for (const one of mains) for (const { name, share } of one.main.places) places.set(name, (places.get(name) ?? 0) + share * one.ms / mains.length);
    lines.push(row([key, who, mains.length, ms(of('works')), ms(of('waits')), [...places].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([name, much]) => `${ms(much)} in ${name}`).join('; ') || NONE]));
  }
  return lines.length ? ['#### What the main threads did, all in all', '', 'By `sample`, over the whole time it looked. The mean of how long each waited for somebody, by the function that waits.', '', '| What | Whose | Times | Worked | Waited for somebody | Where |', '|---|---|--:|--:|--:|---|', ...lines, ''] : [];
}
// And in each gap.
function within(openings) {
  const lines = [];
  for (const [i, one] of openings.entries()) if (one.did?.rest) for (const [name, piece] of [['while the window is made', one.did.making], ['the longest after that', one.did.after], ['before it was asked for', one.way === OWN && one.did.rest]]) {
    if (!piece) continue;
    lines.push(`- **${i + 1}. ${one.start === OWN ? '' : `${one.start}, `}${one.way}, ${one.what}: ${name}, ${piece.from} to ${piece.to} ms** (looked at from ${one.did.looked.from} to ${one.did.looked.to} ms)`);
    for (const thread of piece.threads.filter(thread => thread.looks)) lines.push(`  - ${thread.who}, ${thread.name === 'main' ? 'the main thread' : `a thread (${thread.name})`}: ${sayThread(thread)}`);
  }
  return lines.length ? ['#### What the processes did in each gap', '', 'By `spindump`, in shares of the gap. The number is that of the opening, as in the names of the files with the stacks.', '', ...lines, ''] : [];
}
// One opening with all that is known of when something was.
const spans = list => list.map(one => `${one.from} to ${one.to}`).join(', ') || 'never';
function sayOne(one) {
  const { making, after, next, since } = reckon(one), gap = (name, it) => it && `${name} ${it.ms} ms (${it.from} to ${it.to})`;
  const gaps = [one.window !== null && `window made after ${one.window} ms`, gap('no frame while it is made for', making), gap('then the longest', after), gap('the next', next)].filter(Boolean).join(', ') || 'no gap';
  const marks = Object.entries(one.marks).sort((a, b) => a[1] - b[1]).map(([what, at]) => `${what} ${at}`).join(', ') || NONE;
  return `${one.start} / ${one.way}: ${one.what} / ${one.how}${one.first ? ' / the first of all' : ''}: ${gaps}${after ? `; before it: ${since ?? 'nothing yet'}` : ''}; the page: ${marks}; the overlay's page stuck: ${spans(one.stuck)}; its own: ${spans(one.its)}`;
}
export function standingReport({ title, about, broke, openings, memory, left }) {
  const unread = [...new Set(openings.filter(one => one.did?.why).map(one => `${one.how}: ${one.did.why}`))];
  return [`### ${title}`, '', ...[...about, ...(left ? [`${left} openings were not done: the time was up`] : []), ...unread, ...(broke ? [`**Not run to the end: ${broke}**`] : [])].map(line => `- ${line}`), '',
    `When the companions stand still: the times of more than ${LEAST} ms in which the overlay drew no frame, in the middle (and from the least to the most). All times count from when the app was asked for the window.`, '',
    ...table(openings), '', ...Object.entries(WAYS).map(([name, { says }]) => `- ${name}: ${says}`), '',
    '#### Memory of all the app\u2019s processes', '', '| The app runs | | Memory | Page processes |', '|---|---|--:|--:|', ...groups(memory, one => `${one.start} / ${one.what}`).map(([key, list]) => row([...key.split(' / '), mb(median(list.map(one => one.bytes))), median(list.map(one => one.pages))])), '',
    ...counted(openings), ...within(openings), '<details><summary>Every opening</summary>', '', ...openings.map((one, i) => `${i + 1}. ${sayOne(one)}`), '', '</details>', ''].join('\n');
}
// The stacks as text, a file for each opening that macOS looked at: { name: text }.
export function stackFiles(openings) {
  const files = {};
  openings.forEach((one, i) => {
    if (!one.did || one.did.why) return;
    const parts = one.did.all ? [[`all ${Math.round(one.did.all.ms)} ms`, one.did.all.threads]] : [['while the window is made', one.did.making], ['the longest after that', one.did.after], ['before it was asked for', one.did.rest]].filter(([, piece]) => piece).map(([name, piece]) => [`${name}, ${piece.from} to ${piece.to} ms`, piece.threads]);
    files[`stacks-${String(i + 1).padStart(2, '0')}-${[one.way, one.what, one.how].join('-').replace(/\W+/g, '-')}.txt`] = [sayOne(one), '', ...parts.flatMap(([name, threads]) => [`=== ${name}`, '',
      ...threads.flatMap(thread => [`--- ${thread.who}, ${thread.name}, looked at ${thread.looks} times: ${sayThread(thread)}`, ...thread.lines, ''])])].join('\n');
  });
  return files;
}
