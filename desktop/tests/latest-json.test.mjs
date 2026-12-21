// latest.json (scripts/latest-json.mjs): one file for every system, and nothing an installed copy
// would refuse.

import assert from 'node:assert/strict';
import { test } from 'node:test';

import { latestJson, signedVersion } from '../scripts/latest-json.mjs';

const URL = 'https://github.com/carlsenares-dev/companions/releases/download/v0.2.0';
const DATE = new Date('2026-10-27T12:00:00Z');

// A .sig as `tauri build` writes it: minisign's text, in base64.
const sig = (file, version) =>
  Buffer.from(
    'untrusted comment: signature from tauri secret key\nRUQSIGNATURE\n' +
      `trusted comment: timestamp:1790000000\tfile:${file}${version ? `\tversion:${version}` : ''}\nGLOBALSIGNATURE\n`,
  ).toString('base64');

const release = (version = '0.2.0') => ({
  [`Companions_${version}_x64-setup.exe`]: `${sig(`Companions_${version}_x64-setup.exe`, version)}\n`,
  [`Companions_${version}_universal.app.tar.gz`]: sig('Companions.app.tar.gz', version),
});

test('Windows gets the installer, both kinds of Mac the one universal app', () => {
  const json = latestJson({ version: '0.2.0', url: `${URL}/`, signatures: release(), date: DATE });
  assert.equal(json.version, '0.2.0');
  assert.equal(json.pub_date, '2026-10-27T12:00:00.000Z');
  assert.deepEqual(Object.keys(json.platforms), ['windows-x86_64', 'darwin-aarch64', 'darwin-x86_64']);
  assert.deepEqual(json.platforms['windows-x86_64'], {
    signature: sig('Companions_0.2.0_x64-setup.exe', '0.2.0'),
    url: `${URL}/Companions_0.2.0_x64-setup.exe`,
  });
  const mac = { signature: sig('Companions.app.tar.gz', '0.2.0'), url: `${URL}/Companions_0.2.0_universal.app.tar.gz` };
  assert.deepEqual(json.platforms['darwin-aarch64'], mac);
  assert.deepEqual(json.platforms['darwin-x86_64'], mac);
});

test('a system without its signed file, or with two, is an error', () => {
  const only = (filter) => Object.fromEntries(Object.entries(release()).filter(([name]) => filter(name)));
  assert.throws(() => latestJson({ version: '0.2.0', url: URL, signatures: only((n) => n.endsWith('.exe')) }), /macOS: expected one/);
  assert.throws(() => latestJson({ version: '0.2.0', url: URL, signatures: only((n) => n.endsWith('.tar.gz')) }), /Windows: expected one/);
  const two = { ...release(), 'Companions_0.2.0-rc.1_x64-setup.exe': sig('x', '0.2.0') };
  assert.throws(() => latestJson({ version: '0.2.0', url: URL, signatures: two }), /Windows: expected one signed \*_x64-setup.exe, found 2/);
});

test('every file must be this version and signed for it', () => {
  assert.throws(() => latestJson({ version: '0.2.1', url: URL, signatures: release('0.2.0') }), /is not version 0\.2\.1/);
  const resigned = { ...release(), 'Companions_0.2.0_universal.app.tar.gz': sig('Companions.app.tar.gz', '0.1.9') };
  assert.throws(() => latestJson({ version: '0.2.0', url: URL, signatures: resigned }), /macOS: .* signed for version 0\.1\.9, not 0\.2\.0/);
  const unversioned = { ...release(), 'Companions_0.2.0_x64-setup.exe': sig('Companions_0.2.0_x64-setup.exe') };
  assert.throws(() => latestJson({ version: '0.2.0', url: URL, signatures: unversioned }), /Windows: .* signed for version \(none\)/);
});

test('the signed version is read the way the updater reads it', () => {
  assert.equal(signedVersion(sig('Companions.app.tar.gz', '1.2.3-rc.1')), '1.2.3-rc.1');
  assert.equal(signedVersion(sig('Companions.app.tar.gz')), undefined);
  assert.equal(signedVersion('not base64 at all'), undefined);
});
