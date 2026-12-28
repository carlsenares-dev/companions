// Signs the Mac app the build left, has Apple notarize it, and only then packs it: the .app.tar.gz
// installed copies update from, and the disk image people download. Both hold the same finished app.
//
//   node scripts/release-mac.mjs <Companions.app.tar> <folder> [--config <file>]
//
// writes both into the folder, new or empty, and tells their hashes (the job's outputs sha256 and
// attempt) and `notarized`, true or false. It never starts the app, compiles nothing and uses no
// package: only macOS's own tools and Xcode's (codesign, notarytool, stapler, hdiutil, Finder).
//
// With a Developer ID, from the environment (all five, or it stops): APPLE_CERTIFICATE (the .p12 in
// base64), APPLE_CERTIFICATE_PASSWORD, and Apple's key for notarizing, APPLE_API_ISSUER, APPLE_API_KEY
// and APPLE_API_PRIVATE_KEY. With none of them the app is signed ad hoc, and the log says what that
// means. The certificate and the key lie in a folder and a keychain only this user can read, both gone
// at the end, whatever happened. --config: a trial's (release-files.mjs).
//
// (Tauri's own bundler can't do this: `tauri bundle` always makes the app anew, so its disk image
// would hold another one than the app that was notarized. The window is the one Tauri arranges, from
// the same numbers in tauri.macos.conf.json.)

import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import {
  copyFileSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, realpathSync, rmSync, symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, relative } from 'node:path';

import { SECRETS } from './release-check.mjs';
import { appConfig, command, handOver, options, outputs, parcel, sha256 } from './release-files.mjs';
import { DESKTOP, currentVersion } from './version.mjs';

const NAMES = SECRETS['release-apple'];

/** The Developer ID from the environment; null when there is none. Half of one is a mistake. */
export function credentials(env) {
  const missing = NAMES.filter((name) => !env[name]);
  if (missing.length === NAMES.length) return null;
  if (missing.length) {
    throw new Error(`${missing.join(', ')} missing: signing with the Developer ID needs all of ${NAMES.join(', ')} (desktop/README.md, Releasing)`);
  }
  return {
    certificate: env.APPLE_CERTIFICATE,
    password: env.APPLE_CERTIFICATE_PASSWORD,
    issuer: env.APPLE_API_ISSUER,
    keyId: env.APPLE_API_KEY,
    key: env.APPLE_API_PRIVATE_KEY,
  };
}

/**
 * Runs a tool and returns what it prints. A failure says which tool and what for, not the whole
 * command: that can have a password in it. `anyStatus`: the answer counts, not the exit code.
 */
export function runTool(tool, args, { input, anyStatus = false } = {}) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !NAMES.includes(name)));
  // (No "._" files with a file's attributes in archives.)
  env.COPYFILE_DISABLE = '1';
  const { status, stdout, error } = spawnSync(tool, args, { input, env, stdio: ['pipe', 'pipe', 'inherit'], maxBuffer: 1 << 28 });
  if (error || (status !== 0 && !anyStatus)) {
    throw new Error(`${[tool, ...args.slice(0, tool === 'xcrun' ? 2 : 1)].join(' ')} failed${error ? `: ${error.message}` : ` (${status})`}`);
  }
  return stdout.toString();
}

const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// Finder, the disk images and Apple's servers sometimes need a second try.
function again(what, wait, tries = 3) {
  for (let i = 1; ; i++) {
    try {
      return what();
    } catch (e) {
      if (i === tries) throw e;
      console.log(`${e.message}; once more`);
      wait(5000 * i);
    }
  }
}

/** The app in the folder, once it is nothing but an app: plain files, and links that stay inside. */
export function checkApp(folder, product) {
  const found = readdirSync(folder);
  if (found.length !== 1 || found[0] !== `${product}.app`) throw new Error(`expected ${product}.app alone, found ${found.join(', ') || 'nothing'}`);
  const app = join(folder, found[0]);
  if (!lstatSync(app).isDirectory()) throw new Error(`${product}.app is not a folder`);
  const root = realpathSync(app);
  for (const entry of readdirSync(app, { recursive: true, withFileTypes: true })) {
    const path = join(entry.parentPath, entry.name);
    if (entry.isSymbolicLink()) {
      const inside = existsSync(path) && !isAbsolute(readlinkSync(path)) && !relative(root, realpathSync(path)).startsWith('..');
      if (!inside) throw new Error(`${relative(folder, path)} is a link out of the app`);
    } else if (!entry.isDirectory() && !entry.isFile()) throw new Error(`${relative(folder, path)} is not a file`);
  }
  return app;
}

// The certificate's name is a person's, and a public repository's logs are for everyone. GitHub puts *** in the
// place of what it is told here, also where one of Apple's tools writes it.
function keepOut(name) {
  if (process.env.GITHUB_ACTIONS !== 'true') return;
  const [, holder, team] = name.match(/^Developer ID Application: (.+?)(?: \(([^()]+)\))?$/);
  for (const words of [name, holder, team]) if (words) console.log(`::add-mask::${words}`);
}

// A keychain for this run, with the certificate in it. `undo` gets what takes it away again.
function openKeychain(work, { certificate, password }, run, undo) {
  const keychain = join(work, 'release.keychain-db');
  const lock = randomBytes(24).toString('hex');
  const file = join(work, 'certificate.p12');
  writeFileSync(file, Buffer.from(certificate, 'base64'), { mode: 0o600 });
  run('security', ['create-keychain', '-p', lock, keychain]);
  undo.push(() => run('security', ['delete-keychain', keychain]));
  // (It locks itself after six hours; notarizing can take one.)
  run('security', ['set-keychain-settings', '-lut', '21600', keychain]);
  run('security', ['unlock-keychain', '-p', lock, keychain]);
  run('security', ['import', file, '-k', keychain, '-f', 'pkcs12', '-P', password, '-T', '/usr/bin/codesign']);
  rmSync(file);
  // Without this codesign would ask in a window whether it may use the key.
  run('security', ['set-key-partition-list', '-S', 'apple-tool:,apple:', '-s', '-k', lock, keychain]);
  // codesign finds the certificate only in a keychain on the user's list.
  const others = [...run('security', ['list-keychains', '-d', 'user']).matchAll(/"(.+)"/g)].map(([, path]) => path);
  undo.push(() => run('security', ['list-keychains', '-d', 'user', '-s', ...others]));
  run('security', ['list-keychains', '-d', 'user', '-s', keychain, ...others]);
  const identities = [...run('security', ['find-identity', '-v', '-p', 'codesigning', keychain]).matchAll(/\) ([0-9A-F]{40}) "(Developer ID Application: .+)"/g)];
  if (identities.length !== 1) throw new Error(`APPLE_CERTIFICATE holds ${identities.length} valid "Developer ID Application" certificates with their key, not one`);
  const [, identity, name] = identities[0];
  keepOut(name);
  console.log('Signing with the Developer ID');
  return { identity, keychain };
}

function notarize(file, { keyFile, keyId, issuer }, run) {
  const who = ['--key', keyFile, '--key-id', keyId, '--issuer', issuer];
  const answer = run('xcrun', ['notarytool', 'submit', file, ...who, '--wait', '--timeout', '55m', '--output-format', 'json'], { anyStatus: true });
  let id, status;
  try {
    ({ id, status } = JSON.parse(answer));
  } catch {
    throw new Error(`Apple's notary service gave no answer for ${basename(file)}: ${answer.trim() || '(nothing)'}`);
  }
  if (status !== 'Accepted') {
    console.log(run('xcrun', ['notarytool', 'log', id, ...who], { anyStatus: true }));
    throw new Error(`Apple did not notarize ${basename(file)}: ${status}`);
  }
}

// What Finder is told: the window's size and the icons' places. (Twice the bounds: it writes the size
// down only when it changes.)
const windowScript = ({ app, size, place, applications }) => {
  const [x, y] = [10, 60];
  const bounds = (less) => `set the bounds to {${x}, ${y}, ${x + size.width - less}, ${y + size.height - less}}`;
  return `on run argv
  set volume_ to item 1 of argv
  tell application "Finder"
    tell disk volume_
      open
      tell container window
        set current view to icon view
        set toolbar visible to false
        set statusbar visible to false
        ${bounds(0)}
      end tell
      set look to the icon view options of container window
      tell look
        set icon size to 128
        set text size to 16
        set arrangement to not arranged
      end tell
      set position of item "${app}" to {${place.x}, ${place.y}}
      set the extension hidden of item "${app}" to true
      set position of item "Applications" to {${applications.x}, ${applications.y}}
      close
      open
      delay 1
      tell container window
        set statusbar visible to false
        ${bounds(10)}
      end tell
      delay 1
      tell container window
        set statusbar visible to false
        ${bounds(0)}
      end tell
    end tell
    delay 3
  end tell
end run
`;
};

// Mounts a disk image where nobody sees it, runs `what` with its folder, and takes it out again.
function mounted(image, how, what, { run, wait }) {
  const told = (plist) => JSON.parse(run('plutil', ['-convert', 'json', '-o', '-', '-'], { input: plist }));
  const plist = again(() => run('hdiutil', ['attach', '-mountrandom', '/Volumes', how, '-noverify', '-noautoopen', '-nobrowse', '-plist', image]), wait);
  const entities = told(plist)['system-entities'];
  const { 'mount-point': folder } = entities.find((entity) => entity['mount-point']) ?? {};
  if (!folder) throw new Error(`${basename(image)} could not be opened`);
  // The whole disk: a try that came too early can have taken out its volume and nothing more, or all of it after all.
  const [disk] = entities.map((entity) => entity['dev-entry']).filter(Boolean).sort((a, b) => a.length - b.length);
  const isIn = () => told(run('hdiutil', ['info', '-plist'])).images.some((one) => one['system-entities'].some((entity) => entity['dev-entry'] === disk));
  let tried = false;
  try {
    return what(folder);
  } finally {
    again(() => {
      if (tried && isIn() === null) return;
      tried = true;
      run('hdiutil', ['detach', disk]);
    }, wait);
  }
}

// The disk image: the app and a link to Applications side by side, with the app's icon.
function makeDiskImage({ app, image, product, look, work }, { run, wait }) {
  const source = join(work, 'disk');
  mkdirSync(source);
  run('ditto', [app, join(source, basename(app))]);
  symlinkSync('/Applications', join(source, 'Applications'));
  copyFileSync(join(DESKTOP, 'src-tauri/icons/icon.icns'), join(source, '.VolumeIcon.icns'));
  const writable = join(work, 'writable.dmg');
  // (Room for what Finder writes down about the window.)
  const megabytes = Math.ceil(Number.parseInt(run('du', ['-sk', source]), 10) / 1024) + 20;
  again(() => {
    rmSync(writable, { force: true });
    run('hdiutil', ['create', '-srcfolder', source, '-volname', product, '-fs', 'HFS+', '-fsargs', '-c c=64,a=16,e=16', '-format', 'UDRW', '-size', `${megabytes}m`, writable]);
  }, wait);
  mounted(writable, '-readwrite', (disk) => {
    const script = windowScript({ app: basename(app), size: look.windowSize, place: look.appPosition, applications: look.applicationFolderPosition });
    again(() => {
      wait(2000);                                           // Finder hears of a new disk a little later
      run('osascript', ['-', basename(disk)], { input: script });
      for (let i = 0; i < 30 && !existsSync(join(disk, '.DS_Store')); i++) wait(1000);
      if (!existsSync(join(disk, '.DS_Store'))) throw new Error("Finder didn't write down the disk image's window");
    }, wait);
    // The disk shows .VolumeIcon.icns (Finder's "has an icon of its own").
    run('xattr', ['-wx', 'com.apple.FinderInfo', `${'00'.repeat(8)}0400${'00'.repeat(22)}`, disk]);
    rmSync(join(disk, '.fseventsd'), { recursive: true, force: true });
  }, { run, wait });
  again(() => {
    rmSync(image, { force: true });
    run('hdiutil', ['convert', writable, '-format', 'UDZO', '-imagekey', 'zlib-level=9', '-o', image]);
  }, wait);
}

/**
 * Signs, notarizes and packs the app in `tar` into `out`; returns whether it is notarized. `secrets`
 * are the `credentials`, or null; `look` is bundle.macOS.dmg from tauri.macos.conf.json; `run` and
 * `wait` are `runTool` and a pause in milliseconds, or a test's.
 */
export function packMac({ tar, out, product, identifier, version, executable, look, secrets }, { run = runTool, wait = pause } = {}) {
  const [diskImage, macUpdate] = parcel('mac', version, product).map((name) => join(out, name));
  mkdirSync(out, { recursive: true });
  if (readdirSync(out).length) throw new Error(`${out} isn't empty`);
  // (A folder only this user can open.)
  const work = mkdtempSync(join(process.env.RUNNER_TEMP ?? tmpdir(), 'companions-mac-'));
  const undo = [];
  try {
    const unpacked = join(work, 'app');
    mkdirSync(unpacked);
    run('tar', ['-xf', tar, '-C', unpacked]);
    const app = checkApp(unpacked, product);
    const program = (path) => join(path, 'Contents/MacOS/companions');
    const plist = (path) => join(path, 'Contents/Info.plist');
    const info = (key) => run('plutil', ['-extract', key, 'raw', '-o', '-', plist(app)]).trim();
    const id = info('CFBundleIdentifier');
    if (id !== identifier) throw new Error(`the app is ${id}, not ${identifier}`);
    if (info('CFBundleExecutable') !== 'companions') throw new Error('the bundle starts another executable');
    for (const key of ['CFBundleShortVersionString', 'CFBundleVersion']) {
      if (info(key) !== version) throw new Error(`the Mac bundle is not version ${version} (${key})`);
    }
    if (sha256(program(app)) !== executable) throw new Error('the Mac executable differs from the checked build');
    const processors = run('lipo', ['-archs', program(app)]).trim().split(/\s+/).sort().join(' ');
    if (processors !== 'arm64 x86_64') throw new Error(`the app runs on ${processors}, not on both kinds of Mac`);

    let sign = (path, ...more) => run('codesign', ['--force', ...more, '--sign', '-', path]);
    let ticket = () => {};
    let checkTicket = () => {};
    if (secrets) {
      const { identity, keychain } = openKeychain(work, secrets, run, undo);
      const keyFile = join(work, 'notary.p8');
      writeFileSync(keyFile, `${secrets.key.trim()}\n`, { mode: 0o600 });
      sign = (path, ...more) => again(() => run('codesign', ['--force', ...more, '--timestamp', '--keychain', keychain, '--sign', identity, path]), wait);
      checkTicket = (path) => run('xcrun', ['stapler', 'validate', path]);
      ticket = (path, sent = path) => {
        notarize(sent, { ...secrets, keyFile }, run);
        // (Apple's servers can take a moment to know the new ticket.)
        again(() => run('xcrun', ['stapler', 'staple', path]), wait);
        checkTicket(path);
      };
    }
    sign(app, '--options', 'runtime');
    run('codesign', ['--verify', '--strict', '--deep', app]);
    if (secrets) {
      const zip = join(work, `${product}.zip`);
      run('ditto', ['-c', '-k', '--keepParent', app, zip]);
      ticket(app, zip);
    }

    // From here on the app doesn't change any more.
    const signedProgram = sha256(program(app));
    const signedInfo = sha256(plist(app));
    const checkSigned = (path) => {
      if (sha256(program(path)) !== signedProgram || sha256(plist(path)) !== signedInfo) {
        throw new Error(`${path} differs from the signed app`);
      }
      run('codesign', ['--verify', '--strict', '--deep', path]);
      checkTicket(path);
    };
    run('tar', ['--no-mac-metadata', '--no-xattrs', '-czf', macUpdate, '-C', unpacked, basename(app)]);
    const copy = join(work, 'update');
    mkdirSync(copy);
    run('tar', ['-xzf', macUpdate, '-C', copy]);
    checkSigned(checkApp(copy, product));

    makeDiskImage({ app, image: diskImage, product, look, work }, { run, wait });
    mounted(diskImage, '-readonly', (disk) => checkSigned(join(disk, basename(app))), { run, wait });
    sign(diskImage);
    ticket(diskImage);
    mounted(diskImage, '-readonly', (disk) => checkSigned(join(disk, basename(app))), { run, wait });
    return Boolean(secrets);
  } finally {
    for (const step of undo.reverse()) {
      try {
        step();
      } catch (e) {
        console.error(e.message);
      }
    }
    rmSync(work, { recursive: true, force: true });
  }
}

await command(import.meta.url, (argv) => {
  const { args, config } = options(argv, ['config']);
  const [tar, out] = args;
  if (!out || args.length > 2) throw new Error('usage: node scripts/release-mac.mjs <the app as .tar> <folder> [--config <file>]');
  const secrets = credentials(process.env);
  if (!secrets) {
    console.log(
      '::warning title=macOS app not notarized::There is no Developer ID here (the secrets of the environment release-apple), so the Mac app is signed ad hoc ' +
        'and not notarized: macOS asks before its first start (System Settings > Privacy & Security > Open Anyway). desktop/README.md (Releasing) says how to add it.',
    );
  }
  const { product, identifier } = appConfig(config);
  const version = currentVersion();
  const { bundle } = JSON.parse(readFileSync(join(DESKTOP, 'src-tauri/tauri.macos.conf.json'), 'utf8'));
  const notarized = packMac({ tar, out, product, identifier, version, executable: process.env.MAC_EXECUTABLE, look: bundle.macOS.dmg, secrets });
  outputs({ ...handOver(out, parcel('mac', version, product)), notarized });
});
