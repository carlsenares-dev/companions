// trace.mjs <root> <a> <b> <seed> <on> <from s> <to s> [every ms]
const here = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
let [root, a, b, seed, on, from, to, every = 150] = process.argv.slice(2);
if (root === 'here') root = here;
const L = await import(`${root}/tools/lib/bedfights.mjs`), { bedFight } = await import(`${root}/tools/fights/beds.mjs`), { live } = await import(`${root}/tools/lib/live.mjs`), { DRAWN } = await import(`${root}/engine/abilities/playerfight.js`);
const { overlap } = await import(`${root}/tools/fights/squares.mjs`), r1 = v => Math.round(v * 10) / 10;
DRAWN.beds = true; let last = 0, n = 0;
await bedFight({ live, duelOn: L.duelOn, props: L.props, overlap }, a, b, +seed, { on, each({ D, t }) {
  if (!D?.beds?.sides || t < from * 1000 || t > to * 1000) return;
  for (; n < D.beds.told.length; n++) { const q = D.beds.told[n]; if (q.t > from * 1000 - 1500) console.log(`      * ${r1(q.t / 1000)} ${q.who?.slice(5) ?? ''} ${q.what} ${JSON.stringify({ ...q, t: undefined, who: undefined, what: undefined })}`); }
  if (t - last < every) return; last = t;
  console.log(r1(t / 1000), D.beds.sides.map(q => `${q.me.design.id.slice(5)} x${r1((q.me.x - L.bedAt(D, q)) * q.dir / 9 / q.s)} up${r1(D.ground.feet(q.me) / 9 / q.s)}${q.b.air ? 'a' : ''} hp${q.f.hp} ${q.state} ${q.f.doing} go${Math.round(q.b.go)} next${Math.round(Math.max(0, q.next - q.me.now || 0))}`).join(' | '), D.beds.war() ? `war ${D.beds.war().by.me.design.id.slice(5)} c${D.beds.war().c}` : '', D.beds.live()?.kind ?? '');
} });
process.exit(0);
