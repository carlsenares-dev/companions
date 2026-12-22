import { readFileSync } from 'node:fs';
// Reads heap snapshots and compares two of them: what there is more of, and who holds what is new.
export function read(text) {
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
export function compare(A, B, most = 40) {
  const had = new Set(); for (let i = 0; i < A.count; i++) had.add(A.id(i));
  const net = (key, n) => {
    const a = group(A, () => true, i => key(A, i)), b = group(B, () => true, i => key(B, i));
    const list = [...new Set([...a.keys(), ...b.keys()])].map(k => { const p = a.get(k) || { n: 0, b: 0 }, q = b.get(k) || { n: 0, b: 0 }; return [k, q.n - p.n, q.b - p.b, q.n, q.b]; });
    for (const [k, dn, db, all, bytes] of list.sort((p, q) => q[2] - p[2]).slice(0, n)) console.log(`  ${kb(db)} kB ${String(dn).padStart(7)}   now ${kb(bytes)} kB ${String(all).padStart(7)}  ${k}`);
  };
  console.log(' by type, how much more'); net((s, i) => s.type(i), 20);
  console.log(' by what it is, how much more'); net((s, i) => s.label(i), most);
  console.log(' the same, own data only'); net((s, i) => (OWN.has(s.type(i)) ? s.label(i) : '(V8)'), most);
  const path = i => { const p = []; for (let j = i; B.parent[j] !== j && j >= 0 && p.length < 6; j = B.parent[j]) p.push(`${B.label(B.parent[j])}.${B.edge(B.via[j])}`); return p; };
  console.log(' new ones, by who holds them');
  const holders = group(B, i => !had.has(B.id(i)) && OWN.has(B.type(i)), i => (B.parent[i] < 0 ? `${B.label(i)}  <  held weakly` : [B.label(i), ...path(i)].join('  <  ')));
  for (const [k, g] of [...holders].sort((p, q) => q[1].b - p[1].b).slice(0, most)) console.log(`  ${kb(g.b)} kB ${String(g.n).padStart(7)}  ${k.slice(0, 420)}`);
}


// What the page's own data is (objects, lists, strings, functions with what they hold) and what V8 made of its code.
const OWN = new Set(['object', 'array', 'string', 'closure', 'number', 'concatenated string', 'sliced string', 'native', 'regexp', 'symbol', 'bigint']);
export function sums(s) {
  let own = 0, engine = 0, count = 0;
  for (let i = 0; i < s.count; i++) if (OWN.has(s.type(i))) { own += s.size(i); count++; } else engine += s.size(i);
  return `own data ${(own / 1048576).toFixed(2)} MB in ${count} things, V8's code, shapes and notes ${(engine / 1048576).toFixed(2)} MB`;
}
export const isOwn = (s, i) => OWN.has(s.type(i));

if (process.argv[1]?.endsWith('heap-read.mjs')) {
  const [now, before] = process.argv.slice(2).map(f => read(readFileSync(f, 'utf8')));
  console.log('  ' + sums(now));
  if (before) compare(before, now, 22);
}
