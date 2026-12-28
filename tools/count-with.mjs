// How often a player skin wins with each thing it can have with it in a duel, one after the other, and with whatever it draws.
//   node tools/count-with.mjs <drawn, none, armor, quick, high, unseen or charm, comma separated> <how many times> <minutes each> [from which number on]
import { spawnSync } from 'node:child_process';
const [which, times, minutes, from = '0'] = process.argv.slice(2);
for (const one of which.split(',')) {
  const more = one === 'drawn' ? [] : ['--extra', one], { stdout, stderr } = spawnSync(process.execPath, ['tools/fights/count.mjs', '--skins', times, '--minutes', minutes, '--from', from, ...more], { encoding: 'utf8', maxBuffer: 1 << 28 });
  console.log(`== ${one}`);
  console.log(stdout.split('\n').filter(l => !l.startsWith('@fight')).join('\n'), stderr.slice(0, 2000));
}
