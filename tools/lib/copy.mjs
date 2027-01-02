// A copy of a folder for a test to change. On a Mac its files share their space with ours until the test writes them (node:fs asks for
// that too with COPYFILE_FICLONE, but there it copies everything all the same), so it costs next to nothing, in time as well.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';

// left(name): what stays behind, in the folder itself and in the ones right inside it.
export function copyFolder(from, to, left = () => false) {
  if (process.platform !== 'darwin') {
    cpSync(from, to, { recursive: true, filter: file => { const way = path.relative(from, file).split(path.sep); return way.length > 2 || !left(way.at(-1)); } });
    return;
  }
  const into = (dir, at, deeper) => {
    mkdirSync(at, { recursive: true });
    const entries = readdirSync(dir, { withFileTypes: true }).filter(({ name }) => !left(name)), folders = deeper ? entries.filter(entry => entry.isDirectory()) : [];
    const whole = entries.filter(entry => !folders.includes(entry)).map(({ name }) => path.join(dir, name));
    if (whole.length) execFileSync('/bin/cp', ['-c', '-R', ...whole, at]);
    for (const { name } of folders) into(path.join(dir, name), path.join(at, name), false);
  };
  into(from, to, true);
}
