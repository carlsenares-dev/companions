// Takes one thing out of Clawd's two big attacks at a time and runs the checks that are there for it. Each has to fail.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const ability = name => new URL(`../engine/abilities/${name}.js`, import.meta.url);
const states = [
  ['no flash where a little one hits', 'ultra-clawd', 'every hit of a little one', 'ultracode', [['for (const one of hold) if (one.from && mine(one)) for (const { at', 'for (const one of []) for (const { at']]],
  ['the one hit is not pale', 'ultra-clawd', 'every hit of a little one', 'ultracode', [['if (now - one.shone > AGAIN) one.shone = now;', '']]],
  ['flashes go on where one was that is called away', 'ultra-clawd', 'the crew and its flashes stop', 'ultracode', [['if (one.from && mine(one)) for (const { at', 'if (one.from) for (const { at']]],
  ['the duel pushes Clawd about up there', 'clawd-duels', 'never pushed', 'ultracode', [['    strike.claim?.(me);', '    //']]],
  ['a leap out over the top of the screen', 'clawd-getaway', 'stays clear', 'ultraparts', [['low: foe.y < 0.55 * base', 'low: false']]],
  ['Clawd hovers in the way out', 'clawd-getaway', 'stays clear', 'ultracode', [['slips && foe.y < base ? ', 'false ? ']]],
];
for (const [title, test, only, name, edits] of states) {
  const file = ability(name), whole = readFileSync(file, 'utf8');
  let text = whole;
  for (const [from, to] of edits) { if (text.split(from).length !== 2) throw new Error(`not there once: ${from}`); text = text.replace(from, () => to); }
  writeFileSync(file, text);
  console.log(`STATE ${title}`);
  spawnSync(process.execPath, ['--test', '--test-name-pattern', only, `tools/${test}.test.mjs`], { stdio: 'inherit' });
  writeFileSync(file, whole);
}
