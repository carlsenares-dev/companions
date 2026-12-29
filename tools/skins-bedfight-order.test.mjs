// What comes first in a duel of two player skins with their beds when two things happen at once, and that nothing in it hangs: the clock, a bed that goes, a
// window that moves, a move that is cut short (engine/abilities/playerbedfight.js and what belongs to it).
//   node --test tools/skins-bedfight-order.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { FLOOR, RULES, WINDOW, all, beats, bedAt, duelOn, fight, heldAt, move, only, ours, over, props, ready, skins } from './lib/bedfights.mjs';

const { drawCover } = await import('../engine/abilities/playerbaseparts.js');
const { setShape, snapShape } = await import('../engine/companion.js');
const { tick } = await import('../engine/core.js');

const whole = q => ({ id: q.me.design.id, alpha: q.me.alpha, sink: q.me.sink, rot: Math.round(1000 * q.me.rot), stands: !!q.me.anchor });
const inOnePiece = q => assert.deepEqual(whole(q), { id: q.me.design.id, alpha: 1, sink: 0, rot: 0, stands: true });

test('a fault in one frame reaches the caller once and the duel goes on', async () => {
  await fight('one bad frame', { brings: [] }, async run => {
    const { D, world } = run;
    await ready(run);
    const apart = D.apart, error = new Error('broken frame');
    let frames = 0;
    D.apart = now => {
      if (++frames === 1) throw error;
      apart(now);
    };
    try { await world.play(96); } finally { D.apart = apart; }
    assert.ok(frames > 1 && D.live());
    assert.equal(D.apartError, error);
    assert.deepEqual(world.errors.splice(0), [error]);
  });
});

test('the final hit stays red through the start of the tumble', async () => {
  await fight('last flash', { brings: [] }, async run => {
    const { D, world, right } = run;
    await ready(run);
    right.cover.breaks(world.now);
    beats(D, right);
    await world.until(() => right.f.down, 1500);
    await world.frame();
    const tint = right.me.tint('#FFFFFF');
    assert.ok(parseInt(tint.slice(3, 5), 16) < 160, tint);
  });
});

test('the broken bed leaves no mattress and both stop to see the pieces fly', async () => {
  await fight('a bed in pieces', { brings: [] }, async run => {
    const { D, world, left, right } = run;
    await ready(run);
    const mattress = () => D.ground.boxes().filter(b => b.t === 6 * right.s);
    assert.equal(mattress().length, 2);
    let beds = 0;
    const paint = () => drawCover(right.me, right.me.x, right.me.y, right.s, right.cover, { bed: () => beds++ });
    paint();
    assert.equal(beds, 1);
    D.ground.puts(left.me, right.me.x - 12 * right.s);
    D.beds.breaks(right, left);
    paint();
    assert.equal(beds, 1);
    assert.equal(right.cover.bed, false);
    assert.equal(mattress().length, 1);
    await world.play(96);
    const at = () => [left, right].map(q => [q.me.x, q.me.y, q.f.doing]);
    const stopped = at();
    assert.ok(stopped.every(a => a[2] === 'holds its breath'));
    assert.equal(left.me.pose.armL, 'up');
    assert.equal(right.me.pose.eyes, 'wide');
    assert.ok(right.me.pose.armL > 2.5 && right.me.pose.armR === right.me.pose.armL);
    await world.play(448);
    assert.deepEqual(at(), stopped);
    await world.until(() => at().every(a => a[2] !== 'holds its breath'), 250);
  });
});

test('time is up while somebody is on the way back to its bed: it stays away and is there again at the end, also when no picture was drawn for seconds', async () => {
  for (const stops of [0, 3100, 60000]) for (const when of ['gone', 'coming up']) await fight(`away ${stops} ${when}`, { brings: [] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    beats(D, left);
    await world.until(() => (when === 'gone' ? left.me.alpha === 0 : left.me.alpha === 1 && left.forming > 0.2), 4000);
    left.cover.breaks(world.now);
    right.cover.breaks(world.now);
    right.f.hp = 1;
    RULES.last = 0;
    await world.until(() => D.stop, 100);
    world.pass(stops);
    const ms = await world.until(() => D.result, 5000);
    assert.ok(ms < 5000);
    assert.deepEqual([D.result.winner === left.me, all(D, 'back').length], [true, 0], 'the light still counts with all its hits');
    await over(run);
    assert.deepEqual(ours(), []);
    [left, right].forEach(inOnePiece);
  });
});

test('all is decided while the one that has won is away: it stays away, and has won', async () => {
  await fight('away and won', { brings: [] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    right.cover.breaks(world.now);
    beats(D, left);
    await world.until(() => left.me.alpha === 0, 3000);
    beats(D, right);
    await world.until(() => D.result, 9000);
    assert.deepEqual([D.result.winner === left.me, all(D, 'back').length], [true, 0]);
    await over(run);
    assert.deepEqual(ours(), []);
    [left, right].forEach(inOnePiece);
  });
});

test('the bed of whoever has won goes also when that one is taken away before it gets to jump on it', async () => {
  await fight('bed left', { brings: [] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    right.cover.breaks(world.now);
    // (Up on its own cover, and it doesn't get down from there by itself.)
    D.ground.puts(left.me, bedAt(D, left)); left.b.on = false;
    beats(D, right);
    await world.until(() => D.result, 15000);
    assert.ok(D.result.winner === left.me);
    assert.ok(ours().includes('packs'));
    const down = world.pickUp(left.me.design.id);
    await world.play(400); down();
    await world.play(6500);
    assert.deepEqual(ours(), []);
  });
});

test('a bed that goes during the drop leaves its owner one last life', async () => {
  for (const sink of [0.8, 0.2]) await fight(`last drop ${sink}`, { brings: [] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    beats(D, right);
    await world.until(() => right.me.alpha === 1 && right.forming > 0 && right.forming < sink, 5000);
    assert.equal(right.state, 'out');
    if (sink === 0.8) {
      for (const b of right.cover.blocks) b.there = false;
      D.ground.changed();
    }
    D.beds.breaks(right, left);
    await world.until(() => right.state === 'up', 450);
    assert.deepEqual([!!D.decided, all(D, 'back')[0].lastLife, right.f.hp], [false, true, RULES.hits]);
    assert.ok(!right.cover.bed && right.me.alpha === 1);
    await over(run);
    inOnePiece(right);
  });
});

test('a window that is moved up while somebody is in the air over it takes that one along, or the duel is off', async () => {
  for (let k = 0; k < 4; k++) await fight(`window up ${k}`, { brings: [] }, async run => {
    const { world, D, left, right } = run, up = () => [left, right].find(q => q.state === 'up' && q.b.on && q.b.air && D.ground.feet(q.me) < 14 * q.s);
    await ready(run);
    await world.until(up, 15000);
    const q = up();
    world.screen.surfaces[0].y -= 100;
    await world.play(700);
    if (!duelOn()) return;
    assert.ok(q.b.on || q.state !== 'up', 'its feet do what it wants');
    await world.until(() => !duelOn() || q.state !== 'up' || q.me.anchor && D.ground.feet(q.me) >= -1, 1300);
  }, { screen: WINDOW, on: 'window' });
});

test('time is up in the very picture in which a blow would land: the clock comes first', async () => {
  // A fire ball that is about to hit the last one it would take.
  await fight('late ball', { brings: ['fireball'], answers: [0, 0, 0], throws: 0, early: 0, ends: ['ball'] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    only(D, left, 'a fire ball at it'); only(D, right);
    left.f.hp = 3;
    await world.until(() => D.beds.live()?.kind === 'fireball', 20000);
    const it = D.beds.live(), near = () => Math.abs(it.prop.x - right.me.x) - right.me.shapes.normal.bw / 2 * right.s;
    assert.ok(it.to === right);
    right.cover.breaks(world.now); right.f.hp = 1;
    await world.until(() => near() < 6 * right.s, 3000);
    assert.ok(D.beds.live() === it, 'still on its way');
    RULES.last = 0;
    await world.play(400);
    assert.deepEqual([right.f.hp, all(D, 'hurt').length, all(D, 'ends')[0]?.how], [1, 0, 'time']);
  });
  // Dynamite.
  await fight('late blast', { brings: ['dynamite'], kinds: ['stone', 'wool'] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    beats(D, right);
    await world.until(() => D.beds.live()?.down, 20000);
    const blocks = right.cover.blocks.filter(b => b.there).length;
    D.beds.live().burnt = 1599; RULES.last = 0;
    await world.until(() => D.stop, 100);
    assert.deepEqual([all(D, 'blast').length, right.cover.blocks.filter(b => b.there).length, all(D, 'ends')[0]?.how, left.f.hp > 0], [0, blocks, 'time', true]);
  });
});

test('beaten on the ground, only the duel moves it from then on', async () => {
  await fight('one owner', { brings: [] }, async run => {
    const { world, D, right } = run, turned = [];
    await ready(run);
    right.cover.breaks(world.now);
    right.b.vx = right.dir * 70;
    beats(D, right);
    const { apart } = D;
    D.apart = now => { const was = [right.me.rot, right.me.pose.legs]; apart(now); if (right.f.down) turned.push([was, [right.me.rot, right.me.pose.legs]]); };
    await world.until(() => right.f.down, 3000);
    await world.play(700);
    assert.ok(turned.length > 20 && turned.some(([[rot]]) => Math.abs(rot) > 1), 'it goes over once');
    for (const [was, is] of turned) assert.deepEqual(is, was);
    assert.equal(right.b.on, false);
  });
});

test('even through an open roof the front comes out before a full stroke on the blanket', async () => {
  await fight('looking down at the bed', { brings: [], kinds: ['wool', 'stone'], back: [9000, 9000] }, async run => {
    const { D, world, left, right } = run;
    await ready(run);
    only(D, left, 'goes for its bed');
    move(D, 'dances')[2] = g => tick(g);
    beats(D, right);
    await world.until(() => D.beds.war()?.by === left, 500);
    const c = right.dir > 0 ? 1 : 0, { cover } = right, tools = [];
    D.beds.war().c = c;
    left.knows = true;
    if (left.f.act) left.f.act.cut = true;
    for (const b of cover.blocks) if (b.at === c && b.up) b.there = false;
    D.ground.changed();
    heldAt(D, right, left, 4.5);
    let open = null;
    await world.until(() => {
      if (!cover.bed) return true;
      const front = cover.blocks.filter(b => b.at === c && !b.up && b.near > 0 && b.there);
      if (front.some(b => cover.worn(b)) && left.hand !== tools.at(-1)) tools.push(left.hand);
      if (!front.length && left.hand === 'axe') open ??= world.now;
      else open = null;
      return false;
    }, 5000);
    assert.deepEqual(tools, ['shears', 'pickaxe']);
    assert.ok(open && world.now - open >= 400, 'half the blanket in view throughout the blow');
  });
});

test('two interrupted attempts at the same obsidian send the miner another way', async () => {
  await fight('the same hard block', { brings: [], kinds: ['wool', 'obsidian'], back: [9000, 9000] }, async run => {
    const { D, world, left, right } = run;
    await ready(run);
    only(D, left, 'goes for its bed');
    move(D, 'dances')[2] = g => tick(g);
    beats(D, right);
    await world.until(() => D.beds.war()?.by === left, 500);
    const W = D.beds.war(), cover = right.cover;
    W.c = right.dir > 0 ? 1 : 0;
    left.knows = true;
    if (left.f.act) left.f.act.cut = true;
    const route = cover.route(right.dir, W.c), hard = route.find(b => b.of === 'obsidian');
    for (const b of route.slice(0, route.indexOf(hard))) b.there = false;
    D.ground.changed();
    heldAt(D, right, left, 4.5);
    const attempts = [], works = cover.works;
    cover.works = (q, b, ...args) => {
      const done = works(q, b, ...args);
      if (done === 0) {
        attempts.push(b);
        if (attempts.length <= 2) q.f.act.cut = true;
      }
      return done;
    };
    await world.until(() => attempts.length >= 3, 7500);
    assert.deepEqual(attempts.slice(0, 2), [hard, hard]);
    assert.notEqual(attempts[2], hard);
  });
});

test('two blocks behind its back only once for each time that somebody goes for a bed, however often it is thrown out', async () => {
  let seen = 0;
  for (let k = 0; k < 3; k++) await fight(`screens ${k}`, { brings: [], kinds: ['wool', 'obsidian'] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    beats(D, right);
    await world.until(() => right.state === 'up' && D.beds.war()?.by === left, 5000);
    only(D, left, 'goes for its bed'); only(D, right);
    const W = D.beds.war();
    W.c = W.c0 = null;
    // (The other one comes from behind it, again and again.)
    const behind = () => { left.f.hp = right.f.hp = 3; if (Math.abs(right.me.x - bedAt(D, right)) < 70 * right.s) heldAt(D, right, right, 85); };
    for (let n = 0; n < 3; n++) {
      await world.until(() => { behind(); return D.beds.war() !== W || left.raiding && right.cover.blocks.some(b => right.cover.worn(b) > 0.1); }, 12000);
      if (D.beds.war() !== W) break;
      D.beds.hurts(left, 1, { x: left.me.x, y: left.me.y - 20 }, 'ball', [right.dir * 40, 50]);
      seen++;
    }
    assert.ok(all(D, 'screen').length <= 1, `${all(D, 'screen').length}`);
  });
  assert.ok(seen >= 4, `${seen}`);
});

test('cut short with a block in its hand: it has the sword in it again, and nothing empty is left standing', async () => {
  // What it does, and what has to be so for it.
  const moves = { 'puts a block in its way': () => {}, 'builds itself up': () => {}, 'closes the hole': ({ D, left }) => { Object.assign(left.cover.next(left.dir), { there: false, since: 1 }); D.ground.changed(); }, 'over the other one': ({ D, left }) => { left.next = 0; } };
  for (const [name, sets] of Object.entries(moves)) for (const later of [16, 48]) await fight(`cut ${name} ${later}`, { brings: [], rush: 0 }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    only(D, right); only(D, left, name);
    sets(run);
    const row = move(D, name), likes = row[1];
    // (That one move, whether it feels like it or not.)
    row[1] = (q, k) => (q === left ? 5 : likes(q, k));
    await world.until(() => left.f.doing === name && left.hand?.block, 15000);
    await world.play(later);
    if (left.f.doing === name && left.f.act) left.f.act.cut = true;
    row[1] = () => 0;
    await world.play(64);
    assert.equal(left.hand, 'sword', name);
    await world.play(700);
    assert.ok([...D.beds.own].every(it => !it.gone()), name);
    assert.ok(D.ground.boxes().every(box => box.t > box.b));
  });
});

test('of two blocks in its way the lower one is gone: whoever is behind them takes the upper one out too, and nobody stands there', async () => {
  let seen = 0;
  for (let k = 0; k < 6 && seen < 2; k++) await fight(`one hangs ${k}`, { brings: [], kinds: ['wool', 'obsidian'], rush: 0 }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    beats(D, right);
    await world.until(() => all(D, 'screen').length || right.state === 'up' && !D.beds.war() || D.result, 20000);
    const wall = [...D.beds.own].find(it => it.screen && it.list[1]?.there);
    if (!wall) return;
    wall.loses(wall.list[0], world.now);
    const by = wall.by, o = by.foe, between = () => (wall.x() - by.me.x) * (o.me.x - wall.x()) > 0;
    await world.until(() => o.state === 'up' && o.me.alpha === 1 || D.result, 5000);
    if (D.result || !between()) return;
    seen++;
    o.f.hp = by.f.hp = 3;
    let still = 0, most = 0;
    await world.until(() => { by.f.hp = 3; still = Math.abs(o.b.vx) < 1 && !o.b.air && !o.cutting && o.hand !== 'shears' ? still + 1 : 0; most = Math.max(most, still); return !wall.list[1].there || !between() || D.result; }, 9000);
    assert.ok(most < 60, `${k}: ${most} pictures, ${o.f.doing}`);
  });
  assert.ok(seen >= 1, `${seen}`);
});

// Give the attacker single real cuts at a stationary target.
function practice({ D, left, right }) {
  const cuts = move(D, 'cuts')[2];
  let wants = false;
  D.beds.moves.chooses = q => {
    if (q === left && wants) { wants = false; return { name: 'cuts', does: cuts }; }
    return { name: 'dances', does: g => tick(g) };
  };
  return () => {
    const mid = (bedAt(D, left) + bedAt(D, right)) / 2;
    for (const q of [left, right]) {
      D.ground.puts(q.me, mid - q.dir * 6 * q.s);
      Object.assign(q.b, { air: false, vx: 0, vy: 0, go: 0, stun: 0 });
      if (q.f.act) q.f.act.cut = true;
    }
    wants = true;
  };
}

test('having passed the other one it turns before beginning the cut', async () => {
  await fight('looking away', { brings: [], wary: [0, 0, 0] }, async run => {
    await ready(run);
    const { world, left, right } = run;
    practice(run)();
    setShape(left.me, 'side', 'side', -1);
    snapShape(left.me);
    await world.until(() => left.cutting, 500);
    assert.ok(left.me.face * (right.me.x - left.me.x) > 0);
  });
});

test('the resting sword moves at most 25 degrees between pictures', async t => {
  await fight('a steady guard', { brings: [] }, async ({ world, D, left, right }) => {
    let pairs = 0;
    const jumps = [];
    // An interrupted move can reset the hand after drawing. Compare only
    // consecutive pictures of the same visible sword on the same side.
    for (const q of [left, right]) {
      const { me, held } = q, draw = held.drawFront;
      let last = null;
      held.drawFront = function (...args) {
        const { now } = world, { tilt } = held;
        const resting = held.shown && me.alpha >= 0.5 && q.state === 'up' && q.hand === 'sword'
          && !q.swinging && !q.cutting && now - (q.striking ?? -Infinity) > 40;
        if (resting && last && me.face === last.face && me.view === last.view) {
          pairs++;
          const degrees = Math.abs(tilt - last.tilt) * 180 / Math.PI;
          if (degrees > 25) jumps.push({ who: me.design.id, now, degrees, doing: q.f.doing });
        }
        last = resting ? { tilt, face: me.face, view: me.view } : null;
        return draw.apply(this, args);
      };
    }
    await world.until(() => {
      if (D.result) return true;
      for (const q of [left, right]) {
        if (q.cutting?.winding) assert.ok(q.me.face * (q.foe.me.x - q.me.x) >= 0, 'facing the other one throughout the backswing');
        if (q.striking === world.now) assert.equal(q.held.tilt, q.arm[1], 'working tool follows the stroke');
      }
    }, 65000);
    t.diagnostic(`${jumps.length} jumps in ${pairs} resting pairs`);
    assert.ok(pairs > 200, `${pairs} resting pairs`);
    assert.equal(jumps.length, 0, `${jumps.length} jumps in ${pairs} pairs: ${JSON.stringify(jumps)}`);
  });
});

test('at close quarters the idle blade points up and back even when thrown', async () => {
  await fight('keeping the blade clear', { brings: [] }, async run => {
    await ready(run);
    const { world, D, left, right } = run;
    practice(run);
    const mid = (bedAt(D, left) + bedAt(D, right)) / 2;
    for (const q of [left, right]) {
      if (q.f.act) q.f.act.cut = true;
      D.ground.puts(q.me, mid - q.dir * 5.5 * q.s);
      Object.assign(q.b, { vx: 0, go: 0, stun: world.now + 800 });
    }
    await world.play(96);
    setShape(left.me, 'side', 'side', 1);
    snapShape(left.me);
    for (const hand of ['sword', 'axe', 'pickaxe', 'gem']) {
      left.hand = hand;
      left.held.tilt = 0.75;
      await world.frame();
      const a = left.me.rot + left.me.face * left.held.tilt;
      assert.ok(Math.cos(a) > 0.8 && Math.sin(a) <= 0, hand);
    }
  });
});

test('a sword at point blank range cannot hit for a quarter second after the return', async () => {
  await fight('safe from the sword', { brings: [], wary: [0, 0, 0], rows: [1, 0] }, async run => {
    await ready(run);
    const { D, world, left, right } = run, attack = practice(run);
    beats(D, right);
    await world.until(() => right.state === 'up', 4000);
    const hp = right.f.hp, back = world.now;
    attack();
    await world.until(() => left.f.doing === 'cuts', 100);
    await world.until(() => world.now - back >= 250, 300);
    assert.equal(right.f.hp, hp);
    assert.equal(right.safeUntil, back + 250);
    attack();
    await world.until(() => right.f.hp < hp, 500);
    assert.equal(right.f.hp, hp - 1);
  });
});

test('the light glides down when the roof goes and forms clear of the miner', async () => {
  await fight('a roof taken away', { brings: [] }, async run => {
    const { D, world, left, right } = run, { s } = right;
    await ready(run);
    only(D, left);
    move(D, 'dances')[2] = g => tick(g);
    beats(D, right);
    await world.play(1720);
    const light = [...props].find(it => it.kind === 'light'), high = light.y;
    for (const b of right.cover.blocks) b.there = false;
    D.beds.breaks(right, left);
    D.ground.changed();
    heldAt(D, right, left, 4.5);
    let { x, y } = light;
    await world.until(() => {
      assert.ok(Math.hypot(x - light.x, y - light.y) <= 4 * s, 'one short step per picture');
      ({ x, y } = light);
      return right.forming > 0;
    }, 750);
    assert.ok(y - high >= 17 * s);
    assert.ok(Math.abs(right.me.x - left.me.x) >= 11 * s);
  });
});

test('back over a miner it drops down the side at once', async () => {
  await fight('digging below', { brings: [] }, async run => {
    const { D, world, left, right } = run;
    await ready(run);
    only(D, left);
    move(D, 'dances')[2] = g => tick(g);
    beats(D, right);
    await world.until(() => right.forming > 0, 4000);
    heldAt(D, right, left, 36);
    left.raiding = true;
    await world.until(() => right.state === 'up', 1000);
    assert.equal(right.f.doing, 'down to the miner');
    await world.until(() => D.ground.feet(right.me) < 14 * right.s, 550);
    assert.ok(Math.abs(right.me.x - left.me.x) < 20 * right.s);
  });
});

test('landing on its cover right where the other one stands: that one is pushed aside', async () => {
  for (const dx of [-3, 0, 3]) await fight(`aside ${dx}`, { brings: [], back: [1500, 1500] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    only(D, left);
    // (It stays where it is.)
    move(D, 'dances')[2] = g => tick(g);
    beats(D, right);
    await world.until(() => right.state === 'out' && right.me.alpha === 1 && right.forming > 0.5, 5000);
    assert.equal(right.me.sink, 0);
    assert.ok(right.me.jump > 0 && D.ground.feet(right.me) > D.ground.top(right.me.x).high);
    D.ground.puts(left.me, right.me.x + dx * right.s); Object.assign(left.b, { vx: 0, vy: 0, air: false, stun: 0 });
    // See the impulse itself, before the duel separates the two bodies.
    // Ordinary separation alone can give the same distance a moment later.
    let pushed = false;
    const b = left.b;
    let speed = b.vx;
    Object.defineProperty(b, 'vx', { configurable: true, get: () => speed, set(v) {
      if (right.forming && Math.abs(v) === 66) pushed = true;
      speed = v;
    } });
    await world.play(260);
    assert.ok(pushed, 'the returning body gives a push');
    assert.ok(Math.abs(left.me.x - right.me.x) > 6.5 * right.s, `${dx}: ${Math.abs(left.me.x - right.me.x) / right.s} apart`);
  });
});

test('its back to a wall: it hops up on that or stays and fights, and never hops on the spot', async () => {
  for (const up of [1, 2]) await fight(`cornered ${up}`, { brings: [] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    only(D, right, 'dances'); only(D, left, 'hops back', 'dances', 'cuts');
    heldAt(D, left, left, 62); heldAt(D, left, right, 80);
    // (So many blocks right behind it.)
    const s = left.s, at = left.at + left.dir * 62 * s - left.dir * 5 * s - (left.dir > 0 ? 9 * s : 0), list = Array.from({ length: up }, (_, k) => ({ at: 1, up: k, there: true }));
    D.ground.adds({ list, columns: [1], room: up - 1, solid: (_, n) => n >= 0 && n < up, next: () => null }, { at, s });
    D.ground.changed();
    left.next = Infinity;
    let hops = 0, was = false, high = 0;
    const x = left.me.x;
    await world.until(() => { left.f.hp = right.f.hp = 3; heldAt(D, left, right, 80); if (left.b.air && !was && Math.abs(left.me.x - x) < 3 * s) hops++; was = left.b.air; high = Math.max(high, D.ground.feet(left.me)); return false; }, 1500).catch(() => {});
    assert.ok(up === 1 ? high > 8 * s : hops <= 1, `${up}: ${hops} hops, ${high / s} high`);
  });
});

test('whoever has just lost its bed goes for the other one at once, up on its cover or down here, whatever it had in mind', async () => {
  for (let k = 0; k < 4; k++) await fight(`all or nothing ${k}`, { brings: [] }, async run => {
    const { world, D, left, right } = run;
    await ready(run);
    if (k % 2) D.ground.puts(right.me, bedAt(D, right));
    right.next = world.now + 9000;
    const t0 = world.now;
    D.beds.breaks(right, left);
    assert.ok(!right.cover.bed);
    await world.until(() => right.cutting || D.result, 6000);
    assert.ok(right.cutting && world.now - t0 < 2700, `${k}: ${world.now - t0} ms, ${right.f.doing}`);
  }, { ids: [skins[k].id, skins[k + 1].id] });
});

test('straight for the bed: past the other one, before anybody has been beaten', async () => {
  let past = 0;
  for (let k = 0; k < 4; k++) await fight(`rush ${k}`, { rush: 1, brings: [] }, async run => {
    const { world, D } = run;
    await world.until(() => all(D, 'rush').length || D.result, 12000);
    const [{ t, who }] = all(D, 'rush');
    assert.ok(t < 9500 && !all(D, 'out').some(q => q.t < t), `${t}`);
    await world.until(() => all(D, 'raid').some(q => q.who === who) || all(D, 'out').some(q => q.who === who) || D.result, 15000);
    past += all(D, 'over').some(q => q.who === who) || all(D, 'raid').some(q => q.who === who);
    assert.equal(all(D, 'rush').length, 1);
  }, { ids: [skins[k].id, skins[k + 1].id], screen: FLOOR });
  assert.ok(past >= 2, `${past} of 4 got past`);
});
