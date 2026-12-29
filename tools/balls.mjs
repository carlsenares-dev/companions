// balls.mjs <root> <from> <n>: each fire ball at somebody: how far off, what it wanted to do about it, what became of it; and who is up high once it is decided
let [root, from, n] = process.argv.slice(2);
if (root === 'here') root = new URL('..', import.meta.url).pathname.replace(/\/$/, '');
const L = await import(`${root}/tools/lib/bedfights.mjs`), { bedFight } = await import(`${root}/tools/fights/beds.mjs`), { live } = await import(`${root}/tools/lib/live.mjs`), { overlap } = await import(`${root}/tools/fights/squares.mjs`), { DRAWN } = await import(`${root}/engine/abilities/playerfight.js`);
DRAWN.beds = true;
const ids = L.skins.map(s => s.id), rows = {}, r1 = v => Math.round(v * 10) / 10;
for (let k = +from; k < +from + +n; k++) {
  const pair = [ids[(k >> 1) % 6], ids[((k >> 1) + 1 + Math.floor((k >> 1) / 6) % 5) % 6]], [a, b] = k % 2 ? [...pair].reverse() : pair; let was = null, high = 0, note = '';
  const r = await bedFight({ live, duelOn: L.duelOn, props: L.props, overlap }, a, b, k, { each({ D, t }) {
    const it = D?.beds?.live?.(), ball = it?.kind === 'fireball' ? it : null;
    if (ball && ball !== was?.it) { const o = ball.to; was = { it: ball, how: ball.how, back: false, far: Math.abs(ball.prop.x - o.me.x) / 9 / o.s, ms: Math.round(1000 * Math.abs(ball.prop.x - o.me.x) / Math.abs(ball.vx || 1)), up: o.state, air: 0, told: D.beds.told.length, doing: o.f.doing }; }
    if (was && !was.at && was.it.told) { const o = was.it.to; was.at = `${o.f.doing}${o.b.air ? ' air' : ''}${o.cutting ? ' cutting' : ''}`; }
    if (was && !ball) { const w = D.beds.told.slice(was.told).filter(q => ['hit by the ball', 'over the ball', 'knocked back', 'ball at a cover'].includes(q.what)).map(q => q.what)[0] ?? 'nothing'; const key = `${was.how} > ${w} ${was.ms < 230 ? 'near' : was.ms < 400 ? 'mid' : 'far'}`; rows[key] = (rows[key] ?? 0) + 1; if (was.how === 'back') console.log(k, r1(t / 1000), 'back', was.ms, was.doing, '>', was.at ?? '-', '>', w); was = null; }
    if (D?.beds?.sides && (D.decided || D.result)) for (const q of D.beds.sides) { const up = (D.beds.place.base.geom().y - q.me.y + q.me.jump) / q.s; if (q.me.alpha === 1 && up > high) { high = up; note = `${q.me.design.id} ${q.state} ${q.f.doing} flung${q.b.flung}`; } }
  } });
  if (high > 50) console.log('HIGH', k, a, b, Math.round(high), note, r.told.slice(-6).map(q => `${r1(q.t / 1000)} ${q.what}${q.how ? '=' + q.how : ''}`).join(', '));
}
console.log(rows);
process.exit(0);
