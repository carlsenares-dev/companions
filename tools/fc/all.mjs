// What the fights do with one thing of them taken out: node tools/fc/all.mjs <lost | tests | drawn | desks>
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const ways = JSON.parse(readFileSync(new URL('ways.json', import.meta.url), 'utf8')), kept = Object.fromEntries(['fights.js', 'bodies.js'].map(f => [f, readFileSync(`engine/${f}`, 'utf8')]));
const back = () => { for (const [f, text] of Object.entries(kept)) writeFileSync(`engine/${f}`, text); };
const without = names => { back(); for (const name of names) { const [f, was, now] = ways[name], text = readFileSync(`engine/${f}`, 'utf8'); if (text.split(was).length !== 2) throw new Error(`${name}: not found once`); writeFileSync(`engine/${f}`, text.replace(was, () => now)); } };
const node = (line, only = null) => { const { stdout, stderr } = spawnSync('node', line.split(' '), { encoding: 'utf8', maxBuffer: 1 << 28 }), all = (stdout + stderr).split('\n'); console.log([...new Set(only ? all.filter(l => only.test(l)) : all)].map(l => l.slice(0, 400)).join('\n')); };
const test = (file, name) => { const { stdout } = spawnSync('node', ['--test', `--test-name-pattern=${name}`, file], { encoding: 'utf8', maxBuffer: 1 << 28 }); console.log([...new Set(stdout.split('\n').filter(l => /^(✖ [a-z]|✔|ℹ (pass|fail))|AssertionError|^  \w*Error/.test(l)))].map(l => l.slice(0, 700)).join('\n')); };
const TESTS = { twice: ['tools/fights-moves.test.mjs', 'missed twice'], narrow: ['tools/fights-apart.test.mjs', 'hardly room'], side: ['tools/fights-apart.test.mjs', 'at the side of the screen'], long: ['tools/own-plays-together-from-outside.test.mjs', 'a long attack somebody'] };
const groups = {
  lost() { for (const names of [[], ['bodies'], ['back'], ['cut'], ['bodies', 'back', 'cut', 'times', 'pace']]) { console.log(`== without ${names.join(', ') || 'nothing'}`); without(names); node('tools/soak/interrupt.mjs phoenix,mona-lisa --moves fight.duel --sample 5 --seed 4', /renamed|loses|findings|Error/); node('tools/soak/interrupt.mjs phoenix,bit,mona-lisa,artemis,cat --moves fight.duel --kinds renamed --times 6 --seed 4', /loses|findings|runs:|Error/); } },
  tests() { for (const [which, names] of [['side', []], ['side', ['side']], ['twice', []], ['twice', ['cut']], ['twice', ['never']], ['narrow', []], ['narrow', ['bodies']], ['narrow', ['half']], ['long', []], ['long', ['times']], ['long', ['first']], ['long', ['pace']]]) { console.log(`== ${which}, without ${names.join(', ') || 'nothing'}`); without(names); test(...TESTS[which]); } },
  drawn() { node('tools/fc/drawn.mjs'); },
  desks() { for (const d of ['tiny 25', 'narrow 40', 'narrows 25', 'corner 20', 'narrow 25 1 both', 'wide 40 1 far']) node(`tools/fc/small.mjs ${d}`); without(['bodies']); console.log('== without bodies'); for (const d of ['narrow 25', 'corner 15']) node(`tools/fc/small.mjs ${d}`); },
};
try { groups[process.argv[2]](); } finally { back(); }
