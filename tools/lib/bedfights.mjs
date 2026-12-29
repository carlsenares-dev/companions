// A duel of two player skins with their beds (engine/abilities/playerbedfight.js) in the real runtime, for tests that look at one thing in it: other rules for
// it, somebody beaten or put somewhere, and what each of the two may do.
import assert from 'node:assert/strict';
import { live, designs } from './live.mjs';
import { testDesign } from '../skin/test-design.mjs';

export const { duelOn } = await import('../../engine/duel.js'), { props } = await import('../../engine/stage.js');
const { loadAbilities } = await import('../../engine/abilities.js'), { DRAWN } = await import('../../engine/abilities/playerfight.js');
export const { RULES } = await import('../../engine/abilities/playerbedfight.js');
export const skins = ['gardener', 'keeper', 'courier', 'soot', 'reefling', 'knight'].map(testDesign);
for (const design of skins) designs[design.id] = design;
await loadAbilities(designs);
DRAWN.beds = true;

export const FLOOR = { surfaces: [], size: 4, width: 1600, height: 900 }, WINDOW = { ...FLOOR, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1300, y: 500 }] };
const KINDS = ['playercover', 'bedfight', 'bedbreaks', 'packs', 'light', 'weapon', 'dynamite', 'fireball', 'blast', 'burning', 'print', 'spilt', 'line', 'needle', 'foothold'];
export const ours = () => [...props].filter(p => KINDS.includes(p.kind)).map(p => p.kind);
export const all = (D, what) => D.beds.told.filter(q => q.what === what);

// Two of them on a screen that fight, with other rules for this one: then({ world, D, left, right }), from the end of the bow on.
export async function fight(seed, rules, then, { screen = FLOOR, on = 'floor', ids = [skins[0].id, skins[1].id] } = {}) {
  const usual = structuredClone(RULES);
  Object.assign(RULES, rules);
  const world = await live(ids, { ...screen, seed: `fire:${seed}`, options: { gatherings: 'never' } });
  try {
    ids.forEach((id, i) => world.place(id, on, [500, 1000][i]));
    await world.play(200);
    world.runtime.commands.startDuel(...ids.map(world.me));
    let D = null;
    await world.until(() => (D ??= duelOn()) && D.beds?.sides && D.endAt < Infinity, 20000);
    const [left, right] = D.beds.sides;
    await then({ world, D, left, right });
    assert.deepEqual(world.errors.map(e => String(e?.stack ?? e)), [], seed);
  } finally { Object.assign(RULES, usual); await world.close(); }
}
export const ready = ({ world, left, right }) => world.until(() => [left, right].every(q => q.state === 'up' && q.me.anchor && !q.b.air && q.me.alpha === 1), 9000);
// All of it over, and both have something else to do.
export const over = async ({ world, left, right }) => { await world.until(() => !duelOn(), 80000); await world.until(() => [left, right].every(q => q.me.idle), 20000); await world.play(2500); };
// Blows of the other one for all it has left: that one goes for its bed then, if that stands.
export function beats(D, q) { const S = D.support.standIn(D, q.foe.me, q.me); S.close = false; S.power = q.f.hp; S.hit = 1; S.done = true; if (q.f.hp > 0) q.f.hurt = null; }
export const bedAt = (D, q) => D.beds.place.base.geom().x1 + q.at;
// Held at a place: so many of its pixels from the middle of `of`'s bed toward the other one.
export const heldAt = (D, of, q, far) => { D.ground.puts(q.me, bedAt(D, of) + of.dir * far * of.s); Object.assign(q.b, { vx: 0, vy: 0, air: false, stun: 0 }); };
// From now on q does nothing of its own but these moves (names in playerbedmoves.js, playerbeddynamite.js, playerbedfire.js), and what can't wait.
const ALWAYS = ['is thrown', 'holds its breath', 'hops out of it', 'does something about the ball', 'is in flames', 'gets out of there'];
export function only(D, q, ...names) {
  for (const row of D.beds.moves.ROWS) {
    const [name, likes] = row;
    row[1] = (who, k) => (who !== q || names.includes(name) || ALWAYS.includes(name) ? likes(who, k) : name === 'dances' ? 0.001 : 0);
  }
}
export const move = (D, name) => D.beds.moves.ROWS.find(row => row[0] === name);
