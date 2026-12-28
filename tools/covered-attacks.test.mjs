// Big attacks in front of the windows (engine/cover.js, bigAttack in engine/duel.js): where a host's windows lie over each other, whoever one
// in a duel is about is in front of all of them from then on until the duel is over, and goes back behind one only once clear of it. A host can say no.
//   node --test tools/covered-attacks.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import { live, designs } from './lib/live.mjs';

const { bigAttack, duelOn } = await import('../engine/duel.js');
const { loadAbilities } = await import('../engine/abilities.js');
const { boxesLeft, coveredAt, cutOff, overWindows, thingBehind, unseen } = await import('../engine/cover.js');
const { props } = await import('../engine/stage.js');
await loadAbilities(designs);

// A window to fight on, and one that comes over the right half of it.
const OWN = { id: 'own', z: 1, l: 60, t: 600, r: 1540, b: 860 }, COVER = { id: 'cover', z: 2, l: 850, t: 100, r: 1300, b: 800 };
const FLOOR = { x1: 0, x2: 1600, y: 890, z: 90 }, EDGE = { id: 'own:top', ownerId: 'own', kind: 'edge', x1: 64, x2: 1536, y: 600 };
const boxOf = ({ bbox, hit, x, y, jump, bob }) => ({ l: bbox.l + x - hit.x, r: bbox.r + x - hit.x, t: bbox.t + y - jump + bob - hit.y, b: bbox.b + y - jump + bob - hit.y });
const overCover = me => { const { l, r, t, b } = boxOf(me); return l < COVER.r && r > COVER.l && t < COVER.b && b > COVER.t; };

// The two fight on that window, the second one where the other window comes over it once they've begun, and one more stands behind that all
// the while. `each(saw)` is called after every frame until everybody is calm again. What nobody may ever do: vanish behind a window from one frame to the next.
async function fight(ids, { attacksInFront, extra = 'duck', start, over, windows }, each = () => {}) {
  const world = await live([...ids, extra], { surfaces: [EDGE], occluders: windows ?? [OWN], floor: FLOOR, layered: true, seed: `front:${ids}`, options: { gatherings: 'never' } });
  const [A, B, C] = [...ids, extra].map(world.me), saw = { world, A, B, C, began: 0, ended: 0, frames: 0, things: 0 };
  let regions = [];
  world.runtime.on('hitRegions', list => { regions = list; });
  world.screen.attacksInFront = attacksInFront;
  try {
    world.place(ids[0], 'own:top', 560); world.place(ids[1], 'own:top', 960); world.place(extra, 'own:top', 1230);
    await world.play(200);
    start(world, A, B);
    await world.until(duelOn);
    const D = saw.D = duelOn();
    if (!windows) {
      world.screen.occluders = [OWN, COVER];
      await world.until(() => cutOff(B) || bigAttack(), 20000);
      assert.ok(cutOff(B) && !bigAttack(), 'covered while they only fight');
    }
    over?.(D);
    const before = new Map();
    for (const from = world.now; !(saw.began && !bigAttack() && [A, B].every(me => me.idle && !me.moving && world.now - saw.ended > 6000));) {
      assert.ok(world.now - from < 90000, 'never over');
      const wasOn = !!bigAttack();
      await world.frame();
      saw.on = bigAttack(); saw.frames += saw.on && wasOn ? 1 : 0;
      if (saw.on) saw.began ||= world.now; else if (saw.began) saw.ended ||= world.now;
      for (const me of [A, B]) {
        const ids = me.behind, was = before.get(me);
        if (was && !was.moving && !me.held && was.on && was.shows && me.alpha > 0.5) saw.vanished ??= ids.includes('cover') && !was.ids.includes('cover') && overCover(me) ? world.now : undefined;
        before.set(me, { ids, moving: me.moving, shows: me.alpha > 0.5, on: saw.began > 0 });
      }
      saw.regions = regions;
      each(saw);
      if (!windows) assert.deepEqual([C.behind, unseen(C)], [['cover'], true], 'whoever has nothing to do with it stays behind its window');
    }
    assert.deepEqual(world.errors.map(e => e.stack ?? String(e)), []);
    return saw;
  } finally { await world.close(); }
}
const ultra = (world, A) => { world.runtime.showMe.play(A.design.id, 'fight.ultra', { with: world.runtime.inspect.cast[1].design.id }).catch(() => {}); };
const duel = (world, A, B) => { world.runtime.commands.startDuel(A, B); };
const asGoodAsOver = D => { [D.fighters[0], D.fighters[1]].forEach((me, i) => { D.f.get(me).hp = 2 - i; }); D.endAt = 0; };

// While it is on: both in front of everything, all their things too, and a click there is the window's.
function inFront({ on, A, B, world, regions, frames, things }, saw) {
  if (!on || !frames) return;
  assert.deepEqual([...on].sort((a, b) => a.x - b.x).map(me => me.design.id).sort(), [A, B].map(me => me.design.id).sort());
  for (const me of [A, B]) assert.deepEqual([me.behind, unseen(me), cutOff(me)], [[], false, false], `${me.design.id} at ${world.now}`);
  for (const p of props) if (p.owner === A || p.owner === B) { saw.things++; assert.deepEqual(thingBehind(p), []); }
  for (const { id, parts } of regions) if (id === B.design.id) for (const q of parts) assert.ok(q.x + q.width <= COVER.l || q.x >= COVER.r || q.y >= COVER.b || q.y + q.height <= COVER.t, 'no click taken from the window');
  if (B.anchor && !B.moving && overCover(B)) { saw.clicks = (saw.clicks ?? 0) + 1; const x = Math.max(COVER.l + 1, Math.min(COVER.r - 1, B.x)); assert.equal(coveredAt(B, x, Math.min(COVER.b - 1, B.y - B.jump - 3 * B.s)), true); }
}

for (const [a, b] of [['ares', 'bit'], ['zeus', 'cat'], ['poseidon', 'bit'], ['clawd', 'chrome'], ['aphrodite', 'bit'], ['apollo', 'bit'], ['artemis', 'bit'], ['hades', 'bit'], ['bastet', 'bit'], ['anubis', 'bit'], ['cupid', 'bit'], ['hermes', 'bit'], ['persephone', 'bit'], ['athena', 'bit']]) {
  test(`${a}'s big attack: in front of the windows with whoever it strikes, and back behind one only once clear of it`, async () => {
    const saw = await fight([a, b], { start: ultra }, one => inFront(one, one));
    assert.ok(saw.frames > 60 && saw.things > 60 && saw.clicks > 10, JSON.stringify([saw.frames, saw.things, saw.clicks]));
    assert.equal(saw.vanished, undefined);
    assert.deepEqual([saw.A, saw.B].filter(me => me.alpha > 0.5 && overCover(me)).map(me => me.design.id), [], 'nobody stays there, in front of it or behind it');
  });
}

test('two gods who settle it with their big attacks: both in front from the beginning of it until all of it is over', async () => {
  const saw = await fight(['ares', 'zeus'], { start: duel, over: asGoodAsOver }, one => inFront(one, one));
  assert.ok(saw.D.ultra.struck.has(saw.D.result.loser) && saw.frames > 300 && saw.clicks > 10, JSON.stringify([saw.frames, saw.clicks]));
  assert.equal(saw.vanished, undefined);
  assert.deepEqual([saw.A, saw.B].filter(me => me.alpha > 0.5 && overCover(me)).map(me => me.design.id), []);
});

test('switched off it stays behind the windows as everything else', async () => {
  let covered = 0;
  const saw = await fight(['ares', 'bit'], { start: ultra, attacksInFront: false }, ({ on, B }) => { if (on && B.anchor && !B.moving && overCover(B)) { covered++; assert.ok(B.behind.includes('cover')); } });
  assert.ok(saw.frames > 60 && covered > 10);
});

test('switched off in the middle of one: whoever is in front of the window goes on being drawn whole until clear of it; switched on, in front at once', async () => {
  let off = 0, kept = 0;
  await fight(['ares', 'bit'], { start: ultra }, ({ world, on, frames, B }) => {
    if (on && frames > 30 && !off) { world.screen.attacksInFront = false; off = world.now; return; }
    if (off && on && B.anchor && !B.moving && overCover(B)) { kept++; assert.deepEqual(B.behind, []); }
  });
  assert.ok(off && kept > 5, `${kept}`);
  let back = 0;
  await fight(['ares', 'bit'], { start: ultra, attacksInFront: false }, ({ world, on, frames, B }) => {
    if (on && frames > 30 && !back) { assert.ok(B.behind.includes('cover')); world.screen.attacksInFront = true; back = world.now; return; }
    if (back && on) assert.deepEqual(B.behind, []);
  });
  assert.ok(back);
});

// Over which window a click on the middle of its body would be, and whose it is.
const middle = me => { const { l, r, t, b } = boxOf(me); return { x: (l + r) / 2, y: (t + b) / 2 }; };
const inside = ({ x, y }, w) => x > w.l && x < w.r && y > w.t && y < w.b;

test('thrown up in front of a window it was clear of before: a click there is the window\'s, and its own beside it', async () => {
  const above = { ...COVER, b: 520 };                        // (it ends above their heads)
  let over = 0, beside = 0;
  await fight(['clawd', 'chrome'], { start: ultra, windows: [OWN, above] }, ({ on, frames, B, regions }) => {
    if (!on || !frames || B.alpha < 0.5) return;
    const at = middle(B);
    assert.deepEqual([B.behind, cutOff(B)], [[], false], 'all of it shows');
    if (!inside(at, above) && !inside(at, OWN)) { beside++; assert.equal(coveredAt(B, at.x, at.y), false, 'nothing is there but it'); return; }
    if (!inside(at, above)) return;
    over++;
    assert.equal(coveredAt(B, at.x, at.y), true, JSON.stringify([B.x, B.y, B.jump, B.anchor?.ledge.id]));
    for (const { id, parts } of regions) if (id === B.design.id) for (const q of parts) assert.ok(q.y >= above.b || q.x >= above.r || q.x + q.width <= above.l, 'no click taken from the window');
  });
  assert.ok(over > 40 && beside > 40, JSON.stringify([over, beside]));
});

test('a fighter on the front window, before one further back: its clicks stay its own as long as it stands there, and nobody sends it away', async () => {
  const front = { ...OWN, z: 3 }, back = { ...COVER, id: 'back', z: 2 }, seen = { before: 0, during: 0, after: 0 };
  let stood = false;                                         // (in the frame before, too: what a move ends with comes after a frame was worked out)
  const saw = await fight(['ares', 'bit'], { start: ultra, windows: [front, back] }, ({ on, began, B }) => {
    assert.deepEqual([B.behind, cutOff(B), overWindows(B)], [[], false, false]);
    const at = middle(B);
    const stands = B.alpha >= 0.5 && inside(at, back) && B.anchor && !B.moving && !B.jump, twice = stands && stood;
    stood = stands;
    if (!twice) return;
    seen[on ? 'during' : began ? 'after' : 'before']++;
    assert.equal(coveredAt(B, at.x, at.y), false, JSON.stringify([!!on, B.x, B.y, B.anchor.ledge.id]));
  });
  assert.ok(Object.values(seen).every(n => n > 5), JSON.stringify(seen));
  assert.equal(saw.vanished, undefined);
});
