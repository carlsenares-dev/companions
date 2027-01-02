// What .github/workflows/test.yml decides: which jobs a change needs, and whether they all passed.
//
//   node tools/ci.mjs areas     from EVENT and BEFORE (github.event_name, github.event.before): writes
//                               each area as true or false, and `base`, the commit to compare with (or
//                               nothing), to GITHUB_OUTPUT. In any doubt every area is true. `by-hand` is no
//                               file's: true when somebody started it by hand, as before a release.
//   node tools/ci.mjs verdict   from NEEDS (the `needs` of the last job, as JSON): exit code 1 unless
//                               every job passed, or was left out because nothing it tests changed.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const AREAS = ['code', 'web', 'gallery', 'desktop'];
// What a file can change, by the first line that fits it. One that fits none changes everything, so a
// new folder is tested until someone says here what it is.
const RULES = [
  [/\.md$|(^|\/)LICENSE[^/]*$|^(archive|gallery)\//, []],   // nothing that runs
  [/^\.github\/workflows\/test\.yml$|^tools\/(lib\/|ci\.)/, AREAS],
  [/^\.github\//, ['code']],
  [/^(engine|runtime|companions)\//, AREAS],
  [/^(ui|i18n)\//, ['code', 'web', 'desktop']],
  [/^desktop\//, ['code', 'desktop']],
  [/^preview\//, ['code', 'web', 'gallery']],
  [/^tools\/gallery/, ['code', 'web', 'gallery']],
  [/^tools\/(check-(menu|editor)\.|webkit\/|skin\/)/, ['code', 'web', 'desktop']],   // (the live test drops one of tools/skin's files)
  [/^tools\//, ['code', 'web']],
  [/^web\/test\/(png|harness)\.mjs$/, ['code', 'web', 'desktop']],
  [/^web\//, ['code', 'web']],
];
// Which area each job of the workflow tests.
export const JOBS = { checks: 'code', idle: 'code', web: 'web', gallery: 'gallery', 'desktop-tests': 'desktop', menu: 'desktop', app: 'desktop', 'app-tests': 'by-hand' };

export function areasOf(files) {
  const hit = new Set(files.flatMap(file => (RULES.find(([like]) => like.test(file)) ?? [null, AREAS])[1]));
  return Object.fromEntries(AREAS.map(area => [area, hit.has(area)]));
}

// `git(...args)`: its output, or it throws.
export function plan(started, git) {
  const p = changed(started, git);
  return { ...p, areas: { ...p.areas, 'by-hand': started.event === 'workflow_dispatch' } };
}

function changed({ event, before }, git) {
  const commit = name => { try { return git('rev-parse', '--verify', '--quiet', `${name}^{commit}`).trim(); } catch { return ''; } };
  const everything = (why, base = '') => ({ why, base, areas: Object.fromEntries(AREAS.map(area => [area, true])) });
  let base;
  if (event === 'pull_request') {
    // Checked out merged into its base, which is the first parent.
    base = commit('HEAD^2') && commit('HEAD^1');
    if (!base) return everything('the pull request is not checked out as a merge');
  } else if (event === 'push') {
    if (!/^[0-9a-f]{40,}$/.test(before ?? '') || /^0+$/.test(before)) return everything('there was nothing before this push');
    try { git('fetch', '--quiet', '--depth=1', 'origin', before); } catch { /* it may be here already */ }
    base = commit(before);
    if (!base) return everything(`the commit before this push (${before}) can't be fetched`);
  } else return everything('started by hand', commit('HEAD^1'));
  let files;
  // (-z: names as they are. Without it git quotes unusual ones, and no rule would fit.)
  try { files = git('diff', '--name-only', '--no-renames', '-z', base, 'HEAD').split('\0').filter(Boolean); } catch { return everything(`${base} can't be compared with this commit`); }
  return { why: `${files.length} files differ from ${base}`, base, files, areas: areasOf(files) };
}

// What is wrong with the jobs' results (none: all is well).
export function verdict(needs) {
  const { changes, ...jobs } = needs, problems = [];
  if (changes?.result !== 'success') problems.push(`changes: ${changes?.result ?? 'missing'}`);
  for (const name of new Set([...Object.keys(JOBS), ...Object.keys(jobs)])) {
    const result = jobs[name]?.result ?? 'missing', leftOut = changes?.outputs?.[JOBS[name]] === 'false';
    if (result === 'success' || (result === 'skipped' && leftOut)) continue;
    problems.push(`${name}: ${result}${result === 'skipped' ? ', though what it tests changed' : ''}`);
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'areas') {
    const { why, base, areas } = plan({ event: process.env.EVENT, before: process.env.BEFORE },
      (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'inherit'] }));
    const lines = [`base=${base}`, ...Object.entries(areas).map(([area, is]) => `${area}=${is}`)];
    console.log([why, ...lines].join('\n'));
    if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, lines.join('\n') + '\n');
  } else if (process.argv[2] === 'verdict') {
    const problems = verdict(JSON.parse(process.env.NEEDS));
    console.log(problems.length ? problems.map(p => `::error::${p}`).join('\n') : 'Every job passed, or had nothing to test.');
    process.exitCode = problems.length ? 1 : 0;
  } else { console.error('Usage: node tools/ci.mjs areas | verdict'); process.exitCode = 2; }
}
