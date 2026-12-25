// For tests of what a host brings only when it's due (runtime/later.js): a host that brings it when the test says so, what people do
// meanwhile, and the files the website has it in.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// A host's way to bring `module`: `asked` counts how often it's asked, and it answers when it's told to.
export function sender(module) {
  const asked = [], from = () => new Promise((resolve, reject) => { asked.push({ resolve, reject }); });
  return { from, asked, arrive: () => asked.at(-1).resolve(module), fail: () => asked.at(-1).reject(new Error('404')) };
}

// What a promise (a Show me's) came to, or 'none' when it hasn't after a moment (it plays, say). live: startLive's (live-runtime.mjs).
export async function answer(live, shown) {
  let said = 'none';
  shown.then(a => { said = a; });
  await live.until(() => said !== 'none', 60);
  return said;
}

// Picks one up as soon as it shows; the answer lets it go again.
export async function pickUp(live, id) {
  let regions = [], at = null;
  const off = live.runtime.on('hitRegions', list => { regions = list; });
  const press = () => regions.find(r => r.id === id)?.parts.map(p => ({ x: p.x + p.width / 2, y: p.y + p.height / 2 }))
    .find(p => live.input({ type: 'down', pointerId: 1, ...p }) === id);
  assert.ok(await live.until(() => (at ??= press())));
  off();
  const there = { pointerId: 1, x: at.x + 20, y: at.y - 60 };
  live.input({ type: 'move', ...there });
  assert.ok(await live.until(() => live.all[id].held));
  return () => live.input({ type: 'up', ...there });
}

// The website's files, built for this test (web/build.mjs): { parts: their folder, files, script, text: name -> what is in it,
// holding(module): which of them hold a module of the repository, by their source maps, takeModules(): the files take the engine
// from the script, and from here on that's the real one }.
export async function website(t) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--out', path.join(folder, 'c.js')], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] });
  const parts = path.join(folder, 'companions'), files = (await readdir(parts)).filter(name => name.endsWith('.js'));
  const script = await readFile(path.join(folder, 'c.js'), 'utf8'), text = new Map();
  for (const name of files) text.set(name, await readFile(path.join(parts, name), 'utf8'));
  return { parts, files, script, text,
    async holding(module) {
      const found = [];
      for (const file of ['c.js', ...files.map(name => 'companions/' + name)]) {
        if (JSON.parse(await readFile(path.join(folder, file + '.map'), 'utf8')).sources.some(source => source.endsWith('/' + module))) found.push(file);
      }
      return found;
    },
    async takeModules() {
      const modules = globalThis[Symbol.for('companions.modules')] = {};
      t.after(() => { delete globalThis[Symbol.for('companions.modules')]; });
      for (const code of text.values()) for (const m of code.matchAll(/\?\.\["((?:engine|runtime)\/[\w/-]+\.js)"\]/g)) modules[m[1]] ??= await import(`../../${m[1]}`);
    } };
}
