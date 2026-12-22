// reach-diff.mjs <ids>: measures the idle reach of these again and says what is different from the table
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
const table = new URL('../../engine/idle-reach-data.js', import.meta.url), before = readFileSync(table, 'utf8');
execFileSync('node', ['tools/idle-reach.mjs', '--only', process.argv[2]], { stdio: 'inherit' });
const after = readFileSync(table, 'utf8'), old = before.split('\n'), now = after.split('\n');
console.log(old.length, now.length, 'lines');
now.forEach((line, i) => { if (line !== old[i]) console.log('NOW', line.slice(0, 3000), '\nOLD', (old[i] || '').slice(0, 3000)); });
