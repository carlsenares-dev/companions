// The website's script: its size in bytes.
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';
import { readFileSync } from 'node:fs';
test('size', () => {
  const got = spawnSync(process.execPath, ['web/build.mjs', '--out', '/tmp/bb-size/c.js'], { encoding: 'utf8' });
  console.log(`SIZE status ${got.status} ${got.stderr.trim()} | ${got.stdout.split('\n').slice(0, 3).join(' | ')}`);
  try { console.log(`SIZE bytes ${gzipSync(readFileSync('/tmp/bb-size/c.js'), { level: 9 }).length}`); } catch (error) { console.log(`SIZE ${error.message}`); }
});
