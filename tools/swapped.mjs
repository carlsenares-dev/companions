// Takes one thing out of Clawd's big attack at a time and runs the checks that are there for it. Each has to fail.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const ability = name => new URL(`../engine/abilities/${name}.js`, import.meta.url);
const states = [
  ['no sparks fly off a hit', 'ultra-clawd', 'every hit of a little one', 'ultracode', [['scatter(me, one.at.x, one.at.y - one.high / 2, S.stage.s, FLASH, 3, 34, 240);', '']]],
  ['pale for only 16 ms', 'ultra-clawd', 'every hit of a little one', 'ultracode', [['const PALE = 70,', 'const PALE = 16,']]],
  ['only the first of them goes pale', 'ultra-clawd', 'every hit of a little one', 'ultracode', [['tint: now - one.shone < PALE ||', 'tint: (one === S.hold[0] && now - one.shone < PALE) ||']]],
  ['Clawd goes to the middle at once', 'ultra-clawd', 'may get away and stays', 'ultracode', [['S.fullAt : S.standsAt - 900', 'S.fullAt : S.fullAt']]],
  ['no room for its arms', 'clawd-getaway', 'near a side', 'ultracode', [['(high ? 6 : 9) * big', '6 * big']]],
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
