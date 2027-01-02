// What the system itself noted about a program that crashed or hung: the reports it writes about that, by their files' names.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// macOS: "Name-2030-01-01-120000.ips", "Name_2030-01-01-120000_Mac.hang". Windows: a folder for each,
// "AppHang_name.exe_<more>", waiting to be sent or not.
function foldersOf({ system, env, home }) {
  if (system === 'darwin') return [path.join(home, 'Library/Logs/DiagnosticReports'), '/Library/Logs/DiagnosticReports'];
  return [env.ProgramData, env.LOCALAPPDATA].filter(Boolean).flatMap(base => ['ReportArchive', 'ReportQueue'].map(kind => path.join(base, 'Microsoft', 'Windows', 'WER', kind)));
}

// Those about `program` (its file) that were written after `since` (ms since 1970): where they are. A folder that can't be read has none.
export function reportFiles(program, since, { system = process.platform, env = process.env, home = os.homedir(), folders = foldersOf({ system, env, home }) } = {}) {
  const name = path.basename(program).toLowerCase();
  const about = file => (system === 'darwin' ? file.startsWith(`${name}-`) || file.startsWith(`${name}_`) : /^[a-z]+_/.test(file) && file.slice(file.indexOf('_') + 1).startsWith(name));
  return folders.flatMap(folder => {
    try {
      return fs.readdirSync(folder).filter(file => about(file.toLowerCase())).map(file => path.join(folder, file)).filter(file => (fs.statSync(file, { throwIfNoEntry: false })?.mtimeMs ?? 0) >= since);
    } catch { return []; }
  });
}
// The same by their names.
export const reportsAbout = (...asked) => reportFiles(...asked).map(file => path.basename(file));
