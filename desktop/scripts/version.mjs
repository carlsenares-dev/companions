// The app's version. It is written in five files that must agree: package.json and
// package-lock.json here, and src-tauri/tauri.conf.json, Cargo.toml and Cargo.lock.
//
//   node scripts/version.mjs           prints it (and fails if the files disagree)
//   node scripts/version.mjs 0.2.0     sets it in all five (npm run set-version -- 0.2.0)
//
// Only the version lines change. `npm test` checks that the files agree, and the release
// workflow that the tag is v<version>.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DESKTOP = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?$/;

// npm writes these files as JSON.stringify(value, null, 2) plus a newline.
const npmJson = (place) => ({
  file: place.file,
  read: (text) => place.get(JSON.parse(text)),
  write(text, version) {
    const value = JSON.parse(text);
    if (`${JSON.stringify(value, null, 2)}\n` !== text) {
      throw new Error(`${place.file} is not formatted the way npm writes it; run npm install first`);
    }
    place.set(value, version);
    return `${JSON.stringify(value, null, 2)}\n`;
  },
});

// A file where one line holds the version: `pattern` matches exactly once, the version is its
// second group, between the first and the third.
const line = (file, pattern) => ({
  file,
  read(text) {
    const found = [...text.matchAll(new RegExp(pattern, 'gm'))];
    if (found.length !== 1) throw new Error(`${file}: expected one version line, found ${found.length}`);
    return found[0][2];
  },
  write(text, version) {
    this.read(text);
    return text.replace(new RegExp(pattern, 'm'), (_, before, _old, after) => `${before}${version}${after}`);
  },
});

const PLACES = [
  npmJson({
    file: 'package.json',
    get: (p) => p.version,
    set: (p, v) => { p.version = v; },
  }),
  npmJson({
    file: 'package-lock.json',
    get: (p) => (p.version === p.packages?.['']?.version ? p.version : `${p.version} / ${p.packages?.['']?.version}`),
    set: (p, v) => { p.version = v; p.packages[''].version = v; },
  }),
  // The top-level "version" (two spaces in); the config's other objects are indented further.
  line('src-tauri/tauri.conf.json', '^(  "version": ")([^"]*)(",?)$'),
  // The [package] table comes first; its version is the first line that starts with `version`.
  line('src-tauri/Cargo.toml', '^(\\[package\\]\\n(?:(?!\\[).*\\n)*?version = ")([^"]*)(")'),
  line('src-tauri/Cargo.lock', '^(\\[\\[package\\]\\]\\nname = "companions"\\nversion = ")([^"]*)(")'),
];

/** The version each file holds: [{ file, version }]. */
export function readVersions(root = DESKTOP) {
  return PLACES.map((place) => ({ file: place.file, version: place.read(readFileSync(join(root, place.file), 'utf8')) }));
}

/** The one version all files agree on; throws if they don't. */
export function currentVersion(root = DESKTOP) {
  const versions = readVersions(root);
  const distinct = new Set(versions.map((v) => v.version));
  if (distinct.size !== 1) {
    throw new Error(`the version files disagree:\n${versions.map((v) => `  ${v.file}: ${v.version}`).join('\n')}`);
  }
  return versions[0].version;
}

/** Writes `version` into every file (all are checked before any is written). */
export function setVersion(version, root = DESKTOP) {
  if (!SEMVER.test(version)) throw new Error(`not a version: ${version} (expected like 0.2.0)`);
  const updated = PLACES.map((place) => {
    const path = join(root, place.file);
    return { path, text: place.write(readFileSync(path, 'utf8'), version) };
  });
  for (const { path, text } of updated) writeFileSync(path, text);
  const now = currentVersion(root);
  if (now !== version) throw new Error(`wrote ${version} but the files say ${now}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const wanted = process.argv[2];
    if (wanted === undefined) {
      console.log(currentVersion());
    } else {
      const before = currentVersion();
      setVersion(wanted.replace(/^v/, ''));
      console.log(`${before} -> ${currentVersion()} in ${PLACES.map((p) => p.file).join(', ')}`);
    }
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
