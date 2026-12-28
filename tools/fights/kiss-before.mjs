import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = 'engine/abilities/heartquake.js', current = readFileSync(file);
try {
  writeFileSync(file, readFileSync('tools/fights/heartquake-before.txt'));
  const r = spawnSync(process.execPath, ['--test', '--test-name-pattern=on a window the leap|breaking on|the point meets|the glass rolls|a seated cat|turning to run|putting an admirer|friendly knockback|beaten by an evil', 'tools/ultra-aphrodite.test.mjs'], { encoding: 'utf8' });
  console.log(r.stdout, r.stderr);
  if (!r.status) process.exitCode = 1;
} finally { writeFileSync(file, current); }
