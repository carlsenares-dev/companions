// The same fights by chance in four trees: is the one line in engine/fights.js that lets somebody ask for an attack felt in any of them?
//   as it is       this tree
//   twice          an untouched copy of it: has to give the same fights, or the comparison itself is worth nothing
//   without        a copy without that line: the question
//   changed        a copy in which two who eye each other stand one pixel further apart: has to give other fights, or nothing is compared
// A fight is the same when its whole line is: who, how it went, and where both were in every frame as one number (trace, count.mjs).
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, normalize } from 'node:path';

const LEFT = new Set(['.git', 'node_modules', 'gallery', 'desktop', 'site', 'archive']);     // (whole folders at the top, and only there: preview/gallery is needed)
const edited = (name, edit = text => text) => {
  const to = mkdtempSync(join(tmpdir(), `${name}-`));
  cpSync('.', to, { recursive: true, filter: from => !LEFT.has(normalize(from)) });
  const file = join(to, 'engine/fights.js'), text = readFileSync(file, 'utf8'), other = edit(text);
  if (edit(text) !== text) writeFileSync(file, other);
  return { name, cwd: to, touched: other !== text };
};
const without = text => {
  const lines = text.replace(', asked = D.asks?.(me);', ';').split('\n').filter(l => !l.startsWith('  // (Whoever shows one certain attack') && !l.startsWith('  if (asked) {'));
  if (lines.join('\n').includes('asks?.(me)') || text.split('\n').length - lines.length !== 2) throw new Error('The line is still there');
  return lines.join('\n');
};
const changed = text => {
  if (!text.includes('const MEASURE = 18;')) throw new Error('Nothing to change');
  return text.replace('const MEASURE = 18;', 'const MEASURE = 19;');
};
const trees = [{ name: 'as it is', cwd: '.' }, edited('twice'), edited('without', without), edited('changed', changed)];
if (trees[1].touched || !trees[2].touched || !trees[3].touched) throw new Error('The copies are not what they should be');

const fights = (cwd, args) => new Promise(done => {
  const run = spawn(process.execPath, ['tools/fights/count.mjs', ...args], { cwd });
  let out = '', wrong = '';
  run.stdout.on('data', d => { out += d; }); run.stderr.on('data', d => { wrong += d; });
  run.on('close', status => done({ status, wrong, lines: new Map(out.split('\n').filter(l => l.startsWith('@fight ')).map(l => { const { a, b, seed } = JSON.parse(l.slice(7)); return [`${a} ${b} ${seed}`, l]; })) }));
});
const total = { twice: 0, without: 0, changed: 0 };
let all = 0, broken = false, unnoticed = false;
for (const args of [['--chance', '80', '--each', '8', '--from', '0'], ['--skins', '1'], ['--equals', '2'], ['--streak', '60', '--friend']]) {
  const [here, ...others] = await Promise.all(trees.map(t => fights(t.cwd, args)));
  const n = here.lines.size;
  [here, ...others].forEach((r, i) => {
    if (!n || r.status !== here.status || r.lines.size !== n) { broken = true; console.log(`DID NOT RUN ${trees[i].name} ${args.join(' ')}: ended with ${r.status}, ${r.lines.size} fights of ${n}\n${r.wrong.slice(-800)}`); }
  });
  all += n;
  // (One pixel is only felt where two eye each other for a while: not by one who shoots from afar, nor where a big attack ends it at once. So it is
  // never all of them; but a kind of fight in which fewer than a fifth are other would say little about the line either.)
  if ([...here.lines].filter(([key, l]) => others[2].lines.get(key) !== l).length < n / 5) unnoticed = true;
  const said = others.map((r, i) => {
    const { name } = trees[i + 1], other = [...here.lines].filter(([key, l]) => r.lines.get(key) !== l);
    total[name] += other.length;
    if (name !== 'changed') for (const [key, l] of other.slice(0, 3)) console.log(`OTHER ${name} ${key}\n  ${l.slice(0, 300)}\n  ${r.lines.get(key)?.slice(0, 300)}`);
    return `${name} ${other.length} other`;
  });
  console.log(`${args.join(' ')}: ${n} fights; ${said.join(', ')}`);
}
console.log(`RESULT ${all} fights: ${total.twice} other in the untouched copy, ${total.without} other without the line, ${total.changed} other with the change`);
const believable = !broken && !unnoticed && all > 500 && total.twice === 0;
console.log(believable ? (total.without ? 'The line is felt.' : 'The line is not felt: every fight is the same without it.') : 'THIS COMPARISON SAYS NOTHING.');
process.exitCode = believable && !total.without ? 0 : 1;
