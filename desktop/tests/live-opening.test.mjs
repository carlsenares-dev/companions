// The measurement of how long the companions stand still while the settings window opens (live/opening.mjs): what it does with
// the app, which frames it goes by, and its table, on a made-up app and clock.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Log } from './live/log.mjs';
import { findingsOf, longestGap, measureOpening, openingTable } from './live/opening.mjs';

const EVERY = 50, TELLS = 2000, IDS = ['bit', 'bee'];

const attach = (overlay, companions) => ({ kind: 'attach', overlay, companions, t: 0 });
// Lines about an overlay's frames as its page notes them, every two seconds: one each 50 ms, none while its page stands still
// (`still`: [[from, to], ...]) or draws nothing although it goes on (`bare`). Its own clock began 700 ms after the app's.
function timing(overlay, from, to, { still = [], bare = [] } = {}) {
  const inside = (list, t) => list.find(([a, b]) => t > a && t < b), lines = [];
  let at = [];
  for (let t = from; t <= to; t += EVERY) {
    if (!inside(still, t) && !inside(bare, t)) at.push(t - 700);
    if (t % TELLS) continue;
    const told = inside(still, t)?.[1] ?? t;
    lines.push({ kind: 'timing', overlay, t: told, now: told - 700, at, levels: 'f'.repeat(at.length), modes: 'm'.repeat(at.length), ms: {}, worlds: [], pointer: [] });
    at = [];
  }
  return lines;
}

// Runs it with an app whose overlay stands still for `stands({ state, part, start })` ms: when the window opens, when it opens
// again, while its page draws what was clicked (none by itself), and while its page works. That page's clock begins with its window.
async function run(stands, { rounds = 2, wrong = {} } = {}) {
  let time = 1000000;
  const clock = { now: () => time, sleep: async ms => { time += ms; } }, starts = [], told = [];
  function startApp(state, { start, ...how }) {
    const began = time, here = () => time - began, log = new Log(null), still = [], due = [];
    const app = { log, exit: null, ended: false, did: [], async end() { app.ended = true; } };
    let noted = 0, opened = 0, isOpen = false, startsAt = 0, pageBegan = 0;
    const say = (kind, more = {}, after = 0) => due.push({ kind, t: here() + after, ...more });
    const stop = (part, after) => { const from = here() + after, to = from + (stands({ state, part, start }) ?? 0); still.push([from, to]); return to; };
    // A line of the settings window's page that it sent at `sent` (the app's time), and that was under way for `late` ms.
    const ofPage = (kind, sent, more, late = 2) => due.push({ kind, overlay: 'settings', t: sent + late, now: sent - pageBegan, ...more });
    // (What is due by now, in the order of its time.)
    log.read = () => {
      const until = Math.floor(here() / TELLS) * TELLS;
      if (!wrong.silent && until > noted && !still.some(([a, b]) => until > a && here() < b)) { due.push(...timing('overlay-0', noted + EVERY, until, { still })); noted = until; }
      due.sort((a, b) => a.t - b.t);
      while (due.length && due[0].t <= here()) log.entries.push(due.shift());
      return log.entries.length;
    };
    starts.push({ state, start, how, app });
    say('attach', { overlay: 'overlay-0', companions: 2 });
    if (wrong.second !== undefined) say('attach', { overlay: 'overlay-1', companions: wrong.second });
    say('started', { overlay: 'overlay-0' }, 500);
    say('everyone', { overlay: 'overlay-0' }, 900);
    app.processes = () => [{ kind: 'app', memory: 20e6 }, { kind: 'page', memory: 100e6 }, ...(isOpen && state === 'after' ? [{ kind: 'page', memory: 90e6 }] : [])];
    app.command = what => {
      app.did.push([what.do, what.on].filter(Boolean).join(' '));
      if (what.do === 'openSettings') {
        isOpen = true;
        pageBegan = here() + 10;
        say('panel', { window: 'win:1' }, 10);
        say('panel', { cast: 2 }, 300);
        startsAt = stop(opened++ ? 'second' : 'first', 1000);
        say('started', { overlay: 'settings' }, startsAt - here());
        if (opened === 1) ofPage('ready', startsAt + 1500, { ms: 1, until: startsAt + 500 - pageBegan });
      }
      if (what.do === 'closeSettings') { isOpen = false; say('panel', { closed: true }, 10); }
      if (what.do === 'press' && what.on === 'appentry') {
        say('settings_did', { does: 'press', done: true }, Math.max(1, startsAt - here() - 1));
        const drawn = stop('click', startsAt + 2500 - here());
        ofPage('answered', drawn + 1000, wrong.never ? { id: 'appentry', ms: null, why: 'its page is not there' } : { id: 'appentry', ms: 1, until: drawn - pageBegan });
      }
      if (what.do === 'press' && what.on === 'everyone') {
        say('settings_did', { does: 'press', done: true }, 10);
        stop('busy', 500);
        ofPage('busy', here() + 2500, { from: here() + 500 - pageBegan, to: here() + 2500 - pageBegan }, wrong.late ?? 2);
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
  const entries = [attach('overlay-0', 2), attach('overlay-1', 1), ...timing('overlay-0', 0, 20000, { still: [[3000, 3400], [9000, 11000]] }), ...timing('overlay-1', 0, 20000, { still: [[3000, 3800]] })];
  const first = longestGap(entries, 2000, 5000), second = longestGap(entries, 10000, 10500);
  assert.deepEqual([first.overlay, second.overlay], ['overlay-1', 'overlay-0']);
  about(first.ms, 800);
  about(second.ms, 2000);
  assert.equal(longestGap(entries, 14000, 18000).ms, EVERY);
});

test('where frames are missing the gap goes to the end of the time that is asked for, and it is not proven where nothing was noted', () => {
  const gap = (...lines) => longestGap([attach('overlay-0', 2), attach('overlay-1', 1), ...timing('overlay-0', 0, 20000), ...lines], 4000, 9000);
  assert.equal(gap(...timing('overlay-1', 0, 20000)).ms, EVERY);
  // Its page goes on and notes that it drew nothing: from 6 s on, until 6 s, all the time.
  assert.deepEqual(gap(...timing('overlay-1', 0, 20000, { bare: [[6000, 30000]] })), { overlay: 'overlay-1', ms: 3000 });
  assert.deepEqual(gap(...timing('overlay-1', 0, 20000, { bare: [[-1, 6000]] })), { overlay: 'overlay-1', ms: 2000 });
  assert.deepEqual(gap(...timing('overlay-1', 0, 20000, { bare: [[-1, 30000]] })), { overlay: 'overlay-1', ms: 5000 });
  // It notes nothing at all, or nothing from 8 s on.
  assert.equal(gap(), null);
  assert.equal(gap(...timing('overlay-1', 0, 8000)), null);
  // Nobody is on it, so it has nothing to draw. And with no other there is nothing to go by.
  const empty = [attach('overlay-1', 0), ...timing('overlay-1', 0, 20000, { bare: [[-1, 30000]] })];
  assert.equal(longestGap([attach('overlay-0', 2), ...timing('overlay-0', 0, 20000), ...empty], 4000, 9000).ms, EVERY);
  assert.equal(longestGap(empty, 4000, 9000), null);
  assert.equal(longestGap([], 4000, 9000), null);
});

test('each start of a state opens the window twice, the second time with a click that waits for the page, and then its page works', async () => {
  const takes = { first: 600, second: 3000, busy: 2000 }, { found, starts, told, error } = await run(({ state, part }) => (state === 'before' || part === 'click' ? takes[part] : 100));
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
    assert.equal(one.stood, one.state === 'before' ? 'overlay-0' : null);
    assert.deepEqual(one.starts, one.state === 'before' ? [1590, 3990] : [1090, 1090]);
    assert.deepEqual([one.memory, one.pages], one.state === 'before' ? [[120e6, 120e6], [1, 1]] : [[120e6, 210e6], [1, 2]]);
  }
});

test('an opening is over when what the click drew is there, however long after the page has started', async () => {
  const { found, error } = await run(({ part }) => (part === 'click' ? 1500 : 100));
  assert.equal(error, undefined);
  for (const one of found) { about(one.first, 100); about(one.second, 1500); }
  assert.match((await run(() => 100, { wrong: { never: true } })).error, /^before: the settings window's page: its page is not there$/);
});

test('when its page worked is told by its own clock, also where the line about it comes late', async () => {
  const { found, error } = await run(({ state, part }) => (part === 'busy' && state === 'before' ? 2000 : 100), { wrong: { late: 9000 } });
  assert.equal(error, undefined);
  for (const one of found) about(one.busy, one.state === 'before' ? 2000 : 100);
});

test('an overlay that stands still for as long as the page works is named, one line for each state', () => {
  const one = (state, stood, busy) => ({ state, stood, busy });
  assert.deepEqual(findingsOf([one('before', null, 60), one('after', null, 1700)]), []);
  assert.deepEqual(findingsOf([one('before', 'overlay-0', 2040), one('before', 'overlay-1', 2010), one('before', null, 70), one('after', null, 50)]),
    ["before: overlay-0, overlay-1 drew nothing for as long as the settings window's page worked, in 2 of 3 starts (up to 2040 ms)"]);
});

test('the table has the middle one and the worst of each state, and tells the first start of all and what stands still apart', () => {
  const one = (state, first, second, more) => ({ state, round: 1, calm: 50, first, second, busy: 2000, stood: null, starts: [900, 1200], memory: [120e6, 210e6], pages: [1, 2], ...more });
  const lines = openingTable([one('before', 500, 3000, { stood: 'overlay-0' }), one('after', 60, 80, { busy: 70 }), one('before', 300, 200)], { title: 'Whether', notes: ['a note'] }).split('\n');
  assert.deepEqual(lines.slice(0, 4), ['### Whether', '', '- a note', '- The first start of all on this computer was of "before": gaps of 500 ms and 3000 ms while the window opened.']);
  assert.match(lines[4], /^- \*\*Stands still:\*\* before: overlay-0 drew nothing .*, in 1 of 2 starts/);
  const rowOf = text => lines.find(l => l.startsWith('| ') && l.includes(text));
  assert.match(rowOf('the settings window opens'), /\| 400 ms \| 500 ms \| 60 ms \| 60 ms \|$/);
  assert.match(rowOf('it opens again'), /\| 1600 ms \| 3000 ms \| 80 ms \| 80 ms \|$/);
  assert.match(rowOf('its page works'), /\| 2000 ms \| 2000 ms \| 70 ms \| 70 ms \|$/);
  assert.equal(lines.filter(l => l.startsWith('| ') && l.includes('210 MB')).length, 1);
  assert.match(openingTable([], { title: '' }), /\| – \| – \| – \| – \|/);
});

test('an overlay with companions that notes no frames ends it, and the app is ended', async () => {
  const none = await run(() => 100, { wrong: { silent: true } }), second = await run(() => 100, { wrong: { second: 1 } });
  assert.match(none.error, /^before: everybody is there: .*times no frames/);
  assert.match(second.error, /^before: while nothing opens: .* not proven: /);
  for (const { starts } of [none, second]) assert.ok(starts.every(s => s.app.ended));
  assert.equal((await run(() => 100, { wrong: { second: 0 } })).error, undefined, 'one with nobody on it is not waited for');
});
