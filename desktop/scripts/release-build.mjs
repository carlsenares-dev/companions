// What a build of the app leaves for the release workflow's next jobs. The build runs the code of all
// its crates and packages, so it gets no secret and signs nothing; the other jobs treat what it leaves
// as data and never start it.
//
//   node scripts/release-build.mjs <windows|macos> <folder> [--config <file>]
//
// after `tauri build`: puts the Windows installer, or the Mac app as a tar (an artifact alone loses
// which files may run, and links), into the folder, new or empty, and tells its hash (the job's
// outputs sha256 and attempt). It stops when the built program doesn't have the public key in it that
// this release's signatures will be checked against. --config: a trial's (release-files.mjs).

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { appConfig, command, handOver, options, outputs, parcel, releaseFiles } from './release-files.mjs';
import { DESKTOP, currentVersion } from './version.mjs';

const TARGET = join(DESKTOP, 'src-tauri/target');

/** Where `tauri build` puts things: the program, and what is taken from the bundles. */
export function built(system, { product, version }, target = TARGET) {
  if (system === 'windows') {
    return {
      program: join(target, 'release/companions.exe'),
      bundle: join(target, 'release/bundle/nsis', releaseFiles(version, product).installer),
    };
  }
  if (system === 'macos') {
    const bundle = join(target, 'universal-apple-darwin/release/bundle/macos', `${product}.app`);
    return { program: join(bundle, 'Contents/MacOS/companions'), bundle };
  }
  throw new Error(`no such system: ${system} (windows or macos)`);
}

/** Puts the build's one file into `out`; returns what the next job has to know about it. */
export function pickBuild({ system, out, product, version, pubkey, target }) {
  const { program, bundle } = built(system, { product, version }, target);
  for (const path of [program, bundle]) if (!existsSync(path)) throw new Error(`the build left no ${path}`);
  if (!readFileSync(program).includes(pubkey)) {
    throw new Error(`${program} doesn't have the updater's public key of this configuration in it: it would refuse this release's updates`);
  }
  mkdirSync(out, { recursive: true });
  if (readdirSync(out).length) throw new Error(`${out} isn't empty`);
  const names = parcel(system, version, product);
  if (system === 'windows') copyFileSync(bundle, join(out, names[0]));
  else execFileSync('tar', ['-cf', join(out, names[0]), '-C', join(bundle, '..'), `${product}.app`], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
  return handOver(out, names);
}

await command(import.meta.url, (argv) => {
  const { args, config } = options(argv, ['config']);
  const [system, out] = args;
  if (!out || args.length > 2) throw new Error('usage: node scripts/release-build.mjs <windows|macos> <folder> [--config <file>]');
  const { product, pubkey } = appConfig(config);
  outputs(pickBuild({ system, out, product, pubkey, version: currentVersion() }));
});
