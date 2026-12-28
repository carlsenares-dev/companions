// Signs a release's updates with the updater's private key: the one key every installed copy trusts,
// and that nobody can take back. This is the only script that gets to see it. All it does with it is
// hand it to Tauri's own `tauri signer sign`, which runs none of the app's code and none of its build.
//
//   node scripts/release-sign.mjs <folder> [--config <file>]
//
// The folder holds the Windows installer and the Mac's .app.tar.gz; each gets its `.sig` beside it, for
// this version. The key and its password come from the environment, TAURI_SIGNING_PRIVATE_KEY and
// TAURI_SIGNING_PRIVATE_KEY_PASSWORD, never from the command line, where other programs can read them.
// Whether it was the right key is checked afterwards, without it (latest-json.mjs). --config: a
// trial's (release-files.mjs).

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { appConfig, checkedPackages, checkPackage, command, options, releaseFiles } from './release-files.mjs';
import { DESKTOP, currentVersion } from './version.mjs';

const TAURI = join(DESKTOP, 'node_modules/@tauri-apps/cli/tauri.js');

// What the CLI says about a key it can't use could have the key in it. (GitHub hides a secret in a log only as it was
// stored, not a line of it or what is inside.)
export function withoutSecrets(text, { TAURI_SIGNING_PRIVATE_KEY: key = '', TAURI_SIGNING_PRIVATE_KEY_PASSWORD: password = '' }) {
  const inside = Buffer.from(key, 'base64').toString('utf8');
  const parts = [key, password, ...key.split('\n'), ...inside.split('\n')].map((part) => part.trim()).filter(Boolean);
  return parts.sort((a, b) => b.length - a.length).reduce((said, part) => said.replaceAll(part, '***'), text);
}

/** Runs the pinned Tauri CLI. (Not through npx, which fetches a package it doesn't find.) */
export function tauri(args, env = process.env) {
  if (!existsSync(TAURI)) throw new Error('the Tauri CLI is missing: npm ci --ignore-scripts');
  const { status, stderr, error } = spawnSync(process.execPath, [TAURI, ...args], { env, stdio: ['ignore', 'ignore', 'pipe'] });
  if (error || status !== 0) throw new Error(`tauri ${args[0]} ${args[1]} failed: ${withoutSecrets(error?.message ?? stderr.toString().trim(), env)}`);
}

/** Signs one file for `version`, into `<file>.sig`. `run` is `tauri`, or a test's. */
export function signFile(file, version, env = process.env, run = tauri) {
  if (!env.TAURI_SIGNING_PRIVATE_KEY) {
    throw new Error('there is no TAURI_SIGNING_PRIVATE_KEY here: it belongs to the environment "release" (desktop/README.md, Releasing)');
  }
  if (existsSync(`${file}.sig`)) throw new Error(`${file} has a signature already`);
  run(['signer', 'sign', '--app-version', version, file], env);
  if (!existsSync(`${file}.sig`)) throw new Error(`tauri signer sign left no ${file}.sig`);
}

/** Signs both updates in `folder`. */
export function signUpdates(folder, { version, product, checked = checkedPackages() }, env, run) {
  const { installer, macUpdate } = releaseFiles(version, product);
  for (const name of [installer, macUpdate]) checkPackage(name, readFileSync(join(folder, name)), checked);
  for (const name of [installer, macUpdate]) signFile(join(folder, name), version, env, run);
}

await command(import.meta.url, (argv) => {
  const { args, config } = options(argv, ['config']);
  if (args.length !== 1) throw new Error('usage: node scripts/release-sign.mjs <folder> [--config <file>]');
  const version = currentVersion();
  signUpdates(args[0], { version, product: appConfig(config).product });
  console.log(`Signed both updates for ${version}`);
});
