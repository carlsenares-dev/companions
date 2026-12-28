// Takes one thing out of Night Watch at a time and runs the checks that are there for it. Each has to fail.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const file = new URL('../engine/abilities/owlfall.js', import.meta.url), whole = readFileSync(file, 'utf8');
const states = [
  ['the owl leans over the way out at the edge', 'beside the edge', [['      else if (empty) b.bank *= 1 - sweep(t, CATCH - 500, CATCH - SILL_DIVE);\n', '']]],
  ['no fall after a rescue', 'comes down from the shield', [['if (refused) {', 'if (false) {']]],
  ['the tick after a rescue', 'ticks nothing off|a refused blow|the shield turns', [['      if (spared) return t > last + 1250 && !all.some(p => p.falling);\n', '']]],
  ['over before Aphrodite has landed', 'ticks nothing off', [[' && !all.some(p => p.falling)', '']]],
  ['the owl hangs still above a window', 'never hangs still', [['start.y - above * b.u', 'start.y - (1 - down) * 12 * b.u'], ['stroke - 0.62', '-0.62']]],
];
for (const [title, only, edits] of states) {
  let text = whole;
  for (const [from, to] of edits) { if (text.split(from).length !== 2) throw new Error(`not there once: ${from}`); text = text.replace(from, () => to); }
  writeFileSync(file, text);
  console.log(`STATE ${title}`);
  spawnSync(process.execPath, ['--test', '--test-name-pattern', only, 'tools/ultra-athena.test.mjs'], { stdio: 'inherit' });
}
writeFileSync(file, whole);
