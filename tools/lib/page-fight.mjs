// One fight as the page of the fights starts it (preview/fights/), to its end and without a browser: what came in it, and when.
import assert from 'node:assert/strict';
import { live, designs } from './live.mjs';
import { testDesign } from '../skin/test-design.mjs';

const { duelOn } = await import('../../engine/duel.js'), { loadAbilities } = await import('../../engine/abilities.js'), { DRAWN } = await import('../../engine/abilities/playerextras.js');
const { RULES } = await import('../../engine/abilities/playerbedfight.js');
const { DRAWN: PLAYER_DRAWN } = await import('../../engine/abilities/playerfight.js');
const choices = await import('../../preview/fights/choices.js'), direct = await import('../../preview/fights/direct.js'), screen = await import('../../preview/fights/screen.js');
const current = { ...choices, ...direct, ...screen };
// (With two made-up player skins among them.)
for (const key of ['gardener', 'keeper']) { const design = testDesign(key); designs[design.id] = design; }
await loadAbilities(designs);
export { designs };

// wanted: a choice (preview/fights/choices.js). came: { what: after how many ms }; big: every big attack of it, and whom it struck.
export async function play(wanted, { seed = '1', desk = 'wide', most = 100000, page = current, trace = false } = {}) {
  const { said, settled, write, directing, equip, place, winsFor, deskFor, DESKS, snapshotOf } = page;
  const c = settled(designs, { ...wanted, seed }, desk), usual = { ...DRAWN }, usualBeds = PLAYER_DRAWN.beds, usualRules = { ...RULES };
  const layout = deskFor ? deskFor(desk, c) : DESKS[desk], { w: width, h: height } = layout, screen = snapshotOf(layout);
  const kept = new Map([['gods.wins', winsFor(c)]]), storage = { get: key => kept.get(key) ?? null, set: (key, value) => { kept.set(key, value); } };
  const ids = [c.left, c.right, c.third].filter(Boolean);
  const world = await live(ids, { surfaces: screen.surfaces, occluders: screen.occluders, layered: true, floor: screen.floor, width, height, size: 3, storage, seed: Object.values(said(designs, c)).join(),
    options: { gatherings: 'never', initialSpots: Object.fromEntries(ids.map(id => [id, { surfaceId: 'floor', at: 0.5, rest: 'stand' }])) } });
  const saw = { c, big: [], came: {}, errors: world.errors, trace: [] };
  try {
    const { all } = world.runtime.inspect;
    place(c, all); equip(c, all);
    saw.asked = { brings: RULES.brings, kinds: RULES.kinds, ends: RULES.ends, beds: PLAYER_DRAWN.beds };
    for (let k = 0; k < 14; k++) await world.frame();
    const direct = directing(c, all, world.runtime.commands.run), from = world.now, note = what => { saw.came[what] ??= world.now - from; };
    world.runtime.commands.startDuel(all[c.left], all[c.right]);
    let D = null, last = null, lastFrame = null;
    while (!D || duelOn() || ids.some(id => !all[id].idle)) {
      assert.ok(world.now - from < most, `it ends: ${write(designs, c)}`);
      await world.frame();
      direct(world.now);
      D ??= duelOn();
      if (!D) continue;
      if (D.beds?.sides && !saw.beds) {
        saw.beds = { on: D.beds.place.base.id, told: D.beds.told, sides: D.beds.sides };
      }
      if (trace) {
        const doing = JSON.stringify([...D.f.values()].map(f => [f.doing, f.hp, f.attack?.id, f.me.x, f.me.y]));
        if (doing !== lastFrame) { saw.trace.push([world.now - from, doing]); lastFrame = doing; }
      }
      const U = D.ultra;
      if (U && U !== last) { last = U; saw.big.push({ U, by: U.by.design.id, with: U.friend?.design.id ?? null, name: D.f.get(U.by).ultra }); note('big'); }
      if (D.help) { saw.helper = D.help.me.design.id; note('help'); if (D.help.hit) saw.helped = true; }
      for (const [me, f] of D.f) {
        if (f.attack?.connected) note(`${me.design.id} ${f.attack.id}`);
        if (f.kit?.extra?.used) note(`${me.design.id} uses ${f.kit.extra.id}`);
      }
    }
    for (const one of saw.big) one.struck = [...one.U.struck].map(me => me.design.id);
    if (saw.beds) {
      saw.beds.kinds = saw.beds.sides.map(q => q.cover?.kind);
      delete saw.beds.sides;
    }
    return Object.assign(saw, { result: D.result, winner: D.result?.winner?.design.id ?? null, gods: kept.get('gods.wins'), ms: world.now - from });
  } finally {
    try { await world.close(); } finally {
      Object.assign(DRAWN, usual);
      PLAYER_DRAWN.beds = usualBeds;
      Object.assign(RULES, usualRules);
    }
  }
}
