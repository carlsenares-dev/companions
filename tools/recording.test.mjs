import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { capture, digests } from './recording.mjs';
import { compare, readManifest } from './recording/format.mjs';

const cli = fileURLToPath(new URL('./recording.mjs', import.meta.url));
const root = new URL('../', import.meta.url);
const run = (args, env = {}) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: { ...process.env, ...env } });

test('recordings repeat and identify six independent source changes', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'recording-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const main = ['background-active'], seconds = 3;
  const baseline = join(dir, 'before.ndjson'), again = join(dir, 'again.ndjson'), changed = join(dir, 'changed.ndjson');
  capture({ names: main, seconds, file: baseline, quiet: true });
  assert.deepEqual(readManifest(baseline).scenes, main);
  const same = run(['--compare', baseline, '--out', again], { TZ: 'Pacific/Auckland', LANG: 'fr_FR.UTF-8' });
  assert.equal(same.status, 0, same.stderr);
  assert.equal(same.stdout.trim(), 'the same');
  assert.ok(readFileSync(baseline).equals(readFileSync(again)));
  assert.match(readFileSync(baseline, 'utf8'), /engine\/.+\.js#[^":]+/);
  assert.doesNotMatch(readFileSync(baseline, 'utf8'), /file:\/\//);

  await t.test('loading the same tree through a directory link preserves sources and pictures', () => {
    const tree = join(dir, 'link');
    symlinkSync(fileURLToPath(root), tree, 'junction');
    capture({ tree, names: main, seconds, file: changed, quiet: true });
    assert.equal(compare(baseline, changed), null);
  });

  const designs = ['calm-away'];
  const beds = join(dir, 'beds.ndjson');
  capture({ names: designs, seconds: 15, file: beds, quiet: true });
  const mutations = [
    { name: 'pose', path: 'engine/companion.js', line: 'const before = import.meta.companionsEmbed ?',
      change: "if (me.design.id === 'bit') me.pose.blink = true; const before = import.meta.companionsEmbed ?",
      says: /bit \/ pose \/ blink/ },
    { name: 'one more random draw', path: 'runtime/index.js', line: 'const scheduler = createClock(clock)',
      change: 'Math.random(); const scheduler = createClock(clock)', says: /frame 0.*random draw/ },
    { name: 'prop kind', path: 'engine/abilities/playerbedparts.js', line: "kind: 'playerbed', owner:",
      change: "kind: 'stripedbed', owner:", says: /prop \d+ \/ kind/, names: designs, seconds: 15, before: beds },
    { name: 'switch', path: 'engine/catalog.js', line: "{ id: 'party.host', group: 'together', label: 'Starts parties', part: 'Throws them', on: false }",
      change: "{ id: 'party.host', group: 'together', label: 'Starts parties', part: 'Throws them', on: true }", says: /switches \/ party\.host/ },
    { name: 'picture one frame later', path: 'engine/companion.js', line: 'if (standsStill(me)) now = 0;',
      change: "if (me.design.id === 'bit' && now < 50) return; if (standsStill(me)) now = 0;",
      says: /frame 1.*bit \/ picture/ },
    { name: 'storage', path: 'runtime/index.js', line: "store.set('companion.' + id, companionText(id, change, old))",
      change: "store.set('companion.' + id, companionText(id, change, old) + ' ')", says: /storage write \d+ \/ value/ },
  ];
  for (const mutation of mutations) await t.test(mutation.name, () => {
    const source = readFileSync(new URL(mutation.path, root), 'utf8');
    assert.equal(source.split(mutation.line).length, 2, 'one source location');
    const copy = join(dir, 'copy.js');
    writeFileSync(copy, source.replace(mutation.line, mutation.change));
    capture({ names: mutation.names ?? main, seconds: mutation.seconds ?? seconds, file: changed,
      override: { path: mutation.path, file: copy }, quiet: true });
    const text = compare(mutation.before ?? baseline, changed);
    assert.ok(text, 'one change was found');
    const headline = text.split('\n')[0];
    assert.match(headline, mutation.says);
    console.log(headline);
    assert.match(text, /\nBefore .+\nNow +.+/);
    assert.match(text, /Before frames\n\[/);
    assert.match(text, /Now frames\n\[/);
  });

  const other = run(['--compare', baseline, '--seconds', '2']);
  assert.equal(other.status, 1, other.stderr);
  assert.match(other.stdout, /^Recording settings differ/);
});

test('the short output of a scene with a mode shows one changed frame, and one changed number of a row', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'recording-test-')), copy = join(dir, 'copy.js'), scene = 'mode-ambient', seconds = 329;
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { tens: before } = digests(scene, seconds);
  assert.equal(before.length, 33);
  assert.deepEqual(digests(scene, seconds).tens, before, 'the same twice');
  const now = (path, line, change) => {
    const source = readFileSync(new URL(path, root), 'utf8');
    assert.equal(source.split(line).length, 2, 'one source location');
    writeFileSync(copy, source.replace(line, change));
    return digests(scene, seconds, { override: { path, file: copy } }).tens.filter((ten, i) => String(ten) !== String(before[i])).map(([at]) => at);
  };
  // One picture left out, five minutes in: these ten seconds are others, and no more.
  assert.deepEqual(now('engine/companion.js', 'if (standsStill(me)) now = 0;', "if (me.design.id === 'terminal' && !globalThis.leftOut && Date.now() - (globalThis.began ??= Date.now()) >= 305000) { globalThis.leftOut = true; return; } if (standsStill(me)) now = 0;"), [300]);
  // (From where the other number comes into play everything is.)
  for (const [line, change] of [['rest: 8, ', 'rest: 7, '], ['own: .04, ', 'own: .05, ']]) {
    const others = now('engine/mode-rules.js', line, change);
    assert.ok(others.length > 10 && others.at(-1) === 320, `${change}: ${others}`);
  }
});

test('the recorder can play the tree of a supplied commit', { skip: !process.env.EARLIER }, () => {
  const result = run(['--before', process.env.EARLIER, '--scene', 'page-default', '--seconds', '2']);
  assert.ok(result.status === 0 || result.status === 1, result.stderr);
  assert.match(result.stdout, /^the same|^page-default, .*frame/);
});
