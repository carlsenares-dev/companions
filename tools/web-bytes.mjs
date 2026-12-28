// How large the website's files are, and which of them have what the player skins fight with.
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';
import path from 'node:path';
spawnSync('npm', ['ci'], { cwd: 'web', stdio: 'ignore' });
const out = path.join(mkdtempSync(path.join(tmpdir(), 'web-')), 'companions.min.js'), run = spawnSync(process.execPath, ['web/build.mjs', '--out', out], { encoding: 'utf8' });
console.log(run.stdout, run.stderr);
const dir = path.dirname(out), all = readdirSync(dir, { recursive: true }).filter(f => f.endsWith('.js')).map(f => [f, readFileSync(path.join(dir, f))]);
for (const [f, c] of all) {
  const t = String(c), has = ['Comes down with the mace', 'Cushion box', 'label:"Giant"', 'Shoves it', 'label:"Fishing rod"'].filter(w => t.includes(w));
  if (has.length || f === 'companions.min.js') console.log(`FILE ${f}: ${c.length} bytes, ${gzipSync(c, { level: 9 }).length} gzip (${has.join(', ')})`);
}
