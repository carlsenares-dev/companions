import { spawnSync } from 'node:child_process';

// Print a git patch for adding the picture in an empty directory. Numbered so it can be read even across log boundaries.
export function picture(cwd, name) {
  const r = spawnSync('git', ['diff', '--no-index', '--binary', '--', '/dev/null', name], { cwd, encoding: 'utf8', maxBuffer: 4000000 });
  if (r.status !== 1 || !r.stdout.startsWith('diff --git')) throw Error(name + ' ' + r.stderr);
  const rows = r.stdout.trimEnd().split('\n'), lines = [];
  if (rows.some(s => s.includes(':'))) throw Error('separator');
  for (let i = 0; i < rows.length; i += 28) lines.push('PNG ' + name + ' ' + String(i).padStart(6, '0') + ' ' + rows.slice(i, i + 28).join(':'));
  for (const line of [...lines, ...lines.reverse()]) console.log(line);
  console.log('picture', name, lines.length, 'parts');
}
