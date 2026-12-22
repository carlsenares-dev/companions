// Which files a release has, and how they go from job to job (scripts/release-files.mjs).

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { appConfig, handOver, parcel, releaseFiles, take } from '../scripts/release-files.mjs';
import { DESKTOP, currentVersion } from '../scripts/version.mjs';
import { inFolder } from './release-fixtures.mjs';

const names = parcel('mac', '0.2.0');
const fill = (folder) => names.forEach((name) => writeFileSync(join(folder, name), `this is ${name}`));

test('a release is these six files', () => {
  assert.deepEqual(Object.values(releaseFiles('0.2.0')).sort(), [
    'Companions_0.2.0_universal.app.tar.gz',
    'Companions_0.2.0_universal.app.tar.gz.sig',
    'Companions_0.2.0_universal.dmg',
    'Companions_0.2.0_x64-setup.exe',
    'Companions_0.2.0_x64-setup.exe.sig',
    'latest.json',
  ]);
});

test('files are taken as the job before left them, in the same attempt', () =>
  inFolder((folder) => {
    fill(folder);
    const left = handOver(folder, names, '2');
    assert.equal(left.attempt, '2');
    assert.deepEqual(Object.keys(JSON.parse(left.sha256)), names);
    take({ folder, names, ...left, now: '2' });
  }));

test('files of another attempt of the run are not mixed in', () =>
  inFolder((folder) => {
    fill(folder);
    const left = handOver(folder, names, '1');
    assert.throws(() => take({ folder, names, ...left, now: '2' }), /made in attempt 1 of this run, and this is attempt 2.*Re-run all jobs/);
  }));

test('a changed, missing, extra or linked file stops it', () =>
  inFolder((root) => {
    let n = 0;
    const spoilt = (spoil) => {
      const folder = join(root, `${n++}`);
      mkdirSync(folder);
      fill(folder);
      const left = handOver(folder, names, '1');
      spoil(folder, left);
      return () => take({ folder, names, ...left, now: '1' });
    };
    assert.throws(spoilt((folder) => writeFileSync(join(folder, names[0]), 'something else')), /is not the file the job before left/);
    assert.throws(spoilt((folder) => writeFileSync(join(folder, 'one more'), '')), /found .*one more/);
    assert.throws(spoilt((folder, left) => { left.sha256 = JSON.stringify({ [names[0]]: JSON.parse(left.sha256)[names[0]] }); }), /handed over/);
    assert.throws(spoilt((folder, left) => { left.sha256 = ''; }), /left nothing to check/);
    assert.throws(spoilt((folder, left) => { left.attempt = ''; }), /left nothing to check/);
    const empty = join(root, 'empty');
    mkdirSync(empty);
    assert.throws(() => handOver(empty, names), /found nothing/);
    if (process.platform !== 'win32') {
      const linked = join(root, 'linked');
      mkdirSync(linked);
      names.forEach((name) => symlinkSync(join(root, '0', name), join(linked, name)));
      assert.throws(() => handOver(linked, names), /not a plain file/);
    }
  }));

test("a trial's configuration lies over the app's, and only where it says something", () =>
  inFolder((folder) => {
    const over = join(folder, 'trial.json');
    writeFileSync(over, JSON.stringify({ productName: 'Other', plugins: { updater: { endpoints: ['https://127.0.0.1/x'] } } }));
    const { product, pubkey, endpoints, identifier } = appConfig(over);
    assert.deepEqual({ product, endpoints }, { product: 'Other', endpoints: ['https://127.0.0.1/x'] });
    assert.deepEqual({ pubkey, identifier }, { pubkey: appConfig().pubkey, identifier: appConfig().identifier });
    assert.equal(appConfig().product, 'Companions');
  }));

test('the command line checks an artifact and moves its files on', () =>
  inFolder((root) => {
    const folder = join(root, 'mac');
    const release = join(root, 'release');
    mkdirSync(folder);
    const mac = parcel('mac', currentVersion());
    mac.forEach((name) => writeFileSync(join(folder, name), name));
    const { sha256, attempt } = handOver(folder, mac, '3');
    const run = (env) =>
      spawnSync(process.execPath, [join(DESKTOP, 'scripts/release-files.mjs'), 'take', 'mac', folder, '--into', release], {
        encoding: 'utf8',
        env: { ...process.env, GITHUB_ACTIONS: '', SHA256: sha256, ATTEMPT: attempt, GITHUB_RUN_ATTEMPT: '3', ...env },
      });
    const mixed = run({ GITHUB_RUN_ATTEMPT: '4' });
    assert.equal(mixed.status, 1);
    assert.match(mixed.stderr, /attempt 3 of this run, and this is attempt 4/);
    const taken = run();
    assert.equal(taken.status, 0, taken.stderr);
    assert.deepEqual(readdirSync(release).sort(), [...mac].sort());
    assert.equal(readFileSync(join(release, mac[0]), 'utf8'), mac[0]);
  }));
