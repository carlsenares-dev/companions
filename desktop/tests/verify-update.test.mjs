// Checking an update's signature as an installed copy does (scripts/verify-update.mjs).

import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { appConfig } from '../scripts/release-files.mjs';
import { readPublicKey, verifyUpdate } from '../scripts/verify-update.mjs';
import { DESKTOP, currentVersion } from '../scripts/version.mjs';
import { inFolder, makeKey } from './release-fixtures.mjs';

const key = makeKey();
const data = Buffer.from('the installer');
const version = '0.2.0';
const signature = key.sign(data, { version, file: 'Companions_0.2.0_x64-setup.exe' });
const check = (changes = {}) => verifyUpdate({ data, signature, pubkey: key.pubkey, version, ...changes });
// The signature with one of its four lines changed.
const line = (n, change, from = signature) => {
  const lines = Buffer.from(from, 'base64').toString('utf8').split('\n');
  lines[n] = change(lines[n]);
  return Buffer.from(lines.join('\n')).toString('base64');
};
const flip = (text, at = 40) => {
  const bytes = Buffer.from(text, 'base64');
  bytes[at] ^= 1;
  return bytes.toString('base64');
};

test('an update signed with the key in the app, for this version, is taken', () => {
  assert.deepEqual(check(), { key: key.number, version, file: 'Companions_0.2.0_x64-setup.exe' });
  assert.equal(check({ signature: `${signature}\n` }).version, version, 'a line end after it');
});

test('a signature written out as the pinned Tauri CLI (2.12.4) writes it is one it can read', () => {
  // Line by line as `tauri signer sign --app-version 1.2.3` writes it over "hello"; the key and the time in it are made up.
  // (One the CLI itself has just made is checked in every trial release.)
  const pubkey =
    'dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IDAyNEVCQ0NDRjczMzg2MjEKUldRaGhqUDN6THhPQWlEUlAvWWFQc1IvRUtwYmJIQVN3OWU2UjBUL255d052b1A5M0RBbjh0T0UK';
  const made =
    'dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVRaGhqUDN6THhPQXBhR3p4aXFTU3J6RHNNcWJGZmRldmVHeFBQVlNzYVFkNzVPMmVoU1VlOURHWTFKOTY5ZDFrN1ZzSU5YTlFFZ1pDc0JhaWdSajhtKytQWHJ2YmlzUlFrPQp0cnVzdGVkIGNvbW1lbnQ6IHRpbWVzdGFtcDoxNzkwMDAwMDAwCWZpbGU6YS5iaW4JdmVyc2lvbjoxLjIuMwpWUGNHVStZSzhBZEZTWnlPUmFEZTFkekgxd2JmcHM2YngxVmdXR0k4WHpTR3B6NjZNYWlxUENrL1A0cXMzOHFkdzlnTVQ5NkxmaTlDU3ZUVXBsUEFCZz09Cg==';
  assert.deepEqual(verifyUpdate({ data: Buffer.from('hello'), signature: made, pubkey, version: '1.2.3' }), {
    key: '024EBCCCF7338621',
    version: '1.2.3',
    file: 'a.bin',
  });
  assert.throws(() => verifyUpdate({ data: Buffer.from('hallo'), signature: made, pubkey, version: '1.2.3' }), /doesn't fit the file/);
});

test('a release signed with another key than the one in the app is refused', () => {
  const other = makeKey();
  assert.throws(() => check({ signature: other.sign(data, { version }) }), new RegExp(`another key \\(${other.number}\\) than the one in the app \\(${key.number}\\)`));
  // The same number on it doesn't help.
  const theirs = Buffer.from(Buffer.from(other.pubkey, 'base64').toString().split('\n')[1], 'base64');
  const own = Buffer.from(Buffer.from(key.pubkey, 'base64').toString().split('\n')[1], 'base64');
  const passed = Buffer.concat([own.subarray(0, 10), theirs.subarray(10)]).toString('base64');
  assert.throws(() => check({ pubkey: Buffer.from(`untrusted comment: x\n${passed}\n`).toString('base64') }), /doesn't fit the file/);
});

test('a file changed after it was signed is refused, by a single bit', () => {
  const changed = Buffer.from(data);
  changed[0] ^= 1;
  assert.throws(() => check({ data: changed }), /doesn't fit the file/);
  assert.throws(() => check({ data: Buffer.concat([data, Buffer.from('\0')]) }), /doesn't fit the file/);
  assert.throws(() => check({ signature: line(1, flip) }), /doesn't fit the file/);
});

test('a signature for another version, or for none, is refused', () => {
  assert.throws(() => check({ version: '0.2.1' }), /signed for version 0\.2\.0, not 0\.2\.1/);
  assert.throws(() => check({ signature: key.sign(data) }), /signed for version \(none\), not 0\.2\.0/);
  // The version in it can't be rewritten: the comment is signed too.
  assert.throws(() => check({ version: '0.3.0', signature: line(2, (l) => l.replace('0.2.0', '0.3.0')) }), /doesn't fit its comment/);
  assert.throws(() => check({ signature: line(3, flip) }), /doesn't fit its comment/);
});

test('what is no signature, or no key, is refused with the reason', () => {
  assert.throws(() => check({ signature: '' }), /isn't base64/);
  assert.throws(() => check({ signature: 'not base64 at all' }), /isn't base64/);
  assert.throws(() => check({ signature: signature.replace(/^./, '$&\n') }), /isn't base64/, 'the app refuses a line break in it');
  assert.throws(() => check({ signature: Buffer.from('one\ntwo').toString('base64') }), /has 2 lines, not 4/);
  assert.throws(() => check({ signature: line(1, (l) => l.slice(0, -4)) }), /not 74/);
  assert.throws(() => check({ signature: line(2, () => 'untrusted comment: version:0.2.0') }), /no trusted comment/);
  assert.throws(() => check({ signature: key.sign(data, { version, kind: 'Ed' }) }), /isn't over the file's hash/);
  assert.throws(() => check({ pubkey: 'x' }), /the public key isn't base64/);
  const stray = Buffer.concat([Buffer.from(key.pubkey, 'base64'), Buffer.from([0xff])]).toString('base64');
  assert.throws(() => check({ pubkey: stray }), /the public key isn't text/, 'the app refuses it as well, then every update');
  assert.throws(() => check({ pubkey: Buffer.from('untrusted comment: x\nRWQ=\n').toString('base64') }), /42/);
});

test("the app's own public key can be read, and has the number written on it", () => {
  const { pubkey } = appConfig();
  const { number } = readPublicKey(pubkey);
  assert.match(Buffer.from(pubkey, 'base64').toString('utf8'), new RegExp(`^untrusted comment: minisign public key: ${number}\n`));
});

test('the command line says yes with 0 and no with 1', () =>
  inFolder((folder) => {
    const script = join(DESKTOP, 'scripts/verify-update.mjs');
    const file = join(folder, 'setup.exe');
    const config = join(folder, 'trial.json');
    writeFileSync(file, data);
    writeFileSync(`${file}.sig`, key.sign(data, { version: currentVersion() }));
    writeFileSync(config, JSON.stringify({ plugins: { updater: { pubkey: key.pubkey } } }));
    assert.match(execFileSync(process.execPath, [script, file, '--config', config], { encoding: 'utf8' }), new RegExp(key.number));
    // Without the configuration the key is the real app's.
    const { status, stderr } = spawnSync(process.execPath, [script, file], { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '' } });
    assert.equal(status, 1);
    assert.match(stderr, /signed with another key/);
  }));
