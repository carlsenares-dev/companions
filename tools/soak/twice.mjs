// The same gallery pictures drawn by two commits, byte by byte: node tools/soak/twice.mjs <commit> <companions|strips> <n> <of>
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '../..'), [base, what, n, of] = process.argv.slice(2), git = (...a) => execFileSync('git', ['-C', ROOT, ...a], { stdio: ['ignore', 'pipe', 'inherit'] });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'twice-')), trees = { before: path.join(tmp, 'before'), after: path.join(tmp, 'after') };
git('fetch', '-q', '--depth', '1', 'origin', base);
git('worktree', 'add', '--detach', '--force', trees.before, base); git('worktree', 'add', '--detach', '--force', trees.after, 'HEAD');
const line = 'const strips = [...STRIPS, motionStrip].filter(st => !st.own && ids.includes(st.id));';
for (const tree of Object.values(trees)) {
  const file = path.join(tree, 'preview/gallery/sheets.js'), text = fs.readFileSync(file, 'utf8');
  if (!text.includes(line)) throw new Error('sheets.js reads otherwise');
  fs.writeFileSync(file, text.replace(line, `const part = /^strips(\\d)of(\\d)$/.exec(ids[0]); const strips = [...STRIPS, motionStrip].filter((st, i) => !st.own && (part ? i % part[2] === part[1] - 1 : ids.includes(st.id))); if (part) ids = [];`));
}
const all = JSON.parse(fs.readFileSync(path.join(ROOT, 'companions/index.json'), 'utf8'));
const only = what === 'strips' ? `strips${n}of${of}` : [...(n === '1' ? ['everyone', 'parachutes', 'props', 'pests'] : []), ...all.filter((_, i) => i % of === n - 1)].join();
const draw = tree => new Promise(done => spawn(process.execPath, ['tools/gallery.mjs', '--only', only, '--out', path.join(tree, 'out')], { cwd: tree, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, GALLERY_TIMEOUT: '1600' } }).on('close', done));
const codes = await Promise.all(Object.values(trees).map(draw));
const pictures = tree => fs.readdirSync(path.join(tree, 'out'), { recursive: true }).filter(f => f.endsWith('.png')).sort();
const [a, b] = Object.values(trees).map(pictures), differ = [...new Set([...a, ...b])].filter(f => !a.includes(f) || !b.includes(f) || !fs.readFileSync(path.join(trees.before, 'out', f)).equals(fs.readFileSync(path.join(trees.after, 'out', f))));
console.log(`exit codes ${codes}; ${a.length} pictures before, ${b.length} now, ${differ.length} differ in any byte`); for (const f of differ) console.log('  differs  ' + f);
process.exitCode = codes.some(Boolean) || !a.length || differ.length ? 1 : 0;
