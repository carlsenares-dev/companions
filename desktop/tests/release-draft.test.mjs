// Making the draft release and checking what GitHub then has (scripts/release-draft.mjs), with a
// made-up GitHub.

import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { checkRelease, makeDraft, notes } from '../scripts/release-draft.mjs';
import { releaseFiles } from '../scripts/release-files.mjs';
import { OTHER_SHA, REPO, SHA, VERSION, checkedFixture, fakeGitHub, inFolder, installer, makeKey, writeRelease } from './release-fixtures.mjs';

const TAG = `v${VERSION}`;
const key = makeKey();
const made = ({ asked }) => asked.filter(({ method }) => method && method !== 'GET');

/** A release's files, a GitHub like `hub`, and the draft made of the one on the other. */
const draft = (hub, use, { version = VERSION, prepare = () => {} } = {}) =>
  inFolder((folder) => {
    const names = writeRelease(folder, key, { version });
    prepare(folder, names);
    const gitHub = fakeGitHub(hub);
    const go = () => makeDraft({ repo: REPO, sha: SHA, folder, version, pubkey: key.pubkey, checked: checkedFixture(version), notarized: false }, gitHub.ask);
    return use({ go, gitHub, folder, names });
  });

test('the draft is made on the commit, with the six files, and gets its name last', () =>
  draft({}, ({ go, gitHub, names }) => {
    const others = [];
    assert.equal(go(), 'https://github.com/the-draft');
    const [release, ...more] = gitHub.releases;
    assert.deepEqual(more, others);
    assert.deepEqual(
      { tag: release.tag_name, target: release.target_commitish, draft: release.draft, prerelease: release.prerelease, name: release.name },
      { tag: TAG, target: SHA, draft: true, prerelease: false, name: 'Companions v0.2.0' },
    );
    assert.deepEqual(release.assets.map(({ name }) => name).sort(), Object.values(names).sort());
    assert.match(made(gitHub)[0].body.name, /^INCOMPLETE, delete/);
    // Every request names the tag: GitHub takes it off a draft otherwise.
    for (const { body } of made(gitHub)) if (body) assert.equal(body.tag_name, TAG);
  }));

test('a version with a hyphen is a prerelease, which never becomes the latest', () =>
  draft({}, ({ go, gitHub }) => {
    go();
    assert.equal(gitHub.releases[0].prerelease, true);
  }, { version: '0.2.0-rc.1' }));

test('nothing is added to a release that exists, draft or published', async () => {
  for (const release of [{ draft: true }, { draft: false }]) {
    const there = { id: 1, tag_name: TAG, name: 'as it was', assets: [], html_url: 'https://github.com/x', ...release };
    await draft({ releases: [there] }, ({ go, gitHub }) => {
      assert.throws(go, release.draft ? /draft release .* already/ : /published already/);
      assert.deepEqual(made(gitHub), []);
      assert.equal(there.name, 'as it was');
    });
  }
});

test('a tag on another commit stops it before a draft exists; on this one it is fine', async () => {
  await draft({ tags: { [TAG]: OTHER_SHA } }, ({ go, gitHub }) => {
    assert.throws(go, new RegExp(`points at ${OTHER_SHA}`));
    assert.deepEqual(made(gitHub), []);
  });
  await draft({ tags: { [TAG]: { annotated: SHA } } }, ({ go }) => go());
});

test('a tag that comes on another commit while the files go up leaves the draft incomplete', () => {
  const tags = {};
  const spoil = ({ method }, answer) => { if (method === 'POST') tags[TAG] = OTHER_SHA; return answer; };
  return draft({ tags, spoil }, ({ go, gitHub }) => {
    assert.throws(go, new RegExp(`points at ${OTHER_SHA}[\\s\\S]*The draft is unfinished`));
    assert.match(gitHub.releases[0].name, /^INCOMPLETE/);
  });
});

test('files that are no whole release never reach GitHub', async () => {
  const cases = [
    [/expected/, (folder, names) => rmSync(join(folder, names.diskImage))],
    [/expected/, (folder) => writeFileSync(join(folder, 'notes.txt'), '')],
    [/doesn't fit the file/, (folder, names) => writeFileSync(join(folder, names.installer), 'another build')],
    [/another key/, (folder, names) => writeFileSync(join(folder, names.installerSignature), makeKey().sign(installer(), { version: VERSION }))],
    [/doesn't belong to these files/, (folder) => {
      const file = join(folder, 'latest.json');
      writeFileSync(file, readFileSync(file, 'utf8').replaceAll('/v0.2.0/', '/v0.1.0/'));
    }],
    [/does not match a package/, (folder, names) => {
      writeFileSync(join(folder, names.macUpdate), 'a newer Mac app');
      writeFileSync(join(folder, names.macUpdateSignature), key.sign('a newer Mac app', { version: VERSION }));
    }],
  ];
  for (const [why, prepare] of cases) {
    await draft({}, ({ go, gitHub }) => {
      assert.throws(go, why);
      assert.deepEqual(gitHub.asked, []);
    }, { prepare });
  }
});

test('whatever goes wrong after the draft is made, its title says that it is incomplete', async () => {
  const names = releaseFiles(VERSION);
  const cases = {
    'an upload fails': [/HTTP 502/, ({ path }, answer) => { if (path.endsWith(encodeURIComponent(names.macUpdate))) throw new Error('HTTP 502'); return answer; }],
    'a file comes back different': [/came back from GitHub as another file/, ({ raw }, answer) => (raw && answer.equals(Buffer.from('the disk image')) ? Buffer.from('something else') : answer)],
    'a file is missing': [/expected/, ({ path, method = 'GET' }, answer) => (/releases\/\d+$/.test(path) && method === 'GET' ? { ...answer, assets: answer.assets.slice(1) } : answer)],
    'there is one more': [/expected/, ({ path, method = 'GET' }, answer) => (/releases\/\d+$/.test(path) && method === 'GET' ? { ...answer, assets: [...answer.assets, { ...answer.assets[0], name: 'extra' }] } : answer)],
    'a file has another name': [/strange name/, ({ path, method = 'GET' }, answer) => (/releases\/\d+$/.test(path) && method === 'GET' ? { ...answer, assets: [{ ...answer.assets[0], name: '../x' }] } : answer)],
    'GitHub made it for another commit': [/another target_commitish/, ({ method }, answer) => (method === 'POST' && answer.tag_name ? { ...answer, target_commitish: 'main' } : answer)],
  };
  for (const [what, [why, spoil]] of Object.entries(cases)) {
    await draft({ spoil }, ({ go, gitHub }) => {
      assert.throws(go, (e) => why.test(e.message) && /The draft is unfinished: delete .*Re-run all jobs/.test(e.message), what);
      assert.equal(gitHub.releases.length, 1);
      assert.equal(gitHub.releases[0].name, 'INCOMPLETE, delete: Companions v0.2.0', what);
      assert.equal(gitHub.releases[0].draft, true, what);
    });
  }
});

test('a draft GitHub refuses says why that can be', () =>
  draft({ spoil: ({ method }, answer) => { if (method === 'POST') throw new Error('HTTP 404'); return answer; } }, ({ go }) =>
    assert.throws(go, /could not be made.*\.github\/workflows on main has changed/s)));

test('the check of a whole release takes one, and the text says whether macOS will ask', () =>
  inFolder((folder) => {
    writeRelease(folder, key);
    const release = { version: VERSION, pubkey: key.pubkey, checked: checkedFixture() };
    checkRelease(folder, { repo: REPO, ...release });
    assert.throws(() => checkRelease(folder, { repo: 'somebody/else', ...release }), /doesn't belong/);
    assert.match(notes(false), /Open Anyway/);
    assert.doesNotMatch(notes(true), /Open Anyway/);
  }));
