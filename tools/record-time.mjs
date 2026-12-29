// Run from the current checkout with EARLIER set to the revision to compare.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { earlier } from './recording.mjs';

const tmp = mkdtempSync(join(tmpdir(), 'action-time-'));
try {
  assert.ok(process.env.EARLIER, 'Set EARLIER to the revision to compare');
  await earlier(process.env.EARLIER, tmp);
  function time(which, cwd) {
    const start = process.hrtime.bigint();
    const trace = execFileSync(process.execPath, ['tools/hour.mjs', '--trace'], { cwd, encoding: 'utf8' }).trim();
    console.log(which, Number(process.hrtime.bigint() - start) / 1e9, 'seconds', trace);
    return trace;
  }
  const before = time('Before', tmp), after = time('After', new URL('../', import.meta.url));
  assert.equal(after, before);
} finally { rmSync(tmp, { recursive: true, force: true }); }
