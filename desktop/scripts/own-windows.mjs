// An installer for Windows of this checkout, to try it on a computer of your own before there is a release: unsigned, with the
// part for trying things (stage.mjs --trials). Releases are made by release-desktop.yml.
//
//   node desktop/scripts/own-windows.mjs <version> [<folder>]
//
// On Windows, with Rust and Node. Without a folder it lies where a script that GitHub runs leaves what it wrote
// (Actions > Long random runs, the kind tests, system windows): $RUNNER_TEMP/written. It says the installer's SHA-256.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const [version, folder = process.env.RUNNER_TEMP && join(process.env.RUNNER_TEMP, 'written')] = process.argv.slice(2);
if (process.platform !== 'win32' || !/^\d+\.\d+\.\d+$/.test(version ?? '') || !folder) {
  console.error('Usage, on Windows: node desktop/scripts/own-windows.mjs <version, like 0.1.17> <folder>');
  process.exit(2);
}
const desktop = resolve(import.meta.dirname, '..'), out = resolve(folder), bundles = join(desktop, 'src-tauri/target/release/bundle/nsis');
// (npm and npx are .cmd files there, which only a shell starts. Nothing in these words comes from outside but the version, checked above.)
const run = line => execFileSync(line, { cwd: desktop, shell: true, stdio: 'inherit', env: { ...process.env, COMPANIONS_TRIALS: '1' } });
run('npm ci');
const work = mkdtempSync(join(tmpdir(), 'own-windows-')), config = join(work, 'own.json');
writeFileSync(config, JSON.stringify({ version, bundle: { createUpdaterArtifacts: false } }));
run(`npx tauri build --bundles nsis --no-sign --config "${config}" -- --locked`);
rmSync(work, { recursive: true, force: true });
const made = readdirSync(bundles).filter(name => name.includes(`_${version}_`) && name.endsWith('-setup.exe'));
if (made.length !== 1) { console.error(`${made.length} installers of ${version}: ${readdirSync(bundles).join(', ')}`); process.exit(1); }
mkdirSync(out, { recursive: true });
copyFileSync(join(bundles, made[0]), join(out, made[0]));
console.log(`${made[0]}  sha256 ${createHash('sha256').update(readFileSync(join(out, made[0]))).digest('hex')}`);
