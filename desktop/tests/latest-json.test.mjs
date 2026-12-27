// latest.json (scripts/latest-json.mjs): one file for every system, and nothing an installed copy
// would refuse.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { latestJson, minimumSystem, writeLatestJson } from '../scripts/latest-json.mjs';
import { releaseFiles } from '../scripts/release-files.mjs';
import { DESKTOP, currentVersion } from '../scripts/version.mjs';
import { checkedFixture, inFolder, installer, macArchive, makeKey, writeRelease } from './release-fixtures.mjs';

const URL = 'https://github.com/carlsenares-dev/companions/releases/download/v0.2.0';
const DATE = new Date('2026-10-27T12:00:00Z');

const key = makeKey();
const { pubkey } = key;
const signed = (name, version, by = key, data = name.endsWith('.exe') ? installer(version) : macArchive(version)) =>
  ({ data, signature: by.sign(data, { version, file: name }) });

const EXE = 'Companions_0.2.0_x64-setup.exe';
const MAC = 'Companions_0.2.0_universal.app.tar.gz';
const release = () => ({ [EXE]: signed(EXE, '0.2.0'), [MAC]: signed(MAC, '0.2.0') });
const make = (files, more = {}) => latestJson({ version: '0.2.0', url: URL, pubkey, files, checked: checkedFixture(), ...more });

test('a current signature on a different package cannot make a manifest', () => {
  for (const [name, data] of [[EXE, installer('0.1.0')], [MAC, macArchive('0.1.0')]]) {
    assert.throws(() => make({ ...release(), [name]: signed(name, '0.2.0', key, data) }), /does not match a package/);
  }
});

test('Windows gets the installer, both kinds of Mac the one universal app', () => {
  const files = release();
  files[EXE].signature += '\n';
  const json = make(files, { url: `${URL}/`, date: DATE });
  assert.equal(json.version, '0.2.0');
  assert.equal(json.pub_date, '2026-10-27T12:00:00.000Z');
  assert.deepEqual(Object.keys(json.platforms), ['windows-x86_64', 'darwin-aarch64', 'darwin-x86_64']);
  assert.deepEqual(json.platforms['windows-x86_64'], { signature: files[EXE].signature.trim(), url: `${URL}/${EXE}` });
  const mac = { signature: files[MAC].signature, url: `${URL}/${MAC}` };
  assert.deepEqual(json.platforms['darwin-aarch64'], mac);
  assert.deepEqual(json.platforms['darwin-x86_64'], mac);
});

test('it names the oldest systems that the Mac bundle and the Windows installer take', () =>
  inFolder((folder) => {
    const read = (file) => readFileSync(join(DESKTOP, 'src-tauri', file), 'utf8');
    const { minimum_system: minimum } = make(release());
    assert.deepEqual(minimum, minimumSystem());
    assert.deepEqual(Object.keys(minimum), ['macos', 'windows'], "as Rust calls the systems, which is how the app looks for its own");
    assert.equal(minimum.macos, JSON.parse(read('tauri.macos.conf.json')).bundle.macOS.minimumSystemVersion);
    assert.ok(read('windows/hooks.nsh').includes(`\${AtLeastBuild} ${minimum.windows.replace(/^10\.0\./, '')}\n`));

    mkdirSync(join(folder, 'windows'));
    const from = (macos, hooks) => {
      writeFileSync(join(folder, 'tauri.macos.conf.json'), JSON.stringify({ bundle: { macOS: { minimumSystemVersion: macos } } }));
      writeFileSync(join(folder, 'windows/hooks.nsh'), hooks);
      return minimumSystem(folder);
    };
    const asks = (build) => `  \${IfNot} \${AtLeastBuild} ${build}\n`;
    assert.deepEqual(from('14.2', asks(22000)), { macos: '14.2', windows: '10.0.22000' });
    for (const macos of [undefined, '', '14.x', '14.2.1.1']) assert.throws(() => from(macos, asks(22000)), /is not a macOS version/);
    for (const hooks of ['', asks(16299) + asks(22000)]) assert.throws(() => from('14.2', hooks), /expected one Windows build/);
  }));

test('a system without its signed file, or with two, is an error', () => {
  const { [EXE]: exe, [MAC]: mac } = release();
  assert.throws(() => make({ [EXE]: exe }), /macOS: expected one/);
  assert.throws(() => make({ [MAC]: mac }), /Windows: expected one/);
  const two = { ...release(), 'Companions_0.2.0-rc.1_x64-setup.exe': signed('x', '0.2.0') };
  assert.throws(() => make(two), /Windows: expected one signed \*_x64-setup.exe, found 2/);
});

test('every file must be this version and signed for it', () => {
  assert.throws(() => make(release(), { version: '0.2.1' }), /is not version 0\.2\.1/);
  assert.throws(() => make({ ...release(), [MAC]: signed(MAC, '0.1.9') }), /macOS: .* signed for version 0\.1\.9, not 0\.2\.0/);
  assert.throws(() => make({ ...release(), [EXE]: signed(EXE) }), /Windows: .* signed for version \(none\)/);
});

test('a key that is not the one in the app, or a file that is not the signed one, stops it', () => {
  // Everything about these looks right: names, versions, both systems.
  const other = makeKey();
  const all = Object.fromEntries([EXE, MAC].map((name) => [name, signed(name, '0.2.0', other)]));
  assert.throws(() => make(all), /Windows: installed copies would refuse .*: signed with another key/);
  const { [EXE]: exe, [MAC]: mac } = release();
  assert.throws(() => make({ [EXE]: { ...exe, data: Buffer.from('another build') }, [MAC]: mac }), /Windows: .* doesn't fit the file/);
  assert.throws(() => make({ [EXE]: { ...exe, signature: mac.signature }, [MAC]: mac }), /Windows: .* doesn't fit the file/);
});

test('nothing is written unless every update passes, and never over an old one', () =>
  inFolder((folder) => {
    const about = { version: '0.2.0', url: URL, pubkey, checked: checkedFixture() };
    const names = writeRelease(folder, key);
    const manifest = join(folder, 'latest.json');
    assert.throws(() => writeLatestJson(folder, about), /EEXIST/);
    rmSync(manifest);
    writeFileSync(join(folder, names.macUpdate), 'another build');
    assert.throws(() => writeLatestJson(folder, about), /doesn't fit the file/);
    assert.equal(existsSync(manifest), false);
  }));

test('the command line writes it into the folder, or ends with 1 and writes nothing', () =>
  inFolder((folder) => {
    const version = currentVersion();
    const names = releaseFiles(version);
    const config = join(folder, 'trial.json');
    writeFileSync(config, JSON.stringify({ plugins: { updater: { pubkey } } }));
    for (const name of [names.installer, names.macUpdate]) {
      const { data, signature } = signed(name, version);
      writeFileSync(join(folder, name), data);
      writeFileSync(join(folder, `${name}.sig`), signature);
    }
    const checked = checkedFixture(version);
    const env = {
      ...process.env,
      WINDOWS_SHA256: JSON.stringify({ [names.installer]: checked[names.installer] }),
      MAC_SHA256: JSON.stringify({ [names.macUpdate]: checked[names.macUpdate] }),
    };
    const run = (...args) => spawnSync(process.execPath, [join(DESKTOP, 'scripts/latest-json.mjs'), folder, URL, ...args], { encoding: 'utf8', env });
    // Signed with this test's key, not with the real app's.
    const refused = run();
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /signed with another key/);
    assert.equal(existsSync(join(folder, 'latest.json')), false);
    const taken = run('--config', config);
    assert.equal(taken.status, 0, taken.stderr);
    assert.equal(taken.stdout, readFileSync(join(folder, 'latest.json'), 'utf8'));
    assert.equal(JSON.parse(taken.stdout).version, version);
  }));
