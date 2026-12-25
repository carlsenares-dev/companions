// Who loses a line in a duel though it only got another name, and what it was doing in the frame before.   node tools/fc/lost.mjs <seconds>
import { open, run, stage } from '../soak/interrupt.mjs';
import { duelOn } from '../../engine/duel.js';
const E = await open(), t0 = Date.now(), seconds = Number(process.argv[2]), n = { duels: 0, renamed: 0, lost: 0 };
await E.loadAbilities(E.designs);
const place = p => p && `${p.ledge?.id ?? p.ledge?.kind}${p.ledge?.goesOnAs ? ' goes on as ' + p.ledge.goesOnAs.ledge.id : ''} dx ${Math.round(p.dx)} ${p.rest}${p.back ? ' back' : ''}, point ${JSON.stringify(p.ledge?.geom?.() && [Math.round(p.ledge.geom().x1), Math.round(p.ledge.geom().x2), p.ledge.geom().y])}`;
const say = o => { const D = duelOn(), f = D?.f.get(o); return `x ${Math.round(o.x)} y ${Math.round(o.y)} jump ${Math.round(o.jump)} moving ${o.moving} doing ${f?.doing} held ${!!f?.heldBy} dest [${place(o.dest)}] anchor [${place(o.anchor)}] along [${o.along?.id ?? o.along?.kind}] fall ${!!o.fall}`; };
for (let seed = 0; Date.now() - t0 < seconds * 1000 && n.lost < 12; seed++) {
  const pick = E.randomFrom(E.seedOf(`lost:${seed}`)), id = E.ids[Math.floor(pick() * E.ids.length)], other = ['clawd', 'duck'].find(q => q !== id), by = pick() < 0.5 ? 90 : -90, when = 300 + 9000 * pick();
  const before = new Map(), falls = []; let frames = 0;
  let S = null, since = null;
  S = await stage(E, [id, other], `lost:${seed}`, 0.5, (o, spot) => { if (since !== null) falls.push(`${frames - since} pictures after it, ${o.design.id}: ${before.get(o)} || lost: ${place(spot)}`); });
  const { cast } = S.rt.inspect, watch = () => { frames++; for (const o of cast) before.set(o, say(o)); return false; };
  await run(20000, () => cast.every(o => o.idle));
  S.rt.commands.startDuel(...cast.filter(o => [id, other].includes(o.design.id)));
  await run(when, watch);
  n.duels++;
  if (duelOn()) { n.renamed++; since = frames; S.rename(by); await run(30000, () => { watch(); return !duelOn() || falls.length > 0; }); }
  if (falls.length) { n.lost++; console.log(`seed ${seed}, ${id} and ${other}, ${by} at ${Math.round(when)} ms: ${falls[0]}`); }
  let gone = false; S.rt.destroy().then(() => { gone = true; }); await run(5000, () => gone);
}
console.log(JSON.stringify(n));
process.exit(0);
