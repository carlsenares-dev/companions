// node tools/many-made.mjs                 medians in ms, from host texts already in memory
// node tools/many-made.mjs --engine Chrome (or WebKit)   the first frame and the menu
// node tools/many-made.mjs menu --engine Chrome (or WebKit)   the menu with and without the files
import assert from 'node:assert/strict';
import { design, startLive } from './live-runtime.mjs';
import { startCast } from '../desktop/app/made-host.js';
import { firstFiles } from '../runtime/first-files.js';
import { EVERYONE, LIMITS, bytesIn, writeMade } from '../engine/made-file.js';
import { HAT, writeAnimation, writeBlock, writeColor, writeHat, writeSkin } from '../engine/own-file.js';
import { randomFrom } from '../preview/gallery/random.js';
import { bindMade, MOST_OF } from '../runtime/made.js';
import { checkInEngines } from './lib/in-engines.mjs';
import { heaviest } from './lib/made-plays.mjs';
import { crowded } from './lib/made-skins.mjs';
import { leaningOf, madeId, paintedOf } from './lib/our-plays.mjs';
import { build } from '../maker/plans/free.js';

const bit = design('bit'), now = () => performance.now(), rounds = 3;
// As many of each kind as a person can have. They come in turns, so each part of them has as much of everything.
// (Not objects and animations with things in them: none can come in so far, engine/scene-gate.js.)
const { companion: turns, 'companion-skin': skins, 'companion-animation': animations, 'companion-hat': hats, 'companion-color': colors, 'companion-block': blocks } = MOST_OF, total = turns + skins + animations + hats + colors + blocks;
const each = (n, make) => Array.from({ length: n }, (_, i) => make(i)), isCompanion = ({ text }) => JSON.parse(text).format === 'companion';
// A hat for everybody, like those the editor begins with, or as large as one can be with every color.
function hatOf(n, isLarge) {
  const [wide, high, many] = isLarge ? [HAT.wide, HAT.high, HAT.colors] : [10, 5, 3], letters = [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'].slice(0, many);
  const colors = Object.fromEntries(letters.map((letter, i) => [letter, '#' + (n * 4096 + i * 7).toString(16).padStart(6, '0')]));
  return { id: madeId(n), name: `Hat ${n}`, colors, rows: each(high, r => each(wide, c => letters[(r + c) % many]).join('')) };
}
// The largest saved collection shares 16 MiB. At 256 KiB apiece the files fit separately only.
// Use real pictures, then JSON whitespace for the last bytes (animations stop at 24 pictures).
function collection(size) {
  const rand = randomFrom(765), large = size !== 'ordinary', full = size === 'file', files = [];
  function add(text, bytes = bytesIn(text)) {
    assert.ok(bytesIn(text) <= bytes && bytes <= LIMITS.file, `${size}: ${bytesIn(text)} bytes for ${bytes}`);
    const rev = files.length + 1;
    files.push({ id: madeId(rev), rev, text: text + ' '.repeat(bytes - bytesIn(text)) });
  }
  const source = large ? heaviest().source : crowded(14, 14), name = 'Pebble', base = build(source, { name }).design;
  const per = Math.floor(LIMITS.together / turns), skinBytes = 12000, hatBytes = 1200, colorBytes = 200, blockBytes = 1024, [ownSkins, ownHats] = [skins, hats].map(n => n / turns);
  assert.deepEqual([animations, colors, blocks, ownSkins % 1, ownHats % 1], [turns, turns, turns, 0, 0], 'they can come in turns');
  for (let i = 0; i < turns; i++) {
    const n = files.length + 1, id = madeId(n);
    add(writeMade({ design: { ...base, id, name }, source }), large ? LIMITS.file : undefined);
    for (let j = 0; j < ownSkins; j++) {
      const color = '#' + Math.floor(rand() * 0x1000000).toString(16).padStart(6, '0');
      const skin = paintedOf(bit, n + j + 1, { color });
      if (full) for (let k = 0; k < 40; k++) skin.drawings['front.look' + k] = { on: Array(48).fill('B'.repeat(48)), ink: Array(48).fill('a'.repeat(48)) };
      add(writeSkin({ for: bit.id, skin }), full ? LIMITS.file : large ? skinBytes : undefined);
    }
    const file = leaningOf(bit, 'idle', { n: files.length + 1 });
    if (large) {
      const side = full ? 48 : 40;
      file.play.pictures = each(24, i => ({ ms: 150, art: Array(side).fill(Object.keys(file.colors)[i % 3].repeat(side)) }));
    }
    add(writeAnimation({ for: bit.id, ...file }), full ? LIMITS.file : large ? per - LIMITS.file - ownSkins * skinBytes - ownHats * hatBytes - colorBytes - blockBytes : undefined);
    add(writeColor({ color: { id: madeId(files.length + 1), colors: ['#AA' + String(i).padStart(4, '0')] } }), full ? LIMITS.file : large ? colorBytes : undefined);
    const letters = 'abcdefghijklmnopqrstuvwxyzABCDEF'.slice(0, large ? 32 : 2);
    const block = { id: madeId(files.length + 1), name: `Block ${i}`, colors: Object.fromEntries([...letters].map((ch, n) => [ch, '#' + (i * 32 + n).toString(16).padStart(6, '0')])),
      rows: each(7, r => each(10, c => letters[(10 * r + c) % letters.length]).join('')) };
    add(writeBlock({ block }), full ? LIMITS.file : large ? blockBytes : undefined);
    for (let j = 0; j < ownHats; j++) add(writeHat({ for: EVERYONE, hat: hatOf(files.length + 1, large) }), full ? LIMITS.file : large ? hatBytes : undefined);
  }
  assert.equal(files.length, total);
  return files;
}

async function measure(files) {
  const { runtime, stop, errors } = await startLive({ designs: { bit: structuredClone(bit) }, options: { companions: [], alive: false } });
  try {
    let saved;
    // The checks in a batch run together, before the queued work of adding the designs.
    let read = 0, checking = false;
    const listed = files.map(({ id, rev, text }) => ({ id, rev, get text() {
      if (!checking) {
        checking = true;
        const from = now();
        queueMicrotask(() => { read += now() - from; checking = false; });
      }
      return text;
    } }));
    const host = { subscribe() {}, list: () => ({ files: listed, rev: files.length }),
      save: async (id, text) => (saved = { id, rev: files.length + 1, text }) };
    let personal;
    runtime.on('change', event => { if (event.type === 'designs' && event.how === 'added') personal ??= now(); });
    const companions = ['bit'], start = now(), made = bindMade(runtime, host, { first: firstFiles(companions, files, { get: runtime.getPreference }) });
    const cast = now();
    startCast(runtime, companions, made, () => {});
    await made.first('bit');
    const first = now();
    assert.equal(runtime.inspect.cast[0].design.id, 'bit');
    await made.ready;
    const ready = now();
    assert.deepEqual(made.problems(), []);
    assert.equal(made.all().length, files.filter(isCompanion).length);
    for (const { id } of files) assert.equal(made.file(id).locked, false, id);
    let write = 0;
    if (files.length) {
      const { id } = files[0], { rev, design, source } = made.kept(id);
      const from = now();
      await made.save(id, writeMade({ design: { ...design, name: 'Stone' }, source }), rev);
      write = now() - from;
      assert.equal(made.rev(id), saved.rev);
      assert.equal(runtime.inspect.all[id].design.name, 'Stone');
    }
    assert.deepEqual(errors, []);
    // Catalog includes the gaps between batches. First is when Bit can be shown,
    // personal when the first design of the person's own is available.
    return { read, catalog: ready - start - read, cast: first - cast, first: first - start, personal: (personal ?? start) - start, all: ready - start, write };
  } finally { await stop(); }
}

async function table() {
  const rows = [], start = now();
  for (const size of ['empty', 'ordinary', 'shared', 'file']) {
    const all = size === 'empty' ? [] : collection(size);
    let before;
    for (const part of all.length ? [0.1, 0.5, 1] : [0]) {
      const files = all.slice(0, part * total), times = [];
      for (let i = 0; i < rounds; i++) times.push(await measure(files));
      const row = { size, files: files.length, MiB: +(files.reduce((sum, f) => sum + bytesIn(f.text), 0) / 2 ** 20).toFixed(2) }, faster = [];
      for (const name of Object.keys(times[0])) {
        row[name] = +times.map(t => t[name]).sort((a, b) => a - b)[Math.floor(rounds / 2)].toFixed(2);
        if (before && row[name] > before[name] * row.files / before.files) faster.push(name);
      }
      rows.push({ ...row, 'above linear since previous': faster.join(' ') });
      before = row;
    }
  }
  console.table(rows);
  console.log(`${rounds} rounds in ${((now() - start) / 1000).toFixed(1)} s`);
}

if (process.argv.includes('--engine')) {
  const files = collection('shared'), menu = process.argv.includes('menu');
  await checkInEngines({ name: 'many-made', parts: [], more: ['menu'], page: '/many.html', script: menu ? '/tools/webkit/menu-speed.js' : '/tools/webkit/many-made.js', limit: menu ? 220000 : 60000,
    file: async (path, read) => {
      if (menu && path === '/maker/scene.js') return "import '/tools/webkit/menu-counts.js';\n" + await read(path);
      if (menu && path === '/ui/portrait.js') return await read(path) + '\nexport const keptPictures = () => kept.size;';
      if (path === '/many.json') return JSON.stringify(files);
      if (path === '/many.html') return `<!doctype html><style>body{margin:0}#panel{height:100vh}canvas#cast{position:absolute}</style>
        <canvas id="cast"></canvas><div id="panel"></div><script type="module">import { runHere } from '/tools/webkit/run.js'; window.ready = true; await runHere();</script>`;
    } });
} else await table();
