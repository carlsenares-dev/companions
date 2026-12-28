// The signed trial release, installed and checked by the built desktop app on a hosted runner.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { startApp } from './app.mjs';
import { lentOut } from './unattended.mjs';
import { command, releaseFiles, sha256 } from '../../scripts/release-files.mjs';
import { BASELINE, OLDER, TRIAL_ORIGIN, trialFeed } from '../../scripts/release-trial.mjs';
import { currentVersion } from '../../scripts/version.mjs';

const windows = process.platform === 'win32';
const product = 'CompanionsTrial';
const TIMEOUT = 100_000;

async function until(description, check) {
  const end = Date.now() + TIMEOUT;
  while (Date.now() < end) {
    const result = check();
    if (result) return result;
    await sleep(200);
  }
  throw new Error(`Timed out waiting for ${description}`);
}

function installBaseline(folder, output) {
  const applications = join(homedir(), 'Applications');
  if (!windows) mkdirSync(applications, { recursive: true });
  const installed = windows ? join(output, 'installed') : join(realpathSync(applications), `${product}.app`);
  assert.ok(!existsSync(installed), `Trial destination already exists: ${installed}`);
  if (windows) {
    const { installer } = releaseFiles(BASELINE, product);
    // NSIS requires /D to be last and unquoted, including for a path with spaces.
    execFileSync(join(folder, 'nsis', installer), ['/S', `/D=${installed}`], {
      windowsVerbatimArguments: true, timeout: TIMEOUT, stdio: 'inherit',
    });
    assert.ok(existsSync(join(installed, 'uninstall.exe')));
    return join(installed, 'companions.exe');
  }
  execFileSync('/usr/bin/ditto', [join(folder, 'macos', `${product}.app`), installed]);
  execFileSync('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', installed]);
  return join(installed, 'Contents', 'MacOS', 'companions');
}

function runningAt(program) {
  if (windows) {
    const script = `
      $running = Get-CimInstance Win32_Process -Filter "Name='companions.exe'" |
        Where-Object { $_.ExecutablePath -eq $env:COMPANIONS_TRIAL_PROGRAM }
      ConvertTo-Json -InputObject @($running | ForEach-Object ProcessId) -Compress`;
    return JSON.parse(execFileSync('pwsh', ['-NoProfile', '-NonInteractive', '-Command', script], {
      env: { ...process.env, COMPANIONS_TRIAL_PROGRAM: program }, encoding: 'utf8', timeout: 15_000,
    }));
  }
  const rows = execFileSync('/bin/ps', ['-ww', '-ax', '-o', 'pid=,command='], { encoding: 'utf8', timeout: 15_000 });
  return rows.trim().split('\n').flatMap(row => {
    const [, pid, args] = /^\s*(\d+)\s+(.*)$/.exec(row) ?? [];
    return args === program || args?.startsWith(program + ' ') ? [Number(pid)] : [];
  });
}

async function stopInstalled(program) {
  for (const pid of runningAt(program)) {
    try { process.kill(pid, 'SIGKILL'); } catch (e) { if (e.code !== 'ESRCH') throw e; }
  }
  await until('the trial app to stop', () => runningAt(program).length === 0);
}

function updateEvents(app) {
  app.log.read();
  return app.log.since().filter(entry => entry.kind === 'update');
}

async function appEvent(app, event, version) {
  return until(`updater event "${event}" for ${version}`, () => {
    const entries = updateEvents(app);
    const found = entries.find(entry => entry.event === event && (
      entry.version === version || (event === 'refused' && entries.some(e => e.event === 'found' && e.version === version))
    ));
    if (found) return found;
    // (The app goes on after a refusal, up to "on".)
    const unexpected = entries.find(entry =>
      (event !== 'on' && entry.event === 'not installed') || (entry.problem && !(event === 'on' && entry.event === 'refused'))
      || (['refused', 'newest', 'not installed'].includes(event) && entry.event === 'ready'));
    if (unexpected || app.exit) throw new Error(JSON.stringify(unexpected ?? app.exit));
  });
}

await command(import.meta.url, async ([bundle, release, out]) => {
  assert.ok(lentOut(), 'The native trial installs an app on a GitHub-hosted runner.');
  assert.ok(bundle && release && out && (windows || process.platform === 'darwin'));
  assert.equal(currentVersion(), BASELINE);
  mkdirSync(resolve(out), { recursive: true });
  const output = realpathSync(out);
  const manifest = JSON.parse(readFileSync(join(release, 'latest.json'), 'utf8'));
  const { version } = manifest;
  assert.notEqual(version, BASELINE);
  const target = windows ? 'windows-x86_64' : `darwin-${process.arch === 'arm64' ? 'aarch64' : 'x86_64'}`;
  const original = manifest.platforms[target];
  const asset = new URL(original.url);
  assert.equal(asset.origin, TRIAL_ORIGIN);
  const name = decodeURIComponent(basename(asset.pathname));
  const { installer, macUpdate } = releaseFiles(version, product);
  assert.equal(name, windows ? installer : macUpdate);
  const good = readFileSync(join(release, name));
  const damaged = Buffer.from(good);
  damaged[Math.floor(damaged.length / 2)] ^= 1;
  const signatures = JSON.parse(process.env.NATIVE_SIGNATURES)[name];
  assert.ok(signatures?.wrongKey && signatures?.older);

  const requests = [];
  let offer = manifest;
  let payload = good;
  const server = createServer((req, res) => {
    const path = req.url;
    requests.push(path);
    if (path === trialFeed(BASELINE) || path === trialFeed(version)) {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(offer));
    } else if (path === asset.pathname) {
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': payload.length }).end(payload);
    } else {
      res.writeHead(404).end();
    }
  });
  const address = new URL(TRIAL_ORIGIN);
  await new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(Number(address.port), address.hostname, accept);
  });

  let program;
  const start = (label, repair) => {
    const folder = join(output, label);
    const config = join(folder, 'settings');
    mkdirSync(config, { recursive: true });
    if (repair) writeFileSync(join(config, 'starts.json'), '{"unfinished":2}');
    return startApp({ program, folder, flags: 'log' });
  };
  const downloads = () => requests.filter(path => path === asset.pathname).length;
  try {
    program = installBaseline(bundle, output);
    const before = sha256(program);
    // `why`: what the app says of the file it downloaded. Without it, it leaves the release alone and says `event`.
    for (const { label, signature, bytes, offeredVersion, needs, event = 'refused', why } of [
      { label: 'wrong-key', signature: signatures.wrongKey, bytes: good, offeredVersion: version,
        why: /created with a different key/ },
      { label: 'damaged-file', signature: original.signature, bytes: damaged, offeredVersion: version,
        why: /signature verification failed/i },
      // The right key, and signed for an older version than the one it is offered as.
      { label: 'older-signature', signature: signatures.older, bytes: good, offeredVersion: version,
        why: new RegExp(`signed for version ${OLDER.replaceAll('.', '\\.')} but .* announced version ${version.replaceAll('.', '\\.')}`) },
      { label: 'older-version', signature: signatures.older, bytes: good, offeredVersion: OLDER, event: 'newest' },
      { label: 'newer-system', signature: original.signature, bytes: good, offeredVersion: version,
        needs: { macos: '99.0', windows: '99.0' }, event: 'not installed' },
    ]) {
      offer = { ...manifest, version: offeredVersion, platforms: { ...manifest.platforms, [target]: { ...original, signature } } };
      if (needs) offer.minimum_system = needs;
      payload = bytes;
      const current = requests.length;
      const app = start(label, true);
      try {
        const said = await appEvent(app, event, event === 'newest' ? BASELINE : offeredVersion);
        if (why) assert.match(said.problem, why);
        if (needs) assert.match(said.why, /newer system \(99\.0\)/);
        await appEvent(app, 'on', BASELINE);
        assert.deepEqual(requests.slice(current), why ? [trialFeed(BASELINE), asset.pathname] : [trialFeed(BASELINE)]);
        assert.ok(!updateEvents(app).some(entry => entry.event === 'install'));
        assert.equal(sha256(program), before);
        console.log(`The app refused ${label}`);
      } finally {
        await app.end();
      }
    }

    offer = manifest;
    payload = good;
    const previousDownloads = downloads();
    const app = start('valid-update', true);
    try {
      await appEvent(app, 'ready', version);
      const installing = await appEvent(app, 'install', version);
      assert.equal(installing.when, 'repair');
      assert.equal(installing.restart, true);
      const exited = await until('the baseline app to exit', () => app.exit);
      assert.equal(exited.code, 0, exited.why);
      await until(`the restarted app to check as ${version}`, () => requests.includes(trialFeed(version)));
      assert.notEqual(sha256(program), before, 'The installer must replace the checked executable');
    } finally {
      await app.end();
    }

    // The OS may relaunch without the caller's debug environment. Give the updated
    // app a log of its own to observe the answer to the very same offer.
    await stopInstalled(program);
    const updated = start('after-update', false);
    try {
      await appEvent(updated, 'on', version);
      await appEvent(updated, 'newest', version);
      assert.equal(downloads() - previousDownloads, 1, 'Only the initial good update should be downloaded');
      console.log(`The app updated from ${BASELINE} to ${version}, restarted, and found nothing newer`);
    } finally {
      await updated.end();
    }
  } catch (error) {
    console.error('Trial HTTP requests', requests);
    throw error;
  } finally {
    try {
      if (program) await stopInstalled(program);
    } finally {
      await new Promise(accept => server.close(accept));
    }
  }
});
