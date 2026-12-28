// Each worker has its own engine singleton, clock, cast and scratch canvases.
import { parentPort, workerData } from 'node:worker_threads';
import { ability, recordIdle, loadAbilities } from './idle-recording.mjs';

await loadAbilities(workerData.designs);
const design = workerData.designs[workerData.id], entries = {};
// Recoloring can reveal transparent palette cells; one opaque shared skin covers those too.
const transparent = Object.values(design.body.palette || {}).some(c => /00$/i.test(c) && c.length === 9);
const skins = [...new Set(['original', ...(transparent ? ['red'] : []),
  ...Object.entries(design.skins || {}).filter(([k,v]) => k !== 'original' &&
    (v.body || v.items || v.extra || v.wear || v.opacity || Object.keys(v.colors || {}).some(k => /00$/i.test(design.body.palette?.[k] || '')))).map(([k]) => k)])];
const forms = [null, ...Object.keys(design.body.variants || {}).filter(v => workerData.forms.includes(v))];
let recordings = 0;
for (const id of design.moves?.idle || []) {
  if (ability(id)?.room) continue;       // (it says itself whether there's room: engine/idle-room.js)
  const envelope = [0,0,0];
  for (const skin of skins) for (const form of forms) for (let seed = 0; seed < 32; seed++) {
    const s = seed < 4 ? 1 : seed < 8 ? 8 : 4;
    const bounds = await recordIdle(design, id, { seed, s, skin, form, rest: seed % 2 ? 'sit' : 'stand' });
    bounds.forEach((v,i) => { envelope[i] = Math.max(envelope[i], v); });
    recordings++;
  }
  // Outward rounding and one companion pixel for sampling/rasterization; directions mirror.
  const side = Math.ceil(Math.max(envelope[1], envelope[2]))+1;
  entries[id] = { up: Math.ceil(envelope[0])+1, left: side, right: side };
}
parentPort.postMessage({ entries, recordings });
