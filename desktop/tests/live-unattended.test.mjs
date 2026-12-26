// What a run that nobody watches owes the computer it is on (live/unattended.mjs, live/app.mjs), without the app: a program
// that only stays is started in its place. No window opens.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { takenIn } from './live/unattended.mjs';

const scratch = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-unattended-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };

test('a folder is taken while anything is in it, a hidden file aside, or when it can not be read; and it has to be there', t => {
  const dir = path.join(scratch(t), 'needs'), file = path.join(dir, 'someone');
  assert.throws(() => takenIn(dir), /there is no such folder/);
  fs.mkdirSync(dir);
  const taken = takenIn(dir);
  assert.equal(taken(), false);
  fs.writeFileSync(path.join(dir, '.hidden'), ''); assert.equal(taken(), false);
  fs.writeFileSync(file, ''); assert.equal(taken(), true);
  assert.throws(() => takenIn(file), /there is no such folder/);
  fs.rmSync(file); assert.equal(taken(), false);
  fs.rmSync(dir, { recursive: true }); assert.equal(taken(), true);
});

// (Windows ends a process without asking it.)
test('nothing of a run stays behind, whether it is stopped or fails', { skip: process.platform === 'win32', timeout: 60000 }, async t => {
  const dir = scratch(t), url = name => pathToFileURL(path.join(import.meta.dirname, 'live', name)).href;
  // Node itself in the app's place, with something that keeps it there.
  const stays = path.join(dir, 'stays.cjs'), script = path.join(dir, 'run.mjs');
  fs.writeFileSync(stays, 'setInterval(() => {}, 1000);');
  fs.writeFileSync(script, `import { begin } from ${JSON.stringify(url('unattended.mjs'))};
import { startApp } from ${JSON.stringify(url('app.mjs'))};
const { program, tmp } = begin({ name: 'companions-test', usage: '', takes: { fails: 'flag' }, does: () => '' });
const app = startApp({ program, folder: tmp, env: { NODE_OPTIONS: ${JSON.stringify(`--require ${JSON.stringify(stays)}`)} } });
console.log(JSON.stringify({ app: app.pid, tmp }));
setInterval(() => {}, 1000);
if (process.argv.includes('--fails')) setTimeout(() => { throw new Error('made up'); }, 200);`);
  const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };
  const caffeinated = async pid => {
    if (process.platform !== 'darwin') return false;
    const ps = spawn('ps', ['-axo', 'command='], { stdio: ['ignore', 'pipe', 'ignore'] });
    let all = '';
    for await (const part of ps.stdout) all += part;
    return all.split('\n').includes(`caffeinate -d -i -w ${pid}`);
  };
  for (const [how, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129], ['--fails', 1]]) {
    const run = spawn(process.execPath, [script, '--app', process.execPath, '--out', path.join(dir, 'out'), '--take-the-screen', ...(how === '--fails' ? [how] : [])], { stdio: ['ignore', 'pipe', 'ignore'] });
    const ended = new Promise(resolve => run.once('exit', (code, signal) => resolve(code ?? signal)));
    let said = '';
    for await (const part of run.stdout) if ((said += part).includes('\n')) break;
    const { app, tmp } = JSON.parse(said);
    try {
      assert.ok(alive(app) && fs.existsSync(tmp), how);
      if (process.platform === 'darwin') assert.ok(await caffeinated(run.pid), `${how}: caffeinate`);
      if (how.startsWith('SIG')) run.kill(how);
      assert.equal(await ended, code, how);
      for (const end = Date.now() + 10000; (alive(app) || await caffeinated(run.pid)) && Date.now() < end;) await sleep(100);
      assert.deepEqual([alive(app), await caffeinated(run.pid), fs.existsSync(tmp)], [false, false, false], how);
    } finally {
      for (const pid of [run.pid, app]) if (alive(pid)) process.kill(pid, 'SIGKILL');
    }
  }
});
