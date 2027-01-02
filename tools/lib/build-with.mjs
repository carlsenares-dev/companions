// The real build of the website's script (web/build.mjs) with companions made up for a test, in a copy of the repository.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyFolder } from './copy.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// The website built from the repository with these companions besides ours: { parts: its folder, files, sources(file) }.
// change(tree) can change files of the copy before that. What a build that stops says is in its error (stderr).
export function buildWith(t, more, only, change = null) {
  // (Its real name: with the one macOS has for it the way from there to the copy would be another than on Linux.)
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), 'web-plays-'))), tree = path.join(folder, 'tree');
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  mkdirSync(path.join(tree, 'companions'), { recursive: true });
  for (const part of ['engine', 'runtime', 'ui', 'web']) copyFolder(path.join(ROOT, part), path.join(tree, part), name => ['node_modules', 'dist', 'demo', 'test'].includes(name));
  cpSync(path.join(ROOT, 'tools/licenses.mjs'), path.join(tree, 'tools/licenses.mjs'));
  for (const same of ['i18n', 'LICENSE', 'NOTICE.md', 'web/node_modules']) symlinkSync(path.join(ROOT, same), path.join(tree, same));
  const ours = readdirSync(path.join(ROOT, 'companions'), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name);
  for (const id of ours) symlinkSync(path.join(ROOT, 'companions', id), path.join(tree, 'companions', id));
  for (const design of more) { mkdirSync(path.join(tree, 'companions', design.id)); writeFileSync(path.join(tree, 'companions', design.id, 'design.json'), JSON.stringify(design)); }
  writeFileSync(path.join(tree, 'companions/index.json'), JSON.stringify([...ours, ...more.map(({ id }) => id)]));
  change?.(tree);
  execFileSync(process.execPath, ['web/build.mjs', '--only', only.join(), '--out', path.join(folder, 'c.js')], { cwd: tree, stdio: ['ignore', 'ignore', 'pipe'], encoding: 'utf8' });
  const parts = path.join(folder, 'companions'), files = readdirSync(parts).filter(name => name.endsWith('.js'));
  return { parts, files, fileOf: name => files.find(file => file.startsWith(name + '-')),
    sources: file => JSON.parse(readFileSync(path.join(file === 'c.js' ? folder : parts, file + '.map'), 'utf8')).sources.map(source => source.replace(/^(\.\.\/)+/, '')) };
}
