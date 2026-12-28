// Whether this commit may become a release: the release workflow's first job, before anything is
// built, and once more (`checkTag`, `noRelease`) before its last job makes the draft.
//
//   node scripts/release-check.mjs [drafts]
//
// It asks GitHub through the gh command and changes nothing. What it checks:
// - the run is for the tag v<version> of the app's version, or by hand on main, and the commit is on main;
// - the whole of "Test" (.github/workflows/test.yml) passed for this commit, started by hand on main: a push tests only
//   what it changed. (The builds test only what they need: the rest takes a slow machine half an hour, and fails there by chance.)
// - a tag v<version> that exists already points at this commit;
// - no release of this version exists. GitHub shows drafts only to a token that may write, which that
//   job's may not: with `drafts` this asks nothing but this, in a job of its own whose token may;
// - installed copies look for updates in this repository;
// - no release secret is visible here: they belong to the environments, where only the job that needs
//   one gets it, and not to the repository or the organization, where every workflow does;
// - those environments exist and are protected. GitHub makes a missing one by itself, open to every branch.
//
// Environment variables: GitHub's own (GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_REF_TYPE, GITHUB_REF_NAME),
// GH_TOKEN, TRIAL (`true` for a trial, which may be any commit: only the secrets are checked, and the
// environments' problems are warnings), and for each release secret HAS_<name>: `true` or `false`, never
// the secret. Exit code 0: go on. 1: not, and every reason.

import { spawnSync } from 'node:child_process';

import { appConfig, command } from './release-files.mjs';
import { currentVersion } from './version.mjs';

/** Every secret a release needs, and the one environment each belongs to. */
export const SECRETS = {
  release: ['TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD'],
  'release-apple': ['APPLE_CERTIFICATE', 'APPLE_CERTIFICATE_PASSWORD', 'APPLE_API_ISSUER', 'APPLE_API_KEY', 'APPLE_API_PRIVATE_KEY'],
};

/**
 * One request to GitHub, with the token gh finds in GH_TOKEN: its answer, or throws (`missing` is
 * true when GitHub says 404). `path` is the API's, or a whole address; `body` is sent as JSON, `file`
 * as it is; with `raw` the answer is the bytes themselves.
 */
export function github({ method = 'GET', path, body, file, raw = false }) {
  const args = ['api', '--method', method, path];
  if (raw) args.push('-H', 'Accept: application/octet-stream');
  if (body) args.push('-H', 'Content-Type: application/json', '--input', '-');
  if (file) args.push('-H', 'Content-Type: application/octet-stream', '--input', file);
  const { status, stdout, stderr, error } = spawnSync('gh', args, { input: body && JSON.stringify(body), maxBuffer: 1 << 29 });
  if (error || status !== 0) {
    const why = error ? error.message : stderr.toString().trim();
    throw Object.assign(new Error(`GitHub, ${method} ${path}: ${why}`), { missing: /HTTP 404/.test(why) });
  }
  if (raw) return stdout;
  return stdout.length ? JSON.parse(stdout) : undefined;
}

/** The commit a tag names, also through an annotated tag; undefined when there is no such tag. */
export function tagCommit({ repo, tag }, ask = github) {
  // (Every tag that begins like this one, so that none is an empty list and not an error.)
  const found = ask({ path: `repos/${repo}/git/matching-refs/tags/${tag}` }).find(({ ref }) => ref === `refs/tags/${tag}`);
  let object = found?.object;
  while (object?.type === 'tag') object = ask({ path: `repos/${repo}/git/tags/${object.sha}` }).object;
  return object?.sha;
}

/** Throws when the version's tag exists and names another commit. */
export function checkTag({ repo, tag, sha }, ask = github) {
  const commit = tagCommit({ repo, tag }, ask);
  if (commit && commit !== sha) {
    throw new Error(`the tag ${tag} points at ${commit}, not at this run's commit ${sha}: set a new version (npm run set-version -- <version>)`);
  }
  return commit;
}

/** Throws when a release for the tag exists, a draft too (where the token may see drafts). */
export function noRelease({ repo, tag }, ask = github) {
  for (let page = 1; ; page++) {
    const releases = ask({ path: `repos/${repo}/releases?per_page=100&page=${page}` });
    const release = releases.find(({ tag_name: name }) => name === tag);
    if (release?.draft) {
      throw new Error(
        `there is a draft release for ${tag} already (${release.html_url}), and nothing is added to a release that exists. ` +
          'Delete the draft on that page, then choose "Re-run all jobs".',
      );
    }
    if (release) throw new Error(`the release ${tag} is published already: set a new version (npm run set-version -- <version>)`);
    if (releases.length < 100) return;
  }
}

function checkOnMain({ repo, sha }, ask) {
  const { status } = ask({ path: `repos/${repo}/compare/main...${sha}` });
  if (status !== 'identical' && status !== 'behind') throw new Error(`the commit ${sha} is not on main (${status})`);
}

/** Throws unless the newest whole test run of the commit has passed: one by hand on main, which leaves nothing out. */
export function checkTested({ repo, sha }, ask = github) {
  const { workflow_runs: runs } = ask({ path: `repos/${repo}/actions/workflows/test.yml/runs?head_sha=${sha}&event=workflow_dispatch&branch=main&per_page=100` });
  // (Asked for these and looked at again: a wrong yes would be hidden. The newest is the first.)
  const [run] = runs.filter((r) => r.head_sha === sha && r.event === 'workflow_dispatch' && r.head_branch === 'main' && r.conclusion !== 'cancelled');
  const how = 'Actions > Test > Run workflow, on main, and start this one again when it has passed';
  if (!run) throw new Error(`nobody has run all tests for the commit ${sha}: ${how}`);
  if (run.status !== 'completed') throw new Error(`the tests of this commit are still running (${run.html_url}): start this one again when they have passed`);
  if (run.conclusion !== 'success') throw new Error(`the tests of this commit did not pass (${run.conclusion}, ${run.html_url}): ${how}`);
}

/** What is wrong with the environments' protection, as sentences (none: all is well). */
export function environmentProblems({ repo }, ask = github) {
  const problems = [];
  for (const name of Object.keys(SECRETS)) {
    const path = `repos/${repo}/environments/${name}`;
    let environment;
    try {
      environment = ask({ path });
    } catch (e) {
      if (!e.missing) throw e;
      problems.push(`the environment ${name} doesn't exist`);
      continue;
    }
    if (environment.deployment_branch_policy?.custom_branch_policies) {
      const { branch_policies: policies, total_count: count = policies.length } = ask({ path: `${path}/deployment-branch-policies?per_page=100` });
      const others = policies.filter((p) => !(p.type === 'branch' && p.name === 'main') && !(p.type === 'tag' && p.name === 'v*'));
      if (others.length) problems.push(`the environment ${name} is open to ${others.map((p) => `the ${p.type} ${p.name}`).join(', ')}: only main and the tags v* may use it`);
      else if (count !== 2 || policies.length !== 2 || policies[0].type === policies[1].type) {
        problems.push(`the environment ${name} needs exactly the branch main and the tag pattern v*`);
      }
    } else {
      problems.push(`the environment ${name} is open to more than main and the tags v*`);
    }
    // The updater's key can't be taken back, so a person looks at each run before it gets it.
    if (name === 'release' && !environment.protection_rules?.some((rule) => rule.type === 'required_reviewers' && rule.reviewers?.length)) {
      problems.push('the environment release needs nobody\'s approval');
    }
    if (name === 'release' && environment.can_admins_bypass) problems.push('administrators can do without the approval in the environment release');
  }
  return problems.map((problem) => `${problem} (desktop/README.md, Releasing)`);
}

/** The release secrets this job can see, by their HAS_ variables. One that isn't told counts as seen. */
export const visibleSecrets = (env) => Object.values(SECRETS).flat().filter((name) => env[`HAS_${name}`] !== 'false');

/**
 * Whether `sha` may become the release of `version`: `{ problems, warnings }`, as sentences.
 * `refType` and `refName` are what the run was started for, `endpoints` the addresses in the app.
 */
export function checkRun({ repo, sha, refType, refName, version, endpoints, trial, env }, ask = github) {
  const problems = [];
  const tag = `v${version}`;
  const visible = visibleSecrets(env);
  if (visible.length) {
    problems.push(`${visible.join(', ')}: visible to every workflow of this repository. Delete it from the repository's and the organization's secrets; it belongs to an environment (desktop/README.md, Releasing)`);
  }
  if (trial) {
    try {
      return { problems, warnings: environmentProblems({ repo }, ask) };
    } catch (e) {
      return { problems, warnings: [`the environments' settings can't be read: ${e.message}`] };
    }
  }

  if (refType === 'tag' && refName !== tag) problems.push(`the tag ${refName} is not the app's version ${tag} (npm run set-version -- <version>)`);
  if (refType !== 'tag' && refName !== 'main') problems.push(`a release is made from main or from a version's tag, not from ${refName}. A trial can run anywhere`);
  const own = `https://github.com/${repo}/releases/latest/download/latest.json`;
  if (endpoints.length !== 1 || endpoints[0].toLowerCase() !== own.toLowerCase()) problems.push(`installed copies look for updates at ${endpoints.join(', ')}, not in this repository`);
  for (const check of [checkOnMain, checkTested, checkTag, noRelease]) {
    try {
      check({ repo, sha, tag }, ask);
    } catch (e) {
      problems.push(e.message);
    }
  }
  problems.push(...environmentProblems({ repo }, ask));
  return { problems, warnings: [] };
}

await command(import.meta.url, ([what, ...more]) => {
  if (more.length || (what !== undefined && what !== 'drafts')) throw new Error('usage: node scripts/release-check.mjs [drafts]');
  const { GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_REF_TYPE: refType, GITHUB_REF_NAME: refName, TRIAL } = process.env;
  if (!repo || !sha || !refName) throw new Error('GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_REF_TYPE and GITHUB_REF_NAME say what to check');
  const version = currentVersion();
  if (what === 'drafts') {
    noRelease({ repo, tag: `v${version}` });
    console.log(`There is no release of ${version} yet, and no draft`);
    return;
  }
  const trial = TRIAL === 'true';
  console.log(`Companions ${version}, commit ${sha}${trial ? ', a trial' : ''}`);
  const { problems, warnings } = checkRun({ repo, sha, refType, refName, version, endpoints: appConfig().endpoints, trial, env: process.env });
  for (const warning of warnings) console.log(`::warning title=Before the first release::${warning}`);
  if (problems.length) throw new Error(problems.join('\n'));
  console.log('Nothing speaks against it');
});
