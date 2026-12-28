// Makes the draft release from finished files, and checks what GitHub then has. A person tries the
// draft and publishes it.
//
//   node scripts/release-draft.mjs <folder>
//
// The folder holds a release's six files (release-files.mjs), signed, with latest.json. The draft is
// new: when a release of this version exists, a draft too, or the version's tag names another commit,
// nothing is made. Until all its files have come back from GitHub as they were sent, with signatures
// an installed copy takes, the draft's title says "INCOMPLETE, delete": a run that ends half way, for
// whatever reason, leaves no draft that looks finished.
//
// Environment variables: GITHUB_REPOSITORY, GITHUB_SHA, GH_TOKEN (it may write), and NOTARIZED, `true`
// when the Mac app has Apple's ticket. Exit code 0: the draft is ready to be tried. 1: there is none, or an
// INCOMPLETE one.

import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { asText, latestJson, signedFiles } from './latest-json.mjs';
import { checkTag, github, noRelease } from './release-check.mjs';
import { appConfig, command, downloadUrl, holdsExactly, options, releaseFiles, sha256 } from './release-files.mjs';
import { currentVersion } from './version.mjs';

/** The draft's text. */
export function notes(notarized) {
  const mac =
    'macOS (13 or newer, Apple silicon and Intel): download the `universal.dmg` below, open it and drag Companions to Applications, then open Companions from there. ' +
    'The companions appear in a few seconds; the icon in the menu bar has the settings.' +
    (notarized
      ? ''
      : " This build isn't notarized yet: the first time, macOS says it can't check it. Open System Settings > Privacy & Security and click Open Anyway under Companions.");
  return [
    'Windows: download the `x64-setup.exe` below and run it. The companions appear when it finishes.',
    mac,
    'Installed copies update themselves.',
  ].join('\n\n');
}

/**
 * Throws unless `folder` holds a whole release: the six files, both updates signed for `version`
 * with the key in the app, and the latest.json that belongs to exactly them.
 */
export function checkRelease(folder, { repo, version, product, pubkey, checked }) {
  const names = releaseFiles(version, product);
  holdsExactly(folder, Object.values(names));
  const text = readFileSync(join(folder, names.manifest), 'utf8');
  const { pub_date: date } = JSON.parse(text);
  const expected = latestJson({ version, url: downloadUrl(repo, version), files: signedFiles(folder), pubkey, checked, date: new Date(date) });
  if (asText(expected) !== text) throw new Error("latest.json doesn't belong to these files");
}

// That GitHub has the draft as it was asked for.
function checkAbout(draft, about) {
  for (const [key, value] of Object.entries(about)) {
    if (value !== undefined && draft[key] !== value) throw new Error(`GitHub has another ${key} for the draft: ${draft[key]}, not ${value}`);
  }
}

// Everything the draft holds, by its id: a tag's name could mean another release.
function checkFiles({ repo, id, folder, release }, ask) {
  const draft = ask({ path: `repos/${repo}/releases/${id}` });
  const back = mkdtempSync(join(tmpdir(), 'companions-draft-'));
  try {
    for (const { id: asset, name } of draft.assets) {
      // (A name with a slash would leave the folder; no file of a release has one.)
      if (!/^[\w.-]+$/.test(name)) throw new Error(`the draft has a file with a strange name: ${name}`);
      writeFileSync(join(back, name), ask({ path: `repos/${repo}/releases/assets/${asset}`, raw: true }), { flag: 'wx' });
    }
    const names = Object.values(releaseFiles(release.version, release.product));
    holdsExactly(back, names);
    for (const name of names) {
      if (sha256(join(back, name)) !== sha256(join(folder, name))) throw new Error(`${name} came back from GitHub as another file`);
    }
    checkRelease(back, { repo, ...release });
  } finally {
    rmSync(back, { recursive: true, force: true });
  }
}

/**
 * Makes the draft release of the files in `folder` and returns its page's address. `ask` is `github`
 * (release-check.mjs), or a test's.
 */
export function makeDraft({ repo, sha, folder, version, product, pubkey, checked, notarized }, ask = github) {
  const tag = `v${version}`;
  const release = { version, product, pubkey, checked };
  checkRelease(folder, { repo, ...release });
  const tagged = checkTag({ repo, tag, sha }, ask);
  noRelease({ repo, tag }, ask);

  const title = `Companions ${tag}`;
  // (All of it with every request: GitHub takes the tag off a draft when a change doesn't name it.
  // A prerelease is never the "latest" release, which installed copies update to.)
  const about = { tag_name: tag, target_commitish: sha, draft: true, prerelease: version.includes('-') };
  // (Where the tag exists it says which commit it is, and GitHub doesn't use the target.)
  const kept = tagged ? { ...about, target_commitish: undefined } : about;
  let draft;
  try {
    draft = ask({ method: 'POST', path: `repos/${repo}/releases`, body: { ...about, name: `INCOMPLETE, delete: ${title}`, body: notes(notarized) } });
  } catch (e) {
    throw new Error(
      `${e.message}\nThe draft could not be made. GitHub also refuses it ("Not Found" or "Resource not accessible") when a file in ` +
        '.github/workflows on main has changed since this commit: release a newer commit then.',
    );
  }
  try {
    checkAbout(draft, kept);
    // ("https://uploads.github.com/…/assets{?name,label}")
    const upload = draft.upload_url.replace(/\{.*$/, '');
    for (const name of Object.values(releaseFiles(version, product))) {
      ask({ method: 'POST', path: `${upload}?name=${encodeURIComponent(name)}`, file: join(folder, name) });
    }
    checkFiles({ repo, id: draft.id, folder, release }, ask);
    checkTag({ repo, tag, sha }, ask);   // (Uploading takes a while, and somebody may have made it meanwhile.)
    checkAbout(ask({ method: 'PATCH', path: `repos/${repo}/releases/${draft.id}`, body: { ...about, name: title } }), { ...kept, name: title });
  } catch (e) {
    throw new Error(`${e.message}\nThe draft is unfinished: delete "INCOMPLETE, delete: ${title}" (${draft.html_url}), then choose "Re-run all jobs".`);
  }
  return draft.html_url;
}

await command(import.meta.url, (argv) => {
  const { args } = options(argv, []);
  const { GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_STEP_SUMMARY: summary, NOTARIZED } = process.env;
  if (args.length !== 1 || !repo || !sha) throw new Error('usage: GITHUB_REPOSITORY=<owner/name> GITHUB_SHA=<commit> node scripts/release-draft.mjs <folder>');
  const version = currentVersion();
  const { product, pubkey } = appConfig();
  const page = makeDraft({ repo, sha, folder: args[0], version, product, pubkey, notarized: NOTARIZED === 'true' });
  const text = `The draft of Companions ${version} is ready: ${page}\n\nTry the installer and the disk image from it, then publish it (desktop/README.md, Releasing).`;
  console.log(text);
  if (summary) appendFileSync(summary, `${text}\n`);
});
