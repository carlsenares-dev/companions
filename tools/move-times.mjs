// Measures when the own thing of each move begins, which moment of it tells most and when it ends, into tools/move-times.json: by companion and
// the key of its Show me, like the small pictures of the moves (tools/stills.mjs), in seconds after the move was asked for, in the scene, on
// the clock and with the chance those pictures are made with: { "ares": { "whet": { "from": 0.2, "still": 1.2, "to": 3.2, "of": "…" }, … }, … }.
// With other chances a move can take longer or find its friend elsewhere. What goes on without an end of its own (a party, a nap, being evil) has
// its whole length here. Nothing of the app or the website reads this yet.
//
//   node tools/move-times.mjs                      everybody's: plays what wasn't played since it changed (all of them: some ten minutes)
//   node tools/move-times.mjs --seconds 200        plays for so long at most. What is done is kept (.scratch/move-times), and the next run goes on
//   node tools/move-times.mjs --only duck,snail    just theirs
//   node tools/move-times.mjs --sheet <file.png>   draws the doubtful ones, too: of each the one that tells most, then
//                                                  twelve, light where the thing goes on. With --only all of theirs, doubtful or not
//   node tools/move-times.mjs --check              without a browser: says which are missing or older than the drawing or the move (exit code 1)
//
// The measure itself is in tools/stills/times.js: mend it there, not in the table. Playing needs Node 22 or newer and a Chromium browser (CHROME).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { showsHere } from '../maker/scene-keys.js';
import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';
import { ROOT, designs, ids, movesFor, pickOf, picks, stampOf } from './stills/rows.mjs';
import { timesOf, usualOf } from './stills/times.js';

const { values: { only, seconds, sheet, check } } = parseArgs({ options: { only: { type: 'string' }, seconds: { type: 'string' }, sheet: { type: 'string' }, check: { type: 'boolean' } } });
const TABLE = path.join(ROOT, 'tools', 'move-times.json'), KEPT = path.join(ROOT, '.scratch', 'move-times'), LATE = 120000, MOST = 60;   // ms one move may take, and how many are on a sheet
const fileOf = (id, key) => path.join(KEPT, id, `${key.replaceAll(':', '_')}.json.gz`);
const keysOf = id => movesFor(id).map(({ key }) => key).filter(key => showsHere(id, key));
const keptOf = async (id, key) => { const all = await readFile(fileOf(id, key)).catch(() => null), trace = all && JSON.parse(gunzipSync(all)); return trace?.of === stampOf(id, key) ? trace : null; };

const unknown = only?.split(',').filter(id => !designs[id]) ?? [];
if (unknown.length) { console.error(`Not in companions/index.json: ${unknown.join(', ')}`); process.exit(2); }
const who = only?.split(',') ?? ids, before = JSON.parse(await readFile(TABLE, 'utf8').catch(() => '{}'));

if (check) {
  const wrong = who.flatMap(id => keysOf(id).filter(key => before[id]?.[key]?.of !== stampOf(id, key)).map(key => `${id} ${key} is ${before[id]?.[key] ? 'out of date' : 'missing'}`));
  for (const text of wrong) console.log(text);
  console.log(wrong.length ? `${wrong.length} moves have no times of today.` : `The times of the moves are up to date (${who.length} companions).`);
  process.exit(wrong.length ? 1 : 0);
}

// ---------- playing ----------
let server = null, browser = null, page = null;
async function openPage() {
  server ??= await serve({ csp: "default-src 'self' 'unsafe-inline' data: blob:" });
  browser ??= await launchBrowser({ more: ['--force-device-scale-factor=1'] });
  page = await openTarget(browser.cdp);
  const loaded = new Promise(done => page.on(method => { if (method === 'Page.loadEventFired') done(); }));
  await page.send('Page.navigate', { url: `${server.base}/tools/stills/film.html` });
  await loaded;
}
async function ask(code) {
  if (!page) await openPage();
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`took longer than ${LATE / 1000} s`)), LATE); });
  try {
    const { result, exceptionDetails: e } = await Promise.race([late, page.send('Runtime.evaluate', { expression: `window.stillsReady.then(async stills => { const { trace, sheet } = await import('/tools/stills/trace.js'); return ${code}; })`, awaitPromise: true, returnByValue: true })]);
    if (e) throw new Error(e.exception?.description || e.text);
    return result.value;
  } catch (e) { await page.close().catch(() => {}); page = null; throw e; } finally { clearTimeout(timer); }
}
const scales = new Map();
async function playOne(id, key) {
  if (!scales.has(id)) scales.set(id, picks.scale[id] ?? (await ask(`stills.scaleOf(${JSON.stringify(id)})`)).scale);
  const trace = await ask(`trace(${JSON.stringify(id)}, ${JSON.stringify(key)}, { scale: ${scales.get(id)} })`);
  const said = page.logs.splice(0).filter(({ level }) => level === 'error').map(({ text }) => text.slice(0, 300));
  await mkdir(path.join(KEPT, id), { recursive: true });
  await writeFile(fileOf(id, key), gzipSync(JSON.stringify({ ...trace, said, of: stampOf(id, key) })));
}

const table = {}, doubtful = [], failed = [], began = Date.now(), all = [];
let played = 0, left = 0;
try {
  // (Everybody's walk first: how somebody looks who only walks is needed for all the others.)
  for (const id of who) for (const key of keysOf(id)) all.push([key === 'near' ? 0 : 1, id, key]);
  for (const [, id, key] of all.sort((a, b) => a[0] - b[0])) {
    if (await keptOf(id, key)) continue;
    if (seconds && Date.now() - began > Number(seconds) * 1000) { left++; continue; }
    try { await playOne(id, key); played++; } catch (e) { failed.push(`${id} ${key}: ${e.message}`); }
  }
  // ---------- measuring ----------
  for (const id of who) {
    const near = await keptOf(id, 'near'), usual = near && usualOf(near);
    for (const key of usual ? keysOf(id) : []) {
      const trace = await keptOf(id, key);
      if (!trace) continue;
      const { from, still, to, doubts } = timesOf(trace, usual, pickOf(id, key));
      if (from === null) { failed.push(`${id} ${key}: ${doubts[0]}`); continue; }
      (table[id] ??= {})[key] = { from, still, to, of: trace.of };
      if (sheet && (only || doubts.length)) doubtful.push({ id, key, from, still, to, scale: trace.scale, doubts, weight: doubts.reduce((sum, { weight }) => sum + weight, 0) });
    }
  }
  if (sheet) {
    const given = (only ? doubtful : doubtful.sort((a, b) => b.weight - a.weight).slice(0, MOST)).map(({ id, key, from, still, to, scale, doubts }) => ({ id, key, from, still, to, scale, label: `${id} ${key}: ${from.toFixed(1)} to ${to.toFixed(1)} s. ${doubts.map(({ text }) => text).join('; ')}` }));
    await writeFile(path.resolve(sheet), Buffer.from(await ask(`sheet(${JSON.stringify(given)})`), 'base64'));
    console.log(`${given.length} of ${doubtful.length} on ${path.resolve(sheet)}`);
  }
} finally { await browser?.close(); server?.close(); }

const whole = Object.fromEntries(ids.filter(id => table[id] ?? before[id]).map(id => [id, Object.fromEntries(keysOf(id).map(key => [key, table[id]?.[key] ?? before[id]?.[key]]).filter(([, one]) => one))]));
await writeFile(TABLE, `{\n${Object.entries(whole).map(([id, its]) => `${JSON.stringify(id)}: {\n${Object.entries(its).map(([key, one]) => `  ${JSON.stringify(key)}: ${JSON.stringify(one)}`).join(',\n')}\n}`).join(',\n')}\n}\n`);
for (const text of failed) console.log(text);
console.log(`${played} played in ${((Date.now() - began) / 1000).toFixed(0)} s${left ? `, ${left} still to play: run it again` : ''}. ${Object.values(whole).reduce((sum, its) => sum + Object.keys(its).length, 0)} moves of ${Object.keys(whole).length} companions in the table.`);
if (failed.length) process.exitCode = 1;
