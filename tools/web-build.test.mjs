// What the website's build puts where (web/build.mjs): the shared script holds nothing that grows with each companion.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdtemp, readFile, readdir, realpath, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { ability } from '../engine/abilities.js';
import { IDLE_REACH } from '../engine/idle-reach-data.js';
import { loadApart } from '../engine/load-apart.js';
import { PLANS } from '../engine/plans.js';
import { CARE_USES, companionIds, companionParts, designFiles } from '../web/parts.mjs';
import { BoundsCanvas } from './lib/bounds-canvas.mjs';
import { buildWith } from './lib/build-with.mjs';
import { FULL } from './lib/hostile-designs.mjs';

// With decisions before snow plays and notices spend their clocks, snow weighed 158,383 bytes gzip.
// The count of the gods' wins and which fighters stand in front come with the fights, not with the script: 33,736 bytes.
// (The snow takes what it needs of the play with the pointer from that part's file since the script doesn't have it any more: 0.2 kB here for 2 kB there.)
// (With the snowball that bursts on the glass, engine/weather/glass.js, the snow weighs 161,275 bytes with Node 26, and 162,210 with Node 24, which packs a little less tightly.)
// (The fights' file also names what it takes from other files, and those names change with them: 33,699 bytes with Node 26 and 33,902 with Node 24 since
// places far off are reached in steps, with nothing of that in it.)
// (Everybody helps with the large snowballs, from wherever they are: the snow weighs 163,084 bytes with Node 24. A fight that somebody asks for can name its
// blow: some 60 bytes more in the fights.)
const FIGHTS_MOST = 34050, SNOW_MOST = 163400;
const SCRIPT_MOST = 122400;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.document ??= { createElement: () => new BoundsCanvas() };   // (some abilities draw when their module loads)

test("a companion's file brings how far its idle animations reach, and the script takes them from there", async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit,spark', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const script = await readFile(path.join(folder, 'c.js'), 'utf8'), parts = path.join(folder, 'companions');
  const files = (await readdir(parts)).filter(name => name.endsWith('.js'));
  assert.doesNotMatch(script, /\bswayTo\b/, 'the script leaves the flight animation to the parts');
  assert.match(script, /\.flight\b/, 'the script takes flight from a part');
  for (const id of ['bit', 'spark', 'made']) {
    const file = files.find(name => new RegExp('^' + id + '-[A-Z0-9]+\\.js$').test(name));
    assert.equal(/\bas flight\b/.test(await readFile(path.join(parts, file), 'utf8')), id !== 'bit', id);
  }
  const reachIn = text => [...text.matchAll(/\bup:(\d+),left:(\d+),right:(\d+),solo:/g)].map(m => m.slice(1).map(Number));
  assert.deepEqual(reachIn(script), [], 'the script has no reaches of its own');
  assert.match(script, /Object\.assign\([\w$]+,[\w$]+\.reach\)/, 'and adds those of each file it loads');
  for (const id of ['bit', 'spark']) {
    const text = await readFile(path.join(parts, files.find(name => name.startsWith(id + '-'))), 'utf8');
    assert.deepEqual(reachIn(text), Object.values(IDLE_REACH[id]).map(({ up, left, right }) => [up, left, right]), id);
  }
});

test('only a run without its own tag looks for one file address by name', async t => {
  const { parts } = buildWith(t, [], ['bit']);
  const { sources, sourcesContent } = JSON.parse(await readFile(path.join(parts, '../c.js.map'), 'utf8'));
  const code = sourcesContent[sources.findIndex(name => name.endsWith('web/designs.js'))];
  const from = new Function('runningScript', 'scriptsOf', 'document', `${code.slice(code.indexOf('const SRC'), code.indexOf('export const catalog'))} return { SRC, part };`);
  const lookup = (own, ...addresses) => from(() => own, () => addresses.map(src => ({ src })), {});
  const a = 'https://one.example/path/companions.min.js?v=1', b = a.replace('one.', 'two.');
  assert.equal(lookup({ src: b }, a).SRC, b);
  assert.ok(!lookup({ src: '' }, a).SRC, 'an inline tag is still the running tag');
  assert.equal(lookup(null, 'https://other.example/x.js?name=companions.min.js', 'https://other.example/companions.js/other.js',
    'https://companions.js', 'https://other.example/mycompanions.js', 'http://[', a, a).SRC, a);
  for (const ambiguous of [[a, b], [a, a.replace('v=1', 'v=2')], []]) {
    await assert.rejects(lookup(null, ...ambiguous).part('bit'), /can't tell where companions\.min\.js was loaded from/);
  }
});

test('the maps say where the sources are in the repository, wherever the script is written, and nothing of the folders around it', async t => {
  const folder = await realpath(await mkdtemp(path.join(tmpdir(), 'web-build-')));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const maps = (await readdir(folder, { recursive: true })).filter(name => name.endsWith('.map'));
  assert.ok(maps.length > 5, `${maps.length} maps`);
  for (const name of maps) {
    const from = path.join(ROOT, 'web/dist', path.dirname(name));
    for (const source of JSON.parse(await readFile(path.join(folder, name), 'utf8')).sources.filter(source => !/^[\w-]+:/.test(source))) {
      const file = path.relative(ROOT, path.resolve(from, source)).split(path.sep).join('/');
      assert.ok(!file.startsWith('..') && source.endsWith('/' + file) && /^(\.\.\/)+$/.test(source.slice(0, -file.length)), `${name}: ${source}`);
    }
  }
});

test('the script knows every companion by name and group, in the order of the list, and every part by the name of its file', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const { sources, sourcesContent } = JSON.parse(await readFile(path.join(folder, 'c.js.map'), 'utf8'));
  const text = sourcesContent[sources.findIndex(name => name.endsWith('web/designs.js'))];
  assert.match(text, /"engine\/world.js":\{[^}]*discoverLedges:/);
  assert.match(text, /"engine\/pointer.js":\{[^}]*pointerWas:/, 'the snow throws back to where the pointer was');
  assert.doesNotMatch(text, /\b(discoverWalls|windowOf|pointerInput|castlePixels|jetpackTo|answer|buildToKeep|drawOutfit|startRun|followRest|skinEffects|armsInView):/);    // no host-only entries in the shared table
  const script = await readFile(path.join(folder, 'c.js'), 'utf8');
  const bytes = gzipSync(script, { level: 9 }).length;
  t.diagnostic(`Script gzip ${bytes} bytes, change from 122593 before trips ${bytes - 122593} bytes`);
  assert.ok(bytes <= SCRIPT_MOST, `${bytes} bytes gzip, ${SCRIPT_MOST} at the most`);
  assert.doesNotMatch(script, /document\.(currentScript|scripts)\b/, 'where its files are is never read off the document: a picture of that name would say it (web/dom.js)');
  assert.doesNotMatch(script, /jetOld|#E3C489/i, 'no comparison jetpack drawing or sandcastle');
  assert.doesNotMatch(script, /\b(jetpackOld|jetpackOldTo|replaceDesign|setSkins|readCompanion|startShower):/, 'no comparison jetpack or desktop commands');
  assert.doesNotMatch(script, /\b(setBlocks|bringBlocks|setColors|bringColors|tryingColor|openChooser)\b|companion-color|companion-block|block:my-/, 'shared colors and the chooser stay with their hosts');
  assert.doesNotMatch(script, /companion-object|companion-scene|sit2|\b(mostAtOnce|scenesOpen|sceneParts|objectParts)\b/, 'nor is there anything of the animations with things in them');
  assert.doesNotMatch(script, /No design to replace/, 'nor what they do');
  assert.match(script, /\bbringTogether:/, 'a page can still ask for a party');
  // A file that couldn't be had is asked for at another address the next time, and one that came always at its own.
  const lines = text.slice(text.indexOf('const tried'), text.indexOf('export const catalog'));
  assert.ok(lines.includes('await import('));
  const asked = [], down = { yes: true }, nothing = () => {}, late = [];
  const part = new Function('come', 'SRC', 'FILES', 'share', 'takeCare', 'takeFlight', 'takeWays', 'IDLE_REACH', `${lines.replace('import(', 'come(')} return part;`)(
    async url => { asked.push(url.slice(url.indexOf('/companions/') + 12)); await null; if (down.late) await new Promise((_, fail) => late.push(fail)); if (down.yes) throw new Error('no network'); return { url }; },
    'https://example.org/c/companions.min.js?v=2', { bit: 'bit-A.js', sky: 'sky-B.js' }, nothing, nothing, nothing, nothing, {});
  await Promise.all(['bit', 'bit'].map(name => assert.rejects(part(name), /no network/)));
  await assert.rejects(part('bit'));
  down.yes = false;
  const [one, two] = [await part('bit'), await part('bit')];
  await part('sky');
  assert.deepEqual(asked, ['bit-A.js', 'bit-A.js', 'bit-A.js?again=1', 'bit-A.js?again=2', 'bit-A.js?again=2', 'sky-B.js']);
  assert.equal(one.url, two.url);
  // One that fails later than the others doesn't send anybody back to an older address.
  asked.length = 0; down.late = true;
  const slow = [part('sky'), part('sky')].map(it => assert.rejects(it, /gone/));
  await null; late[0](new Error('gone')); await slow[0];
  down.late = false;
  await part('sky');
  late[1](new Error('gone')); await slow[1];
  await part('sky');
  assert.deepEqual(asked, ['sky-B.js', 'sky-B.js', 'sky-B.js?again=1', 'sky-B.js?again=1']);
  const { CATALOG, FILES } = new Function(`${text.slice(text.indexOf('const GROUPS'), text.indexOf('const SRC'))} return { CATALOG, FILES };`)();
  const ids = JSON.parse(await readFile(path.join(ROOT, 'companions/index.json'), 'utf8')), read = async id => JSON.parse(await readFile(path.join(ROOT, 'companions', id, 'design.json'), 'utf8'));
  assert.deepEqual(CATALOG, await Promise.all(ids.map(async id => { const { name, group = 'Others' } = await read(id); return { id, name, group }; })));
  const there = new Set(await readdir(path.join(folder, 'companions')));
  for (const [name, file] of Object.entries(FILES)) assert.ok(file.startsWith(name + '-') && there.has(file), file);
  for (const name of [...ids, 'designs-0', 'menu', 'colors', 'modes', 'fights', 'together', 'sky', 'pests', 'pointer', 'made', 'directed', 'snow', 'lang-de', 'lang-de-menu', 'lang-zh-Hans']) assert.ok(FILES[name], name);
  const fileSize = async file => gzipSync(await readFile(path.join(folder, 'companions', file)), { level: 9 }).length;
  const pointerSize = await fileSize(FILES.pointer);
  const helpers = [...there].find(name => /^pointer-moves-[A-Z0-9]{8}\.js$/.test(name));
  t.diagnostic(`Pointer play: ${pointerSize} bytes gzip, ${pointerSize + await fileSize(helpers)} with its helpers`);
  // What a companion's file takes of the engine comes from the script, in a few lines for each module. Those that most companions take are
  // one file together (TOGETHER in web/build.mjs): each by itself they were a dozen requests for a page with one companion.
  const texts = new Map(await Promise.all([...there].filter(file => file.endsWith('.js')).map(async file => [file, await readFile(path.join(folder, 'companions', file), 'utf8')])));
  const besides = (file, all = new Set()) => { if (!all.has(file) && texts.has(file)) { all.add(file); for (const [, next] of texts.get(file).matchAll(/(?:from|import) ?"\.\/([^"]+\.js)"/g)) besides(next, all); } return all; };
  const takenBy = new Map(), holds = new Map();
  // (The helpers of the play with the pointer are built apart and take it for themselves.)
  for (const id of ids) for (const file of besides(FILES[id])) if (!file.startsWith('pointer-moves-')) for (const [, module] of texts.get(file).matchAll(/\["(engine\/[\w/-]+\.js)"\]/g)) {
    takenBy.set(module, (takenBy.get(module) ?? new Set()).add(id));
    holds.set(module, (holds.get(module) ?? new Set()).add(file));
  }
  const often = [...takenBy].filter(([, by]) => by.size > ids.length * 3 / 4).map(([module]) => module).sort();
  assert.ok(often.includes('engine/core.js') && often.length > 10, String(often));
  const [together] = holds.get('engine/core.js');
  assert.deepEqual(often.filter(module => holds.get(module).size > 1 || !holds.get(module).has(together)), [], 'most companions take these of the engine, and not all from one file: add them to TOGETHER in web/build.mjs');
  t.diagnostic(`The frog: ${besides(FILES.frog).size} files`);
  // The script and the mode part use the same screen and cast.
  for (const file of ['engine/modes.js', 'web/records-later.js', 'web/modes-later.js'])
    assert.ok(sources.some(name => name.endsWith(file)), file);
  const modeCode = names => names.filter(name => /\/(?:engine\/(?:mode-rules|mode-trips|records)|runtime\/mode-(?:events|change|director))\.js$/.test(name));
  assert.deepEqual(modeCode(sources), []);
  for (const file of [...there].filter(file => file.endsWith('.js.map'))) {
    const part = JSON.parse(await readFile(path.join(folder, 'companions', file), 'utf8'));
    assert.deepEqual(modeCode(part.sources).map(name => path.basename(name)).sort(),
      file === FILES.modes + '.map' ? ['mode-change.js', 'mode-director.js', 'mode-events.js', 'mode-rules.js', 'mode-trips.js', 'records.js'] : [], file);
  }
  assert.match(text, /"engine\/modes.js":\{[^}]*screenMode:/);
  // What the player skins fight with is one file, loaded with their first duel.
  assert.equal([...there].filter(file => /^made-playerweapons-.*\.js$/.test(file)).length, 1);
  assert.equal([...there].filter(file => /^made-playerbedfight-.*\.js$/.test(file)).length, 1);
  assert.deepEqual(sources.filter(name => /\/player(weapons|mace|archer|rod|tower|sewing|bedfight|bedroom|bedfeet|bedsword|bedmoves|bedraid|bedend|bedkit|beddynamite|bedfire|beddrink|bedshots|bededge|baseparts|cover|ground|places|extras|drink|unseen|charm|suit|leap)\.js$/.test(name)), []);
  // Two building a snowman on a page is a file that only directed.js loads. (That the script stays within its limit says the build.)
  const scenes = [...there].filter(file => /^directed-scene-.*\.js$/.test(file));
  assert.equal(scenes.length, 1);
  assert.ok((await readFile(path.join(folder, 'companions', FILES.directed), 'utf8')).includes(`import("./${scenes[0]}")`));
  assert.deepEqual(sources.filter(name => /engine\/weather\//.test(name)), []);
  // How bugs and glitches look and go is a file of its own, loaded with the first of them. What an attack does with one is in the script.
  assert.deepEqual(sources.filter(name => /engine\/pest/.test(name)).map(name => path.basename(name)), ['pests.js']);
});

test('the designs alone are in a file for each group of companions, in more than one where a group is large, and everybody is in exactly one', async () => {
  const ids = await companionIds(), { designs } = await companionParts(ids), files = designFiles(designs), groupOf = id => designs[id].group || 'Others';
  assert.deepEqual(files.flatMap(file => file.ids).sort(), [...ids].sort());
  assert.deepEqual(files.filter(({ group, ids }) => !ids.length || ids.some(id => groupOf(id) !== group)), []);
  assert.deepEqual([...new Set(files.map(({ group }) => group))], [...new Set(ids.map(groupOf))]);
  for (const { ids, source } of files) for (const [id, design] of Object.entries(designs)) assert.equal(source.includes(JSON.stringify(design)), ids.includes(id), id);
  assert.deepEqual(designFiles(structuredClone(designs)), files, 'the same designs are put into the same files');
  // (Made up, 1000 letters in a file: each of these has some 450 of its own.)
  const made = (id, group, text = id.repeat(200)) => [id, { id, name: id, group, about: text }], all = [made('a1', 'A'), made('b1', 'B'), made('a2', 'A'), made('a3', 'A'), made('c1'), made('a4', 'A')];
  const inFiles = list => designFiles(Object.fromEntries(list), 1000).map(({ group, ids }) => [group, ids.join()]);
  assert.deepEqual(inFiles(all), [['A', 'a1,a2'], ['A', 'a3,a4'], ['B', 'b1'], ['Others', 'c1']]);
  assert.deepEqual(inFiles([...all, made('a5', 'A')]), [['A', 'a1,a2'], ['A', 'a3,a4'], ['A', 'a5'], ['B', 'b1'], ['Others', 'c1']], 'one more moves nobody else');
  assert.deepEqual(inFiles([made('a1', 'A'), made('a2', 'A', 'x'.repeat(5000)), made('a3', 'A')]), [['A', 'a1'], ['A', 'a2'], ['A', 'a3']], 'a very large one is in a file of its own');
  assert.deepEqual(inFiles(['a1', 'a2', 'a3', 'a4'].map(id => made(id, 'A', 'x'.repeat(800)))), [['A', 'a1,a2,a3,a4']], 'what they have in common counts once');
});

test('a design alone brings the one file it is in, several the files of each side by side, none twice, and one that could not be had is asked for again', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-')), parts = path.join(folder, 'companions');
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const { sources, sourcesContent } = JSON.parse(await readFile(path.join(folder, 'c.js.map'), 'utf8')), text = sourcesContent[sources.findIndex(name => name.endsWith('web/designs.js'))];
  const ids = await companionIds(), { designs } = await companionParts(ids), files = (await readdir(parts)).filter(name => /^designs-.*\.js$/.test(name));
  // The files take the engine from the script: here it's the real one.
  const modules = globalThis[Symbol.for('companions.modules')] = {};
  t.after(() => { delete globalThis[Symbol.for('companions.modules')]; });
  for (const file of (await readdir(parts)).filter(name => name.endsWith('.js'))) for (const [, name] of (await readFile(path.join(parts, file), 'utf8')).matchAll(/\?\.\["(engine\/[\w/-]+\.js)"\]/g)) modules[name] ??= await import(`../${name}`);
  // The script's loader in a page of its own. An address is asked for once there, and one that failed stays failed (as in Safari).
  const source = (text.slice(text.indexOf('const GROUPS'), text.indexOf('const SRC')) + text.slice(text.indexOf('const tried'))).replace('import(', 'come(').replaceAll('export ', '');
  function open() {
    const asked = [], addresses = new Map(), down = new Set(), nothing = () => {};
    const bring = async file => { if (down.has(file.split('?')[0])) throw new Error('no network'); return file.startsWith('designs-') ? import(pathToFileURL(path.join(parts, file.split('?')[0]))) : { design: file, abilities: {}, extra: {} }; };
    const come = url => { const file = url.slice(url.lastIndexOf('/') + 1); if (!addresses.has(file)) { asked.push(file); addresses.set(file, bring(file)); } return addresses.get(file); };
    return { asked, down, ...new Function('come', 'SRC', 'share', 'takeCare', 'takeFlight', 'takeWays', 'IDLE_REACH', 'registerDesigns', 'registerAbilities', `${source} return { load, fileOf: id => FILES[DESIGNS[id]] };`)(
      come, 'https://example.org/c/companions.min.js', nothing, nothing, nothing, nothing, {}, nothing, nothing) };
  }
  const page = open(), alone = { moves: false }, groups = Map.groupBy(ids, id => designs[id].group), [[one], [two], [three]] = [...groups.values()];
  assert.deepEqual([...new Set(ids.map(page.fileOf))].sort(), [...files].sort(), 'the script knows every file there is');
  assert.deepEqual([await page.load([one], alone), page.asked], [{ [one]: designs[one] }, [page.fileOf(one)]], 'one design, one file');
  const other = open(), several = other.load([one, two, three], alone);
  assert.deepEqual([...other.asked].sort(), [one, two, three].map(page.fileOf).sort(), 'three groups: three files, all asked for before the first has come');
  assert.deepEqual(Object.keys(await several).sort(), [one, two, three].sort());
  const [now, again] = await Promise.all([other.load(ids, alone), other.load(ids, alone)]);
  assert.deepEqual(now, designs);
  assert.deepEqual(again, designs);
  assert.deepEqual([...other.asked].sort(), [...files].sort(), 'each file once');
  assert.deepEqual(await other.load(['nobody', 'menu'], alone), {});
  await other.load([one], { moves: true });
  assert.deepEqual(other.asked.slice(files.length).map(file => file.replace(/-[A-Z0-9]{8}\.js$/, '')), [one], 'with its moves it comes in its own file');

  // (As the runtime asks: engine/load-apart.js.)
  const torn = open(), lost = torn.fileOf(two), theirs = ids.filter(id => torn.fileOf(id) === lost), missed = new Map();
  torn.down.add(lost);
  const found = await loadApart(torn.load, ids, alone, missed);
  assert.deepEqual([Object.keys(found).sort(), [...missed.keys()].sort()], [ids.filter(id => !theirs.includes(id)).sort(), [...theirs].sort()], 'only those in the file that failed are missing');
  assert.deepEqual([...torn.asked].sort(), [...files, lost + '?again=1'].sort());
  torn.down.clear();
  torn.asked.length = 0;
  assert.deepEqual(Object.keys(await loadApart(torn.load, [...missed.keys()], alone)).sort(), [...theirs].sort());
  assert.deepEqual(torn.asked, [lost + '?again=2'], 'the next time only that one, at an address that has not failed');
});

test('the files with the designs have a new address when one of them changes, and one that gets too large stops the build', async t => {
  const own = async id => JSON.parse(await readFile(path.join(ROOT, 'companions', id, 'design.json'), 'utf8')), wren = { ...await own('bit'), id: 'wren', name: 'Wren', group: 'Critters' };
  const lettersIn = more => {
    const { parts, files, sources } = buildWith(t, more, ['bit', 'wren']), theirs = files.filter(file => file.startsWith('designs-'));
    for (const file of theirs) assert.ok(readFileSync(path.join(parts, file), 'utf8').endsWith(`//# sourceMappingURL=${file}.map\n`) && sources(file).length, `${file} names its map`);
    const names = theirs.map(file => file.match(/^(designs-\d)-([A-Z0-9]{8})\.js$/).slice(1)).sort();
    assert.deepEqual(names.map(([name]) => name), ['designs-0', 'designs-1']);
    assert.equal(new Set(names.map(([, letters]) => letters)).size, 1, 'the same letters in all their names');
    return names[0][1];
  };
  assert.notEqual(lettersIn([wren]), lettersIn([{ ...wren, about: 'Another text' }]));
  const noise = Array.from({ length: 1600 }, (_, i) => createHash('sha256').update(String(i)).digest('base64')).join('');
  assert.throws(() => buildWith(t, [{ ...wren, about: noise }], ['bit', 'wren']), /designs of Critters \(wren to wren\) is over budget/);
  // What a file imports counts, too: this one is within the limit by itself, and not with the code for a companion drawn with care.
  const careful = { ...await own('almost'), id: 'wren', name: 'Wren', group: 'Critters', about: noise.slice(0, 52000) };
  const alone = gzipSync(JSON.stringify(careful), { level: 9 }).length;
  assert.ok(alone > 40000 && alone < 44000, `${alone} bytes by itself`);
  assert.throws(() => buildWith(t, [careful], ['bit', 'wren']), /designs of Critters \(wren to wren\) is over budget by .* with what it shares/);
});

test('the build stops when a design has another id than its folder, is in two of the files with designs or in none, or a file has no size', async t => {
  const wren = { ...JSON.parse(await readFile(path.join(ROOT, 'companions/bit/design.json'), 'utf8')), id: 'wren', name: 'Wren', group: 'Critters' };
  const build = change => buildWith(t, [wren], ['bit', 'wren'], change);
  // (A line of the build in the copy of the repository, written wrong.)
  const wrong = (file, line, instead) => tree => {
    const at = path.join(tree, file), text = readFileSync(at, 'utf8');
    assert.equal(text.split(line).length, 2, `${file} has the line once: ${line}`);
    writeFileSync(at, text.replace(line, () => instead));
  };
  assert.throws(() => build(tree => writeFileSync(path.join(tree, 'companions/wren/design.json'), JSON.stringify({ ...wren, id: 'robin' }))), /companions\/wren\/design\.json has the id robin/);
  const line = 'ids: Object.keys(designs), source', inFiles = ids => wrong('web/parts.mjs', line, `ids: ${ids}, source`);
  assert.throws(() => build(inFiles("[...Object.keys(designs), 'bit']")), /The design of bit is in 2 of the files with designs/);
  assert.throws(() => build(inFiles("Object.keys(designs).filter(id => id !== 'wren')")), /The design of wren is in 0 of the files with designs/);
  assert.throws(() => build(wrong('web/build.mjs', 'const rel = sameLetters(path.relative(partsDir, path.resolve(file)).split(path.sep).join(\'/\'));', 'const rel = path.relative(partsDir, path.resolve(file)).split(path.sep).join(\'/\');')),
    /The build wrote no file called designs-\d-[A-Z0-9]{8}\.js, so its size can't be counted/);
  assert.equal(build(null).files.filter(file => file.startsWith('designs-')).length, 2, 'as it is, it builds');
});

test('the table of the attacks\' times says the same once it is packed', async () => {
  const { TIMES } = await import('../engine/fight-times.js'), { packedTimes } = await import('../web/packed-times.mjs');
  const packed = await import('data:text/javascript,' + encodeURIComponent(packedTimes(TIMES)));
  assert.deepEqual(packed.TIMES, Object.fromEntries(Object.entries(TIMES).map(([name, [first, all, how = '']]) => [name, [first, all, how]])));
  assert.throws(() => packedTimes({ odd: [905, 1000] }), /odd|10 ms/);
  assert.throws(() => packedTimes({ long: [10, 90000] }), /too long/);
});

// (Everything a visitor's page gets when a duel is due, and when it asks for snow. It may grow, but not unnoticed.)
test('the fights, the plain blows with them, are a file of their own and stay small; so does the snow', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  spawnSync(process.execPath, ['web/build.mjs', '--only', 'bit', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: 'ignore' });   // (whether the script itself keeps to its budget is another test's)
  const { sources } = JSON.parse(await readFile(path.join(folder, 'c.js.map'), 'utf8'));
  assert.deepEqual(sources.filter(name => /\/engine\/(fights|blows|bodies|fight-times)\.js$|\/web\/snow\.js$|\/engine\/weather\//.test(name)), [], 'the script has none of it');
  const parts = path.join(folder, 'companions'), files = (await readdir(parts)).filter(name => name.endsWith('.js'));
  for (const [name, most, has] of [['fights', FIGHTS_MOST, /Shoves it/], ['snow', SNOW_MOST, /weather\.started/]]) {
    const own = files.filter(file => file.startsWith(name + '-')), text = await readFile(path.join(parts, own[0])), size = gzipSync(text).length;
    assert.equal(own.length, 1, name);
    assert.match(String(text), has);
    t.diagnostic(`${name}: ${size} bytes gzip`);
    assert.ok(size < most, `${name}: ${size} bytes gzip, ${most} at the most`);
  }
  // What only some duels need (a friend that comes to help, Ares' rescue) is a file of its own, which the fights load.
  const rescue = String(await readFile(path.join(parts, files.find(file => file.startsWith('fights-'))))).match(/import\("\.\/([^"]+\.js)"\)/);
  assert.ok(rescue, 'a rescue can load separately');
  const extra = await readFile(path.join(parts, rescue[1]));
  assert.match(String(extra), /aphrodite/);
  t.diagnostic(`Optional rescue: ${gzipSync(extra).length} bytes gzip`);
  // All the snow brings is in that file: no other one is there that a page without it would load, or that it would load besides. (Only the menu
  // has when it snows and for how long, two small files, for its "Stop snow".)
  const brings = async file => JSON.parse(await readFile(path.join(parts, file + '.map'), 'utf8')).sources;
  const TIMES = /\/engine\/weather\/(snow-times|showers)\.js$/;
  for (const file of files) if (/^(snow|directed)-/.test(file) === false) {
    const its = (await brings(file)).filter(name => /\/web\/snow\.js$|\/engine\/weather\//.test(name));
    assert.deepEqual(file.startsWith('menu-') ? its.filter(name => !TIMES.test(name)) : its, [], file);
  }
  // Nor the big ones that cover a screen: they are the app's.
  for (const file of files) assert.deepEqual((await brings(file)).filter(name => /\/engine\/weather\/(big|big-site|with-big|cover|catapult|snow-big)\.js$/.test(name)), [], file);
});

test('of its modules the script lists for its files what one of them uses, and nothing more', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const script = await readFile(path.join(folder, 'c.js'), 'utf8'), parts = path.join(folder, 'companions'), literal = text => text.replace(/[$.]/g, '\\$&');
  // Plain entries list the names directly. Live entries name the module with its export getters.
  const lists = {}, takes = {}, inOrder = of => Object.fromEntries(Object.entries(of).sort().map(([module, names]) => [module, [...names].sort()]));
  for (const [, module, its] of script.matchAll(/"((?:engine|runtime|ui|web)\/[\w/-]+\.js)":(\{[^}]*\}|[\w$]+)/g)) {
    if (its.startsWith('{')) lists[module] = its.slice(1, -1).split(',').map(pair => pair.split(':')[0]);
    else lists[module] = [...script.match(new RegExp(`[(]${literal(its)},[{](.*?)[}][)]`))[1].matchAll(/([\w$]+):\(\)=>/g)].map(m => m[1]);
  }
  // In a file: `a=globalThis[...]?.["engine/core.js"];` and `{env:b,...}=a`.
  for (const file of (await readdir(parts)).filter(name => name.endsWith('.js'))) {
    const text = await readFile(path.join(parts, file), 'utf8');
    for (const [, its, module] of text.matchAll(/([\w$]+)=globalThis\[Symbol\.for\("companions\.modules"\)\]\?\.\["([^"]+)"\]/g)) {
      for (const [, names] of text.matchAll(new RegExp(`[{]([^{}]*)[}]=${literal(its)}(?![\\w$])`, 'g'))) for (const name of names.split(',')) (takes[module] ??= new Set()).add(name.split(':')[0].trim());
    }
  }
  assert.ok(Object.keys(lists).length > 20 && lists['engine/core.js'].includes('env'));
  assert.deepEqual(inOrder(lists), inOrder(takes));
  assert.ok(!lists['engine/acts.js'].includes('aliveLoop'), 'one that only the runtime uses');
});

test('the script leaves out what only some companions or hosts need, and says so when skins somebody made are asked for', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const { sources, sourcesContent } = JSON.parse(await readFile(path.join(folder, 'c.js.map'), 'utf8'));
  // Fitting and following skins and hats somebody made (no website has any), playing animations somebody drew, what only a player
  // skin or a move that paints itself over asks for.
  assert.deepEqual(sources.filter(name => /\/(runtime\/(own|own-guard)|engine\/(own-skin|hat-place|carry|look-groups-data|plays|play-pictures|play-paint|at-rest|block|lay-plays|standing|plans|maincolors|look-over))\.js$/.test(name)), []);
  // What is there instead of runtime/follow-own.js: everything the runtime asks it for, a design as it is, and an error for
  // a host that wants more.
  const instead = sourcesContent[sources.findIndex(name => name.endsWith('/runtime/follow-own.js'))];
  const edges = sourcesContent[sources.findIndex(name => name.endsWith('/runtime/edges.js'))];
  assert.doesNotMatch(edges, /function leaveOver/, 'the script has no monitor transfers');
  const parts = path.join(folder, 'companions'), player = (await readdir(parts)).find(name => /^showme-.*\.js$/.test(name));
  const map = JSON.parse(await readFile(path.join(parts, player + '.map'), 'utf8'));
  assert.ok(map.sources.some(name => name.endsWith('/runtime/edges.js')), 'visitors walk off with the Show me player');
  assert.ok(instead.length < 500, `${instead.length} characters`);
  const { followOwn } = await import('data:text/javascript,' + encodeURIComponent(instead.replaceAll("'../", `'${new URL('../', import.meta.url)}`))), theirs = await import('../runtime/follow-own.js');
  const all = {}, without = followOwn({ all }), bit = { body: { kind: 'art' } };
  assert.deepEqual(Object.keys(without).sort(), Object.keys(theirs.followOwn({ all: {}, change() {}, report() {} })).sort());
  assert.equal(without.lay('bit', bit).design, bit);
  assert.throws(() => without.set('bit', { skins: [] }), /setOwn isn't in the website's script/);
  assert.equal(without.setIn('bit', {}), false, 'whoever asks for other skins in a design hears that nothing was done');
  // It answers as the real one does where nobody has made anything: the design is its own base, and an error stays the companion's.
  const real = theirs.followOwn({ all, change() {}, report() {} });
  for (const its of [without, real]) {
    const laid = its.lay('bit', bit, {}), { design } = laid;
    assert.equal(its.base('bit'), null, 'it is not here yet');
    all.bit = { design, pose: {}, does: {}, plays: {} };
    its.keep('bit', { base: bit, wants: '', ...laid });
    assert.deepEqual(its.state('bit'), { again: {}, gone: [], rests: [] });
    assert.deepEqual([design === bit, its.base('bit') === bit, its.chosen('bit'), !!its.fault(all.bit, new Error('one')), !!its.fault(null, new Error('one'))], [true, true, undefined, false, false]);
    delete all.bit;
  }
});

test('nothing of what somebody makes in the app is in any file of the website: neither how it is kept nor what lays it into a companion', t => {
  const { parts, files, sources } = buildWith(t, [], ['bit', 'cat']), all = ['c.js', ...files].flatMap(file => sources(file).map(source => [file, source]));
  assert.ok(all.some(([, source]) => source === 'runtime/index.js'), 'what is in them is known');
  const theirs = ['runtime/made.js', 'runtime/own.js', 'runtime/own-guard.js', 'engine/own-blocks.js', 'engine/own-play.js', 'engine/own-skin.js'];
  assert.deepEqual(all.filter(([, source]) => source.startsWith('maker/') || theirs.includes(source)), []);
  // (The menu has pages for that in other hosts. Of the first modules there are only a few words in their place, and none of what those bring.)
  const itsPages = ['ui/file-answers.js', 'ui/made-card.js', 'ui/made-deleted.js', 'ui/taken-away.js', 'ui/menu/pages/make-yours.js', 'ui/menu/pages/make-signs.js', 'ui/menu/sample.js', 'ui/menu/own-moves.js', 'ui/drawing.js', 'ui/skins-menu.js', 'ui/hats-menu.js', 'ui/colors-menu.js', 'ui/blocks-menu.js', 'ui/app-list.js'];
  for (const file of itsPages) assert.ok(existsSync(path.join(ROOT, file)), `${file} is there to be left out`);
  assert.deepEqual(all.filter(([, source]) => itsPages.includes(source)), []);
  // Nor are the names of the things to put into an animation (maker/objects.json), in no language.
  const isNamed = file => /["']object(Group)?\.[\w-]+["']/.test(readFileSync(file, 'utf8'));
  assert.ok(isNamed(path.join(ROOT, 'i18n/de.json')) && files.some(file => file.startsWith('lang-de-menu-')), 'there are some to be left out');
  assert.deepEqual(files.filter(file => isNamed(path.join(parts, file))), []);
});
test('the settings sheet brings the menu without the editor styles', t => {
  const { files, sources } = buildWith(t, [], ['bit']);
  const names = new Set(['c.js', ...files].flatMap(sources));
  for (const file of ['web/sheet-head.js', 'ui/menu/menu.js', 'ui/menu/css/look.js']) assert.ok(names.has(file), file);
});

test("the still pictures of a companion's moves lie beside the parts, where the menu asks for them, and the script knows nothing of them", async t => {
  const pictures = { 'stills.png': Buffer.from([1, 2, 3]), 'stills.json': '{ "nap": { "at": 0 } }' }, folders = { bit: true, spark: false };
  const buildPictures = pair => buildWith(t, [], ['bit', 'spark'], tree => {
    for (const [id, has] of Object.entries(folders)) {
      rmSync(path.join(tree, 'companions', id));
      mkdirSync(path.join(tree, 'companions', id));
      writeFileSync(path.join(tree, 'companions', id, 'design.json'), readFileSync(path.join(ROOT, 'companions', id, 'design.json')));
      if (has) for (const [name, contents] of Object.entries(pair)) writeFileSync(path.join(tree, 'companions', id, name), contents);
    }
  });
  const { parts, files, fileOf } = buildPictures(pictures);
  const folderOf = ({ parts, fileOf }) => readFileSync(path.join(parts, fileOf('menu')), 'utf8').match(/new URL\("([^"]+)",\s*import\.meta\.url\)/)[1];
  const folder = folderOf({ parts, fileOf });
  for (const [name, contents] of Object.entries(pictures)) assert.deepEqual(readFileSync(new URL(`bit/${name}`, new URL(folder, pathToFileURL(path.join(parts, fileOf('menu')))))), Buffer.from(contents), name);
  assert.ok(!existsSync(path.join(parts, folder, 'spark')), 'one without pictures has no folder');
  // An open menu has cached the old index, but hasn't yet asked for its strip.
  const cached = JSON.parse(readFileSync(path.join(parts, folder, 'bit/stills.json')));
  for (const change of [{ 'stills.png': Buffer.from([4, 5]) }, { 'stills.json': '{"hop":{"at":0}}' }]) {
    const later = buildPictures({ ...pictures, ...change }), other = folderOf(later);
    assert.notEqual(other, folder, 'a change to either gives both a new address');
    assert.ok(!existsSync(path.join(later.parts, folder, 'bit/stills.png')), 'an old index cannot reach a new picture');
    const upload = path.join(parts, other, 'bit');
    mkdirSync(upload, { recursive: true });
    writeFileSync(path.join(upload, 'stills.png'), readFileSync(path.join(later.parts, other, 'bit/stills.png')));
    assert.ok(!existsSync(path.join(upload, 'stills.json')), 'an interrupted upload cannot give a new menu the old index');
    writeFileSync(path.join(upload, 'stills.json'), readFileSync(path.join(later.parts, other, 'bit/stills.json')));
    assert.deepEqual(JSON.parse(readFileSync(path.join(upload, 'stills.json'))), JSON.parse(change['stills.json'] ?? pictures['stills.json']));
    assert.equal(readFileSync(path.join(parts, folder, 'bit/stills.png'))[cached.nap.at], 1, 'the open menu still sees its own strip');
  }
  assert.doesNotMatch(readFileSync(path.join(parts, '../c.js'), 'utf8'), /stills\.(png|json)/);
  assert.deepEqual(files.filter(file => /stills\.(png|json)/.test(readFileSync(path.join(parts, file), 'utf8'))), [fileOf('menu')], 'only the menu asks for them');
});

test('a companion called like something the script has a part for has its own file all the same, and one that would take a part away stops the build', async t => {
  // (Paint is a companion of ours, and the colors a person chose come from engine/paint.js.)
  const design = JSON.parse(await readFile(path.join(ROOT, 'companions/paint/design.json'), 'utf8'));
  const { parts, files, sources } = buildWith(t, [], ['bit', 'paint']);
  const own = files.filter(file => file.startsWith('paint-')), colors = files.filter(file => sources(file).includes('engine/paint.js'));
  assert.deepEqual([own.length, colors.length, own.includes(colors[0])], [1, 1, false]);
  const text = await readFile(path.join(parts, own[0]), 'utf8');
  assert.match(text, /\bas design\b/);
  assert.ok(text.includes(JSON.stringify(design.name)), 'its design is in it');
  for (const id of ['menu', 'designs', 'designs-0']) assert.throws(() => buildWith(t, [{ ...design, id }], [id]), /Command failed/, id);
  assert.throws(() => buildWith(t, [{ ...design, id: 'pair', name: 'Salt, Pepper' }], ['pair']), /Command failed/, 'nor can a name have what separates them in the script');
});

test('a companion drawn with care brings the code for it, and the script has only empty functions', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit,almost,chrome', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const map = JSON.parse(await readFile(path.join(folder, 'c.js.map'), 'utf8')), parts = path.join(folder, 'companions');
  const inScript = map.sourcesContent[map.sources.findIndex(name => name.endsWith('engine/careful.js'))];
  assert.match(inScript, /takeCare/);
  assert.ok(inScript.length < 400, `the script's own is ${inScript.length} characters`);
  assert.match(await readFile(path.join(folder, 'c.js'), 'utf8'), /\.care&&|if\([\w$]+\.care\)/, 'and takes what a file brings');
  // The files take the engine from the script: here it's the real one.
  const modules = globalThis[Symbol.for('companions.modules')] = {};
  t.after(() => { delete globalThis[Symbol.for('companions.modules')]; });
  const files = (await readdir(parts)).filter(name => name.endsWith('.js'));
  for (const file of files) for (const m of (await readFile(path.join(parts, file), 'utf8')).matchAll(/\?\.\["(engine\/[\w/-]+\.js)"\]/g)) modules[m[1]] ??= await import(`../${m[1]}`);
  assert.ok(!('engine/careful.js' in modules), 'no file asks the script for it');
  const partOf = async id => import(pathToFileURL(path.join(parts, files.find(name => name.startsWith(id + '-')))));
  assert.equal((await partOf('bit')).care, undefined);
  assert.deepEqual(Object.keys((await partOf('almost')).care).sort(), [...CARE_USES].sort());
  // So does the file with the designs of its group, and only that one.
  const alone = await Promise.all(files.filter(name => name.startsWith('designs-')).map(name => import(pathToFileURL(path.join(parts, name)))));
  assert.deepEqual(alone.map(part => [Object.keys(part.default).sort().join(), !!part.care]).sort(), [['almost,bit', true], ['chrome', false]]);
  assert.deepEqual(Object.keys(alone.find(part => part.care).care).sort(), [...CARE_USES].sort());
  // Everything rig.js takes from it is there.
  const used = (await readFile(path.join(ROOT, 'engine/rig.js'), 'utf8')).match(/import \{([^}]+)\} from '\.\/careful\.js'/)[1].split(',').map(name => name.trim());
  assert.deepEqual(used.sort(), [...CARE_USES].sort());
});

test("the companions a page brings itself have files of their own, and one that can't be had keeps its companion away", async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit,duck', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const parts = path.join(folder, 'companions'), files = (await readdir(parts)).filter(name => name.endsWith('.js')), read = name => readFile(path.join(parts, name), 'utf8');
  const theirs = files.filter(name => name.startsWith('made-')), entry = theirs.filter(name => /^made-\w+\.js$/.test(name)), modules = globalThis[Symbol.for('companions.modules')] = {};
  t.after(() => { delete globalThis[Symbol.for('companions.modules')]; });
  assert.equal(entry.length, 1);
  const inFiles = 'sit2';                                      // (a word of theirs that nothing else has)
  assert.ok((await readFile(path.join(ROOT, 'engine/scene-file.js'), 'utf8')).includes(inFiles));
  for (const name of files) {
    const text = await read(name);
    if (!theirs.includes(name)) assert.ok(!text.includes('./made-'), `${name} loads none of them`);
    assert.ok(!text.includes(inFiles), `${name} reads no animation with things in it`);
    for (const m of text.matchAll(/\?\.\["((?:engine|runtime)\/[\w/-]+\.js)"\]/g)) modules[m[1]] ??= await import(`../${m[1]}`);
  }
  const script = await readFile(path.join(folder, 'c.js'), 'utf8');
  assert.ok(!script.includes(inFiles), 'the main script reads no animation with things in it');
  const letters = name => name.slice(-11, -3);                // (what the script has of a file's name)
  assert.deepEqual(theirs.filter(name => script.includes(letters(name))), entry, 'the script knows the name of the first, and that of no move');

  const { createMade, care, reach } = await import(pathToFileURL(path.join(parts, entry[0])));
  assert.deepEqual([Object.keys(care).sort(), Object.keys(reach)], [[...CARE_USES].sort(), Object.keys(PLANS)]);
  const made = createMade({ runtime: () => null, starting: () => null, paint: null }), robin = { ...FULL, id: 'my-robin0000001' };
  assert.equal(ability('stomp'), null);
  const stomp = path.join(parts, theirs.find(name => name.startsWith('made-stomp-')));
  await rename(stomp, stomp + '.away');
  await assert.rejects(made.add(robin), /made-stomp-/);
  assert.deepEqual(await made.designs(), {});
  await made.add({ ...robin, id: 'my-other0000001', moves: { ...robin.moves, attack: 'sword' } });
  assert.deepEqual([Object.keys(await made.designs()), ability('stomp'), !!ability('waddle')], [['my-other0000001'], null, true], 'the others come');
});

test("a companion's file has nothing of its own way with snow, and says it never snows where something else it does asks", async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  // (The dog has snow only, the frog a move for dry weather in the same file, and the snowman melts unless it snows.)
  const ids = ['dog', 'frog', 'snowman'], designs = await Promise.all(ids.map(async id => JSON.parse(await readFile(path.join(ROOT, 'companions', id, 'design.json'), 'utf8'))));
  assert.ok(designs.every(({ moves }) => moves.weather?.length));
  // (A page that has weather asks for them.)
  for (const [i, { moves }] of designs.entries()) for (const [snow, weather] of [[true, moves.weather], [false, undefined]]) {
    const { designs: found, entries } = await companionParts([ids[i]], { snow });
    assert.deepEqual([found[ids[i]].moves.weather, entries[ids[i]].includes(`/${moves.weather[0]}.js`)], [weather, snow || moves.idle.includes(moves.weather[0])], ids[i]);
  }
  execFileSync(process.execPath, ['web/build.mjs', '--only', ids.join(), '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const parts = path.join(folder, 'companions'), files = await readdir(parts), maps = await Promise.all(files.filter(name => name.endsWith('.map')).map(async name => JSON.parse(await readFile(path.join(parts, name), 'utf8'))));
  for (const name of files.filter(name => name.endsWith('.js'))) assert.doesNotMatch(await readFile(path.join(parts, name), 'utf8'), /\bweather:\s*\[/, name);
  const has = file => maps.flatMap(({ sources, sourcesContent }) => sourcesContent.filter((_, i) => sources[i].endsWith(`/engine/abilities/${file}.js`)));
  assert.deepEqual([has('snowplough').length, has('snowpat').length], [0, 0]);
  assert.ok(has('weatherfrog').length && has('melt').length);
  assert.ok(has('insnow').length && has('insnow').every(text => text.length < 300 && /isSnowy = \(\) => false/.test(text)));
});

test('the script has no weather, and something in its place with all the runtime asks of it', async t => {
  const folder = await mkdtemp(path.join(tmpdir(), 'web-build-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  execFileSync(process.execPath, ['web/build.mjs', '--only', 'bit', '--out', path.join(folder, 'c.js')], { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] });
  const map = JSON.parse(await readFile(path.join(folder, 'c.js.map'), 'utf8'));
  // What a page's snow brings (web/snow.js) has something in its place that answers as the real ones do without any weather, and passes on to them once they are there.
  await writeFile(path.join(folder, 'later.mjs'), map.sourcesContent[map.sources.findIndex(name => name.endsWith('web/snow-later.js'))]);
  const later = await import(pathToFileURL(path.join(folder, 'later.mjs')));
  const gesture = { holds: () => false, busy: () => false }, me = { gen: 1 }, all = { gesture, shown: () => true, release() {}, changed() {}, here: () => false };
  const forSnow = {
    weather: ['createWeatherSlot', [{ load: null, store: { get: () => null }, idle: () => 0 }], [['on'], ['options'], ['adds'], ['stops'], ['step', 1], ['draw', 'drawBehind', 1], ['level'], ['counts'], ['code']]],
    things: ['createThings', [all], [['regions'], ['any'], ['press', 1, { x: 1, y: 1 }, true], ['press', 1, { x: 1, y: 1 }, false], ['pointerAt', { x: 1, y: 1 }], ['pointerAt', null], ['wheel', { x: 1, y: 1 }, () => null]]],
    strikes: ['createStrikes', [all], [['hittable', me], ['reacts', me], ['putBack', me, 1], ['putBack', me], ['strike', me, {}, () => {}]]],
    work: ['createWork', [0], [['at'], ['heard', { type: 'down', pointerId: 1 }, 5, false]]],
  };
  for (const [name, [make, given, asked]] of Object.entries(forSnow)) {
    const its = (await import(`../runtime/${name === 'strikes' ? 'strike' : name}.js`))[make](...given), theirs = later[make](...given), kept = Object.keys(its).map(key => [key, theirs[key]]);
    assert.deepEqual(Object.keys(theirs).sort(), Object.keys(its).sort(), name);
    assert.equal(later.stands[name].given[0], given[0], name);
    for (const [what, ...values] of asked) {
      const [here, there] = [await theirs[what](...values), await its[what](...values)];
      assert.deepEqual(here, there, `${name}.${what}`);
      if (name === 'weather' && ['stops', 'code'].includes(what)) assert.equal(here, null, what);
    }
    assert.equal(theirs.whateverComes?.(1), undefined, `${name}: one that nobody here knows`);
    later.stands[name].real = Object.fromEntries(kept.map(([key]) => [key, (...values) => [key, ...values]]));
    for (const [key, had] of kept) assert.deepEqual(had(1, 2), [key, 1, 2], `${name}.${key} passes on`);
  }
  assert.ok(!(await readFile(path.join(folder, 'c.js'), 'utf8')).includes('weather.started'), 'the real one is left out');
  // Other stand-ins have the same names and answers as the real modules on a page.
  const standIn = async (name, where = 'runtime') => {
    const file = path.join(folder, `${where}-${name}.mjs`);
    await writeFile(file, map.sourcesContent[map.sources.findIndex(source => source.endsWith(`/${where}/${name}.js`))]);
    return import(pathToFileURL(file));
  };
  const compared = {
    'over-top': ['createOverTop', [], [['watch'], ['remember', {}], ['placeOn', {}], ['level', { anchor: { ledge: { geom: () => ({ y: 5 }) } } }, 7]]],
    shake: ['createShake', [{ run() {}, settle() {}, here: () => false, mates: () => [] }], [['see'], ['step'], ['carries', 'window'], ['clear', {}], ['clear']]],
  };
  // (Whatever else the build puts in the place of a module of the runtime: a new one has to be compared here, too.)
  const elsewhere = ['edges', 'sight', 'follow-own', 'keep-free'], loaders = ['fights-source', 'paint-source', 'showme-source', 'together-source'], replaced = [];
  for (const [i, source] of map.sources.entries()) {
    const name = source.match(/\/runtime\/([\w-]+)\.js$/)?.[1];
    if (name && map.sourcesContent[i] !== await readFile(path.join(ROOT, 'runtime', `${name}.js`), 'utf8')) replaced.push(name);
  }
  assert.deepEqual(replaced.sort(), [...Object.keys(compared), ...elsewhere, ...loaders].sort(), 'every stand-in is compared with the real one: here, or in a test of its own');
  for (const [name, [make, given, asked]] of Object.entries(compared)) {
    const theirs = (await standIn(name))[make](...given), its = (await import(`../runtime/${name}.js`))[make](...given);
    assert.deepEqual(Object.keys(theirs).sort(), Object.keys(its).sort(), name);
    for (const [what, ...values] of asked) assert.deepEqual(theirs[what](...values), its[what](...values), `${name}.${what}`);
  }
  // Nor has it windows that cover anybody: the same answers as where the host's don't lie over each other.
  const cover = await standIn('cover', 'engine'), whole = await import('../engine/cover.js'), it = { design: { id: 'bit' }, behind: [] };
  for (const [what, ...given] of [['lookBehind'], ['leavesAll', it], ['thingBehind', { me: it }], ['thingBehind', {}], ['cut', [], () => 5], ['coveredAt', it, 1, 1], ['unseen', it], ['cutOff', it], ['boxesLeft', it, [{ x: 1 }]]]) assert.deepEqual(cover[what](...given), whole[what](...given), `cover.${what}`);
  for (const what of Object.keys(cover)) assert.equal(typeof whole[what], typeof cover[what], what);
  const sight = await standIn('sight'), its = await import('../runtime/sight.js');
  assert.deepEqual(Object.keys(sight).sort(), Object.keys(its).sort());
  assert.deepEqual([sight.comesOut(it), await sight.intoSight({ me: it })], [its.comesOut(it), await its.intoSight({ me: it })]);
  // Nor are text and controls kept free on it: the same answers as where a host doesn't ask for that.
  const box = { l: 0, t: 0, r: 10, b: 10 }, floor = { geom: () => ({ x1: 0, x2: 10, y: 10 }) };
  for (const [name, asked] of Object.entries({
    occupied: [['lookAt', {}], ['keepsFree'], ['covers', box, floor, floor, () => 0], ['covers', box], ['clearFloor', floor, () => 0]],
    'keep-free': [['goesFrom', it, true], ['goesFrom', it, false], ['clear', it, floor, 10, 4, 1, 9]],
  })) {
    const none = await standIn(name, 'engine'), real = await import(`../engine/${name}.js`);
    for (const [what, ...given] of asked) assert.deepEqual(none[what](...given), real[what](...given), `${name}.${what}`);
    assert.deepEqual(Object.keys(none).sort(), [...new Set(asked.map(([what]) => what))].sort(), `all of ${name}`);
  }
  const away = await standIn('keep-free'), hides = await import('../runtime/keep-free.js');
  assert.deepEqual(Object.keys(away).sort(), Object.keys(hides).sort());
  for (const what of ['isAway', 'mayComeBack', 'nowhere']) assert.deepEqual(away[what](it), hides[what](it), `keep-free.${what}`);
  assert.equal(away.backAgain?.({ me: it }) ?? null, hides.backAgain({ me: it }), 'nobody is out of sight for want of a place');
  const transfers = await standIn('edges'), desktop = await import('../runtime/edges.js');
  assert.deepEqual(Object.keys(transfers).sort(), Object.keys(desktop).filter(name => name !== 'leaveSide').sort());
  assert.equal(transfers.SIDES.size, 0, 'the script accepts no monitor transfers');
  // Exact placement enters at a spot now. No invisible trip in from above should change it.
  const above = { alpha: 1 };
  transfers.placeOutside(above, 'top');
  assert.deepEqual([above, await transfers.comeIn({ me: above }, 'top')], [{ alpha: 1 }, undefined]);
  assert.equal(typeof transfers.leaveOver, 'function');
});
