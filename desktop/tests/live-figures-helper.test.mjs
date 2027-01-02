// What the helper of the live test says of processes (live/windows.cs usage, live/windows.swift memory), asked of the system itself. It has to be compiled for
// that, so only on a computer that is lent out for tests. It opens no window.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { readingOf, readFootprints } from './live/processes.mjs';
import { lentOut } from './live/unattended.mjs';
import { openHelper } from './live/windows.mjs';

const only = system => !(lentOut() && process.platform === system) && `only on ${system}, on a computer for tests`;
async function helperFor(t) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-helper-test-')), helper = await openHelper(tmp);
  t.after(async () => { await helper.quit(); fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 }); });
  return { tmp, helper };
}

test('Windows: the whole computer has done at least what one of its programs did, also in pieces shorter than a tick of its clock', { skip: only('win32') }, async t => {
  const { helper } = await helperFor(t), of = (told, pid) => told.processes.find(p => p.ProcessId === pid);
  await helper.usage();
  const busy = spawn(process.execPath, ['-e', 'setInterval(() => { const end = performance.now() + 4; while (performance.now() < end); }, 8)'], { stdio: 'ignore' });
  t.after(() => busy.kill());
  await sleep(1000);
  const before = await helper.usage();
  await sleep(4000);
  const after = await helper.usage(), its = of(after, busy.pid).Cycles - of(before, busy.pid).Cycles, { hz } = await helper.rate(), seconds = (after.t - before.t) / 1000, cores = os.cpus().length;
  assert.ok(its > 0 && after.worked - before.worked >= its, `${after.worked - before.worked} of all, ${its} of one`);
  assert.ok((after.worked - before.worked) / hz / seconds <= 1.1 * cores, 'and no more than there are cores');
  assert.ok(Math.abs(after.all - before.all - cores * seconds) <= 0.1 * cores * seconds, `${after.all - before.all} s counted in ${seconds} s`);
  assert.ok(after.took < 500, `${after.took} ms`);
  const mine = of(after, helper.pid);
  assert.ok(mine.PrivateWorkingSet > 0 && mine.PrivateWorkingSet <= mine.WorkingSetSize, `${mine.PrivateWorkingSet} of ${mine.WorkingSetSize}`);
  // One that has ended takes nothing away again.
  busy.kill();
  await sleep(1000);
  assert.ok((await helper.usage()).worked >= after.worked);
});

test("macOS: a process' memory is what the system's own tool says", { skip: only('darwin') }, async t => {
  const { tmp, helper } = await helperFor(t), file = path.join(tmp, 'footprint.json'), none = 999999;
  const memory = await helper.memory([process.pid, none, helper.pid]);
  execFileSync('footprint', ['--json', file, '--noCategories', '--pid', String(process.pid), '--pid', String(helper.pid)], { stdio: 'ignore' });
  const told = readFootprints(JSON.parse(fs.readFileSync(file, 'utf8')));
  assert.deepEqual([...memory.keys()], [process.pid, helper.pid], 'nothing of one that is not there');
  for (const [pid, bytes] of memory) assert.ok(Math.abs(bytes - told.get(pid)) < 0.3 * told.get(pid), `${bytes}, ${told.get(pid)}`);
  const { app, machine, besides, took } = await readingOf(null, { helper });
  assert.deepEqual([app, besides, machine.idle <= machine.all, took < 500], [[], 0, true, true]);
});
