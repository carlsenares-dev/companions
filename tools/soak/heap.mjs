// What the page of a crowd keeps in memory, and what is new in it from one moment to the next: heap snapshots after so
// many seconds of the companions' time, compared by what the objects are and by who holds them.
//   node tools/soak/heap.mjs [--steps 5] [--at 3600,10800,21600] [--seed 1] [--most 40]
import path from 'node:path';
import { readFile } from 'node:fs/promises';
import { ROOT, serve, launchBrowser, openTarget } from '../../web/test/harness.mjs';
import { mix } from './crowd.mjs';
import { parseArgs } from 'node:util';

const { values: o } = parseArgs({ options: { steps: { type: 'string', default: '5' }, at: { type: 'string', default: '3600,10800,21600' }, seed: { type: 'string', default: '1' }, most: { type: 'string', default: '40' } } });
const FPS = 30, most = Number(o.most), marks = o.at.split(',').map(Number);

function read(text) {
  const s = JSON.parse(text), m = s.snapshot.meta, nf = m.node_fields.length, ef = m.edge_fields.length, N = s.nodes, E = s.edges, S = s.strings;
  const nt = m.node_types[0], et = m.edge_types[0], at = k => m.node_fields.indexOf(k), oT = at('type'), oN = at('name'), oI = at('id'), oS = at('self_size'), oE = at('edge_count');
  const count = N.length / nf, first = new Uint32Array(count + 1);
  for (let i = 0, e = 0; i <= count; i++) { first[i] = e; if (i < count) e += N[i * nf + oE]; }
  const parent = new Int32Array(count).fill(-1), via = new Int32Array(count), queue = new Uint32Array(count);
  let head = 0, tail = 1; parent[0] = 0;
  while (head < tail) {
    const i = queue[head++];
    for (let k = first[i]; k < first[i + 1]; k++) {
      const ty = et[E[k * ef]], to = E[k * ef + 2] / nf;
      if (ty === 'weak' || ty === 'shortcut' || parent[to] >= 0) continue;
      parent[to] = i; via[to] = k; queue[tail++] = to;
    }
  }
  const type = i => nt[N[i * nf + oT]], name = i => S[N[i * nf + oN]].slice(0, 60).replace(/\s+/g, ' '), id = i => N[i * nf + oI], size = i => N[i * nf + oS];
  const edge = k => (/element|hidden/.test(et[E[k * ef]]) ? '[]' : String(S[E[k * ef + 1]]).slice(0, 40));
  const label = i => { const t = type(i); return /string/.test(t) ? `(${t})` : t === 'number' ? '(number)' : t === 'closure' ? `fn ${name(i)}` : /object|native|synthetic/.test(t) && t !== 'object shape' ? name(i) : `(${t}) ${name(i)}`; };
  return { count, type, name, id, size, parent, via, edge, label };
}
function group(s, keep, key) {
  const m = new Map();
  for (let i = 0; i < s.count; i++) if (keep(i)) { const k = key(i), g = m.get(k) || { n: 0, b: 0 }; g.n++; g.b += s.size(i); m.set(k, g); }
  return m;
}
const kb = b => (b / 1024).toFixed(1).padStart(9);
function compare(A, B) {
  const had = new Set(); for (let i = 0; i < A.count; i++) had.add(A.id(i));
  const net = (key, n) => {
    const a = group(A, () => true, i => key(A, i)), b = group(B, () => true, i => key(B, i));
    const list = [...new Set([...a.keys(), ...b.keys()])].map(k => { const p = a.get(k) || { n: 0, b: 0 }, q = b.get(k) || { n: 0, b: 0 }; return [k, q.n - p.n, q.b - p.b, q.n, q.b]; });
    for (const [k, dn, db, all, bytes] of list.sort((p, q) => q[2] - p[2]).slice(0, n)) console.log(`  ${kb(db)} kB ${String(dn).padStart(7)}   now ${kb(bytes)} kB ${String(all).padStart(7)}  ${k}`);
  };
  console.log(' by type, how much more'); net((s, i) => s.type(i), 20);
  console.log(' by what it is, how much more'); net((s, i) => s.label(i), most);
  const path = i => { const p = []; for (let j = i; B.parent[j] !== j && j >= 0 && p.length < 6; j = B.parent[j]) p.push(`${B.label(B.parent[j])}.${B.edge(B.via[j])}`); return p; };
  console.log(' new ones, by who holds them');
  const holders = group(B, i => !had.has(B.id(i)), i => (B.parent[i] < 0 ? `${B.label(i)}  <  held weakly` : [B.label(i), ...path(i)].join('  <  ')));
  for (const [k, g] of [...holders].sort((p, q) => q[1].b - p[1].b).slice(0, most)) console.log(`  ${kb(g.b)} kB ${String(g.n).padStart(7)}  ${k.slice(0, 420)}`);
}

const ids = mix(JSON.parse(await readFile(path.join(ROOT, 'companions/index.json'), 'utf8')), Number(o.steps));
const server = await serve({ csp: "default-src 'self'; style-src 'self' 'unsafe-inline'" });
let browser;
try {
  browser = await launchBrowser({ more: ['--lang=en-US'] });
  const { send, on, logs } = await openTarget(browser.cdp);
  const ask = async expression => { const r = await send('Runtime.evaluate', { expression: `(async () => { ${expression} })()`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  let chunks = []; on((method, p) => { if (method === 'HeapProfiler.addHeapSnapshotChunk') chunks.push(p.chunk); });
  await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false });
  const loaded = new Promise(done => { on(method => { if (method === 'Page.loadEventFired') done(); }); });
  await send('Page.navigate', { url: `${server.base}/tools/soak/crowd.html` }); await loaded;
  await ask(`const { crowd } = await import('/tools/soak/crowd-page.js'); window.__crowd = await crowd(${JSON.stringify({ ids, seed: Number(o.seed) })});`);
  console.log(ids.join(', '));
  let before = null, at = 0;
  for (const mark of marks) {
    while (at < mark) { const s = Math.min(600, mark - at); await ask(`await __crowd.play(${Math.round(s * FPS)});`); at += s; }
    await send('HeapProfiler.collectGarbage');
    const { usedSize, backingStorageSize = 0, embedderHeapUsedSize = 0 } = await send('Runtime.getHeapUsage');
    console.log(`\n== after ${mark} s of their time: ${((usedSize + backingStorageSize) / 1048576).toFixed(2)} MB (the browser's own objects ${(embedderHeapUsedSize / 1048576).toFixed(2)})`);
    chunks = []; await send('HeapProfiler.takeHeapSnapshot', { reportProgress: false });
    const now = read(chunks.join('')); chunks = [];
    if (before) compare(before, now);
    before = now;
  }
  for (const { level, text } of logs) if (level === 'error') console.log(`ERROR ${text}`);
} finally { await browser?.close(); server.close(); }
