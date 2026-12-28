// The updater's latest.json for a release: the version, the oldest systems it runs on, and for each
// system the file it downloads and that file's signature. Installed copies read it from the latest
// release (updater.rs).
//
//   node scripts/latest-json.mjs <folder> <download URL> [--config <file>]
//
// writes <folder>/latest.json and prints it. The folder holds each system's update with its signature
// (`<file>.sig`) beside it; the download URL is where the release's files are, such as
// https://github.com/carlsenares-dev/companions/releases/download/v0.2.0. Each update is checked as
// an installed copy will check it (verify-update.mjs): unless every one passes, nothing is written
// and the exit code is 1. --config: a trial's configuration (release-files.mjs).

import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { appConfig, checkedPackages, checkPackage, command, options } from './release-files.mjs';
import { verifyUpdate } from './verify-update.mjs';
import { DESKTOP, currentVersion } from './version.mjs';

// Which file each system downloads, by how its name ends, and the updater's names for the
// systems it serves (`{os}-{arch}`, tauri-plugin-updater). One universal app runs on both kinds
// of Mac.
export const SYSTEMS = [
  { name: 'Windows', file: '_x64-setup.exe', targets: ['windows-x86_64'] },
  { name: 'macOS', file: '_universal.app.tar.gz', targets: ['darwin-aarch64', 'darwin-x86_64'] },
];

/**
 * The oldest macOS and Windows this release runs on, for the installed copies: one on an older system leaves
 * it alone (src-tauri/src/updater/needs.rs). Read from where the Mac bundle and the installer get it.
 */
export function minimumSystem(app = join(DESKTOP, 'src-tauri')) {
  const macos = JSON.parse(readFileSync(join(app, 'tauri.macos.conf.json'), 'utf8')).bundle?.macOS?.minimumSystemVersion;
  const builds = [...readFileSync(join(app, 'windows/hooks.nsh'), 'utf8').matchAll(/\$\{AtLeastBuild\} (\d+)/g)];
  if (!/^\d+(\.\d+){0,2}$/.test(macos ?? '')) throw new Error(`tauri.macos.conf.json: ${macos} is not a macOS version`);
  if (builds.length !== 1) throw new Error(`windows/hooks.nsh: expected one Windows build it asks for, found ${builds.length}`);
  return { macos, windows: `10.0.${builds[0][1]}` };
}

/** latest.json's text, as it is written. */
export const asText = (manifest) => `${JSON.stringify(manifest, null, 2)}\n`;

/**
 * latest.json as an object. `files` maps the name of each file that has a signature to
 * `{ data, signature }`: its bytes and its `.sig` text. Every system needs exactly one file of this
 * version, signed with the key whose public half is `pubkey`, over these bytes, for this version:
 * installed copies refuse anything else, so a mistake here would stop every update.
 */
export function latestJson({ version, url, files, pubkey, checked = checkedPackages(), date = new Date() }) {
  const platforms = {};
  for (const system of SYSTEMS) {
    const names = Object.keys(files).filter((name) => name.endsWith(system.file));
    if (names.length !== 1) {
      throw new Error(`${system.name}: expected one signed *${system.file}, found ${names.length} (${names.join(', ') || 'none'})`);
    }
    const [name] = names;
    if (!name.includes(`_${version}_`)) throw new Error(`${system.name}: ${name} is not version ${version}`);
    const signature = files[name].signature.trim();
    try {
      verifyUpdate({ data: files[name].data, signature, pubkey, version });
    } catch (e) {
      throw new Error(`${system.name}: installed copies would refuse ${name}: ${e.message}`);
    }
    for (const target of system.targets) {
      platforms[target] = { signature, url: `${url.replace(/\/+$/, '')}/${encodeURIComponent(name)}` };
    }
  }
  for (const [name, { data }] of Object.entries(files)) checkPackage(name, data, checked);
  return { version, pub_date: date.toISOString(), minimum_system: minimumSystem(), platforms };
}

/** The files in `folder` that have a signature beside them, as `latestJson` takes them. */
export function signedFiles(folder) {
  return Object.fromEntries(
    readdirSync(folder)
      .filter((name) => name.endsWith('.sig'))
      .map((sig) => {
        const name = sig.slice(0, -'.sig'.length);
        return [name, { data: readFileSync(join(folder, name)), signature: readFileSync(join(folder, sig), 'utf8') }];
      }),
  );
}

/** Writes `<folder>/latest.json` for the updates in it, and returns its text. */
export function writeLatestJson(folder, options) {
  const text = asText(latestJson({ ...options, files: signedFiles(folder) }));
  // (An old one here would belong to other files.)
  writeFileSync(join(folder, 'latest.json'), text, { flag: 'wx' });
  return text;
}

await command(import.meta.url, (argv) => {
  const { args, config } = options(argv, ['config']);
  const [folder, url] = args;
  if (!folder || !url || args.length > 2) {
    throw new Error('usage: node scripts/latest-json.mjs <folder with the updates and their .sig files> <download URL> [--config <file>]');
  }
  const { pubkey } = appConfig(config);
  process.stdout.write(writeLatestJson(folder, { version: currentVersion(), url, pubkey }));
});
