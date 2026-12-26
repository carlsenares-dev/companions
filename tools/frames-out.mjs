// node frames.mjs <tree> <part of a label>: a number for everything painted, of ultras by themselves and of some whole duels.
import { createHash } from 'node:crypto';
const root = process.cwd(), part = process.argv[3] ?? '';
const { live, designs } = await import(`${root}/tools/lib/live.mjs`);
const { loadAbilities } = await import(`${root}/engine/abilities.js`);
const { duelOn } = await import(`${root}/engine/duel.js`);
const { ultraOnce } = await import(`${root}/engine/fights.js`);
await loadAbilities(designs);
const P = document.createElement('canvas').getContext('2d').constructor.prototype;
let h = null, n = 0;
for (const name of ['fillRect', 'drawImage', 'rotate', 'translate', 'putImageData', 'scale']) {
  const was = P[name];
  P[name] = function (...a) { if (h) { n++; h.update(name + this.globalAlpha.toFixed(4) + this.fillColor + a.map(v => (typeof v === 'number' ? v.toFixed(3) : '')).join()); } return was.apply(this, a); };
}
async function one(label, ids, places, run, opts = {}) {
  if (!new RegExp(part).test(label)) return;
  const from = Date.now();
  const w = await live(ids, { size: 4, seed: label, options: { gatherings: 'never' }, ...opts });
  h = createHash('sha1'); n = 0;
  try {
    ids.forEach((id, i) => w.place(id, places[i][0], places[i][1]));
    await w.play(200);
    const t = await run(w);
    console.log(label, h.digest('hex').slice(0, 12), n, t, w.errors.length); console.error(label, Date.now() - from, 'ms');
  } catch (e) { console.log(label, 'FAILED', e.message); } finally { h = null; await w.close(); }
}
for (const god of ['ares', 'zeus', 'poseidon', 'clawd']) for (const [k, places] of [[['floor', 500], ['floor', 1000]], [['floor', 1100], ['window', 400]]].entries())
  await one(`ultra-${god}-${k}`, [god, 'bit'], places, async w => {
    let over = false;
    w.runtime.commands.runPair(w.me(god), w.me('bit'), async (a, b) => { try { await ultraOnce(a, b); } finally { over = true; } });
    const t = await w.until(() => over, 60000); await w.play(500); return t;
  });
for (const [a, b] of [['ares', 'bit'], ['zeus', 'clawd'].reverse().slice(0, 1).concat('duck'), ['poseidon', 'cat'], ['bit', 'chrome']])
  await one(`duel-${a}-${b}`, [a, b], [['floor', 500], ['floor', 900]], async w => {
    w.runtime.commands.startDuel(w.me(a), w.me(b));
    await w.until(() => duelOn()); const t = await w.until(() => !duelOn(), 90000); return t;
  });
process.exit(0);
