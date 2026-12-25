// Makes the small pictures of the moves for the menu's tab Moves (ui/menu/stills.js): companions/<id>/stills.png has all of a
// companion's beside each other, stills.json says which stands where and what it was made of. The menu's own big picture
// plays each move in headless Chrome, on the gallery's pretend clock and with its fixed chance, and one moment of it is kept: the one
// in which it looks least like somebody who only stands there, or the one tools/stills-picks.json names. Needs Node 22 or
// newer and a Chromium browser (CHROME can name its path), nothing else.
//
//   node tools/stills.mjs                      everybody's (some 40 minutes; --part 3/10: the third of ten parts)
//   node tools/stills.mjs --only duck,snail    just theirs, after a change of their drawing or of a move only they have
//   node tools/stills.mjs --only duck --out <folder>
//                                              into <folder>, beside many moments of each move to choose from (moments.png);
//                                              companions/ stays as it is
//   node tools/stills.mjs --check              without a browser: says which are missing or older than the drawing or the move
//                                              (exit code 1). A change in what several moves share isn't noticed: before a
//                                              release make everybody's again
//
// A picture that is the same as before, or differs only as two computers draw soft edges, is left alone. A move of which
// nothing can be shown stands in stills-picks.json with null: a tile without a picture is better than one with a wrong one.
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { comparePixels } from '../preview/gallery/compare.js';
import { launchBrowser, openTarget, serve } from '../web/test/harness.mjs';
import { decodePng } from '../web/test/png.mjs';
import { HIGH, WIDE } from './stills/moment.js';
import { beside, packed, sizeOf, unpacked } from './stills/png.mjs';
import { ROOT, designs, ids, movesFor, pickOf, picks, stampOf } from './stills/rows.mjs';

const { values: { only, out, part, check } } = parseArgs({ options: { only: { type: 'string' }, out: { type: 'string' }, part: { type: 'string' }, check: { type: 'boolean' } } });
const MOMENTS = 16, LATE = 120000;                             // how many to choose from, and ms one move may take
const folderOf = id => path.join(ROOT, 'companions', id);
const listIn = async id => JSON.parse(await readFile(path.join(folderOf(id), 'stills.json'), 'utf8').catch(() => 'null'));

// ---------- --check ----------
async function wrongIn(id) {
  const all = await listIn(id), wanted = movesFor(id), wrong = [];
  if (!all) return ['has none'];
  const file = path.join(folderOf(id), 'stills.png'), seen = Object.values(all).filter(({ at }) => at !== null), { width, height } = existsSync(file) ? sizeOf(await readFile(file)) : { width: 0, height: 0 };
  if (width !== seen.length * WIDE || (width && height !== HIGH)) wrong.push('stills.png has another size than stills.json says');
  for (const { key } of wanted) {
    if (!all[key]) wrong.push(`${key} is missing`);
    else if (all[key].of !== stampOf(id, key)) wrong.push(`${key} is out of date`);
    else if (all[key].at === null && pickOf(id, key) !== null) wrong.push(`${key} has no picture`);
  }
  return [...wrong, ...Object.keys(all).filter(key => !wanted.some(one => one.key === key)).map(key => `${key} isn't one of its moves any more`)];
}
// (A name in the picks that nobody has any more would do nothing, and nobody would notice.)
const lostPicks = () => [...[picks.scale, picks.each].flatMap(Object.keys).filter(id => !designs[id]).map(id => `no companion is called ${id}`),
  ...Object.entries(picks.each).filter(([id]) => designs[id]).flatMap(([id, its]) => Object.keys(its).filter(key => !movesFor(id).some(one => one.key === key)).map(key => `${id} has no ${key}`)),
  ...Object.keys(picks.everybody).filter(key => !ids.some(id => movesFor(id).some(one => one.key === key))).map(key => `nobody has ${key}`)];
async function checkAll(who) {
  const wrong = [], stale = [];
  for (const id of who) for (const text of await wrongIn(id)) { wrong.push(`${id}: ${text}`); if (!stale.includes(id)) stale.push(id); }
  for (const text of lostPicks()) wrong.push(`tools/stills-picks.json: ${text}`);
  for (const text of wrong) console.log(text);
  console.log(wrong.length ? `The small pictures of the moves are out of date${stale.length ? `: run node tools/stills.mjs --only ${stale.join(',')}` : ''}` : `The small pictures of the moves are up to date (${who.length} companions).`);
  return !wrong.length;
}

// ---------- making them ----------
async function openPage(browser, base) {
  const page = await openTarget(browser.cdp);
  const ask = async code => {
    const { result, exceptionDetails: e } = await page.send('Runtime.evaluate', { expression: `window.stillsReady.then(stills => ${code})`, awaitPromise: true, returnByValue: true });
    if (e) throw new Error(e.exception?.description || e.text);
    return result.value;
  };
  const loaded = new Promise(done => page.on(method => { if (method === 'Page.loadEventFired') done(); }));
  await page.send('Page.navigate', { url: `${base}/tools/stills/film.html` });
  await loaded;
  return { ask, close: () => page.close(), said: () => page.logs.splice(0).filter(({ level }) => level === 'error').map(({ text }) => text) };
}
const inTime = (promise, what) => { let timer; return Promise.race([promise, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${what} took longer than ${LATE / 1000} s`)), LATE); })]).finally(() => clearTimeout(timer)); };
const pixelsOf = text => decodePng(Buffer.from(text, 'base64'));

async function make(page, id) {
  const { scale: fits, ...body } = await page.ask(`stills.scaleOf(${JSON.stringify(id)})`), scale = picks.scale[id] ?? fits, shown = [], list = {}, notes = [], moments = [], before = Date.now();
  for (const { key } of movesFor(id)) {
    const pick = pickOf(id, key), how = { scale, ...(pick != null && { pick }), ...(out && { moments: MOMENTS }) }, of = stampOf(id, key);
    list[key] = { at: null, of };
    if (pick === null) continue;
    const answer = await inTime(page.ask(`stills.film(${JSON.stringify(id)}, ${JSON.stringify(key)}, ${JSON.stringify(how)})`), `${id} ${key}`), said = page.said();
    if (answer.moments) moments.push({ key, times: answer.times, picture: answer.moments, at: answer.at });
    if (!answer.played || said.length) notes.push(`${id} ${key}: ${answer.reason ?? 'played'}${said.length ? `, ${said[0].slice(0, 300)}` : ''}`);
    if (!answer.png || (!answer.played && answer.reason !== 'long' && pick === undefined)) { notes.push(`${id} ${key}: no picture`); continue; }
    list[key].at = shown.length;
    shown.push(pixelsOf(answer.png));
  }
  const strip = shown.length ? beside(shown) : null, folder = out ? path.resolve(out, id) : folderOf(id), file = path.join(folder, 'stills.png');
  await mkdir(folder, { recursive: true });
  let bytes = strip ? packed(strip) : null, is = 'new';
  if (bytes && existsSync(file)) {
    const was = await readFile(file);
    is = was.equals(bytes) ? 'the same' : 'changed';
    if (is === 'changed' && sameOn(unpacked(was), unpacked(bytes))) { bytes = was; is = 'the same but for soft edges'; }
  }
  if (bytes) await writeFile(file, bytes);
  await writeFile(path.join(folder, 'stills.json'), `{\n${Object.entries(list).map(([key, one]) => `  ${JSON.stringify(key)}: ${JSON.stringify(one)}`).join(',\n')}\n}\n`);
  if (out) await writeFile(path.join(folder, 'moments.png'), packed(pixelsOf(await page.ask(`stills.sheet(${JSON.stringify(moments)})`))));
  console.log(`${id}: ${shown.length} pictures, ${bytes?.length ?? 0} bytes, ${scale} to a pixel (${body.up} high, ${body.side} to a side), ${is}, ${((Date.now() - before) / 1000).toFixed(1)} s`);
  return { notes, count: shown.length, bytes: bytes?.length ?? 0 };
}
// Whether two are the same to the eye: laid on a gray ground they differ only as compare.js lets two computers differ.
function sameOn(a, b) {
  const onGray = ({ width, height, data }) => { const all = new Uint8ClampedArray(data.length); for (let i = 0; i < data.length; i += 4) { const alpha = data[i + 3] / 255; for (let c = 0; c < 3; c++) all[i + c] = data[i + c] * alpha + 138 * (1 - alpha); all[i + 3] = 255; } return { width, height, data: all }; };
  return comparePixels(onGray(a), onGray(b)) !== 'changed';
}

const unknown = only?.split(',').filter(id => !designs[id]) ?? [];
if (unknown.length) { console.error(`Not in companions/index.json: ${unknown.join(', ')}`); process.exit(2); }
const [nth, of] = (part ?? '1/1').split('/').map(Number), who = only?.split(',') ?? ids.filter((_, i) => i % of === nth - 1);
if (check) process.exitCode = await checkAll(who) ? 0 : 1;
else {
  const server = await serve({ csp: "default-src 'self' 'unsafe-inline' data: blob:" }), browser = await launchBrowser({ more: ['--force-device-scale-factor=1'] }), notes = [], sum = { count: 0, bytes: 0 };
  try {
    let page = await openPage(browser, server.base);
    for (const id of who) {
      const made = await make(page, id).catch(async error => { await page.close(); page = await openPage(browser, server.base); return { notes: [`${id}: ${error.message}`], count: 0, bytes: 0, failed: true }; });
      notes.push(...made.notes); sum.count += made.count; sum.bytes += made.bytes;
      if (made.failed) process.exitCode = 1;
    }
  } finally { await browser.close(); server.close(); }
  for (const note of notes) console.log(note);
  console.log(`${sum.count} pictures of ${who.length} companions, ${(sum.bytes / 1000).toFixed(0)} kB`);
}
