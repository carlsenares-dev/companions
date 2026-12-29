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

const KINDS = ['playercover', 'bedfight', 'bedbreaks', 'packs', 'light', 'weapon', 'dynamite', 'fireball', 'blast', 'burning', 'print', 'spilt', 'line', 'needle', 'foothold'], ours = () => [...props].filter(p => KINDS.includes(p.kind)).map(p => p.kind);
const SCREEN = { size: 4, width: 1600, height: 900, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1300, y: 500 }, { id: 'other', kind: 'edge', x1: 80, x2: 280, y: 650 }] };
const told = (D, what) => D.beds.told.some(q => q.what === what);
// Blows of the other one for all it has left.
function beats(D, q) { const S = D.support.standIn(D, q.foe.me, q.me); S.close = false; S.power = q.f.hp; S.hit = 1; S.done = true; if (q.f.hp > 0) q.f.hurt = null; }
const opened = (D, q) => { for (const b of q.cover.route(q.dir)) Object.assign(b, { there: false, since: 1 }); D.ground.changed(); };

// How far it is: what has to be done for it once they fight, and how to know that it's there.
const STAGES = {
  'on the way to its end': { when: ({ left }) => left.me.moving !== null && !left.cover },
  'as it builds': { when: ({ left, D }) => left.cover?.blocks.filter(b => b.there).length > 6 && !told(D, 'built') },
  'up on what it builds': { when: ({ left, D }) => left.cover && D.ground?.feet(left.me) > 9 * left.s && !told(D, 'built') },
  'in the fight': { fighting: true, when: () => true },
  'up in the air': { fighting: true, when: ({ left }) => left.b.air },
  'just beaten': { beaten: true, when: ({ right }) => right.state === 'out' && right.me.alpha === 1 },
  'gone': { beaten: true, when: ({ right }) => right.me.alpha === 0 && [...props].some(p => p.kind === 'light') },
  'coming up': { beaten: true, when: ({ right }) => right.me.alpha === 1 && right.forming > 0.2 },
  'at the cover': { beaten: true, again: true, when: ({ left, right }) => left.raiding && right.cover.blocks.some(b => right.cover.worn(b) > 0.2) },
  'its bed broken': { beaten: true, again: true, open: true, when: ({ D }) => told(D, 'broken') },
  'a cord burns': { beaten: true, brings: 'dynamite', when: ({ D }) => D.beds.live()?.down },
  'a fire ball on its way': { beaten: true, brings: 'fireball', when: ({ D }) => D.beds.live()?.kind === 'fireball' },
  'in a great leap': { beaten: true, brings: 'jump', when: ({ D, left }) => left.b.flung && D.ground.feet(left.me) > 20 * left.s },
  'the bottle in hand': { brings: 'speed', prepare: ({ D }) => beats(D, D.beds.sides.find(q => q.has.food).foe), when: ({ D }) => D.beds.live()?.kind === 'speed' },
  'running with a trail': { brings: 'speed', prepare: ({ D }) => beats(D, D.beds.sides.find(q => q.has.food).foe), when: ({ D }) => D.beds.sides.some(q => q.trail) },
  'jumping onto the cover': { brings: 'leap', when: ({ D }) => D.beds.live()?.by.b.flung },
  'only footprints': { brings: 'unseen', when: ({ D }) => D.beds.sides.some(q => q.me.veil) },
  'a bite': { brings: 'fruit', prepare: ({ D }) => { D.beds.sides.find(q => q.has.food).f.hp = 1; }, when: it => {
    if (it.D.beds.live()?.kind !== 'fruit') return false;
    it.bite ??= it.world.now;
    return it.world.now - it.bite > 540;
  } },
  'an arrow in flight': { brings: 'bow', when: ({ D }) => D.beds.live()?.flying },
  'a taut line': { brings: 'rod', when: ({ D }) => D.beds.live()?.caught },
  'past the lip': { brings: 'fall', window: true, when: ({ D }) => D.beds.live()?.out && D.beds.live().on.b.off },
  'standing below': { brings: 'save', window: true, when: ({ D }) => told(D, 'caught edge') },
  'climbing back': { brings: 'save', window: true, when: ({ D }) => D.beds.live()?.blocks?.length === 3 },
  // Hold it on burning wool until it catches fire, then interrupt the real flames.
  'in flames': { brings: 'fireball', most: 600, prepare: ({ world, right }) => {
    const wool = right.cover.block(0, right.cover.room, 0);
    assert.ok(wool.there && wool.of === 'wool');
    Object.assign(wool, { lit: world.now, burns: world.now + 2000, litBy: right.foe });
  }, when: ({ D, right }) => {
    if (right.fire) return right.b.on && props.has(right.fire.prop);
    D.ground.puts(right.me, D.beds.place.base.geom().x1 + right.at - 4.5 * right.s);
    Object.assign(right.b, { air: false, vx: 0, vy: 0 });
    return false;
  } },
  'won, on its bed': { lost: true, when: ({ D, left }) => D.result?.winner === left.me && left.me.jump > 7 * left.s },
  'thanks': { lost: true, when: ({ D, left }) => D.result?.winner === left.me && left.met },
  'nobody has won': { time: true, when: ({ D }) => !!D.result?.draw },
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
    const where = `${way}, ${stage}`, on = how.window || at.window || k % 2 ? 'window' : 'floor', world = await live([gardener.id, knight.id, ...(how.with ?? [])], { ...SCREEN, seed: where, options: { gatherings: 'never' } }), usual = RULES.last, rules = structuredClone(RULES);
    try {
      RULES.brings = [];
      if (at.brings) Object.assign(RULES, { brings: [at.brings], kinds: ['stone', 'wool'], answers: [0, 0, 0] });
      const pair = [gardener.id, knight.id].map(world.me);
      world.place(gardener.id, on, 550); world.place(knight.id, on, 1050); how.with?.forEach(id => world.place(id, 'other', 180));
      await world.play(200);
      world.runtime.commands.startDuel(...pair);
      let D = null;
      await world.until(() => (D ??= duelOn()) && D.beds?.sides, 9000);
      const [left, right] = D.beds.sides, it = { world, D, left, right, k };
      if (at.fighting || at.beaten || at.lost || at.time || at.brings) {
        await world.until(() => D.endAt < Infinity, 15000);
        if (at.fighting) await world.play(900);
        if (at.beaten || at.lost || at.time) await world.until(() => [left, right].every(q => q.state === 'up' && q.me.anchor && !q.b.air), 9000);
        at.prepare?.(it);
        if (at.open) opened(D, right);
        if (at.lost) right.cover.breaks(world.now);
        if (at.beaten && at.brings) left.has[at.brings === 'dynamite' ? 'dynamite' : 'fireball'] ||= 1;
        if (at.beaten || at.lost) beats(D, right);
        if (at.time) { left.f.hp = right.f.hp; RULES.last = 0; await world.until(() => D.stop, 200); RULES.last = usual; }
      }
      // (Until its bed goes it is beaten again and again.)
      await world.until(() => { if (at.again && right.state === 'up' && right.me.alpha === 1 && !told(D, 'broken')) beats(D, right); return at.when(it); }, at.most ?? 15000).catch(e => { throw new Error(`${where}: ${e.message}`); });
      // (Somebody who isn't to be seen just now can't be picked up: then the other one.)
      const who = how.held && (pair[k % 2].alpha < 0.5 || !pair[k % 2].bbox) ? pair[1 - k % 2] : pair[k % 2];
      await how.does({ ...it, who, other: pair.find(me => me !== who) });
      if (how.goes) await world.until(() => !duelOn(), 70000).catch(e => { throw new Error(`${where}: ${e.message} ${JSON.stringify([left, right].map(q => [q.state, q.f.doing, q.me.x, q.b.air, q.b.off]))}`); });
      await world.play(6000);
      await world.until(() => pair.every(me => me.idle || (how.gone && me === who)), 30000);
      await world.play(2500);
      assert.equal(duelOn(), null, where);
      assert.deepEqual(ours(), [], where);
      for (const me of pair) {
        if (how.gone && me === who) continue;
        assert.ok(!me.veil, where);
        assert.deepEqual({ alpha: me.alpha, rot: Math.round(1000 * me.rot), tint: me.tint ?? null, jump: Math.round(me.jump), sink: me.sink, stands: !!me.anchor }, { alpha: 1, rot: 0, tint: null, jump: 0, sink: 0, stands: true }, `${where}: ${me.design.id}`);
        assert.ok(me.x > 0 && me.x < world.screen.width, `${where}: ${me.design.id} at ${me.x}`);
      }
      assert.deepEqual(world.errors.map(e => String(e?.stack ?? e)), [], where);
    } finally { Object.assign(RULES, rules); await world.close(); }
  }
});

test('the whole page gone in the middle of it: no errors, and the next one begins as ever', async () => {
  for (const [stage, at] of Object.entries(STAGES).filter(([, at]) => at.beaten || at.brings && !at.fighting)) {
    const world = await live([gardener.id, knight.id], { ...SCREEN, seed: `gone:${stage}`, options: { gatherings: 'never' } }), rules = structuredClone(RULES);
    try {
      RULES.brings = [];
      if (at.brings) Object.assign(RULES, { brings: [at.brings], kinds: ['stone', 'wool'], answers: [0, 0, 0] });
      const on = at.window ? 'window' : 'floor';
      world.place(gardener.id, on, 550); world.place(knight.id, on, 1050);
      await world.play(200);
      world.runtime.commands.startDuel(world.me(gardener.id), world.me(knight.id));
      let D = null;
      await world.until(() => (D ??= duelOn()) && D.endAt < Infinity, 20000);
      const [left, right] = D.beds.sides;
      const it = { world, D, left, right };
      at.prepare?.(it);
      if (at.beaten) {
        await world.until(() => right.me.anchor && !right.b.air, 9000);
        if (at.open) opened(D, right);
        if (at.brings) left.has[at.brings === 'dynamite' ? 'dynamite' : 'fireball'] ||= 1;
        beats(D, right);
      }
      await world.until(() => { if (at.again && right.state === 'up' && right.me.alpha === 1 && !told(D, 'broken')) beats(D, right); return at.when(it); }, 15000).catch(e => { throw new Error(`${stage}: ${e.message}`); });
    } finally { Object.assign(RULES, rules); await world.close(); }
    assert.deepEqual(world.errors.map(String), [], stage);
    assert.equal(props.size, 0, stage);
    assert.equal(duelOn(), null, stage);
  }
});
