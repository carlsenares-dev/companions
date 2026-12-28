// The one script that sees the updater's private key (scripts/release-sign.mjs), and a trial's key
// (scripts/release-trial.mjs).

import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { test } from 'node:test';

import { appConfig, releaseFiles } from '../scripts/release-files.mjs';
import { signFile, signUpdates, withoutSecrets } from '../scripts/release-sign.mjs';
import { checkRefusals, makeKey as makeTauriKey, trialConfig } from '../scripts/release-trial.mjs';
import { verifyUpdate } from '../scripts/verify-update.mjs';
import { DESKTOP } from '../scripts/version.mjs';
import { VERSION, checkedFixture, inFolder, installer, macArchive, makeKey, writeRelease } from './release-fixtures.mjs';

const env = { TAURI_SIGNING_PRIVATE_KEY: 'the private key', TAURI_SIGNING_PRIVATE_KEY_PASSWORD: 'its password' };
const names = releaseFiles(VERSION);

// `tauri signer sign` with a test's key, and what it was called with.
function fakeTauri(key) {
  const calls = [];
  return {
    calls,
    run(args, given) {
      calls.push({ args, given });
      const [, , , version, file] = args;
      writeFileSync(`${file}.sig`, key.sign(readFileSync(file), { version, file: basename(file) }));
    },
  };
}

test('both updates are signed for the version, the disk image is not', () =>
  inFolder((folder) => {
    const key = makeKey();
    const { calls, run } = fakeTauri(key);
    writeFileSync(join(folder, names.installer), installer());
    writeFileSync(join(folder, names.macUpdate), macArchive());
    writeFileSync(join(folder, names.diskImage), 'the disk image');
    signUpdates(folder, { version: VERSION, checked: checkedFixture() }, env, run);
    assert.deepEqual(calls.map(({ args }) => args), [
      ['signer', 'sign', '--app-version', VERSION, join(folder, names.installer)],
      ['signer', 'sign', '--app-version', VERSION, join(folder, names.macUpdate)],
    ]);
    assert.deepEqual(readdirSync(folder).filter((name) => name.endsWith('.sig')).sort(), [names.macUpdateSignature, names.installerSignature].sort());
    for (const { args, given } of calls) {
      assert.equal(given, env, 'the key goes through the environment');
      assert.ok(!args.join(' ').includes('the private key') && !args.join(' ').includes('its password'), 'and is on no command line');
    }
  }));

test('a stale or unchecked package stops both signatures before the signer runs', () =>
  inFolder((folder) => {
    const { calls, run } = fakeTauri(makeKey());
    const sign = checked => signUpdates(folder, { version: VERSION, checked }, env, run);
    for (const name of [names.installer, names.macUpdate]) {
      writeFileSync(join(folder, names.installer), installer());
      writeFileSync(join(folder, names.macUpdate), macArchive());
      assert.throws(() => sign({}), /does not match a package/);
      writeFileSync(join(folder, name), name === names.installer ? installer('0.1.0') : macArchive('0.1.0'));
      assert.throws(() => sign(checkedFixture()), /does not match a package/);
    }
    assert.deepEqual(calls, []);
  }));

test('without the key, or over a signature that is there, nothing is signed', () =>
  inFolder((folder) => {
    const file = join(folder, names.installer);
    const { calls, run } = fakeTauri(makeKey());
    writeFileSync(file, installer());
    assert.throws(() => signFile(file, VERSION, {}, run), /no TAURI_SIGNING_PRIVATE_KEY here/);
    assert.throws(() => signFile(file, VERSION, { ...env, TAURI_SIGNING_PRIVATE_KEY: '' }, run), /no TAURI_SIGNING_PRIVATE_KEY here/);
    writeFileSync(`${file}.sig`, 'an old one');
    assert.throws(() => signFile(file, VERSION, env, run), /has a signature already/);
    assert.deepEqual(calls, []);
  }));

test('a signer that leaves no signature is an error', () =>
  inFolder((folder) => {
    const file = join(folder, names.installer);
    writeFileSync(file, installer());
    assert.throws(() => signFile(file, VERSION, env, () => {}), /left no .*\.sig/);
  }));

test("what the signer says doesn't tell the key or its password, not a line of them either", () => {
  const inside = 'untrusted comment: rsign encrypted secret key\nTHESECRETLINE\n';
  const own = { TAURI_SIGNING_PRIVATE_KEY: Buffer.from(inside).toString('base64'), TAURI_SIGNING_PRIVATE_KEY_PASSWORD: 'the password' };
  const said = `can't use ${own.TAURI_SIGNING_PRIVATE_KEY}: bad line THESECRETLINE, tried "the password"`;
  assert.equal(withoutSecrets(said, own), 'can\'t use ***: bad line ***, tried "***"');
  assert.equal(withoutSecrets('no such file', {}), 'no such file');
});

test("a trial's app has a name, an identity and a key of its own, and looks for updates only on its computer", () => {
  const real = appConfig();
  const trial = trialConfig('THE KEY');
  assert.notEqual(trial.productName, real.product);
  assert.notEqual(trial.identifier, real.identifier);
  // (With this ending the app would never update itself: identity.rs.)
  assert.ok(!trial.identifier.endsWith('.dev'));
  assert.equal(trial.plugins.updater.pubkey, 'THE KEY');
  assert.deepEqual(trial.plugins.updater.endpoints.map((address) => new URL(address).hostname), ['127.0.0.1']);
});

test('the refusals are proven one by one, on copies', () =>
  inFolder((folder) => {
    const key = makeKey();
    const other = makeKey();
    writeRelease(folder, key);
    const before = Object.fromEntries(readdirSync(folder).map((name) => [name, readFileSync(join(folder, name), 'utf8')]));
    const sign = (file, version, { TAURI_SIGNING_PRIVATE_KEY: which }) =>
      writeFileSync(`${file}.sig`, (which === 'other' ? other : key).sign(readFileSync(file), { version }));
    const about = {
      version: VERSION, pubkey: key.pubkey, checked: checkedFixture(),
      env: { TAURI_SIGNING_PRIVATE_KEY: 'own' }, otherKey: { TAURI_SIGNING_PRIVATE_KEY: 'other' },
    };
    checkRefusals(folder, about, sign);
    assert.deepEqual(Object.fromEntries(readdirSync(folder).map((name) => [name, readFileSync(join(folder, name), 'utf8')])), before);
    // One that is taken after all is an error, and so is a good release that isn't.
    assert.throws(() => checkRefusals(folder, about, (file, version) => sign(file, version, about.env)), /signed with another key: nobody refused it/);
    assert.throws(() => checkRefusals(folder, { ...about, pubkey: other.pubkey }, sign), /a release as it is: .*another key/);
  }));

// Only where the pinned CLI is installed (the release's builds run `npm ci` first).
const cli = existsSync(join(DESKTOP, 'node_modules/@tauri-apps/cli'));
test('the pinned Tauri CLI makes keys and signatures the app takes', { skip: !cli && 'npm ci installs the CLI' }, () =>
  inFolder((folder) => {
    const { pubkey, env: own } = makeTauriKey();
    const file = join(folder, names.installer);
    const data = installer();
    writeFileSync(file, data);
    signFile(file, VERSION, { ...process.env, ...own });
    const signature = readFileSync(`${file}.sig`, 'utf8');
    assert.equal(verifyUpdate({ data, signature, pubkey, version: VERSION }).file, names.installer);
    assert.throws(() => verifyUpdate({ data, signature, pubkey: makeKey().pubkey, version: VERSION }), /another key/);
  }));
