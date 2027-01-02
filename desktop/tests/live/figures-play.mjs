// Plays the turns that say what the app needs (figures.mjs): which ones, what spoils one and what is said of them is in
// figures-table.mjs. The app, the computer and the clock are handed in, so tests/live-figures.test.mjs plays all of it on a made-up
// one. Nobody is at the keyboard meanwhile, and nothing here opens a window or moves the pointer.
//
// What it gives back has numbers and our own words only: no line of the app's log, and nothing that a program said of itself.
import fs from 'node:fs';
import path from 'node:path';
import { SETTINGS } from './day.mjs';
import { busy, differs, evidenceIn, GLANCE, judged, LIMITS, plain, ROWS, tableOf, TIMES } from './figures-table.mjs';
import { measuring } from './steps.mjs';

const SECOND = 1000, LOOK = 2 * SECOND, FAR = 10 * 24 * 3600;   // (longer than any turn: nobody changes screens)

// How the app is started for a row. Nobody takes part in anything else than what the row says: the mode is chosen already, so the app asks
// nothing and doesn't follow the system's wish for less motion.
export const startOf = row => ({
  ids: row.screens.flat(), flags: row.asleep ? 'log,measure' : 'log,awake,measure',
  settings: { ...SETTINGS, 'desktop.modesBegun': '1', mode: JSON.stringify({ mode: row.mode }), weather: row.weather },
  env: { COMPANIONS_DEBUG_COMPANIONS: row.screens.map(ids => ids.join()).join(';'), COMPANIONS_DEBUG_WANDER: String(FAR) },
});

// startApp(options): app.mjs startApp() in a folder of its own for each start; windows: windows.mjs openHelper(); work: the work area; rest():
// processes.mjs readingOf() without the app; clock { now(), sleep(ms) }; cores; perMs: ticks of the log's clock in a ms; speed(): how long the same piece of work takes
// now; tell(text): what goes on.
export function playing({ startApp, windows, work, rest, clock, cores, perMs, speed, tell = () => {} }) {
  const { now, sleep } = clock, made = measuring({ startApp, windows, work, clock, times: TIMES });
  const till = (time, age) => sleep(Math.max(0, age - time()));

  // ---------- one turn ----------
  const counted = ({ key, kind, seconds, cycles }) => ({ key, kind, seconds, cycles });
  async function read(ask) {
    try {
      const { t, wall, machine, compositor, app } = await ask();
      return { t, wall, machine, compositor: compositor && counted(compositor), app: app.map(counted) };
    } catch { return { why: 'the system did not answer what the processes use' }; }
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
    const kinds = new Map(), ask = { helper: windows, kinds };
    // (On Windows this takes a while, so before and after what is counted.)
    const learn = app => { try { for (const [key, kind] of app.kinds()) kinds.set(key, kind); } catch { /* then they are called "other" */ } };
    const { entries, problems } = await made.live({}, { step: name, ...startOf(row) }, async (_, { time, alive, app }) => {
      learn(app);
      await till(time, times.from);
      turn.readings = await count(() => app.reading(ask), time, times.from, times, alive);
      await till(time, times.memory);
      alive();
      const from = time();
      try {
        const processes = await app.memoryNow(ask);
        turn.memory = { from, to: time(), processes: processes.map(({ key, kind, memory, set }) => ({ key, kind, memory, set })) };
      } catch { turn.memory = { why: 'the system did not answer how much memory the app has' }; }
      turn.until = await windows.clock() / perMs;
      learn(app);
    });
    for (const p of [...turn.readings.flatMap(r => r.app ?? []), ...turn.memory?.processes ?? []]) p.kind = kinds.get(p.key) ?? p.kind;
    turn.problems = problems.map(p => plain(p.what));
    return entries;
  }
  async function withoutTheApp(turn, times) {
    await sleep(times.rest);
    await made.rate();
    await sleep(times.rest);
    const begun = now();
    turn.readings = await count(rest, () => now() - begun, 0, times);
    await made.rate();
  }

  // figures-table.mjs has what there is in a turn. It comes back as a file would give it, so that what is said of it is the same then.
  async function turnOf({ block, place, row: id, attempt }, { rows, times }) {
    const row = rows[id], turn = { block, place, row: id, attempt, cores, readings: [], rates: [], memory: null, looks: [], log: null, speed: null, problems: [] }, before = made.rates.length;
    let entries = null;
    await windows.guard();
    try {
      if (row.screens) entries = await withTheApp(turn, row, `${block}-${place}-${attempt}`, times); else await withoutTheApp(turn, times);
      turn.speed = speed();
      await sleep(LOOK);   // (one more look after all that counts, or nobody knows how it ended)
    } finally { turn.looks = await windows.guarded(); }
    turn.rates = made.rates.slice(before).map(({ hz, why }) => (hz ? { hz } : { why: plain(why) }));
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
    await made.once({ step: 'once', flags: 'log,awake,measure', ...startOf(row) });
    const begun = now();
    let since = begun, before = await read(rest);
    for (;;) {
      await sleep(5 * SECOND);
      const after = await read(rest), { idle } = await windows.look(), all = before.why || after.why ? null : busy(before, after, cores);
      const own = all === null || !before.compositor || !after.compositor ? 0 : 100 * (after.compositor.seconds - before.compositor.seconds) / ((after.t - before.t) / SECOND);
      if (all === null || all - own > LIMITS.calm || (idle !== null && idle < 5 * SECOND)) since = now();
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
      const turns = [];
      for (const [i, row] of order.entries()) for (let attempt = 1; ; attempt++) {
        const begun = now(), turn = await turnOf({ block: id, place: i + 1, row, attempt }, { rows, times });
        turns.push(turn);
        note(turn);
        if (attempt > 1) repeated += now() - begun;
        const { marks } = judged(turns, { rows, setup, times, power: plan.power }).at(-1), again = marks.length > 0 && attempt === 1 && repeated < times.repeats;
        tell(`Turn ${i + 1} of ${order.length}, ${rows[row].name.toLowerCase()}: ${marks.length ? `${marks.map(m => `${m.kind}: ${m.what}`).join('; ')}${again ? '. It is played again' : ''}` : 'done'}.`);
        if (!again) break;
      }
      save(id, { turns });
    }
  }

  // One short turn with the app: what `check` looks at. { turn }, or { why } there is none.
  async function glance(row) {
    try { return { turn: await turnOf({ block: 'check', place: 1, row, attempt: 1 }, { rows: ROWS, times: GLANCE }) }; } catch (e) { return { why: `The app could not be watched: ${plain(e)}` }; }
  }
  return { prepare, play, glance };
}

// ---------- the folder with the results ----------
// What a file holds, or null when there is none or only half of one.
export const readJson = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; } };
// table.md, results.json with all that the table is made of, and turns/ with each turn as soon as it is over. Each file is there whole or not at all.
// An earlier run with the same setup goes on there: the blocks it played to their end stay. `others`: what was different then (figures-table.mjs
// differs()), and then nothing may be written there. `open`: the plan's blocks that are still to be played; play() takes `blocks`, note() and save().
export function resultsIn(folder, setup, plan) {
  const before = readJson(path.join(folder, 'results.json')), others = before?.setup ? differs(before.setup, setup) : [];
  const results = { setup, calm: before?.calm ?? null, blocks: before?.blocks ?? {} }, open = plan.blocks.filter(({ id }) => !results.blocks[id]), turns = path.join(folder, 'turns');
  function write(file, text) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, text);
    fs.renameSync(`${file}.tmp`, file);
  }
  const table = () => tableOf(results, plan);
  return {
    others, open, blocks: results.blocks, table,
    // (What is there of a block that was broken off goes: it begins anew.)
    begin(calm) {
      results.calm = calm;
      for (const name of fs.existsSync(turns) ? fs.readdirSync(turns) : []) if (open.some(({ id }) => name.startsWith(`${id}-`))) fs.rmSync(path.join(turns, name));
    },
    note: turn => write(path.join(turns, `${turn.block}-${turn.place}-${turn.row}${turn.attempt > 1 ? '-again' : ''}.json`), JSON.stringify(turn)),
    save(id, block) {
      results.blocks[id] = block;
      write(path.join(folder, 'results.json'), JSON.stringify(results));
      write(path.join(folder, 'table.md'), table());
    },
  };
}

// ---------- what an earlier run left behind ----------
// Only when this program was killed outright, or the computer went off, does its test app stay, or the folder with what that wrote. Each run
// notes in its folder who runs: `noted` is [{ tool, app }], each { pid, at: when it was started } or null; `instances` is every process there is now
// (processes.mjs instancesNow()). A number may belong to somebody else by now, so a process is only the noted one when it was started then. Returns
//   busy     another such run goes on
//   end      the numbers of test apps that were left behind
//   others   how many other Companions run: somebody's own, which nothing here ever ends
const SAME = 5 * SECOND, isCompanions = name => /^companions(\.exe)?$/i.test(name.split(/[\\/]/).at(-1));
export function leftBehind(noted, instances) {
  const now = one => one && instances.find(p => p.pid === one.pid && Math.abs(p.started - one.at) <= SAME);
  const end = noted.filter(n => !now(n.tool)).map(n => now(n.app)).filter(p => p && isCompanions(p.name)).map(p => p.pid);
  return { busy: noted.some(n => now(n.tool)), end, others: instances.filter(p => isCompanions(p.name) && !end.includes(p.pid)).length };
}
