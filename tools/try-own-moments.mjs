import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const node = (args, options = {}) => spawnSync(process.execPath, args, { encoding: 'utf8', stdio: 'inherit', ...options });
const filename = 'tools/own-moments.test.mjs', patch = 'tools/own-moments-before.patch';
const out = mkdtempSync(join(tmpdir(), 'moments-'));
const build = name => {
  const file = join(out, name, 'companions.min.js'), { status } = node(['web/build.mjs', '--out', file]);
  console.log(`Website ${name} build exit ${status}`);
  try { console.log(`Website ${name} gzip bytes ${gzipSync(readFileSync(file), { level: 9 }).length}`); } catch {}
  return status;
};
const trace = () => {
  const got = node(['tools/trace-own-moments.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] });
  if (got.status !== 0) console.error(`The frame trace exited ${got.status}`);
  return got.status === 0 ? got.stdout : null;
};
try {
  const after = build('after'), afterFrames = trace();
  git('apply', '--unidiff-zero', '--reverse', patch);
  let before, beforeFrames, old;
  try {
    before = build('before');
    beforeFrames = trace();
    console.log('Own moments tests against the earlier code');
    const red = node(['--test', '--test-concurrency=1', '--test-timeout=60000', filename]);
    console.log(`Earlier tests exit ${red.status}`);
    console.log(`Earlier idle table check exit ${node(['tools/idle-reach.mjs', '--check']).status}`);
    git('add', '-u');
    old = git('-c', 'user.name=Companions', '-c', 'user.email=companion@example.invalid', 'commit-tree', git('write-tree'), '-m', 'Earlier companion files');
  } finally {
    git('reset', '--mixed', 'HEAD');
    git('apply', '--unidiff-zero', patch);
  }
  const matches = afterFrames !== null && afterFrames === beforeFrames;
  console.log(`Seeded frames (ten trips and one duel) match: ${matches}`);
  if (!matches) console.log({ before: beforeFrames, after: afterFrames });
  const older = node(['--test', '--test-name-pattern=earlier reader', filename], { env: { ...process.env, OWN_MOMENTS_BEFORE: old } });
  if (before !== 0 || after !== 0 || !matches || older.status !== 0) process.exitCode = 1;
} finally { rmSync(out, { recursive: true, force: true }); }
