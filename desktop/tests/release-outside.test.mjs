import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  createHash, createPrivateKey, createPublicKey, generateKeyPairSync, randomBytes, sign, verify,
} from 'node:crypto';
import {
  appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync,
  rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { currentVersion, setVersion } from '../scripts/version.mjs';
import { installer, macArchive } from './release-fixtures.mjs';

const desktop = fileURLToPath(new URL('../', import.meta.url));
// (The repository the app looks for updates in, or the check stops for that.)
const repository = new URL(JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url), 'utf8'))
  .plugins.updater.endpoints[0]).pathname.split('/').slice(1, 3).join('/');
const commit = 'a'.repeat(40);
const otherCommit = 'b'.repeat(40);
const tagObject = 'c'.repeat(40);
const fakeToken = 'fixture-token-' + randomBytes(12).toString('hex');
const secretNames = [
  'TAURI_SIGNING_PRIVATE_KEY', 'TAURI_SIGNING_PRIVATE_KEY_PASSWORD', 'APPLE_CERTIFICATE',
  'APPLE_CERTIFICATE_PASSWORD', 'APPLE_API_ISSUER', 'APPLE_API_KEY', 'APPLE_API_PRIVATE_KEY',
];

// (A stand-in for a command is a script that starts by itself, which Windows doesn't know. The scripts that ask GitHub
// run on Linux only: without this every refusal here would pass for the wrong reason.)
const posix = { skip: process.platform === 'win32' && 'the stand-in for gh needs a system with scripts that start by themselves' };

const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file, value) => writeFileSync(file, JSON.stringify(value));
const b64 = (bytes) => Buffer.from(bytes).toString('base64');
const unb64 = (text) => Buffer.from(text, 'base64');
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const prehash = (bytes) => createHash('blake2b512').update(bytes).digest();
function contents(name) {
  const version = /^Companions_(.+?)_/.exec(name)?.[1];
  if (name.endsWith('.exe')) return installer(version);
  if (name.endsWith('.app.tar.gz')) return macArchive(version);
  return Buffer.concat([Buffer.from('Fixture for ' + name), Buffer.from([0, 255, 13, 10])]);
}

function minisignKey(id = randomBytes(8)) {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const raw = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32);
  return {
    id,
    privateKey,
    pubkey: b64('untrusted comment: minisign fixture public key\n' +
      b64(Buffer.concat([Buffer.from('Ed'), id, raw])) + '\n'),
  };
}

function signature(bytes, key, name, version, { legacy = false, untrusted = 'fixture signature' } = {}) {
  const signed = sign(null, legacy ? bytes : prehash(bytes), key.privateKey);
  const packet = Buffer.concat([Buffer.from(legacy ? 'Ed' : 'ED'), key.id, signed]);
  const comment = 'timestamp:1790000000\tfile:' + name + (version === undefined ? '' : '\tversion:' + version);
  const commentSignature = sign(null, Buffer.concat([signed, Buffer.from(comment)]), key.privateKey);
  return b64(['untrusted comment: ' + untrusted, b64(packet),
    'trusted comment: ' + comment, b64(commentSignature), ''].join('\n'));
}

function verifies(bytes, encoded, pubkey, version) {
  const publicPacket = unb64(unb64(pubkey).toString().split('\n')[1]);
  const [, encodedPacket, trusted, global] = unb64(encoded).toString().split('\n');
  const packet = unb64(encodedPacket);
  const signed = packet.subarray(10);
  const comment = trusted.slice('trusted comment: '.length);
  const publicKey = createPublicKey({
    key: Buffer.concat([Buffer.from('302a300506032b6570032100', 'hex'), publicPacket.subarray(10)]),
    format: 'der',
    type: 'spki',
  });
  return packet.subarray(0, 2).toString() === 'ED' &&
    packet.subarray(2, 10).equals(publicPacket.subarray(2, 10)) &&
    comment.split('\t').includes('version:' + version) &&
    verify(null, prehash(bytes), publicKey, signed) &&
    verify(null, Buffer.concat([signed, Buffer.from(comment)]), publicKey, unb64(global));
}

function executable(path, exportedFunction) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, '#!/usr/bin/env node\n' +
    'import(' + JSON.stringify(import.meta.url) + ').then(m => m.' + exportedFunction + '()).catch(e => {\n' +
    '  console.error(e.message); process.exitCode = 1;\n});\n', { mode: 0o755 });
}

function workspace(t, { version = currentVersion(), copy = false, key = minisignKey() } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'release-outside-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, 'bin');
  mkdirSync(bin);
  symlinkSync(process.execPath, join(bin, 'node'));
  executable(join(bin, 'gh'), 'fakeGh');
  const cwd = copy ? join(root, 'desktop') : desktop;
  if (copy) {
    for (const name of ['scripts', 'package.json', 'package-lock.json',
      'src-tauri/tauri.conf.json', 'src-tauri/tauri.macos.conf.json', 'src-tauri/windows/hooks.nsh',
      'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock']) {
      mkdirSync(dirname(join(cwd, name)), { recursive: true });
      cpSync(join(desktop, name), join(cwd, name), { recursive: true });
    }
    setVersion(version, cwd);
    const configPath = join(cwd, 'src-tauri/tauri.conf.json');
    const config = json(configPath);
    config.plugins.updater.pubkey = key.pubkey;
    writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n');
  }
  const folder = join(root, 'files');
  const config = join(root, 'config.json');
  const github = join(root, 'github.json');
  const log = join(root, 'commands.jsonl');
  const home = join(root, 'home');
  for (const path of [folder, home]) mkdirSync(path);
  writeJson(config, { plugins: { updater: { pubkey: key.pubkey } } });
  const tag = 'v' + version;
  const url = 'https://github.com/' + repository + '/releases/download/' + tag;
  const win = 'Companions_' + version + '_x64-setup.exe';
  const mac = 'Companions_' + version + '_universal.app.tar.gz';
  const env = {
    WINDOWS_SHA256: JSON.stringify({ [win]: hash(contents(win)) }),
    MAC_SHA256: JSON.stringify({ [mac]: hash(contents(mac)) }),
    PATH: bin, HOME: home, TMPDIR: root, CI: 'true', GH_PROMPT_DISABLED: '1',
    GITHUB_REPOSITORY: repository, GH_REPO: repository, GH_TOKEN: fakeToken,
    GITHUB_SHA: commit, GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: tag, TRIAL: 'false',
    NOTARIZED: 'true', RELEASE_TEST_GITHUB: github, RELEASE_TEST_LOG: log,
    GITHUB_OUTPUT: join(root, 'github-output'), GITHUB_STEP_SUMMARY: join(root, 'github-summary'),
    ...Object.fromEntries(secretNames.map(name => ['HAS_' + name, 'false'])),
  };
  return {
    root, cwd, folder, config, key, version, tag, url, env, github, log,
    win, mac,
    dmg: 'Companions_' + version + '_universal.dmg',
  };
}

function commands(log) {
  return existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map(line => JSON.parse(line)) : [];
}

function run(w, script, args = [], { env = {}, status = 0 } = {}) {
  const entry = join('scripts', script + '.mjs');
  assert.ok(existsSync(join(w.cwd, entry)), entry + ' is missing from this checkout');
  const vars = { ...w.env, ...env };
  const secrets = ['GH_TOKEN', ...secretNames].map(name => [name, vars[name]]);
  const result = spawnSync(process.execPath, [entry, ...args], {
    cwd: w.cwd, env: vars, encoding: 'utf8', timeout: 15_000, maxBuffer: 2 * 1024 * 1024,
  });
  const calls = commands(w.log);
  const workflowOutput = [vars.GITHUB_OUTPUT, vars.GITHUB_STEP_SUMMARY]
    .filter(file => existsSync(file)).map(file => readFileSync(file, 'utf8'));
  const visible = [result.stdout, result.stderr, ...workflowOutput, ...calls.map(call => JSON.stringify(call))];
  for (const [name, value] of secrets) {
    if (value) assert.ok(!visible.some(text => text?.includes(value)), name + ' appeared in output or command arguments');
  }
  const unknown = calls.find(call => call.unknown);
  assert.ok(!unknown, unknown && unknown.unknown);
  assert.ifError(result.error);
  assert.equal(result.status, status, script + ' status (stderr: ' + result.stderr + ')');
  if (status === 1) assert.ok(result.stderr.trim(), script + ' must explain the failure on stderr');
  return result;
}

function tree(folder) {
  if (!existsSync(folder)) return {};
  return Object.fromEntries(readdirSync(folder, { recursive: true, withFileTypes: true })
    .map(entry => {
      const file = join(entry.parentPath, entry.name);
      const value = entry.isDirectory() ? 'directory' : hash(readFileSync(file));
      return [relative(folder, file), value];
    }));
}

function putUpdate(w, name, { bytes = contents(name), key = w.key, version = w.version } = {}) {
  const file = join(w.folder, name);
  writeFileSync(file, bytes);
  writeFileSync(file + '.sig', signature(bytes, key, name, version));
  return file;
}

function makeUpdates(w) {
  return [putUpdate(w, w.win), putUpdate(w, w.mac)];
}

function manifest(w, files) {
  const update = (file) => ({
    url: w.url + '/' + basename(file),
    signature: readFileSync(file + '.sig', 'utf8').trim(),
  });
  return {
    version: w.version,
    pub_date: '2026-01-01T00:00:00Z',
    platforms: { 'windows-x86_64': update(files[0]),
      'darwin-aarch64': update(files[1]), 'darwin-x86_64': update(files[1]) },
  };
}

function changeSignature(file, change) {
  const path = file + '.sig';
  writeFileSync(path, change(readFileSync(path, 'utf8')));
}

const decodeChange = (change) => (text) => b64(change(unb64(text).toString()));

const attacks = {
  'a different key': (w, file) => putUpdate(w, basename(file), { key: minisignKey() }),
  'a different key with the same id': (w, file) => putUpdate(w, basename(file), { key: minisignKey(w.key.id) }),
  'a changed file of the same size': (_, file) => {
    const bytes = readFileSync(file);
    bytes[0] ^= 1;
    writeFileSync(file, bytes);
  },
  'a truncated file': (_, file) => writeFileSync(file, readFileSync(file).subarray(0, -1)),
  'a valid signature copied from another file': (w, file) => cpSync(join(w.folder, w.win + '.sig'), file + '.sig'),
  'a changed signed comment': (_, file) => changeSignature(file, decodeChange(text => text.replace('1790000000', '1790000001'))),
  'a signature for another version': (w, file) => putUpdate(w, basename(file), { version: '999.0.0' }),
  'a version only in the unsigned comment': (w, file) => writeFileSync(file + '.sig',
    signature(readFileSync(file), w.key, basename(file), undefined, { untrusted: 'fixture\tversion:' + w.version })),
  'a legacy signature over the raw file': (w, file) => writeFileSync(file + '.sig',
    signature(readFileSync(file), w.key, basename(file), w.version, { legacy: true })),
  'an empty signature file': (_, file) => writeFileSync(file + '.sig', ''),
  'two complete signatures in one file': (_, file) => changeSignature(file, text => text + '\n' + text),
  'a doubled decoded signature': (_, file) => changeSignature(file, decodeChange(text => text + text)),
  'an oversized signature with a valid signed payload': (w, file) => writeFileSync(file + '.sig',
    signature(readFileSync(file), w.key, basename(file), w.version, { untrusted: 'x'.repeat(1024 * 1024) })),
  'a CRLF signature with the wrong signed version': (w, file) => {
    putUpdate(w, basename(file), { version: '999.0.0' });
    changeSignature(file, decodeChange(text => text.replaceAll('\n', '\r\n')));
  },
  'a missing signature': (_, file) => rmSync(file + '.sig'),
};

function checkFixtureSignatures() {
  const key = minisignKey();
  const sameId = minisignKey(key.id);
  const bytes = contents('installer');
  const version = '1.2.3-rc.1';
  const encoded = signature(bytes, key, 'installer', version);
  assert.ok(verifies(bytes, encoded, key.pubkey, version));
  assert.ok(!verifies(contents('archive'), encoded, key.pubkey, version));
  assert.ok(!verifies(bytes, encoded, sameId.pubkey, version));
  assert.ok(!verifies(bytes, encoded, key.pubkey, '1.2.3'));
  const forged = decodeChange(text => text.replace('1790000000', '1790000001'))(encoded);
  assert.ok(!verifies(bytes, forged, key.pubkey, version));
}

function updateTests() {
  test('verify-update reads a default signature and accepts an explicit signature and version', t => {
    const w = workspace(t);
    const [file] = makeUpdates(w);
    run(w, 'verify-update', [file, '--config', w.config]);
    const alternate = join(w.root, 'alternate.sig');
    const version = '999.0.0-rc.1';
    writeFileSync(alternate, signature(readFileSync(file), w.key, w.win, version));
    run(w, 'verify-update', [file, alternate, '--version', version, '--config', w.config]);
    run(w, 'verify-update', [file, alternate, '--version', w.version, '--config', w.config], { status: 1 });
  });

  for (const [name, attack] of Object.entries(attacks)) {
    test('verify-update and latest-json refuse ' + name, t => {
      const w = workspace(t);
      const [, file] = makeUpdates(w);
      attack(w, file);
      const before = tree(w.folder);
      run(w, 'verify-update', [file, '--version', w.version, '--config', w.config], { status: 1 });
      run(w, 'latest-json', [w.folder, w.url, '--config', w.config], { status: 1 });
      assert.deepEqual(tree(w.folder), before);
    });
  }

  test('latest-json also verifies the Windows installer before writing', t => {
    const w = workspace(t);
    const [file] = makeUpdates(w);
    attacks['a different key with the same id'](w, file);
    const before = tree(w.folder);
    run(w, 'latest-json', [w.folder, w.url, '--config', w.config], { status: 1 });
    assert.deepEqual(tree(w.folder), before);
  });

  test('latest-json writes one verified update for each supported target and never overwrites it', t => {
    const w = workspace(t);
    const files = makeUpdates(w);
    const before = tree(w.folder);
    const output = join(w.folder, 'latest.json');
    run(w, 'latest-json', [w.folder, w.url + '/', '--config', w.config]);
    const latest = json(output);
    assert.equal(latest.version, w.version);
    assert.ok(Number.isFinite(Date.parse(latest.pub_date)));
    assert.deepEqual(Object.keys(latest.platforms).sort(), Object.keys(manifest(w, files).platforms).sort());
    for (const [target, expected] of Object.entries(manifest(w, files).platforms)) {
      const { signature: signed, url } = latest.platforms[target];
      assert.equal(url, expected.url);
      const file = files.find(file => url.endsWith('/' + basename(file)));
      assert.ok(verifies(readFileSync(file), signed, w.key.pubkey, w.version), target);
    }
    assert.deepEqual(tree(w.folder), { ...before, 'latest.json': hash(readFileSync(output)) });
    writeFileSync(output, 'Keep these existing bytes.\n');
    const existing = tree(w.folder);
    run(w, 'latest-json', [w.folder, w.url, '--config', w.config], { status: 1 });
    assert.deepEqual(tree(w.folder), existing);
  });

  const otherWindows = 'Companions_999.0.0_x64-setup.exe';
  for (const [name, change] of Object.entries({
    'a missing system': (_, files) => { rmSync(files[1]); rmSync(files[1] + '.sig'); },
    'an installer named for another version': (w, [file]) => {
      rmSync(file);
      rmSync(file + '.sig');
      putUpdate(w, otherWindows);
    },
    'two installers for the same version': w => { putUpdate(w, 'Extra_' + w.version + '_x64-setup.exe'); },
    'a missing download beside a valid signature': (_, files) => { rmSync(files[1]); },
  })) {
    test('latest-json refuses ' + name + ' without writing anything', t => {
      const w = workspace(t);
      change(w, makeUpdates(w));
      const before = tree(w.folder);
      run(w, 'latest-json', [w.folder, w.url, '--config', w.config], { status: 1 });
      assert.deepEqual(tree(w.folder), before);
    });
  }
}

function artifactTests() {
  const cases = {
    'an exact artifact from this attempt': () => {},
    'a partial rerun': (_, env) => { env.GITHUB_RUN_ATTEMPT = '3'; },
    'a missing file': w => { rmSync(join(w.folder, w.win)); },
    'an additional file': w => { writeFileSync(join(w.folder, 'extra.txt'), 'extra'); },
    'a renamed file': w => { renameSync(join(w.folder, w.win), join(w.folder, 'renamed.exe')); },
    'a changed file of the same size': w => { attacks['a changed file of the same size'](w, join(w.folder, w.win)); },
    'an extra name in the hash manifest': (w, env) => {
      env.SHA256 = JSON.stringify({ ...JSON.parse(env.SHA256), 'missing.exe': hash(contents(w.win)) });
    },
    'a matching hash for an unexpected file name': (w, env) => {
      renameSync(join(w.folder, w.win), join(w.folder, 'renamed.exe'));
      env.SHA256 = JSON.stringify({ 'renamed.exe': hash(contents(w.win)) });
    },
    'an additional file with a matching hash': (w, env) => {
      writeFileSync(join(w.folder, 'extra.txt'), 'extra');
      env.SHA256 = JSON.stringify({ ...JSON.parse(env.SHA256), 'extra.txt': hash('extra') });
    },
  };
  for (const [name, change] of Object.entries(cases)) {
    const status = name === 'an exact artifact from this attempt' ? 0 : 1;
    test('release-files ' + (status ? 'refuses ' : 'takes ') + name, t => {
      const w = workspace(t);
      const into = join(w.root, 'taken');
      mkdirSync(into);
      if (status) writeFileSync(join(into, 'keep.txt'), 'keep');
      const destination = tree(into);
      writeFileSync(join(w.folder, w.win), contents(w.win));
      const env = {
        SHA256: JSON.stringify({ [w.win]: hash(contents(w.win)) }),
        ATTEMPT: '2', GITHUB_RUN_ATTEMPT: '2',
      };
      change(w, env);
      const before = tree(w.folder);
      run(w, 'release-files', ['take', 'windows', w.folder, '--into', into, '--config', w.config], { env, status });
      assert.deepEqual(tree(into), status ? destination : { [w.win]: hash(contents(w.win)) });
      if (status) assert.deepEqual(tree(w.folder), before);
    });
  }
}

function logCall(call) {
  appendFileSync(process.env.RELEASE_TEST_LOG, JSON.stringify(call) + '\n');
}

function unknownCall(tool, args) {
  const message = 'Unexpected ' + tool + ' call: ' + JSON.stringify(args);
  logCall({ unknown: message });
  throw new Error(message);
}

export function fakeTauri() {
  const args = process.argv.slice(2);
  logCall({ tool: 'tauri', args });
  const [, , ...options] = args;
  const parsed = flags(options, { values: ['app-version'], aliases: {} }, () => unknownCall('tauri', args));
  if (args[0] !== 'signer' || args[1] !== 'sign' || parsed.words.length !== 1 || !parsed.options['app-version']) {
    unknownCall('tauri', args);
  }
  const keyText = process.env.TAURI_SIGNING_PRIVATE_KEY;
  const password = process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD;
  if (!keyText || !password) throw new Error('The signer did not get both values in its environment');
  if (process.env.RELEASE_TEST_SIGN_FAIL === 'true') {
    throw new Error('Fixture signer failed with ' + keyText + ' and ' + password);
  }
  const fixture = json(process.env.RELEASE_TEST_SIGNER);
  const privateKey = createPrivateKey({ key: unb64(keyText), format: 'der', type: 'pkcs8' });
  const file = parsed.words[0];
  const signed = signature(readFileSync(file), { privateKey, id: unb64(fixture.id) },
    basename(file), parsed.options['app-version']);
  writeFileSync(file + '.sig', signed);
}

function signer(w) {
  const cli = join(w.cwd, 'node_modules/@tauri-apps/cli/tauri.js');
  const bin = join(w.cwd, 'node_modules/.bin/tauri');
  executable(cli, 'fakeTauri');
  mkdirSync(dirname(bin), { recursive: true });
  symlinkSync(cli, bin);
  const fixture = join(w.root, 'signer.json');
  writeJson(fixture, { id: b64(w.key.id) });
  return {
    RELEASE_TEST_SIGNER: fixture,
    TAURI_SIGNING_PRIVATE_KEY: b64(w.key.privateKey.export({ format: 'der', type: 'pkcs8' })),
    TAURI_SIGNING_PRIVATE_KEY_PASSWORD: 'fixture-password-' + randomBytes(12).toString('hex'),
  };
}

function signingTests() {
  for (const status of [0, 1]) {
    test('release-sign keeps its key and password out of output and arguments on ' +
      (status ? 'failure' : 'success'), t => {
      const w = workspace(t, { copy: true });
      const env = signer(w);
      for (const name of [w.win, w.mac]) writeFileSync(join(w.folder, name), contents(name));
      if (status) env.RELEASE_TEST_SIGN_FAIL = 'true';
      run(w, 'release-sign', [w.folder, '--config', w.config], { env, status });
      assert.ok(commands(w.log).some(call => call.tool === 'tauri'), 'the pinned CLI was never called');
      for (const name of [w.win, w.mac]) {
        const file = join(w.folder, name);
        assert.deepEqual(readFileSync(file), contents(name));
        if (!status) assert.ok(verifies(readFileSync(file), readFileSync(file + '.sig', 'utf8'), w.key.pubkey, w.version));
      }
    });
  }
}

function flags(args, { values = [], switches = [], aliases = {} }, unknown) {
  const options = {};
  const words = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') {
      words.push(...args.slice(i + 1));
      break;
    }
    if (!arg.startsWith('-')) {
      words.push(arg);
      continue;
    }
    const match = /^(-{1,2}[^=]+)(?:=(.*))?$/s.exec(arg);
    const option = match && (aliases[match[1]] ?? (match[1].startsWith('--') ? match[1].slice(2) : undefined));
    if (values.includes(option)) {
      const value = match[2] ?? args[++i];
      if (value === undefined) unknown();
      if (['field', 'raw-field', 'header', 'pattern'].includes(option)) {
        (options[option] ??= []).push(value);
      } else {
        options[option] = value;
      }
    } else if (switches.includes(option) && (match[2] === undefined || /^(true|false)$/.test(match[2]))) {
      options[option] = match[2] !== 'false';
    } else {
      unknown();
    }
  }
  return { options, words };
}

function report(value, options, unknown) {
  if (options.json) {
    const project = row => Object.fromEntries(options.json.split(',').map(key => [key, row[key]]));
    value = Array.isArray(value) ? value.map(project) : project(value);
  }
  if (options.slurp) value = [value];
  if (!options.jq) {
    console.log(JSON.stringify(value));
    return;
  }
  // These filters cover common command-line projections without requiring jq.
  let results = [value];
  for (const filter of options.jq.split(/\s+\|\s+/).map(part => part.trim())) {
    const select = /^select\(\s*\.([\w.]+)\s*(==|!=)\s*(.+?)\s*\)$/.exec(filter);
    if (select) {
      const expected = JSON.parse(select[3]);
      results = results.filter(row => (property(row, select[1]) === expected) === (select[2] === '=='));
      continue;
    }
    if (filter === 'length') { results = results.map(row => row?.length ?? 0); continue; }
    if (filter === '@tsv') { results = results.map(row => row.join('\t')); continue; }
    if (/^\[\s*\.[\w.]+(?:\s*,\s*\.[\w.]+)*\s*\]$/.test(filter)) {
      results = results.map(row => filter.slice(1, -1).split(',').map(path => property(row, path.trim().slice(1))));
      continue;
    }
    const path = /^\.([\w.]*)((?:\[\])|(?:\[\d+\]))?$/.exec(filter);
    if (!path) unknown();
    results = results.flatMap(row => {
      const selected = path[1] ? property(row, path[1]) : row;
      if (path[2] === '[]') return selected ?? [];
      if (path[2]) return [selected?.[Number(path[2].slice(1, -1))]];
      return [selected];
    });
  }
  for (const value of results) console.log(typeof value === 'string' ? value : JSON.stringify(value ?? null));
}

function property(value, path) {
  return path.split('.').reduce((value, part) => value?.[part], value);
}

function releaseView(release, repo) {
  const url = 'https://github.com/' + repo + '/releases/tag/' + release.tag_name;
  const api = 'https://api.github.com/repos/' + repo + '/releases/' + release.id;
  return {
    ...release, tagName: release.tag_name, name: release.name, isDraft: release.draft,
    isPrerelease: release.prerelease, targetCommitish: release.target_commitish,
    html_url: url, url: api, upload_url: api + '/assets{?name,label}', body: '',
    assets: release.assets.map(({ bytes, ...asset }) => {
      const data = unb64(bytes);
      const download = 'https://github.com/' + repo + '/releases/download/' + release.tag_name + '/' + asset.name;
      return {
        ...asset, url: 'https://api.github.com/repos/' + repo + '/releases/assets/' + asset.id,
        apiUrl: 'https://api.github.com/repos/' + repo + '/releases/assets/' + asset.id,
        size: data.length, digest: 'sha256:' + hash(data), state: 'uploaded',
        browser_download_url: download, browserDownloadUrl: download,
      };
    }),
  };
}

function globMatches(name, pattern) {
  const escaped = pattern.replace(/[.+^$(){}|[\]\\]/g, '\\$&').replaceAll('*', '.*').replaceAll('?', '.');
  return new RegExp('^' + escaped + '$').test(name);
}

export function fakeGh() {
  const args = process.argv.slice(2);
  logCall({ tool: 'gh', args });
  const unknown = () => unknownCall('gh', args);
  const releaseCommand = args.includes('release');
  const parsed = flags(args, {
    values: ['repo', 'hostname', 'method', 'header', 'field', 'raw-field', 'input', 'jq', 'json',
      'limit', 'title', 'notes', 'notes-file', 'target', 'pattern', 'dir', 'output', 'discussion-category'],
    switches: ['include', 'silent', 'paginate', 'slurp', 'draft', 'prerelease', 'latest', 'clobber',
      'verify-tag', 'generate-notes', 'exclude-drafts', 'exclude-pre-releases', 'cleanup-tag',
      'yes', 'skip-existing'],
    aliases: { '-R': 'repo', '-X': 'method', '-H': 'header', '-F': releaseCommand ? 'notes-file' : 'field', '-f': 'raw-field',
      '-q': 'jq', '-i': 'include', '-L': 'limit', '-t': 'title', '-n': 'notes',
      '-p': 'prerelease', '-d': 'draft', '-D': 'dir',
      '-O': 'output', '-y': 'yes', '-s': 'silent' },
  }, unknown);
  const { options, words: [command, ...words] } = parsed;
  if (options.repo && options.repo !== process.env.GITHUB_REPOSITORY) unknown();
  const repo = process.env.GITHUB_REPOSITORY;
  const stateFile = process.env.RELEASE_TEST_GITHUB;
  if (!existsSync(stateFile)) unknown();
  const state = json(stateFile);
  const output = (value) => {
    if (options.include) console.log('HTTP/2.0 200 OK\ncontent-type: application/json\n');
    if (!options.silent) report(value, options, unknown);
  };
  const error = (reason = 'Not Found', code = 404) => { throw new Error('gh: ' + reason + ' (HTTP ' + code + ')'); };
  const write = () => writeJson(stateFile, state);
  const mutate = action => { state.mutations.push(action); write(); };
  const view = release => releaseView(release, repo);
  const byTag = tag => state.releases.find(release => release.tag_name === tag);
  const byId = id => state.releases.find(release => String(release.id) === id);
  const list = () => state.releases
    .filter(release => !(options['exclude-drafts'] && release.draft))
    .filter(release => !(options['exclude-pre-releases'] && release.prerelease));
  const requireRelease = release => release ?? error('release not found');
  const create = fields => {
    mutate('create');
    if (byTag(fields.tag_name)) error('release already exists', 422);
    const release = {
      id: 61, assets: [], tag_name: fields.tag_name, target_commitish: fields.target_commitish ?? 'main',
      draft: fields.draft ?? false, prerelease: fields.prerelease ?? false, name: fields.name ?? fields.tag_name,
    };
    state.releases.push(release);
    write();
    return release;
  };
  const edit = (release, fields) => {
    mutate('edit');
    for (const field of ['tag_name', 'target_commitish', 'draft', 'prerelease', 'name']) {
      if (fields[field] !== undefined) release[field] = fields[field];
    }
    write();
  };
  const upload = (release, name, bytes) => {
    mutate('upload ' + name);
    if (state.failure === 'upload' && release.assets.length > 0) error('fixture upload failed', 503);
    if (release.assets.some(asset => asset.name === name) && !options.clobber) error('asset already exists', 422);
    const asset = { id: state.nextAsset++, name, bytes: b64(bytes) };
    release.assets = release.assets.filter(asset => asset.name !== name).concat(asset);
    if (state.failure === 'extra' && release.assets.length === 1) {
      release.assets.push({ id: state.nextAsset++, name: 'unexpected.txt', bytes: b64('extra asset') });
    }
    write();
    return view(release).assets.find(item => item.id === asset.id);
  };
  const download = asset => {
    state.downloads.push(asset.name);
    write();
    const bytes = unb64(asset.bytes);
    if (state.failure === 'download' && asset.name.endsWith('.exe')) bytes[0] ^= 1;
    return bytes;
  };
  const remove = release => {
    mutate('delete');
    state.releases = state.releases.filter(item => item !== release);
    write();
  };
  const uploadPath = (release, path) => {
    const [file] = path.split('#');
    return upload(release, basename(file), readFileSync(file));
  };

  if (command === 'release') {
    const [verb, tag, ...files] = words;
    if (verb === 'list' && words.length === 1) {
      const releases = list().slice(0, Number(options.limit ?? 30));
      if (options.json || options.jq) output(releases.map(release => view(release)));
      else for (const release of releases) {
        console.log([release.name, release.draft ? 'Draft' : release.prerelease ? 'Pre-release' : 'Latest',
          release.tag_name, '2026-01-01'].join('\t'));
      }
      return;
    }
    if (verb === 'create' && tag) {
      const release = create({
        tag_name: tag, target_commitish: options.target, draft: options.draft,
        prerelease: options.prerelease, name: options.title,
      });
      for (const file of files) uploadPath(release, file);
      console.log(view(release).html_url);
      return;
    }
    if (!['view', 'edit', 'upload', 'download', 'delete'].includes(verb)) unknown();
    if (files.length && verb !== 'upload') unknown();
    const release = requireRelease(tag ? byTag(tag) : list().find(item => !item.draft && !item.prerelease));
    if (verb === 'view') { output(view(release)); return; }
    if (verb === 'edit') {
      edit(release, { name: options.title, draft: options.draft, prerelease: options.prerelease,
        target_commitish: options.target });
      console.log(view(release).html_url);
      return;
    }
    if (verb === 'delete') { remove(release); return; }
    if (verb === 'upload' && files.length) {
      for (const file of files) uploadPath(release, file);
      return;
    }
    if (verb === 'download') {
      const assets = release.assets.filter(asset => !options.pattern ||
        options.pattern.some(pattern => globMatches(asset.name, pattern)));
      if (!assets.length) error('no matching assets');
      if (options.output && assets.length !== 1) error('one asset is required for --output', 422);
      const dir = options.dir ?? '.';
      mkdirSync(dir, { recursive: true });
      for (const asset of assets) {
        const path = options.output ?? join(dir, asset.name);
        if (path === '-') process.stdout.write(download(asset));
        else if (!options['skip-existing'] || !existsSync(path)) {
          writeFileSync(path, download(asset), { flag: options.clobber ? 'w' : 'wx' });
        }
      }
      return;
    }
    unknown();
  }

  if (command !== 'api' || words.length !== 1) unknown();
  const [owner, repoName] = repo.split('/');
  const endpoint = new URL(words[0].replaceAll('{owner}', owner).replaceAll('{repo}', repoName),
    'https://api.github.com/');
  if (!['api.github.com', 'uploads.github.com'].includes(endpoint.hostname)) unknown();
  const path = decodeURIComponent(endpoint.pathname.replace(/^\/+/, ''));
  const allFields = [...options['raw-field'] ?? [], ...options.field ?? []];
  const method = options.method?.toUpperCase() ?? (options.input || allFields.length ? 'POST' : 'GET');
  const apiFields = () => {
    const body = options.input ? json(options.input === '-' ? 0 : options.input) : {};
    for (const [entries, typed] of [[options['raw-field'], false], [options.field, true]]) {
      for (const field of entries ?? []) {
        const separator = field.indexOf('=');
        if (separator <= 0) unknown();
        const key = field.slice(0, separator);
        const value = field.slice(separator + 1);
        body[key] = typed && /^(?:true|false|null|-?\d+)$/.test(value) ? JSON.parse(value) : value;
      }
    }
    return body;
  };
  if (path === 'repos/' + repo && method === 'GET') { output({ default_branch: 'main' }); return; }
  const prefix = 'repos/' + repo + '/';
  if (!path.startsWith(prefix)) unknown();
  const route = path.slice(prefix.length);
  const object = (sha, type = 'commit') => ({ sha, type });
  const shaFor = ref => ref === 'main' ? commit : state.tags[ref]?.commit ??
    ([commit, otherCommit].includes(ref) ? ref : undefined);
  const ref = (tag, entry) => ({
    ref: 'refs/tags/' + tag, object: entry.annotated ? object(tagObject, 'tag') : object(entry.commit),
  });

  if (method === 'GET' || method === 'HEAD') {
    if (['git/refs/tags', 'tags'].includes(route)) {
      output(Object.entries(state.tags).map(([tag, entry]) => route.startsWith('git/')
        ? ref(tag, entry) : { name: tag, commit: object(entry.commit) }));
      return;
    }
    const matching = /^git\/matching-refs\/tags\/(.*)$/.exec(route);
    if (matching) {
      output(Object.entries(state.tags).filter(([tag]) => tag.startsWith(matching[1])).map(([tag, entry]) => ref(tag, entry)));
      return;
    }
    const environment = /^environments\/(release|release-apple)(\/deployment-branch-policies)?$/.exec(route);
    if (environment) {
      if (state.unprotected === 'missing') error();
      output(environment[2] ? { branch_policies: [{ type: 'branch', name: 'main' }, { type: 'tag', name: 'v*' },
        ...state.unprotected === 'any branch' ? [{ type: 'branch', name: '*' }] : []] } : {
        name: environment[1], deployment_branch_policy: { protected_branches: false, custom_branch_policies: true },
        protection_rules: state.unprotected === 'nobody approves' ? [] : [{ type: 'required_reviewers', reviewers: [{ type: 'User' }] }],
      });
      return;
    }
    const tagRef = /^git\/(ref|refs)\/tags\/(.+)$/.exec(route);
    if (tagRef) {
      const tag = tagRef[2];
      if (!state.tags[tag]) error();
      output(ref(tag, state.tags[tag]));
      return;
    }
    if (route === 'git/tags/' + tagObject) {
      const entry = Object.values(state.tags).find(entry => entry.annotated);
      if (!entry) error();
      output({ sha: tagObject, object: object(entry.commit) });
      return;
    }
    if (['branches/main', 'git/ref/heads/main', 'git/refs/heads/main'].includes(route)) {
      output({ name: 'main', ref: 'refs/heads/main', commit: object(commit), object: object(commit) });
      return;
    }
    if (route === 'actions/workflows/test.yml/runs') {
      // Every commit asked for has all of its tests passed, unless the state says otherwise.
      const wanted = Object.fromEntries(endpoint.searchParams);
      output({ workflow_runs: state.untested ? [] : [{ head_sha: wanted.head_sha, head_branch: wanted.branch, event: wanted.event,
        status: 'completed', conclusion: 'success', html_url: 'https://github.com/' + repo + '/actions/runs/1' }] });
      return;
    }
    const comparison = /^compare\/(.+?)\.\.\.(.+)$/.exec(route);
    if (comparison) {
      const [, base, head] = comparison.map(part => part.replace(/^refs\/heads\//, ''));
      const a = shaFor(base);
      const b = shaFor(head);
      if (!a || !b) error();
      output({ status: a === b ? 'identical' : 'diverged', ahead_by: a === b ? 0 : 1,
        behind_by: a === b ? 0 : 1, merge_base_commit: { sha: a === b ? a : 'd'.repeat(40) } });
      return;
    }
    const commitRoute = /^(?:git\/)?commits\/([^/]+)(\/branches-where-head)?$/.exec(route);
    if (commitRoute) {
      const sha = shaFor(commitRoute[1]);
      if (!sha) error();
      output(commitRoute[2] ? (sha === commit ? [{ name: 'main', commit: object(sha) }] : []) : { sha });
      return;
    }
    if (route === 'releases') { output(list().map(view)); return; }
    if (route === 'releases/latest') {
      output(view(requireRelease(list().find(release => !release.draft && !release.prerelease))));
      return;
    }
    if (route.startsWith('releases/tags/')) {
      const release = byTag(route.slice('releases/tags/'.length));
      output(view(requireRelease(release?.draft ? undefined : release)));
      return;
    }
    const assetRoute = /^releases\/assets\/(\d+)$/.exec(route);
    if (assetRoute) {
      const release = state.releases.find(item => item.assets.some(asset => String(asset.id) === assetRoute[1]));
      if (!release) error();
      const asset = release.assets.find(asset => String(asset.id) === assetRoute[1]);
      if (options.header?.some(header => /accept:.*octet-stream/i.test(header))) {
        if (!options.silent) process.stdout.write(download(asset));
      } else {
        output(view(release).assets.find(item => item.id === asset.id));
      }
      return;
    }
  }

  if (route === 'releases' && method === 'POST') { output(view(create(apiFields()))); return; }
  const releaseRoute = /^releases\/(\d+)(\/assets)?$/.exec(route);
  if (!releaseRoute) unknown();
  const release = requireRelease(byId(releaseRoute[1]));
  if (method === 'GET' || method === 'HEAD') {
    output(releaseRoute[2] ? view(release).assets : view(release));
    return;
  }
  if (releaseRoute[2] && method === 'POST' && options.input) {
    const name = endpoint.searchParams.get('name');
    if (!name) unknown();
    output(upload(release, name, readFileSync(options.input === '-' ? 0 : options.input)));
    return;
  }
  if (!releaseRoute[2] && method === 'PATCH') { edit(release, apiFields()); output(view(release)); return; }
  if (!releaseRoute[2] && method === 'DELETE') { remove(release); return; }
  unknown();
}

function githubFixture(w, { tagged = true, annotated = false, target = commit, existing, failure, unprotected } = {}) {
  const releases = existing ? [{
    id: 8, tag_name: w.tag, target_commitish: commit, draft: existing === 'draft',
    prerelease: false, name: 'Existing ' + existing, assets: [{ id: 99, name: 'keep.txt', bytes: b64('keep') }],
  }] : [];
  writeJson(w.github, {
    tags: tagged ? { [w.tag]: { commit: target, annotated } } : {},
    releases, failure, unprotected, mutations: [], downloads: [], nextAsset: 200,
  });
}

function draftFiles(w) {
  makeUpdates(w);
  writeFileSync(join(w.folder, w.dmg), contents(w.dmg));
  run(w, 'latest-json', [w.folder, w.url, '--config', w.config]);
}

function untouched(w) {
  const state = json(w.github);
  assert.deepEqual(state.mutations, []);
  assert.deepEqual(state.downloads, []);
  return state;
}

function githubTests() {
  test('release-check accepts the version tag peeled to the run commit', posix, t => {
    const w = workspace(t);
    githubFixture(w, { annotated: true });
    run(w, 'release-check');
    untouched(w);
  });

  for (const existing of ['draft', 'published']) {
    test('the check and draft commands leave an existing ' + existing + ' alone', posix, t => {
      const w = workspace(t, { copy: true });
      githubFixture(w, { existing });
      draftFiles(w);
      const before = json(w.github).releases;
      const result = run(w, 'release-check', ['drafts'], { status: 1 });
      if (existing === 'draft') assert.match(result.stderr, /delete/i);
      run(w, 'release-draft', [w.folder], { status: 1 });
      assert.deepEqual(untouched(w).releases, before);
    });
  }

  for (const annotated of [false, true]) {
    test('the check and draft commands refuse a ' + (annotated ? 'peeled annotated' : 'lightweight') +
      ' tag on another commit', posix, t => {
      const w = workspace(t, { copy: true });
      githubFixture(w, { annotated, target: otherCommit });
      draftFiles(w);
      run(w, 'release-check', [], { status: 1 });
      run(w, 'release-draft', [w.folder], { status: 1 });
      assert.deepEqual(untouched(w).releases, []);
    });
  }

  for (const [name, env, target] of [
    ['a tag for another version', { GITHUB_REF_NAME: 'v999.0.0' }, commit],
    ['a tag on a commit outside main', { GITHUB_SHA: otherCommit }, otherCommit],
    ['a manual release from another branch', { GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'topic' }, commit],
  ]) {
    test('release-check refuses ' + name, posix, t => {
      const w = workspace(t);
      githubFixture(w, { target });
      run(w, 'release-check', [], { env, status: 1 });
      untouched(w);
    });
  }

  for (const unprotected of ['missing', 'any branch', 'nobody approves']) {
    test('release-check refuses environments that keep no key safe: ' + unprotected, posix, t => {
      const w = workspace(t);
      githubFixture(w, { unprotected });
      assert.match(run(w, 'release-check', [], { status: 1 }).stderr, /environment/);
      untouched(w);
    });
  }

  for (const secret of secretNames) {
    test('release-check refuses a visible ' + secret, posix, t => {
      const w = workspace(t);
      githubFixture(w);
      run(w, 'release-check', [], { env: { ['HAS_' + secret]: 'true' }, status: 1 });
      untouched(w);
    });
  }

  test('release-draft uses the full run commit for a prerelease and checks downloaded assets', posix, t => {
    const w = workspace(t, { copy: true, version: '4.5.6-rc.1' });
    githubFixture(w, { tagged: false });
    draftFiles(w);
    run(w, 'release-draft', [w.folder], { env: { GITHUB_REF_TYPE: 'branch', GITHUB_REF_NAME: 'main' } });
    const state = json(w.github);
    assert.equal(state.releases.length, 1);
    const [release] = state.releases;
    assert.equal(release.tag_name, w.tag);
    assert.equal(release.target_commitish, commit);
    assert.equal(release.draft, true);
    assert.equal(release.prerelease, true);
    assert.doesNotMatch(release.name, /INCOMPLETE, delete/i);
    const names = release.assets.map(asset => asset.name).sort();
    for (const name of [w.win, w.mac, w.dmg, 'latest.json']) assert.ok(names.includes(name), 'missing ' + name);
    for (const asset of release.assets) {
      assert.deepEqual(unb64(asset.bytes), readFileSync(join(w.folder, asset.name)));
    }
    assert.deepEqual([...new Set(state.downloads)].sort(), names);
  });

  test('release-draft refuses a manifest whose signed updates point to another repository', posix, t => {
    const w = workspace(t, { copy: true });
    githubFixture(w);
    draftFiles(w);
    const file = join(w.folder, 'latest.json');
    const latest = json(file);
    for (const platform of Object.values(latest.platforms)) {
      platform.url = platform.url.replace(repository, 'other-owner/other-repo');
    }
    writeJson(file, latest);
    run(w, 'release-draft', [w.folder], { status: 1 });
    for (const release of json(w.github).releases) {
      assert.equal(release.draft, true);
      assert.match(release.name, /INCOMPLETE, delete/i);
    }
  });

  for (const [failure, name] of [
    ['upload', 'an upload fails'],
    ['download', 'a download has different bytes'],
    ['extra', 'the uploaded asset set includes an extra file'],
  ]) {
    test('release-draft marks the new draft incomplete when ' + name, posix, t => {
      const w = workspace(t, { copy: true });
      githubFixture(w, { failure });
      draftFiles(w);
      run(w, 'release-draft', [w.folder], { status: 1 });
      const state = json(w.github);
      assert.equal(state.releases.length, 1);
      const [release] = state.releases;
      assert.equal(release.draft, true);
      assert.match(release.name, /INCOMPLETE, delete/i);
      assert.ok(release.assets.length > 0, 'the draft must have reached the upload');
      if (failure === 'download') assert.ok(state.downloads.includes(w.win), 'the changed asset was never downloaded');
    });
  }
}

function helperTests() {
  test('fixture helpers sign and independently verify a prehashed signature and its trusted comment', checkFixtureSignatures);

  test('fixture helpers serve a peeled tag and round-trip a release asset through both gh forms', posix, t => {
    const w = workspace(t);
    githubFixture(w, { annotated: true });
    const cli = (args, status = 0) => {
      const result = spawnSync(join(w.env.PATH, 'gh'), args, {
        cwd: w.root, env: w.env, encoding: 'utf8', timeout: 5000,
      });
      assert.ifError(result.error);
      assert.equal(result.status, status, result.stderr);
      return result;
    };
    const api = 'repos/' + repository;
    const peeled = cli(['api', api + '/git/tags/' + tagObject, '--jq', '.object.sha']);
    assert.equal(peeled.stdout.trim(), commit);
    cli(['api', api + '/releases', '-f', 'tag_name=' + w.tag, '-F', 'draft=true', '-f', 'target_commitish=' + commit]);
    assert.equal(cli(['release', 'view', w.tag, '--json', 'isDraft', '--jq', '.isDraft']).stdout.trim(), 'true');
    const file = join(w.folder, 'toy.txt');
    writeFileSync(file, 'fixture bytes\n');
    cli(['release', 'upload', w.tag, file]);
    const [asset] = JSON.parse(cli(['api', api + '/releases/61/assets']).stdout);
    assert.equal(cli(['api', asset.url, '-H', 'Accept: application/octet-stream']).stdout, 'fixture bytes\n');
    cli(['release', 'download', w.tag, '--pattern', '*.txt', '--dir', w.root]);
    assert.equal(readFileSync(join(w.root, 'toy.txt'), 'utf8'), 'fixture bytes\n');
    const unknown = cli(['release', 'surprise', w.tag], 1);
    assert.match(unknown.stderr, /Unexpected gh call: \["release","surprise"/);
  });

  test('fixture helpers run the stand-in pinned signer and verify its generated signature', posix, t => {
    const w = workspace(t, { copy: true, version: '4.5.6-rc.1' });
    assert.equal(currentVersion(w.cwd), w.version);
    const env = signer(w);
    const file = join(w.folder, w.win);
    writeFileSync(file, contents(w.win));
    const result = spawnSync(join(w.cwd, 'node_modules/.bin/tauri'),
      ['signer', 'sign', '--app-version', w.version, file],
      { cwd: w.cwd, env: { ...w.env, ...env }, encoding: 'utf8', timeout: 5000 });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(verifies(readFileSync(file), readFileSync(file + '.sig', 'utf8'), w.key.pubkey, w.version));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  helperTests();
  updateTests();
  artifactTests();
  signingTests();
  githubTests();
}
