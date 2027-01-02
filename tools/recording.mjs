#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, mkdtempSync, openSync, realpathSync, rmSync, statSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { compare, manifest, readManifest } from './recording/format.mjs';
import { scenes, duration } from './recording/scenes.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const runner = fileURLToPath(new URL('./recording/runner.mjs', import.meta.url));
const help = `node tools/recording.mjs [--scene <name>] [--out <file>]
node tools/recording.mjs --compare <file>
node tools/recording.mjs --before <commit> [--scene <name>] [--web-records]
node tools/recording.mjs --digest [--scene <name>] [--seconds <n>]
node tools/recording.mjs --list

Record ten pretend minutes per scene, at 30 frames per second. Repeat --scene
to select several. --seconds <n> makes a shorter recording for a quick check.
Without --out the recording goes to standard output and timings to standard error.
--compare plays the scenes and duration named in that recording against this tree.
--before extracts app sources from a local Git commit and runs the same scenes
against both trees. A difference exits with status 1.
--web-records gives the current tree the website's lightweight action records.
--digest prints a line for every ten seconds of a scene in place of the recording:
what was there as a hash, and the random numbers drawn so far. Two trees that
aren't in one checkout are compared by these lines.

Scenes
${Object.keys(scenes).join('\n')}`;

export function capture({ tree = root, names, seconds, file, override = null, quiet = false, webRecords = false }) {
  const fd = file ? openSync(file, 'w') : 1;
  const started = process.hrtime.bigint();
  try {
    writeSync(fd, JSON.stringify(manifest(names, seconds)) + '\n');
    for (const scene of names) {
      const start = process.hrtime.bigint();
      const result = spawnSync(process.execPath, [runner, realpathSync(tree), scene, String(seconds), '1',
        ...(override ? [override.path, override.file] : [])], {
        env: { ...process.env, TZ: 'UTC', LANG: 'C', LC_ALL: 'C', RECORD_WEB_RECORDS: webRecords ? '1' : '' },
        stdio: ['ignore', fd, quiet ? 'pipe' : 'inherit'],
      });
      if (result.error) throw result.error;
      if (result.status !== 0) throw new Error(`${scene} failed (${result.signal ?? result.status})${result.stderr ? '\n' + result.stderr : ''}`);
      if (!quiet) process.stderr.write(`${scene} took ${elapsed(start)}s\n`);
    }
    if (!quiet) process.stderr.write(`Total ${elapsed(started)}s\n`);
  } finally { if (file) closeSync(fd); }
}
// What one scene looks like in ten seconds each: [second it starts at, hash, random numbers so far].
export function digests(name, seconds, { tree = root, override = null } = {}) {
  const result = spawnSync(process.execPath, [runner, realpathSync(tree), name, String(seconds), '1', ...(override ? [override.path, override.file] : [])], {
    env: { ...process.env, TZ: 'UTC', LANG: 'C', LC_ALL: 'C', RECORD_WEB_RECORDS: '', RECORD_DIGEST: '1' }, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (result.status !== 0) throw new Error(`${name} failed (${result.signal ?? result.status})\n${result.stderr}`);
  const rows = result.stdout.trimEnd().split('\n').map(line => JSON.parse(line)), tens = [];
  for (let at = 0; at < rows.length; at += 10) {
    const part = rows.slice(at, at + 10), hash = createHash('sha256');
    for (const row of part) hash.update(row[2]);
    tens.push([at, hash.digest('hex').slice(0, 16), part.at(-1)[3]]);
  }
  return { tens, seen: result.stderr.trim() };
}
const elapsed = start => (Number(process.hrtime.bigint() - start) / 1e9).toFixed(2);
const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' });
function success(child) {
  return new Promise((ok, fail) => {
    child.once('error', fail);
    child.once('close', (code, signal) => code === 0 ? ok() : fail(new Error(`Could not extract earlier sources (${signal ?? code})`)));
  });
}

export async function earlier(commit, dir) {
  const verified = git('rev-parse', '--verify', '--end-of-options', `${commit}^{commit}`);
  if (verified.status !== 0) throw new Error('The earlier commit is unavailable in this checkout');
  const ref = verified.stdout.trim(), listing = git('ls-tree', '-r', '-z', '--name-only', ref);
  if (listing.status !== 0) throw new Error('Could not list the earlier sources');
  const paths = listing.stdout.split('\0').filter(path => /\.(m?js|json)$/.test(path) && !path.endsWith('/stills.json'));
  const archive = spawn('git', ['archive', ref, '--', ...paths], { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] });
  const extract = spawn('tar', ['-xf', '-', '-C', dir], { stdio: ['pipe', 'ignore', 'inherit'] });
  extract.stdin.on('error', error => { if (error.code !== 'EPIPE') archive.kill(); });
  archive.stdout.pipe(extract.stdin);
  const results = await Promise.allSettled([success(archive), success(extract)]);
  const failed = results.find(result => result.status === 'rejected');
  if (failed) throw failed.reason;
}

async function main() {
  const { values } = parseArgs({ options: {
    scene: { type: 'string', multiple: true }, seconds: { type: 'string' }, out: { type: 'string' },
    compare: { type: 'string' }, before: { type: 'string' }, list: { type: 'boolean' }, help: { type: 'boolean' },
    'web-records': { type: 'boolean' }, digest: { type: 'boolean' },
  } });
  if (values.help || values.list) return console.log(help);
  if (values.before && values.compare) throw new Error('Choose either --before or --compare');
  const known = values.compare ? readManifest(values.compare) : null;
  const names = values.scene ?? known?.scenes ?? Object.keys(scenes);
  const seconds = Number(values.seconds ?? known?.seconds ?? duration);
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > duration) throw new Error(`Choose seconds from 1 through ${duration}`);
  if (!names.length || new Set(names).size !== names.length || names.some(name => !Object.hasOwn(scenes, name))) throw new Error('Choose distinct scenes from --list');
  if (values.compare && values.out) {
    const before = statSync(values.compare), now = statSync(values.out, { throwIfNoEntry: false });
    if (before.dev === now?.dev && before.ino === now.ino) throw new Error('Use a different output file for the new recording');
  }
  if (values.digest) {
    if (values.before || values.compare || values.out) throw new Error('--digest goes with --scene and --seconds alone');
    for (const name of names) {
      const start = process.hrtime.bigint();
      let tens, seen;
      try { ({ tens, seen } = digests(name, seconds)); }
      catch (error) { console.log(error.message); process.exitCode = 1; continue; }
      for (const [at, hash, draws] of tens) console.log(`digest ${name} ${at} ${hash} ${draws}`);
      process.stderr.write(`${seen}\n${name} took ${elapsed(start)}s\n`);
    }
    return;
  }
  const webRecords = values['web-records'];
  if (!values.before && !values.compare) return capture({ names, seconds, file: values.out, webRecords });

  const tmp = realpathSync(mkdtempSync(join(tmpdir(), 'companions-recording-')));
  try {
    const before = values.compare ?? join(tmp, 'before.ndjson'), now = values.out ?? join(tmp, 'now.ndjson');
    if (values.before) {
      await earlier(values.before, tmp);
      process.stderr.write('Earlier tree\n');
      capture({ tree: tmp, names, seconds, file: before });
    }
    process.stderr.write('Current tree\n');
    capture({ names, seconds, file: now, webRecords });
    const first = compare(before, now);
    console.log(first ?? 'the same');
    if (first) process.exitCode = 1;
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.message); process.exitCode = 2; });
}
