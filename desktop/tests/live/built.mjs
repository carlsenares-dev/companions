// The app as the live test runs it (tests/live/build.json), built on a Mac that GitHub lends out, for a check that is started there on its
// own. `env`: more for the build. Answers where the app is.
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const DESKTOP = path.resolve(import.meta.dirname, '../..');

export function buildApp(env = {}) {
  const run = (file, args, more = {}) => execFileSync(file, args, { stdio: 'inherit', ...more });
  run('rustup', ['toolchain', 'install', 'stable', '--profile', 'minimal', '--no-self-update']);
  run('rustup', ['default', 'stable']);
  run('npm', ['ci'], { cwd: DESKTOP });
  run('npx', ['tauri', 'build', '--bundles', 'app', '--config', 'tests/live/build.json'], { cwd: DESKTOP, env: { ...process.env, ...env } });
  return path.join(DESKTOP, 'src-tauri/target/release/bundle/macos/Companions.app');
}
