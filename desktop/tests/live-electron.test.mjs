// What an app made with Electron says about a screen reader (live/electron.mjs, kind electron in soak.yml): what is made of
// what was noted (live/electron-said.mjs), the names both sides use, and the job that fetches Electron and runs it.
//   node --test desktop/tests/live-electron.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { answer, broken, parts, report } from './live/electron-said.mjs';
import { readYaml } from './workflow-yaml.mjs';

const HERE = import.meta.dirname, text = file => fs.readFileSync(path.join(HERE, file), 'utf8');

// Ten seconds before, three parts of 60 s, ten seconds after. `yes(second)`: what Electron says then, `modes(second)`: what is on.
const BASIC = ['nativeAPIs', 'webContents'], ALL = [...BASIC, 'inlineTextBoxes', 'extendedProperties'];
function noted({ yes = () => false, modes = () => [], events = [], places = [0, 12, 0], front = true } = {}) {
  const at = second => 100000 + 1000 * second, said = [{ t: at(0), pid: 7, electron: '1.2.3', chromium: '4.5' }];
  for (let s = 0; s < 200; s++) said.push({ t: at(s) + 1, on: yes(s), modes: modes(s), front: true });
  for (const [s, event] of events) said.push({ t: at(s) + 2, event });
  const read = [{ t: at(9), trusted: true }, ...['off', 'on', 'again', 'end'].map((part, i) => ({ t: at(10 + 60 * i), part })), { t: at(10) + 300, window: true, front, places: places[0] }, { t: at(71), window: true, front, places: places[1] }, { t: at(130) + 30, window: true, front, places: places[2] }];
  // (The numbers come every ten seconds, from half a second after the start on: so one of them reaches over each change.)
  for (let s = 20.5; s < 190; s += 10) read.push({ t: at(s), numbers: { ms: 10000, page_reads: s > 71 && s < 131 ? 3 : 0 } });
  const all = { said: said.sort((a, b) => a.t - b.t), read: read.sort((a, b) => a.t - b.t), until: at(200) };
  return { ...all, parts: parts(all) };
}
const part = (got, name) => got.parts.find(p => p.name === name);

test('each part has what was said and found in it, with the time since it began', () => {
  const got = noted({ yes: s => s >= 73, modes: s => (s < 10 ? [] : s < 73 ? BASIC : ALL), events: [[74, true]] });
  assert.equal(broken(got), null);
  assert.deepEqual(got.parts.map(p => [p.name, p.seconds, p.on.length, p.on.filter(l => l.on).length]), [['before', 10, 10, 0], ['off', 60, 60, 0], ['on', 60, 60, 57], ['again', 60, 60, 60], ['after', 10, 10, 10]]);
  assert.deepEqual(part(got, 'on').modes, [{ after: 1, modes: BASIC }, { after: 3001, modes: ALL }]);
  assert.deepEqual(part(got, 'on').changes, [{ after: 4002, on: true }]);
  assert.deepEqual(got.parts.map(p => p.places), [undefined, 0, 12, 0, undefined]);
  // (Those that reach over a change are nobody's.)
  assert.deepEqual(got.parts.map(p => p.reads), [undefined, 0, 15, 0, undefined]);
  assert.equal(answer(got.parts), 'Electron said that a screen reader is there: first in the part "Pages on", after 3.0 s. It still said so at the end. It told of a change once.');
  const shown = report({ title: 'x', about: ['Electron 1.2.3'], all: got.parts, broke: null });
  assert.match(shown, /^\|  ?\| Nobody looks, 10 s \| Pages off, 60 s \| Pages on, 60 s \| Off again, 60 s \| Nobody looks any more, 10 s \|$/m);
  assert.match(shown, /^\| A screen reader is there \| no \(10 times\) \| no \(60 times\) \| \*\*yes\*\* \(57 of 60 times, first after 3\.0 s\) \| \*\*yes\*\* \(60 of 60 times\) \| \*\*yes\*\* \(10 of 10 times\) \|$/m);
  assert.match(shown, /^\| Told of a change \| – \| – \| yes after 4\.0 s \| – \| – \|$/m);
  assert.match(shown, /^\| Switched on in Chromium \| nothing \| nativeAPIs, webContents \| nativeAPIs, webContents; after 3\.0 s: nativeAPIs, webContents, inlineTextBoxes, extendedProperties \| /m);
  assert.match(shown, /^\| Places in its window \| – \| 0 \| 12 \| 0 \| – \|$/m);
  assert.match(shown, /^\| Reads of its page \| – \| 0 \| 15 \| 0 \| – \|$/m);
  assert.doesNotMatch(shown, /⚠️|❌/);
});

test('an app that never says yes, and one that says it with its pages off', () => {
  assert.equal(answer(noted().parts), 'Electron never said that a screen reader is there. It told of no change.');
  assert.match(answer(noted({ yes: s => s >= 12 }).parts), /first in the part "Pages off", after 2\.0 s\. It still said so at the end\. It told of no change\.$/);
  assert.match(answer(noted({ yes: s => s >= 80 && s < 150, events: [[80, true], [150, false]] }).parts), /At the end it no longer said so\. It told of a change 2 times\.$/);
});

test('without a page that was read there is no answer', () => {
  const why = more => broken(noted(more));
  assert.match(why({ places: [0, 0, 0] }), /nobody knows whether its page was read/);
  assert.match(why({ places: [2, 2, 2] }), /nobody knows/, 'the places the window has without its page');
  assert.match(why({ front: false }), /not in front in the part "Pages off"/);
  const got = noted(), again = all => broken({ ...all, parts: parts(all) });
  assert.match(again({ ...got, read: got.read.map(l => ('trusted' in l ? { ...l, trusted: false } : l)) }), /macOS does not let/);
  assert.match(again({ ...got, read: got.read.filter(l => l.part !== 'end') }), /the part "Off again" did not come to its end/);
  assert.match(again({ ...got, read: [] }), /the part "Nobody looks" did not come to its end/);
  assert.match(again({ ...got, said: got.said.filter(l => l.t < 250000) }), /said nothing in the part "Off again"|said nothing in the part "Nobody looks any more"/);
  assert.match(again({ ...got, said: [{ t: 1, broke: 'Error: x' }] }), /did not start: Error: x/);
  assert.match(again({ ...got, said: [] }), /never showed its window/);
  const shown = report({ title: 'x', about: [], all: noted({ places: [0, 0, 0] }).parts, broke: 'why' });
  assert.match(shown, /^❌ Nothing is measured: why$/m);
  assert.doesNotMatch(shown, /Electron never said/, 'the table stays, the answer doesn\'t');
  assert.doesNotThrow(() => report({ title: 'x', about: [], all: parts({ said: [], read: [], until: 5 }), broke: 'why' }));
});

test('a page that was read with its pages off is named', () => {
  const got = noted();
  got.read.find(l => l.numbers && l.t > 131000).numbers.page_reads = 1;
  const all = parts(got);
  assert.match(report({ title: 'x', about: [], all, broke: null }), /⚠️ Its page was read in "Pages off", where nothing should read it/);
});

test('the search for places is the one the run asks for, and says what is read here', () => {
  const run = text('live/electron.mjs'), rust = text('../src-tauri/src/system/tests.rs');
  const [, name] = /'system::tests::(\w+)'/.exec(run), body = rust.slice(rust.indexOf(`fn ${name}()`));
  assert.ok(rust.includes(`#[test]\n#[ignore]\nfn ${name}()`), name);
  for (const env of ['COMPANIONS_PAGES_OF', 'COMPANIONS_WATCH_SECONDS']) assert.ok(run.includes(env) && body.includes(env), env);
  assert.match(body, /\[\("off", &off\), \("on", &on\), \("again", &off\)\]/);
  for (const key of ['trusted', 'part', 'front', 'places', 'numbers']) assert.ok(body.includes(`"${key}": `), key);
  const app = text('live/electron/app.cjs');
  assert.ok(run.includes('COMPANIONS_ELECTRON_SAYS') && app.includes('process.env.COMPANIONS_ELECTRON_SAYS'));
});

// ---------- at GitHub ----------
const { on, jobs } = readYaml(text('../../.github/workflows/soak.yml')), job = jobs.electron, step = name => job.steps.find(s => s.name === name);
const bash = (script, env = {}, cwd = undefined) => spawnSync('bash', ['-e', '-o', 'pipefail', '-c', script], { encoding: 'utf8', cwd, env: { PATH: process.env.PATH, COMMIT: 'a'.repeat(40), RUNNER_TEMP: '/tmp/x y', RUNNER_OS: 'Windows', ...env } });

test('the job runs for its kind alone, in the public repository, on both systems or the one that is asked for', () => {
  assert.ok(on.workflow_dispatch.inputs.kind.options.includes('electron'));
  assert.equal(job.if, "inputs.kind == 'electron' && toJSON(github.event.repository.private) == 'false'");
  assert.equal(job.strategy.matrix.include, jobs.app.strategy.matrix.include);
  assert.ok(!('permissions' in job), 'it may only read');
  const checkout = job.steps.find(s => s.uses?.startsWith('actions/checkout@'));
  assert.deepEqual(checkout.with, { ref: '${{ inputs.commit || github.sha }}', 'persist-credentials': false });
  for (const s of job.steps.filter(s => s.uses)) assert.ok(jobs.app.steps.some(other => other.uses === s.uses) || jobs.rust.steps.some(other => other.uses === s.uses), s.uses);
});

test('only a whole commit is run', { skip: process.platform === 'win32' }, () => {
  assert.equal(bash(step('What to run').run).status, 0);
  for (const COMMIT of ['a'.repeat(39), 'main', '$(ls)', '']) assert.equal(bash(step('What to run').run, { COMMIT }).status, 2, COMMIT);
});

test('Electron is the one of the newest VS Code, and only the file its checksum names is unpacked', { skip: process.platform === 'win32' }, t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'electron-job-'));
  t.after(() => fs.rmSync(folder, { recursive: true }));
  const fetch = (system, { got = 'the file', listed = 'the file', list } = {}) => {
    const temp = fs.mkdtempSync(path.join(folder, 'run-')), name = `electron-v1.2.3-${system === 'macOS' ? 'darwin-arm64' : 'win32-x64'}.zip`;
    const sums = list ?? [`${'0'.repeat(64)} *chromedriver-v1.2.3-win32-x64.zip`, `${'0'.repeat(64)} *electron-v1.2.3-win32-x64-symbols.zip`, `${createHash('sha256').update(listed).digest('hex')} *${name}`, ''].join('\n');
    const answers = { 'https://update.code.visualstudio.com/api/update/win32-x64/stable/latest': JSON.stringify({ version: 'c'.repeat(40), productVersion: '9.8.7' }),
      [`https://raw.githubusercontent.com/microsoft/vscode/${'c'.repeat(40)}/build/checksums/electron.txt`]: sums, [`https://github.com/electron/electron/releases/download/v1.2.3/${name}`]: got };
    fs.writeFileSync(path.join(temp, 'answers.json'), JSON.stringify(answers));
    // (curl's last word is the address, and after -o the file.)
    const curl = `const a = process.argv.slice(1), all = JSON.parse(require('fs').readFileSync('${temp}/answers.json')), t = all[a.at(-1)]; if (t === undefined) { console.error('no ' + a.at(-1)); process.exit(22); } const o = a.indexOf('-o'); if (o < 0) process.stdout.write(t); else require('fs').writeFileSync(a[o + 1], t);`;
    const env = path.join(temp, 'env');
    fs.writeFileSync(env, '');
    // (Windows: the tar of the system, whatever else is called tar.)
    fs.mkdirSync(path.join(temp, 'windows/System32'), { recursive: true });
    fs.writeFileSync(path.join(temp, 'windows/System32/tar.exe'), '#!/bin/sh\necho "unpacked with tar.exe $*"\n', { mode: 0o755 });
    const { status, stdout, stderr } = bash(`curl() { node -e "$CURL" -- "$@"; }\nunzip() { echo "unpacked with unzip $*"; }\n${step('Electron, as VS Code has it').run}`, { CURL: curl, RUNNER_OS: system, RUNNER_TEMP: temp, GITHUB_ENV: env, SYSTEMROOT: path.join(temp, 'windows') }, folder);
    return { status, out: stdout.replaceAll(temp, 'TEMP'), stderr, env: fs.readFileSync(env, 'utf8') };
  };
  for (const [system, how] of [['macOS', 'unzip -q electron-v1.2.3-darwin-arm64.zip -d electron'], ['Windows', 'tar.exe -xf electron-v1.2.3-win32-x64.zip -C electron']]) {
    const { status, out, env, stderr } = fetch(system);
    assert.equal(status, 0, stderr);
    assert.equal(out, `unpacked with ${how}\n`);
    assert.equal(env, 'ABOUT=VS Code 9.8.7 has Electron v1.2.3\n');
  }
  const other = fetch('Windows', { got: 'another file' });
  assert.notEqual(other.status, 0);
  assert.doesNotMatch(other.out, /unpacked/);
  const none = fetch('Windows', { list: `${'0'.repeat(64)} *chromedriver-v1.2.3-win32-x64.zip\n` });
  assert.notEqual(none.status, 0);
  assert.doesNotMatch(none.out, /unpacked/);
});

test('the run gets the program that was unpacked, on each system', { skip: process.platform === 'win32' }, () => {
  const called = RUNNER_OS => bash(`node() { printf '%s|' "$@"; }\n${step('Ask it').run}`, { RUNNER_OS, ABOUT: 'VS Code 9.8.7 has Electron v1.2.3' }).stdout;
  assert.equal(called('macOS'), `desktop/tests/live/electron.mjs|--app|/tmp/x y/electron/Electron.app|--note|VS Code 9.8.7 has Electron v1.2.3. The commit ${'a'.repeat(40)}|--out|/tmp/x y/said|`);
  assert.equal(called('Windows'), `desktop/tests/live/electron.mjs|--app|/tmp/x y/electron/electron.exe|--note|VS Code 9.8.7 has Electron v1.2.3. The commit ${'a'.repeat(40)}|--out|/tmp/x y/said|`);
});
