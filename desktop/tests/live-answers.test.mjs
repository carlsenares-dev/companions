// The measurement of how fast the settings window answers (live/answers.mjs): what it clicks and what it makes of the
// answers, on a made-up app and clock, and its script in the page (live/answers-page.js) in a headless Chrome.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { launchBrowser, sleep } from '../../web/test/harness.mjs';
import { STRINGS } from '../../ui/strings.js';
import { servePages, startApp as startPages } from './fake-app.mjs';
import { measure, median, STATES, table } from './live/answering.mjs';
import { allDesigns, smallOf } from './live/cast.mjs';
import { Log } from './live/log.mjs';

const LIVE = path.join(import.meta.dirname, 'live'), SKIN = { file: '/made-up/Nova.png', name: 'Nova' }, SMALL = { id: 'bee', name: 'Bee' };

// Runs it with an app that takes `takes({ state, id, opening, start })` ms for an answer, and is broken as `wrong` says.
async function run(takes, { rounds = 4, wrong = {} } = {}) {
  let time = 0;
  const clock = { now: () => time, sleep: async ms => { time += ms; } }, starts = [], told = [];
  function startApp(state, { start, env, settings }) {
    const log = new Log(null), id = `my-${state}`, opened = {};
    log.read = () => log.entries.length;
    const say = e => log.entries.push({ t: time, ...e }), app = { log, exit: null, ended: false, async end() { app.ended = true; } };
    starts.push({ state, start, env, settings, app });
    say({ kind: 'started', companions: 1 });
    app.command = what => {
      if (what.do === 'openSettings') {
        say({ kind: 'panel', window: 'win:1' });
        say({ kind: 'panel', cast: 1 });
        if (!wrong.silent) say({ kind: 'ready', ms: 900, title: wrong.title ?? 'Bit' });
      }
      if (what.do === 'drop') { say({ kind: 'made', event: 'saved', id }); say({ kind: 'settings_did', does: 'drop', done: true }); }
      if (what.do === 'look') say({ kind: 'settings_did', does: 'look', done: true, title: SKIN.name });
      if (what.do === 'press') {
        const which = what.on.slice('roster:'.length);
        assert.ok([id, SMALL.id].includes(which), `${which}: not one of this state`);
        // (Its list has only those on the screen.)
        const isListed = env.COMPANIONS_DEBUG_COMPANIONS.split(',').includes(which);
        const ms = isListed ? takes({ state, id: which === id ? 'big' : 'small', opening: opened[which] = (opened[which] ?? 0) + 1, start }) : 'gone';
        say({ kind: 'settings_did', does: 'press', done: ms !== 'gone', why: ms === 'gone' ? `there is no ${what.on}` : undefined });
        if (ms !== 'gone') say({ kind: 'answered', id: which, ms, drawn: ms === null ? undefined : 50, why: ms === null ? 'its page is not there' : undefined });
      }
      if (what.do === 'quit') { say({ kind: 'quit' }); app.exit = { code: 0, why: 'exit code 0' }; }
      say({ kind: 'command', line: JSON.stringify(what), error: null });
    };
    return app;
  }
  try { return { found: await measure({ startApp, skin: SKIN, small: SMALL, rounds, clock, tell: one => told.push(one) }), starts, told }; } catch (e) { return { error: e.message, starts, told }; }
}

test('each state makes the companion, then both are measured by turns, each page opened twice in every start', async () => {
  const { found, starts, told } = await run(({ state, id, opening, start }) => (state === 'before' ? 1000 : 100) + (id === 'big' ? 40 : 0) + (opening === 1 ? 5 : 0) + start);
  assert.deepEqual(starts.map(s => `${s.state} ${s.start}`), ['before 1', 'after 1', 'before 2', 'after 2', 'after 3', 'before 3', 'before 4', 'after 4', 'after 5', 'before 5'], 'each goes first as often as the other');
  assert.ok(starts.every(s => s.app.ended));
  assert.deepEqual(starts.map(s => s.env.COMPANIONS_DEBUG_COMPANIONS), starts.map(s => (s.start === 1 ? 'bit' : `bit,my-${s.state},bee`)), 'whoever is clicked is on the screen');
  for (const { env, settings } of starts) for (const id of env.COMPANIONS_DEBUG_COMPANIONS.split(',')) assert.equal(settings[`companion.${id}`], '{"activity":"still"}', `${id} keeps still`);
  assert.equal(found.length, 2 * 2 * 2 * 4);
  assert.deepEqual(told, found);
  assert.deepEqual(found.slice(0, 4), [['big', 1, 1047], ['small', 1, 1007], ['big', 2, 1042], ['small', 2, 1002]].map(([page, opening, ms]) => ({ state: 'before', page, opening, round: 1, ms, drawn: 50 })));

  const lines = table(found, { title: 'How fast', names: { big: 'Nova', small: 'Bee' }, notes: ['a note'] }).split('\n');
  assert.deepEqual(lines.slice(0, 3), ['### How fast', '', '- a note']);
  assert.deepEqual(lines.filter(l => l.startsWith('| ')).slice(1), [
    '| Nova (a big page) | first | 1049 ms | 1050 ms | 149 ms | 150 ms |', '| Nova (a big page) | second | 1044 ms | 1045 ms | 144 ms | 145 ms |',
    '| Bee (a small page) | first | 1009 ms | 1010 ms | 109 ms | 110 ms |', '| Bee (a small page) | second | 1004 ms | 1005 ms | 104 ms | 105 ms |']);
});

test('the middle one, or the mean of two, and the worst; a cell without a time says so', () => {
  assert.deepEqual([median([5, 1, 9]), median([4, 1, 9, 6]), median([7])], [5, 5, 7]);
  const some = table([{ state: 'before', page: 'big', opening: 1, ms: 700 }, { state: 'before', page: 'big', opening: 1, ms: 2700 }], { title: '', names: { big: 'Nova', small: 'Bee' } });
  assert.match(some, /\| first \| 1700 ms \| 2700 ms \| – \| – \|/);
});

test('a click without an answer ends it and says which, and what was measured before is kept', async () => {
  const none = await run(({ state, opening }) => (state === 'after' && opening === 2 ? null : 100));
  assert.match(none.error, /^after: a click on Nova: its page is not there/);
  assert.equal(none.told.length, 6);
  assert.ok(none.starts.every(s => s.app.ended));
  assert.match((await run(() => 'gone')).error, /^before: a click on Nova: there is no roster:my-before/);
  assert.match((await run(() => 100, { wrong: { silent: true } })).error, /answers-page\.js is not in it/);
  assert.match((await run(() => 100, { wrong: { title: 'Bee' } })).error, /opens with Bee, so its first opening can't be measured/);
});

test('the small page is of a companion with little on it, and never of Bit', () => {
  const plain = { id: 'plain', body: {}, moves: {} }, dressed = { ...plain, id: 'dressed', outfits: ['head', 'body'] };
  assert.equal(smallOf([dressed, plain, { ...plain, id: 'bit' }]).id, 'plain');
  assert.ok(smallOf(allDesigns()).name);
});

test('the script goes into a checkout made for it, once, before the page\u2019s own, and never into this one', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'live-answers-')), app = path.join(root, 'desktop/app'), into = to => [path.join(LIVE, 'answers.mjs'), '--into', to];
  t.after(() => fs.rmSync(root, { recursive: true }));
  fs.mkdirSync(app, { recursive: true });
  fs.copyFileSync(path.join(import.meta.dirname, '../app/settings.html'), path.join(app, 'settings.html'));
  for (let times = 0; times < 2; times++) execFileSync(process.execPath, into(root));
  const scripts = [...fs.readFileSync(path.join(app, 'settings.html'), 'utf8').matchAll(/<script[^>]* src="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual([scripts[0], scripts.filter(s => s === 'answers-page.js').length, scripts.includes('settings.js')], ['answers-page.js', 1, true]);
  assert.ok(fs.existsSync(path.join(app, 'answers-page.js')));
  const odd = spawnSync(process.execPath, [path.join(LIVE, 'answers.mjs'), '--before', 'a', '--after', 'b', '--rounds', '3', '--take-the-screen'], { encoding: 'utf8' });
  assert.deepEqual([odd.status, /--rounds is an even number/.test(odd.stderr)], [2, true]);
  const own = spawnSync(process.execPath, into(path.join(import.meta.dirname, '../..')), { encoding: 'utf8' });
  assert.deepEqual([own.status, /Not into this checkout/.test(own.stderr)], [2, true]);
  assert.ok(!fs.existsSync(path.join(import.meta.dirname, '../app/answers-page.js')));
});

test('in the page: the time runs from the click until the page is drawn and nothing holds the window up', { timeout: 300000 }, async t => {
  const server = await servePages(), browser = await launchBrowser();
  t.after(async () => { await browser.close(); server.close(); });
  const [one, other] = allDesigns().map(d => d.id).filter(id => id !== 'bit');
  const app = await startPages({ browser, server, kept: { files: new Map(), store: { language: 'en' }, cast: ['bit', one, other] } }), settings = await app.openSettings();
  const line = async ok => { for (const end = Date.now() + 30000; Date.now() < end; await sleep(20)) { const e = app.logged.find(ok); if (e) return e; } throw new Error(`no such line: ${JSON.stringify(app.logged.slice(-4))}`); };
  await settings.evaluate(fs.readFileSync(path.join(LIVE, 'answers-page.js'), 'utf8'));
  const ready = await line(e => e.kind === 'ready');
  assert.deepEqual([ready.title, ready.ms > 0], [STRINGS.everyone, true]);
  const click = async id => { settings.send({ type: 'byHand', does: 'press', on: `roster:${id}` }); return line(e => e.kind === 'answered' && e.id === id); };
  const plain = await click(one);
  assert.ok(plain.drawn > 0 && plain.ms >= plain.drawn, JSON.stringify(plain));
  // Work that comes after the page is drawn, as pictures that are drawn once they come into view: a click would wait for it.
  await settings.evaluate(`addEventListener('click', () => setTimeout(() => { for (const end = performance.now() + 400; performance.now() < end;); }, 700)); 0`);
  const held = await click(other);
  assert.ok(held.ms >= 1100 && held.ms > held.drawn, JSON.stringify(held));
  // A click on Everyone gives it work for two seconds without a break, in which nothing else has a turn (live/opening.mjs).
  await settings.evaluate(`window.longest = 0; { let last = performance.now(); setInterval(() => { const now = performance.now(); longest = Math.max(longest, now - last); last = now; }, 10); } 0`);
  settings.send({ type: 'byHand', does: 'press', on: 'everyone' });
  const busy = await line(e => e.kind === 'busy');
  assert.ok(busy.to - busy.from >= 2000 && busy.now >= busy.to, JSON.stringify(busy));
  await settings.until('longest >= 2000', 'nothing else had a turn');
  // One on App settings is over when its page is there. All its times are on the page's clock.
  settings.send({ type: 'byHand', does: 'press', on: 'appentry' });
  const there = await line(e => e.kind === 'answered' && e.id === 'appentry');
  assert.ok(there.ms > 0 && there.until > busy.to && there.now >= there.until, JSON.stringify(there));
  assert.equal(await settings.evaluate(`document.querySelector('.page h1').textContent`), STRINGS['frame.settings']);
  assert.deepEqual(app.errors, []);
  await app.close();
});
