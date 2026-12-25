// Runs a comparison with the other versions beside it, each made from its difference: node tools/fc/run.mjs <script> [arguments]
import { execFileSync } from 'node:child_process';
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const now = 'maker/carry-plays.js', of = v => `maker/carry-plays-${v}.js`, inside = '\nexport { companion, laidIn };\n';
for (const v of ['old', 'proto', 'tried']) { copyFileSync(now, of(v)); execFileSync('patch', ['-s', of(v), `tools/fc/${v}.patch`]); }
for (const [v, from] of [['xnew', now], ['xfirst', of('proto')], ['xtried', of('tried')]]) writeFileSync(of(v), readFileSync(from, 'utf8') + inside);
const swap = (from, to, ...reps) => writeFileSync(to, reps.reduce((text, [a, b]) => text.replaceAll(a, b), readFileSync(from, 'utf8')));
swap('tools/fc-hand.mjs', 'tools/fc-hand-tried.mjs', ['carry-plays-xnew.js', 'carry-plays-xtried.js']);
swap('tools/rv-rows.mjs', 'tools/rv-rows-tried.mjs', ["'../maker/carry-plays.js'", "'../maker/carry-plays-tried.js'"]);
swap('tools/carry-plays.test.mjs', 'tools/carry-plays-tried.test.mjs', ["'../maker/carry-plays.js'", "'../maker/carry-plays-tried.js'"]);
const [script, ...rest] = process.argv.slice(2);
process.argv.splice(1, process.argv.length, resolve(script), ...rest);
await import(pathToFileURL(resolve(script)));
