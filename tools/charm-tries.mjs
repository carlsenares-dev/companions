// How often a player skin with a charm wins, by who comes first once it has broken.
//   node tools/charm-tries.mjs <as-it-is, even, other or shaky> <how many times> <minutes>
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const [which, times, minutes] = process.argv.slice(2), file = 'engine/abilities/playercharm.js', text = readFileSync(file, 'utf8');
const ITS = 'f.next = Math.min(f.next, clockNow() + 200); D.calm = Math.min(D.calm, clockNow() + 200);', CALM = 'D.calm = Math.min(D.calm, clockNow() + 200);';
const OTHER = `f.next = Math.max(f.next, clockNow() + 1300); o.next = Math.min(o.next, clockNow() + 250); ${CALM}`;
const to = { 'as-it-is': ITS, even: CALM, other: OTHER, shaky: `${OTHER} f.open = clockNow() + 900;` }[which];
if (!to || text.split(ITS).length !== 2) throw new Error(`${which}: not to be found`);
writeFileSync(file, text.replace(ITS, () => to));
const { stdout, stderr } = spawnSync(process.execPath, ['tools/fights/count.mjs', '--skins', times, '--minutes', minutes, '--extra', 'charm'], { encoding: 'utf8', maxBuffer: 1 << 28 });
console.log(`== ${which}`);
console.log(stdout.split('\n').filter(l => !l.startsWith('@fight')).join('\n'), stderr.slice(0, 2000));
