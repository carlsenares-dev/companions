// nth.mjs <from> <to>: how each row of the strips goes in another course of it, as text.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Canvas } from './soft.mjs';
const root = process.env.ROOT ?? fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, ''), [from, to] = process.argv.slice(2).map(Number);
const el = tag => (tag === 'canvas' ? new Canvas() : { style: {}, append() {}, setAttribute() {}, addEventListener() {}, classList: { add() {} }, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, right: 1600, bottom: 900, width: 1600, height: 900 }) });
globalThis.document = { createElement: el, body: el(), documentElement: el(), addEventListener() {}, querySelector: () => el(), querySelectorAll: () => [], getElementById: () => el() };
globalThis.window = globalThis; globalThis.devicePixelRatio = 1; globalThis.addEventListener ??= () => {}; globalThis.innerWidth = 1600; globalThis.innerHeight = 900; globalThis.location = new URL('http://localhost/preview/gallery.html');
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.fetch = async url => { const u = new URL(String(url), 'file://'), text = readFileSync(u.protocol === 'file:' ? fileURLToPath(u) : `${root}${u.pathname}`, 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text }; };
let code = readFileSync(`${root}/preview/gallery/sheets.js`, 'utf8');
const swap = (a, b) => { if (!code.includes(a)) throw new Error(a); code = code.replace(a, b); };
swap('for (let i = 0; i < nth; i++) Math.random();', 'for (let i = 0; i < globalThis.NTH; i++) Math.random();');
swap("if (!told('built')) throw new Error('No beds');", "if (!told('built')) throw new Error('No beds'); globalThis.TOLD(g.me.design.id, from, until, whose, ids, D.beds.told);");
swap('await tick(g);\n        D.apart(clock.now()); ', 'await tick(g);\n        D.apart(clock.now()); globalThis.EACH(D, clock.now()); ');
writeFileSync(`${root}/preview/gallery/sheets-nth.js`, code);
const { buildPreviewSheets } = await import(`${root}/preview/gallery/sheets-nth.js`);
const FROM = process.env.SHOW, r1 = v => Math.round(v * 10) / 10; let since = null, last = 0;
globalThis.EACH = (D, now) => {
  const told = D.beds?.told; if (!FROM || !told || !D.ground) return;
  if (since === null) { if (told.some(q => q.what === FROM)) since = now; else return; }
  if (now - since > 3500 || now - last < 45) return; last = now;
  const it = D.beds.sides; console.log(r1((now - since) / 1000), it.map((q, k) => { const o = it[1 - k]; return `${q.me.design.id.slice(5)} x${r1((q.me.x - (D.beds.place.base.geom().x1 + it[1].at)) / q.s)} up${r1(D.ground.feet(q.me) / q.s)} j${r1(q.me.jump / q.s)} v${Math.round(q.b.vx)},${Math.round(q.b.vy)} go${Math.round(q.b.go)} side${q.b.side} slips${q.b.slips} ${q.b.flung ? 'flung ' : ''}${q.b.air ? 'air ' : ''}${q.state} ${q.f.doing}`; }).join(' | '));
};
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
