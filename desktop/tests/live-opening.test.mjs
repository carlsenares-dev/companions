// The measurement of how long the companions stand still while the settings window opens (live/opening.mjs): what it does with
// the app, which frames it goes by, and its table, on a made-up app and clock.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Log } from './live/log.mjs';
import { longestGap, measureOpening, openingTable } from './live/opening.mjs';

const EVERY = 50, TELLS = 2000, IDS = ['bit', 'bee'];

// Lines about an overlay's frames as its page notes them, every two seconds: one each 50 ms, none while it stands still
// ([[from, to], ...]). Its own clock began 700 ms after the app's.
function timing(overlay, from, to, still = []) {
  const stands = t => still.find(([a, b]) => t > a && t < b), lines = [];
  let at = [];
  for (let t = from; t <= to; t += EVERY) {
    if (!stands(t)) at.push(t - 700);
    if (t % TELLS) continue;
    const told = stands(t)?.[1] ?? t;
    lines.push({ kind: 'timing', overlay, t: told, now: told - 700, at, levels: 'f'.repeat(at.length), modes: 'm'.repeat(at.length), ms: {}, worlds: [], pointer: [] });
    at = [];
  }
  return lines;
}

// Runs it with an app whose overlay stands still for `stands({ state, part, start })` ms: when the window opens, when it opens
// again, and while its page works.
async function run(stands, { rounds = 2, wrong = {} } = {}) {
  let time = 1000000;
  const clock = { now: () => time, sleep: async ms => { time += ms; } }, starts = [], told = [];
  function startApp(state, { start, ...how }) {
    const began = time, here = () => time - began, log = new Log(null), still = [], due = [];
    const app = { log, exit: null, ended: false, did: [], async end() { app.ended = true; } };
    let noted = 0, opened = 0, isOpen = false, startsAt = 0;
    const say = (kind, more = {}, after = 0) => due.push({ kind, t: here() + after, ...more });
    const stop = (part, after) => { const from = here() + after, to = from + stands({ state, part, start }); still.push([from, to]); return to; };
    // (What is due by now, in the order of its time.)
    log.read = () => {
      const until = Math.floor(here() / TELLS) * TELLS;
      if (!wrong.silent && until > noted && !still.some(([a, b]) => until > a && here() < b)) { due.push(...timing('overlay-0', noted + EVERY, until, still)); noted = until; }
      due.sort((a, b) => a.t - b.t);
      while (due.length && due[0].t <= here()) log.entries.push(due.shift());
      return log.entries.length;
    };
    starts.push({ state, start, how, app });
    say('started', { overlay: 'overlay-0' }, 500);
    say('everyone', { overlay: 'overlay-0' }, 900);
    app.processes = () => [{ kind: 'app', memory: 20e6 }, { kind: 'page', memory: 100e6 }, ...(isOpen && state === 'after' ? [{ kind: 'page', memory: 90e6 }] : [])];
    app.command = what => {
      app.did.push([what.do, what.on].filter(Boolean).join(' '));
      if (what.do === 'openSettings') {
        isOpen = true;
        say('panel', { window: 'win:1' }, 10);
        say('panel', { cast: 2 }, 300);
        startsAt = stop(opened++ ? 'second' : 'first', 1000);
        say('started', { overlay: 'settings' }, startsAt - here());
      }
      if (what.do === 'closeSettings') { isOpen = false; say('panel', { closed: true }, 10); }
      if (what.do === 'press' && what.on === 'appentry') say('settings_did', { does: 'press', done: true }, Math.max(1, startsAt - here() - 1));
      if (what.do === 'press' && what.on === 'everyone') {
        say('settings_did', { does: 'press', done: true }, 10);
        stop('busy', 500);
        say('busy', { ms: 2000 }, 2500);
      }
      if (what.do === 'quit') { say('quit'); app.exit = { code: 0, why: 'exit code 0' }; }
    };
    return app;
  }
  try { return { found: await measureOpening({ startApp, ids: IDS, rounds, clock, tell: one => told.push(one) }), starts, told }; } catch (e) { return { error: e.message, starts, told }; }
}
// (Frames come every 50 ms, so a gap is up to two of those longer than it stood still.)
const about = (gap, ms) => assert.ok(gap >= ms && gap <= ms + 2 * EVERY, `${gap} ms, not about ${ms}`);

test('the longest gap is the longest of any overlay, of those that overlap the time that is asked for', () => {
  const entries = [...timing('overlay-0', 0, 20000, [[3000, 3400], [9000, 11000]]), ...timing('overlay-1', 0, 20000, [[3000, 3800]])];
  about(longestGap(entries, 2000, 5000), 800);
  about(longestGap(entries, 10000, 10500), 2000);
  assert.equal(longestGap(entries, 14000, 18000), EVERY);
  assert.equal(longestGap([], 0, 1000), null);
  assert.equal(longestGap(entries, 50000, 60000), null);
});

test('each start of a state opens the window twice, the second time with a click that waits for the page, and then its page works', async () => {
  const takes = { first: 600, second: 3000, busy: 2000 }, { found, starts, told, error } = await run(({ state, part }) => (state === 'before' ? takes[part] : 100));
  assert.equal(error, undefined);
  assert.deepEqual(starts.map(s => `${s.state} ${s.start}`), ['before 1', 'after 1', 'after 2', 'before 2'], 'each goes first as often as the other');
  for (const { how, start, app } of starts) {
    assert.deepEqual([how.flags, how.env.COMPANIONS_DEBUG_COMPANIONS, Boolean(how.settings), app.ended], ['log,awake,measure', 'bit,bee', start === 1, true]);
    assert.deepEqual(app.did, ['openSettings', 'closeSettings', 'openSettings', 'press appentry', 'press everyone', 'quit']);
  }
  assert.deepEqual(told, found);
  for (const one of found) {
    about(one.calm, EVERY);
    for (const [part, ms] of Object.entries(takes)) about(one[part], one.state === 'before' ? ms : 100);
    assert.deepEqual(one.starts, one.state === 'before' ? [1590, 3990] : [1090, 1090]);
    assert.deepEqual([one.memory, one.pages], one.state === 'before' ? [[120e6, 120e6], [1, 1]] : [[120e6, 210e6], [1, 2]]);
  }
});

test('the table has the middle one and the worst of each state, and tells the first start of all apart', () => {
  const one = (state, first, second, more) => ({ state, round: 1, calm: 50, first, second, busy: 2000, starts: [900, 1200], memory: [120e6, 210e6], pages: [1, 2], ...more });
  const lines = openingTable([one('before', 500, 3000), one('after', 60, 80, { busy: 70 }), one('before', 300, 200)], { title: 'Whether', notes: ['a note'] }).split('\n');
  assert.deepEqual(lines.slice(0, 4), ['### Whether', '', '- a note', '- The first start of all on this computer was of "before": gaps of 500 ms and 3000 ms while the window opened.']);
  const rowOf = text => lines.find(l => l.includes(text));
  assert.match(rowOf('the settings window opens'), /\| 400 ms \| 500 ms \| 60 ms \| 60 ms \|$/);
  assert.match(rowOf('it opens again'), /\| 1600 ms \| 3000 ms \| 80 ms \| 80 ms \|$/);
  assert.match(rowOf('its page works'), /\| 2000 ms \| 2000 ms \| 70 ms \| 70 ms \|$/);
  assert.equal(lines.filter(l => l.startsWith('| ') && l.includes('210 MB')).length, 1);
  assert.match(openingTable([], { title: '' }), /\| – \| – \| – \| – \|/);
});

test('an app that times no frames ends it and says so, and the app is ended', async () => {
  const none = await run(() => 100, { wrong: { silent: true } });
  assert.match(none.error, /^before: everybody is there: .*times no frames/);
  assert.ok(none.starts.every(s => s.app.ended));
});
