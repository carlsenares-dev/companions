// What only .github/workflows/release-desktop.yml decides: which job gets a secret, what else runs
// there, and what each job may do. The rules stand at the top of that file.

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

import { SECRETS } from '../scripts/release-check.mjs';
import { DESKTOP } from '../scripts/version.mjs';
import { readYaml } from './workflow-yaml.mjs';

const workflow = readYaml(readFileSync(join(DESKTOP, '../.github/workflows/release-desktop.yml'), 'utf8'));
const { jobs } = workflow;
const steps = (job) => jobs[job].steps;
const text = (value) => JSON.stringify(value);
const TRIAL = ['trial-key', 'trial-mac', 'trial-publish', 'trial-native'];

test('only a web tag deploys the complete version history to Pages', () => {
  const web = readYaml(readFileSync(join(DESKTOP, '../.github/workflows/web-release.yml'), 'utf8'));
  assert.deepEqual(web.on, { push: { tags: ['web-v*'] } });
  const { build, publish, deploy } = web.jobs;
  assert.deepEqual(build.permissions, { contents: 'read' });
  assert.equal(publish.needs, 'build');
  const push = publish.steps.findIndex(step => step.run?.includes('git push origin gh-pages'));
  const upload = publish.steps.findIndex(step => /^actions\/upload-pages-artifact@[a-f0-9]{40}$/.test(step.uses));
  assert.ok(push >= 0 && upload > push);
  assert.equal(publish.steps[upload].with.path, publish.steps[push]['working-directory']);
  assert.equal(deploy.needs, 'publish');
  assert.equal(deploy.environment.name, 'github-pages');
  assert.deepEqual(deploy.permissions, { pages: 'write', 'id-token': 'write' });
  assert.match(deploy.steps[0].uses, /^actions\/deploy-pages@[a-f0-9]{40}$/);
});

test('both signing paths get the hashes from the jobs that inspected the programs', () => {
  assert.match(jobs.build.outputs.macos_executable, /steps\.built\.outputs\.executable/);
  for (const prefix of ['', 'trial-']) {
    const mac = jobs[prefix + 'mac'];
    assert.equal(mac.env.MAC_EXECUTABLE, '${{ needs.build.outputs.macos_executable }}');
    const publish = jobs[prefix + 'publish'];
    assert.equal(publish.env.WINDOWS_SHA256, '${{ needs.build.outputs.windows_sha256 }}');
    assert.equal(publish.env.MAC_SHA256, '${{ needs.' + prefix + 'mac.outputs.sha256 }}');
  }
});

test('only the two real signing jobs belong to an environment, each to its own, by a fixed name', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(jobs).filter(([, job]) => 'environment' in job).map(([name, job]) => [name, job.environment])),
    { mac: 'release-apple', publish: 'release' },
  );
});

test('a secret reaches only the job of its environment, and there only the one step that needs it', () => {
  const where = { 'release-apple': ['mac', 'node scripts/release-mac.mjs '], release: ['publish', 'node scripts/release-sign.mjs '] };
  for (const [environment, names] of Object.entries(SECRETS)) {
    const [job, script] = where[environment];
    const having = steps(job).filter((step) => text(step).includes('secrets.'));
    assert.equal(having.length, 1, job);
    assert.ok(having[0].run.startsWith(script), having[0].run);
    assert.deepEqual(having[0].env, Object.fromEntries(names.map((name) => [name, `\${{ secrets.${name} }}`])));
  }
  // No job as a whole, and not the workflow.
  for (const [name, { steps: _, ...job }] of Object.entries(jobs)) assert.ok(!text(job).includes('secrets.'), name);
  const { jobs: _, ...rest } = workflow;
  assert.ok(!text(rest).includes('secrets.'));
  // (`secrets` as a whole, with toJSON or inherit, would be all of them.)
  assert.doesNotMatch(text(workflow), /secrets(?!\.[A-Z])/);
});

test('the builds and the trial have no secret, and the first job hears only whether one is there', () => {
  for (const job of ['build', ...TRIAL]) assert.ok(!text(jobs[job]).includes('secrets'), job);
  const { env } = steps('check').at(-1);
  for (const name of Object.values(SECRETS).flat()) assert.equal(env[`HAS_${name}`], `\${{ secrets.${name} != '' }}`);
  const told = Object.values(SECRETS).flat().map((name) => `secrets.${name} != ''`);
  assert.deepEqual([...text(jobs.check).matchAll(/secrets\.\w+[^}]*?(?= }})/g)].map(([use]) => use), told);
});

test('only the job that makes the draft may write, and the one that only looks for one', () => {
  assert.deepEqual(workflow.permissions, {});
  for (const [name, { permissions }] of Object.entries(jobs)) {
    assert.deepEqual(permissions, { contents: ['publish', 'drafts'].includes(name) ? 'write' : 'read', ...(name === 'check' && { actions: 'read' }) }, name);
  }
  // (GitHub shows drafts only to a token that may write.) No package, no artifact, one command.
  assert.deepEqual(steps('drafts').map(({ uses, run }) => run ?? uses.split('@')[0]), ['actions/checkout', 'actions/setup-node', 'node scripts/release-check.mjs drafts']);
  // The token goes to the scripts that ask GitHub, and to no other step.
  const withToken = Object.entries(jobs).flatMap(([name, job]) => job.steps.filter((step) => text(step).includes('github.token')).map((step) => [name, step.run.split(' ')[1]]));
  assert.deepEqual(withToken, [['check', 'scripts/release-check.mjs'], ['drafts', 'scripts/release-check.mjs'], ['publish', 'scripts/release-draft.mjs']]);
});

test('no job uses a cache', () => {
  assert.ok(!/cache@|"cache"|rust-cache/.test(text(jobs)));
  for (const [name, job] of Object.entries(jobs)) {
    const node = job.steps.filter((step) => step.uses?.startsWith('actions/setup-node@'));
    assert.equal(node.length, 1, name);
    assert.deepEqual(node[0].with, { 'node-version': 24, 'package-manager-cache': false }, name);
  }
});

test("every action is GitHub's and pinned to a commit", () => {
  for (const [name, job] of Object.entries(jobs)) {
    for (const { uses } of job.steps) if (uses) assert.match(uses, /^actions\/(checkout|setup-node|upload-artifact|download-artifact)@[0-9a-f]{40}$/, name);
  }
});

test("every checkout is the run's commit, and leaves no token behind", () => {
  for (const [name, job] of Object.entries(jobs)) {
    const checkouts = job.steps.filter((step) => step.uses?.startsWith('actions/checkout@'));
    assert.equal(checkouts.length, 1, name);
    assert.deepEqual(checkouts[0].with, { ref: '${{ github.sha }}', 'persist-credentials': false }, name);
  }
});

test('a job with a secret compiles nothing, builds nothing and lets no package run a script', () => {
  const ours = /^node scripts\/(release-files|release-mac|release-sign|latest-json|release-draft)\.mjs /;
  for (const [job, npm] of [['mac', []], ['publish', ['npm ci --ignore-scripts']]]) {
    const runs = steps(job).flatMap(({ run }) => (run ? [run] : []));
    assert.deepEqual(runs.filter((run) => !ours.test(run)), npm, job);
    for (const run of runs) assert.ok(!/[;&|\n]/.test(run), `${job}: one command, ${run}`);
  }
  const publish = steps('publish');
  assert.ok(publish.findIndex(({ run }) => run?.startsWith('npm ci')) < publish.findIndex((step) => text(step).includes('secrets.')));
  // The packages' own scripts run only where the app is built.
  for (const job of TRIAL) for (const { run } of steps(job)) assert.ok(!/^npm (ci|install)(?!.*--ignore-scripts)/m.test(run ?? ''), job);
});

test('the builds sign nothing and make no update by themselves', () => {
  const build = steps('build').find(({ run }) => run?.includes('tauri build')).run;
  assert.match(build, /--no-sign/);
  assert.match(build, /"createUpdaterArtifacts":false/);
  assert.match(build, /-- --locked$/);
});

test('a trial never runs a real signing job, and a release never a trial one', () => {
  for (const job of ['mac', 'publish']) assert.match(jobs[job].if, /&& !inputs\.trial &&/, job);
  for (const job of ['trial-mac', 'trial-publish', 'trial-native']) assert.match(jobs[job].if, /&& inputs\.trial &&/, job);
  assert.equal(jobs['trial-key'].if, 'inputs.trial');
  assert.equal(jobs.drafts.if, '${{ !inputs.trial }}');
  assert.equal(workflow.on.workflow_dispatch.inputs.trial.type, 'boolean');
  assert.equal(workflow.on.workflow_dispatch.inputs.trial.default, false);
  assert.deepEqual(Object.keys(workflow.on).sort(), ['push', 'workflow_dispatch']);
  assert.deepEqual(Object.keys(workflow.on.push), ['tags']);
});

test('every job waits for those before it to have worked', () => {
  // (`if` with !cancelled() replaces GitHub's own "all of them worked".)
  for (const job of ['build', 'mac', 'publish', 'trial-mac', 'trial-publish', 'trial-native']) {
    for (const before of jobs[job].needs) {
      if (job.startsWith('trial-') && before === 'check') continue;   // the trial's key has waited for it
      assert.ok(jobs[job].if.includes(`needs.${before}.result == `), `${job} after ${before}`);
    }
  }
});

test('the signed trial is exercised by an installed app on both native runners', () => {
  const native = jobs['trial-native'];
  assert.deepEqual(native.strategy.matrix.include, [
    { os: 'windows-latest', bundle: 'nsis' },
    { os: 'macos-latest', bundle: 'app' },
  ]);
  assert.equal(native['runs-on'], '${{ matrix.os }}');
  const nativeSteps = native.steps;
  const release = nativeSteps.findIndex(step => step.with?.['artifact-ids'] === '${{ needs.trial-publish.outputs.id }}');
  const checked = nativeSteps.findIndex(step => step.run?.startsWith('node scripts/release-files.mjs take trial-release '));
  const built = nativeSteps.findIndex(step => step.run?.includes('npx tauri build') && step.run.includes('-- --locked'));
  const live = nativeSteps.findIndex(step => step.run?.startsWith('node tests/live/update.mjs '));
  assert.ok(release >= 0 && checked > release && built > checked && live > built);
  assert.deepEqual(nativeSteps[live].env, { NATIVE_SIGNATURES: '${{ needs.trial-publish.outputs.native_signatures }}' });
  assert.ok(existsSync(join(DESKTOP, 'tests/live/update.mjs')));
});

test('one run at a time in the whole repository, and none is cancelled', () => {
  assert.deepEqual(workflow.concurrency, { group: 'release-desktop', 'cancel-in-progress': false, queue: 'max' });
});

test('every artifact is taken by its id and compared before anything else uses it', () => {
  for (const [name, job] of Object.entries(jobs)) {
    const downloads = job.steps.filter((step) => step.uses?.startsWith('actions/download-artifact@'));
    const takes = job.steps.filter(({ run }) => run?.startsWith('node scripts/release-files.mjs take '));
    assert.equal(downloads.length, takes.length, name);
    for (const { with: { 'artifact-ids': id, name: byName, pattern } } of downloads) {
      const [, from] = /^\$\{\{ (needs\.[\w-]+\.outputs)\.\w*id \}\}$/.exec(id) ?? [];
      assert.ok(from && !byName && !pattern, `${name}: ${id}`);
      assert.ok(takes.some(({ env }) => env.SHA256.includes(from) && env.ATTEMPT.includes(from)), `${name}: ${id}`);
    }
    // Between the download and the comparison there is nothing but both.
    const first = job.steps.indexOf(downloads[0]);
    const last = job.steps.indexOf(takes.at(-1));
    for (const step of job.steps.slice(Math.max(first, 0), last + 1)) assert.ok(downloads.includes(step) || takes.includes(step), `${name}: ${step.name ?? step.run}`);
  }
});

test('nothing from outside is written into a command', () => {
  for (const [name, job] of Object.entries(jobs)) for (const { run } of job.steps) assert.ok(!run?.includes('${{'), `${name}: ${run}`);
});

test('every script it runs is there', () => {
  const scripts = [...text(jobs).matchAll(/node (scripts\/[\w-]+\.mjs)/g)].map(([, script]) => script);
  assert.ok(scripts.length > 10);
  for (const script of scripts) assert.ok(existsSync(join(DESKTOP, script)), script);
});

test('the README names every secret', () => {
  const readme = readFileSync(join(DESKTOP, 'README.md'), 'utf8');
  for (const name of Object.values(SECRETS).flat()) assert.ok(readme.includes(`\`${name}\``), name);
});

test('the reader of these files refuses what it does not know', () => {
  assert.deepEqual(readYaml("a: 'x # y'  # z\nb:\n  - c: 1\n    d: |\n      one\n        two\n\n      three\n  - e\nf: [g, h]\n'i': {}\n"), {
    a: 'x # y', b: [{ c: 1, d: 'one\n  two\n\nthree\n' }, 'e'], f: ['g', 'h'], i: {},
  });
  for (const bad of ['a: &x b', 'a: *x', 'a: >\n  b', 'a: 1\na: 2', 'a:\n    b: 1\n  c: 2', 'a', 'a: b: c']) assert.throws(() => readYaml(bad), /^Error: line \d+/, bad);
});
