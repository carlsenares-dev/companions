// The Rust crates compiled into the app, with the license texts that have to go along with them:
// the parts scripts/stage.mjs --crates adds to LICENSES.txt. Cargo itself says which crates those
// are for the systems the app ships for (one list, so the Windows and the macOS app carry the same
// file), without the ones only a build needs (build scripts, macros).
//
// A crate's texts come from its own package. A few are published without one: theirs are in
// src-tauri/licenses/, taken from their repositories, and a new crate without any stops the build.
// So are those of Rust's standard library.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const tauri = resolve(dirname(fileURLToPath(import.meta.url)), '../src-tauri');
const SYSTEMS = ['x86_64-pc-windows-msvc', 'aarch64-apple-darwin', 'x86_64-apple-darwin'];
// By repository: the text in src-tauri/licenses/ for its crates that come without one.
const OURS = {
  'https://github.com/madsmtm/objc2': 'objc2.txt',
  'https://github.com/dropbox/rust-alloc-no-stdlib': 'rust-alloc-no-stdlib.txt',
  'https://github.com/wravery/webview2-rs': 'webview2-rs.txt',   // and Microsoft's WebView2Loader inside it
};
const readText = file => readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim();

// The crates in the app, but for itself: from `cargo tree`'s lines ("tauri v2.12.4 (*)") and `cargo
// metadata`'s packages, by name. The tree knows which are compiled into the app and with which
// features; the packages say where each one's files are.
export function shipped(tree, packages) {
  const inApp = new Set(tree.split('\n').map(line => line.split(' ', 2).join(' ')));
  return packages.filter(p => p.source && inApp.has(`${p.name} v${p.version}`))
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.version.localeCompare(b.version, 'en'));
}

const NOTICE = /^(licen[sc]e|copying|copyright|notice|unlicense|third.?party)/i;
const NOT_IN_APP = /^(tests?|bench(es|marks?)?|examples?|fuzz)$/i;
// Every file with a license text in a crate's folder and the folders in it, as paths from there
// ("LICENSE-MIT", "src/tables/LICENSE"), but for the folders that are never compiled into an app.
function noticeFiles(folder, inside = '') {
  return readdirSync(join(folder, inside), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap(entry => {
    const path = inside + entry.name;
    if (entry.isDirectory()) return NOT_IN_APP.test(entry.name) ? [] : noticeFiles(folder, path + '/');
    return entry.isFile() && NOTICE.test(entry.name) && !entry.name.endsWith('.rs') ? [path] : [];
  });
}

// The license texts of one crate, [{ of, text }]: `of` is the crate with its version, and the folder
// in it for code of someone else's that it brings along. Where MIT is one of its licenses to choose
// from and has a file of its own, the files of the others are left out.
export function textsOf(crate) {
  const folder = dirname(crate.manifest_path), name = `${crate.name} ${crate.version}`;
  const words = text => text.toLowerCase().split(/[^a-z0-9]+/);
  const files = noticeFiles(folder), own = files.filter(file => !file.includes('/'));
  const choices = /\bAND\b/.test(crate.license) ? [] : (crate.license || '').split(/ OR |\//).map(license => words(license.trim())[0]);
  const others = choices.includes('mit') && own.some(file => words(file).includes('mit')) ? choices.filter(license => license !== 'mit') : [];
  const texts = files.filter(file => !own.includes(file) || !words(file).some(word => others.includes(word)))
    .map(file => ({ of: file.includes('/') ? `${name} (${dirname(file)})` : name, text: readText(join(folder, file)) }));
  if (own.length) return texts;
  const ours = OURS[crate.repository?.replace(/\/$/, '')];
  if (!ours) throw new Error(`${name} (${crate.license}) comes without its license text: add the one from ${crate.repository || 'its repository'} to src-tauri/licenses/ and to scripts/crate-licenses.mjs`);
  return [{ of: name, text: readText(join(tauri, 'licenses', ours)) }, ...texts];
}

// Rust's standard library: its own license, and those of the code of others in it (one file each in
// src-tauri/licenses/rust/, named after it; tests/stage.test.mjs checks that no crate is missing).
function standardLibrary() {
  const name = 'Rust\'s standard library', folder = join(tauri, 'licenses/rust');
  return [{ of: name, text: readText(join(tauri, 'licenses/rust.txt')) },
    ...readdirSync(folder).sort().map(file => ({ of: `${name} (${file.replace(/\.txt$/, '')})`, text: readText(join(folder, file)) }))];
}

export function crateLicenses() {
  const cargo = (command, ...args) => execFileSync('cargo', [command, '--locked', '--manifest-path', join(tauri, 'Cargo.toml'), ...args],
    { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] });
  const forEach = option => SYSTEMS.flatMap(system => [option, system]);
  const crates = shipped(cargo('tree', '--edges', 'normal,no-proc-macro', '--prefix', 'none', '--format', '{p}', ...forEach('--target')),
    JSON.parse(cargo('metadata', '--format-version', '1', ...forEach('--filter-platform'))).packages);
  const users = new Map();                              // each text once, with all it is for
  for (const { of, text } of [...standardLibrary(), ...crates.flatMap(textsOf)]) users.set(text, new Set(users.get(text)).add(of));
  return [
    { title: 'The parts written by others in the desktop app',
      text: `The app is built with Rust's standard library and these Rust packages (some of them only on Windows or\nonly on macOS). The source code of each is at the address behind it, and their license texts follow.\n\n${crates.map(c => `${c.name} ${c.version} (${c.license}): https://crates.io/crates/${c.name}/${c.version}`).join('\n')}` },
    ...[...users].map(([text, of]) => ({ title: [...of].join(', '), text })),
  ];
}
