// Plays the turns that say what the app needs (figures.mjs): which ones, what spoils one and what is said of them is in
// figures-table.mjs. The app, the computer and the clock are handed in, so tests/live-figures.test.mjs plays all of it on a made-up
// one. Nobody is at the keyboard meanwhile, and nothing here opens a window or moves the pointer.
//
// What it gives back has numbers and our own words only: no line of the app's log, and nothing that a program said of itself.
import fs from 'node:fs';
import path from 'node:path';
import { SETTINGS } from './day.mjs';
import { writeWhole } from './figures-own.mjs';
import { besideTheCompositor, bornAt, differs, evidenceIn, GLANCE, judged, LIMITS, lengthOf, NOT_WHOLE, reasonOf, ROWS, tableOf, TIMES, Told, UNWATCHED, waitFor } from './figures-table.mjs';
import { Incomplete } from './processes.mjs';
import { measuring } from './steps.mjs';

const SECOND = 1000, LOOK = 2 * SECOND, FAR = 10 * 24 * 3600;   // (longer than any turn: nobody changes screens)

// How the app is started for a row. Nobody takes part in anything else than what the row says: the mode is chosen already, so the app asks
// nothing and doesn't follow the system's wish for less motion. `wall`: what time it is: where it is to snow it has done so since `snowed` before, without a break, and what fell
// until now lies there when a page opens. (Also along the bottom of the screen: nobody knows whether there is a window.) Who is to sleep is told that nobody has been at the computer for an hour.
export const startOf = (row, wall) => ({
  ids: row.screens.flat(), flags: `log,${row.asleep ? 'away' : 'awake'},measure`, ...(row.unseen === 'dark' && { switchesPower: true }),
  settings: { ...SETTINGS, 'desktop.modesBegun': '1', mode: JSON.stringify({ mode: row.mode }), ...(row.weather === 'snow' && { 'weather.started': String(wall - row.snowed), 'weather.often': 'always', 'weather.bottom': 'true' }), weather: row.weather },
  env: { COMPANIONS_DEBUG_COMPANIONS: row.screens.map(ids => ids.join()).join(';'), COMPANIONS_DEBUG_WANDER: String(FAR) },
});
// What makes that nobody can see them, once everybody was drawn.
const GOES = { hidden: app => app.command({ do: 'pause' }), dark: app => app.power('display-off') };

// startApp(options): app.mjs startApp() in a folder of its own for each start; windows: windows.mjs openHelper(); work: the work area; screens: how many there are; rest():
// processes.mjs readingOf() without the app; clock { now(), wall(): the time of day, sleep(ms) }; cores; perMs: ticks of the log's clock in a ms; speed(): how long the same piece of work takes
// now; arriving: of the plan's times those until everybody is there (`arrive`, `settle`); tell(text): what goes on.
export function playing({ startApp, windows, work, screens = 1, rest, clock, cores, perMs, speed, arriving = TIMES, tell = () => {} }) {
  const { now, sleep, wall = Date.now } = clock, made = measuring({ startApp, windows, work, clock, times: arriving });
  const till = (time, age) => sleep(Math.max(0, age - time()));

  // ---------- one turn ----------
  const counted = ({ key, kind, seconds, cycles }) => ({ key, kind, seconds, cycles }), sized = ({ key, kind, memory, set }) => ({ key, kind, memory, set });
  async function read(ask) {
    try {
      const { t, wall, took = null, machine, compositor, app, besides = 0 } = await ask();
      return { t, wall, took, machine, compositor: compositor && counted(compositor), app: app.map(counted), besides, sizes: app.map(sized) };
    } catch (e) { return { why: e instanceof Incomplete ? NOT_WHOLE : 'the system did not answer what the processes use' }; }
  }
  async function count(ask, time, from, times, alive = () => {}) {
    const readings = [await read(ask)];
    for (let i = 1; i <= times.parts; i++) {
      await till(time, from + times.counted * i / times.parts);
      alive();
      readings.push(await read(ask));
    }
    return readings;
  }

  async function withTheApp(turn, row, name, times) {
    const kinds = new Map(), ask = { helper: windows, kinds, screens };
    // (On Windows this takes a while, so before and after what is counted.)
    const learn = app => { try { for (const [key, kind] of app.kinds()) kinds.set(key, kind); } catch { /* then they are called "other" */ } };
    const { entries, problems } = await made.live({}, { step: name, ...startOf(row, wall()) }, async (_, { time, alive, app }) => {
      learn(app);
      GOES[row.unseen]?.(app);
      await till(time, times.from);
      const readings = await count(() => app.reading(ask), time, times.from, times, alive);
      turn.readings = readings.map(({ sizes, ...r }) => r);
      // How old the app was goes by when the system says that it was started: to start a program can take a while. (time() is only when that was asked for.)
      const [first] = readings, born = first.why ? NaN : bornAt(first.app.find(p => p.kind === 'app')?.key ?? ''), clockNow = async () => await windows.clock() / perMs;
      if (born > 0) turn.begun = first.wall - born;
      const ageAt = t => (born > 0 ? turn.begun + t - first.t : time());
      await till(time, times.memory);
      alive();
      const from = ageAt(await clockNow()), { why, sizes: processes } = await read(() => app.reading(ask));
      turn.until = await clockNow();
      turn.memory = why ? { why } : { from, to: ageAt(turn.until), processes, earlier: readings.map(r => r.sizes ?? []) };
      learn(app);
    });
    for (const p of [...turn.readings.flatMap(r => r.app ?? []), ...[...turn.memory?.earlier ?? [], turn.memory?.processes ?? []].flat()]) p.kind = kinds.get(p.key) ?? p.kind;
    turn.problems = problems.map(p => reasonOf(p.what));
    return entries;
  }
  async function withoutTheApp(turn, times) {
    await sleep(times.rest);
    await made.rate();
    await sleep(times.rest);
    const begun = now();
    turn.readings = (await count(rest, () => now() - begun, 0, times)).map(({ sizes, ...r }) => r);
    await made.rate();
  }

  // How fast the computer still is: the best of a few tries. For a moment after a program has ended everything takes longer, also on
  // a computer that is not warm at all, and one that has really become slower has no good try.
  async function pace() {
    let best = speed();
    for (let i = 1; i < 5; i++) {
      await sleep(SECOND);
      best = Math.min(best, speed());
    }
    return best;
  }

  // figures-table.mjs has what there is in a turn. It comes back as a file would give it, so that what is said of it is the same then.
  async function turnOf({ block, place, row: id, attempt }, { rows, times }) {
    const row = rows[id], turn = { block, place, row: id, attempt, cores, readings: [], rates: [], memory: null, looks: [], log: null, speed: null, problems: [] }, before = made.rates.length;
    let entries = null;
    await windows.guard();
    try {
      if (row.screens) entries = await withTheApp(turn, row, `${block}-${place}-${attempt}`, times); else await withoutTheApp(turn, times);
      turn.speed = await pace();
      await sleep(LOOK);   // (one more look after all that counts, or nobody knows how it ended)
    } finally { turn.looks = await windows.guarded(); }
    turn.rates = made.rates.slice(before).map(({ hz, why }) => (hz ? { hz } : { why: reasonOf(why) }));
    const read = turn.readings.filter(r => !r.why);
    Object.assign(turn, { from: read[0]?.t ?? null, to: read.at(-1)?.t ?? null });
    turn.until ??= turn.to;
    if (entries) turn.log = evidenceIn(entries, { ...turn, perMs });
    return JSON.parse(JSON.stringify(turn));
  }

  // ---------- before the first one ----------
  // The system takes its time over a program it has never seen, so the app is started and quit once. Then it is waited until the rest of the
  // computer does little and nobody touches it: { waited (ms), calm: whether it came to that }.
  async function prepare(row, times) {
    await made.once({ step: 'once', flags: 'log,awake,measure', ...startOf(row, wall()) });
    await made.rate();
    const begun = now();
    let since = begun, before = await read(rest);
    for (;;) {
      await sleep(5 * SECOND);
      const after = await read(rest), { idle } = await windows.look(), works = before.why || after.why ? null : besideTheCompositor(before, after, cores, made.rates.at(-1)?.hz);
      if (works === null) await made.rate();   // (it may not have come out)
      if (works === null || works > LIMITS.calm || (idle !== null && idle < 5 * SECOND)) since = now();
      before = after;
      if (now() - since >= times.calm) return { waited: now() - begun, calm: true };
      if (now() - begun >= times.calmAtMost) return { waited: now() - begun, calm: false };
    }
  }

  // ---------- the whole plan ----------
  // Plays the blocks of `plan` that `blocks` doesn't have yet, each from its beginning: turns of one block belong to the same stretch of time. What is
  // spoiled is played again at once, so that the order stays, once at most and only as long as there is time for that. note(turn): told each turn as
  // soon as it is over; save(id, block): each block that was played to its end.
  async function play({ plan, blocks, setup, note = () => {}, save }) {
    const { rows, times } = setup;
    let repeated = 0;
    for (const { id, turns: order } of plan.blocks) {
      if (blocks[id]) continue;
      const turns = [], wait = waitFor({ turns: order }, times, wall());
      if (wait) {
        tell(`There would be a big snowfall meanwhile, more than usual: it begins in ${Math.ceil(wait / 60000)} min.`);
        await sleep(wait);
      }
      for (const [i, row] of order.entries()) for (let attempt = 1; ; attempt++) {
        const begun = now(), turn = await turnOf({ block: id, place: i + 1, row, attempt }, { rows, times });
        turns.push(turn);
        note(turn);
        if (attempt > 1) repeated += now() - begun;
        const { marks } = judged(turns, { rows, setup, times, power: plan.power }).at(-1), again = marks.some(m => !m.stays) && attempt === 1 && repeated < times.repeats;
        tell(`Turn ${i + 1} of ${order.length}, ${rows[row].name.toLowerCase()}: ${marks.length ? `${marks.map(m => `${m.kind}: ${m.what}`).join('; ')}${again ? '. It is played again' : ''}` : 'done'}.`);
        if (!again) break;
      }
      save(id, { turns });
    }
  }

  // One short turn with the app, as the plan begins: what `check` looks at. { turn }, or { why } there is none.
  async function glance(plan) {
    try { return { turn: await turnOf({ block: 'check', place: 1, row: firstWithTheApp(plan, ROWS), attempt: 1 }, { rows: ROWS, times: GLANCE }) }; } catch (e) { return { why: `${UNWATCHED}: ${reasonOf(e)}` }; }
  }
  return { prepare, play, glance };
}

const firstWithTheApp = (plan, rows) => plan.blocks[0].turns.find(id => rows[id].screens);

// ---------- a plan, into a folder ----------
// Plays what the folder doesn't have yet (`results`: resultsIn(), `player`: playing()). The table is written in any case: a full drive can have kept an earlier run from it.
export async function playInto({ results, player, plan, setup, tell = () => {} }) {
  const { open, blocks, note, save } = results, { times, rows } = setup;
  if (open.length) {
    tell(`This takes about ${Math.ceil(lengthOf({ blocks: open }, times) / 60000)} minutes, and longer when something has to be played again. Hands off until "Done".`);
    const calm = await player.prepare(rows[firstWithTheApp(plan, rows)], times);
    if (!calm.calm) tell('The computer does not become calm: it begins all the same.');
    results.begin(calm);
    await player.play({ plan, blocks, setup, note, save });
  }
  results.write();
}

// ---------- the folder with the results ----------
// What a file holds, or null when there is none or only half of one.
export const readJson = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
// table.md, results.json with all that the table is made of, and turns/ with each turn as soon as it is over. Each file is there whole or not at all, and
// no other one in that folder is ever touched: what somebody put there stays, in turns/ too. Throws when turns/ is a link to another folder.
// An earlier run with the same setup goes on there: the blocks it played to their end stay. `others`: what was different then (figures-table.mjs
// differs()), and then nothing may be written there. `open`: the plan's blocks that are still to be played; play() takes `blocks`, note() and save(). write(): the table once more.
export function resultsIn(folder, setup, plan) {
  const before = readJson(path.join(folder, 'results.json')), others = before?.setup ? differs(before.setup, setup) : [];
  const results = { setup, calm: before?.calm ?? null, blocks: before?.blocks ?? {} }, open = plan.blocks.filter(({ id }) => !results.blocks[id]), turns = path.join(folder, 'turns');
  const fileOf = (block, place, row, attempt) => path.join(turns, `${block}-${place}-${row}${attempt > 1 ? '-again' : ''}.json`);
  if (fs.lstatSync(turns, { throwIfNoEntry: false })?.isSymbolicLink()) throw new Told('"turns" in the folder for the results is a link to another one');
  const table = () => tableOf(results, plan), write = () => writeWhole(path.join(folder, 'table.md'), table());
  return {
    others, open, blocks: results.blocks, table, write,
    // (What is there of a block that was broken off goes: it begins anew.)
    begin(calm) {
      results.calm = calm;
      for (const { id, turns: order } of open) for (const [i, row] of order.entries()) for (const attempt of [1, 2]) fs.rmSync(fileOf(id, i + 1, row, attempt), { force: true });
    },
    note: turn => writeWhole(fileOf(turn.block, turn.place, turn.row, turn.attempt), JSON.stringify(turn)),
    save(id, block) {
      results.blocks[id] = block;
      writeWhole(path.join(folder, 'results.json'), JSON.stringify(results));
      write();
    },
  };
}
