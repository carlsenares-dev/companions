// draw.mjs <root> <ids> <out folder>: strips of the gallery, painted in plain Node.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Canvas, png } from './soft.mjs';
const [root, ids, out] = process.argv.slice(2);
const el = tag => (tag === 'canvas' ? Object.assign(new Canvas(), { mute: true }) : { style: {}, append() {}, setAttribute() {}, addEventListener() {}, classList: { add() {} }, querySelector: () => null, querySelectorAll: () => [], getBoundingClientRect: () => ({ left: 0, top: 0, right: 1600, bottom: 900, width: 1600, height: 900 }) });
globalThis.document = { createElement: el, body: el(), documentElement: el(), addEventListener() {}, querySelector: () => el(), querySelectorAll: () => [], getElementById: () => el() };
globalThis.window = globalThis; globalThis.devicePixelRatio = 1; globalThis.addEventListener ??= () => {}; globalThis.innerWidth = 1600; globalThis.innerHeight = 900; globalThis.location = new URL('http://localhost/preview/gallery.html');
globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} });
globalThis.fetch = async url => { const u = new URL(String(url), 'file://'), text = readFileSync(u.protocol === 'file:' ? fileURLToPath(u) : `${root}${u.pathname}`, 'utf8'); return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text }; };
globalThis.SAID = []; const nths = process.argv[5].split(',').map(Number); const t0 = Date.now(), { buildPreviewSheets } = await import(`${root}/preview/gallery/sheets-said.js`);
for (const id of ids.split(',')) for (const n of nths) { globalThis.NTH = n; SAID.length = 0; await buildPreviewSheets([id]); const seen = new Set(SAID); console.log(`== ${id} nth ${n}`); for (const s of seen) console.log('   ' + s); }
process.exit(0);
