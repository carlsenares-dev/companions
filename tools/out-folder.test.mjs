// A tool's output folder is emptied before a run, but never one with someone else's files in it; and
// gallery-changes.mjs, which uses it, on a small made-up repository with a stand-in for the gallery.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { freshFolder } from './lib/out-folder.mjs';

const temporary = t => { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'out-folder-')); t.after(() => fs.rmSync(dir, { recursive: true, force: true })); return dir; };
const seen = dir => fs.readdirSync(dir).filter(name => !name.startsWith('.'));

test('a new, an empty and an own folder are made ready; anything else is left alone', t => {
  const dir = temporary(t), out = path.join(dir, 'a/out');
  assert.equal(freshFolder(out), out);
  fs.mkdirSync(path.join(out, 'pictures'));
  fs.writeFileSync(path.join(out, 'pictures/one.png'), 'x');
  freshFolder(out, { keep: true });
  assert.deepEqual(seen(out), ['pictures'], 'a run that goes on there');
  freshFolder(out);
  assert.deepEqual(seen(out), [], 'its own from an earlier run');
  const theirs = path.join(dir, 'theirs');
  fs.mkdirSync(theirs);
  freshFolder(theirs);
  const work = path.join(dir, 'work');
  fs.mkdirSync(work);
  fs.writeFileSync(path.join(work, 'notes.txt'), 'mine');
  assert.throws(() => freshFolder(work), /has files in it that this tool did not make/);
  assert.throws(() => freshFolder(work, { keep: true }), /has files in it that this tool did not make/);
  assert.throws(() => freshFolder(path.join(work, 'notes.txt')), /is a file/);
  assert.equal(fs.readFileSync(path.join(work, 'notes.txt'), 'utf8'), 'mine');
});

test('the gallery before and after: what differs, what cannot be compared, what cannot be drawn', t => {
  const dir = temporary(t), git = (...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...args], { stdio: ['ignore', 'pipe', 'ignore'] });
  fs.mkdirSync(path.join(dir, 'tools/lib'), { recursive: true });
  for (const file of ['gallery-changes.mjs', 'lib/out-folder.mjs']) fs.copyFileSync(path.join(import.meta.dirname, file), path.join(dir, 'tools', file));
  // Draws each line of pictures.txt ("name content"), and keeps the picture that is there when only
  // what follows a ~ differs, as gallery.mjs does with rendering noise.
  fs.writeFileSync(path.join(dir, 'tools/gallery.mjs'), `import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), out = path.join(root, 'gallery'), plain = s => s.replace(/~.*/, '');
const lines = fs.readFileSync(path.join(root, 'pictures.txt'), 'utf8').trim().split('\\n').map(l => l.split(' '));
if (lines.some(([, content]) => content === 'BROKEN')) process.exit(2);
fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync(out)) if (!lines.some(([name]) => name === f)) fs.rmSync(path.join(out, f));
for (const [name, content] of lines) { const f = path.join(out, name); if (!fs.existsSync(f) || plain(fs.readFileSync(f, 'utf8')) !== plain(content)) fs.writeFileSync(f, content); }
fs.writeFileSync(path.join(out, 'README.md'), lines.map(([name]) => name).join());
`);
  git('init', '-q', '-b', 'main');
  const commit = pictures => { fs.writeFileSync(path.join(dir, 'pictures.txt'), pictures.join('\n') + '\n'); git('add', '-A'); git('commit', '-q', '-m', 'x'); };
  const run = (base, out) => { const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(dir, 'tools/gallery-changes.mjs'), '--base', base, '--out', out],
    { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '1', GITHUB_STEP_SUMMARY: '' } }); return { status, text: stdout + stderr }; };
  const out = path.join(os.tmpdir(), path.basename(dir) + '-changes');
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  commit(['same.png 1', 'noise.png 2~x', 'other.png 3', 'gone.png 4']);
  commit(['same.png 1', 'noise.png 2~y', 'other.png 33', 'new.png 5']);

  const changed = run('HEAD^1', out);
  assert.equal(changed.status, 0, changed.text);
  assert.match(changed.text, /3 pictures differ/);
  assert.deepEqual(seen(path.join(out, 'before')).sort(), ['README.md', 'gone.png', 'other.png']);
  assert.deepEqual(seen(path.join(out, 'after')).sort(), ['README.md', 'new.png', 'other.png']);
  assert.match(changed.text, /`gallery\/README\.md`, changes too/);
  assert.equal(fs.readFileSync(path.join(out, 'after/README.md'), 'utf8'), 'same.png,noise.png,other.png,new.png');
  commit(['same.png 1', 'noise.png 2~y', 'other.png 34', 'new.png 5']);
  assert.doesNotMatch(run('HEAD^1', out).text, /README/);
  assert.deepEqual(seen(path.join(out, 'after')), ['other.png'], 'the list only when it changes');
  const nothing = run('', out);
  assert.equal(nothing.status, 0, nothing.text);
  assert.match(nothing.text, /### Gallery: NOT COMPARED[^]*::warning title=Gallery not compared::there is no commit before/);
  assert.deepEqual(seen(out), []);
  commit(['same.png BROKEN']);
  assert.equal(run('HEAD^1', out).status, 1);
  commit(['same.png 1']);
  const before = run('HEAD^1', out);
  assert.equal(before.status, 0, before.text);
  assert.match(before.text, /NOT COMPARED[^]*could not be drawn/);
  const mine = run('HEAD^1', dir);
  assert.equal(mine.status, 2);
  assert.ok(fs.existsSync(path.join(dir, 'pictures.txt')), mine.text);
});
