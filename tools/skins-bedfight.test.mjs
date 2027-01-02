// Two player skins with their beds (engine/abilities/playerbedfight.js), in whole duels in the real runtime: whoever's bed stands comes back,
// whoever's is gone doesn't, a cut lands only where the blade is, and nothing of it all is left, however it ends.
//   node --test tools/skins-bedfight.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { live, designs } from './lib/live.mjs';
import { testDesign } from './skin/test-design.mjs';
import { bedFight, tellBeds, read } from './fights/beds.mjs';

const { doing } = await import('../engine/records.js');
const { duelOn } = await import('../engine/duel.js'), { watch } = await import('../engine/fights.js'), { loadAbilities } = await import('../engine/abilities.js'), { props } = await import('../engine/stage.js'), { overlap } = await import('./fights/squares.mjs');
const { DRAWN: EXTRAS } = await import('../engine/abilities/playerextras.js'), { MATERIALS } = await import('../engine/abilities/playercover.js');
const { beside } = await import('../engine/abilities/playerbedraid.js');
const { FALLS } = await import('../engine/abilities/playerbedfeet.js');
const { DRAWN } = await import('../engine/abilities/playerfight.js'), { RULES, ENDS } = await import('../engine/abilities/playerbedfight.js'), { chooseSpot } = await import('../engine/acts.js'), { spotPoint } = await import('../engine/companion.js');
const skins = ['gardener', 'keeper', 'courier', 'soot', 'reefling', 'knight'].map(testDesign), [gardener, keeper] = skins;
for (const design of skins) designs[design.id] = design;
await loadAbilities(designs);
DRAWN.beds = true;

const FLOOR = { surfaces: [], size: 4, width: 1600, height: 900 }, WINDOW = { ...FLOOR, surfaces: [{ id: 'window', kind: 'edge', x1: 300, x2: 1300, y: 500 }] };
const OURS = ['playercover', 'bedfight', 'bedbreaks', 'packs', 'light', 'weapon', 'dynamite', 'fireball', 'blast', 'burning', 'print', 'spilt', 'line', 'needle', 'foothold'], ours = () => [...props].filter(p => OURS.includes(p.kind)).map(p => p.kind);
const said = D => D.beds.told.map(q => q.what), count = (D, what) => said(D).filter(it => it === what).length;

// Two of them on a screen, begun: then({ world, D, a, b, left, right }), with the sides of the one on the left and on the right.
async function begun(seed, then, { screen = FLOOR, on = 'floor', ids = [gardener.id, keeper.id], more = [], at = [500, 1000] } = {}) {
  const world = await live([...ids, ...more], { ...screen, seed: `beds:${seed}`, options: { gatherings: 'never' } });
  try {
    ids.forEach((id, i) => world.place(id, on, at[i]));
    await world.play(200);
    const pair = ids.map(world.me);
    world.runtime.commands.startDuel(...pair);
    let D = null;
    await world.until(() => (D ??= duelOn()) && D.beds?.sides, 9000);
    const [left, right] = D.beds.sides;
    await then({ world, D, a: pair[0], b: pair[1], left, right });
    assert.deepEqual(world.errors.map(e => String(e?.stack ?? e)), [], seed);
  } finally { await world.close(); }
}
const fighting = async ({ world, D }) => { await world.until(() => D.endAt < Infinity, 15000); };
const over = async (world, ...pair) => { await world.until(() => !duelOn(), 80000); await world.until(() => pair.every(me => me.idle), 20000); await world.play(1500); };
// With other rules for a while.
async function ruled(rules, then) { const usual = structuredClone(RULES); Object.assign(RULES, rules); try { await then(); } finally { Object.assign(RULES, usual); } }
// Blows of the other one for all it has left: real ones of the duel (standIn in engine/fights.js).
function beats(D, q) {
  const S = D.support.standIn(D, q.foe.me, q.me);
  S.close = false; S.power = q.f.hp; S.hit = 1; S.done = true;
  assert.ok(S.connected, 'it lands');
  if (q.f.hp > 0) q.f.hurt = null;
}
const ready = ({ world, left, right }) => world.until(() => [left, right].every(q => q.state === 'up' && q.me.anchor && !q.b.air && q.me.alpha === 1), 9000);
const bedAt = (D, q) => D.beds.place.base.geom().x1 + q.at;

test('each builds its cover at its own end round its bed, of two kinds, in a few seconds, and then they stand in front of them', async () => {
  for (const [screen, on] of [[FLOOR, 'floor'], [WINDOW, 'window']]) await begun('built', async run => {
    const { world, D, left, right } = run, S = screen.size;
    await fighting(run);
    const open = Math.max(left.bedSince, right.bedSince);
    for (const q of [left, right]) assert.ok(q.cover.blocks.every(b => b.since >= open + 800));
    assert.ok(D.beds.told.every(q => q.what !== 'built' || q.t < 4500), JSON.stringify(D.beds.told));
    for (const q of [left, right]) {
      assert.ok(props.has(q.cover.prop) && q.cover.bed && q.cover.whole());
      assert.ok((q.me.x - bedAt(D, q)) * q.dir > 2 * 9 * S, 'in front of it');
      assert.equal(D.ground.feet(q.me), 0);
    }
    assert.notEqual(left.cover.kind, right.cover.kind);
    assert.ok(left.me.x < right.me.x);
    assert.equal(D.f.get(left.me).ultra, null);
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
  }, { screen, on });
});

test('whoever\'s bed stands comes back out of the top of its cover, with all its hits, and nothing hits it before', async () => {
  // Keep the bed standing through the longer return even at the late digging speed.
  for (const [hurry, time] of [[60000, 2400], [0, 3400]]) await ruled({ hurry, kinds: ['obsidian', 'stone'], brings: [] }, () => begun(`back ${hurry}`, async run => {
    const { world, D, left } = run, { me, f } = left;
    await fighting(run); await ready(run);
    beats(D, left);
    assert.deepEqual([left.state, count(D, 'out')], ['out', 1]);
    beatsNot(D, left);
    // Its very first move can jump down to the miner in the same frame.
    // Observe the landing before that move takes its feet off the roof.
    const { moves } = D.beds, { chooses } = moves;
    let landing;
    moves.chooses = q => {
      if (q === left) {
        landing = { ledge: me.anchor?.ledge, high: D.ground.feet(me), x: me.x };
        moves.chooses = chooses;
      }
      return chooses(q);
    };
    let gone = 0;
    const ms = await world.until(() => { assert.ok(left.state === 'up' || f.dodging && f.hp > 0); gone += me.alpha < 0.5; return left.state === 'up'; }, 6000);
    assert.ok(Math.abs(ms - time) < 120, `${ms} ms`);
    assert.ok(gone > 30, `${gone}`);
    assert.deepEqual([f.hp, me.alpha, me.sink, f.dodging], [3, 1, 0, false]);
    // The miner can occupy the middle. It must still land on its own cover.
    const { high, x, ledge } = landing;
    assert.ok(high >= 2 * 9 * me.s, `${high}`);
    assert.ok(D.ground.boxes().some(b => b.of.it === left.cover && b.t === high && b.l <= x && x <= b.r));
    assert.equal(ledge, D.ground.top(x).ledge);
    await over(world, me, left.foe.me);
  }));
});
// Another blow meanwhile: it does nothing.
function beatsNot(D, q) { const was = q.f.hp, S = D.support.standIn(D, q.foe.me, q.me); S.close = false; S.hit = 1; S.done = true; assert.deepEqual([q.f.hp, q.state], [was, 'out']); }

test('the bed at the blow decides whether the light comes home, even if the bed goes a moment later', async () => {
  for (const when of ['before', 'after', 'in flight', 'bare ground']) await ruled({ brings: [] }, () => begun(`gone ${when}`, async run => {
    const { world, D, left, right } = run, { me, f } = right;
    await fighting(run); await ready(run);
    if (when === 'before') right.cover.breaks(world.now);
    beats(D, right);
    if (when !== 'before') {
      if (when !== 'after') await world.until(() => me.alpha === 0, 1000);
      if (when === 'bare ground') {
        for (const b of right.cover.blocks) b.there = false;
        D.ground.changed();
      }
      D.beds.breaks(right, left);
      const lost = D.beds.told.find(e => e.what === 'broken');
      assert.ok(lost.away && !lost.pause && !D.decided);
      await world.until(() => right.state === 'up', 3000);
      const back = D.beds.told.find(e => e.what === 'back');
      assert.ok(back.lastLife && !D.result && !D.decided);
      assert.ok(Math.abs(back.t - D.beds.told.find(e => e.what === 'out').t - RULES.back[0]) < 120);
      assert.equal(f.hp, RULES.hits);
      if (when === 'bare ground') assert.equal(D.ground.feet(me), 0);
      assert.equal(D.beds.hurts(right, 1, me, 'ball', [40, 50]), false);
      await world.play(256);
      beats(D, right);
    }
    await world.until(() => D.result, 15000);
    assert.deepEqual([D.result.winner === left.me, count(D, 'back'), f.hp], [true, when === 'before' ? 0 : 1, 0], when);
    await over(world, me, left.me);
    assert.deepEqual([ours(), me.alpha, !!me.anchor], [[], 1, true], when);
  }));
});

test('both beaten in one exchange: each comes back whose bed stands; one of them alone has won, and with neither nobody has', async () => {
  for (const beds of [2, 1, 0]) for (const first of [0, 1]) await begun(`both ${beds} ${first}`, async run => {
    const { world, D, left, right } = run;
    await fighting(run); await ready(run);
    if (beds < 2) left.cover.breaks(world.now);
    if (!beds) right.cover.breaks(world.now);
    for (const q of first ? [left, right] : [right, left]) beats(D, q);
    assert.deepEqual([count(D, 'out'), count(D, 'beaten')], [beds, 2 - beds]);
    if (beds === 2) {
      await world.until(() => count(D, 'back') === 2, 9000);
      assert.ok(!D.result && [left, right].every(q => q.me.alpha === 1 && q.f.hp === 3));
    } else {
      await world.until(() => D.result, 15000);
      assert.deepEqual([D.result.winner ?? null, !!D.result.draw], beds ? [right.me, false] : [null, true]);
    }
    await over(world, left.me, right.me);
    assert.deepEqual([ours(), left.me.alpha, right.me.alpha, !!left.me.anchor, !!right.me.anchor], [[], 1, 1, true, true], `${beds}`);
  });
});

test('through a cover with the tool each block takes, never two things at once; a bed goes only once the way to it is open', async () => {
  const seen = {};
  for (let k = 0; k < 8; k++) await begun(`tools ${k}`, async run => {
    const { world, D, left, right } = run;
    await fighting(run);
    while (!D.result && !D.over) {
      const was = [left, right].map(q => [q.cover.bed, q.foe.hand]);
      await world.frame();
      [left, right].forEach((q, i) => {
        const { cover } = q.foe, b = cover.blocks.find(it => cover.worn(it) > 0.1);
        if (b && q.raiding) { assert.equal(q.hand, MATERIALS[b.of].fine ? 'gem' : MATERIALS[b.of].tool, b.of); assert.ok(cover.open(b)); seen[b.of] = true; }
        if (!cover.blocks.some(it => cover.worn(it) > 0)) assert.ok(cover.blocks.every(it => !cover.worn(it)));
        if (was[i][0] && !q.cover.bed) { assert.ok([null, q.dir > 0 ? 1 : 0].some(c => !q.cover.next(q.dir, c)), 'nothing in the way'); assert.equal(was[i][1], 'axe'); }
      });
    }
    for (const q of [left, right]) assert.ok(D.beds.told.filter(it => it.what === 'filled' && it.who === q.me.design.id).length <= RULES.fills);
    await over(world, left.me, right.me);
  }, { ids: [skins[k % 6].id, skins[(k + 1 + (k >> 2)) % 6].id] });
  assert.ok(Object.keys(seen).length >= 3, Object.keys(seen).join());
});

test('the first obsidian in a small cover takes the full time even at the face of the bed', async () => {
  await ruled({ kinds: ['wool', 'obsidian'], brings: [], back: [9000, 9000], rush: 0 }, () => begun('small cover', async run => {
    const { D, world, left, right } = run;
    await fighting(run); await ready(run);
    const { cover } = right, hard = cover.route(right.dir).find(b => b.of === 'obsidian');
    assert.equal(cover.room, 1);
    for (const q of [left, right]) for (const at of [0, 1]) assert.ok(q.cover.block(at, 1, 0).there, 'both halves of the inner roof');
    assert.ok(hard.there && hard.near > 0);
    beats(D, right);
    await world.until(() => D.beds.war()?.by === left, 500);
    D.beds.war().c = null;
    if (left.f.act) left.f.act.cut = true;
    await world.until(() => cover.worn(hard) > 0, 6500);
    assert.equal(left.hand, 'gem');
    const ms = await world.until(() => !hard.there, 2500);
    assert.ok(ms >= MATERIALS.obsidian.digs - 16, `${ms} ms after the first frame of wear`);
  }, { screen: { ...FLOOR, width: 560 }, at: [170, 390] }));
});

test('the time is up: nobody hits any more; a bed that stands wins, then the hits, and else nobody', async () => {
  for (const [what, set, wins] of [['bed', (l, r) => { l.cover.breaks(0); l.f.hp = 3; r.f.hp = 1; }, 'right'], ['hits', (l, r) => { l.f.hp = 3; r.f.hp = 1; }, 'left'], ['draw', (l, r) => { l.f.hp = r.f.hp = 2; }, null]]) await begun(`time ${what}`, async run => {
    const { world, D, left, right } = run, usual = RULES.last;
    await fighting(run); await ready(run);
    set(left, right);
    const { hits } = D;
    try { RULES.last = 0; await world.until(() => D.stop, 200); } finally { RULES.last = usual; }
    await world.until(() => D.result, 15000);
    assert.equal(D.hits, hits);
    assert.deepEqual([D.result.winner ?? null, !!D.result.draw], [wins ? run[wins].me : null, !wins], what);
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
  });
});

test('whoever watches looks at a bed that goes', async () => {
  const shelf = { ...FLOOR, surfaces: [{ id: 'shelf', kind: 'edge', x1: 0, x2: FLOOR.width, y: 420 }] };
  await begun('looks there', async run => {
    const { world, D } = run, bit = world.me('bit'), seen = [];
    await fighting(run); await ready(run);
    // The reserved lane can move to either side of the screen. Put both
    // fighters at its centre and the watcher halfway to the left bed.
    const bed = bedAt(D, run.left), mid = (bed + bedAt(D, run.right)) / 2;
    for (const q of D.beds.sides) D.ground.puts(q.me, mid - q.dir * 12 * q.s);
    world.runtime.commands.run(bit, g => {
      world.place('bit', 'shelf', (bed + mid) / 2);
      return watch(g, D);
    });
    await world.until(() => D.watchers.has(bit), 500);
    assert.ok(bed < bit.x - 8 * bit.s && bit.x + 8 * bit.s < (run.left.me.x + run.right.me.x) / 2, 'the bed and the middle are on opposite sides');
    D.beds.breaks(run.left, run.right);
    assert.ok(said(D).includes('broken'));
    // (As it is drawn.)
    const look = { kind: 'look', owner: null, me: bit, x: 0, y: 0, drawFront: () => { seen.push(bit.pose.eyes); } };
    props.add(look);
    await world.play(1000);
    props.delete(look);
    assert.ok(D.watchers.has(bit) && !D.result);
    assert.deepEqual([...new Set(seen.filter(eyes => eyes !== 'wide'))], [bed < bit.x ? 'left' : 'right'], `${seen}`);
  }, { screen: shelf, more: ['bit'], at: [560, 1000] });
});

test('a block that comes as good as beside another one stands right beside it, and any other one where it was meant to', () => {
  const s = 4, B = 9 * s, boxes = [{ l: 400, r: 400 + B, b: 0, t: B }, { l: 700, r: 700 + B, b: 0, t: B }];
  const at = x => beside(boxes, x, s);
  assert.deepEqual([at(400 + B + 5), at(400 + B - 3), at(400 + B)], [400 + B, 400 + B, 400 + B], 'to the right of one');
  assert.deepEqual([at(700 - B - 5), at(700 - B + 3)], [700 - B, 700 - B], 'to the left of one');
  assert.deepEqual([at(550), at(400 + B + 20)], [550, 400 + B + 20]);
  assert.equal(beside([], 550, s), 550);
});

test('beaten up on its cover it is flung off that and sits on the ground; whoever has won up on one gets down; and they thank each other', async () => {
  for (const who of ['right', 'left']) await begun(`from the top, ${who}`, async run => {
    const { world, D, right } = run, high = run[who], { me } = high, seen = [], up = () => (D.beds.place.base.geom().y - me.y + me.jump) / me.s;
    await fighting(run); await ready(run);
    right.cover.breaks(world.now);
    D.ground.puts(me, bedAt(D, high));
    assert.ok(up() > 20, `it is up there: ${up()}`);
    // It may have been shuffling before it walked down to wait.
    if (high !== right) high.f.doing = 'dances';
    beats(D, right);
    world.runtime.on('drawn', () => { if (me.alpha === 1 && !D.result) seen.push({ up: up(), legs: me.pose.legs, leg: me.shape.leg }); });
    await world.until(() => D.result, 20000);
    assert.ok(Math.abs(up()) < 0.1, `${who} must be down before the cheer: ${up()}, from ${seen.map(q => q.up.toFixed(1))}`);
    assert.deepEqual([seen.some(({ up }) => up > 20), seen.some(({ up }, k) => k && Math.abs(up - seen[k - 1].up) > 5)], [true, false], `${seen.map(q => q.up.toFixed(1))}`);
    assert.deepEqual(seen.filter(q => q.leg === 0 && q.legs !== 'none'), [], 'no legs under what it stands on');
    assert.equal(!!right.me.pose.sit, true);
    await world.until(() => right.met && right.foe.met, 9000);
    await over(world, right.me, right.foe.me);
  });
});

test('beaten right behind the other one, a cover on one side of them and a block on the other, it comes down on the ground and does not hop about up there', async () => {
  for (const who of ['right', 'left']) for (const [k, high] of [7, 12, 18].entries()) await begun(`in between, ${who} ${k}`, async run => {
    const { world, D } = run, low = run[who], { me, foe: o } = low, home = who === 'right' ? o : low, s = me.s, base = () => D.beds.place.base.geom(), up = () => (base().y - me.y + me.jump) / s;
    await fighting(run); await ready(run);
    low.cover.breaks(world.now);
    const at = far => bedAt(D, home) + home.dir * far * s, off = D.ground.adds({ columns: [1], room: 0, solid: (_, up) => up === 0 }, { at: at(home.dir > 0 ? 46 : 55) - base().x1, s });
    D.ground.puts(o.me, at(34)); D.ground.puts(me, at(41));
    for (const q of [low, o]) Object.assign(q.b, { vx: 0, vy: 0, air: false, stun: 0 });
    Object.assign(me, { y: base().y - high * s, jump: 0, anchor: null, dest: null, moving: true }); low.b.air = true;
    const t0 = world.now, path = [];
    world.runtime.on('drawn', () => {
      if (!D.result && (world.now - t0) % 80 === 0) path.push([world.now - t0, Math.round((me.x - bedAt(D, home)) * home.dir / s), Math.round(up()), o.f.doing, Math.round(D.ground.feet(o.me) / s)]);
    });
    beats(D, low);
    await world.until(() => D.result, 20000);
    assert.ok(Math.abs(up()) < 0.1 && world.now - t0 < 1500, `${high} up: ${up().toFixed(1)}, after ${world.now - t0} ms, ${((me.x - bedAt(D, home)) * home.dir / s).toFixed(1)} from that bed, ${JSON.stringify(path)}`);
    off?.();
    await over(world, me, o.me);
  });
});

test('beaten at any moment of a small hop it comes down first, and goes no higher than from any other last blow', async () => {
  // (Its fall and the duel's end at the same moment or one just before the other, so it takes more than one moment.)
  for (const [k, speed] of [50, 42, 34, 26, 18, 10, 0].entries()) await begun(`in a hop, ${k}`, async run => {
    const { world, D } = run, low = run[k % 2 ? 'left' : 'right'], { me, b } = low, up = () => (D.beds.place.base.geom().y - me.y + me.jump) / me.s;
    let most = 0;
    await fighting(run); await ready(run);
    low.cover.breaks(world.now);
    await world.play(700); await ready(run);
    low.hop = world.now;
    if (low.f.act) low.f.act.cut = true;
    await world.until(() => low.state === 'up' && b.air && b.vy <= speed && up() > 0.5 && up() < 4.8, 9000);
    beats(D, low);
    world.runtime.on('drawn', () => { if (me.alpha === 1) most = Math.max(most, up()); });
    await world.until(() => low.met && low.foe.met, 20000);
    assert.ok(most < 30, `beaten as it goes ${b.vy.toFixed(0)}: up to ${most.toFixed(0)}`);
    await over(world, me, low.foe.me);
  });
});

test('nobody else chooses a place between the beds as long as they fight, and whoever is in there goes out', async () => {
  await begun('kept free', async run => {
    const { world, D, left, right } = run, bit = world.me('bit'), inside = x => x > bedAt(D, left) && x < bedAt(D, right), floor = l => l.kind === 'floor';
    await fighting(run);
    const spots = () => Array.from({ length: 60 }, () => chooseSpot(bit, { filter: floor })).filter(Boolean).map(spot => spotPoint(bit, spot).x);
    assert.deepEqual([spots().filter(inside), spots().length > 30], [[], true]);
    const duel = doing(left.me);
    assert.equal(duel.id, 'fight.duel');
    assert.equal(doing(right.me), duel);
    world.place('bit', 'floor', (bedAt(D, left) + bedAt(D, right)) / 2);
    // travelTo opens the walk inside makeRoom before the next frame.
    await world.until(() => doing(bit)?.outer?.id === 'makeRoom', 2000);
    const trip = doing(bit), aside = trip.outer;
    assert.equal(aside.by, D.fighters[0]);
    assert.equal(trip.by, aside.by);
    assert.deepEqual([...aside.runs.keys()], [bit]);
    assert.equal(aside.outer, null);
    assert.equal(doing(left.me), duel);
    await world.until(() => !inside(bit.x), 6000);
    await world.play(1500);
    assert.ok(!inside(bit.x), `${bit.x}`);
    await over(world, left.me, right.me);
    assert.ok(spots().some(x => x > 500 && x < 1100), 'and afterwards anybody does');
  }, { more: ['bit'] });
});

test('both ways into a bed fight share one big turn through the ending and release it on interruption', async () => {
  for (const shown of [false, true]) {
    const ids = [gardener.id, keeper.id], mode = shown ? 'ambient' : 'lively';
    const world = await live(ids, { ...FLOOR, seed: `beds in ${mode}`, options: { mode, gatherings: 'never' } });
    try {
      const pair = ids.map(world.me);
      ids.forEach((id, i) => world.place(id, 'floor', 500 + i * 500));
      await world.play(200);
      const { showMe, commands } = world.runtime;
      let answer = null, D = null;
      if (shown) showMe.play(ids[0], 'fight.beds', { with: ids[1] }).then(a => { answer = a; });
      else commands.startDuel(...pair);
      await world.until(() => (D ??= duelOn()) && D.beds?.sides && D.endAt < Infinity, 20000);
      const record = doing(pair[0]), [left, right] = D.beds.sides;
      assert.equal(doing(pair[1]), record);
      assert.deepEqual([record.id, record.size, record.asked], [shown ? 'fight.beds' : 'fight.duel', 'big', true]);
      assert.equal(record.turn.owner, record);
      await ready({ world, left, right });
      if (shown) {
        right.cover.breaks(world.now);
        beats(D, right);
        await world.until(() => D.result?.winner, 6000);
        // The fight is decided but both are still celebrating or getting up.
        assert.equal(doing(left.me), record);
        assert.equal(record.turn.owner, record);
        await world.until(() => answer, 10000);
        assert.ok(answer.played);
      } else {
        beats(D, right);
        await world.until(() => right.me.alpha === 0, 1000);
        commands.run(left.me);
      }
      await over(world, ...pair);
      assert.ok(record.over && !record.runs.size && !record.turn.owner);
      assert.deepEqual(pair.map(doing), [null, null]);
      assert.deepEqual([ours(), world.errors], [[], []]);
    } finally { await world.close(); }
  }
});

test('a tumble over the winner continues smoothly in both directions', async () => {
  for (const who of ['right', 'left']) await begun(`a crossing after the last blow ${who}`, async run => {
    const { world, D } = run, q = run[who], { me, foe, s, b } = q;
    await fighting(run); await ready(run);
    q.cover.breaks(world.now);
    D.ground.puts(me, bedAt(D, q));
    beats(D, q);
    await world.until(() => b.rolls && b.vy < 70, 1800);
    // Walk into the path after the landing place was chosen.
    D.ground.puts(foe.me, bedAt(D, q) + q.dir * 40 * s);
    Object.assign(foe.b, { vx: 0, go: 0, air: false, still: world.now + 1500 });
    let overHead = false, x = me.x, y = me.y - me.jump, vy = b.vy, t = world.now;
    const steps = [];
    await world.until(() => {
      const dt = (world.now - t) / 1000, dx = (me.x - x) / s, dy = (me.y - me.jump - y) / s;
      const fall = Math.max(0, -vy * dt + FALLS * dt * dt / 2);
      if (Math.abs(dx) > 5 || dy < -5 || dy > fall + 5) steps.push({ dx, dy, fall, vy });
      overHead ||= Math.abs(me.x - foe.me.x) < 6 * s && me.y - me.jump < foe.me.y - 10 * s;
      x = me.x; y = me.y - me.jump; vy = b.vy; t = world.now;
      return !b.on || D.result;
    }, 2500);
    assert.ok(overHead);
    assert.deepEqual(steps, []);
    await over(world, run.left.me, run.right.me);
  });
});

test('at the window the pursuer climbs after the runner instead of waiting at a step', async () => {
  // (Until one of them has run from the other one.)
  for (let k = 0, ran = false; !ran; k++) {
    assert.ok(k < 16, 'nobody runs');
    const r = await bedFight({ live, duelOn, props, overlap }, gardener.id, keeper.id, 40011 + k, { on: 'window' });
    assert.equal(r.errors, 0, r.error);
    ran = r.told.some(e => e.what === 'backs away' || e.what === 'over edge');
    assert.deepEqual(r.still.filter(([, , doing]) => doing === 'after it'), []);
    assert.ok(r.told.filter(e => e.what === 'backs away').length < 5);
  }
});

test('at the window a retreat stops if the runner keeps landing at the same step', async () => {
  let retreats = 0;
  for (let k = 0; retreats < 2; k++) {
    assert.ok(k < 16, `only ${retreats} retreats`);
    const seed = 60000 + k, a = skins[k % 6].id, b = skins[(k + 1 + (k >> 2) % 4) % 6].id, landings = new Map();
    let most = 0;
    const each = ({ D }) => {
      for (const q of D?.beds?.sides ?? []) {
        if (q.f.doing !== 'backs away') { landings.delete(q); continue; }
        const last = landings.get(q);
        if (q.b.air) { if (last) last.air = true; continue; }
        const x = q.me.x / q.s, up = D.ground.feet(q.me) / q.s;
        const same = last && Math.abs(x - last.x) < 2 && Math.abs(up - last.up) < 1;
        const n = same ? last.n + Number(last.air) : 0;
        landings.set(q, { x, up, air: false, n });
        most = Math.max(most, n);
      }
    };
    const r = await bedFight({ live, duelOn, props, overlap }, a, b, seed, { on: 'window', each });
    assert.equal(r.errors, 0, r.error);
    if (r.told.some(e => e.what === 'backs away')) retreats++;
    assert.ok(most < 3, `${seed}: ${most} hops in place`);
  }
});

test('whole duels: they end, in time, a cut lands only as far as the blade gets, nobody hangs in the air or gets stuck, nothing is left, and no two end the same way in a row', async t => {
  const all = [], say = console.log, told = [];
  for (let k = 0; k < 24; k++) all.push(await bedFight({ live, duelOn, props, overlap }, skins[k % 6].id, skins[(k + 1 + (k >> 2) % 4) % 6].id, k, { on: k % 3 ? 'floor' : 'window', size: 3 + k % 4 }));
  console.log = line => told.push(line);
  try { tellBeds(all); } finally { console.log = say; }
  told.forEach(line => t.diagnostic(line));
  let last = null;
  for (const r of all) {
    assert.deepEqual([r.errors, r.stands, r.left <= 0, r.begun, r.slits, r.met, r.aloft < 50], [0, true, true, true, 0, true, true], `${r.seed}: ${r.error ?? JSON.stringify(r)}`);
    assert.equal(r.backwards, 0, `${r.seed}: a cut began facing away`);
    assert.equal(r.unseen, 0, `${r.seed}: a bed broke before its face was open for 400 ms`);
    assert.ok(r.ms < 66000, `${r.seed}: ${r.ms} ms`);
    assert.ok(r.carries <= 1200, `${r.seed}: ${r.carries} ms with something in its hand that it doesn't use`);
    const { quiet } = read(r);
    assert.ok(quiet[0] < 8000, `${r.seed}: nothing comes of anything for ${quiet}`);
    assert.ok(['ko', 'winner', 'draw'].includes(r.end), r.end);
    for (const q of r.told.filter(q => q.what === 'hits')) assert.ok(q.gap <= q.most + 1, `${r.seed}: ${q.gap} of ${q.most}`);
    const how = r.told.find(q => q.what === 'ends').how;
    if (ENDS.includes(how)) {
      assert.notEqual(how, last, `${r.seed}`);
      last = how;
    } else assert.ok(['time', 'plain'].includes(how), how);
  }
});

test('armor: every hit takes pieces, and whoever comes back out of its cover wears all of it again', async () => {
  const [{ applySettings }, { wornNow }, { SETS }] = await Promise.all(['../engine/settings.js', '../engine/outfits.js', '../engine/abilities/playerarmorsets.js'].map(f => import(f)));
  const moon = SETS.find(set => set.id === 'moonarmor'), wears = me => { const { on } = wornNow(me, me.look.wear, 1).own?.state || {}; return on ? moon.pieces.filter(p => on(p.id)).length : 0; };
  await begun('armor', async run => {
    const { world, D, left, right } = run;
    applySettings(left.me, { outfit: { body: 'moonarmor' } });
    await fighting(run); await ready(run);
    const all = wears(left.me);
    const S = D.support.standIn(D, right.me, left.me);
    S.close = false; S.hit = 1; S.done = true; left.f.hurt = null;
    await world.play(100);
    assert.ok(wears(left.me) < all, `${wears(left.me)} of ${all}`);
    await over(world, left.me, right.me);
    assert.deepEqual(ours(), []);
  });
});

test('Show me of a duel is one without beds, whatever is drawn', async () => {
  const world = await live([gardener.id, keeper.id], { ...FLOOR, seed: 'show me a duel', options: { gatherings: 'never' } });
  try {
    let answer = null, D = null;
    world.runtime.showMe.play(gardener.id, 'fight.duel', { with: keeper.id }).then(a => { answer = a; });
    await world.until(() => { D ??= duelOn(); return answer; }, 90000);
    assert.deepEqual([answer.played, D.beds], [true, false]);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
});

test('Show me: it is there only with another one of them, and plays with beds whatever is drawn', async () => {
  const usual = DRAWN.beds;
  DRAWN.beds = false;
  const world = await live([gardener.id, keeper.id, 'bit'], { ...FLOOR, seed: 'show me', options: { gatherings: 'never' } });
  try {
    const { showMe } = world.runtime, keys = id => showMe.list(id).map(({ key }) => key);
    assert.ok(keys(gardener.id).includes('fight.beds') && !keys('bit').includes('fight.beds'));
    assert.deepEqual(showMe.partners(gardener.id, 'fight.beds'), [keeper.id]);
    let answer = null, D = null;
    showMe.play(gardener.id, 'fight.beds').then(a => { answer = a; });
    await world.until(() => { D ??= duelOn(); return answer; }, 90000);
    assert.deepEqual([answer.played, D.beds.told[0].what], [true, 'built']);
    await world.play(3000);
    assert.deepEqual([ours(), world.errors], [[], []]);
  } finally { DRAWN.beds = usual; await world.close(); }
  // Where they are there is no room for it, but on the floor there is; and where there is none anywhere it says so, and nothing else takes its place.
  for (const width of [1600, 380]) {
    const world = await live([gardener.id, keeper.id], { surfaces: [{ id: 'short', kind: 'edge', x1: 20, x2: 340, y: 500 }], size: 4, width, height: 900, seed: `show me ${width}`, options: { gatherings: 'never' } });
    try {
      world.place(gardener.id, 'short', 100); world.place(keeper.id, 'short', 260);
      await world.play(200);
      let answer = null, D = null;
      world.runtime.showMe.play(gardener.id, 'fight.beds').then(a => { answer = a; });
      await world.until(() => { D ??= duelOn(); return answer; }, 90000);
      if (width > 1000) assert.deepEqual([answer.played, D.beds.told[0].what, D.beds.place.base.kind], [true, 'built', 'floor']);
      else assert.deepEqual([answer, D], [{ played: false, reason: 'room' }, null]);
      assert.deepEqual(world.errors, []);
    } finally { await world.close(); }
  }
  const alone = await live([gardener.id, 'bit'], { ...FLOOR, seed: 'alone', options: { gatherings: 'never' } });
  try { assert.ok(!alone.runtime.showMe.list(gardener.id).some(({ key }) => key === 'fight.beds')); } finally { await alone.close(); }
});

// Where it fits: on the floor of both screens at every size, and on a window that is wide enough with some sky over it.
test('it fits on the floor of a screen at every size, and on most windows', async t => {
  const lines = [];
  for (const [width, height] of [[1920, 1080], [1440, 900]]) for (const size of [2, 3, 4, 5]) {
    let floor = 0, windows = 0, n = 0;
    for (let k = 0; k < 6; k++) for (const on of ['floor', 'window']) {
      const wide = width * (0.3 + 0.1 * k), x1 = (width - wide) * ((k * 0.37) % 1), y = height * (0.16 + 0.09 * ((k * 5) % 6));
      const world = await live([gardener.id, keeper.id], { surfaces: [{ id: 'window', kind: 'edge', x1, x2: x1 + wide, y }], width, height, size, seed: `fits:${width}:${size}:${k}`, options: { gatherings: 'never' } });
      try {
        const [l, r] = on === 'floor' ? [width * (0.08 + 0.1 * k), width * (0.3 + 0.1 * k)] : [x1 + 0.2 * wide, x1 + 0.8 * wide];
        world.place(gardener.id, on, l); world.place(keeper.id, on, r);
        await world.play(100);
        world.runtime.commands.startDuel(world.me(gardener.id), world.me(keeper.id));
        let D = null;
        await world.until(() => (D ??= duelOn()) && (D.beds?.sides || D.endAt < Infinity), 12000);
        if (on === 'floor') { floor += !!D.beds; n++; } else windows += !!D.beds;
        assert.deepEqual(world.errors, []);
      } finally { await world.close(); }
    }
    lines.push(`${width}x${height}, size ${size}: floor ${floor} of ${n}, windows ${windows} of ${n}`);
    assert.equal(floor, n, lines.at(-1));
  }
  lines.forEach(line => t.diagnostic(line));
});

test('where there is no room for it, it is a duel like any other, with what they have with them in one', async () => {
  EXTRAS.id = 'charm';
  const world = await live([gardener.id, keeper.id], { surfaces: [{ id: 'short', kind: 'edge', x1: 400, x2: 760, y: 500 }], size: 4, width: 1600, height: 900, seed: 'short', options: { gatherings: 'never' } });
  try {
    world.place(gardener.id, 'short', 450); world.place(keeper.id, 'short', 700);
    await world.play(200);
    world.runtime.commands.startDuel(world.me(gardener.id), world.me(keeper.id));
    let D = null;
    await world.until(() => (D ??= duelOn()) && D.endAt < Infinity, 9000);
    assert.deepEqual([D.beds, D.extras?.size], [false, 2]);
    assert.deepEqual(ours().filter(kind => kind !== 'weapon'), []);
    assert.deepEqual(world.errors, []);
  } finally { await world.close(); }
  try { await begun('with room', async run => { await fighting(run); assert.equal(run.D.extras?.size, undefined); }); } finally { EXTRAS.id = undefined; }
});
