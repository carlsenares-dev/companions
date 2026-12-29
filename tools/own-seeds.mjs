// A test file by chance with more of it: how many seeds, then the file, then the names of the tests, if not all.
import { spawnSync } from 'node:child_process';
const [seeds, file, names] = process.argv.slice(2);
const { stdout } = spawnSync(process.execPath, ['--test', ...(names ? [`--test-name-pattern=${names}`] : []), file], { encoding: 'utf8', timeout: 1500000, maxBuffer: 1 << 28, env: { ...process.env, SEEDS: seeds } });
const lines = stdout.split('\n');
console.log(`@seeds ${seeds} ${file} ${lines.filter(line => /^ℹ (pass|fail|duration)/.test(line)).join(' ')}`);
for (const line of lines) if (/^✖|Error|: they come|seed \d/.test(line)) console.log('@seeds', line.slice(0, 400));
