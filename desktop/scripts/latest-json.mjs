// The updater's latest.json for a release: the version, and for each system the file it downloads
// and that file's signature. Installed copies read it from the latest release (updater.rs).
//
//   node scripts/latest-json.mjs <folder> <download URL>
//
// prints it. The folder holds the release's updater signatures (`<file>.sig`, as `tauri build`
// writes them next to each file); the download URL is where the release's files are, such as
// https://github.com/carlsenares-dev/companions/releases/download/v0.2.0. The release workflow runs
// it once, after every system's build is attached, so one file lists them all.

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { currentVersion } from './version.mjs';

// Which file each system downloads, by how its name ends, and the updater's names for the
// systems it serves (`{os}-{arch}`, tauri-plugin-updater). One universal app runs on both kinds
// of Mac.
export const SYSTEMS = [
  { name: 'Windows', file: '_x64-setup.exe', targets: ['windows-x86_64'] },
  { name: 'macOS', file: '_universal.app.tar.gz', targets: ['darwin-aarch64', 'darwin-x86_64'] },
];

/**
 * The version a signature was made for: `tauri build` writes it into the signed ("trusted")
 * comment, `timestamp:<t>\tfile:<name>\tversion:<v>`, read the way the updater plugin reads it.
 */
export function signedVersion(signature) {
  const text = Buffer.from(signature.trim(), 'base64').toString('utf8');
  const comment = text.split('\n').find((line) => line.startsWith('trusted comment: '));
  const field = comment?.slice('trusted comment: '.length).split('\t').find((f) => f.startsWith('version:'));
  return field?.slice('version:'.length);
}

/**
 * latest.json as an object. `signatures` maps each signed file's name to its `.sig` text. Every
 * system needs exactly one file of this version, signed for this version: installed copies refuse
 * anything else, so a mistake here would stop every update.
 */
export function latestJson({ version, url, signatures, date = new Date() }) {
  const platforms = {};
  for (const system of SYSTEMS) {
    const files = Object.keys(signatures).filter((name) => name.endsWith(system.file));
    if (files.length !== 1) {
      throw new Error(`${system.name}: expected one signed *${system.file}, found ${files.length} (${files.join(', ') || 'none'})`);
    }
    const [file] = files;
    if (!file.includes(`_${version}_`)) throw new Error(`${system.name}: ${file} is not version ${version}`);
    const signature = signatures[file].trim();
    const signed = signedVersion(signature);
    if (signed !== version) throw new Error(`${system.name}: ${file} was signed for version ${signed ?? '(none)'}, not ${version}`);
    for (const target of system.targets) {
      platforms[target] = { signature, url: `${url.replace(/\/+$/, '')}/${encodeURIComponent(file)}` };
    }
  }
  return { version, pub_date: date.toISOString(), platforms };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const [folder, url] = process.argv.slice(2);
    if (!folder || !url) throw new Error('usage: node scripts/latest-json.mjs <folder with the .sig files> <download URL>');
    const signatures = Object.fromEntries(
      readdirSync(folder)
        .filter((name) => name.endsWith('.sig'))
        .map((name) => [name.slice(0, -'.sig'.length), readFileSync(join(folder, name), 'utf8')]),
    );
    console.log(JSON.stringify(latestJson({ version: currentVersion(), url, signatures }), null, 2));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
