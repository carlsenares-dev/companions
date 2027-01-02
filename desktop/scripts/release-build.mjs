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
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { appConfig, command, handOver, options, outputs, parcel, releaseFiles, sha256 } from './release-files.mjs';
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
    return { program: join(target, 'universal-apple-darwin/release/companions'), bundle };
  }
  throw new Error(`no such system: ${system} (windows or macos)`);
}

/** Up to this long a text can be missing from an Intel Mac's program though the app has it: the compiler puts it into the code, eight
 * letters at a time (seen with 60 and rustc 1.99; 82 stayed whole). */
export const IN_PIECES = 64;

/** What only a program built for the live test has in it (src-tauri/src/macos/no_card.rs). */
export const LIVE_TEST = 'Companions/only the build for the live test can draw its pages without the graphics card/';

// The version string used by Tauri's package_info (lib.rs), including the terminator so
// that a prerelease or a longer patch number cannot pass as this version.
function checkProgram(program, bytes, { pubkey, endpoints, version }) {
  if (!bytes.includes(`Companions/version/${version}\0`)) throw new Error(`${program} is not version ${version}`);
  if (bytes.includes(LIVE_TEST)) throw new Error(`${program} was built for the live test, with what no app may have that people get`);
  if (!pubkey || !bytes.includes(pubkey)) {
    throw new Error(`${program} doesn't have the updater's public key of this configuration in it: it would refuse this release's updates`);
  }
  if (endpoints[0]?.length <= IN_PIECES) throw new Error(`the update address ${endpoints[0]} is too short to be looked for in the program: make it longer than ${IN_PIECES} letters`);
  if (endpoints.length !== 1 || !bytes.includes(endpoints[0])) throw new Error(`${program} lacks the configured update address`);
}

function checkWindows(installer, program, config, run) {
  // Tauri 2.12.4's patch_binary (tauri-bundler/src/bundle.rs) sets the first bundle
  // marker for NSIS and restores the loose file afterwards. No other byte can change.
  const expected = readFileSync(program);
  const marker = expected.indexOf('__TAURI_BUNDLE_TYPE_VAR_UNK');
  if (marker < 0) throw new Error('the built program lacks the Tauri bundle marker');
  expected.write('__TAURI_BUNDLE_TYPE_VAR_NSS', marker);
  // Extract to stdout. Multiple copies would concatenate and fail the byte comparison.
  const bytes = run('7z', ['x', '-tNSIS', '-so', installer, 'companions.exe'], { maxBuffer: 1 << 28 });
  if (!bytes.equals(expected)) throw new Error('the installer does not contain the built companions.exe');
  checkProgram(program, bytes, config);
  for (const file of [program, installer]) {
    const read = '[System.Diagnostics.FileVersionInfo]::GetVersionInfo($env:VERSION_FILE).ProductVersion';
    const version = run('pwsh', ['-NoProfile', '-NonInteractive', '-Command', read], {
      env: { ...process.env, VERSION_FILE: file },
    }).toString().trim();
    if (version !== config.version) throw new Error(`${file} has ProductVersion ${version}, expected ${config.version}`);
  }
}

function checkMac(bundle, program, config, run) {
  const packed = join(bundle, 'Contents/MacOS/companions');
  const digest = sha256(program);
  if (sha256(packed) !== digest) throw new Error('the Mac bundle does not contain the built program');
  const work = mkdtempSync(join(tmpdir(), 'companions-slices-'));
  try {
    for (const [arch, target] of [['arm64', 'aarch64'], ['x86_64', 'x86_64']]) {
      const slice = join(work, arch);
      run('lipo', [packed, '-thin', arch, '-output', slice]);
      const bytes = readFileSync(slice);
      const built = join(config.target ?? TARGET, `${target}-apple-darwin/release/companions`);
      if (!bytes.equals(readFileSync(built))) throw new Error(`the Mac bundle differs from the ${arch} build`);
      checkProgram(arch, bytes, config);
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  return digest;
}

/** Puts the build's one file into `out`; returns what the next job has to know about it. */
export function pickBuild(config, run = execFileSync) {
  const { system, out, product, version, target } = config;
  const { program, bundle } = built(system, config, target);
  for (const path of [program, bundle]) if (!existsSync(path)) throw new Error(`the build left no ${path}`);
  mkdirSync(out, { recursive: true });
  if (readdirSync(out).length) throw new Error(`${out} isn't empty`);
  const names = parcel(system, version, product);
  const file = join(out, names[0]);
  if (system === 'windows') {
    copyFileSync(bundle, file);
    checkWindows(file, program, config, run);
    return handOver(out, names);
  }
  const executable = checkMac(bundle, program, config, run);
  execFileSync('tar', ['-cf', file, '-C', join(bundle, '..'), `${product}.app`], { env: { ...process.env, COPYFILE_DISABLE: '1' } });
  return { ...handOver(out, names), executable };
}

await command(import.meta.url, (argv) => {
  const { args, config } = options(argv, ['config']);
  const [system, out] = args;
  if (!out || args.length > 2) throw new Error('usage: node scripts/release-build.mjs <windows|macos> <folder> [--config <file>]');
  outputs(pickBuild({ system, out, ...appConfig(config), version: currentVersion() }));
});
