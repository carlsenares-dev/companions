// The built app as the live test runs it: started with a settings folder, a log and a command
// file of its own (desktop/README.md, Debug switches), so it never touches the settings of a copy
// someone uses.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { madeIn } from './cast.mjs';
import { Log } from './log.mjs';
import { bytesOf } from './places.mjs';
import { kindsOf, processesOf, readingOf, webViewsNow } from './processes.mjs';
import { reportsAbout } from './reports.mjs';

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

function jsonFilesIn(folder) {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder).filter(name => name.endsWith('.json')).flatMap(name => {
    try { return [{ id: name.slice(0, -'.json'.length), text: fs.readFileSync(path.join(folder, name), 'utf8') }]; }
    catch (e) { if (e.code !== 'ENOENT') throw e; return []; }   // (the app can delete it after the directory was read)
  });
}
function block(folder, pid, on) {
  if (on) fs.mkdirSync(folder, { recursive: true });
  for (let n = 1; n <= 100; n++) {
    const file = path.join(folder, `.companions-${pid}-${n}.tmp`);
    if (on) fs.writeFileSync(file, '', { flag: 'wx' }); else fs.unlinkSync(file);
  }
}

// `settings`: what its settings.json holds at the start (none: a first start). `made`: companions somebody made that are
// there at the start ([{ id, file }]). `env`: more switches.
// `switchesPower`: what COMPANIONS_DEBUG_POWER pretends comes from a file then, 'mains' at first, and the app's power(word) changes it while it runs.
// `start`: 2 for the second start in the same folder, with what the first one left there; each has a log
// and commands of its own.
export function startApp({ program, folder, settings = null, made = [], env = {}, flags = 'log,awake', switchesPower = false, start = 1 }) {
  const own = name => path.join(folder, start > 1 ? name.replace(/(?=\.|$)/, `-${start}`) : name);
  const config = path.join(folder, 'settings'), logFile = own('app.log'), commands = own('commands'), pretended = own('power.txt'), power = word => fs.writeFileSync(pretended, word);
  fs.mkdirSync(config, { recursive: true });
  if (switchesPower) power('mains');
  if (settings) fs.writeFileSync(path.join(config, 'settings.json'), JSON.stringify({ version: 1, values: settings }));
  if (made.length) fs.mkdirSync(path.join(config, 'made'), { recursive: true });
  for (const { id, file } of made) fs.copyFileSync(file, path.join(config, 'made', `${id}.json`));
  fs.writeFileSync(commands, '');
  const before = webViewsNow(), started = Date.now();
  const output = fs.openSync(own('output.txt'), 'w');
  const child = spawn(program, [], { stdio: ['ignore', output, output],
    env: { ...process.env, COMPANIONS_DEBUG: flags, COMPANIONS_DEBUG_LOG: logFile, COMPANIONS_DEBUG_CONFIG: config,
      COMPANIONS_DEBUG_DO: commands, COMPANIONS_DEBUG_AX_SETTINGS: '0', COMPANIONS_DEBUG_POWER: switchesPower ? pretended : 'mains',
      ...(!process.env.CI && { COMPANIONS_DEBUG_SOURCE: '0' }), ...env } });   // (no browser on a computer in use)
  fs.closeSync(output);
  // However this process ends, the app ends with it. (Only when it is killed outright does the app stay behind.)
  const along = () => child.kill('SIGKILL');
  process.prependOnceListener('exit', along);
  child.on('exit', () => process.off('exit', along));
  const app = { child, log: new Log(logFile), config, folder, exit: null, power,
    // Several at once are done one right after the other.
    command: (...what) => fs.appendFileSync(commands, what.map(one => JSON.stringify(one) + '\n').join('')),
    settings: () => JSON.parse(fs.readFileSync(path.join(config, 'settings.json'), 'utf8')).values,
    // The companions somebody made whose files are there (cast.mjs).
    made: () => madeIn(path.join(config, 'made')),
    keptFiles: () => jsonFilesIn(path.join(config, 'made')),
    // The file of one of them, to the byte (places.mjs). Null when it has none.
    text: id => bytesOf(path.join(config, 'made', `${id}.json`)),
    // What is colored but not used yet: its draft files.
    drafts: () => jsonFilesIn(path.join(config, 'made', 'drafts')),
    // Until it's taken back the app can save no companion, or nothing that is colored but not used yet: something is where
    // it writes their files first (temporary_files in src-tauri/src/settings.rs).
    refuseCompanions: on => block(path.join(config, 'made'), child.pid, on),
    refuseDrafts: on => block(path.join(config, 'made', 'drafts'), child.pid, on),
    // Its processes with those of its web views (processes.mjs), and the processor time all of them have used.
    pid: child.pid,
    // What the system noted since then about a crash or a hang of it: the reports' names.
    reports: () => reportsAbout(program, started),
    processes: options => processesOf(child.pid, { before, ...options }),
    // What it has used so far and the memory it has now, with the compositor and the whole computer at the same moment.
    reading: how => readingOf(child.pid, how),
    kinds: () => kindsOf(child.pid),
    cpuSeconds: () => app.processes().reduce((sum, p) => sum + p.seconds, 0),
    async end() {
      if (app.exit) return;
      child.kill('SIGKILL');
      await new Promise(resolve => { child.once('exit', resolve); setTimeout(resolve, 5000); });
    } };
  child.on('error', e => { app.exit = { code: null, why: e.message }; });
  child.on('exit', (code, signal) => { app.exit ??= { code, why: signal ? `signal ${signal}` : `exit code ${code}` }; });
  return app;
}
