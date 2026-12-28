// What a release of the app consists of, and how files go from one job of the release workflow
// (.github/workflows/release-desktop.yml) to the next: each job tells the hashes of what it leaves,
// and the next one takes exactly those files, or none.
//
//   node scripts/release-files.mjs take <windows|macos|mac|trial-config|trial-key|trial-release> <folder>
//                                       [--into <folder>] [--config <file>]
//
// checks the folder an artifact was unpacked into against SHA256 and ATTEMPT (environment variables:
// the outputs of the job that made it), and with --into moves the files there. Exit code 0: they are
// what that job left, in this attempt of the run. 1: they aren't, and why.
//
// --config is a file laid over tauri.conf.json, as `tauri build --config` does: a trial's own name,
// identity and key (release-trial.mjs).

import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

import { DESKTOP, currentVersion } from './version.mjs';

const merged = (under, over) => {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return over;
  const all = under && typeof under === 'object' && !Array.isArray(under) ? { ...under } : {};
  for (const [key, value] of Object.entries(over)) all[key] = merged(all[key], value);
  return all;
};
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** What the scripts need from tauri.conf.json, with the `over` file laid over it. */
export function appConfig(over) {
  const conf = json(join(DESKTOP, 'src-tauri/tauri.conf.json'));
  const { productName, identifier, plugins } = over ? merged(conf, json(over)) : conf;
  return { product: productName, identifier, pubkey: plugins.updater.pubkey, endpoints: plugins.updater.endpoints };
}

/**
 * A release's files: these six, no other. The two people download, the two that installed copies
 * download (Windows: the installer again) with their signatures, and what tells the copies about them.
 */
export function releaseFiles(version, product = 'Companions') {
  const installer = `${product}_${version}_x64-setup.exe`;
  const macUpdate = `${product}_${version}_universal.app.tar.gz`;
  return {
    installer,
    installerSignature: `${installer}.sig`,
    diskImage: `${product}_${version}_universal.dmg`,
    macUpdate,
    macUpdateSignature: `${macUpdate}.sig`,
    manifest: 'latest.json',
  };
}

/** Where a published release's files are: what latest.json's addresses begin with. */
export const downloadUrl = (repo, version) => `https://github.com/${repo}/releases/download/v${version}`;

/** What each job leaves for the next ones, by the name `take` knows it under. */
export function parcel(name, version, product = 'Companions') {
  const release = releaseFiles(version, product);
  const { installer, diskImage, macUpdate } = release;
  const parcels = {
    windows: [installer],               // the build on Windows, unsigned
    macos: [`${product}.app.tar`],      // the build on macOS, unsigned
    mac: [diskImage, macUpdate],        // the Mac app, signed and packed
    'trial-config': ['trial.json'],
    'trial-key': ['key', 'password'],
    'trial-release': Object.values(release),
  };
  if (!Object.hasOwn(parcels, name)) throw new Error(`no such files: ${name} (one of ${Object.keys(parcels).join(', ')})`);
  return parcels[name];
}

export const sha256 = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');

// Only the native jobs can compare the packaged programs with their builds. Their outputs
// travel separately from the artifacts. Check the actual bytes again at each use on Linux.
export function checkedPackages(env = process.env) {
  return { ...JSON.parse(env.WINDOWS_SHA256 || '{}'), ...JSON.parse(env.MAC_SHA256 || '{}') };
}

export function checkPackage(name, data, checked) {
  if (createHash('sha256').update(data).digest('hex') !== checked[name]) {
    throw new Error(`${name} does not match a package checked by the native build`);
  }
}

/** Throws unless the folder holds exactly these names, each a plain file. */
export function holdsExactly(folder, names) {
  const found = readdirSync(folder).sort();
  const wanted = [...names].sort();
  if (found.join('\n') !== wanted.join('\n')) {
    throw new Error(`expected ${wanted.join(', ')} in ${folder}, found ${found.join(', ') || 'nothing'}`);
  }
  for (const name of names) {
    if (!lstatSync(join(folder, name)).isFile()) throw new Error(`${name} is not a plain file`);
  }
}

/** What the next job has to know about the files in `folder`: { sha256: <JSON>, attempt }. */
export function handOver(folder, names, attempt = process.env.GITHUB_RUN_ATTEMPT ?? '1') {
  holdsExactly(folder, names);
  return { sha256: JSON.stringify(Object.fromEntries(names.map((name) => [name, sha256(join(folder, name))]))), attempt };
}

/**
 * Throws unless `folder` holds what the other job handed over, and that was in this attempt of the
 * run: "Re-run failed jobs" keeps the files of the jobs that had worked, so a release could get files
 * of two builds.
 */
export function take({ folder, names, sha256: hashes, attempt, now = process.env.GITHUB_RUN_ATTEMPT ?? '1' }) {
  if (!hashes || !attempt) throw new Error(`the job before left nothing to check ${names.join(', ')} against`);
  if (attempt !== now) {
    throw new Error(
      `${names.join(', ')}: made in attempt ${attempt} of this run, and this is attempt ${now}. A release's files come from one attempt: ` +
        'choose "Re-run all jobs", not only the failed ones.',
    );
  }
  const told = JSON.parse(hashes);
  if (Object.keys(told).sort().join('\n') !== [...names].sort().join('\n')) {
    throw new Error(`the job before handed over ${Object.keys(told).join(', ')}, not ${names.join(', ')}`);
  }
  holdsExactly(folder, names);
  for (const name of names) {
    const found = sha256(join(folder, name));
    if (found !== told[name]) throw new Error(`${name} is not the file the job before left: its SHA-256 is ${found}, not ${told[name]}`);
  }
}

/** A job's outputs, `{ name: value }`, for the workflow; shown in the log too. */
export function outputs(values) {
  const lines = Object.entries(values).map(([name, value]) => `${name}=${value}`);
  if (lines.some((line) => line.includes('\n'))) throw new Error('an output has to be one line');
  console.log(lines.join('\n'));
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join('\n')}\n`);
}

/** A script's own command line: runs `main` when the script was started, not when it is imported. */
export async function command(url, main) {
  if (!process.argv[1] || resolve(process.argv[1]) !== fileURLToPath(url)) return;
  try {
    await main(process.argv.slice(2));
  } catch (e) {
    const oneLine = e.message.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
    console.error(process.env.GITHUB_ACTIONS ? `::error::${oneLine}` : e.message);
    process.exitCode = 1;
  }
}

/** The command line's words and its `--name value` options. */
export function options(args, names) {
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: Object.fromEntries(names.map((name) => [name, { type: 'string' }])),
  });
  return { args: positionals, ...values };
}

await command(import.meta.url, (argv) => {
  const { args, config, into } = options(argv, ['config', 'into']);
  const [what, name, folder] = args;
  if (what !== 'take' || !folder || args.length > 3) {
    throw new Error('usage: node scripts/release-files.mjs take <files> <folder> [--into <folder>] [--config <file>]');
  }
  // (A trial's configuration comes like this too, and isn't read before it is checked.)
  const names = parcel(name, currentVersion(), config ? appConfig(config).product : undefined);
  take({ folder, names, sha256: process.env.SHA256, attempt: process.env.ATTEMPT });
  if (into) {
    mkdirSync(into, { recursive: true });
    for (const file of names) {
      if (existsSync(join(into, file))) throw new Error(`${file} is in ${into} already`);
      renameSync(join(folder, file), join(into, file));
    }
  }
  console.log(`${names.join(', ')}: as the job before left ${names.length > 1 ? 'them' : 'it'}`);
});
