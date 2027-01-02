// What only the app that the live test runs can do (the feature `live-test`): that nobody else gets it. That app has an identifier of its
// own, ending in .dev (live/build.json).
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { test } from 'node:test';
import { IN_PIECES, LIVE_TEST } from '../scripts/release-build.mjs';
import { CARD } from './live/painted.mjs';

const DESKTOP = join(import.meta.dirname, '..'), ROOT = join(DESKTOP, '..');
const read = (...path) => readFileSync(join(...path), 'utf8');
const files = (folder, ends) => readdirSync(folder, { recursive: true }).filter(name => ends.test(name)).map(name => join(folder, name));
const its = read(DESKTOP, 'src-tauri/src/macos/no_card.rs');

test('no build has it that does not ask for it, and only the one for the live test does', () => {
  const features = read(DESKTOP, 'src-tauri/Cargo.toml').split('[features]\n')[1].split('\n[')[0].trim();
  assert.equal(features, 'live-test = []', 'it is among no defaults, and brings nothing along');
  const config = JSON.parse(read(DESKTOP, 'tests/live/build.json'));
  assert.deepEqual(config.build.features, ['live-test']);
  assert.match(config.identifier, /\.dev$/);
  const configs = readdirSync(join(DESKTOP, 'src-tauri')).filter(name => /^tauri.*\.json$/.test(name));
  assert.ok(configs.length);
  for (const name of configs) assert.equal(JSON.parse(read(DESKTOP, 'src-tauri', name)).build?.features, undefined, name);
  // (Whoever builds a release, and everything that starts a build.)
  const builders = [...files(join(ROOT, '.github'), /\.ya?ml$/), ...files(join(DESKTOP, 'scripts'), /\.mjs$/), join(DESKTOP, 'package.json')];
  const asking = builders.flatMap(file => readFileSync(file, 'utf8').split('\n').filter(line => /--(all-)?features\b/.test(line)).map(line => [basename(file), line.trim()]));
  assert.equal(asking.length, 1, JSON.stringify(asking));
  assert.deepEqual([asking[0][0], /^if cargo test --no-run .* --features live-test > \S+ 2>&1; then$/.test(asking[0][1])], ['test.yml', true], 'the one that has to be refused');
});

test('its code is left out of every other app, and a build of it under another identifier stops', () => {
  const gate = '#[cfg(feature = "live-test")]\npub mod no_card;', all = files(join(DESKTOP, 'src-tauri/src'), /\.rs$/).map(file => [file, readFileSync(file, 'utf8')]);
  const naming = all.filter(([file, text]) => text.includes('no_card') && !file.endsWith('no_card.rs')).map(([file, text]) => [file.split(/[\\/]src[\\/]/)[1].replaceAll('\\', '/'), text]);
  assert.deepEqual(naming.map(([file]) => file).sort(), ['lib.rs', 'macos/mod.rs']);
  const text = Object.fromEntries(naming);
  assert.ok(text['macos/mod.rs'].includes(gate));
  assert.match(text['lib.rs'], /#\[cfg\(all\(target_os = "macos", feature = "live-test"\)\)\]\n {4}let builder = match macos::no_card::plugin\(\) \{/);
  assert.equal(text['lib.rs'].split('no_card::').length, 2, 'it is used only there');
  assert.match(read(DESKTOP, 'src-tauri/build.rs'), /assert!\(identifier\.ends_with\("\.dev"\), "the feature live-test is only for the build the live test runs/);
  assert.match(read(DESKTOP, 'src-tauri/build.rs'), /fn main\(\) \{\n {4}only_for_the_live_test\(\);/);
});

test('what the settings window opens with can be asked for only there, and is read in one place', () => {
  const all = files(join(DESKTOP, 'src-tauri/src'), /\.rs$/), name = 'COMPANIONS_DEBUG_PANEL', opening = read(DESKTOP, 'src-tauri/src/opening.rs');
  assert.deepEqual(all.filter(file => readFileSync(file, 'utf8').includes(name)).map(file => basename(file)), ['opening.rs']);
  assert.match(opening, /#\[cfg\(feature = "live-test"\)\]\nfn asked\(\) -> Option<Opening> \{\n {4}let file = std::env::var_os\("COMPANIONS_DEBUG_PANEL"\)/);
  assert.match(opening, /#\[cfg\(feature = "live-test"\)\]\n {4}if let Some\(asked\) = asked\(\) \{/);
  assert.equal(opening.split('env::var').length, 2);
});

test('a program that has it is known by a text, which is what a release is refused for', () => {
  assert.equal(its.match(/const MARK: &str = "(.*)";/)[1], LIVE_TEST);
  assert.ok(LIVE_TEST.length > IN_PIECES, 'long enough to be found in one piece');
  assert.equal(its.split('"mark": MARK').length, 3, 'in both lines it writes');
});

test("the app and the test's own web view turn off the same two of WebKit's switches", () => {
  assert.deepEqual([...its.match(/const SWITCHES: \[&str; \d\] = \[(.*)\];/)[1].matchAll(/"(\w+)"/g)].map(([, name]) => name), CARD);
});
