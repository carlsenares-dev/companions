// Which gallery pictures a change alters. Draws the gallery (tools/gallery.mjs) at another commit and
// at the checked-out one, on this same computer, and keeps every picture that is new, changed or
// gone, before and after, with a page that shows them side by side; the list of them (gallery/README.md)
// too, when it changes. gallery/ itself stays as it is.
//
//   node tools/gallery-changes.mjs --base <commit> --out <folder>
//
// A changed picture is information, not a failure. Exit code 1 when the checked-out commit's
// gallery can't be drawn. When the other commit's can't be, or none is given (--base ''), nothing is
// compared, and the summary and a warning say so. <folder> has to be new, empty or from an earlier run.
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { freshFolder } from './lib/out-folder.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const arg = name => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
const BASE = arg('--base');
if (BASE === null || !arg('--out')) { console.error('Usage: node tools/gallery-changes.mjs --base <commit> --out <folder>'); process.exit(2); }
const git = (...args) => execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8' }).trim();
const LISTED = 200;   // rows in the summary
let OUT;
try { OUT = freshFolder(arg('--out')); } catch (e) { console.error(e.message); process.exit(2); }

function compareFolders(before, after) {
  const files = dir => (fs.existsSync(dir) ? fs.readdirSync(dir, { recursive: true }).map(f => f.split(path.sep).join('/')).filter(f => f.endsWith('.png')) : []);
  const old = new Set(files(before)), now = new Set(files(after));
  return [...new Set([...old, ...now])].sort().flatMap(file => {
    if (!old.has(file)) return [{ file, what: 'new' }];
    if (!now.has(file)) return [{ file, what: 'removed' }];
    return fs.readFileSync(path.join(before, file)).equals(fs.readFileSync(path.join(after, file))) ? [] : [{ file, what: 'changed' }];
  });
}

function draw(folder, what) {
  console.log(`Drawing the gallery ${what}...`);
  const { status } = spawnSync(process.execPath, [path.join(folder, 'tools/gallery.mjs')], { cwd: folder, stdio: ['ignore', 'ignore', 'inherit'] });
  return status === 0;
}
function say(lines) {
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n');
}

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'companions-gallery-changes-'));
const before = path.join(tmp, 'before'), after = path.join(tmp, 'after');
try {
  // Fresh copies of both, and no pictures from another computer: they differ by more than a change.
  for (const [folder, commit] of [[before, BASE], [after, 'HEAD']].filter(([, commit]) => commit)) {
    git('worktree', 'add', '--detach', '--force', folder, commit);
    fs.rmSync(path.join(folder, 'gallery'), { recursive: true, force: true });
  }
  const base = BASE && git('rev-parse', '--short', BASE), compared = Boolean(base) && draw(before, `before (${base})`);
  // gallery.mjs keeps the picture that is there when the new one differs only by rendering noise,
  // so starting from the pictures before, only real changes differ in their bytes.
  if (compared) fs.cpSync(path.join(before, 'gallery'), path.join(after, 'gallery'), { recursive: true });
  if (!draw(after, 'now')) {
    say(['### Gallery', '', 'The gallery can\'t be drawn: see the log above.']);
    process.exitCode = 1;
  } else if (!compared) {
    const why = base ? `the gallery of the commit before (${base}) could not be drawn here` : 'there is no commit before to compare with';
    say(['### Gallery: NOT COMPARED', '', `Every picture draws, but ${why}, so this says nothing about which pictures changed.`]);
    if (process.env.GITHUB_ACTIONS) console.log(`::warning title=Gallery not compared::${why}`);
  } else {
    const changes = compareFolders(path.join(before, 'gallery'), path.join(after, 'gallery'));
    const list = 'README.md', [listBefore, listAfter] = [before, after].map(folder => { const f = path.join(folder, 'gallery', list); return fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; });
    const kept = [...changes.map(c => c.file), ...(listBefore !== listAfter ? [list] : [])];
    for (const file of kept) for (const [side, folder] of [['before', before], ['after', after]]) {
      const from = path.join(folder, 'gallery', file), to = path.join(OUT, side, file);
      if (!fs.existsSync(from)) continue;
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
    }
    if (changes.length) {
      const picture = (side, file, there) => (there ? `<img loading="lazy" src="${side}/${encodeURI(file)}">` : '<p>none</p>');
      fs.writeFileSync(path.join(OUT, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Gallery changes</title>
<style>body{font:14px system-ui;margin:24px}section{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:32px}h2{grid-column:1/-1;font-size:15px;margin:0}img{max-width:100%}</style>
<h1>Gallery: before and after</h1>
${changes.map(({ file, what }) => `<section><h2>${what}: ${file}</h2><div>${picture('before', file, what !== 'new')}</div><div>${picture('after', file, what !== 'removed')}</div></section>`).join('\n')}\n`);
    }
    say(['### Gallery', '', changes.length ? `${changes.length} pictures differ from ${base}:` : `No picture differs from ${base}.`, '',
      ...changes.slice(0, LISTED).map(({ file, what }) => `- ${what}: \`${file}\``), ...(changes.length > LISTED ? [`- and ${changes.length - LISTED} more`] : []),
      ...(listBefore !== listAfter ? ['', 'The list of them, `gallery/README.md`, changes too.'] : [])]);
  }
} finally {
  for (const folder of [before, after]) try { git('worktree', 'remove', '--force', folder); } catch { /* it was never made */ }
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
