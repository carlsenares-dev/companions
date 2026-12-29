// nth.mjs <from> <to>: how each row of the strips goes in another course of it, as text.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Canvas } from './soft.mjs';
const root = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), [from, to] = process.argv.slice(2).map(Number);
const el = tag => (tag === 'canvas' ? new Canvas() : { style: {}, append() {}, setAttribute() {}, addEventListener() {}, classList: { add() {} }, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, right: 1600, bottom: 900, width: 1600, height: 900 }) });
globalThis.document = { createElement: el, body: el(), documentElement: el(), addEventListener() {}, querySelector: () => el(), querySelectorAll: () => [], getElementById: () => el() };
globalThis.window = globalThis; globalThis.devicePixelRatio = 1; globalThis.addEventListener ??= () => {}; globalThis.innerWidth = 1600; globalThis.innerHeight = 900; globalThis.location = new URL('http://localhost/preview/gallery.html');
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.fetch = async url => { const u = new URL(String(url), 'file://'), text = readFileSync(u.protocol === 'file:' ? fileURLToPath(u) : `${root}${u.pathname}`, 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text }; };
let code = readFileSync(`${root}/preview/gallery/sheets.js`, 'utf8');
const swap = (a, b) => { if (!code.includes(a)) throw new Error(a); code = code.replace(a, b); };
swap('for (let i = 0; i < nth; i++) Math.random();', 'for (let i = 0; i < globalThis.NTH; i++) Math.random();');
swap("if (!told('built')) throw new Error('No beds');", "if (!told('built')) throw new Error('No beds'); globalThis.TOLD(g.me.design.id, from, until, whose, ids, D.beds.told);");
writeFileSync(`${root}/preview/gallery/sheets-nth.js`, code);
const { buildPreviewSheets } = await import('../preview/gallery/sheets-nth.js');
for (const id of process.argv[4]?.split(',') ?? ['player-beds', 'player-beds-built', 'player-beds-back', 'player-beds-hard', 'player-beds-broken', 'player-beds-end', 'player-beds-dynamite', 'player-beds-fire', 'player-beds-leap']) for (let n = from; n <= to; n++) {
  globalThis.NTH = n;
  let row = 0;
  globalThis.TOLD = (me, begins, until, whose, ids, told) => {
    const t0 = begins && begins !== 'ready' ? told.find(q => q.what === begins)?.t ?? 0 : told.findLast(q => q.what === 'built')?.t ?? 0, quiet = told.reduce((most, q, i) => Math.max(most, i && q.t > t0 ? q.t - Math.max(t0, told[i - 1].t) : 0), 0);
    console.log(`@nth ${id} row ${++row} nth ${n}: ${((told.at(-1).t - t0) / 1000).toFixed(1)} s, quiet ${(quiet / 1000).toFixed(1)}: ${told.filter(q => q.t >= t0).map(q => `${((q.t - t0) / 1000).toFixed(1)}${q.who === ids[0] ? 'L' : q.who ? 'R' : ''} ${q.what}${q.how && q.what === 'ends' ? `=${q.how}` : ''}${q.on === undefined ? '' : q.on ? '=on' : '=off'}`).join(',')}`);
  };
  try { await buildPreviewSheets([id]); } catch (e) { console.log(`@nth ${id} nth ${n}: ${e.message}`); }
}
process.exit(0);
