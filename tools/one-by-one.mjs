// Several of the tools in one go, "then" between them: node tools/one-by-one.mjs tools/a.mjs 1 then tools/b.mjs 2
import { spawnSync } from 'node:child_process';
const runs = [[]];
for (const word of process.argv.slice(2)) if (word === 'then') runs.push([]); else runs.at(-1).push(word);
for (const words of runs) { console.log(`== ${words.join(' ')}`); if (spawnSync(process.execPath, words, { stdio: 'inherit' }).status) process.exitCode = 1; }
