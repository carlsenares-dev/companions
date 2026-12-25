// Modules as they were at an earlier commit, with all they import, for tests of what an app from before does with today's
// files. Resolves to { load(path), close() }, or to null where that commit isn't in the history (a copy without it).
//
//   const app = await earlierApp('0123abcd', ['engine/made-file.js']);
//   if (!app) return t.skip('that version isn’t here');
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../../', import.meta.url));
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const IMPORTS = /(?:^\s*import\s*(?:[^;'"]*?\bfrom\s*)?|\bexport\s+[^;'"]*?\bfrom\s*|\bimport\s*\(\s*)['"](\.[^'"]+)['"]/gm;

export async function earlierApp(commit, paths) {
  try { git('cat-file', '-e', `${commit}^{commit}`); } catch { return null; }
  const folder = await mkdtemp(join(tmpdir(), 'earlier-app-')), all = new Set(paths);
  const close = () => rm(folder, { recursive: true, force: true });
  try {
    await writeFile(join(folder, 'package.json'), '{"type":"module"}');
    for (const path of all) {                                  // (what they import is added while it goes through them)
      const text = git('show', `${commit}:${path}`), file = join(folder, path);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, text);
      for (const [, from] of text.matchAll(IMPORTS)) all.add(posix.join(posix.dirname(path), from));
    }
  } catch { await close(); throw new Error(`the modules of ${commit} can't be read`); }
  return { load: path => import(pathToFileURL(join(folder, path)).href), close };
}
