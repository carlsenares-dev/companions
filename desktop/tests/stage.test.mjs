// What the stage script (scripts/stage.mjs) puts among the files the app serves: the settings menu, the code that makes a
// companion from a skin, whole and without its notes, and LICENSES.txt, to which a build of the app adds the crates' licenses (scripts/crate-licenses.mjs), and the
// bundle ships it as a file of its own.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MADE_MOVES } from '../../engine/made-moves.js';
import { licenses } from '../../tools/licenses.mjs';
import { crateLicenses, shipped, textsOf } from '../scripts/crate-licenses.mjs';

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temp = t => {
  const folder = mkdtempSync(join(tmpdir(), 'companions-stage-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
};
// What the stage script writes with these arguments (into a folder of its own: other tests read dist/).
const staged = (t, ...args) => {
  const out = temp(t);
  execFileSync(process.execPath, [join(desktop, 'scripts/stage.mjs'), '--out', out, ...args], { stdio: ['ignore', 'ignore', 'inherit'] });
  return readFileSync(join(out, 'LICENSES.txt'), 'utf8');
};

test('the stage script writes LICENSES.txt beside the pages, a build with the crates in it', t => {
  assert.equal(staged(t), licenses());
  const built = staged(t, '--crates');
  assert.ok(built.startsWith(licenses().trimEnd()), 'the same, and then the crates');
  for (const name of ['tauri', 'serde', 'windows', 'objc2-app-kit', 'webview2-com']) assert.match(built, new RegExp(`^${name} \\d+\\.\\d+\\.\\d+ \\(.*MIT.*\\): https://crates\\.io/crates/${name}/`, 'm'));
  assert.doesNotMatch(built, /^tauri-build /m, 'only what is in the app');
  assert.match(built, /Copyright \(C\) Microsoft Corporation/, "the WebView2 loader's own license");
});

// All files in a folder of what is staged, by their paths there.
const filesIn = (out, folder) => readdirSync(join(out, folder), { recursive: true, withFileTypes: true }).filter(f => f.isFile()).map(f => relative(out, join(f.parentPath, f.name)).replaceAll('\\', '/'));
test('the app has the whole settings menu and every file its pages import', t => {
  const out = temp(t);
  execFileSync(process.execPath, [join(desktop, 'scripts/stage.mjs'), '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] });
  const files = new Set([...filesIn(out, 'ui'), ...filesIn(out, 'app')]);
  for (const file of ['ui/menu.js', 'ui/menu/menu.js', 'ui/menu/pages/everyone.js', 'ui/menu/css/look.js', 'ui/menu/picture.js']) assert.ok(files.has(file), file);
  for (const file of ['ui/menu/picker.js', 'ui/menu/css/picker.js']) assert.ok(!files.has(file), file);
  for (const file of files) {
    if (!file.endsWith('.js')) continue;
    const code = readFileSync(join(out, file), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    for (const [, from] of code.matchAll(/\b(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g)) {
      if (from.startsWith('./trials/')) continue;            // (only a test version has it, the next test)
      const wants = relative(out, resolve(out, dirname(file), from)).replaceAll('\\', '/');
      assert.ok(existsSync(join(out, wants)), `${file} wants ${wants}`);
    }
  }
});

test('only a test version has the part for trying things', t => {
  const env = { ...process.env, COMPANIONS_TRIALS: undefined }, run = (args, more = {}) => {
    const out = temp(t);
    execFileSync(process.execPath, [join(desktop, 'scripts/stage.mjs'), '--out', out, ...args], { stdio: ['ignore', 'ignore', 'inherit'], env: { ...env, ...more } });
    return { folder: existsSync(join(out, 'app/trials')), says: /TRIALS = (\w+);/.exec(readFileSync(join(out, 'app/has-trials.js'), 'utf8'))[1] };
  };
  assert.deepEqual(run([]), { folder: false, says: 'false' });
  assert.deepEqual(run(['--crates']), { folder: false, says: 'false' }, 'a build');
  assert.deepEqual(run(['--trials']), { folder: true, says: 'true' });
  assert.deepEqual(run([], { COMPANIONS_TRIALS: '1' }), { folder: true, says: 'true' }, 'from the environment, through the app\'s build');
});

test('the settings window gets what makes a companion from a skin, a drawing or an app\'s icon, the editor and the live preview', t => {
  const out = temp(t);
  execFileSync(process.execPath, [join(desktop, 'scripts/stage.mjs'), '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] });
  const files = readdirSync(join(out, 'maker'), { recursive: true, withFileTypes: true }).filter(f => f.isFile())
    .map(f => relative(join(out, 'maker'), join(f.parentPath, f.name)).replaceAll('\\', '/'));
  // (The editor, and the characters made from an app's icon, each with all of its folder.)
  const folders = ['editor', 'app-icon'], isIn = folder => file => file.startsWith(`${folder}/`);
  for (const folder of folders) assert.deepEqual(files.filter(isIn(folder)).sort(), readdirSync(resolve(desktop, '../maker', folder)).map(name => `${folder}/${name}`).sort());
  assert.ok(files.includes('editor/editor.js') && files.includes('app-icon/index.js'));
  assert.deepEqual(files.filter(file => !folders.some(folder => isIn(folder)(file))).sort(), ['animation-still.js', 'animations-in-drawing.js', 'arms.js', 'arrow.js', 'carry-plays.js', 'choices.js', 'coloring.js', 'companions.js', 'copy.js', 'drafts-with-companion.js', 'drafts.js', 'drawing-marks.js', 'edges.js', 'file-name.js', 'film-moves.js', 'film-page.js', 'film-worker.js', 'film.js', 'flashes.js', 'frame-link.js', 'guess.js', 'hat-rows.js', 'join-plays.js', 'kept-things.js', 'objects.json', 'opened.js', 'own-animations.js', 'own-blocks.js', 'own-colors.js', 'own-hats.js', 'own-objects.js', 'own-scenes.js', 'own-skins.js', 'own-time.js', 'picture-file.js', 'picture-part.js', 'picture-reader.js', 'picture-worker.js', 'picture.js', 'plans/free.js', 'plans/player.js', 'plans/plays.js', 'plans/skins.js', 'plans/with-skins.js', 'ready-actions.js', 'record-cut.js', 'record.js', 'room.js', 'scene-check.js', 'scene-keys.js', 'scene-link.js', 'scene-moves.js', 'scene-show.js', 'scene-still.js', 'scene-world.js', 'scene.css', 'scene.html', 'scene.js', 'scenes-in-list.js', 'shades.js', 'shapes.json', 'skin/file.js', 'skin/index.js', 'skin/png.js', 'skin/read.js',
    'skins-in-drawing.js', 'source.js', 'stage-check.js', 'stage-link.js', 'stage-lock.js', 'stage-loop.js', 'stage-name.js', 'stage-show.js', 'stage-world.js', 'stage.css', 'stage.html', 'stage.js', 'things-used.js', 'ways-seen.js']);
});

// A worker is started by its address, so no import of a page leads to it. The files that one needs, its own first.
function neededBy(out, worker) {
  const todo = [join(out, worker)], all = new Set(todo);
  execFileSync(process.execPath, [join(desktop, 'scripts/stage.mjs'), '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] });
  for (const file of todo) {
    assert.ok(existsSync(file), relative(out, file));
    for (const [, from] of readFileSync(file, 'utf8').matchAll(/^(?:import\s*|(?:import|export)\s[^'"()=;]*?\sfrom\s*)['"]([^'"]+)['"]/gm)) {
      const next = resolve(dirname(file), from);
      if (!all.has(next)) { all.add(next); todo.push(next); }
    }
  }
  return todo.map(file => relative(out, file).replaceAll('\\', '/'));
}
test('the worker that films a companion\'s moves is there, with everything it imports', t => {
  const out = temp(t), files = neededBy(out, 'maker/film-worker.js');
  for (const file of ['maker/arrow.js', 'maker/film-page.js', 'maker/film.js', 'maker/film-moves.js', 'engine/companion.js', 'engine/design-check.js']) assert.ok(files.includes(file), file);
  // The moves come only when they're filmed.
  for (const id of Object.keys(MADE_MOVES)) if (existsSync(join(desktop, '../engine/abilities', `${id}.js`))) assert.ok(existsSync(join(out, 'engine/abilities', `${id}.js`)), id);
});
// What that worker loads only when somebody wants a whole move as pictures.
test('what records a move is there, with everything it imports, the runtime and the menu\'s big picture with it', t => {
  const files = neededBy(temp(t), 'maker/record.js');
  for (const file of ['maker/scene-show.js', 'maker/own-time.js', 'runtime/index.js', 'runtime/showme-play.js', 'engine/weather/index.js']) assert.ok(files.includes(file), file);
  assert.deepEqual(files.filter(file => /^(desktop|preview|tools)\//.test(file) || file.startsWith('..')), []);
});
test('the worker that makes companions of an app\'s icon is there, with everything it imports, and needs no page', t => {
  const files = neededBy(temp(t), 'maker/app-icon/worker.js');
  for (const file of ['maker/app-icon/marked.js', 'maker/app-icon/index.js', 'maker/app-icon/look.js', 'maker/plans/free.js', 'engine/design-check.js']) assert.ok(files.includes(file), file);
  assert.deepEqual(files.filter(file => /^(ui|runtime|desktop|preview)\//.test(file) || file.startsWith('..')), []);
});

test('the bundle ships it, from a build with the crates', () => {
  const conf = JSON.parse(readFileSync(join(desktop, 'src-tauri/tauri.conf.json'), 'utf8'));
  assert.deepEqual(conf.bundle.resources, { '../dist/LICENSES.txt': 'LICENSES.txt' });
  assert.match(conf.build.beforeBuildCommand, /npm run stage -- --crates/);
});

test('crates: the ones in the app, each with its texts, and none without', t => {
  const pkg = (name, version, source = 'registry') => ({ name, version, source });
  const packages = [pkg('app', '0.1.0', null), pkg('window', '2.0.0'), pkg('pixels', '1.1.0'), pkg('pixels', '1.0.0'), pkg('compiler', '3.0.0')];
  const tree = 'app v0.1.0 (/some/folder)\nwindow v2.0.0\npixels v1.0.0\npixels v1.1.0\nwindow v2.0.0 (*)\n';
  assert.deepEqual(shipped(tree, packages).map(c => `${c.name} ${c.version}`), ['pixels 1.0.0', 'pixels 1.1.0', 'window 2.0.0']);

  const root = temp(t);
  const crate = (name, license, files, repository) => {
    for (const file of ['Cargo.toml', ...files]) {
      mkdirSync(dirname(join(root, name, file)), { recursive: true });
      writeFileSync(join(root, name, file), `${name}'s ${file}\r\n`);
    }
    return { name, version: '1.0.0', license, repository, manifest_path: join(root, name, 'Cargo.toml') };
  };
  const texts = (...about) => textsOf(crate(...about)).map(({ of, text }) => `${of}: ${text}`);
  assert.deepEqual(texts('either', 'MIT OR Apache-2.0', ['LICENSE_APACHE-2.0', 'LICENSE_MIT', 'README.md']), ["either 1.0.0: either's LICENSE_MIT"]);
  assert.deepEqual(texts('slash', 'Apache-2.0 / MIT', ['LICENSE-APACHE', 'LICENSE-MIT']), ["slash 1.0.0: slash's LICENSE-MIT"]);
  assert.deepEqual(texts('both', 'MIT AND BSD-3-Clause', ['LICENSE-BSD', 'LICENSE-MIT']), ["both 1.0.0: both's LICENSE-BSD", "both 1.0.0: both's LICENSE-MIT"]);
  assert.deepEqual(texts('one', 'Zlib', ['COPYING']), ["one 1.0.0: one's COPYING"]);
  assert.match(texts('ours', 'MIT', [], 'https://github.com/madsmtm/objc2')[0], /^ours 1\.0\.0: .*Mads Marquart/);
  assert.throws(() => texts('bare', 'MIT', [], 'https://example.com/bare'), /bare 1\.0\.0 \(MIT\) comes without its license text/);

  // The code of others that a crate brings along: named with its folder, whatever license the crate
  // itself is taken under; not what only its tests need, and it's no license for the crate.
  assert.deepEqual(texts('carrier', 'MIT OR Apache-2.0', ['LICENSE-APACHE', 'LICENSE-MIT', 'LICENSE-THIRD-PARTY', 'src/copying.rs', 'src/tables/LICENSE-UNICODE',
    'third_party/math/LICENSE-APACHE', 'tests/data/LICENSE', 'src/tests/LICENSE', 'benches/LICENSE', 'examples/LICENSE', 'fuzz/LICENSE']), [
    "carrier 1.0.0: carrier's LICENSE-MIT", "carrier 1.0.0: carrier's LICENSE-THIRD-PARTY",
    "carrier 1.0.0 (src/tables): carrier's src/tables/LICENSE-UNICODE", "carrier 1.0.0 (third_party/math): carrier's third_party/math/LICENSE-APACHE"]);
  assert.throws(() => texts('inner', 'MIT', ['src/tables/LICENSE'], 'https://example.com/inner'), /comes without its license text/);
});

test('each text says which version it is for, and the code inside a crate has its own', () => {
  const parts = crateLicenses(), titles = parts.slice(1).map(part => part.title);
  assert.ok(titles.every(title => title.split(', ').every(of => /^(\S+ \d+\.\d+\.\d+\S*|Rust's standard library)( \(.+\))?$/.test(of))), 'a crate with its version, or the standard library');
  const versions = parts[0].text.match(/^base64 \S+/gm);
  assert.ok(versions.length > 1, 'the app has more than one base64');
  for (const version of versions) assert.ok(titles.some(title => title.split(', ').includes(version)), version);
  assert.match(parts.find(part => /regex-syntax \S+ \(src\/unicode_tables\)/.test(part.title)).text, /UNICODE/i);
  assert.match(parts.find(part => /ring \S+ \(third_party\/fiat\)/.test(part.title)).text, /fiat-crypto/);
});

// The toolchain has a library file for every crate compiled into the standard library: those that
// aren't Rust's own (nor only for tests and macros) need their text.
test("Rust's standard library: its license, and those of the code of others in it", t => {
  const RUSTS_OWN = /^(alloc|core|getopts|panic_\w+|proc_macro|profiler_builtins|rustc_literal_escaper|rustc_std_workspace_\w+|std|std_detect|sysroot|test|unwind|windows_link)$/;
  const inside = new Map(crateLicenses().flatMap(({ title, text }) => title.split(', ').filter(of => of.startsWith("Rust's standard library")).map(of => [of.match(/\((.+)\)/)?.[1] ?? '', text])));
  assert.match(inside.get(''), /The Rust Project Contributors/);
  assert.match(inside.get('Unicode tables') ?? '', /UNICODE LICENSE V3[^]*Unicode, Inc/);
  assert.match(inside.get('channels from Crossbeam') ?? '', /2019 The Crossbeam Project Developers/);
  const sysroot = execFileSync('rustc', ['--print', 'sysroot'], { encoding: 'utf8' }).trim();
  const libraries = ['x86_64-pc-windows-msvc', 'aarch64-apple-darwin', 'x86_64-apple-darwin'].map(system => join(sysroot, 'lib/rustlib', system, 'lib')).filter(folder => existsSync(folder));
  // (A Linux runner's toolchain builds for neither: the workflow runs this on macOS and Windows too.)
  if (!libraries.length && process.platform === 'linux') return t.skip('this toolchain has none of the systems the app ships for');
  assert.ok(libraries.length, 'the toolchain has one of the systems the app ships for');
  const crates = new Set(libraries.flatMap(folder => readdirSync(folder)).map(file => file.match(/^lib(\w+)-[0-9a-f]+\.rlib$/)?.[1]).filter(name => name && !RUSTS_OWN.test(name)));
  assert.ok(crates.has('hashbrown'));
  const named = new Set([...inside.keys()].map(name => name.replaceAll('-', '_')));
  assert.deepEqual([...crates].filter(name => !named.has(name)), [], 'crates in the standard library without their text in src-tauri/licenses/rust/');
});
