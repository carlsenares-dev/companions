// The built app as the live test runs it: started with a settings folder, a log and a command
// file of its own (desktop/README.md, Debug switches), so it never touches the settings of a copy
// someone uses.
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { madeIn } from './cast.mjs';
import { Log } from './log.mjs';

// The program to start: the one inside a macOS app bundle, or the given file. Throws for a copy that is
// Companions itself rather than one built for tests (tests/live/build.json): an installed one, or a
// bundle with its identifier, which would ask to be moved to Applications, and which a running installed
// copy would answer for.
export function programOf(app) {
  const file = path.resolve(app), bundle = file.match(/^.*?\.app(?=$|[\\/])/)?.[0];
  const instead = 'Test a copy built with --config tests/live/build.json (desktop/README.md, The live test).';
  if (!bundle) {
    if (fs.existsSync(path.join(path.dirname(file), 'uninstall.exe'))) throw new Error(`${file} is an installed copy. ${instead}`);
    return file;
  }
  const plist = fs.readFileSync(path.join(bundle, 'Contents/Info.plist'), 'utf8');
  const value = key => plist.match(new RegExp(`<key>${key}</key>\\s*<string>([^<]+)</string>`))?.[1];
  if (!value('CFBundleIdentifier')?.endsWith('.dev')) throw new Error(`${bundle} is built as Companions itself (${value('CFBundleIdentifier')}). ${instead}`);
  if (!value('CFBundleExecutable')) throw new Error(`${bundle} names no program in its Info.plist`);
  return path.join(bundle, 'Contents/MacOS', value('CFBundleExecutable'));
}

// `settings`: what its settings.json holds at the start (none: a first start). `made`: companions somebody made that are
// there at the start ([{ id, file }]). `env`: more switches.
// `start`: 2 for the second start in the same folder, with what the first one left there; each has a log
// and commands of its own.
export function startApp({ program, folder, settings = null, made = [], env = {}, flags = 'log,awake', start = 1 }) {
  const own = name => path.join(folder, start > 1 ? name.replace(/(?=\.|$)/, `-${start}`) : name);
  const config = path.join(folder, 'settings'), logFile = own('app.log'), commands = own('commands');
  fs.mkdirSync(config, { recursive: true });
  if (settings) fs.writeFileSync(path.join(config, 'settings.json'), JSON.stringify({ version: 1, values: settings }));
  if (made.length) fs.mkdirSync(path.join(config, 'made'), { recursive: true });
  for (const { id, file } of made) fs.copyFileSync(file, path.join(config, 'made', `${id}.json`));
  fs.writeFileSync(commands, '');
  const before = process.platform === 'darwin' ? new Set(webkit().map(p => p.pid)) : null;
  const output = fs.openSync(own('output.txt'), 'w');
  const child = spawn(program, [], { stdio: ['ignore', output, output],
    env: { ...process.env, COMPANIONS_DEBUG: flags, COMPANIONS_DEBUG_LOG: logFile, COMPANIONS_DEBUG_CONFIG: config,
      COMPANIONS_DEBUG_DO: commands, COMPANIONS_DEBUG_AX_SETTINGS: '0', COMPANIONS_DEBUG_POWER: 'mains', ...env } });
  fs.closeSync(output);
  const app = { child, log: new Log(logFile), config, folder, exit: null,
    // Several at once are done one right after the other.
    command: (...what) => fs.appendFileSync(commands, what.map(one => JSON.stringify(one) + '\n').join('')),
    settings: () => JSON.parse(fs.readFileSync(path.join(config, 'settings.json'), 'utf8')).values,
    // The companions somebody made whose files are there: [{ id, name, looks }, or { id, problem }].
    made: () => madeIn(path.join(config, 'made')),
    // Until it's taken back the app can save no companion: something is where it writes their files first (TEMPORARY
    // in src-tauri/src/made.rs).
    refuseCompanions(on) {
      const inTheWay = path.join(config, 'made', 'saving.tmp');
      if (on) fs.mkdirSync(inTheWay, { recursive: true }); else fs.rmdirSync(inTheWay);
    },
    cpuSeconds: () => cpuSeconds(child.pid, before),
    async end() {
      if (app.exit) return;
      child.kill('SIGKILL');
      await new Promise(resolve => { child.once('exit', resolve); setTimeout(resolve, 5000); });
    } };
  child.on('error', e => { app.exit = { code: null, why: e.message }; });
  child.on('exit', (code, signal) => { app.exit ??= { code, why: signal ? `signal ${signal}` : `exit code ${code}` }; });
  return app;
}

// ---------- the processor time it has used, with its web views ----------
// ps' [days-]hours:minutes:seconds as seconds.
export function seconds(time) {
  const [clock, days = 0] = time.split('-').reverse();
  return Number(days) * 86400 + clock.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
}
const ps = () => execFileSync('ps', ['-axo', 'pid=,time=,comm='], { encoding: 'utf8' }).split('\n')
  .map(line => line.trim().match(/^(\d+)\s+(\S+)\s+(.*)$/)).filter(Boolean).map(([, pid, time, name]) => ({ pid: Number(pid), seconds: seconds(time), name }));
const webkit = () => ps().filter(p => p.name.includes('com.apple.WebKit'));

// macOS starts a web view's processes on its own, not as the app's children: those that weren't
// there before it are counted as its. On Windows they are its descendants.
function cpuSeconds(pid, before) {
  if (process.platform === 'darwin') {
    return ps().filter(p => p.pid === pid || (p.name.includes('com.apple.WebKit') && !before.has(p.pid))).reduce((sum, p) => sum + p.seconds, 0);
  }
  const list = JSON.parse(execFileSync('powershell.exe', ['-NoProfile', '-Command',
    'Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId, KernelModeTime, UserModeTime | ConvertTo-Json -Compress'],
  { encoding: 'utf8', maxBuffer: 1 << 26 }));
  const family = new Set([pid]);
  for (let grown = true; grown;) {
    grown = false;
    for (const p of list) if (family.has(p.ParentProcessId) && !family.has(p.ProcessId)) { family.add(p.ProcessId); grown = true; }
  }
  return list.filter(p => family.has(p.ProcessId)).reduce((sum, p) => sum + (Number(p.KernelModeTime) + Number(p.UserModeTime)) / 1e7, 0);
}
