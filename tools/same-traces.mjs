// The same fights by chance with and without the one line in engine/fights.js that lets somebody ask for an attack: is anything else in them different?
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
const other = mkdtempSync(join(tmpdir(), 'without-'));
cpSync('.', other, { recursive: true, filter: from => !['node_modules', '.git', 'gallery', 'desktop'].includes(basename(from)) });
const file = join(other, 'engine/fights.js'), text = readFileSync(file, 'utf8');
const without = text.replace(', asked = D.asks?.(me);', ';').split('\n').filter(l => !l.startsWith('  // (Whoever shows one certain attack') && !l.startsWith('  if (asked) {')).join('\n');
if (without.includes('asks?.(me)') || text.split('\n').length - without.split('\n').length !== 2) throw new Error('The line is still there');
writeFileSync(file, without);
let bad = 0, all = 0;
for (const args of [['--chance', '80', '--each', '8', '--from', '0'], ['--skins', '1'], ['--equals', '2']]) {
  const [a, b] = ['.', other].map(cwd => {
    const { stdout, stderr, status } = spawnSync(process.execPath, ['tools/fights/count.mjs', ...args], { cwd, encoding: 'utf8', maxBuffer: 1 << 28 });
    if (status) console.log(`${cwd}: ${status}\n${stderr.slice(-1500)}`);
    return stdout.split('\n').filter(l => l.startsWith('@fight'));
  });
  a.forEach((l, i) => { all++; if (l !== b[i]) { bad++; if (bad < 4) console.log(l, '\n', b[i]); } });
  console.log(args.join(' '), `${a.length} fights, ${b.length} without; first: ${a[0]?.slice(0, 400)}`);
}
console.log(`${all} fights compared, ${bad} different`);
process.exitCode = bad || !all ? 1 : 0;
