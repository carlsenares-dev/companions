// Signing, notarizing and packing the Mac app (scripts/release-mac.mjs), and what the builds leave for
// it (scripts/release-build.mjs). Apple's tools are played: the tests see in which order they are asked,
// with what, and what is left when one of them fails. The real ones run in the workflow's trial.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { test } from 'node:test';

import { IN_PIECES, LIVE_TEST, pickBuild } from '../scripts/release-build.mjs';
import { SECRETS } from '../scripts/release-check.mjs';
import { appConfig } from '../scripts/release-files.mjs';
import { checkApp, credentials, packMac, runTool } from '../scripts/release-mac.mjs';
import { trialConfig } from '../scripts/release-trial.mjs';
import { DESKTOP } from '../scripts/version.mjs';
import { address, inFolder, installer, macArchive, program } from './release-fixtures.mjs';

const ENV = Object.fromEntries(SECRETS['release-apple'].map((name) => [name, `the ${name}`]));
const ABOUT = { product: 'Companions', identifier: 'io.example.companions', version: '0.2.0', pubkey: 'THE KEY', endpoints: [address] };
const executable = createHash('sha256').update(macArchive()).digest('hex');
const { bundle } = JSON.parse(readFileSync(join(DESKTOP, 'src-tauri/tauri.macos.conf.json'), 'utf8'));
// (Links, rights and the disk image's paths are a Mac's.)
const posix = { skip: process.platform === 'win32' && 'only a Mac packs the Mac app' };

const makeApp = (folder, name = 'Companions.app') => {
  mkdirSync(join(folder, name, 'Contents/MacOS'), { recursive: true });
  writeFileSync(join(folder, name, 'Contents/MacOS/companions'), macArchive(), { mode: 0o755 });
  writeFileSync(join(folder, name, 'Contents/Info.plist'), '');
};

/**
 * Apple's tools, played in `root`. `calls` are their command lines; `answers` replaces what one says,
 * by the beginning of its command line, or throws.
 */
function fakeMac(root, answers = {}) {
  const calls = [];
  const seen = { modes: {}, work: undefined };
  const disk = join(root, 'the disk');
  const after = (args, flag) => args[args.indexOf(flag) + 1];
  let isIn = false;
  function run(tool, args, { input } = {}) {
    const line = [tool, ...args].join(' ');
    calls.push(line);
    if (line === 'hdiutil info -plist') return 'what is in';
    if (input === 'what is in') return JSON.stringify({ images: isIn ? [{ 'system-entities': [{ 'dev-entry': '/dev/disk9s1' }, { 'dev-entry': '/dev/disk9' }] }] : [] });
    if (line.startsWith('hdiutil attach')) isIn = true;
    if (line.startsWith('hdiutil detach')) isIn = !!answers.stays;
    const other = Object.entries(answers).find(([start]) => line.startsWith(start));
    if (other) {
      const said = other[1](args);
      if (said !== undefined) return said;
    }
    if (line.startsWith('tar -x')) {
      seen.work ??= dirname(after(args, '-C'));
      makeApp(after(args, '-C'));
    } else if (tool === 'tar') writeFileSync(after(args, '-czf'), 'the packed app');
    else if (line.startsWith('plutil -extract')) {
      return {
        CFBundleIdentifier: ABOUT.identifier, CFBundleExecutable: 'companions',
        CFBundleShortVersionString: ABOUT.version, CFBundleVersion: ABOUT.version,
      }[args[1]];
    }
    else if (line.startsWith('plutil -convert')) return JSON.stringify({ 'system-entities': [{ 'dev-entry': '/dev/disk9s1', 'mount-point': disk }, { 'dev-entry': '/dev/disk9' }] });
    else if (tool === 'lipo') return 'x86_64 arm64 \n';
    else if (tool === 'du') return `9000\t${args.at(-1)}\n`;
    else if (line.startsWith('ditto -c')) writeFileSync(args.at(-1), 'zip');
    else if (line.startsWith('hdiutil create') || line.startsWith('hdiutil convert')) writeFileSync(args.at(-1), 'a disk image');
    else if (line.startsWith('hdiutil attach')) {
      makeApp(disk);
      if (args.includes('-readonly')) answers.mounted?.(disk);
    }
    else if (tool === 'osascript') {
      seen.script = input;
      writeFileSync(join(disk, '.DS_Store'), '');
    } else if (line.startsWith('security import')) seen.modes.certificate = statSync(args[1]).mode & 0o777;
    else if (line === 'security list-keychains -d user') return '    "/Users/me/Library/Keychains/login.keychain-db"\n';
    else if (line.startsWith('security find-identity')) return `  1) ${'AB'.repeat(20)} "Developer ID Application: Somebody (TEAM123456)"\n     1 valid identities found\n`;
    else if (line.startsWith('xcrun notarytool submit')) {
      seen.modes.key = statSync(after(args, '--key')).mode & 0o777;
      seen.modes.work = statSync(dirname(after(args, '--key'))).mode & 0o777;
      return '{"id":"42","status":"Accepted"}';
    }
    return '';
  }
  return { run, calls, seen, disk };
}

/** Packs an app with played tools; `use` gets what came of it. */
const pack = (answers, use, { env = ENV } = {}) =>
  inFolder((root) => {
    const mac = fakeMac(root, answers);
    const out = join(root, 'out');
    const go = () =>
      packMac({ tar: join(root, 'Companions.app.tar'), out, look: bundle.macOS.dmg, secrets: credentials(env), executable, ...ABOUT }, { run: mac.run, wait: () => {} });
    return use({ go, out, ...mac });
  });

test('the app is signed, notarized and stapled before anything is packed from it', posix, () =>
  pack({}, ({ go, out, calls }) => {
    assert.equal(go(), true);
    const at = (start, end = '') => {
      const found = calls.findIndex((line) => line.startsWith(start) && line.endsWith(end));
      assert.notEqual(found, -1, `${start} … ${end}\n${calls.join('\n')}`);
      return found;
    };
    const order = [
      at('codesign --force --options runtime --timestamp', 'Companions.app'),
      at('xcrun notarytool submit', 'json'),
      at('xcrun stapler staple', 'Companions.app'),
      at('tar --no-mac-metadata'),
      at('hdiutil create'),
      at('hdiutil convert'),
      at('codesign --force --timestamp', '.dmg'),
      at('xcrun stapler staple', '.dmg'),
    ];
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
    // Twice: the app, and the disk image by itself.
    const sent = calls.filter((line) => line.startsWith('xcrun notarytool submit'));
    assert.match(sent[0], /Companions\.zip/);
    assert.match(sent[1], /Companions_0\.2\.0_universal\.dmg/);
    // The app isn't signed or changed again afterwards.
    assert.equal(calls.filter((line) => line.startsWith('codesign --force') && line.endsWith('.app')).length, 1);
    // And both are looked at as they go out.
    for (const path of [join('update', 'Companions.app'), join('the disk', 'Companions.app')]) {
      assert.ok(calls.some((line) => line.startsWith('codesign --verify --strict') && line.endsWith(path)), path);
      assert.ok(calls.some((line) => line.startsWith('xcrun stapler validate') && line.endsWith(path)), path);
    }
    assert.deepEqual(readdirSync(out).sort(), ['Companions_0.2.0_universal.app.tar.gz', 'Companions_0.2.0_universal.dmg']);
  }));

test('without a Developer ID everything is signed ad hoc and Apple is not asked', posix, () =>
  pack({}, ({ go, out, calls }) => {
    assert.equal(go(), false);
    assert.ok(calls.some((line) => line.startsWith('codesign --force --options runtime --sign - ')));
    assert.deepEqual(calls.filter((line) => /^(security|xcrun)/.test(line)), []);
    assert.equal(readdirSync(out).length, 2);
  }, { env: {} }));

test('half of a Developer ID is a mistake, and says what is missing', () => {
  assert.equal(credentials({}), null);
  assert.equal(credentials(Object.fromEntries(Object.keys(ENV).map((name) => [name, '']))), null, 'a secret that does not exist is empty');
  for (const name of Object.keys(ENV)) {
    assert.throws(() => credentials({ ...ENV, [name]: '' }), new RegExp(`^Error: ${name} missing`));
    assert.throws(() => credentials({ [name]: 'alone' }), /missing/);
  }
});

test('the certificate and the key are only for this user, and gone at the end', posix, () =>
  pack({}, ({ go, calls, seen }) => {
    go();
    assert.deepEqual(seen.modes, { certificate: 0o600, key: 0o600, work: 0o700 });
    assert.equal(existsSync(seen.work), false);
    assert.ok(calls.some((line) => /^security delete-keychain .*release\.keychain-db$/.test(line)));
    assert.equal(calls.filter((line) => line.startsWith('security list-keychains -d user -s')).at(-1), 'security list-keychains -d user -s /Users/me/Library/Keychains/login.keychain-db');
  }));

test('they are gone whatever fails, and the failure tells no secret', posix, async () => {
  const fail = () => { throw new Error('it failed'); };
  for (const step of [
    'security import', 'security set-key-partition-list', 'security find-identity', 'codesign --force --options', 'xcrun notarytool submit',
    'xcrun stapler staple', 'tar --no-mac-metadata', 'hdiutil create', 'osascript', 'codesign --force --timestamp',
  ]) {
    await pack({ [step]: fail }, ({ go, calls, seen }) => {
      assert.throws(go, /it failed/, step);
      assert.equal(existsSync(seen.work), false, step);
      assert.ok(calls.some((line) => line.startsWith('security delete-keychain')), step);
    });
  }
  // The real runner names the tool and what for, not the words behind it.
  assert.throws(() => runTool(process.execPath, ['--eval', 'process.exit(3)', 'the password']), (e) => /\(3\)/.test(e.message) && !e.message.includes('the password'));
});

test("the log doesn't tell whose certificate it is", posix, async () => {
  const { log } = console, before = process.env.GITHUB_ACTIONS;
  for (const on of ['true', undefined]) {
    const lines = [];
    if (on) process.env.GITHUB_ACTIONS = on;
    else delete process.env.GITHUB_ACTIONS;
    console.log = (line) => lines.push(line);
    try {
      await pack({}, ({ go }) => go());
    } finally {
      console.log = log;
      if (before === undefined) delete process.env.GITHUB_ACTIONS;
      else process.env.GITHUB_ACTIONS = before;
    }
    // (GitHub takes these lines as orders and doesn't show them.)
    const masks = lines.filter((line) => line.startsWith('::add-mask::')).map((line) => line.slice(12));
    assert.deepEqual(masks, on ? ['Developer ID Application: Somebody (TEAM123456)', 'Somebody', 'TEAM123456'] : []);
    assert.deepEqual(lines.filter((line) => !line.startsWith('::add-mask::') && /Somebody|TEAM123456/.test(line)), []);
  }
});

test("Apple's tools don't get the secrets in their environment", () => {
  process.env.APPLE_CERTIFICATE_PASSWORD = 'secret';
  try {
    assert.equal(runTool(process.execPath, ['-p', 'process.env.APPLE_CERTIFICATE_PASSWORD']).trim(), 'undefined');
  } finally {
    delete process.env.APPLE_CERTIFICATE_PASSWORD;
  }
});

test('an app Apple refuses is not packed, and the log says why', posix, async () => {
  await pack({ 'xcrun notarytool submit': () => '{"id":"42","status":"Invalid"}' }, ({ go, out, calls }) => {
    assert.throws(go, /Apple did not notarize Companions\.zip: Invalid/);
    assert.ok(calls.some((line) => line.startsWith('xcrun notarytool log 42')));
    assert.deepEqual(readdirSync(out), []);
  });
  await pack({ 'xcrun notarytool submit': () => 'Error: HTTP status code: 401.' }, ({ go }) => assert.throws(go, /gave no answer .*401/));
});

test('a certificate that is not one Developer ID stops it', posix, () =>
  pack({ 'security find-identity': () => '     0 valid identities found\n' }, ({ go }) => assert.throws(go, /holds 0 valid "Developer ID Application"/)));

test('Finder, disk images and timestamps get a second try', posix, async () => {
  for (const step of ['osascript', 'hdiutil create', 'hdiutil convert', 'hdiutil detach', 'codesign --force --options']) {
    let failed = 0;
    await pack({ [step]: () => { if (!failed++) throw new Error('busy'); } }, ({ go }) => assert.equal(go(), true, step));
    assert.ok(failed > 1, step);
  }
});

test('a disk image is taken out as a whole, and one that is out after all is no failure', posix, async () => {
  for (const [stays, detached] of [[false, 1], [true, 2]]) {
    let failed = 0;
    const answers = { stays, 'hdiutil detach': () => { if (!failed++) throw new Error('busy'); } };
    await pack(answers, ({ go, calls }) => {
      assert.equal(go(), true);
      const first = calls.slice(0, calls.findIndex((line) => line.startsWith('hdiutil convert')));
      assert.deepEqual(first.filter((line) => line.startsWith('hdiutil detach')), Array(detached).fill('hdiutil detach /dev/disk9'), `${stays}`);
    });
  }
});

test("the disk image's window is the one in tauri.macos.conf.json", posix, () =>
  pack({}, ({ go, seen }) => {
    go();
    const { windowSize, appPosition, applicationFolderPosition } = bundle.macOS.dmg;
    assert.ok(seen.script.includes(`set position of item "Companions.app" to {${appPosition.x}, ${appPosition.y}}`));
    assert.ok(seen.script.includes(`set position of item "Applications" to {${applicationFolderPosition.x}, ${applicationFolderPosition.y}}`));
    assert.ok(seen.script.includes(`set the bounds to {10, 60, ${10 + windowSize.width}, ${60 + windowSize.height}}`));
  }));

test('another app than expected is not signed', posix, async () => {
  const signed = (calls) => calls.filter((line) => line.startsWith('codesign'));
  await pack({ 'plutil -extract': () => 'io.example.other' }, ({ go, calls }) => {
    assert.throws(go, /the app is io\.example\.other/);
    assert.deepEqual(signed(calls), []);
  });
  await pack({ lipo: () => 'arm64' }, ({ go, calls }) => {
    assert.throws(go, /not on both kinds of Mac/);
    assert.deepEqual(signed(calls), []);
  });
  for (const [field, value, why] of [
    ['CFBundleExecutable', 'other', /starts another executable/],
    ['CFBundleShortVersionString', '0.1.0', /bundle is not version/],
    ['CFBundleVersion', '0.1.0', /bundle is not version/],
  ]) {
    await pack({ [`plutil -extract ${field}`]: () => value }, ({ go, calls }) => {
      assert.throws(go, why);
      assert.deepEqual(signed(calls), []);
    });
  }
  const substitute = args => {
    makeApp(args.at(-1));
    writeFileSync(join(args.at(-1), 'Companions.app/Contents/MacOS/companions'), macArchive('0.1.0'));
    return '';
  };
  await pack({ 'tar -xf': substitute }, ({ go, calls }) => {
    assert.throws(go, /executable differs from the checked build/);
    assert.deepEqual(signed(calls), []);
    assert.ok(!calls.some(line => line.startsWith('security')));
  });
  await pack({ 'tar -xzf': substitute }, ({ go }) => assert.throws(go, /differs from the signed app/));
  await pack({ mounted: disk => writeFileSync(join(disk, 'Companions.app/Contents/Info.plist'), 'other') }, ({ go, calls }) => {
    assert.throws(go, /differs from the signed app/);
    assert.ok(!signed(calls).some(line => line.endsWith('.dmg')));
  });
});

test('an app with a link out of it, or something beside it, is refused', posix, () =>
  inFolder((root) => {
    let n = 0;
    const app = (more) => {
      const folder = join(root, `${n++}`);
      makeApp(folder);
      more?.(folder, join(folder, 'Companions.app/Contents'));
      return () => checkApp(folder, 'Companions');
    };
    assert.equal(basename(app()()), 'Companions.app');
    app((_, contents) => symlinkSync('MacOS/companions', join(contents, 'inside')))();
    writeFileSync(join(root, 'outside'), '');
    for (const to of ['../../../outside', join(root, 'outside'), 'nowhere']) {
      assert.throws(app((_, contents) => symlinkSync(to, join(contents, 'link'))), /link out of the app/, to);
    }
    assert.throws(app((folder) => writeFileSync(join(folder, 'more'), '')), /alone, found/);
  }));

test('only the built executable with the expected version and updater can leave in the installer', () =>
  inFolder((root) => {
    const target = join(root, 'target');
    const nsis = join(target, 'release/bundle/nsis');
    mkdirSync(nsis, { recursive: true });
    const setup = join(nsis, 'Companions_0.2.0_x64-setup.exe');
    const loose = join(target, 'release/companions.exe');
    const run = (tool, args, options) => {
      if (tool === '7z') {
        assert.deepEqual(args.slice(0, 3), ['x', '-tNSIS', '-so']);
        return Buffer.from(JSON.parse(readFileSync(args[3]))[args[4]] ?? '');
      }
      assert.equal(tool, 'pwsh');
      assert.match(args.at(-1), /ProductVersion/);
      const file = options.env.VERSION_FILE;
      return file === loose ? ABOUT.version : JSON.parse(readFileSync(file)).ProductVersion;
    };
    const take = (out, changes) => pickBuild({ system: 'windows', out: join(root, out), target, ...ABOUT, ...changes }, run);
    writeFileSync(setup, installer());
    writeFileSync(loose, program());
    const { sha256 } = take('out');
    assert.deepEqual(Object.keys(JSON.parse(sha256)), ['Companions_0.2.0_x64-setup.exe']);
    assert.deepEqual(readdirSync(join(root, 'out')), ['Companions_0.2.0_x64-setup.exe']);
    // Signed with the key that belongs to this configuration, that app would refuse every update.
    assert.throws(() => take('other', { pubkey: 'ANOTHER KEY' }), /doesn't have the updater's public key/);
    assert.throws(() => take('out'), /isn't empty/);
    writeFileSync(setup, installer(ABOUT.version, program().replace('code', 'coda')));
    assert.throws(() => take('changed'), /does not contain the built/);
    writeFileSync(setup, installer(ABOUT.version, program('0.1.0')));
    assert.throws(() => take('stale'), /does not contain the built/);
    writeFileSync(setup, installer('0.1.0', program()));
    assert.throws(() => take('old wrapper'), /ProductVersion 0\.1\.0/);
    writeFileSync(setup, installer(ABOUT.version, program('0.2.0-rc.1')));
    writeFileSync(loose, program('0.2.0-rc.1'));
    assert.throws(() => take('old program'), /is not version 0\.2\.0/);
    writeFileSync(loose, program());
    writeFileSync(setup, 'the installer');
    assert.throws(() => take('text'), SyntaxError);
  }));

function thin(tool, [file, flag, arch, output, slice]) {
  assert.deepEqual([tool, flag, output], ['lipo', '-thin', '-output']);
  writeFileSync(slice, JSON.parse(readFileSync(file))[arch]);
}

function buildSlices(target, bytes = macArchive()) {
  for (const [arch, name] of [['arm64', 'aarch64'], ['x86_64', 'x86_64']]) {
    const folder = join(target, `${name}-apple-darwin/release`);
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'companions'), JSON.parse(bytes)[arch]);
  }
}

test('each Mac architecture has the release version, public key and update address', posix, () =>
  inFolder((root) => {
    const target = join(root, 'target');
    const release = join(target, 'universal-apple-darwin/release');
    const macos = join(release, 'bundle/macos');
    makeApp(macos);
    const take = () => pickBuild({ system: 'macos', out: join(root, 'out'), target, ...ABOUT }, thin);
    const loose = join(release, 'companions');
    writeFileSync(loose, macArchive('0.1.0'));
    assert.throws(take, /bundle does not contain the built program/);
    writeFileSync(loose, macArchive());
    buildSlices(target, macArchive('0.1.0'));
    assert.throws(take, /differs from the arm64 build/);
    for (const arch of ['x86_64', 'arm64']) {
      for (const [bytes, reason] of [
        [program('0.1.0'), 'is not version'],
        [program(ABOUT.version, 'OTHER'), "doesn't have the updater's public key"],
        [program(ABOUT.version, ABOUT.pubkey, 'elsewhere'), 'lacks the configured update address'],
        [`${program(ABOUT.version, ABOUT.pubkey)}${LIVE_TEST}`, 'was built for the live test'],
      ]) {
        const both = JSON.stringify({ ...JSON.parse(macArchive()), [arch]: bytes });
        buildSlices(target, both);
        writeFileSync(loose, both);
        writeFileSync(join(macos, 'Companions.app/Contents/MacOS/companions'), both);
        assert.throws(take, new RegExp(`${arch} ${reason}`));
      }
    }
  }));

test('an update address that an Intel Mac may have in pieces is not looked for: the check says so', posix, () =>
  inFolder((root) => {
    const target = join(root, 'target'), short = `https://example.com/${'a'.repeat(IN_PIECES - 20)}`;
    makeApp(join(target, 'universal-apple-darwin/release/bundle/macos'));
    writeFileSync(join(target, 'universal-apple-darwin/release/companions'), macArchive());
    buildSlices(target, macArchive());
    assert.equal(short.length, IN_PIECES);
    assert.throws(() => pickBuild({ system: 'macos', out: join(root, 'out'), target, ...ABOUT, endpoints: [short] }, thin), /too short to be looked for/);
    // Those of a release and of a trial are long enough.
    for (const { endpoints } of [appConfig(), { endpoints: trialConfig('KEY').plugins.updater.endpoints }]) assert.ok(endpoints[0].length > IN_PIECES, endpoints[0]);
  }));

test("the Mac's build leaves the app as a tar, with its rights and links", posix, () =>
  inFolder((root) => {
    const macos = join(root, 'target/universal-apple-darwin/release/bundle/macos');
    makeApp(macos);
    symlinkSync('MacOS/companions', join(macos, 'Companions.app/Contents/link'));
    writeFileSync(join(macos, '../../companions'), macArchive());
    buildSlices(join(root, 'target'));
    const picked = pickBuild({ system: 'macos', out: join(root, 'out'), target: join(root, 'target'), ...ABOUT }, thin);
    assert.equal(picked.executable, executable);
    assert.deepEqual(readdirSync(join(root, 'out')), ['Companions.app.tar']);
    mkdirSync(join(root, 'back'));
    execFileSync('tar', ['-xf', join(root, 'out/Companions.app.tar'), '-C', join(root, 'back')]);
    const app = checkApp(join(root, 'back'), 'Companions');
    assert.equal(statSync(join(app, 'Contents/MacOS/companions')).mode & 0o111, 0o111);
    assert.ok(existsSync(join(app, 'Contents/link')));
  }));
