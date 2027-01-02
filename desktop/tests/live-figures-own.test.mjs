// What the command that measures the app's needs may end and delete on somebody's computer (live/figures-own.mjs, live/figures-play.mjs resultsIn()), and
// that it leaves everything else alone. Node itself runs in the app's place. No window opens, and all names and numbers here are made up.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { freshFolder } from '../../tools/lib/out-folder.mjs';
import { startApp } from './live/app.mjs';
import { clearUp, commitOf, deleteRun, endLeft, leftBehind, NOTE, ownRun, recordIn, TOOL } from './live/figures-own.mjs';
import { resultsIn } from './live/figures-play.mjs';
import { PLANS } from './live/figures-table.mjs';
import { instanceNow, instancesNow } from './live/processes.mjs';
import { openHelper } from './live/windows.mjs';

const scratch = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-own-test-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 })); return dir; };
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); }, read = file => fs.readFileSync(file, 'utf8');
// A link needs a right on Windows that not everybody has.
const canLink = process.platform !== 'win32';

// ---------- processes ----------
const APP = '/x/Companions.app/Contents/MacOS/companions', NODE = { pid: 5, started: 1000, name: '/x/node' }, OURS = { pid: 7, started: 50000, name: APP }, OTHER = { pid: 9, started: 90000, name: 'C:\\x\\companions.exe' };
const noted = ({ pid, started, name }) => ({ pid, started, program: name }), recorded = (by, app) => ({ tool: TOOL, run: 'made-up', by: by && noted(by), app: app && noted(app) }), EARLIER = { ...NODE, pid: 4 };

test('only the very test app that was left behind is ended', () => {
  const list = [NODE, OURS, OTHER], found = (by, app, instances = list) => leftBehind([recorded(by, app)], instances);
  assert.deepEqual(found(EARLIER, OURS), { busy: false, end: [OURS] });
  for (const [name, change] of Object.entries({ 'started a second before': { started: 49000 }, 'a moment after': { started: 50001 }, 'another number': { pid: 8 }, 'another file': { name: '/Applications/Companions.app/Contents/MacOS/companions' }, 'nobody knows when': { started: null } })) {
    assert.deepEqual(found(EARLIER, { ...OURS, ...change }).end, [], name);
  }
  assert.deepEqual(found(EARLIER, { ...OURS, started: null }, [NODE, { ...OURS, started: null }]).end, [], 'and the system does not say either');
  assert.deepEqual(found(EARLIER, NODE).end, [], 'another program');
  assert.deepEqual(found(EARLIER, { ...OTHER, name: 'c:\\X\\Companions.exe' }).end, [OTHER], 'Windows makes no difference between large and small letters');
  assert.deepEqual(found(EARLIER, { ...OURS, name: APP.toUpperCase() }).end, [], 'other systems do');
  assert.deepEqual(found(NODE, OURS), { busy: true, end: [] }, 'that run still goes on');
  assert.deepEqual(leftBehind([recorded(EARLIER, null), {}], list), { busy: false, end: [] });
});

test('right before it is ended the system is asked again whose number that is', async () => {
  const asked = async (...answers) => { const killed = []; return [await endLeft(OURS, { look: async () => (answers.length > 1 ? answers.shift() : answers[0]), kill: pid => killed.push(pid) }), killed]; };
  assert.deepEqual(await asked(OURS, OURS, null), [true, [7]]);
  assert.deepEqual(await asked({ ...OURS, started: 51000 }), [true, []], 'by now it belongs to somebody else');
  assert.deepEqual(await asked({ ...OURS, name: '/x/other/companions' }), [true, []]);
  assert.deepEqual(await asked(null), [true, []], 'it has gone by itself');
});

test('an earlier run is ended and deleted, and a folder that nothing proves to be one stays', async t => {
  const among = scratch(t), at = name => path.join(among, `${TOOL}-run-${name}`), told = [], killed = [], own = at('own'), theirs = path.join(among, 'theirs');
  const folder = (name, record) => { write(path.join(at(name), 'start-1/app.log'), 'x'); if (record) write(path.join(at(name), NOTE), typeof record === 'string' ? record : JSON.stringify({ ...record, run: path.basename(at(name)) })); };
  const play = (instances, look) => clearUp({ own, among, processes: () => instances, look, kill: pid => killed.push(pid), tell: text => told.push(text) }), there = () => fs.readdirSync(among).map(name => name.replace(`${TOOL}-run-`, '')).sort();
  fs.mkdirSync(own);
  folder('left', recorded(EARLIER, OURS));
  folder('none'); folder('half', '{"tool":"companions-'); folder('foreign', { tool: 'another', by: null, app: null });
  write(path.join(at('moved'), NOTE), JSON.stringify({ ...recorded(EARLIER, null), run: `${TOOL}-run-another` }));
  write(path.join(theirs, 'notes.txt'), 'mine');
  write(path.join(theirs, NOTE), JSON.stringify({ ...recorded(EARLIER, null), run: `${TOOL}-run-link` }));
  if (canLink) fs.symlinkSync(theirs, at('link'));
  const others = ['foreign', 'half', ...(canLink ? ['link'] : []), 'moved', 'none', 'own', 'theirs'];
  assert.deepEqual(await play([NODE, OURS], async () => (killed.length ? null : OURS)), { busy: false, others: 0 });
  assert.deepEqual([killed, there()], [[7], others]);
  assert.match(told.join(), /nothing proves/);
  assert.doesNotMatch(told.join(), /[\\/]/, 'and no folder is told with its path');
  assert.equal(read(path.join(theirs, 'notes.txt')), 'mine');
  // Somebody's own app is never ended. As long as it runs, what may be a record of it stays.
  folder('unclear', recorded(EARLIER, { pid: null, started: null, name: null })); folder('over', recorded(EARLIER, { ...OURS, pid: 77 }));
  assert.deepEqual(await play([NODE, OTHER], async () => OTHER), { busy: false, others: 1 });
  assert.deepEqual([killed, there()], [[7], [...others, 'unclear'].sort()]);
  assert.deepEqual(await play([NODE], async () => null), { busy: false, others: 0 });
  assert.deepEqual(there(), others);
  // While another run goes on nothing of it is touched.
  folder('goes-on', recorded(NODE, OURS));
  assert.deepEqual(await play([NODE, OURS], async () => OURS), { busy: true, others: 0 });
  assert.deepEqual([killed, there()], [[7], [...others, 'goes-on'].sort()]);
});

test('a run that has just begun, and one whose record does not say whose it is, are left alone', async t => {
  const among = scratch(t), at = name => path.join(among, `${TOOL}-run-${name}`), killed = [], there = () => fs.readdirSync(among).map(name => name.replace(`${TOOL}-run-`, '')).sort();
  const folder = (name, by, app = null) => write(path.join(at(name), NOTE), JSON.stringify({ ...recorded(EARLIER, app), by, run: path.basename(at(name)) }));
  folder('nobody', null, OURS); folder('unknown', { pid: null, started: null, program: null }, OURS); folder('half', { pid: 4, started: 1000 }, OURS);
  // While this one asks for the processes another begins.
  const processes = () => { folder('begins', noted({ ...NODE, pid: 6 })); return [NODE, OURS]; };
  assert.deepEqual(await clearUp({ own: at('own'), among, processes, look: async () => OURS, kill: pid => killed.push(pid) }), { busy: false, others: 1 });
  assert.deepEqual([killed, there()], [[], ['begins', 'half', 'nobody', 'unknown']]);
});

// (Of Linux this tool knows nothing.)
test('the record of a real process finds it again, and only that one', { skip: process.platform === 'linux', timeout: 45000 }, async t => {
  // What is started here ends before its folder goes: Windows deletes no program that runs, and one left running holds the whole test run.
  const begun = [];
  t.after(() => Promise.all(begun.map(one => one.exit ?? new Promise(gone => { one.child.once('exit', gone); one.child.kill('SIGKILL'); }))));
  const dir = scratch(t), among = path.join(dir, 'among'), tmp = path.join(among, `${TOOL}-run-real`), program = path.join(dir, canLink ? 'companions' : 'companions.exe');
  if (canLink) fs.symlinkSync(process.execPath, program); else fs.copyFileSync(process.execPath, program);
  fs.mkdirSync(tmp, { recursive: true });
  const run = ownRun({ startApp: ({ folder }) => { const child = spawn(program, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' }), one = { child, pid: child.pid, folder, exit: null }; child.on('exit', () => { one.exit = {}; }); begun.push(one); return one; } });
  run.begin(tmp, { pid: 1, started: 5, name: 'an earlier one' });
  const app = run.start({});
  assert.deepEqual(recordIn(tmp).app, { pid: null, started: null, program: null }, 'while it is started nobody knows which it is');
  await app.recorded;
  const record = recordIn(tmp), { app: one } = record, list = instancesNow();
  assert.deepEqual(list.find(p => p.pid === app.pid), { pid: one.pid, started: one.started, name: one.program });
  assert.ok(Math.abs(one.started - Date.now()) < 30000, `${one.started}`);
  // Another one from the same file, as somebody's own would be.
  const second = run.start({});
  await second.recorded;
  const theirs = instancesNow().filter(p => p.pid !== second.pid);
  write(path.join(tmp, NOTE), JSON.stringify({ ...record, app: { ...one, pid: second.pid, started: one.started - 1000 } }));
  const both = [...theirs.filter(p => p.pid === app.pid), await instanceNow(second.pid)];
  assert.equal((await clearUp({ own: 'another', among, processes: () => both })).others, 2);
  assert.ok(alive(app.pid) && alive(second.pid), 'nobody was started then');
  write(path.join(tmp, NOTE), JSON.stringify(record));
  assert.equal((await clearUp({ own: 'another', among, processes: () => list.filter(p => p.pid === app.pid) })).others, 0);
  await sleep(100);
  assert.deepEqual([app.exit !== null, alive(second.pid), fs.existsSync(tmp)], [true, true, false]);
});

// ---------- the app ----------
// The command as somebody types it, for a program that is only a text: were it started there would be an error.
const typed = (program, ...more) => { const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(import.meta.dirname, 'live/figures.mjs'), '--app', program, '--plan', 'check', '--out', path.join(path.dirname(program), 'out'), '--take-the-screen', ...more], { encoding: 'utf8' }); return { status, text: stdout + stderr }; };

test('an app that is not built for tests, or from a commit nobody knows, is not started', t => {
  const program = path.join(scratch(t), 'companions.exe'), built = path.join(path.dirname(program), 'built.json'), sha256 = '1b4f0e9851971998e732078544c96b36c3d01cedf7caa332359d6f1d83567014';   // (of "test1")
  write(program, 'made up');
  let said = typed(program, '--commit', 'abcdef1');
  assert.deepEqual([said.status, /is not built for tests/.test(said.text)], [2, true], said.text);
  write(program, 'made up io.github.ares-empire.companions.live-test.dev made up');
  write(built, JSON.stringify({ sha256, commit: 'abcdef1' }));
  said = typed(program);
  assert.deepEqual([said.status, /from which commit/.test(said.text)], [2, true], said.text);
  assert.doesNotMatch(said.text, /abcdef1/, 'what stands there is about another program');
  // What counts as a commit, and nothing else is passed on.
  assert.deepEqual([commitOf('abcdef1', null, sha256), commitOf(undefined, { sha256, commit: 'abcdef12' }, sha256), commitOf('abcdef1', { sha256, commit: 'abcdef12' }, sha256)], ['abcdef1', 'abcdef12', 'abcdef1']);
  for (const commit of [undefined, null, 'abcdef', 'ABCDEF1', 'the one of Jane', 'abcdef1\n/Users/jane', ['abcdef1'], 1234567]) assert.equal(commitOf(undefined, { sha256, commit }, sha256), null, String(commit));
});

test("the app's web views get a profile of the run's own, whatever this computer's variables say", { timeout: 30000 }, async t => {
  const dir = scratch(t), tmp = path.join(dir, `${TOOL}-run-1`), script = path.join(dir, 'says.cjs'), before = { ...process.env };
  // (Node in the app's place says what it was started with.)
  write(script, "console.log(JSON.stringify(Object.fromEntries(Object.entries(process.env).filter(([name]) => /^(WEBVIEW2_|COMPANIONS_DEBUG$|MADE_UP)/i.test(name))))); process.exit();");
  fs.mkdirSync(tmp);
  t.after(() => { for (const name of ['WEBVIEW2_USER_DATA_FOLDER', 'WebView2_Additional_Browser_Arguments']) delete process.env[name]; });
  Object.assign(process.env, { WEBVIEW2_USER_DATA_FOLDER: path.join(dir, 'theirs'), WebView2_Additional_Browser_Arguments: '--made-up' });
  const run = ownRun({ startApp: how => startApp({ program: process.execPath, ...how }), look: async () => null });
  run.begin(tmp);
  for (const start of [1, 2]) {
    const app = run.start({ flags: 'log', env: { NODE_OPTIONS: `--require ${JSON.stringify(script)}`, MADE_UP: '1' } });
    for (const end = Date.now() + 10000; !app.exit && Date.now() < end;) await sleep(20);
    assert.deepEqual(JSON.parse(read(path.join(tmp, `start-${start}/output.txt`))), { COMPANIONS_DEBUG: 'log', MADE_UP: '1', WEBVIEW2_USER_DATA_FOLDER: path.join(tmp, 'profile') });
  }
  assert.deepEqual(Object.keys(process.env).length, Object.keys(before).length + 2, 'and this program keeps its own');
});

// ---------- files ----------
test('what can not be deleted keeps its record, so that the next run finds it', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, t => {
  const folder = path.join(scratch(t), `${TOOL}-run-1`), held = path.join(folder, 'start-1/held');
  write(path.join(held, 'x'), ''); write(path.join(folder, 'start-2/app.log'), ''); write(path.join(folder, NOTE), JSON.stringify({ ...recorded(EARLIER, null), run: `${TOOL}-run-1` }));
  fs.chmodSync(held, 0o500);
  try {
    assert.equal(deleteRun(folder), false);
    assert.deepEqual([fs.readdirSync(folder).sort(), recordIn(folder)?.tool], [[NOTE, 'start-1'], TOOL]);
  } finally { fs.chmodSync(held, 0o700); }
  assert.equal(deleteRun(folder, { lives: true }), false);
  assert.deepEqual(fs.readdirSync(folder), [NOTE], 'nor while its app still lives');
  assert.equal(deleteRun(folder), true);
  assert.equal(fs.existsSync(folder), false);
});

test('in the folder for the results only its own files are written and deleted', t => {
  const plan = PLANS.first, dir = scratch(t), out = path.join(dir, 'figures'), theirs = path.join(dir, 'theirs.txt'), at = name => path.join(out, name), setup = { app: {}, rows: {}, screens: [], times: {}, cores: 8, memory: 16e9 };
  const turn = { block: 'A', place: 2, row: '5', attempt: 1 }, mine = ['A-notes.txt', 'A-1-Z.json.bak', 'A-7-Z.json', 'A-1-5.json', 'B-1-Z.json'];
  freshFolder(out, { keep: true });
  for (const name of [...mine, 'A-1-Z.json', 'A-2-5-again.json']) write(at(`turns/${name}`), 'x');
  const results = resultsIn(out, setup, plan);
  results.begin({ waited: 0, calm: true });
  assert.deepEqual(fs.readdirSync(at('turns')).sort(), [...mine].sort());
  write(theirs, 'mine');
  if (canLink) for (const name of ['turns/A-2-5.json.tmp', 'turns/A-3-20.json', 'turns/A-4-20.json.tmp']) fs.symlinkSync(theirs, at(name));
  results.note(turn);
  results.note({ ...turn, place: 3, row: '20' });
  assert.deepEqual([read(theirs), JSON.parse(read(at('turns/A-2-5.json')))], ['mine', turn]);
  assert.equal(fs.lstatSync(at('turns/A-3-20.json')).isSymbolicLink(), false);
});

test('"turns" that is a link to another folder is refused, and a mark that is a link is not written to', { skip: !canLink }, t => {
  const dir = scratch(t), out = path.join(dir, 'figures'), theirs = path.join(dir, 'theirs'), file = path.join(dir, 'mine.txt');
  write(path.join(theirs, 'A-1-Z.json'), 'mine'); write(file, 'mine');
  fs.mkdirSync(out);
  fs.symlinkSync(theirs, path.join(out, 'turns')); fs.symlinkSync(file, path.join(out, '.companions-output'));
  freshFolder(out, { keep: true });
  assert.throws(() => resultsIn(out, {}, PLANS.first), /"turns" in the folder for the results is a link/);
  assert.deepEqual([read(file), read(path.join(theirs, 'A-1-Z.json'))], ['mine', 'mine']);
});

// ---------- the end ----------
const until = async (is, ms = 10000) => { for (const end = Date.now() + ms; !is() && Date.now() < end;) await sleep(20); return is(); };

test('the helper that was asked to quit is gone afterwards, also one that does not answer', { timeout: 40000 }, async t => {
  const dir = scratch(t), script = path.join(dir, 'helper.cjs');
  for (const quits of ["console.log(JSON.stringify({ n })); setTimeout(() => process.exit(), 400);", 'setTimeout(() => process.exit(), 400);', '']) {
    write(script, `require('node:readline').createInterface({ input: process.stdin }).on('line', line => { const { n } = JSON.parse(line); ${quits} }); setInterval(() => {}, 1000);`);
    const helper = await openHelper(dir, { program: process.execPath, args: [script], quiet: true });
    t.after(() => { if (alive(helper.pid)) process.kill(helper.pid, 'SIGKILL'); });
    await helper.quit();
    assert.equal(alive(helper.pid), false, quits || 'it does nothing');
    await helper.quit();
  }
});

// (Windows ends a process without asking it.)
test('after Ctrl-C the app and the helper are ended, nothing is started any more, and the folder goes', { skip: process.platform === 'win32', timeout: 45000 }, async t => {
  const dir = scratch(t), url = (...name) => JSON.stringify(pathToFileURL(path.join(import.meta.dirname, 'live', ...name)).href), stays = path.join(dir, 'stays.cjs'), script = path.join(dir, 'run.mjs'), said = path.join(dir, 'said.txt');
  write(stays, 'setInterval(() => {}, 1000);');
  write(script, `import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { begin } from ${url('unattended.mjs')};
import { startApp } from ${url('app.mjs')};
import { ownRun } from ${url('figures-own.mjs')};
const own = ownRun({ startApp: how => startApp({ program, ...how }) }), say = text => fs.appendFileSync(${JSON.stringify(said)}, text + '\\n'), held = process.argv.includes('--held');
const { program, tmp } = begin({ name: ${JSON.stringify(TOOL)}, usage: '', takes: { held: 'flag' }, does: () => '', leave: own.leave, clear: own.clear });
own.begin(tmp, { pid: process.pid, started: 1, name: 'x' });
const how = { env: { NODE_OPTIONS: ${JSON.stringify(`--require ${JSON.stringify(stays)}`)} } }, app = own.start(how);
app.child.once('exit', () => { say('the app is gone'); try { own.start(how); say('another one'); } catch (e) { say(e.message); } });
own.helper({ quit: async () => { say('the helper is asked'); await sleep(400); say('the helper is gone'); } });
if (held) { fs.mkdirSync(path.join(tmp, 'start-1/held')); fs.writeFileSync(path.join(tmp, 'start-1/held/x'), ''); fs.chmodSync(path.join(tmp, 'start-1/held'), 0o500); }
await app.recorded;
console.log(JSON.stringify({ app: app.pid, tmp }));
setInterval(() => {}, 1000);`);
  for (const [how, signals, code] of [['', ['SIGINT'], 130], ['', ['SIGINT', 'SIGINT', 'SIGTERM'], 130], ['', ['SIGHUP'], 129], ...(process.getuid() === 0 ? [] : [['--held', ['SIGTERM'], 143]])]) {
    fs.rmSync(said, { force: true });
    const run = spawn(process.execPath, [script, '--app', process.execPath, '--out', path.join(dir, 'out'), '--take-the-screen', ...(how ? [how] : [])], { stdio: ['ignore', 'pipe', 'ignore'] }), what = `${how} ${signals}`;
    const ended = new Promise(resolve => run.once('exit', (code, signal) => resolve(code ?? signal)));
    let first = '';
    for await (const part of run.stdout) if ((first += part).includes('\n')) break;
    const { app, tmp } = JSON.parse(first), held = path.join(tmp, 'start-1/held');
    try {
      for (const signal of signals) { run.kill(signal); await sleep(60); }
      assert.equal(await ended, code, what);
      assert.deepEqual([read(said).trim().split('\n'), alive(app)], [['the app is gone', 'nothing is started any more, as this run is being ended', 'the helper is asked', 'the helper is gone'], false], what);
      assert.equal(fs.existsSync(tmp), how === '--held', what);
      if (how) assert.deepEqual([fs.readdirSync(tmp).sort(), recordIn(tmp).app.pid], [[NOTE, 'start-1'], process.platform === 'linux' ? null : app], 'its record stays with what could not be deleted');
    } finally {
      for (const pid of [run.pid, app]) if (alive(pid)) process.kill(pid, 'SIGKILL');
      if (fs.existsSync(held)) fs.chmodSync(held, 0o700);
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }
});

test('whatever hangs at the end, this process ends', async () => {
  const codes = [], run = ownRun({ startApp: () => null, exit: code => codes.push(code), within: 50 });
  run.helper({ quit: () => new Promise(() => {}) });
  run.leave(3); run.leave(4);
  assert.ok(run.isLeaving());
  await until(() => codes.length);
  assert.deepEqual(codes, [3], 'and by what came first');
});
