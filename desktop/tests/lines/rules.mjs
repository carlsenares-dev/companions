// Hands pages to the app's own rules (`places_of_pages` in src-tauri/src/system/macos/apps/tests.rs) and gets the places
// they would offer there. `COMPANIONS_RULES` names a test program that is built already, else cargo builds it.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MANIFEST = fileURLToPath(new URL('../../src-tauri/Cargo.toml', import.meta.url));

export function placesIn(pages, size, { program = process.env.COMPANIONS_RULES } = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-lines-')), [asked, told] = ['pages.json', 'places.json'].map(f => path.join(folder, f));
  try {
    fs.writeFileSync(asked, JSON.stringify(pages.map(({ view, els, points }) => ({ view, size, els: els.map(({ dom, ...e }) => e), points }))));
    const test = ['places_of_pages', '--ignored', '--nocapture'], env = { ...process.env, COMPANIONS_PAGES: asked, COMPANIONS_PLACES: told };
    const { status, stderr, stdout, error } = program ? spawnSync(program, test, { env, encoding: 'utf8' })
      : spawnSync('cargo', ['test', '--manifest-path', MANIFEST, '--lib', test[0], '--', ...test.slice(1)], { env, encoding: 'utf8' });
    if (status !== 0) throw new Error(`the rules didn't run: ${error ?? ''}\n${stdout}\n${stderr}`.slice(0, 4000));
    return JSON.parse(fs.readFileSync(told, 'utf8'));
  } finally { fs.rmSync(folder, { recursive: true, force: true }); }
}
