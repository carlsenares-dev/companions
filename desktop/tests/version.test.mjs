// The app's version is written in five files (scripts/version.mjs): they must agree, and setting
// a new one changes only the version lines.

import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { DESKTOP, currentVersion, readVersions, setVersion } from '../scripts/version.mjs';

const FILES = ['package.json', 'package-lock.json', 'src-tauri/tauri.conf.json', 'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock'];

test('package.json, package-lock.json, tauri.conf.json, Cargo.toml and Cargo.lock agree', () => {
  const version = currentVersion();
  assert.match(version, /^\d+\.\d+\.\d+/);
  assert.deepEqual(readVersions().map((v) => v.file), FILES);
});

test('setting a version changes only the version lines, in all five files', () => {
  const root = mkdtempSync(join(tmpdir(), 'companions-version-'));
  try {
    for (const file of FILES) cpSync(join(DESKTOP, file), join(root, file));
    const before = currentVersion(root);
    setVersion('12.3.4-rc.1', root);
    assert.equal(currentVersion(root), '12.3.4-rc.1');
    for (const file of FILES) {
      const old = readFileSync(join(DESKTOP, file), 'utf8').split('\n');
      const now = readFileSync(join(root, file), 'utf8').split('\n');
      assert.equal(now.length, old.length, file);
      const changed = now.filter((l, i) => l !== old[i]);
      // package-lock.json has the version twice (the lock and its root package).
      assert.equal(changed.length, file === 'package-lock.json' ? 2 : 1, `${file}: ${changed.join(' | ')}`);
      assert.ok(changed.every((l) => l.includes('12.3.4-rc.1') && l.includes('version')), file);
    }
    // The Rust toolchain line is not the package's version.
    assert.match(readFileSync(join(root, 'src-tauri/Cargo.toml'), 'utf8'), /^rust-version = "1\.\d+"$/m);
    setVersion(before, root);
    for (const file of FILES) {
      assert.equal(readFileSync(join(root, file), 'utf8'), readFileSync(join(DESKTOP, file), 'utf8'), `${file} back as it was`);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a version that is not one is refused before anything is written', () => {
  const root = mkdtempSync(join(tmpdir(), 'companions-version-'));
  try {
    for (const file of FILES) cpSync(join(DESKTOP, file), join(root, file));
    for (const bad of ['', '1.2', 'v1.2.3', '1.2.3.4', '01.2.3', 'latest']) {
      assert.throws(() => setVersion(bad, root), /not a version/, bad);
    }
    for (const file of FILES) {
      assert.equal(readFileSync(join(root, file), 'utf8'), readFileSync(join(DESKTOP, file), 'utf8'), file);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
