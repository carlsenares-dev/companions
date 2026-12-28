// What the tests of a release are made of: keys and signatures as the Tauri CLI writes them (minisign's,
// in base64), a release's six files, and a GitHub that is only an object.

import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { writeLatestJson } from '../scripts/latest-json.mjs';
import { downloadUrl, releaseFiles } from '../scripts/release-files.mjs';

export const REPO = 'somebody/companions';
export const SHA = 'c0'.repeat(20);
export const OTHER_SHA = 'd1'.repeat(20);
export const VERSION = '0.2.0';

// The fake 7-Zip reads a named member, and the fake version reader reads ProductVersion.
export const address = 'https://example.com/made-up/companions/releases/latest/download/latest.json';
export const program = (version = VERSION, key = 'THE KEY', url = address) =>
  `code\0Companions/version/${version}\0${key}\0${url}\0__TAURI_BUNDLE_TYPE_VAR_UNK`;
export const installer = (version = VERSION, exe = program(version)) =>
  Buffer.from(JSON.stringify({ ProductVersion: version, 'companions.exe': exe.replace('VAR_UNK', 'VAR_NSS') }));
export const macArchive = (version = VERSION) => Buffer.from(JSON.stringify({ arm64: program(version), x86_64: program(version) }));
export function checkedFixture(version = VERSION, product) {
  const names = releaseFiles(version, product);
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  return { [names.installer]: digest(installer(version)), [names.macUpdate]: digest(macArchive(version)) };
}

const base64 = (...parts) => Buffer.concat(parts.map((part) => Buffer.from(part))).toString('base64');

/**
 * A key pair: `pubkey` as in tauri.conf.json, and `sign(data, { version, file })`, a .sig file's text.
 * `comment` replaces the whole signed comment, `kind` minisign's letters for how it was signed.
 */
export function makeKey() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const id = randomBytes(8);
  const raw = Buffer.from(publicKey.export({ format: 'jwk' }).x, 'base64url');
  const number = Buffer.from(id).reverse().toString('hex').toUpperCase();
  return {
    number,
    pubkey: base64(`untrusted comment: minisign public key: ${number}\n${base64('Ed', id, raw)}\n`),
    sign(data, { version, file = 'file', kind = 'ED', comment = `timestamp:1790000000\tfile:${file}${version ? `\tversion:${version}` : ''}` } = {}) {
      const signature = sign(null, kind === 'ED' ? createHash('blake2b512').update(data).digest() : Buffer.from(data), privateKey);
      const all = sign(null, Buffer.concat([signature, Buffer.from(comment)]), privateKey);
      return base64(
        `untrusted comment: signature from tauri secret key\n${base64(kind, id, signature)}\ntrusted comment: ${comment}\n${base64(all)}\n`,
      );
    },
  };
}

/** Runs `use` with a new folder, which is gone afterwards. */
export async function inFolder(use) {
  const folder = mkdtempSync(join(tmpdir(), 'companions-release-'));
  try {
    return await use(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Writes a whole release's files into `folder`, signed with `key`; returns their names. */
export function writeRelease(folder, key, { version = VERSION, repo = REPO, product } = {}) {
  const names = releaseFiles(version, product);
  writeFileSync(join(folder, names.installer), installer(version));
  writeFileSync(join(folder, names.diskImage), 'the disk image');
  writeFileSync(join(folder, names.macUpdate), macArchive(version));
  for (const [file, signature] of [[names.installer, names.installerSignature], [names.macUpdate, names.macUpdateSignature]]) {
    writeFileSync(join(folder, signature), key.sign(readFileSync(join(folder, file)), { version, file }));
  }
  writeLatestJson(folder, { version, pubkey: key.pubkey, url: downloadUrl(repo, version), checked: checkedFixture(version, product) });
  return names;
}

const MAIN = { type: 'branch', name: 'main' };
const TAGS = { type: 'tag', name: 'v*' };

/** An environment as the README asks for it. */
export const protectedEnvironment = ({ policies = [MAIN, TAGS], reviewers = 1, bypass = false } = {}) => ({
  policies,
  can_admins_bypass: bypass,
  protection_rules: [
    ...(reviewers ? [{ type: 'required_reviewers', reviewers: Array(reviewers).fill({ type: 'User' }) }] : []),
    { type: 'branch_policy' },
  ],
  deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
});

/**
 * A GitHub to ask instead of the real one (`ask`, as `github` in release-check.mjs). `tags` are
 * { name: commit }, or { name: { annotated: commit } }; `comparison` is how the commit stands to main;
 * `releases` are there already. `spoil(request, answer)` may throw for a request or change its answer.
 * `asked` has every request, `releases` what there is afterwards.
 */
/** A run of the workflow Test: by default all of it, by hand on main, passed. */
export const testRun = (how = {}) => ({ head_sha: SHA, head_branch: 'main', event: 'workflow_dispatch', status: 'completed', conclusion: 'success', html_url: 'https://github.com/the-tests', ...how });

export function fakeGitHub({
  repo = REPO, tags = {}, comparison = 'identical', releases = [], environments = { release: protectedEnvironment(), 'release-apple': protectedEnvironment({ reviewers: 0 }) },
  runs = [testRun()], spoil = (_request, answer) => answer,
} = {}) {
  const asked = [];
  const files = new Map();
  let id = 100;
  const missing = () => { throw Object.assign(new Error('gh: Not Found (HTTP 404)'), { missing: true }); };
  const api = `repos/${repo}/`;

  function answer({ method = 'GET', path, body, file, raw }) {
    const upload = /^https:\/\/uploads\.github\.com\/(\d+)\?name=(.*)$/.exec(path);
    if (upload && method === 'POST') {
      const asset = { id: id++, name: decodeURIComponent(upload[2]) };
      files.set(asset.id, readFileSync(file));
      releases.find((r) => r.id === Number(upload[1])).assets.push(asset);
      return asset;
    }
    if (!path.startsWith(api)) return missing();
    const [what, query = ''] = path.slice(api.length).split('?');
    let found;
    if ((found = /^git\/matching-refs\/tags\/(.*)$/.exec(what))) {
      return Object.entries(tags).filter(([name]) => name.startsWith(found[1])).map(([name, commit]) => ({
        ref: `refs/tags/${name}`,
        object: commit.annotated ? { type: 'tag', sha: `tag of ${commit.annotated}` } : { type: 'commit', sha: commit },
      }));
    }
    if ((found = /^git\/tags\/tag of (.*)$/.exec(what))) return { object: { type: 'commit', sha: found[1] } };
    if (/^compare\/main\.\.\./.test(what)) return { status: comparison };
    // (Whatever is asked for, all of them come: the script looks for itself.)
    if (what === 'actions/workflows/test.yml/runs') return { total_count: runs.length, workflow_runs: runs };
    if ((found = /^environments\/([\w-]+)(\/deployment-branch-policies)?$/.exec(what))) {
      const environment = environments[found[1]] ?? missing();
      return found[2] ? { branch_policies: environment.policies } : environment;
    }
    if (what === 'releases' && method === 'GET') {
      const page = Number(new URLSearchParams(query).get('page'));
      return releases.slice((page - 1) * 100, page * 100);
    }
    if (what === 'releases' && method === 'POST') {
      const release = { id: id++, assets: [], html_url: 'https://github.com/the-draft', ...body };
      release.upload_url = `https://uploads.github.com/${release.id}{?name,label}`;
      releases.push(release);
      return { ...release };
    }
    if ((found = /^releases\/assets\/(\d+)$/.exec(what)) && raw) return files.get(Number(found[1])) ?? missing();
    if ((found = /^releases\/(\d+)$/.exec(what))) {
      const release = releases.find((r) => r.id === Number(found[1])) ?? missing();
      if (method === 'PATCH') Object.assign(release, body);
      return { ...release };
    }
    return missing();
  }

  const ask = (request) => {
    asked.push(request);
    return spoil(request, answer(request), releases);
  };
  return { ask, asked, releases };
}
