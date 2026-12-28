// Whether a commit may become a release (scripts/release-check.mjs), asked of a made-up GitHub.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, writeFileSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';

import { SECRETS, checkRun, environmentProblems, github, noRelease, tagCommit, visibleSecrets } from '../scripts/release-check.mjs';
import { DESKTOP, currentVersion } from '../scripts/version.mjs';
import { OTHER_SHA, REPO, SHA, VERSION, fakeGitHub, inFolder, protectedEnvironment, testRun } from './release-fixtures.mjs';

const NONE_VISIBLE = Object.fromEntries(Object.values(SECRETS).flat().map((name) => [`HAS_${name}`, 'false']));
const TAG = `v${VERSION}`;
// The run for the version's tag, with everything as it should be, changed by `run` and `hub`.
const check = (run = {}, hub = {}) =>
  checkRun(
    {
      repo: REPO, sha: SHA, refType: 'tag', refName: TAG, version: VERSION, trial: false, env: NONE_VISIBLE,
      endpoints: [`https://github.com/${REPO}/releases/latest/download/latest.json`], ...run,
    },
    fakeGitHub({ tags: { [TAG]: SHA }, ...hub }).ask,
  );
const only = ({ problems }, like) => {
  assert.equal(problems.length, 1, problems.join('\n') || 'nothing is wrong');
  assert.match(problems[0], like);
};

test("the version's tag on main may become a release, and main itself by hand", () => {
  assert.deepEqual(check(), { problems: [], warnings: [] });
  assert.deepEqual(check({}, { comparison: 'behind' }).problems, [], 'main has gone on since');
  assert.deepEqual(check({ refType: 'branch', refName: 'main' }, { tags: {} }).problems, [], 'no tag yet: publishing makes it');
});

test('another tag, another branch or a commit that is not on main may not', () => {
  only(check({ refName: 'v0.3.0' }), /the tag v0\.3\.0 is not the app's version v0\.2\.0/);
  only(check({ refType: 'branch', refName: 'feature' }), /not from feature/);
  only(check({}, { comparison: 'ahead' }), /is not on main/);
  only(check({}, { comparison: 'diverged' }), /is not on main/);
});

test("a tag of this version has to point at the run's commit, also an annotated one", () => {
  only(check({ refType: 'branch', refName: 'main' }, { tags: { [TAG]: OTHER_SHA } }), new RegExp(`the tag v0\\.2\\.0 points at ${OTHER_SHA}`));
  only(check({}, { tags: { [TAG]: { annotated: OTHER_SHA } } }), new RegExp(`points at ${OTHER_SHA}`));
  assert.deepEqual(check({}, { tags: { [TAG]: { annotated: SHA } } }).problems, []);
  // One that only begins the same is another tag.
  assert.equal(tagCommit({ repo: REPO, tag: TAG }, fakeGitHub({ tags: { [`${TAG}-rc.1`]: OTHER_SHA } }).ask), undefined);
});

test('a release of this version that exists stops it, a draft too, wherever it is in the list', () => {
  const others = Array.from({ length: 150 }, (_, i) => ({ id: i, tag_name: `web-v0.0.${i}`, draft: false }));
  only(check({}, { releases: [...others, { id: 900, tag_name: TAG, draft: false }] }), /published already: set a new version/);
  only(check({}, { releases: [{ id: 900, tag_name: TAG, draft: true, html_url: 'https://github.com/x' }] }), /draft release .*https:\/\/github\.com\/x.*Delete the draft/);
  noRelease({ repo: REPO, tag: TAG }, fakeGitHub({ releases: others }).ask);
});

test('without all tests passed for this very commit there is no release', () => {
  const nobody = /nobody has run all tests for the commit/;
  only(check({}, { runs: [] }), nobody);
  // Another commit's, one of a push or a pull request (they leave out what didn't change), or on another branch.
  for (const other of [{ head_sha: OTHER_SHA }, { event: 'push' }, { event: 'pull_request' }, { head_branch: 'feature' }]) only(check({}, { runs: [testRun(other)] }), nobody);
  only(check({}, { runs: [testRun({ status: 'in_progress', conclusion: null })] }), /still running \(https:\/\/github\.com\/the-tests\)/);
  for (const conclusion of ['failure', 'timed_out', 'skipped', 'neutral', 'action_required', null]) only(check({}, { runs: [testRun({ conclusion }), testRun()] }), /did not pass/);
  // The newest counts, one that was called off doesn't.
  assert.deepEqual(check({}, { runs: [testRun({ conclusion: 'cancelled' }), testRun(), testRun({ conclusion: 'failure' })] }).problems, []);
  // A trial may be any commit.
  assert.deepEqual(check({ trial: true }, { runs: [] }).problems, []);
});

test('an app that looks for updates elsewhere is not released here', () => {
  only(check({ endpoints: ['https://github.com/somebody/else/releases/latest/download/latest.json'] }), /look for updates at .*else/);
});

test('a release secret the repository or the organization has stops it, a trial too', () => {
  for (const name of Object.values(SECRETS).flat()) {
    for (const trial of [false, true]) only(check({ trial, env: { ...NONE_VISIBLE, [`HAS_${name}`]: 'true' } }), new RegExp(`^${name}: visible`));
  }
  // A workflow that forgets to tell about one doesn't pass.
  const { HAS_APPLE_API_KEY: _, ...forgotten } = NONE_VISIBLE;
  assert.deepEqual(visibleSecrets(forgotten), ['APPLE_API_KEY']);
});

test('an environment that is missing, or open to more than main and the version tags, stops it', () => {
  const apple = protectedEnvironment({ reviewers: 0 });
  const problems = (environments) => environmentProblems({ repo: REPO }, fakeGitHub({ environments }).ask);
  assert.deepEqual(problems({ release: protectedEnvironment(), 'release-apple': apple }), []);
  assert.match(problems({ 'release-apple': apple }).join(), /the environment release doesn't exist/);
  assert.match(problems({ release: protectedEnvironment({ reviewers: 0 }), 'release-apple': apple }).join(), /release needs nobody's approval/);
  assert.match(problems({ release: protectedEnvironment({ bypass: true }), 'release-apple': apple }).join(), /administrators can do without the approval/);
  const open = { type: 'branch', name: '*' };
  assert.match(problems({ release: protectedEnvironment({ policies: [open] }), 'release-apple': apple }).join(), /release is open to the branch \*/);
  // GitHub makes a missing environment like this, when a workflow names it.
  const made = { protection_rules: [], deployment_branch_policy: null };
  assert.equal(problems({ release: made, 'release-apple': made }).length, 3);
  assert.equal(check({}, { environments: {} }).problems.length, 2);
});

test('both environments require exactly branch main and tag v*', () => {
  const [main, tags] = protectedEnvironment().policies;
  for (const name of Object.keys(SECRETS)) {
    const withPolicies = (policies) => check({}, {
      environments: { release: protectedEnvironment(), 'release-apple': protectedEnvironment(), [name]: protectedEnvironment({ policies }) },
    });
    assert.deepEqual(withPolicies([tags, main]).problems, []);
    for (const policies of [[], [main], [tags], [main, main], [tags, tags], [tags, main, main], [{ ...main, type: 'tag' }, tags]]) {
      only(withPolicies(policies), new RegExp(`environment ${name} `));
    }
  }
});

test('a trial may be any commit, and hears what a release would still need', () => {
  const trial = { trial: true, refType: 'branch', refName: 'feature' };
  assert.deepEqual(check(trial, { tags: { [TAG]: OTHER_SHA }, comparison: 'diverged' }), { problems: [], warnings: [] });
  const { problems, warnings } = check(trial, { environments: {} });
  assert.deepEqual(problems, []);
  assert.equal(warnings.length, 2);
  const unread = check(trial, { spoil: () => { throw new Error('HTTP 403'); } });
  assert.deepEqual([unread.problems.length, unread.warnings.length], [0, 1]);
});

test('when GitHub gives no answer, that is not a yes', () => {
  assert.throws(() => check({}, { spoil: ({ path }, answer) => { if (path.includes('environments')) throw new Error('HTTP 502'); return answer; } }), /502/);
  only(check({}, { spoil: ({ path }, answer) => { if (path.includes('compare')) throw new Error('HTTP 502'); return answer; } }), /502/);
});

// (A program called gh, first on the PATH; Windows would need an .exe.)
const posix = { skip: process.platform === 'win32' && 'a script stands in for gh' };
const withGh = (script, use) =>
  inFolder((folder) => {
    writeFileSync(join(folder, 'gh'), `#!${process.execPath}\n${script}`);
    chmodSync(join(folder, 'gh'), 0o755);
    return use(folder, { ...process.env, PATH: `${folder}${delimiter}${process.env.PATH}` });
  });

test('GitHub is asked through gh: JSON, a file, bytes, and its errors', posix, () =>
  withGh(
    `const fs = require('fs'); const args = process.argv.slice(2);
     if (args.includes('gone')) { process.stderr.write('gh: Not Found (HTTP 404)'); process.exit(1); }
     if (args.includes('bytes')) { process.stdout.write(Buffer.from([0, 255, 10])); process.exit(0); }
     const input = args[args.indexOf('--input') + 1];
     process.stdout.write(JSON.stringify({ args, input: args.includes('--input') ? fs.readFileSync(input === '-' ? 0 : input, 'utf8') : null }));`,
    (folder, { PATH }) => {
      const before = process.env.PATH;
      process.env.PATH = PATH;
      try {
        assert.deepEqual(github({ path: 'x' }), { args: ['api', '--method', 'GET', 'x'], input: null });
        const posted = github({ method: 'POST', path: 'x', body: { a: 1 } });
        assert.equal(posted.input, '{"a":1}');
        assert.ok(posted.args.includes('Content-Type: application/json'));
        writeFileSync(join(folder, 'file'), 'content');
        const uploaded = github({ method: 'POST', path: 'x', file: join(folder, 'file') });
        assert.equal(uploaded.input, 'content');
        assert.ok(uploaded.args.includes('Content-Type: application/octet-stream'));
        assert.deepEqual([...github({ path: 'bytes', raw: true })], [0, 255, 10]);
        assert.throws(() => github({ path: 'gone' }), (e) => e.missing && /GET gone: gh: Not Found/.test(e.message));
      } finally {
        process.env.PATH = before;
      }
    },
  ));

test('the command line ends with 1 and every reason', posix, () =>
  withGh('process.stderr.write("gh: Not Found (HTTP 404)"); process.exit(1);', (_folder, env) => {
    const run = (more) =>
      spawnSync(process.execPath, [join(DESKTOP, 'scripts/release-check.mjs')], {
        encoding: 'utf8',
        env: { ...env, ...NONE_VISIBLE, GITHUB_ACTIONS: '', GITHUB_REPOSITORY: REPO, GITHUB_SHA: SHA, GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'feature', ...more },
      });
    const refused = run({ TRIAL: '' });
    assert.equal(refused.status, 1);
    for (const reason of [/not from feature/, /look for updates at/, /environment release doesn't exist/]) assert.match(refused.stderr, reason);
    const trial = run({ TRIAL: 'true' });
    assert.equal(trial.status, 0, trial.stderr);
    assert.match(trial.stdout, /::warning/);
    assert.equal(run({ TRIAL: 'true', HAS_APPLE_CERTIFICATE: 'true' }).status, 1);
  }));

test('the command line looks for a draft alone, for the job that may see one', posix, () =>
  withGh(
    `const [, , , path] = process.argv.slice(2);
     if (!path.includes('/releases?')) process.exit(1);
     process.stdout.write(process.env.RELEASES);`,
    (_folder, env) => {
      const run = (releases, ...args) =>
        spawnSync(process.execPath, [join(DESKTOP, 'scripts/release-check.mjs'), ...args], {
          encoding: 'utf8',
          env: { ...env, GITHUB_ACTIONS: '', GITHUB_REPOSITORY: REPO, GITHUB_SHA: SHA, GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'main', RELEASES: JSON.stringify(releases) },
        });
      assert.equal(run([], 'drafts').status, 0);
      const there = run([{ tag_name: `v${currentVersion()}`, draft: true, html_url: 'https://github.com/x' }], 'drafts');
      assert.equal(there.status, 1);
      assert.match(there.stderr, /Delete the draft/);
      assert.equal(run([], 'draft').status, 1);
    },
  ));
