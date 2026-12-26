// What the web checks share (web/test/harness.mjs): the profiles that killed checks left behind.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm, utimes, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { clearProfiles } from '../web/test/harness.mjs';

test('only the profiles go whose check is gone, and that are older than an hour', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'companions-clear-'));
  try {
    const gone = spawnSync(process.execPath, ['-e', '']).pid, hours = n => new Date(Date.now() - n * 3600000);
    const make = async (name, age) => { await mkdir(join(folder, name, 'Default'), { recursive: true }); await utimes(join(folder, name), age, age); };
    await make(`companions-web-${gone}-aB3xYz`, hours(2));
    await make(`companions-web-${gone}-cD4xYz`, hours(0.5));
    await make(`companions-web-${process.pid}-eF5xYz`, hours(2));
    await make('companions-web-shots', hours(2));
    await make(`other-${gone}-aB3xYz`, hours(2));
    await writeFile(join(folder, `companions-web-${gone}-file`), ''); await utimes(join(folder, `companions-web-${gone}-file`), hours(2), hours(2));
    await clearProfiles(folder);
    assert.deepEqual((await readdir(folder)).sort(), [`companions-web-${gone}-cD4xYz`, `companions-web-${process.pid}-eF5xYz`, `companions-web-${gone}-file`, 'companions-web-shots', `other-${gone}-aB3xYz`].sort());
    await clearProfiles(join(folder, 'not there'));
  } finally { await rm(folder, { recursive: true, force: true }); }
});
