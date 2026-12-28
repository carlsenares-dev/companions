// What only a trial of the release workflow does: a throwaway key for its updates, and the proof that
// a wrong release is refused, with files as they really come out of the builds.
//
//   node scripts/release-trial.mjs key <folder>
//
// makes <folder>/config/trial.json, the configuration the trial is built with (`--config`), and
// <folder>/key/, the private key and its password for the job that signs, and tells their hashes (the
// job's outputs config_sha256, key_sha256 and attempt). The app gets a name and an identity of its
// own, so a trial's installer and app never touch an installed Companions, and it looks for updates
// only on the computer it runs on.
//
//   node scripts/release-trial.mjs refusals <folder> --config <file>
//
// takes a trial's finished files and spoils a copy of them, one way at a time: an update signed with
// another key, one changed after it was signed, one signed for another version, and a system left out.
// Exit code 1 unless each is refused for that reason. It also hands over the release's hashes
// and the wrong-key and older-version signatures for the native trial. The trial key comes from
// the environment, as for release-sign.mjs.

import { randomBytes } from 'node:crypto';
import { copyFileSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { writeLatestJson } from './latest-json.mjs';
import { appConfig, command, handOver, options, outputs, parcel, releaseFiles } from './release-files.mjs';
import { signFile, tauri } from './release-sign.mjs';
import { currentVersion } from './version.mjs';

export const TRIAL_ORIGIN = 'http://127.0.0.1:8765';
export const BASELINE = '0.0.0';
export const OLDER = `${BASELINE}-older`;
// (Longer than it has to be: scripts/release-build.mjs, IN_PIECES.)
export const trialFeed = version => `/a-trial-release-that-nobody-gets/${version}/latest.json`;

/** The trial's changes to tauri.conf.json. */
export const trialConfig = (pubkey) => ({
  productName: 'CompanionsTrial',
  identifier: 'io.github.ares-empire.companions.trial',
  plugins: { updater: {
    pubkey,
    endpoints: [TRIAL_ORIGIN + trialFeed('{{current_version}}')],
    dangerousInsecureTransportProtocol: true,
  } },
});

/** Makes a key pair with the Tauri CLI: { pubkey, env }, `env` being what release-sign.mjs reads. */
export function makeKey(run = tauri) {
  const folder = mkdtempSync(join(tmpdir(), 'companions-key-'));
  try {
    const file = join(folder, 'key');
    const password = randomBytes(24).toString('hex');
    run(['signer', 'generate', '--ci', '--password', password, '--write-keys', file]);
    return {
      pubkey: readFileSync(`${file}.pub`, 'utf8').trim(),
      env: { TAURI_SIGNING_PRIVATE_KEY: readFileSync(file, 'utf8').trim(), TAURI_SIGNING_PRIVATE_KEY_PASSWORD: password },
    };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** The ways to spoil a release, and why each has to be refused. */
export function spoilt({ version, product, env, otherKey }, sign = signFile) {
  const { installer, macUpdate } = releaseFiles(version, product);
  const resign = (file, forVersion, key) => {
    rmSync(`${file}.sig`);
    sign(file, forVersion, { ...process.env, ...key });
  };
  return [
    { what: 'signed with another key', why: /signed with another key/, spoil: (folder) => resign(join(folder, installer), version, otherKey) },
    {
      what: 'changed after it was signed',
      why: /doesn't fit the file/,
      spoil(folder) {
        const file = join(folder, macUpdate);
        const data = readFileSync(file);
        data[data.length >> 1] ^= 1;
        writeFileSync(file, data);
      },
    },
    { what: 'signed for another version', why: /signed for version 99\.0\.0/, spoil: (folder) => resign(join(folder, macUpdate), '99.0.0', env) },
    {
      what: 'without the Mac',
      why: /macOS: expected one signed/,
      spoil(folder) {
        rmSync(join(folder, macUpdate));
        rmSync(join(folder, `${macUpdate}.sig`));
      },
    },
  ];
}

/** Throws unless every spoilt copy of the release in `folder` is refused, for its reason. */
export function checkRefusals(folder, { version, product, pubkey, env, otherKey, checked }, sign) {
  const write = (files) => writeLatestJson(files, { version, pubkey, checked, url: TRIAL_ORIGIN });
  for (const { what, why, spoil } of [{ what: 'as it is' }, ...spoilt({ version, product, env, otherKey }, sign)]) {
    const copy = mkdtempSync(join(tmpdir(), 'companions-spoilt-'));
    try {
      cpSync(folder, copy, { recursive: true });
      rmSync(join(copy, 'latest.json'), { force: true });
      spoil?.(copy);
      let refused;
      try {
        write(copy);
      } catch (e) {
        refused = e.message;
      }
      if (why ? !why.test(refused ?? '') : refused) throw new Error(`a release ${what}: ${refused ?? 'nobody refused it'}`);
      console.log(`A release ${what}: ${refused ?? 'taken'}`);
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
  }
}

// The native app gets the unchanged release bytes with either of these signatures.
// The HTTP server also serves a copy with one byte changed and the original signature.
function nativeSignatures(folder, { version, product, env, otherKey }) {
  const { installer, macUpdate } = releaseFiles(version, product);
  const scratch = mkdtempSync(join(tmpdir(), 'companions-native-signatures-'));
  try {
    const resign = (name, forVersion, key) => {
      const file = join(scratch, name);
      copyFileSync(join(folder, name), file);
      signFile(file, forVersion, { ...process.env, ...key });
      const signature = readFileSync(`${file}.sig`, 'utf8').trim();
      rmSync(`${file}.sig`);
      return signature;
    };
    return Object.fromEntries([installer, macUpdate].map(name => [name, {
      wrongKey: resign(name, version, otherKey),
      older: resign(name, OLDER, env),
    }]));
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

await command(import.meta.url, (argv) => {
  const { args, config } = options(argv, ['config']);
  const [what, folder] = args;
  if (args.length !== 2 || !['key', 'refusals'].includes(what) || (what === 'refusals' && !config)) {
    throw new Error('usage: node scripts/release-trial.mjs key <folder> | refusals <folder> --config <file>');
  }
  if (what === 'key') {
    const { pubkey, env } = makeKey();
    for (const part of ['config', 'key']) mkdirSync(join(folder, part), { recursive: true });
    writeFileSync(join(folder, 'config/trial.json'), `${JSON.stringify(trialConfig(pubkey), null, 2)}\n`);
    writeFileSync(join(folder, 'key/key'), env.TAURI_SIGNING_PRIVATE_KEY, { mode: 0o600 });
    writeFileSync(join(folder, 'key/password'), env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD, { mode: 0o600 });
    const { sha256: configHash, attempt } = handOver(join(folder, 'config'), parcel('trial-config'));
    const { sha256: keyHash } = handOver(join(folder, 'key'), parcel('trial-key'));
    outputs({ config_sha256: configHash, key_sha256: keyHash, attempt });
  } else {
    const { product, pubkey } = appConfig(config);
    const env = Object.fromEntries(['TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD'].map((name) => [name, process.env[name]]));
    const version = currentVersion();
    const trial = { version, product, pubkey, env, otherKey: makeKey().env };
    checkRefusals(folder, trial);
    const { sha256, attempt } = handOver(folder, parcel('trial-release', version, product));
    outputs({ sha256, attempt, native_signatures: JSON.stringify(nativeSignatures(folder, trial)) });
  }
});
