// Two player skins with their beds (engine/abilities/playerbedfight.js), cut short: at every stage of it, in every way it can end. Nothing of it is
// left then, and both stand where they can stand, in one piece and in their own colors.
//   node --test tools/skins-bedfight-ends.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';

const { duelOn } = await import('../engine/duel.js'), { loadAbilities } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js');
const { DRAWN } = await import('../engine/abilities/playerfight.js'), { RULES } = await import('../engine/abilities/playerbedfight.js');
const { wait, animate } = await import('../engine/core.js');
const [gardener, knight] = ['gardener', 'knight'].map(testDesign);
for (const design of [gardener, knight]) designs[design.id] = design;
await loadAbilities(designs);
DRAWN.beds = true;

const KINDS = ['playerbed', 'playerwall', 'bedfight', 'wreck', 'weapon', 'seat'], ours = () => [...props].filter(p => KINDS.includes(p.kind)).map(p => p.kind);
const SCREEN = { size: 4, width: 1600, height: 900, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1300, y: 500 }, { id: 'other', kind: 'edge', x1: 80, x2: 280, y: 650 }] };
const told = (D, what) => D.beds.told.some(q => q.what === what);
// A blow that would beat it, as an attack of the other one gives it.
function blow(D, me) { const f = D.f.get(me), S = { power: f.hp, freeze() {}, die() {}, mode: 'on' }; if (!D.saves(me, S)) return; f.hp -= S.power; if (f.act) f.act.cut = true; }
const beats = () => [...props].some(p => p.kind === 'weapon');

// How far it is: what has to be done for it once they fight, how to know that it's there, and what the parcel does.
const STAGES = {
  'on the way to its end': { when: ({ left }) => left.me.moving !== null && !left.bed },
  'as it puts it all down': { when: ({ left, D }) => left.wall?.blocks.some(b => b.there) && !told(D, 'built') },
  'in the fight': { fighting: true, when: () => true },
  'thrown up': { beaten: true, when: ({ right }) => right.state === 'out' && right.me.jump > 8 * right.s },
  'gone': { beaten: true, when: ({ right }) => right.me.alpha === 0 && !!right.light },
  'under its blanket': { beaten: true, when: ({ right }) => right.bed.under[0]?.k > 0.5 },
  'out of bed': { beaten: true, when: ({ right }) => right.leaps && right.me.jump > 0 },
  'at the wall': { beaten: true, parcel: 0, when: () => beats() },
  'a parcel burning': { beaten: true, parcel: 1, when: it => told(it.D, 'parcel') && it.world.now - (it.lit ??= it.world.now) > 700 && !told(it.D, 'burst') },
  'thrown back': { beaten: true, parcel: 1, when: ({ D, left }) => told(D, 'burst') && left.me.jump > 0 },
  'its bed broken': { beaten: true, open: true, parcel: 0, when: ({ D }) => told(D, 'broken') },
  'won, on its bed': { lost: true, when: ({ D, left }) => D.result?.winner === left.me && left.me.jump > 5 * left.s },
  'nobody has won': { time: true, when: ({ D, left }) => D.result && left.sat },
};
const another = async g => { await animate(300, g, t => { g.me.jump = 10 * t; }); g.me.jump = 0; await wait(300, g); };
const again = async (world, D, a, b) => { world.runtime.commands.startDuel(a, b); await world.until(() => duelOn() && duelOn() !== D, 9000); };
async function shows(world, who, key, other) {
  let answer = null;
  world.runtime.showMe.play(who.design.id, key, other && { with: other.design.id }).then(a => { answer = a; });
  await world.until(() => answer, 90000);
  assert.deepEqual(answer, { played: true, reason: null }, `${key}: ${JSON.stringify(answer)}`);
}
// What happens then. on: only on the window.
const WAYS = {
  'picked up': { does: async ({ world, who }) => { const down = world.pickUp(who.design.id); await world.play(500); down(); }, held: true },
  'let go somewhere else at once': { does: async ({ world, who }) => {
    const at = { x: who.x < 800 ? 1480 : 120, y: 380 };
    world.runtime.commands.drop(who.design.id, at);
    for (let k = 0; k < 12; k++) { await world.play(16); assert.ok(Math.abs(who.x - at.x) < 30, `it is at ${who.x} and was let go at ${at.x}`); }
  }, held: true },
  'something else to do': { does: ({ world, who }) => { world.runtime.commands.run(who, another); } },
  'sent off': { does: ({ world, who }) => { world.runtime.commands.remove(who.design.id); }, gone: true },
  'its window closed': { window: true, does: ({ world }) => { world.screen.surfaces.shift(); } },
  'its window narrower': { window: true, does: ({ world, k }) => { const w = world.screen.surfaces[0]; if (k % 2) w.x1 += 420; else w.x2 -= 420; } },
  'its window right under the top': { window: true, does: ({ world }) => { world.screen.surfaces[0].y = 90; } },
  'its window somewhere else': { window: true, does: ({ world }) => { const w = world.screen.surfaces[0]; w.x1 += 90; w.x2 += 90; w.y += 70; }, goes: true },
  'a smaller screen': { does: ({ world }) => { Object.assign(world.screen, { width: 700, height: 600 }); world.screen.surfaces = world.screen.surfaces.map(w => ({ ...w, x1: w.x1 / 2.3, x2: w.x2 / 2.3, y: w.y / 1.6 })); } },
  'somebody comes': { with: ['bit'], does: ({ world, D }) => { const { base } = D.beds.place, q = base.geom(); if (q) world.place('bit', base.id, q.x1 + D.beds.place.from + 200); }, goes: true },
  'a click on it': { does: ({ world, who }) => { world.runtime.commands.activate(who.design.id); }, held: true },
  'sent off and back at once': { does: ({ world, who, k }) => { const { commands } = world.runtime; commands.remove(who.design.id); assert.ok(commands.enter(who.design.id, { side: k % 2 ? 'left' : 'right' })); } },
  'less motion': { does: ({ world }) => { world.runtime.setOptions({ reducedMotion: true }); }, goes: true },
  'another duel': { does: ({ world, D, who, other }) => again(world, D, who, other), goes: true },
  'a duel with somebody else': { with: ['bit'], does: ({ world, D, who }) => again(world, D, who, world.me('bit')), goes: true },
  'a Show me of it': { does: ({ world, who, other }) => shows(world, who, 'fight.beds', other) },
  'a Show me of something else': { does: ({ world, who }) => shows(world, who, world.runtime.showMe.list(who.design.id).find(({ key }) => key.startsWith('dance.')).key) },
  'nothing drawn for a minute': { does: ({ world }) => { world.pass(60000); }, goes: true },
};

for (const [way, how] of Object.entries(WAYS)) test(`${way}: at every stage nothing is left of it, and both are in one piece`, async () => {
  for (const [k, [stage, at]] of Object.entries(STAGES).entries()) {
    const where = `${way}, ${stage}`, on = how.window || k % 2 ? 'window' : 'floor', world = await live([gardener.id, knight.id, ...(how.with ?? [])], { ...SCREEN, seed: where, options: { gatherings: 'never' } }), usual = { ...RULES };
    try {
      Object.assign(RULES, { parcel: at.parcel ?? RULES.parcel, raids: [60000, 60000, 0], coup: 1, hurry: 60000 });
      const pair = [gardener.id, knight.id].map(world.me);
      world.place(gardener.id, on, 550); world.place(knight.id, on, 1050); how.with?.forEach(id => world.place(id, 'other', 180));
      await world.play(200);
      world.runtime.commands.startDuel(...pair);
      let D = null;
      await world.until(() => (D ??= duelOn()) && D.beds?.sides, 9000);
      const [left, right] = D.beds.sides, it = { world, D, left, right, k };
      if (at.fighting || at.beaten || at.lost || at.time) {
        await world.until(() => D.endAt < Infinity, 15000);
        if (at.fighting) await world.play(900);
        if (at.open) { right.wall.breaks(); right.cracked = true; }
        if (at.beaten) { await world.until(() => right.me.anchor && !right.f.heldBy && right.state === 'up', 9000); blow(D, right.me); }
        if (at.lost) { right.bed.breaks(); right.f.hp = 0; D.decided = world.now; }
        if (at.time) { left.f.hp = right.f.hp; D.endAt = world.now; }
      }
      await world.until(() => at.when(it), 15000);
      // (Somebody who isn't to be seen just now can't be picked up: then the other one.)
      const who = how.held && pair[k % 2].alpha < 0.5 ? pair[1 - k % 2] : pair[k % 2];
      await how.does({ ...it, who, other: pair.find(me => me !== who) });
      if (how.goes) await world.until(() => !duelOn(), 60000);
      await world.play(6000);
      await world.until(() => pair.every(me => me.idle || (how.gone && me === who)), 30000);
      await world.play(2500);
      assert.equal(duelOn(), null, where);
      assert.deepEqual(ours(), [], where);
      for (const me of pair) {
        if (how.gone && me === who) continue;
        assert.deepEqual({ alpha: me.alpha, rot: Math.round(1000 * me.rot), tint: me.tint ?? null, jump: Math.round(me.jump), sink: me.sink, stands: !!me.anchor }, { alpha: 1, rot: 0, tint: null, jump: 0, sink: 0, stands: true }, `${where}: ${me.design.id}`);
        assert.ok(me.x > 0 && me.x < world.screen.width, `${where}: ${me.design.id} at ${me.x}`);
      }
      assert.deepEqual(world.errors.map(e => String(e?.stack ?? e)), [], where);
    } finally { Object.assign(RULES, usual); await world.close(); }
  }
});

test('the whole page gone in the middle of it: no errors, and the next one begins as ever', async () => {
  for (const [stage, at] of Object.entries(STAGES).filter(([, at]) => at.beaten)) {
    const world = await live([gardener.id, knight.id], { ...SCREEN, seed: `gone:${stage}`, options: { gatherings: 'never' } }), usual = { ...RULES };
    try {
      Object.assign(RULES, { parcel: at.parcel ?? RULES.parcel, raids: [60000, 60000, 0], coup: 1, hurry: 60000 });
      world.place(gardener.id, 'floor', 550); world.place(knight.id, 'floor', 1050);
      await world.play(200);
      world.runtime.commands.startDuel(world.me(gardener.id), world.me(knight.id));
      let D = null;
      await world.until(() => (D ??= duelOn()) && D.endAt < Infinity, 20000);
      const [left, right] = D.beds.sides;
      if (at.open) { right.wall.breaks(); right.cracked = true; }
      await world.until(() => right.me.anchor && !right.f.heldBy, 9000);
      blow(D, right.me);
      const it = { world, D, left, right };
      await world.until(() => at.when(it), 15000);
    } finally { Object.assign(RULES, usual); await world.close(); }
    assert.deepEqual(world.errors.map(String), [], stage);
    assert.equal(props.size, 0, stage);
    assert.equal(duelOn(), null, stage);
  }
});
