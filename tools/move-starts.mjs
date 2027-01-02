// Writes ui/menu/move-starts.js: how long after it was asked for the own thing of a move begins, in seconds, to the half, from tools/move-times.json. Only
// where that is late enough to be noticed: by the key of its Show me, and for a companion with which it is another time by its id and the key.
// The menu counts the time it shows a move for from there (ui/menu/tile-plays.js).
//   node tools/move-starts.mjs            writes it
//   node tools/move-starts.mjs --check    says whether it is as the table has it (exit code 1)
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const FILE = fileURLToPath(new URL('../ui/menu/move-starts.js', import.meta.url)), MANY = 5, OTHER = 1;      // (so many have it: then their usual time is written down once. And from how many seconds on one is another)
const half = seconds => Math.round(seconds * 2) / 2;

export function startsOf(times) {
  const by = new Map(), starts = {};
  for (const [id, moves] of Object.entries(times)) for (const [key, { from }] of Object.entries(moves)) by.set(key, [...by.get(key) ?? [], { id, from }]);
  for (const [key, all] of by) {
    const sorted = all.map(({ from }) => from).sort((a, b) => a - b), usual = all.length < MANY ? 0 : half(sorted[sorted.length >> 1]);
    if (usual) starts[key] = usual;
    for (const { id, from } of all) if (Math.abs(from - usual) >= OTHER) starts[`${id} ${key}`] = half(from);
  }
  return starts;
}
export const fileFor = starts => `// How long after it was asked for the own thing of a move begins, in seconds: by the key of its Show me, or by a companion's id and that key. None: at once.
// tools/move-starts.mjs writes this from tools/move-times.json.
export const STARTS = {
${Object.entries(starts).map(([name, seconds]) => `  '${name}': ${seconds},`).join('\n')}
};
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const text = fileFor(startsOf(JSON.parse(await readFile(new URL('./move-times.json', import.meta.url), 'utf8'))));
  if (!process.argv.includes('--check')) { await writeFile(FILE, text); console.log(`ui/menu/move-starts.js: ${text.length} bytes.`); }
  else if (await readFile(FILE, 'utf8').catch(() => null) !== text) { console.error('ui/menu/move-starts.js is not as tools/move-times.json has it: node tools/move-starts.mjs'); process.exit(1); }
  else console.log('ui/menu/move-starts.js is up to date.');
}
