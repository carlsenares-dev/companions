// What the test workflow decides (ci.mjs): which jobs a change needs, and whether they all passed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { AREAS, JOBS, areasOf, plan, verdict } from './ci.mjs';

const hit = areas => AREAS.filter(area => areas[area]);

test('what a file can change', () => {
  const of = (...files) => hit(areasOf(files)).join();
  assert.equal(of('README.md', 'desktop/README.md', 'LICENSE', 'archive/old.js', 'gallery/everyone.png'), '');
  assert.equal(of('desktop/src-tauri/src/lib.rs'), 'code,desktop');
  assert.equal(of('desktop/src/Grüße "neu".rs'), 'code,desktop');
  assert.equal(of('web/embed.js'), 'code,web');
  assert.equal(of('tools/skin/test-skins.mjs'), 'code,web,desktop');
  assert.equal(of('web/embed.js', 'preview/main.js'), 'code,web,gallery');
  for (const all of ['engine/acts.js', 'companions/bit/design.json', '.github/workflows/test.yml', 'tools/ci.mjs', 'something/new.txt', 'package.json']) assert.equal(of(all), AREAS.join(), all);
});

test('what to compare with, and everything when in doubt', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'ci-areas-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-C', folder, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const commit = (file, ...more) => {
    fs.mkdirSync(path.dirname(path.join(folder, file)), { recursive: true });
    fs.appendFileSync(path.join(folder, file), 'x');
    git('add', '-A'); git('commit', '-q', '-m', 'x', ...more);
    return git('rev-parse', 'HEAD').trim();
  };
  const areas = p => Object.keys(p.areas).filter(area => p.areas[area]).join(), ALL = AREAS.join();
  git('init', '-q', '-b', 'main');
  const first = commit('README.md');
  assert.deepEqual([areas(plan({ event: 'workflow_dispatch' }, git)), plan({ event: 'workflow_dispatch' }, git).base], [`${ALL},by-hand`, ''], 'the very first commit');
  // Two commits pushed together: what the earlier one changed counts too.
  commit('desktop/ä.js'); commit('web/embed.js');
  const pushed = plan({ event: 'push', before: first }, git);
  assert.deepEqual([pushed.base, areas(pushed)], [first, 'code,web,desktop']);
  for (const before of ['0'.repeat(40), '', undefined, 'c'.repeat(40)]) {
    const p = plan({ event: 'push', before }, git);
    assert.deepEqual([p.base, areas(p)], ['', ALL], `before: ${before}`);
  }
  assert.equal(areas(plan({ event: 'pull_request' }, git)), ALL, 'not a merge');
  const base = git('rev-parse', 'HEAD').trim();
  git('checkout', '-q', '-b', 'change'); commit('preview/main.js');
  git('checkout', '-q', 'main'); git('merge', '-q', '--no-ff', '-m', 'merge', 'change');
  const merged = plan({ event: 'pull_request' }, git);
  assert.deepEqual([merged.base, areas(merged)], [base, 'code,web,gallery']);
  assert.equal(areas(plan({ event: 'schedule' }, git)), ALL);
  assert.equal(areas(plan({ event: 'push', before: first }, (...args) => { if (args[0] === 'diff') throw new Error('no'); return git(...args); })), ALL);
});

test('the last job passes only when every job passed or had nothing to test', () => {
  const needs = (areas, results = {}) => ({ changes: { result: 'success', outputs: Object.fromEntries([...AREAS, 'by-hand'].map(a => [a, String(areas.includes(a))])) },
    ...Object.fromEntries(Object.entries(JOBS).map(([job, area]) => [job, { result: areas.includes(area) ? 'success' : 'skipped' }])), ...results });
  assert.deepEqual(verdict(needs(AREAS)), []);
  assert.deepEqual(verdict(needs(['code'])), []);
  assert.deepEqual(verdict(needs([])), []);
  // By hand: the app's tests on its own systems, too.
  assert.deepEqual(verdict(needs([...AREAS, 'by-hand'])), []);
  assert.deepEqual(verdict(needs([...AREAS, 'by-hand'], { 'app-tests': { result: 'skipped' } })), ['app-tests: skipped, though what it tests changed']);
  assert.deepEqual(verdict(needs(AREAS, { app: { result: 'skipped' } })), ['app: skipped, though what it tests changed']);
  for (const result of ['failure', 'cancelled']) assert.deepEqual(verdict(needs(AREAS, { app: { result } })), [`app: ${result}`]);
  assert.deepEqual(verdict(needs(AREAS, { checks: undefined })), ['checks: missing']);
  assert.deepEqual(verdict(needs(AREAS, { another: { result: 'skipped' } })), ['another: skipped, though what it tests changed'], 'a job nobody told ci.mjs about');
  const failed = verdict({ ...needs([]), changes: { result: 'failure', outputs: {} } });
  assert.ok(failed.includes('changes: failure') && failed.length === 1 + Object.keys(JOBS).length);
});

// Each job's lists of machines: for a draft, where the job knows that difference for a run by hand, and for everything else.
const machines = () => {
  const text = fs.readFileSync(path.join(import.meta.dirname, '../.github/workflows/test.yml'), 'utf8').split('\njobs:\n')[1], lists = {};
  for (const job of text.split(/^ {2}(?=[\w-]+:$)/m)) {
    const [, draft, byHand, others] = job.match(/include: \$\{\{ fromJSON\(github\.event\.pull_request\.draft\s+&& '(.*)'\s+(?:\|\| needs\.changes\.outputs\.by-hand == 'true'\s+&& '(.*)'\s+)?\|\| '(.*)'\) \}\}/) ?? [];
    if (draft) lists[job.match(/^[\w-]+/)[0]] = { draft: JSON.parse(draft), byHand: JSON.parse(byHand ?? others), others: JSON.parse(others) };
  }
  return { text, lists };
};
const named = list => list.map(({ name, os }) => `${name} ${os}`), on = (list, os) => list.filter(s => s.os === os);

test('only a draft runs without macOS; 27 builds and runs the app for every change, and by hand it plays everything', () => {
  const { text, lists } = machines(), WINDOWS = ['Windows windows-latest'], MAC = ['macOS macos-26'], MAC27 = ['macOS 27 xcode-27'];
  assert.deepEqual(Object.keys(lists), ['desktop-tests', 'menu', 'app-tests', 'app']);
  for (const [job, { draft, byHand, others }] of Object.entries(lists)) {
    assert.deepEqual(draft, on(others, 'windows-latest'), job);
    assert.deepEqual(draft, on(byHand, 'windows-latest'), job);
    assert.deepEqual(named(byHand.filter(s => s.os !== 'windows-latest')), [...MAC, ...MAC27], job);
    assert.deepEqual(named(others.filter(s => s.os !== 'windows-latest')), ['app', 'app-tests'].includes(job) ? [...MAC, ...MAC27] : MAC, job);   // (app-tests plays by hand only)
  }
  for (const job of ['desktop-tests', 'app']) assert.deepEqual(named(lists[job].draft), WINDOWS);
  assert.doesNotMatch(text, /macos-latest/, 'a new macOS comes only when somebody writes it there');
  assert.match(fs.readFileSync(path.join(import.meta.dirname, '../.github/workflows/test.yml'), 'utf8'), /^ {2}pull_request:\n {4}types: \[.*\bready_for_review\b.*\]$/m);
});

test('what is cut into parts is played whole, on every system', () => {
  const text = fs.readFileSync(path.join(import.meta.dirname, '../.github/workflows/test.yml'), 'utf8');
  const whole = parts => assert.deepEqual(parts, parts.map((_, i) => `${i + 1}/${parts.length}`));
  whole(text.match(/^ {8}part: \[(.*), "the app's"\]$/m)[1].split(', '));
  const { menu, 'app-tests': node } = machines().lists;
  for (const os of ['macos-26', 'xcode-27', 'windows-latest']) {
    const [all, byHand, others] = [on(node.byHand, os), on(menu.byHand, os), on(menu.others, os)];
    assert.ok(all.length && byHand.length, os);
    whole(all.map(s => s.part));
    for (const list of [byHand, ...(others.length ? [others] : [])]) assert.ok(['', 'texts|--without texts'].includes(list.map(s => s.only).join('|')), os);
  }
});

test('the workflow has the jobs ci.mjs knows, each for its area, and the last one waits for all', () => {
  const text = fs.readFileSync(path.join(import.meta.dirname, '../.github/workflows/test.yml'), 'utf8').split('\njobs:\n')[1];
  const jobs = Object.fromEntries(text.split(/^ {2}(?=[\w-]+:$)/m).slice(1).map(job => [job.match(/^[\w-]+/)[0], job]));
  assert.deepEqual(Object.keys(jobs).sort(), ['all', 'changes', ...Object.keys(JOBS)].sort());
  assert.deepEqual(jobs.all.match(/needs: \[(.*)\]/)[1].split(', ').sort(), ['changes', ...Object.keys(JOBS)].sort());
  for (const [job, area] of Object.entries(JOBS)) assert.ok(jobs[job].match(/^ {4}if: (.*)$/m)[1].includes(`needs.changes.outputs.${area} == 'true'`), job);
  // Private repositories: the first and the last job say so themselves, the others need the first.
  for (const job of ['changes', 'all']) assert.ok(jobs[job].match(/^ {4}if: (.*)$/m)[1].includes("toJSON(github.event.repository.private) == 'false'"), job);
  for (const job of Object.keys(JOBS)) assert.match(jobs[job], /^ {4}needs: (changes|\[changes, )/m);
});
