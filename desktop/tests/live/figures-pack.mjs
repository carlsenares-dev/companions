// Puts what figures.mjs needs into one zip, for a computer without a checkout, a compiler or Node: the built test app, the helper compiled already,
// these scripts with what they read, and on Windows Node and figures.cmd. Nothing has to be installed there.
//
//   node desktop/tests/live/figures-pack.mjs --app <Companions.app | companions.exe> --commit <its digits> [--out <folder>] [--try]
//   node desktop/tests/live/figures-pack.mjs --build --try [--plans <names>]       on a machine at GitHub: builds the app of this checkout first
//
// It writes companions-figures.zip (on macOS companions-figures-macos.zip) into --out, or else into the repository, from where soak.yml's kind `tests` hands
// back what is new: `gh workflow run soak.yml -f kind=tests -f system=windows -f script="desktop/tests/live/figures-pack.mjs --build --try"`, and then
// `gh run download <run> -n written`.
//   --try    only there too: unpacks it into a new folder and plays `check` and then each of --plans from there (names with commas between them, `first`
//            without it), with turns of 20 s, as on somebody's own computer, and each once more, which has nothing left to do then. What came of it lies beside
//            the zip, in companions-figures-try. A plan for two screens gets a second display there, which only macOS has.
//            That shows that all of it works, and nothing about the app: such a machine is shared, and never calm
// Exit code 0 when it works, 1 when a number or the table is missing.
import { execFileSync, execSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { readOptions, refuse } from '../../../tools/soak/options.mjs';
import { programOf } from './app.mjs';
import { PLANS, wrongIn } from './figures-table.mjs';
import { openDisplays } from './other-displays.mjs';
import { lentOut, system } from './unattended.mjs';
import { compileHelper, HELPER } from './windows.mjs';

const ROOT = path.resolve(import.meta.dirname, '../../..'), DESKTOP = path.join(ROOT, 'desktop'), onWindows = system === 'Windows', MINUTE = 60000;
// What the scripts read, as it is in the repository.
const PARTS = ['LICENSE', 'NOTICE.md', 'companions', 'desktop/app', 'desktop/tests/live', 'engine', 'maker', 'runtime', 'tools', 'ui', 'web/test'];
const usage = 'node desktop/tests/live/figures-pack.mjs (--build | --app <the built app> --commit <its digits>) [--out <folder>] [--try [--plans <names>]]';
const options = readOptions(usage, { build: 'flag', app: 'path', commit: 'commit', out: 'path', try: 'flag', plans: 'list' }, process.argv.slice(2)), plans = options.plans ?? ['first'], onTwo = plans.some(name => PLANS[name]?.screens);
if (options.build && !lentOut()) refuse('--build installs a compiler, so only a machine at GitHub does it. Here, build the app as desktop/README.md says and name it with --app.', usage);
if (options.try && !lentOut()) refuse('--try starts the app again and again, so only a machine at GitHub does it. Here, unpack the zip and use what is in it.', usage);
if (!plans.every(name => PLANS[name])) refuse(`Which plans? Of ${Object.keys(PLANS).join(', ')}.`, usage);
if (onTwo && onWindows) refuse('A plan for two screens can be tried only on macOS: Windows has no second display there.', usage);
if (!options.build && !(options.app && options.commit)) refuse('Which app, and from which commit?', usage);
const out = path.resolve(options.out ?? ROOT), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-pack-'));
process.once('exit', () => { try { fs.rmSync(tmp, { recursive: true, force: true }); } catch { /* something still has it open */ } });
const powershell = (...args) => execFileSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...args], { stdio: 'inherit' }), quoted = text => `'${text.replaceAll("'", "''")}'`;

// As the live test's app is built (.github/workflows/test.yml).
function build() {
  const target = path.join(process.env.RUNNER_TEMP, 'target'), run = (command, cwd = ROOT) => execSync(command, { cwd, stdio: 'inherit', env: { ...process.env, CARGO_TARGET_DIR: target } });
  run('rustup toolchain install stable --profile minimal --no-self-update');
  run('rustup default stable');
  run('npm ci', DESKTOP);
  run(`npx tauri build ${onWindows ? '--no-bundle' : '--bundles app'} --config tests/live/build.json`, DESKTOP);
  return path.join(target, 'release', onWindows ? 'companions.exe' : 'bundle/macos/Companions.app');
}
function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  // (ditto keeps what a macOS app is signed with.)
  if (fs.statSync(from).isDirectory()) execFileSync('ditto', [from, to]); else fs.copyFileSync(from, to);
}

// ---------- the folder, and the zip of it ----------
function pack(app, commit) {
  const folder = path.join(tmp, 'folder'), name = onWindows ? 'companions.exe' : 'Companions.app', zip = path.join(out, `companions-figures${onWindows ? '' : '-macos'}.zip`);
  // (Only what git knows: nothing that lies about in a working copy.)
  for (const file of execFileSync('git', ['ls-files', '-z', '--', ...PARTS], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 }).split('\0').filter(Boolean)) copy(path.join(ROOT, file), path.join(folder, file));
  // (Without it Node would go by a package.json further up, in a folder that isn't ours.)
  fs.writeFileSync(path.join(folder, 'package.json'), '{ "private": true, "type": "module" }\n');
  copy(app, path.join(folder, name));
  const sha256 = createHash('sha256').update(fs.readFileSync(programOf(path.join(folder, name)))).digest('hex');
  fs.writeFileSync(path.join(folder, 'built.json'), `${JSON.stringify({ commit, sha256, system, arch: os.arch() })}\n`);
  compileHelper(path.join(folder, HELPER));
  if (onWindows) {
    copy(process.execPath, path.join(folder, 'node.exe'));
    fs.writeFileSync(path.join(folder, 'figures.cmd'), fs.readFileSync(path.join(import.meta.dirname, 'figures.cmd'), 'utf8').replaceAll(/\r?\n/g, '\r\n'));
  }
  fs.mkdirSync(out, { recursive: true });
  fs.rmSync(zip, { force: true });
  if (onWindows) powershell('-Command', `$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; [IO.Compression.ZipFile]::CreateFromDirectory(${quoted(folder)}, ${quoted(zip)})`);
  else execFileSync('ditto', ['-c', '-k', folder, zip]);
  console.log(`${path.basename(zip)}: ${(fs.statSync(zip).size / 1e6).toFixed(0)} MB, the app of commit ${commit}, SHA-256 ${sha256}`);
  return zip;
}

// ---------- a try out of the zip ----------
// (Without what says that this is a machine for tests: somebody's own computer doesn't say so either.)
const OWN = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^(CI|GITHUB_.*|RUNNER_.*|COMPANIONS_.*)$/i.test(name)));
async function tryIt(zip) {
  const folder = path.join(tmp, 'unpacked'), to = path.join(out, 'companions-figures-try');
  if (onWindows) {
    powershell('-File', path.join(import.meta.dirname, 'windows-screen.ps1'));
    powershell('-Command', `$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; Expand-Archive -LiteralPath ${quoted(zip)} -DestinationPath ${quoted(folder)}`);
  } else execFileSync('ditto', ['-x', '-k', zip, folder]);
  const run = (name, ...args) => {
    const [program, ...before] = onWindows ? ['cmd.exe', '/d', '/c', '.\\figures.cmd'] : [process.execPath, 'desktop/tests/live/figures.mjs', '--app', 'Companions.app', '--out', `figures-${args[0]}`, '--take-the-screen', '--plan'];
    console.log(`\n> ${args.join(' ')}`);
    const { status, signal, error, stdout, stderr } = spawnSync(program, [...before, ...args], { cwd: folder, env: OWN, encoding: 'utf8', timeout: 35 * MINUTE, windowsHide: true }), text = `${stdout ?? ''}${stderr ?? ''}`;
    console.log(text);
    fs.writeFileSync(path.join(to, `${name}.txt`), text);
    return { code: status ?? signal ?? error?.code ?? 'nothing', text };
  };
  fs.rmSync(to, { recursive: true, force: true });
  fs.mkdirSync(to, { recursive: true });
  const names = [os.userInfo().username, os.hostname(), path.basename(os.homedir()), path.basename(tmp)].filter(name => name.length > 2), parsed = text => text && JSON.parse(text);
  // (It lasts as long as its helper, which nobody else here needs.)
  const putBack = onTwo ? await openDisplays(tmp).change('second', '1600', '900') : null;
  try {
    const check = run('check', 'check');
    return plans.flatMap(name => {
      const read = file => { try { return fs.readFileSync(path.join(folder, `figures-${name}`, file), 'utf8'); } catch { return null; } };
      const plan = run(name, name, '--seconds', '20'), table = read('table.md'), results = read('results.json'), again = run(`${name}-again`, name, '--seconds', '20');
      for (const [file, text] of Object.entries({ 'table.md': table, 'results.json': results })) if (text) fs.writeFileSync(path.join(to, `${name}-${file}`), text);
      return wrongIn({ check, plan, again, table, results: parsed(results), after: { table: read('table.md'), results: parsed(read('results.json')) }, names }).map(what => `${name}: ${what}`);
    });
  } finally { await putBack?.(); }
}

const commit = options.commit ?? execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8' }).trim();
const zip = pack(path.resolve(options.build ? build() : options.app), commit);
if (options.try) {
  const wrong = await tryIt(zip);
  for (const what of wrong) console.log(`${process.env.GITHUB_ACTIONS ? '::error title=figures::' : '✗ '}${what}`);
  console.log(wrong.length ? 'It does not work yet.' : 'It works out of the zip.');
  process.exitCode = wrong.length ? 1 : 0;
}
